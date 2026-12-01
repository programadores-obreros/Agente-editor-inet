// `reemplazar`: el motor cambia el proyecto ENTERO por otro (abrir un proyecto traído
// de la cuenta del docente). Decisión D-26 del 1/12/2026.
// Corre con: node --test tests/nucleo-motor-reemplazar.test.mjs
//
// POR QUÉ ESTE ARCHIVO. Es la única entrada del motor que no es un lote de
// operaciones, y toca la tesis del núcleo: una sola autoridad de mutación, persiste
// primero, nunca un cambio a ciegas. Cada test de acá cuida una de las cosas que los
// otros dos caminos estudiados rompían:
//   - escribir el archivo por fuera dejaba a la ventana abierta con el proyecto viejo
//     y podía pisar en silencio (acá: la revisión sube, se notifica, y una
//     `baseRevision` vieja se rechaza aunque coincida por azar);
//   - rearmar con operaciones no dejaba el proyecto igual a lo guardado (acá: se
//     conserva todo salvo `id` y `revision`).
//
// QUÉ SE MIDE. El disco, además de lo que el motor dice: cada caso que afirma «no
// cambió nada» relee el archivo, y cada caso que afirma «quedó» cierra el servicio y
// lo vuelve a abrir desde el disco.
//
// MUTACIONES que ponen rojo este archivo: ver el cuerpo del commit que lo agregó.

import { test } from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { REPO, obtenerServicioDeProyecto, nuevoDir, nuevoIdProyecto, op, prepararProyectoConLed, canonicalizar, catalogo, GPIO_Y } from "./phase2-helpers.mjs"

const { crearMotorDeProyecto } = await import(join(REPO, "opencode/nucleo/motor.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { avisoDeCambioDeCatalogo, IDENTIDADES_HEREDADAS } = await import(join(REPO, "opencode/nucleo/identidad-catalogo.ts"))
const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))

const rutaDe = (dir, id) => join(dir, `${id}.json`)
const enDisco = (dir, id) => readFileSync(rutaDe(dir, id), "utf8")

/** Un proyecto «guardado en otra compu»: ESP32 + LED en un pin. Devuelve su texto, como viajaría. */
function proyectoGuardado() {
  const dir = nuevoDir("reemplazar-origen")
  const id = nuevoIdProyecto("origen")
  const { servicio } = prepararProyectoConLed(dir, id)
  const texto = enDisco(dir, id)
  servicio.cerrar()
  return { texto, proyecto: JSON.parse(texto) }
}

/** La carpeta donde se abre: un proyecto distinto, ya con cambios. */
function carpetaDestino() {
  const dir = nuevoDir("reemplazar-destino")
  const id = nuevoIdProyecto("destino")
  const servicio = obtenerServicioDeProyecto({ directorio: dir, idProyecto: id })
  const r = servicio.aplicar(op("SetPlaca", { placa: "arduino-uno" }, servicio.snapshot().revision))
  assert.equal(r.ok, true, JSON.stringify(r.motivos))
  return { dir, id, servicio }
}

/** Comprueba que NADA cambió: ni la memoria ni el disco. */
function sinCambios(destino, antes) {
  assert.equal(canonicalizar(destino.servicio.snapshot().proyecto), antes.memoria, "la memoria no cambió")
  assert.equal(enDisco(destino.dir, destino.id), antes.disco, "el disco no cambió")
}
const foto = (destino) => ({ memoria: canonicalizar(destino.servicio.snapshot().proyecto), disco: enDisco(destino.dir, destino.id) })

// ── lo que tiene que pasar ──────────────────────────────────────────────────

