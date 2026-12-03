// El gestor de proyectos ENTERO con el circuito real: dos compus, una cuenta.
//
// QUÉ CIERRA. Las pruebas del gestor (`plataforma-gestor-proyectos.test.mjs`) usan un
// circuito de mentira, y las del circuito (`plataforma-circuito-de-la-carpeta.test.mjs`)
// no usan el gestor. Acá van juntos: `crearGestor` con `crearCircuitoDeLaCarpeta`,
// sobre el servicio real del proyecto y archivos reales, en la misma disposición de
// carpetas que arma Tecnia Bot (`.tecnia-vista-fisica/` con el proyecto, lo anotado
// y las copias).
//
// QUÉ ES DE MENTIRA: la plataforma. Es un mapa en memoria que respeta lo que el
// contrato dice de crear, volver a guardar con `versionAnterior`, y leer. NO es el
// emulador: lo que la plataforma real hace con estos pedidos lo prueba
// `plataforma-gestor-integracion.test.mjs`, que sigue usando un circuito de mentira.
// Las dos mitades juntas contra el emulador las corre
// `plataforma-gestor-circuito-real-integracion.test.mjs` (sólo con el emulador levantado).
//
// LO QUE MÁS IMPORTA DE ESTA PRUEBA: después de abrir, el texto del archivo NO es
// el de la cuenta (cambia la revisión). Si el gestor comparara un solo texto, el
// primer «guardar» después de abrir crearía una versión nueva sin que nadie haya
// tocado nada, o daría por distinto lo que es igual. Por eso lo anotado lleva dos
// huellas, y acá se ve con el motor de verdad.
//
// VERIFICADA POR MUTACIÓN el 2/12/2026: nueve mutaciones, cuatro en el gestor (las
// dos huellas) y cinco en el circuito de la carpeta. Las nueve rojas.

import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { REPO, nuevoDir, nuevoIdProyecto, op, canonicalizar } from "./phase2-helpers.mjs"
const { crearGestor } = await import(join(REPO, "opencode/plataforma/gestor-proyectos.ts"))
const { crearCircuitoDeLaCarpeta } = await import(join(REPO, "opencode/plataforma/circuito-de-la-carpeta.ts"))
const { leerAnotado, huellaDe } = await import(join(REPO, "opencode/plataforma/proyecto-en-cuenta.ts"))
const { guardarSesionLocal } = await import(join(REPO, "opencode/plataforma/sesion-local.ts"))
const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))
const API = "http://127.0.0.1:18001/demo/region/botApi"
function plataforma() {
  const docs = new Map(); const pedidos = []
  const fetch = async (url, init) => {
    const ruta = url.slice(API.length); const cuerpo = init.body ? JSON.parse(init.body) : undefined
    pedidos.push(`${init.method} ${ruta}`)
    const m = /^\/proyectos\/([A-Za-z0-9_-]{22})$/.exec(ruta)
    const dar = (status, c) => ({ status, text: async () => JSON.stringify(c) })
    if (!m) throw new Error("ruta inesperada " + ruta)
    const d = docs.get(m[1])
    if (init.method === "GET") return d ? dar(200, { esquema: 1, id: m[1], ...d, actualizado: 1_764_590_000_000, etiquetaCompu: "OTRA" }) : dar(404, { error: "sin-proyecto" })
    if (init.method === "PUT") {
      if (cuerpo.versionAnterior === 0) { if (d) return dar(409, { error: "conflicto", version: d.version, actualizado: 1, etiquetaCompu: "OTRA" }); docs.set(m[1], { nombre: cuerpo.nombre, irJson: cuerpo.irJson, resumen: cuerpo.resumen, version: 1 }); return dar(200, { version: 1 }) }
      if (!d) return dar(404, { error: "sin-proyecto" })
      if (d.version !== cuerpo.versionAnterior) return dar(409, { error: "conflicto", version: d.version, actualizado: 1, etiquetaCompu: "OTRA" })
      docs.set(m[1], { ...d, irJson: cuerpo.irJson, resumen: cuerpo.resumen, version: d.version + 1 }); return dar(200, { version: d.version + 1 })
    }
    throw new Error("metodo inesperado")
  }
  return { docs, pedidos, fetch }
}
function compu(t, nube, nombre) {
  const raiz = nuevoDir(`e2e-${nombre}`)
  const carpeta = join(raiz, "config"); const dirDatos = join(raiz, "proyecto", ".tecnia-vista-fisica")
  mkdirSync(carpeta, { recursive: true }); mkdirSync(dirDatos, { recursive: true })
  assert.equal(guardarSesionLocal({ token: "tok", cuenta: { nombre: "D", email: "d@example.com" }, base: API }, carpeta).estado, "guardada")
  const id = "activo"
  const servicio = obtenerServicioDeProyectoConVista({ directorio: dirDatos, idProyecto: id })
  t.after(() => servicio.cerrar())
  const puertos = crearCircuitoDeLaCarpeta({ obtenerServicio: () => servicio, canonicalizar, dirRespaldos: join(dirDatos, "respaldos"), ahora: () => 1_764_600_000_000 })
  const gestor = crearGestor({ fetch: nube.fetch, api: API, carpeta, dirDatos, ...puertos, decirFecha: (ms) => `<fecha ${ms}>`, ahora: () => 1_764_600_000_000 })
  const aplicar = (tipo, payload) => { const r = servicio.aplicar(op(tipo, payload, servicio.snapshot().revision)); assert.equal(r.ok, true, JSON.stringify(r.motivos)) }
  return { gestor, servicio, dirDatos, aplicar, disco: () => readFileSync(join(dirDatos, `${id}.json`), "utf8") }
}
const AHORA = 1_764_600_000_000

