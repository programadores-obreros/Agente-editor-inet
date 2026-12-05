// Llave con transistor — corte L4: la carga que va por una llave se dibuja con su llave.
//
// QUÉ ESTABA MAL: en la IR el pin se asigna a la pata de control de la carga (la convención del repo:
// el pin va en la pieza que lo necesita y el requisito dice qué va en el medio). Sin una fusión de
// dibujo para la llave, la vista hacía lo de siempre con un terminal asignado: un cable del GPIO
// DIRECTO a la pata de la carga (DISENO-LLAVE-TRANSISTOR.md §0.3). Un dibujo que miente justo en lo
// que la llave viene a evitar: el alumno lo arma así y el pin entrega la corriente de la carga.
//
// QUÉ CAMBIÓ:
// - `resolverFusionesLlave` (snapshot-a-vista.ts), mismo molde fail-closed que la resistencia del LED y
//   el divisor: con UNA llave clara (colector ↔ carga, base ↔ resistencia, la otra pata de la
//   resistencia libre, nada más en el transistor ni en la resistencia), el cable del pin sale de la
//   pata LIBRE de la resistencia, y después van base y colector, contiguos.
// - Un terminal que PIDE llave y no la tiene clara NO lleva cable del pin. Nunca del GPIO a la carga.
// - Resistencia, transistor y diodo (si hay uno claro) se agrupan con la carga, en su zona, con su
//   explicación (textos PROPUESTOS) y la resistencia con su valor (330).
//
// La carga es de PRUEBA (`carga-con-llave`): el buzzer real es L5.
//
// Mutaciones que este archivo atrapa: ver el commit del corte.
//
// LO QUE NO PRUEBA: cómo se ve en un navegador (el plan de pintado y el canvas consumen los cables de
// forma genérica; nadie lo miró con el buzzer real); la protoboard de la mesa.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { construirCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))

const ESP32 = "esp32-devkit-v1"
const CARGA = "carga-con-llave"
const OHM_330 = { valor: 330, unidad: "ohm", magnitud: "resistencia" }
const cargaDePrueba = {
  id: CARGA,
  clase: "actuador",
  terminales: [
    { id: "positivo", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5" },
    { id: "llave", rol: "senal", electrica: "digital", direccion: "salida", nivelActivo: "alto" },
  ],
  capacidades: [],
  requisitos: [
    { tipo: "llave-transistor", enTerminal: "llave", spec: { tipoComponente: "transistor-pn2222a", resistenciaDeBase: { tipoComponente: "resistencia", valor: OHM_330 } } },
    { tipo: "diodo-de-rueda-libre", enTerminal: "llave", spec: { tipoComponente: "diodo-1n4007" } },
  ],
  acciones: ["encender", "apagar"],
  escritura: { terminal: "llave", mecanismo: "nivel", nivelDe: { encender: "alto", apagar: "bajo" } },
  compatibilidades: { placas: [ESP32] },
}
const CAT = construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: [...COMPONENTES_CATALOGO_MINIMO, cargaDePrueba], placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex)
const KC = crearConocimiento(CAT)

