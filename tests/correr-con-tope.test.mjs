// Los comandos auxiliares de la carga en Windows (la foto de procesos con PowerShell y el
// `taskkill` del corte) corren con `spawn` y un `setTimeout` PROPIO, nunca con `spawnSync` y
// su `timeout`.
//
// POR QUÉ EXISTE ESTE ARCHIVO. Prueba en placa del 2026-12-06 (H5), Windows 10, OpenCode
// 1.18.18: en cada proceso de OpenCode andaba sólo la primera carga. Las siguientes, minutos
// después, se rechazaban en 8 ms: el `spawnSync(powershell…, { timeout: 20000 })` devolvía
// `status` null al instante. Por SSH la misma consulta tardaba 287 ms. La causa probable
// (INFERIDA del síntoma) es el bug de Bun 1.3.2–1.3.14 en Windows oven-sh/bun#33932
// (arreglado en Bun 1.4.0): el timer del `timeout` de `spawnSync` vive en un loop con el reloj
// viejo y, si desde el `spawnSync` anterior pasó más que ese `timeout`, vence en el acto.
//
// LO QUE ESTE ARCHIVO NO PUEDE PROBAR: el bug mismo. Estos tests corren en Node sobre Linux,
// donde `spawnSync` anda bien. Lo que sí prueban es la CLASE de arreglo: que el resultado
// salga del hijo de verdad o de un tope propio del loop principal; que vencido el tope se mate
// al hijo y se falle cerrado (nunca un OK); que se resuelva una sola vez; y una guardia que
// marca cualquier `spawnSync` con `timeout` que vuelva al camino de la carga. La prueba de
// verdad es en la notebook: dos cargas separadas por más de 20 s en la misma sesión.
//
// MUTACIONES (en el worktree después de commitear, con `node --test` de este archivo), todas en rojo:
//   - sin el `setTimeout` propio (no programar el tope): «vencido el tope…» espera los 10 s
//     del hijo y da status 0;
//   - resolver dos veces, por los dos lados: sin el `if (listo) return` de `cortar`, «el hijo
//     termina y después vence el tope» ve un `kill` a un hijo que ya terminó; sin el de
//     `terminar`, «vence primero el tope…» ve que el `close` tardío vuelve a terminar (la
//     promesa nativa ignora el segundo valor, por eso se cuenta lo que hace `terminar`);
//   - devolver OK cuando vence (status 0 en el corte): «vencido el tope…» y «vence primero…»;
//   - una guardia ciega (no mirar `timeout`): «la guardia se prueba a sí misma».
//
// Corre con: node --test tests/correr-con-tope.test.mjs

import { test } from "node:test"
import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import { spawn } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const { correrConTope } = await import(join(REPO, "opencode/carga/correr-con-tope.ts"))
const W = await import(join(REPO, "opencode/carga/procesos-windows.ts"))
const { sistemaReal } = await import(join(REPO, "opencode/carga/arbol.ts"))

const NODE = process.execPath
const esperar = (ms) => new Promise((listo) => setTimeout(listo, ms))

// ── Con procesos de verdad (Node como hijo) ───────────────────────────────────────────────

test("un hijo que termina bien: su código y lo que escribió, sin tocar el tope", async () => {
  const r = await correrConTope(NODE, ["-e", "process.stdout.write('hola ñandú'); process.stderr.write('aviso')"], { topeMs: 10_000 })
  assert.deepEqual(r, { status: 0, signal: null, error: null, stdout: "hola ñandú", stderr: "aviso" })
  const conError = await correrConTope(NODE, ["-e", "process.exit(3)"], { topeMs: 10_000 })
  assert.equal(conError.status, 3)
})

test("vencido el tope, el setTimeout propio mata al hijo y la respuesta es un tiempo agotado, nunca un OK", async () => {
  let hijo
  const lanzar = (e, a, o) => (hijo = spawn(e, a, o))
  const inicio = performance.now()
  const r = await correrConTope(NODE, ["-e", "setTimeout(() => process.stdout.write('tarde'), 10000)"], { topeMs: 300, lanzar })
  const ms = performance.now() - inicio
  assert.equal(r.status, null)
  assert.equal(r.signal, "SIGTERM")
  assert.deepEqual(r.error, { code: "ETIMEDOUT" })
  assert.equal(r.stdout, "")
  assert.ok(ms >= 250 && ms < 5_000, `esperó el tope y no al hijo: ${Math.round(ms)} ms`)
  // El hijo murió de verdad por la señal, no quedó colgado.
  const fin = hijo.exitCode !== null || hijo.signalCode !== null ? hijo.signalCode : await new Promise((listo) => hijo.once("exit", (_c, s) => listo(s)))
  assert.equal(fin, "SIGTERM")
})

