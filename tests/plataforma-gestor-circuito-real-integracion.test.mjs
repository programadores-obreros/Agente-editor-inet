// Las dos mitades de verdad, juntas: el gestor con el circuito REAL de la carpeta,
// contra el EMULADOR de la plataforma Tecnia Lab. Corre con:
//   TECNIA_EMULADOR_SESIONES=/ruta/al/sesiones.json node --test tests/plataforma-gestor-circuito-real-integracion.test.mjs
//
// QUÉ CIERRA. Había dos pruebas, cada una con una mitad de mentira:
//   - `plataforma-gestor-integracion.test.mjs`: plataforma de verdad (emulador),
//     circuito de mentira.
//   - `plataforma-gestor-con-circuito-real.test.mjs`: circuito de verdad (motor y
//     archivos), plataforma de mentira (un mapa en memoria).
// Acá no hay ninguna de mentira de este lado: `crearGestor` con
// `crearCircuitoDeLaCarpeta`, el servicio real del proyecto, `fetch` real, y del
// otro lado las funciones de la plataforma corriendo en su emulador. Es el mismo
// recorrido de dos compus que la segunda prueba.
//
// SIN LA VARIABLE NO CORRE, Y LO DICE. Un salteo NO es un verde. No corre en CI.
// Cómo se consigue el archivo de sesiones, y por qué hay que sembrar sesiones
// nuevas antes de cada corrida (60 pedidos por minuto por sesión): encabezado de
// `plataforma-gestor-integracion.test.mjs`.
//
// SÓLO HABLA CON ESTA MÁQUINA: con una dirección que no sea `http://127.0.0.1` o
// `http://localhost`, falla antes de mandar nada.
//
// PRIMERA CORRIDA: 3/12/2026, contra el emulador de `sgi-cenet` en `ee42d6f`. Pasó a
// la primera. Como un verde a la primera no dice si la prueba mide algo, se
// corrieron contra el emulador las mismas nueve mutaciones de la prueba hermana
// (cuatro en el gestor, cinco en el circuito de la carpeta), con sesiones nuevas en
// cada corrida: las nueve rojas, ninguna salteada.
//
// QUÉ NO PRUEBA. La plataforma publicada (es el emulador), Windows, la ventana del
// circuito abierta, ni la herramienta que le expone esto al chat (no está escrita).

import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { REPO, nuevoDir, op, canonicalizar } from "./phase2-helpers.mjs"

const VARIABLE = "TECNIA_EMULADOR_SESIONES"
const SIN_EMULADOR = `no está definida ${VARIABLE}: esta prueba necesita el emulador de la plataforma (ver el encabezado del archivo). NO se probó la integración.`

const { crearGestor } = await import(join(REPO, "opencode/plataforma/gestor-proyectos.ts"))
const { crearCircuitoDeLaCarpeta } = await import(join(REPO, "opencode/plataforma/circuito-de-la-carpeta.ts"))
const { leerAnotado, huellaDe } = await import(join(REPO, "opencode/plataforma/proyecto-en-cuenta.ts"))
const { guardarSesionLocal } = await import(join(REPO, "opencode/plataforma/sesion-local.ts"))
const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))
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

/** Una «compu» entera: su sesión, su carpeta de proyecto, el motor real y los puertos reales. */
function compu(t, nombre, sesion) {
  const raiz = nuevoDir(`integracion-real-${nombre}`)
  const carpeta = join(raiz, "config")
  const dirDatos = join(raiz, "proyecto", ".tecnia-vista-fisica")
  mkdirSync(carpeta, { recursive: true })
  mkdirSync(dirDatos, { recursive: true })
  assert.equal(guardarSesionLocal({ token: sesion.token, cuenta: { nombre: "Docente", email: sesiones.docente.email }, base: API }, carpeta).estado, "guardada")
  const id = "activo"
  const servicio = obtenerServicioDeProyectoConVista({ directorio: dirDatos, idProyecto: id })
  t.after(() => servicio.cerrar())
  const puertos = crearCircuitoDeLaCarpeta({ obtenerServicio: () => servicio, canonicalizar, dirRespaldos: join(dirDatos, "respaldos"), ahora: () => Date.now() })
  const gestor = crearGestor({ fetch: (url, init) => fetch(url, init), api: API, carpeta, dirDatos, ...puertos, decirFecha: (ms) => `<fecha ${ms}>`, ahora: () => Date.now() })
  const aplicar = (tipo, payload) => {
    const r = servicio.aplicar(op(tipo, payload, servicio.snapshot().revision))
    assert.equal(r.ok, true, JSON.stringify(r.motivos))
  }
  const conSesion = { fetch: (url, init) => fetch(url, init), base: API, token: async () => sesion.token }
  return { gestor, dirDatos, aplicar, conSesion, disco: () => readFileSync(join(dirDatos, `${id}.json`), "utf8") }
}

