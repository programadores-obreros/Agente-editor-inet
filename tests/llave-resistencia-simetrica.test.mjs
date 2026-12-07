// H10 — la resistencia no tiene punta preferida, y el motivo de la llave dice QUÉ cable arreglar.
//
// QUÉ PASÓ (notebook, 2026-12-06, buzzer activo de 5 V con su llave de transistor): el modelo no pudo
// armar la llave. Durante unos 6 minutos simuló, aplicó y vació el proyecto tres veces (revisiones
// 66→76) hasta rendirse: «me trabé… me marca que falta o sobra una conexión». En el WAL se ve
// `Conectar resistencia.b → transistor.base`, con la punta `b`, y los tests de la llave arman la
// topología sana siempre con la punta `a`. La sospecha era que la verificación exigía `a`.
//
// QUÉ SE ENCONTRÓ AL MEDIRLO (sobre c2b53ed, antes de este cambio): la sospecha NO se confirmó. El
// evaluador de la llave (`defectoDeTransistor`, catalogo.ts) ya busca las patas de la resistencia por
// quién las toca, nunca por id: con `b` en la base la llave queda sana y el `main.cpp` es el mismo.
// Lo mismo para `resistencia-serie` (LED, LM35), `resistencia-pull` (LDR) y el divisor de
// `adaptacion-nivel` (HC-SR04). Por eso NO se agregó una marca de simetría al catálogo ni se subió su
// versión: no había nada que arreglar ahí, y un dato sin lector es un adorno. Estos tests quedan como
// guarda: si alguien ata la verificación a una punta, se ponen rojos (mutación M1).
//
// LO QUE SÍ FALTABA: el motivo decía la causa («pata-de-control-con-otra-conexion»: «la pata − va sólo
// al colector y al ánodo, y a nada más») pero no QUÉ cable sobraba. La trampa más probable, viendo el
// texto de la causa «sin-llave» («el pin a la base a través de una resistencia») y que el pin se le
// asigna a la pata de control de la CARGA, es unir la otra punta de la resistencia a esa pata: eso da
// exactamente esa causa, sin nombrar la resistencia. SIN VERIFICAR contra el WAL completo (no está en
// esta máquina): es la lectura más probable, no un hecho medido.
// Ahora los dos requisitos de la llave llevan siempre `falta`, `sobra` y `sobraUnoDe` (cables con sus
// dos puntas: instancia, tipo, terminal y rol). OJO: el agente NO ve `datos` (proyecto-fisico.ts,
// `proyectarMotivoParaAgente`); hasta que el texto o esa proyección cambien, el dato sirve para la
// vista y para los tests, no todavía para el modelo.
//
// Mutaciones (cada una rota y restaurada, con su test en rojo):
// - M1 sacar la simetría: en `defectoDeTransistor`, aceptar sólo la punta `a` en la base → SIM-1 rojo.
// - M2 aplicarla también al diodo: no mirar el rol del diodo en `al-reves` → DIO rojo.
// - M3 perder el dato de lo que falta/sobra: `falta`/`sobra` siempre vacíos → MOT-* rojos.
//
// LO QUE NO PRUEBA: que el modelo real arme la llave (no se probó con el modelo ni en placa); el texto
// para el alumno (no cambió: la propuesta va aparte).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))

const ESP32 = "esp32-devkit-v1"
const BUZZER = "buzzer-activo-5v"
const VENTILADOR = "ventilador-5v"

function proyecto(opsEnOrdenDeLectura) {
  // Todas las piezas antes de unir: los ids salen de un contador que también avanza con las conexiones.
  const esPieza = (op) => op[0] === "SetPlaca" || op[0] === "AgregarComponente"
  const ops = [...opsEnOrdenDeLectura.filter(esPieza), ...opsEnOrdenDeLectura.filter((op) => !esPieza(op))]
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-h10", ahora: () => "2026-12-06T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const unir = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const pin = (componente, terminal, gpio) => ["AsignarPin", { componente, terminal, pin: gpio }]
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })

const bloqueantes = (p) => validarProyecto(p, K.catalogo).filter((m) => m.severidad === "blocking")
const mainDe = (p) => {
  const r = generarPrograma(p, K)
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  return r.archivos["src/main.cpp"]
}
/** La vista sin el id de punta de las resistencias (`a`/`b`) ni su pin de Wokwi (`1`/`2`): lo único que
 * PUEDE cambiar al dar vuelta una resistencia es qué pata del dibujo lleva el cable, nada más. */
