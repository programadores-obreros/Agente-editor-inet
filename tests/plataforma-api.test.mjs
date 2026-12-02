// Pruebas de `opencode/plataforma/api.ts`: la fila de un pedido con sesión por vez.
//
// QUÉ PROTEGEN. La obligación 19 del agregado 4 del contrato del gestor: el bot no
// manda dos pedidos a la vez con el mismo token. Sin la fila, dos herramientas
// llamadas juntas por el agente compiten por el contador del límite de frecuencia
// de la plataforma (segundos de demora; una vez, un 500 en el emulador).
//
// CÓMO SE MIDE. El `fetch` falso anota cuántos pedidos están en vuelo a la vez y
// no contesta hasta que la prueba lo suelta. Así «de a uno» se mide en el mundo
// (cuántos entraron al fetch), no en el orden en que resolvieron las promesas.
//
// HISTORIA: LA PRIMERA VERSIÓN SE COLGABA EN VEZ DE PONERSE ROJA (2/12/2026). Al
// verificarlas por mutación, sacar el «sin token no sale nada» dejaba la corrida
// colgada: el pedido de más entraba al `fetch` falso, nadie lo soltaba, y como la
// fila es una sola por proceso, las pruebas de atrás esperaban para siempre. Una
// prueba que se cuelga no dice qué se rompió. Por eso cada prueba suelta al terminar
// todo lo que dejó en vuelo (`t.after`), y lo que «no tiene que salir» se comprueba
// contando lo que entró ANTES de esperar la respuesta.
//
// VERIFICADAS POR MUTACIÓN el 2/12/2026, seis mutaciones, las seis rojas.

import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, readdirSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const { pedir, pedirSinSesion } = await import(join(REPO, "opencode/plataforma/api.ts"))

/** Deja correr todo lo que ya está listo para correr, sin esperar tiempo de reloj. */
const respirar = () => new Promise((r) => setImmediate(r))

function fetchManual(t) {
  const estado = { enVuelo: 0, maximo: 0, entraron: [], soltar: [] }
  // Pase lo que pase en la prueba, no queda nada en vuelo trabando la fila.
  t.after(() => estado.soltar.forEach((soltar) => soltar()))
  const fetch = (url, init) => {
    estado.enVuelo++
    estado.maximo = Math.max(estado.maximo, estado.enVuelo)
    estado.entraron.push({ ruta: url.slice("http://x".length), autorizacion: init.headers.Authorization })
    return new Promise((resolver, rechazar) => {
      let suelto = false
      estado.soltar.push((modo = "ok") => {
        if (suelto) return
        suelto = true
        estado.enVuelo--
        if (modo === "tirar") rechazar(new Error("se cortó"))
        else resolver({ status: 200, text: async () => "{}" })
      })
    })
  }
  return { estado, fetch }
}

test("pedir: cinco pedidos lanzados juntos salen de a uno y en el orden en que se pidieron", async (t) => {
  const { estado, fetch } = fetchManual(t)
  const deps = { fetch, base: "http://x", token: async () => "tok" }
  const promesas = [1, 2, 3, 4, 5].map((n) => pedir(deps, "GET", `/p${n}`))
  for (let n = 1; n <= 5; n++) {
    await respirar()
    assert.equal(estado.entraron.length, n, `con ${n - 1} contestados, entró uno más y sólo uno`)
    assert.equal(estado.enVuelo, 1)
    estado.soltar[n - 1]()
  }
  const respuestas = await Promise.all(promesas)
  assert.equal(estado.maximo, 1, "nunca hubo dos en vuelo")
  assert.deepEqual(estado.entraron.map((e) => e.ruta), ["/p1", "/p2", "/p3", "/p4", "/p5"])
  assert.ok(respuestas.every((r) => r.tipo === "http" && r.respuesta.status === 200))
})

