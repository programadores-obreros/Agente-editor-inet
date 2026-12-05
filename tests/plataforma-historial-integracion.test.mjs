// El historial de versiones (agregado 7 del contrato) contra el EMULADOR de la plataforma.
// Corre con:
//   TECNIA_EMULADOR_SESIONES=/ruta/al/sesiones.json node --test tests/plataforma-historial-integracion.test.mjs
//
// Es la misma idea que `plataforma-gestor-integracion.test.mjs` (leé su encabezado: sin
// la variable se saltea y lo dice, sólo habla con 127.0.0.1, un rojo es un hallazgo y no
// se adapta el archivo para que dé verde). Va en un archivo aparte, y se corre con
// sesiones recién sembradas, porque la prueba de la ventana de 10 hace más de una docena
// de guardados: junto con el otro archivo pasaría los 60 pedidos por minuto por sesión.
//
// PIDE `sgi-cenet` en ced59e5 o posterior: el historial (agregado 7) con la ventana
// estricta actual−10 … actual−1.

import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const VARIABLE = "TECNIA_EMULADOR_SESIONES"
const SIN_EMULADOR = `no está definida ${VARIABLE}: esta prueba necesita el emulador de la plataforma (ver el encabezado del archivo). NO se probó el historial.`

const { crearGestor } = await import(join(REPO, "opencode/plataforma/gestor-proyectos.ts"))
const { leerAnotado, huellaDe } = await import(join(REPO, "opencode/plataforma/proyecto-en-cuenta.ts"))
const { guardarSesionLocal } = await import(join(REPO, "opencode/plataforma/sesion-local.ts"))
const remotos = await import(join(REPO, "opencode/plataforma/proyectos-remotos.ts"))

function leerSesiones() {
  const ruta = process.env[VARIABLE]?.trim()
  if (!ruta) return null
  const doc = JSON.parse(readFileSync(ruta, "utf8"))
  const url = new URL(doc.botApi)
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`la dirección del archivo de sesiones (${url.origin}) no es de esta máquina: no corro`)
  }
  assert.equal(doc.docente.sesiones.length, 2, "hacen falta dos sesiones del mismo docente")
  return doc
}

const sesiones = leerSesiones()
const API = sesiones ? sesiones.botApi.replace(/\/$/, "") : ""
const omitir = { skip: sesiones ? false : SIN_EMULADOR }