test("dos compus y una cuenta: guardar en una, abrir en la otra, cambiar, y volver a abrir en la primera", async (t) => {
  const nube = plataforma()
  const a = compu(t, nube, "a")
  const b = compu(t, nube, "b")

  // ── Compu A arma un circuito y lo guarda ──
  a.aplicar("SetPlaca", { placa: "esp32-devkit-v1" })
  a.aplicar("AgregarComponente", { tipo: "led" })
  const deA = a.disco()
  assert.match(await a.gestor.guardar({ nombre: "Semáforo" }), /^Guardé el proyecto «Semáforo» en la cuenta\. La plataforma lo confirmó\./)
  assert.equal(nube.docs.size, 1)
  const id = [...nube.docs.keys()][0]
  assert.equal(nube.docs.get(id).irJson, deA, "a la cuenta viajó el texto del archivo")
  assert.match(nube.docs.get(id).resumen, /ESP32/)

  // ── Compu B tiene OTRO circuito, sin guardar ──
  b.aplicar("SetPlaca", { placa: "arduino-uno" })
  b.aplicar("AgregarComponente", { tipo: "led" })
  b.aplicar("AgregarComponente", { tipo: "led" })
  const deB = b.disco()

  const aviso = await b.gestor.abrir({ id })
  assert.match(aviso, /^NO abrí nada: el circuito que hay ahora en esta carpeta NO está guardado en la cuenta\./)
  assert.equal(b.disco(), deB, "el aviso no tocó nada")
  assert.deepEqual(readdirSync(b.dirDatos).includes("respaldos"), false, "ni dejó copia todavía")

  const abierto = await b.gestor.abrir({ id, confirmar: true })
  assert.match(abierto, /^Abrí «Semáforo» en esta carpeta/)
  const copias = readdirSync(join(b.dirDatos, "respaldos"))
  assert.equal(copias.length, 1)
  assert.ok(abierto.includes(join(b.dirDatos, "respaldos", copias[0])), "le dice al docente dónde quedó la copia")
  assert.equal(readFileSync(join(b.dirDatos, "respaldos", copias[0]), "utf8"), deB, "la copia es el circuito que B tenía, entero")

  // El circuito de B ahora es el de A, pero el TEXTO no es el de la cuenta.
  const enB = JSON.parse(b.disco())
  assert.equal(enB.placa, "esp32-devkit-v1")
  assert.equal(enB.componentes.length, 1)
  assert.notEqual(b.disco(), deA, "precondición de lo que sigue: la revisión local hace que el texto difiera")
  const anotado = leerAnotado(b.dirDatos).guardado
  assert.equal(anotado.proyectoId, id)
  assert.equal(anotado.version, 1)
  assert.equal(anotado.huella, huellaDe(b.disco()), "la huella local es la de lo que quedó en el archivo")
  assert.equal(anotado.huellaEnCuenta, huellaDe(deA), "y aparte, la de lo que hay en la cuenta")

  // ── Guardar sin haber tocado nada NO crea una versión ──
  assert.match(await b.gestor.guardar(), /ya está guardado en la cuenta y es igual al circuito de esta carpeta/)
  assert.equal(nube.docs.get(id).version, 1)
  assert.equal(nube.docs.get(id).irJson, deA, "la cuenta sigue con el texto de A")

  // ── B cambia el circuito y guarda: versión 2 ──
  b.aplicar("AgregarComponente", { tipo: "led" })
  assert.match(await b.gestor.guardar(), /^Guardé los cambios de «Semáforo» en la cuenta; la plataforma lo confirmó\./)
  assert.equal(nube.docs.get(id).version, 2)
  assert.equal(nube.docs.get(id).irJson, b.disco())
  assert.equal(leerAnotado(b.dirDatos).guardado.huellaEnCuenta, undefined, "después de guardar, cuenta y carpeta tienen el mismo texto")

  // ── A, que no cambió nada desde que guardó, abre lo nuevo sin que le pregunten ──
  const enA = await a.gestor.abrir()
  assert.match(enA, /^Abrí «Semáforo» en esta carpeta/, "lo de A estaba guardado: no hay nada que avisar")
  assert.equal(JSON.parse(a.disco()).componentes.length, 2)
  assert.equal(leerAnotado(a.dirDatos).guardado.version, 2)
  assert.match(await a.gestor.abrir(), /ya es lo que está abierto en esta carpeta/)

  // ── Y si A cambia y guarda mientras B sigue en la versión 2, no hay conflicto falso ──
  a.aplicar("AgregarComponente", { tipo: "led" })
  assert.match(await a.gestor.guardar(), /^Guardé los cambios de «Semáforo»/)
  assert.equal(nube.docs.get(id).version, 3)
  // B quedó atrás: su guardar tiene que ver el conflicto, no pisar.
  b.aplicar("AgregarComponente", { tipo: "led" })
  const conflicto = await b.gestor.guardar()
  assert.doesNotMatch(conflicto, /^Guardé/)
  assert.equal(nube.docs.get(id).version, 3, "B no pisó lo de A")
  assert.equal(nube.docs.get(id).irJson, a.disco())
})
