// El resumen de un proyecto que se guarda en la cuenta (`opencode/plataforma/resumen-proyecto.ts`).
// Corre con: node --test tests/plataforma-resumen-proyecto.test.mjs
//
// POR QUÉ IMPORTA. La plataforma rechaza el resumen ENTERO si trae un `\r`, una
// tabulación, un carácter de control o más de 2.000 caracteres (contrato del gestor
// de proyectos, agregado 1). Si este texto sale mal, el docente no puede guardar su
// proyecto y el motivo no es nada que él haya hecho. Por eso acá no se prueba sólo
// que «dice algo»: se prueba que lo que sale SIEMPRE pasa por `prepararResumen`, que
// es el mismo chequeo que se hace antes de mandar.
//
// QUÉ SE MIDE. Circuitos armados con operaciones REALES del motor y proyectados con
// el catálogo real (no una vista inventada a mano), más casos límite con una vista
// armada a mano para lo que el catálogo de hoy no produce: nombres con saltos de
// línea, cientos de piezas, cientos de reglas.
//
// MUTACIONES que ponen rojo este archivo (probadas con el cambio ya commiteado):
// ver el cuerpo del commit que lo agregó.

import { test } from "node:test"
import assert from "node:assert/strict"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")

const { resumenDeProyecto, AVISO_DE_CORTE, MAX_LARGO_PIEZAS } = await import(join(REPO, "opencode/plataforma/resumen-proyecto.ts"))
const { prepararResumen, MAX_LARGO_RESUMEN } = await import(join(REPO, "opencode/plataforma/proyectos-remotos.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { CONOCIMIENTO_ACTIVO } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))

const catalogo = CONOCIMIENTO_ACTIVO.catalogo

let n = 0
function vistaDe(pasos, placa = "esp32-devkit-v1") {
  let p = { ...crearProyecto({ generadorId: () => "resumen", ahora: () => "2026-01-01T00:00:00.000Z", catalogoVersion: catalogo.version, catalogoHash: catalogo.hash }), placa }
  for (const [tipo, payload] of pasos) {
    const r = ejecutarOperacion(p, { idOperacion: `res-${n++}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  }
  return proyectarVista(p, catalogo)
}

const PRESIONADO = { sensor: "cmp-0", capacidad: "estadoBooleano", comparador: ">=", umbral: { valor: 1, unidad: "ninguna", magnitud: "estadoBooleano" } }
const PULSADOR_Y_LED = [
  ["AgregarComponente", { tipo: "pulsador" }], // cmp-0
  ["AgregarComponente", { tipo: "led" }], // cmp-1
  ["AgregarComponente", { tipo: "resistencia" }], // cmp-2
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }],
  ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO18" }],
  ["Conectar", { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } }],
]
const REGLA_COMPLETA = ["SetComportamiento", { comportamiento: { cuando: PRESIONADO, entonces: { actuador: "cmp-1", accion: "encender" } } }]
const REGLA_A_MEDIAS = ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0" } } }]

/** Una vista armada a mano, para los casos que el catálogo de hoy no produce. */
function vistaAMano({ placa = "Placa de prueba", piezas = [], reglas = [], estado = "Todavía le falta algo" } = {}) {
  return {
    placa: placa === null ? null : { nombre: placa },
    componentes: piezas.map((nombre) => ({ nombre })),
    resumen: {
      estado: { texto: estado },
      reglas: reglas.length > 0 ? reglas.map((texto) => ({ texto })) : [{ texto: "Todavía no hay ninguna regla: el circuito no hace nada." }],
      hayReglas: reglas.length > 0,
    },
  }
}

// ── con el motor y el catálogo de verdad ────────────────────────────────────

test("un circuito con una regla: placa, piezas, estado y qué hace, renglón por renglón", () => {
  const vista = vistaDe([...PULSADOR_Y_LED, REGLA_COMPLETA])
  // Precondiciones: si el catálogo cambia estos nombres, el test lo dice acá y no más abajo.
  assert.equal(vista.placa.nombre, "ESP32 DevKit")
  assert.deepEqual(vista.componentes.map((c) => c.nombre).sort(), ["LED", "Pulsador", "Resistencia"])

  const renglones = resumenDeProyecto(vista).split("\n")
  assert.equal(renglones[0], "Placa: ESP32 DevKit.")
  assert.equal(renglones[1], `Piezas (3): ${vista.componentes.map((c) => c.nombre).join(", ")}.`)
  assert.equal(renglones[2], `Estado: ${vista.resumen.estado.texto}.`)
  assert.equal(renglones[3], "Qué hace:")
  assert.equal(renglones[4], "1. Mientras el Pulsador esté presionado, el LED está encendido.")
  assert.equal(renglones.length, 5)
})

test("las reglas van numeradas, también la que está sin terminar", () => {
  const renglones = resumenDeProyecto(vistaDe([...PULSADOR_Y_LED, REGLA_COMPLETA, REGLA_A_MEDIAS])).split("\n")
  assert.deepEqual(renglones.slice(3), ["Qué hace:", "1. Mientras el Pulsador esté presionado, el LED está encendido.", "2. Hay una regla sin terminar."])
})

test("sin reglas, la frase que lo dice va SIN número", () => {
  const renglones = resumenDeProyecto(vistaDe(PULSADOR_Y_LED)).split("\n")
  assert.deepEqual(renglones.slice(3), ["Qué hace:", "Todavía no hay ninguna regla: el circuito no hace nada."])
})

test("un proyecto vacío y sin placa también tiene resumen, y dice lo que falta", () => {
  const resumen = resumenDeProyecto(vistaDe([], null))
  const renglones = resumen.split("\n")
  assert.equal(renglones[0], "Placa: todavía no se eligió.")
  assert.equal(renglones[1], "Piezas: ninguna todavía.")
  assert.equal(prepararResumen(resumen), resumen)
})

test("lo que sale de un circuito real pasa el chequeo que se hace antes de mandar, sin cambiar", () => {
  for (const pasos of [[], PULSADOR_Y_LED, [...PULSADOR_Y_LED, REGLA_COMPLETA], [...PULSADOR_Y_LED, REGLA_COMPLETA, REGLA_A_MEDIAS]]) {
    const resumen = resumenDeProyecto(vistaDe(pasos))
    assert.equal(prepararResumen(resumen), resumen)
  }
})

test("el mismo circuito da el mismo resumen: no depende de cuándo se arma", () => {
  assert.equal(resumenDeProyecto(vistaDe([...PULSADOR_Y_LED, REGLA_COMPLETA])), resumenDeProyecto(vistaDe([...PULSADOR_Y_LED, REGLA_COMPLETA])))
})

// ── lo que el catálogo de hoy no produce ────────────────────────────────────

test("un salto de línea de Windows, una tabulación o un carácter de control en un nombre no llegan al resumen", () => {
  const resumen = resumenDeProyecto(
    vistaAMano({ placa: "Placa\r\nrara", piezas: ["LED\tverde", "Sensor\u0007", "Motor\u2028paso"], reglas: ["Si pasa\r\nesto, pasa aquello."], estado: "Todo\u0000bien" }),
  )
  assert.equal(prepararResumen(resumen), resumen, "tiene que pasar el chequeo tal cual, sin que haya que normalizar nada")
  assert.deepEqual(resumen.split("\n"), ["Placa: Placa rara.", "Piezas (3): LED verde, Sensor, Motor paso.", "Estado: Todo bien.", "Qué hace:", "1. Si pasa esto, pasa aquello."])
})

test("el estado no duplica el punto si el texto ya lo trae", () => {
  assert.equal(resumenDeProyecto(vistaAMano({ estado: "Falta algo." })).split("\n")[2], "Estado: Falta algo.")
  assert.equal(resumenDeProyecto(vistaAMano({ estado: "Falta algo" })).split("\n")[2], "Estado: Falta algo.")
})

test("con cientos de piezas, el renglón se corta diciendo cuántas quedaron afuera", () => {
  const piezas = Array.from({ length: 300 }, (_, i) => `Pieza número ${i + 1}`)
  const renglon = resumenDeProyecto(vistaAMano({ piezas })).split("\n")[1]
  assert.ok(renglon.length <= MAX_LARGO_PIEZAS, `el renglón mide ${renglon.length}`)
  assert.ok(renglon.startsWith("Piezas (300): Pieza número 1, Pieza número 2, "))
  const m = renglon.match(/ y (\d+) más\.$/)
  assert.ok(m, `tiene que terminar con «y N más.»: ${renglon.slice(-40)}`)
  // La cuenta se hace a mano: las que se nombraron más las que quedaron afuera son las 300.
  const nombradas = renglon.slice("Piezas (300): ".length).split(" y ")[0].split(", ").length
  assert.equal(nombradas + Number(m[1]), 300)
  assert.ok(nombradas >= 10, "tiene que nombrar unas cuantas, no cortar en la primera")
})

test("si todas las piezas entran, no dice «y N más»", () => {
  const renglon = resumenDeProyecto(vistaAMano({ piezas: ["LED", "Pulsador"] })).split("\n")[1]
  assert.equal(renglon, "Piezas (2): LED, Pulsador.")
})

test("con más reglas de las que entran, pone las que entran enteras y lo dice al final", () => {
  const reglas = Array.from({ length: 200 }, (_, i) => `Mientras el sensor ${i + 1} esté activo, la salida ${i + 1} está encendida.`)
  const resumen = resumenDeProyecto(vistaAMano({ reglas }))
  assert.ok(resumen.length <= MAX_LARGO_RESUMEN, `mide ${resumen.length}`)
  assert.equal(prepararResumen(resumen), resumen)
  const renglones = resumen.split("\n")
  assert.equal(renglones.at(-1), AVISO_DE_CORTE)
  const puestas = renglones.slice(4, -1)
  assert.ok(puestas.length >= 5 && puestas.length < 200, `puso ${puestas.length} reglas`)
  // Ninguna cortada por la mitad, y en orden desde la primera.
  puestas.forEach((r, i) => assert.equal(r, `${i + 1}. ${reglas[i]}`))
  // Y no dejó lugar sin usar: la siguiente no entraba.
  const conUnaMas = [...renglones.slice(0, -1), `${puestas.length + 1}. ${reglas[puestas.length]}`, AVISO_DE_CORTE].join("\n")
  assert.ok(conUnaMas.length > MAX_LARGO_RESUMEN, "entraba una regla más y no la puso")
})

test("si las reglas entran justo, no pone el aviso de corte", () => {
  const resumen = resumenDeProyecto(vistaAMano({ reglas: ["Una.", "Dos.", "Tres."] }))
  assert.ok(!resumen.includes(AVISO_DE_CORTE))
  assert.equal(resumen.split("\n").length, 7)
})

test("ni con un texto absurdo de largo devuelve más de lo que acepta la plataforma", () => {
  const resumen = resumenDeProyecto(vistaAMano({ estado: "x".repeat(5000) }))
  assert.ok(resumen.length >= 1 && resumen.length <= MAX_LARGO_RESUMEN)
  assert.equal(prepararResumen(resumen), resumen)
})