/** Un circuito distinto por número, para reconocer cada versión por su texto. */
const ir = (n) => `{"componentes":[],"id":"activo","placa":"esp32-devkit-v1","revision":${n},"schemaVersion":"1.0.0"}`
const resumen = (n) => `Placa: ESP32 DevKit.\nPiezas: ninguna todavía (guardado ${n}).\nEstado: Todavía le falta algo.`
const decirFecha = (ms) => `<${ms}>`
const nombreUnico = (base) => `${base} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Una «compu» con su sesión y su carpeta; el circuito de la carpeta es `estado.irJson`. */
function compu(t, sesion) {
  const raiz = mkdtempSync(join(tmpdir(), "tecnia-historial-"))
  t.after(() => rmSync(raiz, { recursive: true, force: true }))
  const carpeta = join(raiz, "config")
  const datos = join(raiz, "proyecto", ".tecnia-vista-fisica")
  mkdirSync(carpeta, { recursive: true })
  mkdirSync(datos, { recursive: true })
  assert.equal(guardarSesionLocal({ token: sesion.token, cuenta: { nombre: "Docente", email: sesiones.docente.email }, base: API }, carpeta).estado, "guardada")
  const estado = { irJson: ir(1), resumen: resumen(1), copias: [] }
  const gestor = crearGestor({
    fetch: (url, init) => fetch(url, init),
    api: API,
    carpeta,
    dirDatos: datos,
    leerCircuito: () => ({ estado: "ok", irJson: estado.irJson, resumen: estado.resumen, vacio: false }),
    respaldar: (irJson) => {
      estado.copias.push(irJson)
      return { estado: "ok", ruta: `copia-${estado.copias.length}.json` }
    },
    // Como el motor de verdad: el circuito queda en la carpeta con OTRO número de revisión.
    reemplazarCircuito: (irJson) => {
      estado.irJson = irJson.replace(/"revision":\d+/, '"revision":77')
      return { estado: "ok", irJson: estado.irJson }
    },
    decirFecha,
    ahora: () => Date.now(),
  })
  const conSesion = { fetch: (url, init) => fetch(url, init), base: API, token: async () => sesion.token }
  return { gestor, estado, dirDatos: datos, conSesion, etiqueta: sesion.etiqueta }
}

/** Guarda desde el bot las versiones 1..n, cada una con su circuito y su resumen. */
async function guardarHasta(a, n, nombre) {
  for (let i = 1; i <= n; i++) {
    a.estado.irJson = ir(i)
    a.estado.resumen = resumen(i)
    const texto = i === 1 ? await a.gestor.guardar({ nombre }) : await a.gestor.guardar()
    assert.match(texto, /^Guard[ée]/, `guardado ${i}: ${texto}`)
  }
  const g = leerAnotado(a.dirDatos).guardado
  assert.equal(g.version, n)
  return g.proyectoId
}

test("historial: la lista trae las anteriores, de la más nueva a la más vieja, sin la actual; cada una con su circuito tal cual", omitir, async (t) => {
  const a = compu(t, sesiones.docente.sesiones[0])
  const id = await guardarHasta(a, 3, nombreUnico("Historial"))

  const lista = await remotos.listarVersiones(a.conSesion, id)
  assert.equal(lista.estado, "ok", JSON.stringify(lista))
  assert.equal(lista.tope, 10)
  assert.deepEqual(lista.versiones.map((v) => v.version), [2, 1], "sin la actual (la 3), la más nueva primero")
  assert.deepEqual(lista.versiones.map((v) => v.resumen), [resumen(2), resumen(1)])
  for (const v of lista.versiones) assert.equal(v.etiquetaCompu, a.etiqueta)

  for (const n of [1, 2]) {
    const leida = await remotos.leerVersion(a.conSesion, id, n)
    assert.equal(leida.estado, "ok", JSON.stringify(leida))
    assert.equal(leida.version.irJson, ir(n), `la versión ${n} vuelve carácter por carácter`)
    assert.equal(leida.version.resumen, resumen(n))
    assert.equal(leida.version.irEsquema, "1.0.0")
  }
  assert.deepEqual(await remotos.leerVersion(a.conSesion, id, 3), { estado: "sin-version" }, "la actual no se lee como versión anterior")
  assert.deepEqual(await remotos.leerVersion(a.conSesion, id, 4), { estado: "sin-version" }, "una que todavía no existe")

  const texto = await a.gestor.versiones()
  assert.match(texto, /- Versión 2: guardada el <\d+>/)
  assert.match(texto, /- Versión 1: guardada el <\d+>/)
  assert.ok(texto.indexOf("Versión 2") < texto.indexOf("Versión 1"), "el bot las dice en el mismo orden")
  assert.doesNotMatch(texto, /Versión 3:/)
})

test("historial: volver a la 1 deja la carpeta y la cuenta con ese circuito, como versión nueva; la que había pasa al historial", omitir, async (t) => {
  const a = compu(t, sesiones.docente.sesiones[0])
  const nombre = nombreUnico("Volver")
  const id = await guardarHasta(a, 3, nombre)

  const texto = await a.gestor.volver({ version: 1 })
  assert.match(texto, new RegExp(`^Volví «${nombre}» a .*: quedó en la cuenta como la versión 4, y la plataforma lo confirmó\\. La que había hasta ahora \\(la 3\\) no se perdió: pasó al historial\\.`), texto)
  assert.equal(a.estado.irJson, ir(1).replace('"revision":1', '"revision":77'), "en la carpeta quedó el circuito de la versión 1")

  const actual = await remotos.leerProyecto(a.conSesion, id)
  assert.equal(actual.estado, "ok")
  assert.equal(actual.proyecto.version, 4)
  assert.equal(actual.proyecto.irJson, a.estado.irJson, "la cuenta tiene lo mismo que la carpeta")

  const lista = await remotos.listarVersiones(a.conSesion, id)
  assert.deepEqual(lista.versiones.map((v) => v.version), [3, 2, 1])
  assert.equal((await remotos.leerVersion(a.conSesion, id, 3)).version.irJson, ir(3), "la que había no se perdió")

  const anotado = leerAnotado(a.dirDatos).guardado
  assert.equal(anotado.version, 4)
  assert.equal(anotado.huella, huellaDe(a.estado.irJson))
  assert.match(await a.gestor.guardar(), /ya está guardado en la cuenta y es igual al circuito de esta carpeta/, "después de volver, la carpeta y la cuenta están al día")
})

test("historial: la ventana es de 10; con 12 guardados la 1 ya rotó y el bot lo dice sin tocar nada", omitir, async (t) => {
  const a = compu(t, sesiones.docente.sesiones[1])
  const id = await guardarHasta(a, 12, nombreUnico("Ventana"))

  const lista = await remotos.listarVersiones(a.conSesion, id)
  assert.equal(lista.estado, "ok", JSON.stringify(lista))
  assert.deepEqual(lista.versiones.map((v) => v.version), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2], "como mucho 10, sin la actual")
  assert.deepEqual(await remotos.leerVersion(a.conSesion, id, 1), { estado: "sin-version" }, "fuera de la ventana")
  assert.equal((await remotos.leerVersion(a.conSesion, id, 2)).version.irJson, ir(2), "la más vieja de la ventana")

  const antes = a.estado.irJson
  const texto = await a.gestor.volver({ version: 1 })
  assert.match(texto, /^La versión 1 no está en el historial de la cuenta/)
  assert.equal(a.estado.irJson, antes, "la carpeta no se tocó")
  assert.equal(a.estado.copias.length, 0, "ni hizo falta copia")
  assert.equal((await remotos.leerProyecto(a.conSesion, id)).proyecto.version, 12, "la cuenta no se tocó")
})

test("historial: el 409 trae nombre y resumen de lo que hay en la cuenta", omitir, async (t) => {
  const a = compu(t, sesiones.docente.sesiones[0])
  const nombre = nombreUnico("Conflicto")
  const id = await guardarHasta(a, 3, nombre)
  // Dos versiones de diferencia: es el 409 tal cual lo manda la plataforma.
  const directo = await remotos.guardarProyecto(a.conSesion, id, { irJson: ir(9), resumen: resumen(9), versionAnterior: 1 })
  assert.deepEqual({ ...directo, actualizado: 0 }, { estado: "conflicto", version: 3, actualizado: 0, etiquetaCompu: a.etiqueta, nombre, resumen: resumen(3) })
  // Una sola de diferencia: el bot relee para saber si fue un guardado propio que se
  // perdió (agregado 3). La primera corrida, el 5/12/2026, encontró que por este camino
  // el conflicto salía SIN nombre ni resumen; era de este lado, no de la plataforma.
  const releido = await remotos.guardarProyecto(a.conSesion, id, { irJson: ir(9), resumen: resumen(9), versionAnterior: 2 })
  assert.deepEqual({ ...releido, actualizado: 0 }, { estado: "conflicto", version: 3, actualizado: 0, etiquetaCompu: a.etiqueta, nombre, resumen: resumen(3) })
})

test("historial: un proyecto en la papelera no muestra versiones, y el bot dice que se puede recuperar", omitir, async (t) => {
  const a = compu(t, sesiones.docente.sesiones[0])
  const id = await guardarHasta(a, 2, nombreUnico("Papelera"))
  assert.equal((await remotos.mandarAPapelera(a.conSesion, id)).estado, "en-papelera")
  assert.deepEqual(await remotos.listarVersiones(a.conSesion, id), { estado: "en-papelera", recuperable: "si" })
  assert.deepEqual(await remotos.leerVersion(a.conSesion, id, 1), { estado: "en-papelera", recuperable: "si" })
  assert.match(await a.gestor.versiones(), /papelera/)
})
