// CK-FAMILIA-A, recomendación 2 — GPIO0 queda BLOQUEADO para un contacto (catálogo 2.10.0).
//
// QUÉ ESTABA MAL. En el ESP32, GPIO0 decide cómo arranca la placa: si está en BAJO al encenderla, el
// chip entra en modo de descarga y no corre el programa (Espressif, ESP32 Series Datasheet v5.3,
// Tablas 3-1 y 3-3). Un contacto (pulsador, interruptor o cualquiera de la familia A) va de GPIO0 a
// GND: cerrado al encender, deja el pin en bajo. Tecnia Bot sólo lo informaba como pin de strapping
// (PIN_STRAPPING, info) y daba el proyecto por listo. El dueño firmó bloquearlo el 2026-12-04
// (revisión de la familia A, recomendación 2; alcanza también al pulsador y al interruptor).
//
// QUÉ CAMBIÓ. GPIO0 lleva la restricción nueva `arranqueEnBajoSinPrograma` (`nucleo/placas.ts`, sólo
// en GPIO0: en 2, 12 y 15 un contacto cerrado al arrancar no frena el programa) y un terminal con
// `requierePullUpInterno` en un pin así da PIN_ARRANQUE_CON_CONTACTO, bloqueante y `representable`
// (`nucleo/catalogo.ts`). Sale del DATO (terminal × pin), no de un `if GPIO0`.
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe (cada una se mutó después del commit):
//   G1 el dato: sólo GPIO0 lleva la restricción         → marcar otro pin o desmarcar GPIO0
//   G2 las seis piezas de contacto en GPIO0 bloquean     → sacar la regla, bajarla a warning,
//      y no hay programa                                   cambiar el código, `rechazo` en vez de `representable`
//   G3 un LED (salida) en GPIO0 NO lo da                 → sacar la condición del terminal
//   G4 GPIO2, 12 y 15 conservan lo que daban              → marcar esos pines
//   G5 un proyecto viejo (2.9.0) con el pulsador en       → `rechazo` en vez de `representable`
//      GPIO0 recarga, ve CATALOGO_CAMBIO_DETECTADO y
//      queda no listo
//   G6 texto para el alumno (PROPUESTO)                   → borrar o cambiar la entrada
//   G7 el pin no se ofrece a un contacto; al LED sí       → cambiar la severidad
//
// LO QUE ESTE ARCHIVO NO PRUEBA: nada en una placa. Que un contacto cerrado al encender deje a la
// placa en modo de descarga es INFERIDO en el documento firmado (un pull-up débil no le gana a un
// contacto a masa); no se midió. El texto para el alumno está PROPUESTO, sin aprobar.

