// Physical View UX #1 — aceptación objetiva del esquema físico (A–J) + ruteo de cables.
//
// Escenario de referencia: ESP32 + pulsador + LED + resistencia en serie, con la regla
// "mientras aprieto el pulsador, el LED está encendido". Los pines salen del proyecto
// (fixture), nunca del código de la vista.
//
//  A. zonas: Entrada/Pulsador · Controlador/ESP32 · Salida/Resistencia+LED
//  B. la resistencia queda eléctricamente ENTRE el GPIO y el LED
//  C. los rótulos de GPIO visibles son las asignaciones del proyecto
//  D. GND es físico/conectable y nunca aparece como GPIO elegible
//  E. el agrupamiento derivado no se persiste en la IR
//  F. cambiar el pin en el proyecto cambia rótulo y camino (sin rótulos viejos)
//  G. la identidad de las piezas es estable
//  H. lo no soportado / sin dibujo queda visible, nada se omite
//  I. la vista no crea verdad electrónica propia (sigue a ComponentKnowledge)
//  J. recargar produce la misma proyección
//  + ruteo.js: geometría pura (cruces, extremos, rodeo, determinismo)
//  + H11: la llave de transistor sin cables encimados y con la carga dentro de su marco

import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { REPO, nuevoDir, nuevoIdProyecto } from "./phase2-helpers.mjs"

const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { planDePintado } = await import(join(REPO, "opencode/vista-fisica/web/plan-de-pintado.js"))
const { pintar } = await import(join(REPO, "opencode/vista-fisica/web/pintar.js"))
const { rutear, contarCruces, puntoDeAncla } = await import(join(REPO, "opencode/vista-fisica/web/ruteo.js"))
const { CONOCIMIENTO_ACTIVO } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))

const catalogo = CONOCIMIENTO_ACTIVO.catalogo

// ════════════════════════════════════════════════════════════════════════════════════
// Fixtures
// ════════════════════════════════════════════════════════════════════════════════════

let n = 0
function aplicarTodo(servicio, pasos) {
  for (const [tipo, payload] of pasos) {
    const r = servicio.aplicar({ idOperacion: `ux1-${n++}`, actor: "agente", baseRevision: servicio.snapshot().revision, tipo, payload })
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.motivos ?? r)}`)
  }
}

const REGLA = { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "estadoBooleano", comparador: ">=", umbral: { valor: 1, unidad: "ninguna", magnitud: "estadoBooleano" } }, entonces: { actuador: "cmp-1", accion: "encender" } } }

/** Escenario de referencia por el camino de producción (servicio con vista). */
function referencia(pinPulsador = "GPIO4", pinLed = "GPIO18") {
  const directorio = nuevoDir("ux1-referencia")
  const idProyecto = nuevoIdProyecto("ux1")
  const servicio = obtenerServicioDeProyectoConVista({ directorio, idProyecto })
  aplicarTodo(servicio, [
    ["SetPlaca", { placa: "esp32-devkit-v1" }],
    ["AgregarComponente", { tipo: "pulsador" }], // cmp-0
    ["AgregarComponente", { tipo: "led" }], // cmp-1
    ["AgregarComponente", { tipo: "resistencia" }], // cmp-2
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: pinPulsador }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: pinLed }],
    ["Conectar", { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } }],
    ["SetComportamiento", REGLA],
  ])
  return { servicio, directorio, idProyecto }
}

function documentoFake() {
  const crear = (tag) => ({
    tagName: tag,
    atributos: {},
    hijos: [],
    textContent: "",
    setAttribute(k, v) {
      this.atributos[k] = String(v)
    },
    appendChild(h) {
      this.hijos.push(h)
      return h
    },
  })
  return { createElement: crear }
}
const todos = (nodo) => [nodo, ...(nodo.hijos ?? []).flatMap(todos)]
const textoDe = (nodo) => todos(nodo).map((x) => x.textContent ?? "").join(" ")

function proyectoDirecto(pasos, placa = "esp32-devkit-v1") {
  let p = { ...crearProyecto({ generadorId: () => "ux1-directo", ahora: () => "2026-01-01T00:00:00.000Z", catalogoVersion: catalogo.version, catalogoHash: catalogo.hash }), placa }
  for (const [tipo, payload] of pasos) {
    const r = ejecutarOperacion(p, { idOperacion: `ux1d-${n++}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  }
  return p
}

// ════════════════════════════════════════════════════════════════════════════════════
// A — zonas
// ════════════════════════════════════════════════════════════════════════════════════