test("reemplazar: el proyecto pasa a ser el importado, con el id de esta carpeta y la revisión local + 1", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const revision = destino.servicio.snapshot().revision
  assert.notEqual(origen.proyecto.id, destino.id, "precondición: los ids son distintos")

  const r = destino.servicio.reemplazar(JSON.parse(origen.texto), revision)
  assert.equal(r.ok, true, JSON.stringify(r.motivos))
  assert.deepEqual([r.baseRevision, r.revisionActual], [revision, revision + 1])
  assert.deepEqual(r.resultadosOperaciones, [])

  const esperado = { ...origen.proyecto, id: destino.id, revision: revision + 1 }
  const snap = destino.servicio.snapshot()
  assert.deepEqual(snap.proyecto, esperado)
  assert.equal(snap.idProyecto, destino.id)
  // Lo que vino se conserva tal cual: placa, piezas con sus ids y pines, contador, catálogo de creación y fecha.
  assert.equal(snap.proyecto.placa, "esp32-devkit-v1")
  assert.deepEqual(snap.proyecto.componentes, origen.proyecto.componentes)
  assert.equal(snap.proyecto.siguienteIdLocal, origen.proyecto.siguienteIdLocal)
  assert.equal(snap.proyecto.catalogoHash, origen.proyecto.catalogoHash)
  assert.deepEqual(snap.proyecto.metadata, origen.proyecto.metadata)
})

test("reemplazar: lo que queda en disco es exactamente eso, y sobrevive a cerrar y volver a abrir", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const revision = destino.servicio.snapshot().revision
  assert.equal(destino.servicio.reemplazar(JSON.parse(origen.texto), revision).ok, true)

  const esperado = canonicalizar({ ...origen.proyecto, id: destino.id, revision: revision + 1 })
  assert.equal(enDisco(destino.dir, destino.id), esperado)
  assert.equal(existsSync(rutaDe(destino.dir, origen.proyecto.id)), false, "no aparece un archivo con el id del importado")

  destino.servicio.cerrar()
  const reabierto = obtenerServicioDeProyecto({ directorio: destino.dir, idProyecto: destino.id, crearSiNoExiste: false })
  assert.equal(canonicalizar(reabierto.snapshot().proyecto), esperado)
})

test("reemplazar: avisa a quien esté suscripto, una vez, con la revisión nueva", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const revision = destino.servicio.snapshot().revision
  const eventos = []
  destino.servicio.suscribir((e) => eventos.push(e))
  destino.servicio.reemplazar(JSON.parse(origen.texto), revision)
  assert.deepEqual(eventos, [{ revision: revision + 1 }])
})

test("reemplazar: después se sigue trabajando normal, y los ids nuevos siguen el contador del proyecto importado", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  destino.servicio.reemplazar(JSON.parse(origen.texto), destino.servicio.snapshot().revision)

  const r = destino.servicio.aplicar(op("AgregarComponente", { tipo: "led" }, destino.servicio.snapshot().revision))
  assert.equal(r.ok, true, JSON.stringify(r.motivos))
  const piezas = destino.servicio.snapshot().proyecto.componentes
  assert.equal(piezas.length, origen.proyecto.componentes.length + 1)
  assert.equal(piezas.at(-1).id, `cmp-${origen.proyecto.siguienteIdLocal}`, "no reusa un id que ya tenía el proyecto importado")
  const r2 = destino.servicio.aplicar(op("AsignarPin", { componente: piezas.at(-1).id, terminal: "anodo", pin: GPIO_Y }, destino.servicio.snapshot().revision))
  assert.equal(r2.ok, true, JSON.stringify(r2.motivos))
})

test("reemplazar: anda también sobre una carpeta que todavía no tenía archivo", () => {
  const origen = proyectoGuardado()
  const dir = nuevoDir("reemplazar-sin-archivo")
  const id = nuevoIdProyecto("vacio")
  const servicio = obtenerServicioDeProyecto({ directorio: dir, idProyecto: id })
  assert.equal(existsSync(rutaDe(dir, id)), false, "precondición: el proyecto nuevo vive en memoria")
  const r = servicio.reemplazar(JSON.parse(origen.texto), 0)
  assert.equal(r.ok, true, JSON.stringify(r.motivos))
  assert.equal(enDisco(dir, id), canonicalizar({ ...origen.proyecto, id, revision: 1 }))
})