const vistaSinPuntas = (p) => {
  const resistencias = new Set(p.componentes.filter((c) => c.tipo === "resistencia").map((c) => c.id))
  return JSON.stringify(proyectarVista(p, K.catalogo), function (k, v) {
    if (this && typeof this === "object" && resistencias.has(this.componente) && (k === "terminal" || k === "nombreWokwi")) return "R"
    if (this && typeof this === "object" && resistencias.has(this.componente) && k === "anclasWokwi") return ["R"]
    return v
  })
}

// cmp-0 pulsador (GPIO18), cmp-1 carga, cmp-2 transistor, cmp-3 resistencia, cmp-4 diodo.
const llave = (carga, { base = [unir("cmp-2", "base", "cmp-3", "a")], extra = [] } = {}) =>
  proyecto([
    ["SetPlaca", { placa: ESP32 }],
    agregar("pulsador"),
    agregar(carga),
    agregar("transistor-pn2222a"),
    agregar("resistencia"),
    agregar("diodo-1n4007"),
    pin("cmp-0", "senal", "GPIO18"),
    pin("cmp-1", "llave", "GPIO25"),
    unir("cmp-1", "llave", "cmp-2", "colector"),
    ...base,
    unir("cmp-1", "llave", "cmp-4", "anodo"),
    ...extra,
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ])
/** La resistencia al revés, escrita como en el WAL de H10: desde la resistencia, con la punta `b`. */
const AL_REVES = [unir("cmp-3", "b", "cmp-2", "base")]
const delRequisito = (p, requisito) => bloqueantes(p).filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos.requisito === requisito)
const cables = (m) => ({ causa: m.datos.causa, falta: m.datos.falta, sobra: m.datos.sobra, sobraUnoDe: m.datos.sobraUnoDe })

// ════════════════════════════════════════════════════════════════════════════════════
// La resistencia va en cualquier orientación
// ════════════════════════════════════════════════════════════════════════════════════

for (const carga of [BUZZER, VENTILADOR]) {
  test(`SIM-1 [${carga}] la llave con la resistencia al revés (b en la base, a libre para el pin) queda sana y da EL MISMO main.cpp y el mismo dibujo`, () => {
    const derecha = llave(carga)
    const alReves = llave(carga, { base: AL_REVES })
    // Control: la derecha está sana (si no, el «mismo resultado» no diría nada).
    assert.deepEqual(bloqueantes(derecha), [])
    assert.deepEqual(bloqueantes(alReves), [], "con la punta b la llave tiene que quedar sana")
    assert.equal(derivarReadiness(alReves, validarProyecto(alReves, K.catalogo)).listo, true)
    assert.equal(mainDe(alReves), mainDe(derecha))
    assert.equal(vistaSinPuntas(alReves), vistaSinPuntas(derecha))
  })
}