const nombreUnico = (base) => `${base} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

test("integración con circuito real: dos compus y una cuenta, contra el emulador", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, "a", sesiones.docente.sesiones[0])
  const b = compu(t, "b", sesiones.docente.sesiones[1])
  const nombre = nombreUnico("Semáforo real")
  /** Lo que hay en la cuenta, leído desde la otra sesión del mismo docente. */
  const enCuenta = async (id) => {
    const r = await remotos.leerProyecto(b.conSesion, id)
    assert.equal(r.estado, "ok", JSON.stringify(r))
    return r.proyecto
  }

  // ── A arma un circuito con el motor de verdad y lo guarda ──
  a.aplicar("SetPlaca", { placa: "esp32-devkit-v1" })
  a.aplicar("AgregarComponente", { tipo: "led" })
  const deA = a.disco()
  assert.match(await a.gestor.guardar({ nombre }), new RegExp(`^Guardé el proyecto «${nombre}» en la cuenta\\. La plataforma lo confirmó\\.`))
  const id = leerAnotado(a.dirDatos).guardado.proyectoId
  let p = await enCuenta(id)
  assert.equal(p.irJson, deA, "la plataforma guardó y devuelve el texto del archivo, carácter por carácter")
  assert.equal(p.version, 1)
  assert.match(p.resumen, /ESP32/, "el resumen que armó este lado pasó los controles de la plataforma")

  // ── B tiene OTRO circuito sin guardar: el bot avisa antes de pisarlo ──
  b.aplicar("SetPlaca", { placa: "arduino-uno" })
  b.aplicar("AgregarComponente", { tipo: "led" })
  b.aplicar("AgregarComponente", { tipo: "led" })
  const deB = b.disco()
  assert.match(await b.gestor.abrir({ id }), /^NO abrí nada: el circuito que hay ahora en esta carpeta NO está guardado en la cuenta\./)
  assert.equal(b.disco(), deB, "el aviso no tocó nada")

  const abierto = await b.gestor.abrir({ id, confirmar: true })
  assert.match(abierto, new RegExp(`^Abrí «${nombre}» en esta carpeta`))
  const copias = readdirSync(join(b.dirDatos, "respaldos"))
  assert.equal(copias.length, 1)
  assert.equal(readFileSync(join(b.dirDatos, "respaldos", copias[0]), "utf8"), deB, "la copia es el circuito que B tenía, entero")
  assert.equal(JSON.parse(b.disco()).placa, "esp32-devkit-v1")
  assert.notEqual(b.disco(), deA, "precondición: la revisión local hace que el texto de la carpeta no sea el de la cuenta")
  const anotado = leerAnotado(b.dirDatos).guardado
  assert.equal(anotado.huella, huellaDe(b.disco()))
  assert.equal(anotado.huellaEnCuenta, huellaDe(deA))

  // ── Guardar sin haber tocado nada NO crea una versión en la plataforma ──
  assert.match(await b.gestor.guardar(), /ya está guardado en la cuenta y es igual al circuito de esta carpeta/)
  p = await enCuenta(id)
  assert.equal(p.version, 1)
  assert.equal(p.irJson, deA)

  // ── B cambia y guarda: versión 2, con el texto de B ──
  b.aplicar("AgregarComponente", { tipo: "led" })
  assert.match(await b.gestor.guardar(), new RegExp(`^Guardé los cambios de «${nombre}» en la cuenta; la plataforma lo confirmó\\.`))
  p = await enCuenta(id)
  assert.equal(p.version, 2)
  assert.equal(p.irJson, b.disco())

  // ── A abre lo nuevo sin aviso, y una segunda vez no hace nada ──
  assert.match(await a.gestor.abrir(), new RegExp(`^Abrí «${nombre}» en esta carpeta`))
  assert.equal(JSON.parse(a.disco()).componentes.length, 2)
  assert.equal(leerAnotado(a.dirDatos).guardado.version, 2)
  assert.match(await a.gestor.abrir(), /ya es lo que está abierto en esta carpeta/)

  // ── A guarda la 3; el guardado atrasado de B no la pisa ──
  a.aplicar("AgregarComponente", { tipo: "led" })
  assert.match(await a.gestor.guardar(), new RegExp(`^Guardé los cambios de «${nombre}»`))
  b.aplicar("AgregarComponente", { tipo: "led" })
  assert.doesNotMatch(await b.gestor.guardar(), /^Guardé/)
  p = await enCuenta(id)
  assert.equal(p.version, 3, "B no pisó lo de A")
  assert.equal(p.irJson, a.disco())
})