// ── la revisión: nadie reemplaza lo que no vio ──────────────────────────────

test("reemplazar: con una revisión vieja se rechaza y no cambia nada, aunque el importado traiga justo esa revisión", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const vieja = destino.servicio.snapshot().revision
  // Alguien cambia el proyecto después de que el agente lo leyó.
  assert.equal(destino.servicio.aplicar(op("AgregarComponente", { tipo: "led" }, vieja)).ok, true)
  const antes = foto(destino)

  // Los casos que escribir el archivo por fuera no veía: el importado trae la MISMA
  // revisión que la actual, o la misma que la base vieja. La revisión del importado
  // no se compara con nada: es un dato de otra carpeta.
  const conLaActual = { ...origen.proyecto, revision: destino.servicio.snapshot().revision }
  const conLaVieja = { ...origen.proyecto, revision: vieja }
  for (const importado of [JSON.parse(origen.texto), conLaActual, conLaVieja]) {
    const r = destino.servicio.reemplazar(importado, vieja)
    assert.equal(r.ok, false)
    assert.deepEqual(r.motivos.map((m) => m.codigo), ["BASE_REVISION_DESACTUALIZADA"])
    assert.equal(r.revisionActual, vieja + 1)
    sinCambios(destino, antes)
  }
})

test("reemplazar: una revisión que no es un entero no negativo se rechaza como inválida, no se completa con la actual", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const antes = foto(destino)
  for (const mala of [undefined, null, "1", -1, 1.5, Number.NaN, {}, []]) {
    const r = destino.servicio.reemplazar(JSON.parse(origen.texto), mala)
    assert.equal(r.ok, false, String(mala))
    assert.deepEqual(r.motivos.map((m) => m.codigo), ["BASE_REVISION_INVALIDA"], String(mala))
    sinCambios(destino, antes)
  }
})

// ── lo que no se abre ───────────────────────────────────────────────────────

test("reemplazar: un proyecto que este bot no entiende o que está roto no se abre, y dice por qué", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const revision = destino.servicio.snapshot().revision
  const antes = foto(destino)
  const casos = {
    "formato más nuevo": [{ ...origen.proyecto, schemaVersion: "9.0.0" }, "VERSION_SCHEMA_DESCONOCIDA"],
    "una clave que no existe": [{ ...origen.proyecto, inventada: 1 }, "CLAVE_DESCONOCIDA"],
    "no es un objeto": ["un texto", null],
    "nulo": [null, null],
    "una lista": [[origen.proyecto], null],
    "sin piezas": [{ ...origen.proyecto, componentes: undefined }, null],
    "revisión que no es un número": [{ ...origen.proyecto, revision: "3" }, null],
  }
  for (const [caso, [importado, codigo]] of Object.entries(casos)) {
    const r = destino.servicio.reemplazar(importado, revision)
    assert.equal(r.ok, false, caso)
    assert.ok(r.motivos.length > 0 && r.motivos.every((m) => typeof m.codigo === "string"), `${caso}: trae motivos con código`)
    assert.ok(r.motivos.some((m) => m.clasificacion === "rechazo"), caso)
    if (codigo) assert.ok(r.motivos.some((m) => m.codigo === codigo), `${caso}: ${JSON.stringify(r.motivos.map((m) => m.codigo))}`)
    assert.equal(r.revisionActual, revision, caso)
    sinCambios(destino, antes)
  }
})