import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { REPO, nuevoDir, nuevoIdProyecto, obtenerServicioDeProyecto, op } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { evaluarRestriccionesPin } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { explicarMotivos } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const CONTACTOS = ["pulsador", "interruptor", "sensor-inclinacion", "final-de-carrera", "reed", "boya"]
const pinDe = (id) => K.placa(ESP32).pines.find((p) => p.id === id)

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops) {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-gpio0", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const cerrado = (tipo) => K.estadosDeEntrada(tipo).find((e) => e.valor === "verdadero").condicion
/** ESP32 + el contacto (cmp-0) en `pin` + LED (cmp-1, GPIO4) con su resistencia + «mientras esté cerrado, encender». */
const contactoEn = (tipo, pin) =>
  proyecto([
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO4" }],
    ["Conectar", { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...cerrado(tipo) }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ])
const deLaPieza = (p, id = "cmp-0") => validarProyecto(p, K.catalogo).filter((m) => m.entidad?.id === id && m.codigo.startsWith("PIN_"))
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo

// REESCRITO A PROPÓSITO en la llave con transistor (catálogo 2.11.0, 2026-12-05): decía que las
// restricciones de GPIO0 eran EXACTAMENTE strapping + arranqueEnBajoSinPrograma. La decisión 3 del
// dueño (2026-12-05) le suma `altoAlArrancar` (queda en alto entre el reset y el programa), que es otro
// hecho del mismo pin. Lo que este test protege no cambia: sólo GPIO0 lleva la de la familia A, y
// sigue siendo strapping; la lista exacta ahora tiene las tres.
test("G1 el dato: sólo GPIO0 lleva `arranqueEnBajoSinPrograma`, y además sigue siendo strapping", () => {
  assert.deepEqual(K.placa(ESP32).pines.filter((p) => p.restricciones.includes("arranqueEnBajoSinPrograma")).map((p) => p.id), ["GPIO0"])
  assert.deepEqual(pinDe("GPIO0").restricciones, ["strapping", "arranqueEnBajoSinPrograma", "altoAlArrancar"])
  // El UNO no tiene pines de arranque: ninguno lo lleva.
  assert.ok(!K.placa("arduino-uno").pines.some((p) => p.restricciones.includes("arranqueEnBajoSinPrograma")))
})

test("G2 pulsador, interruptor y las cuatro de la familia A en GPIO0: PIN_ARRANQUE_CON_CONTACTO bloqueante y representable, no queda listo y no hay programa", () => {
  for (const tipo of CONTACTOS) {
    const p = contactoEn(tipo, "GPIO0") // la operación NO se rechaza: el helper falla si alguna da !ok
    assert.deepEqual(deLaPieza(p).map((m) => [m.codigo, m.severidad, m.clasificacion]), [["PIN_ARRANQUE_CON_CONTACTO", "blocking", "representable"], ["PIN_STRAPPING", "info", "representable"]], tipo)
    const [motivo] = deLaPieza(p).filter((m) => m.codigo === "PIN_ARRANQUE_CON_CONTACTO")
    assert.deepEqual(motivo.datos, { pin: "GPIO0", terminal: "senal", restriccion: "arranqueEnBajoSinPrograma" }, tipo)
    assert.equal(listo(p), false, tipo)
    const r = generarPrograma(p, K)
    assert.equal(r.ok, false, tipo)
    assert.equal("archivos" in r, false, tipo)
    assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO", tipo)
    assert.ok(r.error.datos.motivos.some((m) => m.codigo === "PIN_ARRANQUE_CON_CONTACTO"), tipo)
    // Control: la misma pieza en GPIO18 (no es de arranque) sí queda lista y genera.
    const enGpio18 = contactoEn(tipo, "GPIO18")
    assert.deepEqual(deLaPieza(enGpio18), [], `${tipo} en GPIO18`)
    assert.equal(generarPrograma(enGpio18, K).ok, true, `${tipo} en GPIO18`)
  }
})

test("G3 un LED (una salida) en GPIO0 NO da PIN_ARRANQUE_CON_CONTACTO: sólo el aviso informativo, y queda listo", () => {
  const p = proyecto([
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "anodo", pin: "GPIO0" }],
    ["Conectar", { desde: { componente: "cmp-1", terminal: "a" }, hasta: { componente: "cmp-0", terminal: "anodo" } }],
  ])
  assert.deepEqual(deLaPieza(p).map((m) => [m.codigo, m.severidad]), [["PIN_STRAPPING", "info"]])
  assert.equal(listo(p), true)
  // Por dato: el ánodo no pide pull-up interno; la función, con el mismo pin, no agrega nada más.
  const anodo = K.terminales("led").find((t) => t.id === "anodo")
  assert.equal(anodo.requierePullUpInterno ?? false, false)
  assert.deepEqual(evaluarRestriccionesPin(anodo, pinDe("GPIO0")).map((m) => m.codigo), ["PIN_STRAPPING"])
})

test("G4 el pulsador en GPIO2, GPIO12 y GPIO15 conserva lo que daba antes (sólo PIN_STRAPPING, info o warning en 12) y queda listo", () => {
  const antes = { GPIO2: [["PIN_STRAPPING", "info"]], GPIO12: [["PIN_STRAPPING", "warning"]], GPIO15: [["PIN_STRAPPING", "info"]] }
  for (const [pin, esperado] of Object.entries(antes)) {
    for (const tipo of CONTACTOS) {
      const p = contactoEn(tipo, pin)
      assert.deepEqual(deLaPieza(p).map((m) => [m.codigo, m.severidad]), esperado, `${tipo} en ${pin}`)
      assert.equal(listo(p), true, `${tipo} en ${pin}`)
    }
  }
})