/** Las otras piezas con resistencia, con TODAS sus resistencias en una orientación o en la otra. */
const CON_RESISTENCIA = {
  "led (resistencia-serie)": ([A]) => [["SetPlaca", { placa: ESP32 }], agregar("pulsador"), agregar("led"), agregar("resistencia"), pin("cmp-0", "senal", "GPIO18"), pin("cmp-1", "anodo", "GPIO4"), unir("cmp-2", A, "cmp-1", "anodo"), ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "encender" } } }]],
  "ldr (resistencia-pull)": ([A]) => [["SetPlaca", { placa: ESP32 }], agregar("ldr"), agregar("resistencia"), agregar("led"), agregar("resistencia"), pin("cmp-0", "senal", "GPIO35"), unir("cmp-1", A, "cmp-0", "senal"), pin("cmp-2", "anodo", "GPIO4"), unir("cmp-3", A, "cmp-2", "anodo"), ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "luz", comparador: "<", umbral: PCT(20) }, entonces: { actuador: "cmp-2", accion: "encender" } } }]],
  "lm35 (resistencia-serie)": ([A]) => [["SetPlaca", { placa: ESP32 }], agregar("lm35"), agregar("resistencia"), agregar("led"), agregar("resistencia"), pin("cmp-0", "senal", "GPIO36"), unir("cmp-1", A, "cmp-0", "senal"), pin("cmp-2", "anodo", "GPIO4"), unir("cmp-3", A, "cmp-2", "anodo"), ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "temperatura", comparador: ">", umbral: { valor: 28, unidad: "celsius", magnitud: "temperatura" } }, entonces: { actuador: "cmp-2", accion: "encender" } } }]],
  "hcsr04 (divisor de adaptacion-nivel)": ([A, B]) => [["SetPlaca", { placa: ESP32 }], agregar("hcsr04"), agregar("led"), agregar("resistencia"), agregar("resistencia"), agregar("resistencia"), pin("cmp-0", "trig", "GPIO5"), pin("cmp-0", "echo", "GPIO18"), pin("cmp-1", "anodo", "GPIO19"), unir("cmp-2", A, "cmp-1", "anodo"), unir("cmp-0", "echo", "cmp-3", A), unir("cmp-3", B, "cmp-4", A), ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "distancia", comparador: "<", umbral: { valor: 20, unidad: "cm", magnitud: "distancia" } }, entonces: { actuador: "cmp-1", accion: "encender" } } }]],
}
for (const [nombre, ops] of Object.entries(CON_RESISTENCIA)) {
  test(`SIM-2 [${nombre}] con las resistencias al revés queda igual de sano y da EL MISMO main.cpp`, () => {
    const derecha = proyecto(ops(["a", "b"]))
    const alReves = proyecto(ops(["b", "a"]))
    assert.deepEqual(bloqueantes(derecha), [], "control: la orientación de siempre está sana")
    assert.deepEqual(bloqueantes(alReves), [])
    assert.equal(mainDe(alReves), mainDe(derecha))
    assert.equal(vistaSinPuntas(alReves), vistaSinPuntas(derecha))
  })
}

// ════════════════════════════════════════════════════════════════════════════════════
// El diodo NO: tiene que quedar orientado
// ════════════════════════════════════════════════════════════════════════════════════

test("DIO el diodo al revés (la carga en el cátodo) sigue en rojo, aunque la resistencia vaya al revés; el motivo dice qué cable sacar y cuál poner", () => {
  const p = proyecto([
    ["SetPlaca", { placa: ESP32 }],
    agregar("pulsador"),
    agregar(BUZZER),
    agregar("transistor-pn2222a"),
    agregar("resistencia"),
    agregar("diodo-1n4007"),
    pin("cmp-0", "senal", "GPIO18"),
    pin("cmp-1", "llave", "GPIO25"),
    unir("cmp-1", "llave", "cmp-2", "colector"),
    ...AL_REVES,
    unir("cmp-1", "llave", "cmp-4", "catodo"),
  ])
  assert.deepEqual(delRequisito(p, "llave-transistor"), [], "la llave en sí está sana: lo que falla es sólo el diodo")
  const [m, ...resto] = delRequisito(p, "diodo-de-rueda-libre")
  assert.deepEqual(resto, [])
  assert.deepEqual(cables(m), {
    causa: "al-reves",
    sobra: [{ desde: { componente: "cmp-1", tipo: BUZZER, terminal: "llave" }, hasta: { componente: "cmp-4", tipo: "diodo-1n4007", terminal: "catodo", rol: "catodo" } }],
    falta: [{ desde: { componente: "cmp-1", tipo: BUZZER, terminal: "llave" }, hasta: { componente: "cmp-4", tipo: "diodo-1n4007", terminal: "anodo", rol: "anodo" } }],
    sobraUnoDe: [],
  })
})

// ════════════════════════════════════════════════════════════════════════════════════
// El motivo dice qué cable
// ════════════════════════════════════════════════════════════════════════════════════

const PATA_CARGA = { componente: "cmp-1", tipo: BUZZER, terminal: "llave" }
const BASE_T = { componente: "cmp-2", tipo: "transistor-pn2222a", terminal: "base", rol: "base" }

test("MOT-1 la trampa más probable de H10: la otra punta de la resistencia unida a la pata de la carga → el motivo nombra ESE cable como el que sobra", () => {
  const p = llave(BUZZER, { base: [...AL_REVES, unir("cmp-3", "a", "cmp-1", "llave")] })
  const [m, ...resto] = delRequisito(p, "llave-transistor")
  assert.deepEqual(resto, [])
  assert.deepEqual(cables(m), {
    causa: "pata-de-control-con-otra-conexion",
    falta: [],
    sobra: [{ desde: PATA_CARGA, hasta: { componente: "cmp-3", tipo: "resistencia", terminal: "a", rol: "senal" } }],
    sobraUnoDe: [],
  })
  assert.deepEqual(delRequisito(p, "diodo-de-rueda-libre"), [])
})