test("reemplazar: un objeto con trampa (un getter) no se ejecuta ni se abre", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const antes = foto(destino)
  let lecturas = 0
  const tramposo = { ...origen.proyecto }
  Object.defineProperty(tramposo, "placa", {
    enumerable: true,
    get() {
      lecturas++
      return "esp32-devkit-v1"
    },
  })
  const r = destino.servicio.reemplazar(tramposo, destino.servicio.snapshot().revision)
  assert.equal(r.ok, false)
  assert.ok(r.motivos.some((m) => m.codigo === "ENTRADA_NO_ES_DATO_PLANO"), JSON.stringify(r.motivos.map((m) => m.codigo)))
  assert.equal(lecturas, 0, "el getter no se invocó ni una vez")
  sinCambios(destino, antes)
})

test("reemplazar: un proyecto con la forma bien pero incoherente por dentro no se abre", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const revision = destino.servicio.snapshot().revision
  const antes = foto(destino)
  const pieza = origen.proyecto.componentes[0]
  const casos = {
    "dos piezas con el mismo id": { ...origen.proyecto, componentes: [pieza, pieza] },
    "el contador de ids quedó atrás de los ids que ya hay": { ...origen.proyecto, siguienteIdLocal: 0 },
    "un cable a una pieza que no existe": { ...origen.proyecto, conexiones: [{ id: "conn-9", desde: { componente: pieza.id, terminal: "anodo" }, hasta: { componente: "cmp-99", terminal: "a" } }], siguienteIdLocal: 10 },
  }
  for (const [caso, importado] of Object.entries(casos)) {
    const r = destino.servicio.reemplazar(importado, revision)
    assert.equal(r.ok, false, `${caso}: ${JSON.stringify(r.motivos.map((m) => m.codigo))}`)
    assert.ok(r.motivos.some((m) => m.clasificacion === "rechazo"), caso)
    sinCambios(destino, antes)
  }
})

test("reemplazar: lo importado pasa también por la validación del motor, no sólo por la del cargador", () => {
  // Con el catálogo de hoy, todo lo que la validación del motor rechaza ya lo rechaza
  // antes el cargador, así que con datos reales no se puede distinguir. Se usa el
  // gancho de pruebas del motor (sólo AGREGA motivos) para ver que el paso existe.
  const origen = proyectoGuardado()
  const guardados = []
  const almacen = { guardar: (p) => (guardados.push(p), { ok: true }), cargar: () => ({ ok: false, motivos: [] }), existe: () => false }
  const proyectoInicial = crearProyecto({ generadorId: () => "local", ahora: () => "2026-01-01T00:00:00.000Z", catalogoVersion: catalogo.version, catalogoHash: catalogo.hash })
  const motor = crearMotorDeProyecto({
    proyectoInicial,
    catalogo,
    almacen,
    validacionAdicionalSoloTests: (p) => (p.placa === "esp32-devkit-v1" ? [{ codigo: "RECHAZO_DE_PRUEBA", categoria: "estructural", severidad: "blocking", clasificacion: "rechazo" }] : []),
  })
  const antes = canonicalizar(motor.getProyecto())
  const r = motor.reemplazar(JSON.parse(origen.texto), 0)
  assert.equal(r.ok, false)
  assert.ok(r.motivos.some((m) => m.codigo === "RECHAZO_DE_PRUEBA"), JSON.stringify(r.motivos.map((m) => m.codigo)))
  assert.equal(canonicalizar(motor.getProyecto()), antes)
  assert.deepEqual(guardados, [], "no llegó a guardar")
})

// ── el catálogo de creación ─────────────────────────────────────────────────