function proyecto(opsEnOrdenDeLectura) {
  // Los ids de pieza salen de un contador que también avanza con cada conexión: todas las piezas se
  // agregan antes de unir, para que cmp-4 sea la primera agregada después de las cuatro de base.
  const esPieza = (op) => op[0] === "SetPlaca" || op[0] === "AgregarComponente"
  const ops = [...opsEnOrdenDeLectura.filter(esPieza), ...opsEnOrdenDeLectura.filter((op) => !esPieza(op))]
  let p = crearProyecto({ catalogoVersion: CAT.version, catalogoHash: CAT.hash, generadorId: () => "proyecto-llave-vista", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, CAT)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const unir = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const PIEZAS = [["SetPlaca", { placa: ESP32 }], agregar(CARGA), agregar("transistor-pn2222a"), agregar("resistencia"), agregar("diodo-1n4007"), ["AsignarPin", { componente: "cmp-0", terminal: "llave", pin: "GPIO25" }]]
const COLECTOR = unir("cmp-0", "llave", "cmp-1", "colector")
const BASE = unir("cmp-1", "base", "cmp-2", "a")
const ANODO = unir("cmp-0", "llave", "cmp-3", "anodo")
const SANA = [...PIEZAS, COLECTOR, BASE, ANODO]

const vista = (p) => proyectarVista(p, CAT, KC)
/** Un extremo de cable, en corto: «GPIO25», «cmp-2.b», «GND». */
const corto = (e) => (e.tipo === "pinPlaca" ? e.pinSemantico : e.tipo === "terminal" ? `${e.componente}.${e.terminal}` : e.destino)
const cablesEnCorto = (p) => vista(p).cables.map((c) => [corto(c.desde), corto(c.hasta)])
const delPin = (p) => vista(p).cables.filter((c) => c.desde.tipo === "pinPlaca" || c.hasta.tipo === "pinPlaca").map((c) => [corto(c.desde), corto(c.hasta)])
const llevaNuncaElPinALaCarga = (p, caso) => {
  for (const c of vista(p).cables) {
    const extremos = [c.desde, c.hasta]
    const tocaPin = extremos.some((e) => e.tipo === "pinPlaca")
    const tocaCarga = extremos.some((e) => e.tipo === "terminal" && e.componente === "cmp-0")
    assert.ok(!(tocaPin && tocaCarga), `${caso}: un cable va del GPIO directo a la carga (${c.id})`)
  }
}

test("VIS-1 con la llave sana el pin sale de la pata libre de la resistencia, y después base y colector, contiguos; emisor a GND y cátodo a 5 V; ningún cable del GPIO a la carga", () => {
  const p = proyecto(SANA)
  assert.deepEqual(cablesEnCorto(p), [
    ["cmp-0.positivo", "V5"],
    ["GPIO25", "cmp-2.b"],
    ["cmp-2.a", "cmp-1.base"],
    ["cmp-1.colector", "cmp-0.llave"],
    ["cmp-1.emisor", "GND"],
    ["cmp-3.catodo", "V5"],
    ["cmp-0.llave", "cmp-3.anodo"],
  ])
  // Cada conexión de la IR sale una sola vez (la fusión no duplica ni pierde cables).
  const ids = vista(p).cables.map((c) => c.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const cx of p.conexiones) assert.ok(ids.includes(`cable-conexion-${cx.id}`), cx.id)
  // Todo el grupo va por el camino de la carga.
  assert.deepEqual([...new Set(vista(p).cables.map((c) => c.camino))], ["cmp-0"])
  llevaNuncaElPinALaCarga(p, "sana")
})

test("VIS-2 resistencia, transistor y diodo se dibujan JUNTO a la carga, en su zona, con su explicación (PROPUESTA) y la resistencia con su valor", () => {
  const v = vista(proyecto(SANA))
  assert.deepEqual(
    v.componentes.map((c) => [c.id, c.agrupadoCon, c.zona, c.atributos.value ?? null]),
    [
      ["cmp-2", "cmp-0", "salida", "330"],
      ["cmp-1", "cmp-0", "salida", null],
      ["cmp-3", "cmp-0", "salida", null],
      ["cmp-0", null, "salida", null],
    ],
  )
  const explicacion = Object.fromEntries(v.componentes.map((c) => [c.id, c.explicacion]))
  assert.equal(explicacion["cmp-1"], `Es la llave del ${CARGA}: el pin maneja el transistor a través de la resistencia, y el transistor deja pasar la corriente de la carga.`)
  assert.equal(explicacion["cmp-2"], explicacion["cmp-1"])
  assert.equal(explicacion["cmp-3"], `Protege al transistor del golpe de tensión que devuelve el ${CARGA} cada vez que se apaga.`)
  // Sin diodo, la llave se dibuja igual y el diodo no se inventa.
  const sinDiodo = vista(proyecto([...PIEZAS, COLECTOR, BASE]))
  assert.deepEqual(sinDiodo.componentes.map((c) => [c.id, c.agrupadoCon]), [["cmp-2", "cmp-0"], ["cmp-1", "cmp-0"], ["cmp-0", null], ["cmp-3", null]])
  assert.deepEqual(delPin(proyecto([...PIEZAS, COLECTOR, BASE])), [["GPIO25", "cmp-2.b"]])
})

test("VIS-3 sin una llave clara NO hay cable del pin: nunca del GPIO a la carga, en ninguno de los armados que el núcleo marca", () => {
  const casos = {
    "directo, sin transistor": [["SetPlaca", { placa: ESP32 }], agregar(CARGA), agregar("diodo-1n4007"), ["AsignarPin", { componente: "cmp-0", terminal: "llave", pin: "GPIO25" }], unir("cmp-0", "llave", "cmp-1", "anodo")],
    "transistor suelto": [...PIEZAS, BASE, ANODO],
    "carga en la base": [...PIEZAS, unir("cmp-0", "llave", "cmp-1", "base"), ANODO],
    // Los dos de abajo se agregaron tras las mutaciones v5 y v12 del corte L4: sin el chequeo del rol
    // del colector o del de la base, la vista fusionaba una llave con la carga en el emisor o con la
    // resistencia en el emisor, y ningún caso de arriba lo veía (el transistor tenía UNA conexión).
    "carga en el emisor, base con su resistencia": [...PIEZAS, unir("cmp-0", "llave", "cmp-1", "emisor"), BASE, ANODO],
    "resistencia en el emisor": [...PIEZAS, COLECTOR, unir("cmp-1", "emisor", "cmp-2", "a"), ANODO],
    "sin resistencia de base": [...PIEZAS, COLECTOR, ANODO],
    "resistencia con la otra pata ocupada": [...SANA, agregar("diodo-1n4007"), unir("cmp-2", "b", "cmp-4", "anodo")],
    "resistencia puenteada": [...SANA, unir("cmp-1", "base", "cmp-2", "b")],
    "emisor con otra conexión": [...SANA, agregar("resistencia"), unir("cmp-1", "emisor", "cmp-4", "a")],
    "colector compartido": [...SANA, agregar(CARGA), unir("cmp-4", "llave", "cmp-1", "colector")],
    "base con otra conexión": [...SANA, agregar("diodo-1n4007"), unir("cmp-1", "base", "cmp-4", "anodo")],
  }
  for (const [caso, ops] of Object.entries(casos)) {
    const p = proyecto(ops)
    // Control: el núcleo marca este armado (si no, este caso no probaría nada sobre la vista).
    assert.ok(validarProyecto(p, CAT).some((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos.requisito === "llave-transistor"), `${caso}: el núcleo no lo marca`)
    assert.deepEqual(delPin(p), [], caso)
    llevaNuncaElPinALaCarga(p, caso)
    // Las conexiones de la IR siguen dibujándose tal cual: lo que falta es sólo el cable del pin.
    const ids = vista(p).cables.map((c) => c.id)
    for (const cx of p.conexiones) assert.ok(ids.includes(`cable-conexion-${cx.id}`), `${caso}: ${cx.id}`)
  }
})

// REESCRITO a propósito (fix de la topología estricta, revisión del 2026-12-05). Antes el control decía
// «para el núcleo alcanza con una llave sana» y daba por bueno que el núcleo dijera LISTO mientras la
// vista, sin saber cuál dibujar, no ponía el cable del pin. Ese desacuerdo era el defecto: un proyecto
// listo que no se puede armar mirando el dibujo, con una pieza de más en la pata de la carga. Ahora el
// núcleo exige la llave exacta y marca los dos transistores; la vista sigue sin elegir, y los dos dicen
// lo mismo. El caso completo, con el buzzer real, vive en `llave-topologia-estricta.test.mjs`.
test("VIS-4 fail-closed ante lo ambiguo: con dos transistores en la carga no se elige cuál dibujar, y el núcleo tampoco lo da por bueno", () => {
  const p = proyecto([...SANA, agregar("transistor-pn2222a"), unir("cmp-0", "llave", "cmp-4", "colector")])
  assert.deepEqual(
    validarProyecto(p, CAT).filter((m) => m.codigo === "REQUISITO_INSATISFECHO").map((m) => [m.datos.requisito, m.datos.causa, m.severidad]),
    [["llave-transistor", "pata-de-control-con-otra-conexion", "blocking"]],
    "control: el núcleo marca el transistor de más",
  )
  assert.deepEqual(delPin(p), [])
  llevaNuncaElPinALaCarga(p, "dos transistores")
})

test("VIS-5 sin pin asignado no hay nada que fusionar ni cable del pin; la llave ya armada no se agrupa todavía por fusión", () => {
  const sinPin = proyecto([["SetPlaca", { placa: ESP32 }], agregar(CARGA), agregar("transistor-pn2222a"), agregar("resistencia"), agregar("diodo-1n4007"), COLECTOR, BASE, ANODO])
  assert.deepEqual(delPin(sinPin), [])
  const v = vista(sinPin)
  // La resistencia no está unida a la carga: sin fusión no se agrupa con ella.
  assert.equal(v.componentes.find((c) => c.id === "cmp-2").agrupadoCon, null)
})