test("MOT-2 sin resistencia de base: falta unir la base con CUALQUIER punta de una resistencia (sin terminal: no hay punta preferida)", () => {
  const p = llave(BUZZER, { base: [] })
  const [m] = delRequisito(p, "llave-transistor")
  assert.deepEqual(cables(m), { causa: "sin-resistencia-de-base", falta: [{ desde: BASE_T, hasta: { tipo: "resistencia" } }], sobra: [], sobraUnoDe: [] })
})

test("MOT-3 la pata libre de la resistencia ocupada: sobra el cable desde la punta que quedó libre, sea a o b", () => {
  for (const [enBase, libre] of [["a", "b"], ["b", "a"]]) {
    // La punta libre unida a la señal del pulsador, que es ajena a la llave.
    const p = llave(BUZZER, { base: [unir("cmp-3", enBase, "cmp-2", "base"), unir("cmp-3", libre, "cmp-0", "senal")] })
    const [m] = delRequisito(p, "llave-transistor")
    assert.deepEqual(
      cables(m),
      {
        causa: "resistencia-de-base-sin-pata-libre",
        falta: [],
        sobra: [{ desde: { componente: "cmp-3", tipo: "resistencia", terminal: libre, rol: "senal" }, hasta: { componente: "cmp-0", tipo: "pulsador", terminal: "senal", rol: "senal" } }],
        sobraUnoDe: [],
      },
      `resistencia con ${enBase} en la base`,
    )
  }
})

test("MOT-4 sin llave / sin diodo: falta el cable de la pata de la carga al colector y al ánodo", () => {
  const p = proyecto([["SetPlaca", { placa: ESP32 }], agregar(BUZZER), pin("cmp-0", "llave", "GPIO25")])
  const deLaCarga = { componente: "cmp-0", tipo: BUZZER, terminal: "llave" }
  assert.deepEqual(delRequisito(p, "llave-transistor").map(cables), [{ causa: "sin-llave", falta: [{ desde: deLaCarga, hasta: { tipo: "transistor-pn2222a", rol: "colector" } }], sobra: [], sobraUnoDe: [] }])
  assert.deepEqual(delRequisito(p, "diodo-de-rueda-libre").map(cables), [{ causa: "sin-diodo", falta: [{ desde: deLaCarga, hasta: { tipo: "diodo-1n4007", rol: "anodo" } }], sobra: [], sobraUnoDe: [] }])
})

test("MOT-5 la carga en la base del transistor: sobra ese cable y falta el del colector, con su terminal", () => {
  const p = proyecto([
    ["SetPlaca", { placa: ESP32 }],
    agregar("pulsador"),
    agregar(BUZZER),
    agregar("transistor-pn2222a"),
    agregar("resistencia"),
    agregar("diodo-1n4007"),
    pin("cmp-1", "llave", "GPIO25"),
    unir("cmp-1", "llave", "cmp-2", "base"),
    unir("cmp-1", "llave", "cmp-4", "anodo"),
  ])
  const [m] = delRequisito(p, "llave-transistor")
  assert.deepEqual(cables(m), {
    causa: "pata-equivocada",
    sobra: [{ desde: PATA_CARGA, hasta: BASE_T }],
    falta: [{ desde: PATA_CARGA, hasta: { componente: "cmp-2", tipo: "transistor-pn2222a", terminal: "colector", rol: "colector" } }],
    sobraUnoDe: [],
  })
})

test("MOT-6 dos resistencias en la base: no se elige «la de más» al azar, van las dos en sobraUnoDe", () => {
  const p = llave(BUZZER, { extra: [agregar("resistencia"), unir("cmp-2", "base", "cmp-5", "b")] })
  const [m] = delRequisito(p, "llave-transistor")
  assert.equal(m.datos.causa, "base-con-otra-conexion")
  assert.deepEqual(m.datos.sobra, [])
  assert.deepEqual(
    m.datos.sobraUnoDe.map((c) => [c.desde.terminal, c.hasta.componente, c.hasta.terminal]).sort(),
    [["base", "cmp-3", "a"], ["base", "cmp-5", "b"]],
  )
})