test("reemplazar: un proyecto hecho con otro catálogo se abre igual, con su aviso; y el aviso se va si después se abre uno de este catálogo", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const deOtroCatalogo = { ...origen.proyecto, catalogoVersion: "0.0.1", catalogoHash: "a".repeat(64) }
  const avisos = () => destino.servicio.snapshot().validacion.motivos.filter((m) => m.codigo === "CATALOGO_CAMBIO_DETECTADO")
  assert.deepEqual(avisos(), [], "precondición: el proyecto de la carpeta es de este catálogo")

  const r = destino.servicio.reemplazar(deOtroCatalogo, destino.servicio.snapshot().revision)
  assert.equal(r.ok, true, JSON.stringify(r.motivos))
  assert.equal(destino.servicio.snapshot().proyecto.catalogoHash, "a".repeat(64), "el catálogo de creación no se reescribe")
  assert.equal(avisos().length, 1)
  assert.equal(avisos()[0].severidad, "info")
  assert.equal(avisos()[0].datos.catalogoHashGuardado, "a".repeat(64))
  assert.equal(avisos()[0].datos.catalogoHashActivo, catalogo.hash)

  // Y al revés: el aviso del proyecto anterior no se queda pegado.
  assert.equal(destino.servicio.reemplazar(JSON.parse(origen.texto), destino.servicio.snapshot().revision).ok, true)
  assert.deepEqual(avisos(), [])
})

test("el aviso de catálogo respeta la tabla de identidades heredadas: un proyecto viejo del mismo catálogo no avisa", () => {
  const [[heredado, actual]] = Object.entries(IDENTIDADES_HEREDADAS)
  assert.notEqual(heredado, actual, "precondición: la tabla traduce un hash a otro")
  assert.equal(avisoDeCambioDeCatalogo({ catalogoVersion: "1.0.0", catalogoHash: heredado }, { version: "2.0.0", hash: actual }), null)
  assert.equal(avisoDeCambioDeCatalogo({ catalogoVersion: "2.0.0", catalogoHash: actual }, { version: "2.0.0", hash: actual }), null)
  const aviso = avisoDeCambioDeCatalogo({ catalogoVersion: "1.0.0", catalogoHash: heredado }, { version: "3.0.0", hash: "c".repeat(64) })
  assert.deepEqual(aviso, {
    codigo: "CATALOGO_CAMBIO_DETECTADO",
    categoria: "almacen",
    severidad: "info",
    datos: { catalogoVersionGuardada: "1.0.0", catalogoHashGuardado: heredado, catalogoVersionActiva: "3.0.0", catalogoHashActivo: "c".repeat(64) },
  })
  assert.equal(aviso.clasificacion, undefined, "es procedencia, no un rechazo")
})

test("reemplazar: quien escucha ya ve el aviso de catálogo en el snapshot que pide al recibir el evento", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const vistos = []
  destino.servicio.suscribir(() => vistos.push(destino.servicio.snapshot().validacion.motivos.some((m) => m.codigo === "CATALOGO_CAMBIO_DETECTADO")))
  destino.servicio.reemplazar({ ...origen.proyecto, catalogoHash: "b".repeat(64) }, destino.servicio.snapshot().revision)
  assert.deepEqual(vistos, [true])
})

// ── persiste primero ────────────────────────────────────────────────────────

test("reemplazar: si no se puede guardar, la memoria no cambia y no se avisa a nadie", () => {
  const origen = proyectoGuardado()
  let fallar = false
  const guardados = []
  const almacen = {
    guardar(p) {
      if (fallar) return { ok: false, motivo: { codigo: "PERSIST_FAILED", categoria: "almacen", severidad: "blocking", clasificacion: "rechazo" } }
      guardados.push(p)
      return { ok: true }
    },
    cargar: () => ({ ok: false, motivos: [] }),
    existe: () => false,
  }
  const proyectoInicial = crearProyecto({ generadorId: () => "local", ahora: () => "2026-01-01T00:00:00.000Z", catalogoVersion: catalogo.version, catalogoHash: catalogo.hash })
  const motor = crearMotorDeProyecto({ proyectoInicial, catalogo, almacen })
  const antes = canonicalizar(motor.getProyecto())

  fallar = true
  const r = motor.reemplazar(JSON.parse(origen.texto), 0)
  assert.equal(r.ok, false)
  assert.ok(r.motivos.some((m) => m.codigo === "PERSIST_FAILED"))
  assert.equal(r.revisionActual, 0)
  assert.equal(canonicalizar(motor.getProyecto()), antes, "el proyecto en memoria es el de antes")

  // Y cuando sí puede: lo que se le pasó al almacén es lo mismo que quedó en memoria.
  fallar = false
  assert.equal(motor.reemplazar(JSON.parse(origen.texto), 0).ok, true)
  assert.equal(guardados.length, 1)
  assert.equal(canonicalizar(guardados[0]), canonicalizar(motor.getProyecto()))
  assert.equal(guardados[0].id, "local")
  assert.equal(guardados[0].revision, 1)
})