test("pedir: la fila es una sola aunque los pedidos vengan de dependencias distintas (dos herramientas)", async (t) => {
  const { estado, fetch } = fetchManual(t)
  const a = pedir({ fetch, base: "http://x", token: async () => "tok" }, "GET", "/gestor")
  const b = pedir({ fetch, base: "http://x", token: async () => "tok" }, "GET", "/memoria")
  await respirar()
  assert.equal(estado.entraron.length, 1)
  estado.soltar[0]()
  await respirar()
  assert.equal(estado.entraron.length, 2)
  estado.soltar[1]()
  await Promise.all([a, b])
  assert.equal(estado.maximo, 1)
})

test("pedir: un pedido que falla no deja trabados a los que esperan atrás", async (t) => {
  const { estado, fetch } = fetchManual(t)
  const deps = { fetch, base: "http://x", token: async () => "tok" }
  const primero = pedir(deps, "GET", "/a")
  const segundo = pedir(deps, "GET", "/b")
  await respirar()
  estado.soltar[0]("tirar")
  assert.deepEqual(await primero, { tipo: "falla", falla: { estado: "sin-conexion", detalle: "no se pudo conectar" } })
  await respirar()
  assert.equal(estado.entraron.length, 2, "el segundo salió igual")
  estado.soltar[1]()
  assert.equal((await segundo).tipo, "http")
})

test("pedir: el token se lee cuando llega el turno, no al encolar", async (t) => {
  // Si se cerró la sesión mientras el pedido esperaba, no sale con el token viejo.
  const { estado, fetch } = fetchManual(t)
  let token = "viejo"
  const deps = { fetch, base: "http://x", token: async () => token }
  const primero = pedir(deps, "GET", "/a")
  const segundo = pedir(deps, "GET", "/b")
  const tercero = pedir(deps, "GET", "/c")
  await respirar()
  token = "nuevo"
  estado.soltar[0]()
  await respirar()
  assert.equal(estado.entraron[1].autorizacion, "Bearer nuevo")
  token = ""
  estado.soltar[1]()
  await Promise.all([primero, segundo])
  await respirar()
  // Se cuenta lo que entró ANTES de esperar la respuesta: si saliera, quedaría en vuelo.
  assert.equal(estado.entraron.length, 2, "sin token no sale nada")
  assert.deepEqual(await tercero, { tipo: "falla", falla: { estado: "sesion-invalida" } })
})

test("pedirSinSesion no pasa por la fila: no lleva token y no compite por su contador", async (t) => {
  const { estado, fetch } = fetchManual(t)
  const conSesion = pedir({ fetch, base: "http://x", token: async () => "tok" }, "GET", "/a")
  await respirar()
  const sinSesion = pedirSinSesion({ fetch, base: "http://x" }, "POST", "/canje", {})
  await respirar()
  assert.equal(estado.entraron.length, 2, "salió sin esperar al que está en vuelo")
  assert.equal(estado.entraron[1].autorizacion, undefined)
  estado.soltar[0]()
  estado.soltar[1]()
  await Promise.all([conSesion, sinSesion])
})

test("el token de la sesión se arma en un solo lugar: fuera de api.ts nadie escribe la cabecera", () => {
  // La fila vale porque todo pedido con sesión pasa por `pedir`. Si otro archivo
  // armara su propio `Authorization`, saldría por el costado.
  const armar = (dir) =>
    readdirSync(join(REPO, dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? armar(join(dir, e.name)) : e.name.endsWith(".ts") ? [join(dir, e.name)] : [],
    )
  const archivos = armar("opencode").filter((a) => !a.includes("node_modules"))
  assert.ok(archivos.includes(join("opencode", "plataforma", "api.ts")), "la búsqueda tiene que haber visto api.ts")
  const conCabecera = archivos.filter((a) => /Authorization|Bearer /.test(readFileSync(join(REPO, a), "utf8")))
  assert.deepEqual(conCabecera, [join("opencode", "plataforma", "api.ts")])
})