// REESCRITO A PROPÓSITO en la llave con transistor (2.11.0) y, por separado, en la lectura analógica,
// corte 1 (su propia 2.11.0, 2026-12-04): tomaba la identidad de `CATALOGO_FIJADO.anterior` y
// afirmaba que era la 2.9.0. Con la 2.11.0 de cualquiera de las dos cadenas `anterior` pasó a ser la
// 2.10.0, que YA trae la restricción de GPIO0: un proyecto «guardado con ella» no probaría lo que dice
// el título. La identidad de la 2.9.0 queda literal, igual que en `familia-a-contacto` ID-1. En la
// integración (2.13.0) las dos reescrituras eran la misma; se unieron, con los dos controles.
const IDENTIDAD_290 = Object.freeze({ version: "2.9.0", hash: "adc0b20e718de2814add798a60b3418040f3e613aa7f49219c0f76a7508ff411" })
test("G5 un proyecto guardado con la 2.9.0 con el pulsador en GPIO0 recarga, conserva createdWith, ve CATALOGO_CAMBIO_DETECTADO y queda NO listo", () => {
  assert.notEqual(CATALOGO_FIJADO.hash, IDENTIDAD_290.hash)
  assert.notEqual(K.catalogo.hash, IDENTIDAD_290.hash, "control: la 2.9.0 no es el catálogo activo")
  // La rama del RCWL-1601 (2.16.0, 2026-12-06) hizo la misma reescritura por su lado, con el literal
  // adentro del test; en la integración del RCWL-1601 (2.18.0) queda la de arriba, que ya lo tenía.
  const anterior = IDENTIDAD_290
  const directorio = nuevoDir("gpio0-recarga-290")
  const idProyecto = nuevoIdProyecto("gpio0-recarga-290")
  const servicio = obtenerServicioDeProyecto({ directorio, idProyecto })
  for (const [tipo, payload] of [["SetPlaca", { placa: ESP32 }], ["AgregarComponente", { tipo: "pulsador" }]]) {
    const r = servicio.aplicar(op(tipo, payload, servicio.snapshot().revision))
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.motivos)}`)
  }
  const idComponente = servicio.snapshot().proyecto.componentes[0].id
  const asignacion = servicio.aplicar(op("AsignarPin", { componente: idComponente, terminal: "senal", pin: "GPIO0" }, servicio.snapshot().revision))
  assert.equal(asignacion.ok, true, "la operación no se rechaza (representable)")
  servicio.cerrar()
  const ruta = join(directorio, `${idProyecto}.json`)
  // El documento tal como lo habría escrito la 2.9.0: sólo cambia createdWith.
  writeFileSync(ruta, JSON.stringify({ ...JSON.parse(readFileSync(ruta, "utf8")), catalogoVersion: anterior.version, catalogoHash: anterior.hash }))

  const recargado = obtenerServicioDeProyecto({ directorio, idProyecto })
  try {
    const s = recargado.snapshot()
    assert.equal(s.catalogoHash, anterior.hash, "createdWith se conserva al recargar")
    assert.deepEqual(s.proyecto.componentes.map((c) => c.tipo), ["pulsador"], "el pulsador no se borra")
    assert.ok(s.validacion.motivos.some((m) => m.codigo === "CATALOGO_CAMBIO_DETECTADO" && m.severidad === "info"), JSON.stringify(s.validacion.motivos))
    assert.deepEqual(s.validacion.motivos.filter((m) => m.entidad?.id === idComponente).map((m) => [m.codigo, m.severidad]), [["PIN_ARRANQUE_CON_CONTACTO", "blocking"], ["PIN_STRAPPING", "info"]])
    assert.equal(s.validacion.readiness.listo, false)
  } finally {
    recargado.cerrar()
  }
  const enDisco = JSON.parse(readFileSync(ruta, "utf8"))
  assert.equal(enDisco.catalogoHash, anterior.hash, "sin reescritura en disco")
})

test("G6 el alumno lee el motivo en palabras (texto PROPUESTO), con el pin y el nombre de la pieza", () => {
  const fuente = readFileSync(join(REPO, "opencode/vista-fisica/explicaciones-motivos.ts"), "utf8")
  assert.match(fuente, /CK-FAMILIA-A: texto PROPUESTO[^\n]*\n\s*PIN_ARRANQUE_CON_CONTACTO:/, "la entrada está marcada como PROPUESTA en el fuente")
  const p = contactoEn("pulsador", "GPIO0")
  const [m] = explicarMotivos(validarProyecto(p, K.catalogo), p, K.catalogo, K).filter((x) => x.codigo === "PIN_ARRANQUE_CON_CONTACTO")
  const nombre = K.nombre("componente", "pulsador")
  assert.equal(m.explicacion, `GPIO0 decide cómo arranca la placa: si el ${nombre} está cerrado al encenderla, la placa no corre el programa. Elegí otro pin.`)
})

test("G7 GPIO0 no se le ofrece a ningún contacto; al LED se le sigue ofreciendo, con el aviso informativo", () => {
  for (const tipo of CONTACTOS) assert.equal(K.pinesPermitidos(ESP32, tipo, "senal").some((p) => p.id === "GPIO0"), false, tipo)
  assert.deepEqual(K.pinesPermitidos(ESP32, "led", "anodo").find((p) => p.id === "GPIO0")?.avisos, ["PIN_STRAPPING"])
})