test("A: el escenario de referencia se proyecta en Entrada/Pulsador · Controlador/ESP32 · Salida/Resistencia+LED", () => {
  const { servicio } = referencia()
  try {
    const vista = servicio.snapshot().vista
    assert.deepEqual(vista.zonas.map((z) => [z.rol, z.titulo]), [["entrada", "Entrada"], ["controlador", "Controlador"], ["salida", "Salida"]])
    const porId = Object.fromEntries(vista.componentes.map((c) => [c.id, c]))
    assert.equal(porId["cmp-0"].zona, "entrada")
    assert.equal(porId["cmp-1"].zona, "salida")
    assert.equal(porId["cmp-2"].zona, "salida", "la resistencia del LED va a la zona del LED (requisito), no a 'otras'")
    assert.equal(porId["cmp-2"].agrupadoCon, "cmp-1")
    assert.equal(porId["cmp-2"].explicacion, "Protege al LED limitando la corriente.")
    assert.equal(vista.placa.nombre, "ESP32 DevKit")

    const raiz = pintar(documentoFake(), planDePintado(vista))
    const zona = (rol) => raiz.circuito.hijos.find((z) => z.atributos["data-zona"] === rol)
    assert.deepEqual(raiz.circuito.hijos.map((z) => z.atributos["data-zona"]), ["entrada", "controlador", "salida"])
    const tags = (rol) => todos(zona(rol)).filter((x) => x.tagName.startsWith("wokwi-")).map((x) => x.tagName)
    assert.deepEqual(tags("entrada"), ["wokwi-pushbutton"])
    assert.deepEqual(tags("controlador"), ["wokwi-esp32-devkit-v1"])
    assert.deepEqual(tags("salida"), ["wokwi-resistor", "wokwi-led"])
    assert.match(textoDe(zona("entrada")), /Entrada.*Pulsador/s)
    assert.match(textoDe(zona("controlador")), /Controlador.*ESP32 DevKit/s)
    assert.match(textoDe(zona("salida")), /Salida.*Resistencia.*LED/s)
    // La resistencia y el LED comparten UN grupo, con la explicación visible.
    const grupo = todos(zona("salida")).find((x) => x.atributos["data-grupo-fusion"] === "true")
    assert.deepEqual(todos(grupo).filter((x) => x.tagName.startsWith("wokwi-")).map((x) => x.tagName), ["wokwi-resistor", "wokwi-led"])
    assert.match(textoDe(grupo), /Resistencia: Protege al LED limitando la corriente\./)
  } finally {
    servicio.cerrar()
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// B — la resistencia entre el GPIO y el LED
// ════════════════════════════════════════════════════════════════════════════════════

test("B: el camino de salida es GPIO → resistencia → LED → GND, todo con el mismo camino (el LED)", () => {
  const { servicio } = referencia()
  try {
    const vista = servicio.snapshot().vista
    const cableado = planDePintado(vista).find((i) => i.tipo === "cableado")
    const delLed = cableado.cables.filter((c) => c.camino === "cmp-1")
    assert.equal(delLed.length, 3)
    const [gpio, puente, gnd] = delLed
    assert.equal(gpio.desde.entidad.tipo, "placa")
    assert.equal(gpio.desde.etiqueta, "GPIO18 (D18)")
    assert.deepEqual(gpio.hasta.entidad, { tipo: "componente", id: "cmp-2" }, "del GPIO se va a la RESISTENCIA, no al LED")
    assert.deepEqual(puente.desde.entidad, { tipo: "componente", id: "cmp-2" })
    assert.deepEqual(puente.hasta.entidad, { tipo: "componente", id: "cmp-1" })
    assert.deepEqual(puente.hasta.anclas, ["A"], "llega al ánodo del LED")
    assert.deepEqual(gnd.desde.entidad, { tipo: "componente", id: "cmp-1" })
    assert.deepEqual(gnd.desde.anclas, ["C"], "sale del cátodo")
    assert.equal(gnd.hasta.potencia, true)
    // Ningún cable une directo el GPIO con el LED.
    assert.ok(!cableado.cables.some((c) => c.desde.entidad.tipo === "placa" && !c.desde.potencia && c.hasta.entidad.id === "cmp-1"))
  } finally {
    servicio.cerrar()
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// C — rótulos de GPIO = asignaciones del proyecto
// ════════════════════════════════════════════════════════════════════════════════════

test("C: cada rótulo de GPIO del esquema corresponde a una asignación real del proyecto (y ninguno sobra)", () => {
  const { servicio } = referencia("GPIO5", "GPIO25")
  try {
    const snap = servicio.snapshot()
    const asignados = snap.proyecto.componentes.flatMap((c) => Object.values(c.pines)).sort()
    assert.deepEqual(asignados, ["GPIO25", "GPIO5"])
    const cableado = planDePintado(snap.vista).find((i) => i.tipo === "cableado")
    const rotulos = cableado.cables.flatMap((c) => [c.desde, c.hasta]).filter((e) => e.entidad.tipo === "placa" && !e.potencia).map((e) => e.etiqueta).sort()
    assert.deepEqual(rotulos, ["GPIO25 (D25)", "GPIO5 (D5)"])
    // Los pines usados son los del proyecto: ninguno de los de otros tests se cuela.
    assert.doesNotMatch(JSON.stringify(cableado), /GPIO4\b|GPIO18\b/)
  } finally {
    servicio.cerrar()
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// D — GND físico, nunca GPIO elegible
// ════════════════════════════════════════════════════════════════════════════════════

test("D: GND se muestra como terminal de potencia (GND (masa), pines GND.1/GND.2) y nunca entre los GPIO elegibles", () => {
  const { servicio } = referencia()
  try {
    const vista = servicio.snapshot().vista
    const rieles = vista.cables.filter((c) => c.hasta.tipo === "rielFijo").map((c) => c.hasta.potencia)
    assert.equal(rieles.length, 2, "cátodo del LED + GND del pulsador")
    // 2026-11-26: se sumó `rol`. Este `deepEqual` es exacto A PROPÓSITO (fija todo lo que viaja
    // del terminal de potencia); cambió porque el servidor ahora manda además el rol que la placa
    // declara, que es de donde sale el color y el trazo del cable. No se aflojó a «contiene».
    for (const p of rieles) assert.deepEqual(p, { id: "GND", etiqueta: "GND (masa)", anclasWokwi: ["GND.1", "GND.2"], rol: "tierra" })
    const plan = planDePintado(vista)
    for (const selector of plan.filter((i) => i.tipo === "selectorGpio")) {
      assert.ok(!selector.opciones.some((o) => /GND|3V3|VIN|5V/.test(o.valor)), `${selector.componenteId}.${selector.terminalId}`)
    }
    const gnd = plan.find((i) => i.tipo === "cableado").cables.filter((c) => c.hasta.potencia)
    assert.equal(gnd.length, 2)
    for (const c of gnd) assert.equal(c.hasta.etiqueta, "GND (masa)")
  } finally {
    servicio.cerrar()
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// E — nada derivado se persiste
// ════════════════════════════════════════════════════════════════════════════════════

test("E: zonas, grupos, caminos y explicaciones NO se guardan en el proyecto (D-06: derivado)", () => {
  const { servicio, directorio, idProyecto } = referencia()
  try {
    servicio.snapshot() // proyecta la vista
  } finally {
    servicio.cerrar()
  }
  const documento = readFileSync(join(directorio, `${idProyecto}.json`), "utf8")
  for (const clave of ["zona", "zonas", "agrupadoCon", "camino", "explicacion", "anclasWokwi", "potencia", "elementoWokwi"]) {
    assert.ok(!documento.includes(`"${clave}"`), `"${clave}" apareció en el documento guardado`)
  }
  const proyecto = JSON.parse(documento)
  const camposIR = new Set(["id", "tipo", "pines", "propiedades"])
  for (const componente of proyecto.componentes) {
    for (const clave of Object.keys(componente)) assert.ok(camposIR.has(clave), `campo no-IR "${clave}" guardado en ${componente.id}`)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// F — cambiar el pin cambia rótulo y camino
// ════════════════════════════════════════════════════════════════════════════════════

test("F: reasignar el LED de GPIO18 a GPIO26 cambia el rótulo y el cable; no queda ningún GPIO18", () => {
  const { servicio } = referencia()
  try {
    const antes = planDePintado(servicio.snapshot().vista)
    assert.match(JSON.stringify(antes.find((i) => i.tipo === "cableado")), /GPIO18 \(D18\)/)
    aplicarTodo(servicio, [["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO26" }]])
    const despues = planDePintado(servicio.snapshot().vista)
    const cableado = despues.find((i) => i.tipo === "cableado")
    const gpio = cableado.cables.find((c) => c.camino === "cmp-1" && c.desde.entidad.tipo === "placa" && !c.desde.potencia)
    assert.equal(gpio.desde.etiqueta, "GPIO26 (D26)")
    assert.deepEqual(gpio.desde.anclas, ["D26"])
    assert.doesNotMatch(JSON.stringify(despues.filter((i) => i.tipo === "cableado" || i.tipo === "filaCable")), /GPIO18|D18/, "ningún rótulo viejo")
  } finally {
    servicio.cerrar()
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// G — identidad estable
// ════════════════════════════════════════════════════════════════════════════════════

test("G: las piezas pintadas llevan el id de la IR; numerar 'LED 2' no cambia ningún id, y un cambio de pin tampoco", () => {
  const p = proyectoDirecto([
    ["AgregarComponente", { tipo: "led" }], // cmp-0
    ["AgregarComponente", { tipo: "led" }], // cmp-1
    ["AsignarPin", { componente: "cmp-0", terminal: "anodo", pin: "GPIO18" }],
  ])
  const vista = proyectarVista(p, catalogo)
  assert.deepEqual(vista.componentes.map((c) => [c.id, c.nombre]), [["cmp-0", "LED"], ["cmp-1", "LED 2"]])
  const raiz = pintar(documentoFake(), planDePintado(vista))
  const ids = todos(raiz.circuito).filter((x) => x.tagName.startsWith("wokwi-") && x.atributos["data-entidad-tipo"] === "componente").map((x) => x.atributos["data-entidad-id"])
  assert.deepEqual(ids, ["cmp-0", "cmp-1"])
  const p2 = ejecutarOperacion(p, { idOperacion: "g-1", actor: "agente", baseRevision: p.revision, tipo: "AsignarPin", payload: { componente: "cmp-0", terminal: "anodo", pin: "GPIO19" } }, catalogo).proyecto
  assert.deepEqual(proyectarVista(p2, catalogo).componentes.map((c) => [c.id, c.nombre]), [["cmp-0", "LED"], ["cmp-1", "LED 2"]])
})

// ════════════════════════════════════════════════════════════════════════════════════
// H — nada se omite en silencio
// ════════════════════════════════════════════════════════════════════════════════════

// CK-CG1: el DHT22 ahora tiene dibujo; la pieza sin representación del catálogo real es el NTC.
test("H: un NTC (sin dibujo) y una resistencia suelta quedan VISIBLES; toda pieza del proyecto aparece", () => {
  const p = proyectoDirecto([
    ["AgregarComponente", { tipo: "pulsador" }], // cmp-0
    ["AgregarComponente", { tipo: "ntc" }], // cmp-1
    ["AgregarComponente", { tipo: "resistencia" }], // cmp-2 (sin conectar)
  ])
  const vista = proyectarVista(p, catalogo)
  assert.deepEqual(vista.zonas.map((z) => z.rol), ["entrada", "controlador", "salida", "otras"], "aparece la zona 'Otras piezas'")
  const raiz = pintar(documentoFake(), planDePintado(vista))
  const zona = (rol) => raiz.circuito.hijos.find((z) => z.atributos["data-zona"] === rol)
  const marca = todos(zona("entrada")).find((x) => x.atributos["data-sin-representacion"] === "true")
  assert.ok(marca, "el NTC se marca en Entrada")
  assert.match(marca.textContent, /NTC.*no tiene dibujo/)
  assert.ok(todos(zona("otras")).some((x) => x.tagName === "wokwi-resistor"), "la resistencia suelta va a 'Otras piezas'")
  for (const componente of p.componentes) {
    assert.ok(todos(raiz.circuito).some((x) => x.atributos?.["data-entidad-id"] === componente.id), `${componente.id} (${componente.tipo}) no aparece`)
  }
})

test("H: un GPIO válido que la pieza de la placa no puede dibujar (GPIO0) deja una nota VISIBLE en la pieza, nunca un cable que desaparece", () => {
  const p = proyectoDirecto([
    ["AgregarComponente", { tipo: "led" }], // cmp-0
    ["AsignarPin", { componente: "cmp-0", terminal: "anodo", pin: "GPIO0" }],
  ])
  const plan = planDePintado(proyectarVista(p, catalogo))
  assert.ok(!plan.find((i) => i.tipo === "cableado").cables.some((c) => c.id === "cable-pin-cmp-0-anodo"), "no se inventa un pin para dibujarlo")
  const nota = plan.find((i) => i.tipo === "notaConexion")
  assert.deepEqual(nota.entidad, { tipo: "componente", id: "cmp-0" })
  assert.match(nota.texto, /GPIO0/)
  const raiz = pintar(documentoFake(), plan)
  const figura = todos(raiz.circuito).find((x) => x.tagName === "figure" && x.atributos["data-entidad-id"] === "cmp-0")
  assert.ok(figura.hijos.some((h) => h.atributos["data-nota-conexion"] === "cmp-0"), "la nota está dentro del contenedor del LED")
  // Red-team UX #3: el selector muestra el pin que la IR tiene, aunque no se ofrezca como opción nueva.
  const selector = plan.find((i) => i.tipo === "selectorGpio" && i.componenteId === "cmp-0")
  assert.equal(selector.valorActual, "GPIO0")
  assert.ok(selector.opciones.some((o) => o.valor === "GPIO0" && o.etiqueta === "GPIO0 (sin pin físico en esta placa)"), "el valor actual está entre las opciones")
})

test("A (red-team #1): una resistencia conectada al ánodo de un LED SIN pin todavía igual va a Salida con su explicación (nunca a 'Otras piezas')", () => {
  const p = proyectoDirecto([
    ["AgregarComponente", { tipo: "led" }], // cmp-0, sin pin
    ["AgregarComponente", { tipo: "resistencia" }], // cmp-1
    ["Conectar", { desde: { componente: "cmp-1", terminal: "a" }, hasta: { componente: "cmp-0", terminal: "anodo" } }],
  ])
  const vista = proyectarVista(p, catalogo)
  const resistencia = vista.componentes.find((c) => c.id === "cmp-1")
  assert.equal(resistencia.zona, "salida")
  assert.equal(resistencia.explicacion, "Protege al LED limitando la corriente.")
  assert.ok(!vista.zonas.some((z) => z.rol === "otras"))
})

// ════════════════════════════════════════════════════════════════════════════════════
// I — la vista sigue a ComponentKnowledge
// ════════════════════════════════════════════════════════════════════════════════════

test("I: el destino de potencia sale de ComponentKnowledge.resolverDestino (DHT22 VCC: 3V3 en ESP32, 5V en UNO)", () => {
  const vcc = (placa) => {
    const p = proyectoDirecto([["AgregarComponente", { tipo: "dht22" }]], placa)
    return proyectarVista(p, catalogo).cables.find((c) => c.id === "cable-riel-cmp-0-vcc").hasta.potencia
  }
  const terminal = catalogo.obtenerComponente("dht22").terminales.find((t) => t.id === "vcc")
  assert.equal(vcc("esp32-devkit-v1").id, CONOCIMIENTO_ACTIVO.resolverDestino("esp32-devkit-v1", terminal).id)
  assert.equal(vcc("esp32-devkit-v1").id, "3V3")
  assert.equal(vcc("arduino-uno").id, CONOCIMIENTO_ACTIVO.resolverDestino("arduino-uno", terminal).id)
  assert.equal(vcc("arduino-uno").id, "5V")
  assert.deepEqual(vcc("arduino-uno").anclasWokwi, ["5V"])
})

// ── El rol del riel de potencia viaja del servidor al cable (2026-11-26) ──
//
// POR QUÉ. El prototipo del rediseño pintaba de rojo el cable de alimentación con un selector
// de CSS por NOMBRE de pin (`[data-riel="3V3"]`, `"5V"`, `"VIN"`): una tabla de potencias en el
// navegador, escrita en la hoja de estilos, que es justo donde el guard de abajo no miraba. En
// un Arduino UNO, o en una placa nueva con otro nombre de riel, el cable salía del color
// equivocado sin que nada lo marcara. El rol lo declara la placa en el núcleo; la ventana sólo
// lo transporta.
//
// MUTACIONES que ponen rojo estos tests (probadas con el cambio ya commiteado):
//   - `rol: declarado.rol` → `rol: "tierra"` fijo en `snapshot-a-vista.ts`       → «el servidor da el rol…»
//   - `rolPotencia: extremo.potencia.rol` → `null` en `plan-de-pintado.js`       → «el plan pasa el rol…»
//   - sacar el `setAttribute("data-rol-potencia", …)` de `cableado.js`           → «dibujarCableado…»
//   - poner el atributo también en los cables de señal                           → «dibujarCableado…»
//   - volver a `[data-riel="3V3"]` en el CSS de la página                        → «I (estático, CSS)…»
//   - sacar la regla de la tierra punteada                                        → «la tierra se distingue…»

/** DHT22 (VCC a alimentación, GND a tierra) + LED (cátodo a tierra), con pines asignados. */
function proyectoConPotencia(placa, pinSensor, pinLed) {
  return proyectoDirecto(
    [
      ["AgregarComponente", { tipo: "dht22" }], // cmp-0
      ["AgregarComponente", { tipo: "led" }], // cmp-1
      ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: pinSensor }],
      ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: pinLed }],
    ],
    placa,
  )
}

test("el servidor da el rol del riel: alimentación para el VCC del sensor (3,3 V en ESP32, 5 V en UNO) y tierra para el cátodo", () => {
  for (const [placa, idAlimentacion, pinSensor, pinLed] of [["esp32-devkit-v1", "3V3", "GPIO4", "GPIO18"], ["arduino-uno", "5V", "D4", "D7"]]) {
    const vista = proyectarVista(proyectoConPotencia(placa, pinSensor, pinLed), catalogo)
    const potencia = (id) => vista.cables.find((c) => c.id === id).hasta.potencia
    assert.deepEqual([potencia("cable-riel-cmp-0-vcc").id, potencia("cable-riel-cmp-0-vcc").rol], [idAlimentacion, "alimentacion"], placa)
    assert.equal(potencia("cable-riel-cmp-0-gnd").rol, "tierra", placa)
    assert.equal(potencia("cable-riel-cmp-1-catodo").rol, "tierra", placa)
    // No es una tabla de la vista: es lo que la placa declara en el núcleo para ESE terminal.
    for (const cable of vista.cables.filter((c) => c.hasta.tipo === "rielFijo")) {
      const declarado = CONOCIMIENTO_ACTIVO.terminalesDePotencia(placa).find((t) => t.id === cable.hasta.potencia.id)
      assert.equal(cable.hasta.potencia.rol, declarado.rol, `${placa} ${cable.id}`)
    }
  }
})

test("el plan pasa el rol del servidor al extremo del cable, y sólo a los extremos de potencia", () => {
  const vista = proyectarVista(proyectoConPotencia("esp32-devkit-v1", "GPIO4", "GPIO18"), catalogo)
  const cables = planDePintado(vista).find((i) => i.tipo === "cableado").cables
  const roles = Object.fromEntries(cables.map((c) => [c.id, [c.desde.rolPotencia, c.hasta.rolPotencia]]))
  assert.deepEqual(roles["cable-riel-cmp-0-vcc"], [null, "alimentacion"])
  assert.deepEqual(roles["cable-riel-cmp-0-gnd"], [null, "tierra"])
  assert.deepEqual(roles["cable-riel-cmp-1-catodo"], [null, "tierra"])
  assert.deepEqual(roles["cable-pin-cmp-0-senal"], [null, null], "un cable de señal no tiene rol de potencia")
  // El plan no decide: con otro rol en el modelo, sale ese otro rol.
  const trucado = JSON.parse(JSON.stringify(vista))
  trucado.cables.find((c) => c.id === "cable-riel-cmp-0-gnd").hasta.potencia.rol = "alimentacion"
  assert.equal(planDePintado(trucado).find((i) => i.tipo === "cableado").cables.find((c) => c.id === "cable-riel-cmp-0-gnd").hasta.rolPotencia, "alimentacion")
})

// Un documento falso con lo que `dibujarCableado` usa de verdad: medir piezas (`pinInfo`,
// `getBoundingClientRect`), crear nodos SVG y buscar por los tres selectores que usa el módulo.
function escenaFalsa(entidades) {
  const nodo = (tag) => ({
    tagName: tag,
    atributos: {},
    hijos: [],
    textContent: "",
    clases: new Set(),
    setAttribute(k, v) {
      this.atributos[k] = String(v)
    },
    getAttribute(k) {
      return this.atributos[k] ?? null
    },
    appendChild(h) {
      this.hijos.push(h)
      return h
    },
    classList: { toggle() {} },
  })
  const piezas = Object.entries(entidades).map(([clave, e]) => {
    const [tipo, id] = [clave.slice(0, clave.indexOf(":")), clave.slice(clave.indexOf(":") + 1)]
    return { tipo, id, style: {}, currentCSSZoom: e.zoom, pinInfo: Object.entries(e.pines).map(([name, { x, y }]) => ({ name, x, y })), getBoundingClientRect: () => ({ left: e.rect.x, top: e.rect.y, width: e.rect.w, height: e.rect.h }) }
  })
  const contenedor = {
    ...nodo("div"),
    dataset: {},
    clientWidth: 1300,
    clientHeight: 520,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1300, height: 520 }),
    querySelectorAll(selector) {
      if (selector === "svg[data-cableado]") return this.hijos.filter((h) => h.tagName === "svg").map((h) => ({ remove: () => this.hijos.splice(this.hijos.indexOf(h), 1) }))
      if (selector === "svg[data-cableado] g[data-camino]") return this.hijos.filter((h) => h.tagName === "svg").flatMap((h) => h.hijos)
      if (selector === "figure[data-camino]") return []
      const m = /^\[data-entidad-tipo="([^"]+)"\]\[data-entidad-id="([^"]+)"\]$/.exec(selector)
      assert.ok(m, `selector que la escena falsa no conoce: ${selector}`)
      return piezas.filter((p) => p.tipo === m[1] && p.id === m[2])
    },
  }
  return { doc: { createElementNS: (_ns, tag) => nodo(tag) }, contenedor }
}

test("dibujarCableado escribe el rol como data-rol-potencia en el grupo del cable, y nada en los de señal", async () => {
  // `cableado.js` es capa de navegador y usa el global `CSS.escape`; Node no lo trae.
  globalThis.CSS ??= { escape: (s) => String(s) }
  const { dibujarCableado } = await import(join(REPO, "opencode/vista-fisica/web/cableado.js"))
  const extremo = (clave, anclas, etiqueta = null, rolPotencia = null) => {
    const [tipo, id] = [clave.slice(0, clave.indexOf(":")), clave.slice(clave.indexOf(":") + 1)]
    return { entidad: { tipo, id }, anclas, etiqueta, potencia: rolPotencia !== null, rolPotencia }
  }
  const placa = "placa:esp32-devkit-v1"
  const instruccion = {
    tipo: "cableado",
    cables: [
      { id: "senal", camino: "cmp-0", desde: extremo(placa, ["D4"], "GPIO4 (D4)"), hasta: extremo("componente:cmp-0", ["1.l", "1.r"]) },
      { id: "a-tierra", camino: "cmp-0", desde: extremo("componente:cmp-0", ["2.l", "2.r"]), hasta: extremo(placa, ["GND.1", "GND.2"], "GND (masa)", "tierra") },
      // Alimentación con un rótulo cualquiera: el atributo sale del ROL, no de cómo se llama el pin.
      { id: "a-alimentacion", camino: "cmp-1", desde: extremo("componente:cmp-1", ["A"]), hasta: extremo(placa, ["VIN"], "un riel con otro nombre", "alimentacion") },
    ],
  }
  const { doc, contenedor } = escenaFalsa(ENTIDADES)
  const resultado = dibujarCableado(doc, contenedor, instruccion)
  assert.deepEqual(resultado.omitidos, [], "precondición: la escena falsa deja medir los tres cables")
  const svg = contenedor.hijos.find((h) => h.tagName === "svg")
  // (Desde H11 el <svg> también lleva el grupo de los rótulos de punta, que no es un cable.)
  const grupos = Object.fromEntries(svg.hijos.filter((g) => g.atributos["data-cable-id"]).map((g) => [g.atributos["data-cable-id"], g]))
  assert.deepEqual(Object.keys(grupos).sort(), ["a-alimentacion", "a-tierra", "senal"])
  assert.equal(grupos["a-tierra"].atributos["data-rol-potencia"], "tierra")
  assert.equal(grupos["a-alimentacion"].atributos["data-rol-potencia"], "alimentacion")
  assert.ok(!("data-rol-potencia" in grupos["senal"].atributos), "un cable de señal no lleva rol de potencia")
  assert.match(grupos["a-tierra"].atributos.class, /\bcable-potencia\b/)
  // Redibujar (cambio de tamaño) no acumula: sigue habiendo un solo <svg>.
  dibujarCableado(doc, contenedor, instruccion)
  assert.equal(contenedor.hijos.filter((h) => h.tagName === "svg").length, 1)
})

// ── El CSS de la página: lo que el navegador carga para dibujar (el <style> y la hoja compartida) ──
const cssDeLaPagina = () => {
  const html = readFileSync(join(REPO, "opencode/vista-fisica/web/index.html"), "utf8")
  const embebido = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n")
  return `${embebido}\n${readFileSync(join(REPO, "opencode/tecniabot-web/diseno/sistema.css"), "utf8")}`
}

/** Selectores de atributo del CSS que nombran un pin o un riel concreto (con o sin comillas). */
function pinesNombradosEnCss(css) {
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "")
  return [...sinComentarios.matchAll(/\[[^\]=]*[~|^$*]?=\s*["']?(?:GPIO\d+|D\d+|GND(?:\.\d)?|3V3|VIN|5V)["']?\s*(?:[is]\s*)?\]/g)].map((m) => m[0])
}

test("I (estático, CSS): la hoja de la página no elige colores por nombre de pin o de riel", () => {
  // El guard se prueba a sí mismo: tiene que marcar exactamente lo que hacía el prototipo.
  const conDefecto = `/* [data-riel="GND"] en un comentario no cuenta */
    svg .cable-potencia[data-riel="3V3"], svg .cable-potencia[data-riel=5V] { color: red; }
    [data-pin^="GPIO4"] { color: blue; } [data-rol-potencia="tierra"] .linea { stroke-dasharray: 8 4; }`
  assert.deepEqual(pinesNombradosEnCss(conDefecto), ['[data-riel="3V3"]', "[data-riel=5V]", '[data-pin^="GPIO4"]'])
  const css = cssDeLaPagina()
  assert.match(css, /data-cableado/, "no estoy leyendo el CSS de la página")
  assert.deepEqual(pinesNombradosEnCss(css), [], "el CSS decide por nombre de pin: el rol lo manda el servidor en data-rol-potencia")
})

test("la tierra se distingue por el trazo además del color, y las dos reglas cuelgan del rol", () => {
  const css = cssDeLaPagina().replace(/\/\*[\s\S]*?\*\//g, "")
  const reglas = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), cuerpo: m[2] }))
  const tierra = reglas.filter((r) => /\[data-rol-potencia="tierra"\]/.test(r.selector))
  const alimentacion = reglas.filter((r) => /\[data-rol-potencia="alimentacion"\]/.test(r.selector))
  assert.ok(tierra.some((r) => /stroke-dasharray\s*:/.test(r.cuerpo)), "la tierra tiene que ir punteada: el color nunca es el único canal")
  assert.ok(alimentacion.some((r) => /(?:^|[;\s])color\s*:/.test(r.cuerpo)), "la alimentación tiene su propio color")
  assert.ok(!alimentacion.some((r) => /stroke-dasharray\s*:/.test(r.cuerpo)), "si la alimentación también va punteada, deja de distinguirse de la tierra por el trazo")
})

test("I (estático): el código del navegador no tiene tablas de pines, potencias ni roles propias", () => {
  for (const archivo of ["plan-de-pintado.js", "pintar.js", "cableado.js", "ruteo.js"]) {
    const codigo = readFileSync(join(REPO, "opencode/vista-fisica/web", archivo), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "")
    assert.doesNotMatch(codigo, /["'`](GPIO\d+|D\d+|GND(\.\d)?|3V3|VIN|5V)["'`]/, `${archivo}: literal de pin/potencia`)
    assert.doesNotMatch(codigo, /["'`](pulsador|led|resistencia|dht22|ntc)["'`]/, `${archivo}: despacho por tipo de componente`)
    assert.doesNotMatch(codigo, /["'`](sensor|actuador|pasivo)["'`]/, `${archivo}: clasifica roles por su cuenta`)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// J — recargar da la misma proyección
// ════════════════════════════════════════════════════════════════════════════════════

test("J: cerrar y reabrir el proyecto da EXACTAMENTE la misma vista y el mismo plan", () => {
  const { servicio, directorio, idProyecto } = referencia()
  const antes = servicio.snapshot().vista
  servicio.cerrar()
  const reabierto = obtenerServicioDeProyectoConVista({ directorio, idProyecto })
  try {
    const despues = reabierto.snapshot().vista
    assert.deepEqual(despues, antes)
    assert.deepEqual(planDePintado(despues), planDePintado(antes))
  } finally {
    reabierto.cerrar()
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// ruteo.js — geometría pura, con las medidas REALES de Chromium (pinInfo)
// ════════════════════════════════════════════════════════════════════════════════════

// pinInfo real de las piezas (Chromium contra wokwi-bundle.js del repo).
const PINES_ESP32 = Object.fromEntries(
  "VIN@5,158.5 GND.2@5,149 D13@5,139.5 D12@5,130.4 D14@5,120 D27@5,110.8 D26@5,101 D25@5,91.3 D33@5,81.7 D32@5,72.2 D35@5,62.9 D34@5,53.1 VN@5,44 VP@5,34 EN@5,24 3V3@101.3,158.5 GND.1@101.3,149 D15@101.3,139.5 D2@101.3,130.4 D4@101.3,120 RX2@101.3,110.8 TX2@101.3,101 D5@101.3,91.3 D18@101.3,81.7 D19@101.3,72.2 D21@101.3,62.9 RX0@101.3,53.1 TX0@101.3,44 D22@101.3,34 D23@101.3,24"
    .split(" ")
    .map((s) => {
      const [nombre, xy] = s.split("@")
      const [x, y] = xy.split(",").map(Number)
      return [nombre, { x, y }]
    }),
)
const ENTIDADES = {
  "placa:esp32-devkit-v1": { rect: { x: 490, y: 85, w: 181.9, h: 355.3 }, zoom: 1.7, pines: PINES_ESP32, espejable: false, esPlaca: true },
  "componente:cmp-0": { rect: { x: 108, y: 324, w: 100.5, h: 75 }, zoom: 1.5, pines: { "1.l": { x: 0, y: 13 }, "2.l": { x: 0, y: 32 }, "1.r": { x: 67, y: 13 }, "2.r": { x: 67, y: 32 } }, espejable: true, esPlaca: false },
  "componente:cmp-2": { rect: { x: 997, y: 344, w: 88.5, h: 33 }, zoom: 1.5, pines: { 1: { x: 0, y: 5.65 }, 2: { x: 58.8, y: 5.65 } }, espejable: true, esPlaca: false },
  "componente:cmp-1": { rect: { x: 1122, y: 302, w: 60, h: 75 }, zoom: 1.5, pines: { A: { x: 25, y: 42 }, C: { x: 15, y: 42 } }, espejable: true, esPlaca: false },
}
const ext = (clave, anclas, etiqueta = null, potencia = false) => ({ clave, anclas, etiqueta, potencia })
const CABLES_REFERENCIA = [
  { id: "cable-pin-cmp-0-senal", camino: "cmp-0", desde: ext("placa:esp32-devkit-v1", ["D4"], "GPIO4 (D4)"), hasta: ext("componente:cmp-0", ["1.l", "1.r"]) },
  { id: "cable-riel-cmp-0-gnd", camino: "cmp-0", desde: ext("componente:cmp-0", ["2.l", "2.r"]), hasta: ext("placa:esp32-devkit-v1", ["GND.1", "GND.2"], "GND (masa)", true) },
  { id: "cable-pin-cmp-1-anodo", camino: "cmp-1", desde: ext("placa:esp32-devkit-v1", ["D18"], "GPIO18 (D18)"), hasta: ext("componente:cmp-2", ["2"]) },
  { id: "cable-conexion-conn-3", camino: "cmp-1", desde: ext("componente:cmp-2", ["1"]), hasta: ext("componente:cmp-1", ["A"]) },
  { id: "cable-riel-cmp-1-catodo", camino: "cmp-1", desde: ext("componente:cmp-1", ["C"]), hasta: ext("placa:esp32-devkit-v1", ["GND.1", "GND.2"], "GND (masa)", true) },
]

test("ruteo: el escenario de referencia se dibuja con a lo sumo 1 cruce (D4 queda entre D18 y GND.1: uno es inevitable)", () => {
  const r = rutear({ entidades: ENTIDADES, cables: CABLES_REFERENCIA })
  assert.equal(r.trazos.length, 5)
  assert.deepEqual(r.omitidos, [])
  assert.ok(r.cruces <= 1, `cruces: ${r.cruces}`)
  assert.equal(contarCruces(r.trazos), r.cruces)
})

test("ruteo: todo tramo es horizontal o vertical y cada cable empieza y termina EXACTAMENTE en un pin real", () => {
  const r = rutear({ entidades: ENTIDADES, cables: CABLES_REFERENCIA })
  for (const t of r.trazos) {
    for (let i = 1; i < t.puntos.length; i++) {
      const [a, b] = [t.puntos[i - 1], t.puntos[i]]
      assert.ok(a[0] === b[0] || a[1] === b[1], `${t.id}: tramo diagonal ${JSON.stringify([a, b])}`)
    }
    assert.deepEqual(t.puntos[0], t.extremos[0])
    assert.deepEqual(t.puntos.at(-1), t.extremos[1])
  }
  const gpio4 = r.trazos.find((t) => t.id === "cable-pin-cmp-0-senal")
  const d4 = puntoDeAncla(ENTIDADES["placa:esp32-devkit-v1"], "D4", false)
  assert.deepEqual(gpio4.extremos[0], [d4.x, d4.y], "el cable del pulsador nace en el pin D4 de la placa")
})

test("ruteo: el rótulo del GPIO va pegado al pin de la placa, del lado de afuera; los cables pieza↔pieza no llevan rótulo", () => {
  const r = rutear({ entidades: ENTIDADES, cables: CABLES_REFERENCIA })
  const d18 = r.trazos.find((t) => t.id === "cable-pin-cmp-1-anodo")
  assert.equal(d18.rotulo.texto, "GPIO18 (D18)")
  assert.equal(d18.rotulo.alinear, "start", "D18 está en la columna derecha: el rótulo crece hacia la derecha")
  assert.ok(Math.abs(d18.rotulo.x - d18.extremos[0][0]) <= 8)
  assert.equal(r.trazos.find((t) => t.id === "cable-conexion-conn-3").rotulo, null)
})

test("ruteo: un pin del lado CONTRARIO a la pieza rodea la placa (nunca la atraviesa)", () => {
  const r = rutear({ entidades: ENTIDADES, cables: CABLES_REFERENCIA })
  const placa = ENTIDADES["placa:esp32-devkit-v1"].rect
  for (const t of r.trazos) {
    for (let i = 1; i < t.puntos.length; i++) {
      const [a, b] = [t.puntos[i - 1], t.puntos[i]]
      if (a[1] === b[1]) {
        // un tramo horizontal que cruza todo el ancho de la placa tiene que ir por arriba o por abajo
        const cruzaAncho = Math.min(a[0], b[0]) < placa.x && Math.max(a[0], b[0]) > placa.x + placa.w
        if (cruzaAncho) assert.ok(a[1] < placa.y || a[1] > placa.y + placa.h, `${t.id} atraviesa la placa`)
      }
    }
  }
})

test("ruteo: la placa nunca se espeja; es determinista (misma entrada → mismo dibujo)", () => {
  const a = rutear({ entidades: ENTIDADES, cables: CABLES_REFERENCIA })
  const b = rutear({ entidades: ENTIDADES, cables: CABLES_REFERENCIA })
  assert.deepEqual(a, b)
  assert.ok(!a.espejadas.includes("placa:esp32-devkit-v1"))
})

test("ruteo: un pulsador en un pin de SU lado (D27, izquierda) se dibuja sin ningún cruce", () => {
  const cables = [
    { ...CABLES_REFERENCIA[0], desde: ext("placa:esp32-devkit-v1", ["D27"], "GPIO27 (D27)") },
    ...CABLES_REFERENCIA.slice(1),
  ]
  assert.equal(rutear({ entidades: ENTIDADES, cables }).cruces, 0)
})

test("ruteo: un extremo sin pin medible no se inventa — el cable queda en `omitidos` (sigue en la lista de texto)", () => {
  const cables = [{ id: "x", camino: null, desde: ext("placa:esp32-devkit-v1", ["NO-EXISTE"]), hasta: ext("componente:cmp-1", ["A"]) }]
  const r = rutear({ entidades: ENTIDADES, cables })
  assert.deepEqual(r.omitidos, ["x"])
  assert.equal(r.trazos.length, 0)
})

// ════════════════════════════════════════════════════════════════════════════════════
// H11 — la llave de transistor se dibujaba encimada y con el nombre de la carga cortado
// ════════════════════════════════════════════════════════════════════════════════════
//
// QUÉ ESTABA MAL (visto en la notebook el 2026-12-06): ESP32 + pulsador + buzzer activo de 5 V con
// su llave (PN2222A, 330 Ω, 1N4007). Eléctricamente bien, pero en la zona de la resistencia y el
// transistor corrían casi encimados el cable verde de GPIO25, el gris de GND del emisor, el rojo
// de 5 V del diodo y el cuerpo de la resistencia; y «Buzzer activo» quedaba cortado contra el borde
// derecho del marco de Salida. Medido en Chromium headless ANTES del arreglo: verde y GND a 9,5 px
// durante 105 px, verde y 5 V a 3,4 px durante 77 px, y el 5 V del diodo atravesando la
// resistencia y el transistor. El nombre «Buzzer activo» terminaba 43,8 px FUERA de su marco.
//
// LAS CAUSAS, tres, todas de la vista (nada eléctrico cambió):
// 1. `puntoDeAncla` elegía el borde de salida de una pata por la distancia en píxeles: la pata de
//    afuera del transistor (tres patas abajo, pieza angosta) quedaba más cerca del costado y salía
//    de costado, a la altura de las patas, cruzando la resistencia de al lado. Ahora la distancia
//    se mide en proporción al lado de la pieza.
// 2. El cable a una pata que sale de costado llegaba en línea recta a la altura de la pata: con
//    las piezas de apoyo en fila, atravesaba las de adelante (y la propia, si la pata está del
//    lado de afuera). Y los cables que bajan a la placa lo hacían 30 px desde SU pata: dos patas a
//    la misma altura (el + del ventilador y el emisor) daban 5 V y GND uno encima del otro. Ahora
//    los que van por debajo de una fila tienen cada uno su carril.
// 3. La columna de Salida tenía un piso fijo (240 px) y no crecía: la fila de cuatro piezas se
//    salía del marco. Ahora las columnas de los costados crecen con su contenido.
//
// EL CRITERIO de «encimados»: dos cables distintos corren pegados si van paralelos a menos de
// 14 px (`CARRIL_PASO`, la separación que el mismo ruteo usa entre carriles vecinos: con el borde
// de 9 px de cada cable, más cerca se leen como un solo manojo). Se tolera hasta 30 px de ese
// tramo (`STUB_HACIA_PLACA`): son los tramos de salida de dos patas vecinas de una misma pieza
// (las del buzzer están a 10 px). No cuentan dos cables que salen del MISMO pin: son el mismo
// nodo, y correr juntos es mostrar el empalme (el 5 V de la carga y el del diodo, desde VIN).
//
// Mutaciones (probadas rotas y restauradas en el commit de H11):
// - volver a la distancia en píxeles en `puntoDeAncla` → H11-3 rojo (H11-1 sigue verde: con los
//   carriles de abajo, la pata que sale de costado igual llega por debajo de la fila)
// - sacar los carriles de abajo (cada cable baja 30 px desde su pata, llega recto) → H11-1 y H11-2 rojos
// - volver a `minmax(240px, 1fr)` con `min-width: 900px` → H11-4 rojo
// - dejar la fila con su `padding-bottom: 40px` de antes → H11-4 rojo
//
// SEGUNDA RONDA (la sesión par miró la captura del dueño, 2026-12-06), tres cosas más:
// (c) las letras E/B/C del transistor vienen del dibujo propio y son diminutas. El dibujo no se
//     toca (tiene su sha en `procedencia.ts`): la vista dibuja la letra encima de cada pata, en
//     13 px. La letra sale del servidor: la pata que ya se llama «base (B)» y en el dibujo es «B».
// (d) el verde de GPIO25 y el azul del pulsador se cruzan arriba a la izquierda. Ese cruce QUEDA:
//     buscando en todas las combinaciones, sacarlo obliga al pulsador a cruzar otros cuatro
//     cables (ver H11-6). Lo que sí cambió: el ruteo recorría el lado del rodeo AFUERA del orden
//     de carriles y el presupuesto se acababa probando sólo «todos por arriba» (9 cruces en la
//     llave del buzzer, ahora 5), y dos cables que salen del mismo pin ya no cuentan como cruce.
// (e) la resistencia: las dos puntas iguales, y los cables terminaban unos 9 px por ENCIMA de
//     las puntas dibujadas (el <svg> en línea quedaba apoyado abajo de su caja, y `pinInfo` se
//     mide desde arriba). Ahora la caja es el dibujo (`line-height: 0`), y la punta libre, la del
//     pin, lleva debajo «pin GPIO25»; los tramos entre piezas que pasan por abajo le dejan lugar.
// Mutaciones de esta ronda: sacar la regla de la letra → H11-5 rojo; letra de 9 px → H11-5 rojo;
// volver el rodeo afuera o contar los cruces del mismo nodo → H11-6 rojo; sacar el «pin» de la punta puente → H11-7 rojo; sacar el
// `line-height: 0` → H11-7 rojo; sacar `LUGAR_ROTULO` del tramo entre piezas → H11-7 rojo; que
// `escalaParaElAncho` devuelva siempre 1 o sacar el margen negativo → H11-8 rojo.
// (f) 1280/1366: el esquema más ancho que la ventana se achica con `transform` (H11-8).
// LO QUE NO PRUEBA: que en la notebook del dueño se vea igual (se midió en Chromium headless a
// 1600 y 1280 px de ancho, no en su pantalla); otros tamaños de ventana; proyectos con dos filas
// de piezas de apoyo en la misma zona.

const { LLAVE_BUZZER, LLAVE_VENTILADOR } = await import(join(REPO, "tests/fixtures/ruteo-llave-h11.mjs"))
const { LUGAR_ROTULO, seCruzan } = await import(join(REPO, "opencode/vista-fisica/web/ruteo.js"))
globalThis.CSS ??= { escape: (s) => String(s) } // `cableado.js` es capa de navegador
const { rotulosDePunta, escalaParaElAncho, encajarEsquema, ESCALA_MINIMA } = await import(join(REPO, "opencode/vista-fisica/web/cableado.js"))
const PEGADOS_PX = 14
const PARALELO_TOLERADO_PX = 30

const tramosDe = (t) => t.puntos.slice(1).map((b, i) => [t.puntos[i], b])
const mismoPunto = (a, b) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01

/** Pares de cables (que no salen del mismo pin) que corren pegados más de lo tolerado: [a, b, largo]. */
function cablesEncimados(trazos) {
  const encimados = []
  for (let i = 0; i < trazos.length; i++) {
    for (let j = i + 1; j < trazos.length; j++) {
      const [a, b] = [trazos[i], trazos[j]]
      if (a.extremos.some((p) => b.extremos.some((q) => mismoPunto(p, q)))) continue
      let largo = 0
      for (const [a1, a2] of tramosDe(a)) {
        for (const [b1, b2] of tramosDe(b)) {
          for (const eje of [0, 1]) {
            const otro = 1 - eje
            if (a1[otro] !== a2[otro] || b1[otro] !== b2[otro] || Math.abs(a1[otro] - b1[otro]) >= PEGADOS_PX) continue
            const comun = Math.min(Math.max(a1[eje], a2[eje]), Math.max(b1[eje], b2[eje])) - Math.max(Math.min(a1[eje], a2[eje]), Math.min(b1[eje], b2[eje]))
            largo = Math.max(largo, comun)
          }
        }
      }
      if (largo > PARALELO_TOLERADO_PX) encimados.push([a.id, b.id, Math.round(largo)])
    }
  }
  return encimados
}

/** Piezas que un cable atraviesa sin ser uno de sus extremos: [cable, pieza]. */
function piezasAtravesadas(entrada, trazos) {
  const atravesadas = []
  for (const t of trazos) {
    const cable = entrada.cables.find((c) => c.id === t.id)
    for (const [clave, e] of Object.entries(entrada.entidades)) {
      if (e.esPlaca || clave === cable.desde.clave || clave === cable.hasta.clave) continue
      const { x, y, w, h } = e.rect
      const corta = tramosDe(t).some(([a, b]) =>
        a[1] === b[1] ? a[1] > y && a[1] < y + h && Math.max(a[0], b[0]) > x && Math.min(a[0], b[0]) < x + w : a[0] > x && a[0] < x + w && Math.max(a[1], b[1]) > y && Math.min(a[1], b[1]) < y + h,
      )
      if (corta) atravesadas.push([t.id, clave])
    }
  }
  return atravesadas
}

test("H11 los dos guards marcan lo que tienen que marcar (y no lo que no)", () => {
  const trazo = (id, puntos) => ({ id, puntos, extremos: [puntos[0], puntos.at(-1)] })
  // Como el verde y el GND de antes: 9,5 px de distancia durante 105 px.
  assert.deepEqual(cablesEncimados([trazo("verde", [[0, 265], [105, 265]]), trazo("gnd", [[0, 274.5], [105, 274.5]])]), [["verde", "gnd", 105]])
  // A 14 px ya no están pegados; pegados pero sólo 30 px, tampoco (dos tramos de salida).
  assert.deepEqual(cablesEncimados([trazo("a", [[0, 0], [200, 0]]), trazo("b", [[0, 14], [200, 14]])]), [])
  assert.deepEqual(cablesEncimados([trazo("a", [[0, 0], [0, 30]]), trazo("b", [[10, 0], [10, 30]])]), [])
  // Dos cables que salen del mismo pin son el mismo nodo.
  assert.deepEqual(cablesEncimados([trazo("a", [[0, 0], [200, 0]]), trazo("b", [[0, 0], [0, 5], [200, 5]])]), [])
  assert.deepEqual(cablesEncimados([trazo("a", [[0, 0], [200, 0]]), trazo("b", [[1, 0], [1, 5], [200, 5]])]), [["a", "b", 199]], "si no es el mismo pin, sí")
  const entrada = {
    entidades: { "componente:r": { rect: { x: 50, y: 250, w: 90, h: 36 }, esPlaca: false }, "componente:d": { rect: { x: 300, y: 250, w: 90, h: 46 }, esPlaca: false } },
    cables: [{ id: "k", desde: { clave: "placa:p" }, hasta: { clave: "componente:d" } }],
  }
  assert.deepEqual(piezasAtravesadas(entrada, [trazo("k", [[0, 261], [304, 261]])]), [["k", "componente:r"]])
  assert.deepEqual(piezasAtravesadas(entrada, [trazo("k", [[0, 330], [290, 330], [290, 261], [304, 261]])]), [])
})

test("H11-1 ruteo: en la llave del buzzer y del ventilador (y en la referencia) ningún par de cables corre pegado", () => {
  for (const [nombre, entrada] of [["buzzer", LLAVE_BUZZER], ["ventilador", LLAVE_VENTILADOR], ["referencia", { entidades: ENTIDADES, cables: CABLES_REFERENCIA }]]) {
    const r = rutear(entrada)
    assert.deepEqual(r.omitidos, [], nombre)
    assert.deepEqual(cablesEncimados(r.trazos), [], `${nombre}: cables encimados`)
  }
})

test("H11-2 ruteo: ningún cable atraviesa una pieza que no es la suya", () => {
  for (const [nombre, entrada] of [["buzzer", LLAVE_BUZZER], ["ventilador", LLAVE_VENTILADOR], ["referencia", { entidades: ENTIDADES, cables: CABLES_REFERENCIA }]]) {
    assert.deepEqual(piezasAtravesadas(entrada, rutear(entrada).trazos), [], nombre)
  }
})

test("H11-3 ruteo: las patas del transistor salen hacia abajo, y la resistencia sigue saliendo por sus puntas", () => {
  const transistor = LLAVE_BUZZER.entidades["componente:cmp-2"]
  assert.deepEqual(["E", "B", "C"].map((p) => puntoDeAncla(transistor, p, false).salida), ["abajo", "abajo", "abajo"])
  const resistencia = LLAVE_BUZZER.entidades["componente:cmp-3"]
  assert.deepEqual(["1", "2"].map((p) => puntoDeAncla(resistencia, p, false).salida), ["izq", "der"])
  // Y todo tramo sigue siendo horizontal o vertical, de pin a pin.
  for (const entrada of [LLAVE_BUZZER, LLAVE_VENTILADOR]) {
    for (const t of rutear(entrada).trazos) {
      for (const [a, b] of tramosDe(t)) assert.ok(a[0] === b[0] || a[1] === b[1], `${t.id}: tramo diagonal`)
      assert.deepEqual([t.puntos[0], t.puntos.at(-1)], t.extremos)
    }
  }
})

test("H11-4 marco: las columnas de los costados crecen con su contenido, y debajo de la fila caben los carriles", () => {
  // Medido en Chromium headless: con el piso fijo, «Buzzer activo» terminaba 43,8 px fuera del
  // marco de Salida; con estas reglas, 26 px adentro (a 1600 y a 1280 px de ventana: a 1280 el
  // esquema se desplaza de costado, como ya hacía, en vez de achicar el marco).
  const css = cssDeLaPagina().replace(/\/\*[\s\S]*?\*\//g, "")
  const reglas = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), cuerpo: m[2] }))
  const propiedad = (selector, nombre) => {
    const r = reglas.find((x) => x.selector === selector && new RegExp(`(?:^|;)\\s*${nombre}\\s*:`).test(x.cuerpo))
    return r ? r.cuerpo.match(new RegExp(`(?:^|;)\\s*${nombre}\\s*:\\s*([^;]+)`))[1].trim() : null
  }
  assert.equal(propiedad("#circuito > [data-esquema]", "grid-template-columns"), "minmax(min-content, 1fr) auto minmax(min-content, 1fr)")
  assert.equal(propiedad("#circuito > [data-esquema]", "min-width"), "min-content", "un ancho mínimo fijo deja a las columnas salirse del esquema")
  assert.equal(propiedad('[data-zona="salida"]', "min-width"), "240px", "el piso de Salida sigue, en la zona")
  assert.equal(propiedad('[data-zona="entrada"]', "min-width"), "180px", "el piso de Entrada sigue, en la zona")
  // Cuatro cables por debajo de la fila de la llave: después del lugar de los rótulos (24 px),
  // uno cada 14 px.
  const debajo = Number.parseFloat(propiedad("[data-fila-fusion]", "padding-bottom"))
  assert.ok(debajo >= LUGAR_ROTULO + 4 * 14 + 8, `debajo de la fila hay ${debajo} px: el último carril tacharía la explicación`)
})

// ── Segunda ronda: rótulos de punta y el cruce de arriba ──

/** La llave del buzzer por el núcleo (sin regla: el plan de los cables no la necesita). */
function cableadoDeLaLlave() {
  const p = proyectoDirecto([
    ["AgregarComponente", { tipo: "pulsador" }], // cmp-0
    ["AgregarComponente", { tipo: "buzzer-activo-5v" }], // cmp-1
    ["AgregarComponente", { tipo: "transistor-pn2222a" }], // cmp-2
    ["AgregarComponente", { tipo: "resistencia" }], // cmp-3
    ["AgregarComponente", { tipo: "diodo-1n4007" }], // cmp-4
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }],
    ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin: "GPIO25" }],
    ["Conectar", { desde: { componente: "cmp-1", terminal: "llave" }, hasta: { componente: "cmp-2", terminal: "colector" } }],
    ["Conectar", { desde: { componente: "cmp-2", terminal: "base" }, hasta: { componente: "cmp-3", terminal: "a" } }],
    ["Conectar", { desde: { componente: "cmp-1", terminal: "llave" }, hasta: { componente: "cmp-4", terminal: "anodo" } }],
  ])
  return planDePintado(proyectarVista(p, catalogo)).find((i) => i.tipo === "cableado")
}
const rotulosDelPlan = (cableado) =>
  cableado.cables.flatMap((c) => [c.desde, c.hasta].filter((e) => e.rotulo).map((e) => [c.id, e.entidad.id, e.anclas.join("|"), e.rotulo])).sort()

test("H11-5 (c) la letra de cada pata del transistor la dibuja la vista, legible y sobre su pata; el dibujo no se toca", () => {
  const cableado = cableadoDeLaLlave()
  const letras = rotulosDelPlan(cableado).filter(([, entidad]) => entidad === "cmp-2")
  assert.deepEqual(letras.map(([, , ancla, rotulo]) => [ancla, rotulo]).sort(), [["B", "B"], ["C", "C"], ["E", "E"]])
  // Sólo donde el servidor nombra la pata con la letra del dibujo: el diodo («ánodo», pata «A») no.
  assert.ok(!rotulosDelPlan(cableado).some(([, entidad]) => entidad === "cmp-4"), "el diodo no lleva letra: su nombre no la trae")
  // Tamaño: 13 px en el CSS (el <svg> de los cables no se escala con la ventana: 13 px también a 1280).
  const css = cssDeLaPagina().replace(/\/\*[\s\S]*?\*\//g, "")
  const regla = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => m[1].trim() === "svg[data-cableado] .rotulos-punta text")
  assert.ok(regla, "falta la regla de los rótulos de punta")
  const px = Number.parseFloat(/font\s*:[^;]*?(\d+(?:\.\d+)?)px/.exec(regla[2])[1])
  assert.ok(px >= 11, `letra de ${px} px: ilegible`)
  // Medido en Chromium (llave del buzzer, 1600 y 1280 px): fontSize 13 en las cuatro.
  // Lugar: centrada sobre su pata, adentro de la caja del transistor, nunca sobre el cable.
  const r = rutear(LLAVE_BUZZER)
  const transistor = LLAVE_BUZZER.entidades["componente:cmp-2"].rect
  for (const ancla of ["E", "B", "C"]) {
    const cable = cableado.cables.find((c) => [c.desde, c.hasta].some((e) => e.entidad.id === "cmp-2" && e.anclas.includes(ancla)))
    const [rotulo] = rotulosDePunta(r.trazos.find((t) => t.id === cable.id), cable, LLAVE_BUZZER.entidades)
    const pata = puntoDeAncla(LLAVE_BUZZER.entidades["componente:cmp-2"], ancla, false)
    assert.equal(rotulo.texto, ancla)
    assert.equal(rotulo.x, pata.x, `${ancla}: centrada sobre su pata`)
    assert.ok(rotulo.y < pata.y && rotulo.y > transistor.y, `${ancla}: arriba de la punta, adentro del transistor`)
  }
})

test("H11-6 (d) cruces entre cables de distinto nodo: menos que antes, y el de GPIO25 con el pulsador es uno solo, el que cuesta menos", () => {
  // Con el rodeo afuera del orden de carriles daba 9 (buzzer) y 11 (ventilador).
  for (const [nombre, entrada, maximo] of [["buzzer", LLAVE_BUZZER, 5], ["ventilador", LLAVE_VENTILADOR, 7]]) {
    const r = rutear(entrada)
    assert.ok(contarCruces(r.trazos) <= maximo, `${nombre}: ${contarCruces(r.trazos)} cruces entre cables de distinto nodo`)
    const [verde, azul] = ["cable-pin-cmp-1-llave", "cable-pin-cmp-0-senal"].map((id) => tramosDe(r.trazos.find((t) => t.id === id)))
    // No se puede sacar sin pagar más: buscando en TODAS las combinaciones (230.400 por cada
    // espejado, medio minuto; no entra en un test), lo mínimo es 4 cruces y el de GPIO25 con el
    // pulsador está; si se lo pesa diez veces para evitarlo, el pulsador pasa a cruzar el GND,
    // los dos 5 V y el emisor: 7. Medido el 2026-12-06 sobre esta misma entrada.
    assert.equal(verde.flatMap((a) => azul.filter((b) => seCruzan(a, b))).length, 1, `${nombre}: GPIO25 y GPIO18`)
  }
  // Dos cables que salen del mismo pin son el mismo nodo: cruzarse no cuenta.
  const t = (id, puntos) => ({ id, puntos, extremos: [puntos[0], puntos.at(-1)] })
  assert.equal(contarCruces([t("a", [[0, 0], [0, 50], [100, 50]]), t("b", [[0, 0], [50, 0], [50, 100]])]), 0)
  assert.equal(contarCruces([t("a", [[0, 1], [0, 50], [100, 50]]), t("b", [[0, 0], [50, 0], [50, 100]])]), 1)
})

test("H11-7 (e) la punta del pin en la resistencia dice «pin GPIO25», debajo de la pieza y sin cables encima; y cada cable termina en la punta dibujada", () => {
  const cableado = cableadoDeLaLlave()
  assert.deepEqual(
    rotulosDelPlan(cableado).filter(([, entidad]) => entidad === "cmp-3"),
    [["cable-pin-cmp-1-llave", "cmp-3", "2", "pin GPIO25"]],
    "sólo la punta libre (la del pin) lleva rótulo; la que va a la base, no",
  )
  // El LED de referencia, con su resistencia en el medio, también lo dice.
  const ref = referencia()
  try {
    const cables = planDePintado(ref.servicio.snapshot().vista).find((i) => i.tipo === "cableado").cables
    assert.deepEqual(cables.flatMap((c) => [c.desde, c.hasta]).filter((e) => e.rotulo).map((e) => e.rotulo), ["pin GPIO18"])
  } finally {
    ref.servicio.cerrar()
  }
  const r = rutear(LLAVE_BUZZER)
  const cable = cableado.cables.find((c) => c.id === "cable-pin-cmp-1-llave")
  const trazo = r.trazos.find((t) => t.id === cable.id)
  const [rotulo] = rotulosDePunta(trazo, cable, LLAVE_BUZZER.entidades)
  const resistencia = LLAVE_BUZZER.entidades["componente:cmp-3"].rect
  assert.equal(rotulo.texto, "pin GPIO25")
  assert.equal(rotulo.alinear, "end", "termina en la punta del pin (la de la derecha) y crece hacia la pieza")
  assert.equal(rotulo.x, trazo.extremos[1][0])
  assert.ok(rotulo.y > resistencia.y + resistencia.h && rotulo.y < resistencia.y + resistencia.h + LUGAR_ROTULO, "debajo de la resistencia, en su lugar")
  // Ningún cable pasa por el renglón del rótulo (13 px de letra con su borde de 4: ±10 px; ~72 px
  // de ancho medidos en Chromium), ni ENTRE el rótulo y la resistencia: el rótulo va pegado a su
  // pieza. Sin el lugar reservado, el cable de la base pasaba rozando el borde de abajo de la
  // resistencia y el rótulo quedaba del otro lado de ese cable.
  const caja = { x1: rotulo.x - 72, x2: rotulo.x, y1: resistencia.y + resistencia.h - 1, y2: rotulo.y + 10 }
  for (const t of r.trazos) {
    for (const [a, b] of tramosDe(t)) {
      const corta = Math.max(a[0], b[0]) > caja.x1 && Math.min(a[0], b[0]) < caja.x2 && Math.max(a[1], b[1]) > caja.y1 && Math.min(a[1], b[1]) < caja.y2
      assert.ok(!corta, `${t.id} tacha «pin GPIO25»`)
    }
  }
  // La caja medida es el dibujo: la punta (pinInfo, y = 5,65) cae en el medio de la caja, no
  // 9 px por encima de lo dibujado. Y la regla que lo logra sigue en el CSS.
  const pata = puntoDeAncla(LLAVE_BUZZER.entidades["componente:cmp-3"], "2", false)
  assert.ok(Math.abs(pata.y - (resistencia.y + resistencia.h / 2)) < 1.5, `la punta cae a ${pata.y - resistencia.y} px de arriba de una caja de ${resistencia.h}`)
  const css = cssDeLaPagina().replace(/\/\*[\s\S]*?\*\//g, "")
  assert.ok([...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].some((m) => m[1].trim() === "[data-zona] wokwi-resistor" && /line-height\s*:\s*0\b/.test(m[2])), "sin `line-height: 0` la resistencia queda corrida de sus puntas")
})

// H11-8: en la notebook (1280 o 1366 de ancho, no se sabe cuál) el ventilador y su nombre se
// cortaban contra el borde derecho. Medido en Chromium SIN el encaje, el 2026-12-06:
//   - el esquema necesita 1254,8 px (buzzer) y 1263,2 px (ventilador): las zonas crecen hasta su
//     contenido, así que el nombre queda adentro del marco de Salida (26,0 px de margen en las dos);
//   - la ventana deja 1253 px (a 1366) y 1167 px (a 1280): lo que no entra se cortaba en pantalla.
// Con el encaje, medido otra vez: a 1366 y a 1280, para las dos cargas, el esquema mide lo mismo
// que el lugar (sin barra), el nombre sigue a 24–26 px del borde del marco, el cable de GPIO25
// cae en la pata D25 y los rótulos de punta miden 12 px en pantalla a 1280 (13 × 0,923).
const ANCHOS_MEDIDOS = {
  esquema: { buzzer: 1254.8, ventilador: 1263.2 },
  disponible: { 1366: 1253, 1280: 1167 },
  margenDelNombre: { buzzer: 26.0, ventilador: 26.0 },
}

test("H11-8 a 1366 y a 1280, el esquema de la llave entra entero en la ventana, con el nombre adentro de su marco y los rótulos legibles", () => {
  for (const [carga, ancho] of Object.entries(ANCHOS_MEDIDOS.esquema)) {
    for (const [ventana, disponible] of Object.entries(ANCHOS_MEDIDOS.disponible)) {
      const escala = escalaParaElAncho(ancho, disponible)
      assert.ok(ancho * escala <= disponible, `${carga} a ${ventana}: mide ${(ancho * escala).toFixed(1)} en ${disponible}`)
      // Achicar todo junto no saca nada del marco: el margen se achica, no cambia de signo.
      assert.ok(ANCHOS_MEDIDOS.margenDelNombre[carga] * escala > 0, `${carga} a ${ventana}: el nombre se sale de Salida`)
      assert.ok(13 * escala >= 11, `${carga} a ${ventana}: rótulo de ${(13 * escala).toFixed(1)} px`)
    }
  }
  assert.equal(escalaParaElAncho(900, 1167), 1, "lo que ya entra no se agranda ni se achica")
  assert.equal(escalaParaElAncho(3000, 1167), ESCALA_MINIMA, "no se achica hasta lo ilegible: ahí, barra")

  // Lo que hace en el DOM: ancho fijo, `transform` (no `zoom`: ver `encajarEsquema`), márgenes
  // negativos que devuelven lo que sobra, y la escala anotada para el cableado.
  const crear = (ancho, alto) => {
    const atributos = new Set(["data-esquema"])
    return { style: {}, dataset: {}, hasAttribute: (a) => atributos.has(a), getBoundingClientRect: () => ({ width: ancho, height: alto }) }
  }
  const esquema = crear(1263.2, 600)
  const escala = encajarEsquema({ clientWidth: 1167 }, esquema)
  assert.equal(escala, escalaParaElAncho(1263.2, 1167))
  assert.equal(esquema.style.transform, `scale(${escala})`)
  assert.equal(esquema.style.width, "1263.2px")
  assert.ok(Math.abs(1263.2 + Number.parseFloat(esquema.style.marginRight) - 1263.2 * escala) < 0.01, "lo que ocupa a lo ancho es lo que se ve")
  assert.ok(Math.abs(600 + Number.parseFloat(esquema.style.marginBottom) - 600 * escala) < 0.01, "y a lo alto")
  assert.equal(esquema.dataset.escala, String(escala))
  // Si después entra (ventana más ancha), se le saca todo.
  esquema.getBoundingClientRect = () => ({ width: 1300, height: 600 })
  assert.equal(encajarEsquema({ clientWidth: 1400 }, esquema), 1)
  assert.equal(esquema.style.transform, "")
  assert.equal(esquema.style.marginRight, "")
  assert.equal(esquema.dataset.escala, undefined)
})