test("el caso del H5: un rato quieto más largo que el tope entre dos corridas no hace vencer la segunda", async () => {
  // En Node esto anda también con `spawnSync`; queda como el escenario que falló en Bun 1.3.14.
  const primera = await correrConTope(NODE, ["-e", "process.stdout.write('1')"], { topeMs: 2_000 })
  await esperar(2_500)
  const inicio = performance.now()
  const segunda = await correrConTope(NODE, ["-e", "process.stdout.write('2')"], { topeMs: 2_000 })
  assert.deepEqual([primera.status, primera.stdout, segunda.status, segunda.stdout], [0, "1", 0, "2"])
  assert.ok(performance.now() - inicio > 1, "la segunda esperó al hijo")
})

test("un programa que no existe: no arrancó, con su código, sin OK", async () => {
  const r = await correrConTope(join(REPO, "no-existe-este-programa"), [], { topeMs: 5_000 })
  assert.equal(r.status, null)
  assert.deepEqual(r.error, { code: "ENOENT" })
})

test("en esta máquina (no Windows), el taskkill del corte no existe: da `false`, y es asincrónico", async () => {
  if (process.platform === "win32") return
  const r = sistemaReal("win32").taskkill(999_999)
  assert.ok(r instanceof Promise)
  assert.equal(await r, false)
})

// ── Con un hijo falso: el orden de los eventos a pedido ─────────────────────────────────────

/** Un hijo que no hace nada hasta que el test emite sus eventos; cuenta los `kill`. */
function hijoFalso() {
  const h = new EventEmitter()
  h.stdout = new EventEmitter()
  h.stderr = new EventEmitter()
  h.kills = 0
  h.kill = () => {
    h.kills++
    return true
  }
  return h
}

/** Un tope que vence sólo cuando el test lo dice. */
function topeManual() {
  const t = { alVencer: null, ms: null, cancelado: 0 }
  t.programar = (f, ms) => {
    t.alVencer = f
    t.ms = ms
    return t
  }
  t.cancelar = () => t.cancelado++
  return t
}

const pendiente = async (promesa) => (await Promise.race([promesa.then(() => "resuelta"), esperar(20).then(() => "pendiente")])) === "pendiente"

test("la respuesta sale del hijo o del tope propio, nunca de otro timer: sin `close` ni tope vencido, sigue esperando", async () => {
  const h = hijoFalso()
  const t = topeManual()
  const p = correrConTope("x", [], { topeMs: 20_000, lanzar: () => h, programarTope: t.programar, cancelarTope: t.cancelar })
  assert.equal(t.ms, 20_000, "el tope se programa con el tiempo pedido")
  assert.ok(await pendiente(p), "no se resolvió sola")
  h.stdout.emit("data", Buffer.from("[]"))
  h.emit("close", 0, null)
  assert.deepEqual(await p, { status: 0, signal: null, error: null, stdout: "[]", stderr: "" })
  assert.equal(t.cancelado, 1, "terminado el hijo, el tope se cancela")
})

test("el hijo termina y después vence el tope: se resuelve una sola vez, con lo del hijo, y no se mata a nadie", async () => {
  const h = hijoFalso()
  const t = topeManual()
  const p = correrConTope("x", [], { topeMs: 1_000, lanzar: () => h, programarTope: t.programar, cancelarTope: t.cancelar })
  h.emit("close", 0, null)
  t.alVencer() // llega tarde (en el mismo instante): no tiene que cambiar nada
  assert.equal((await p).status, 0)
  assert.equal(h.kills, 0, "el pid de un hijo que ya terminó puede ser de otro proceso")
})

test("vence primero el tope y después el hijo dice que terminó bien: queda el tiempo agotado (falla cerrado)", async () => {
  const h = hijoFalso()
  const t = topeManual()
  const p = correrConTope("x", [], { topeMs: 1_000, lanzar: () => h, programarTope: t.programar, cancelarTope: t.cancelar })
  t.alVencer()
  h.emit("close", 0, null)
  const r = await p
  assert.equal(r.status, null)
  assert.deepEqual(r.error, { code: "ETIMEDOUT" })
  assert.equal(h.kills, 1)
  assert.equal(t.cancelado, 1, "el `close` tardío no vuelve a terminar")
})