test("reemplazar: lo importado queda aislado; cambiar después el objeto que se pasó no toca el proyecto", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const importado = JSON.parse(origen.texto)
  assert.equal(destino.servicio.reemplazar(importado, destino.servicio.snapshot().revision).ok, true)
  const antes = foto(destino)
  importado.placa = "arduino-uno"
  importado.componentes.length = 0
  sinCambios(destino, antes)
})

test("reemplazar: el historial de deshacer del proyecto anterior no se mezcla con el del nuevo", () => {
  const origen = proyectoGuardado()
  const almacen = { guardar: () => ({ ok: true }), cargar: () => ({ ok: false, motivos: [] }), existe: () => false }
  const proyectoInicial = crearProyecto({ generadorId: () => "local", ahora: () => "2026-01-01T00:00:00.000Z", catalogoVersion: catalogo.version, catalogoHash: catalogo.hash })
  const motor = crearMotorDeProyecto({ proyectoInicial, catalogo, almacen })
  assert.equal(motor.aplicar(op("SetPlaca", { placa: "arduino-uno" }, 0)).ok, true)
  assert.equal(motor.obtenerBufferUndo().length, 1)
  assert.equal(motor.reemplazar(JSON.parse(origen.texto), 1).ok, true)
  assert.deepEqual(motor.obtenerBufferUndo(), [])
  // Un reemplazo rechazado no lo vacía.
  assert.equal(motor.aplicar(op("AgregarComponente", { tipo: "led" }, 2)).ok, true)
  assert.equal(motor.reemplazar(null, 3).ok, false)
  assert.equal(motor.obtenerBufferUndo().length, 1)
})

test("reemplazar: sobre un servicio cerrado tira SERVICIO_CERRADO, como las demás operaciones", () => {
  const origen = proyectoGuardado()
  const destino = carpetaDestino()
  const antes = enDisco(destino.dir, destino.id)
  destino.servicio.cerrar()
  assert.throws(() => destino.servicio.reemplazar(JSON.parse(origen.texto), 1), (e) => e.code === "SERVICIO_CERRADO")
  assert.equal(enDisco(destino.dir, destino.id), antes)
})


test("reemplazar: por el servicio con vista (el que usan los tools) también entra, y la vista es la del proyecto nuevo", () => {
  const origen = proyectoGuardado()
  const dir = nuevoDir("reemplazar-con-vista")
  const id = nuevoIdProyecto("vista")
  const servicio = obtenerServicioDeProyectoConVista({ directorio: dir, idProyecto: id })
  try {
    assert.equal(servicio.snapshot().vista.placa, null, "precondición: arranca sin placa")
    const eventos = []
    servicio.suscribir((e) => eventos.push(e.revision))
    const r = servicio.reemplazar(JSON.parse(origen.texto), 0)
    assert.equal(r.ok, true, JSON.stringify(r.motivos))
    assert.equal(r.revisionActual, 1)
    assert.deepEqual(eventos, [1])
    const snap = servicio.snapshot()
    assert.equal(snap.revision, 1)
    assert.equal(snap.vista.placa.id, "esp32-devkit-v1")
    assert.equal(snap.vista.componentes.length, origen.proyecto.componentes.length)
    assert.equal(enDisco(dir, id), canonicalizar({ ...origen.proyecto, id, revision: 1 }))
  } finally {
    servicio.cerrar()
  }
})