test("más salida que `maxBuffer`: se corta al hijo y no es un OK", async () => {
  const h = hijoFalso()
  const t = topeManual()
  const p = correrConTope("x", [], { topeMs: 1_000, maxBuffer: 4, lanzar: () => h, programarTope: t.programar, cancelarTope: t.cancelar })
  h.stdout.emit("data", Buffer.from("12345"))
  h.emit("close", 0, null)
  const r = await p
  assert.equal(r.status, null)
  assert.deepEqual(r.error, { code: "ENOBUFS" })
  assert.equal(h.kills, 1)
})

test("si `spawn` mismo tira, también se resuelve, sin OK", async () => {
  const r = await correrConTope("x", [], {
    topeMs: 1_000,
    lanzar: () => {
      throw Object.assign(new Error("no"), { code: "EAGAIN" })
    },
  })
  assert.deepEqual(r, { status: null, signal: null, error: { code: "EAGAIN" }, stdout: "", stderr: "" })
})

// ── La foto de procesos espera al hijo ──────────────────────────────────────────────────────

test("la lectura de la foto espera a PowerShell (asincrónico) y un tiempo agotado no da foto", async () => {
  const JSON_BUENO = JSON.stringify([{ pid: "10", ppid: "4", nombre: "opencode.exe", ruta: null, linea: null, creado: "1" }])
  const tarda = () => esperar(50).then(() => ({ status: 0, stdout: JSON_BUENO }))
  const l = await W.leerProcesosDeWindowsConMotivo(tarda, {})
  assert.equal(l.ok, true)
  assert.equal(l.procesos.length, 1)
  const vencida = await W.leerProcesosDeWindowsConMotivo(async () => ({ status: null, stdout: JSON_BUENO, stderr: "", signal: "SIGTERM", error: { code: "ETIMEDOUT" } }), {}, () => 0)
  assert.deepEqual(vencida, { ok: false, falla: { etapa: "no-arranco", codigo: "ETIMEDOUT", status: null, senal: "SIGTERM", ms: 0, stderr: "" } })
})

// ── La guardia: ningún `spawnSync` con `timeout` en el camino de la carga ──────────────────

/** Cada llamada a `spawnSync(…)` del texto, con sus argumentos enteros (aunque ocupe varias líneas). */
function llamadasASpawnSync(texto) {
  const salida = []
  for (let i = texto.indexOf("spawnSync("); i >= 0; i = texto.indexOf("spawnSync(", i + 1)) {
    let nivel = 0
    let j = i + "spawnSync".length
    for (; j < texto.length; j++) {
      if (texto[j] === "(") nivel++
      else if (texto[j] === ")" && --nivel === 0) break
    }
    salida.push(texto.slice(i, j + 1))
  }
  return salida
}

/** Las que tienen `timeout` y no son el `ps` de los otros Unix (en Windows no corre). */
const peligrosas = (texto) => llamadasASpawnSync(texto).filter((l) => /\btimeout\b/.test(l) && !/^spawnSync\(\s*"ps"/.test(l))

test("la guardia se prueba a sí misma: marca un spawnSync con timeout, aunque esté partido en líneas, y deja pasar el ps", () => {
  assert.equal(peligrosas('const r = spawnSync(ejecutable, args, {\n  encoding: "utf8",\n  timeout: 20_000,\n})').length, 1)
  assert.equal(peligrosas('spawnSync("taskkill", ["/PID", String(pid)], { timeout: 10_000 })').length, 1)
  assert.equal(peligrosas('spawnSync("ps", ["-A"], { encoding: "utf8", timeout: 5_000 })').length, 0)
  assert.equal(peligrosas('spawnSync("git", ["status"])').length, 0)
})

test("ningún spawnSync con timeout en opencode/carga ni en las tools que cargan (programa, platformio)", () => {
  const archivos = [
    ...readdirSync(join(REPO, "opencode/carga"))
      .filter((n) => n.endsWith(".ts"))
      .map((n) => join(REPO, "opencode/carga", n)),
    join(REPO, "opencode/tool/programa.ts"),
    join(REPO, "opencode/tool/platformio.ts"),
  ]
  assert.ok(archivos.length > 10, "se leyeron los archivos")
  for (const archivo of archivos) assert.deepEqual(peligrosas(readFileSync(archivo, "utf8")), [], archivo)
})
