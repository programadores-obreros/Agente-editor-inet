// LED con su resistencia — la topología exacta, y nada más.
//
// QUÉ DEJABA PASAR (ya publicado: igual en a3606dd y en 1cb7aef, la 0.7.0). Con el LED bien armado
// (pin al ánodo, la resistencia en el ánodo con la otra pata libre, el cátodo fijo a GND), quedaban
// LISTOS y con programa:
// - la señal de OTRO pin (el pulsador en GPIO18) unida al ánodo o al cátodo del LED: en la
//   protoboard, dos pines manejando el mismo nodo, o un pin metiendo corriente al LED sin resistencia;
// - el LED unido consigo mismo (ánodo con cátodo): el LED en corto;
// - la señal de otro pin en la pata LIBRE de la resistencia, que es la del pin. Ahí la vista no
//   fusionaba y dibujaba el GPIO directo al ánodo, SIN resistencia, y el núcleo seguía dando listo.
//
// POR QUÉ EL CHEQUEO ANTERIOR ERA HUECO (código de 1cb7aef). Daba el requisito por cumplido por
// ADYACENCIA, no por topología:
// - `evaluarRequisito` (opencode/nucleo/catalogo.ts:487-499) sólo preguntaba
//   `conectados.includes(tipoEsperado)`: «¿hay ALGUNA resistencia tocando el ánodo?». Lo demás que
//   tocara el ánodo no entraba en la pregunta;
// - `requisitosSinPiezaPropia` (opencode/nucleo/validar-tecnico.ts:284-295) miraba sólo las
//   resistencias del ánodo (puenteada o compartida con otro LED) y cortaba con «alcanza con UNA
//   sana» (`hayUnaSana`). Nunca miraba lo que NO es resistencia en el ánodo, ni adónde iba la otra
//   pata de la resistencia salvo al ánodo de otro LED, ni el cátodo, ni el LED unido consigo mismo;
// - la vista (opencode/vista-fisica/snapshot-a-vista.ts:261, 276 y 581), cuando no podía fusionar,
//   mandaba el cable del pin DIRECTO al ánodo: un dibujo que saltea una resistencia que está en la IR.
// Los tests de entonces (resistencia-propia-por-led, pht-view B6) sólo armaban resistencias; ninguno
// ponía otra pieza en el nodo, así que una regla de adyacencia los pasaba a todos.
//
// CÓMO SE ENCONTRÓ: revisión independiente del 2026-12-05, al revisar la llave con transistor (que
// tenía el mismo «al menos una»), armando los circuitos con las operaciones de verdad.
//
// QUÉ CAMBIÓ: el armado es exacto. El ánodo toca UNA sola conexión, la de su resistencia; la
// resistencia no tiene ninguna otra (su otra pata es la del pin); el LED no se une consigo mismo; el
// cátodo (fijo a GND por dato) no tiene ninguna. Cualquier otra cosa es REQUISITO_INSATISFECHO
// bloqueante con la causa nueva «con-otra-conexion» (texto PROPUESTO). Una resistencia puenteada o
// compartida en el ánodo bloquea aunque haya otra sana al lado. Y la vista ya no dibuja el GPIO
// directo al ánodo cuando hay una resistencia que no puede fusionar: no dibuja cable del pin.
//
// POR QUÉ ESTOS TESTS NO SON HUECOS:
// - cada caso arma el circuito con `ejecutarOperacion`, como el agente, y mira el mundo: readiness,
//   `generarPrograma` con el conocimiento real, los cables de la vista; no un reporte intermedio;
// - cada caso exige SU causa: un caso bloqueado por otra razón no lo da por bueno;
// - los controles válidos siguen listos y generan el MISMO programa que en 1cb7aef, byte a byte
//   (sha256 y largo de cada archivo, sacados de 1cb7aef antes del arreglo). Sin ellos, una regla que
//   bloqueara todo pondría verdes a todos los casos;
// - contra 1cb7aef, sin el arreglo, este archivo da 16 rojos de 20: los 13 casos NO LISTO (9 de
//   ellos quedaban LISTOS y con programa; los otros 4 ya estaban bloqueados por otra pieza, pero sin
//   su causa o con el GPIO dibujado directo al ánodo), el acuerdo núcleo-vista, la recarga y el texto.
//   Los 4 válidos pasan igual antes y después;
// - cada condición nueva tiene su mutación, corrida después del commit, que pone rojo a SU caso:
//   «el ánodo toca una sola conexión» → la señal en el ánodo; «sin conexión consigo mismo» → el LED
//   unido consigo mismo; «la resistencia sólo con su conexión» → la señal en la pata libre; «nada en
//   el cátodo fijo» → la señal en el cátodo; «una mala bloquea aunque haya una sana» → propia más
//   compartida; «sin cable del pin si no fusiona» (vista) → el GPIO directo al ánodo.
//
// LO QUE NO PRUEBA: nada en una placa, en un navegador ni con el agente en una conversación; el
// texto nuevo es PROPUESTO. Conexiones repetidas entre las mismas dos patas: `Conectar` las rechaza
// (CONEXION_DUPLICADA), así que no se llega por operaciones (un documento editado a mano sí podría).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearProyecto, cargarProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { explicacionDeMotivo } = await import(join(REPO, "opencode/vista-fisica/explicaciones-motivos.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const unir = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
const regla = (actuador) => ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador, accion: "encender" } } }]

function proyecto(opsEnOrdenDeLectura) {
  // Todas las piezas antes que lo demás: los ids salen de un contador que también avanza con las
  // conexiones y las reglas. En los válidos no cambia nada (ya vienen con las piezas primero).
  const esPieza = (op) => op[0] === "SetPlaca" || op[0] === "AgregarComponente"
  const ops = [...opsEnOrdenDeLectura.filter(esPieza), ...opsEnOrdenDeLectura.filter((op) => !esPieza(op))]
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-led-estricto", ahora: () => "2026-12-05T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}

// cmp-0 pulsador (GPIO18), cmp-1 LED (ánodo en GPIO26), cmp-2 su resistencia; cmp-3 en adelante, lo que sobre.
const BASE = [
  ["SetPlaca", { placa: "esp32-devkit-v1" }],
  agregar("pulsador"),
  agregar("led"),
  agregar("resistencia"),
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }],
  ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO26" }],
]
const SANO = [...BASE, unir("cmp-2", "a", "cmp-1", "anodo"), regla("cmp-1")]

const PLATFORMIO_INI = ["b4ea2df4fc2401ec488b0254ff714176119e561447817a99631de64da7321fde", 197]
/** [nombre, ops, programa en 1cb7aef (antes del arreglo): sha256 y largo de src/main.cpp]. */
const VALIDOS = [
  ["un LED con su resistencia (la pata a en el ánodo)", SANO, ["a768b04384a389351813ee87918b6e47f4903eedd0f1bdaa8fa9df0adadb2660", 1112]],
  ["un LED con su resistencia por la pata b, escrita desde el LED", [...BASE, unir("cmp-1", "anodo", "cmp-2", "b"), regla("cmp-1")], ["a768b04384a389351813ee87918b6e47f4903eedd0f1bdaa8fa9df0adadb2660", 1112]],
  [
    "dos LEDs, cada uno con la suya",
    [...BASE, agregar("led"), agregar("resistencia"), ["AsignarPin", { componente: "cmp-3", terminal: "anodo", pin: "GPIO27" }], unir("cmp-2", "a", "cmp-1", "anodo"), unir("cmp-4", "a", "cmp-3", "anodo"), regla("cmp-1")],
    ["7aabffcfd67e42963111c9310dc92eb7e28ebeefdf4e43be5ef8ede83af29f14", 1112],
  ],
]

const bloqueantes = (p) => validarProyecto(p, K.catalogo).filter((m) => m.severidad === "blocking")
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo
const cablesDelPinDelLed = (p) => proyectarVista(p, K.catalogo).cables.filter((c) => c.desde.tipo === "pinPlaca" && c.desde.pinSemantico === "GPIO26").map((c) => `${c.hasta.componente}.${c.hasta.terminal}`)
/** Algún cable une un pin de la placa con el ánodo de un LED, sin nada en el medio. */
const gpioDirectoAlAnodo = (p) =>
  proyectarVista(p, K.catalogo).cables.filter((c) => [c.desde, c.hasta].some((e) => e.tipo === "pinPlaca") && [c.desde, c.hasta].some((e) => e.tipo === "terminal" && e.terminal === "anodo")).map((c) => c.id)

for (const [nombre, ops, mainCpp] of VALIDOS) {
  test(`VÁLIDO ${nombre}: listo, con el pin a la pata libre de su resistencia y el MISMO programa que en 1cb7aef, byte a byte`, () => {
    const p = proyecto(ops)
    assert.deepEqual(bloqueantes(p), [])
    assert.equal(listo(p), true)
    assert.deepEqual(gpioDirectoAlAnodo(p), [])
    assert.equal(cablesDelPinDelLed(p).length, 1)
    assert.match(cablesDelPinDelLed(p)[0], /^cmp-[0-9]+\.[ab]$/)
    const g = generarPrograma(p, K)
    assert.equal(g.ok, true, JSON.stringify(g))
    // El programa lleva el hash del catálogo en su cabecera, y las huellas se tomaron con el de
    // 2.5.0. El corte del RCWL-1601 (2.14.0) suma una pieza: ese ÚNICO dato cambia sin que cambie
    // una línea del programa. Se repone el hash de entonces antes de comparar, después de comprobar
    // que aparece una sola vez (mismo arreglo que `codegen-pulso-eco` REG-1).
    const HASH_DEL_CATALOGO_EN_LA_HUELLA = "9a2746a60d1a0b74215b60b7062a2c3d92cb1004419560a650ef6ca54c3541a9"
    assert.equal(g.archivos["src/main.cpp"].split(K.catalogo.hash).length, 2, "el hash del catálogo tenía que estar una sola vez (en la cabecera)")
    const archivos = { ...g.archivos, "src/main.cpp": g.archivos["src/main.cpp"].replace(K.catalogo.hash, HASH_DEL_CATALOGO_EN_LA_HUELLA) }
    const huella = Object.fromEntries(Object.entries(archivos).sort().map(([n, c]) => [n, [createHash("sha256").update(c).digest("hex"), c.length]]))
    assert.deepEqual(huella, { "platformio.ini": PLATFORMIO_INI, "src/main.cpp": mainCpp })
    // El arreglo es de código: el catálogo es el mismo (la huella también depende de él).
    assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  })
}

test("VÁLIDO en el UNO: un LED con su resistencia sigue listo (el programa del UNO no se genera por revisión eléctrica pendiente, igual que antes)", () => {
  const p = proyecto([
    ["SetPlaca", { placa: "arduino-uno" }],
    agregar("pulsador"),
    agregar("led"),
    agregar("resistencia"),
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "D2" }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "D13" }],
    unir("cmp-2", "a", "cmp-1", "anodo"),
    regla("cmp-1"),
  ])
  assert.deepEqual(bloqueantes(p), [])
  assert.equal(listo(p), true)
})

const OTRA = "con-otra-conexion"
/** [escenario, ops, causa esperada en el LED cmp-1]. */
const CASOS = [
  // Los tres del reporte.
  ["1a. la señal de otro pin (el pulsador) en el ánodo", [...SANO, unir("cmp-0", "senal", "cmp-1", "anodo")], OTRA],
  ["1b. la señal de otro pin (el pulsador) en el cátodo", [...SANO, unir("cmp-0", "senal", "cmp-1", "catodo")], OTRA],
  ["2a. el LED unido consigo mismo (ánodo con cátodo)", [...SANO, unir("cmp-1", "anodo", "cmp-1", "catodo")], OTRA],
  ["2b. el LED unido consigo mismo, escrito al revés (cátodo con ánodo)", [...SANO, unir("cmp-1", "catodo", "cmp-1", "anodo")], OTRA],
  ["3. la señal de otro pin (el pulsador) en la pata libre de la resistencia", [...SANO, unir("cmp-0", "senal", "cmp-2", "b")], OTRA],
  // Del mismo tipo: algo de más en el ánodo.
  ["dos resistencias en el ánodo, las dos con la otra pata libre", [...SANO, agregar("resistencia"), unir("cmp-3", "a", "cmp-1", "anodo")], OTRA],
  ["el ánodo de otro LED en el ánodo", [...SANO, agregar("led"), unir("cmp-3", "anodo", "cmp-1", "anodo")], OTRA],
  ["una propia y una compartida con otro LED en el ánodo", [...SANO, agregar("led"), agregar("resistencia"), unir("cmp-4", "a", "cmp-1", "anodo"), unir("cmp-4", "b", "cmp-3", "anodo")], "compartida"],
  // Algo de más en la pata libre de la resistencia (la del pin).
  ["la resistencia puenteando el LED (la pata libre al cátodo)", [...SANO, unir("cmp-2", "b", "cmp-1", "catodo")], OTRA],
  ["la pata libre de la resistencia a otra resistencia", [...SANO, agregar("resistencia"), unir("cmp-2", "b", "cmp-3", "a")], OTRA],
  // Guardia (ya lo marcaba la regla vieja): eso es «compartida», y lo sigue siendo.
  ["la pata libre de la resistencia al ánodo de otro LED con la suya", [...SANO, agregar("led"), agregar("resistencia"), ["AsignarPin", { componente: "cmp-3", terminal: "anodo", pin: "GPIO27" }], unir("cmp-4", "a", "cmp-3", "anodo"), unir("cmp-2", "b", "cmp-3", "anodo")], "compartida"],
  // Algo de más en el cátodo.
  ["otra resistencia colgada del cátodo", [...SANO, agregar("resistencia"), unir("cmp-1", "catodo", "cmp-3", "a")], OTRA],
  ["el cátodo de otro LED en el cátodo", [...SANO, agregar("led"), unir("cmp-3", "catodo", "cmp-1", "catodo")], OTRA],
]

for (const [escenario, ops, causa] of CASOS) {
  test(`NO LISTO: ${escenario} → resistencia-serie/${causa}, sin programa y sin GPIO directo al ánodo`, () => {
    const p = proyecto(ops)
    const delLed = bloqueantes(p).filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.entidad?.id === "cmp-1")
    assert.ok(
      delLed.some((m) => m.datos.requisito === "resistencia-serie" && m.datos.terminal === "anodo" && m.datos.causa === causa),
      `se esperaba resistencia-serie/${causa}; hubo ${JSON.stringify(delLed.map((m) => [m.datos.requisito, m.datos.causa]))}`,
    )
    assert.equal(listo(p), false)
    assert.equal(generarPrograma(p, K).ok, false, "un circuito que no está listo no lleva programa")
    assert.deepEqual(gpioDirectoAlAnodo(p), [], "la vista dibuja un GPIO directo a un ánodo, salteando la resistencia")
  })
}

test("ACUERDO núcleo-vista: si la vista no dibuja el cable del pin del LED hasta su resistencia, el núcleo no da el proyecto por listo", () => {
  let sinCable = 0
  for (const [escenario, ops] of [...VALIDOS, ...CASOS]) {
    const p = proyecto(ops)
    const cables = cablesDelPinDelLed(p)
    if (cables.length === 0 || cables.some((c) => c === "cmp-1.anodo")) {
      sinCable++
      assert.equal(listo(p), false, `${escenario}: la vista no lo puede dibujar y el núcleo lo da por listo`)
    }
  }
  // Control: hay casos que la vista no fusiona (si no, este test no miraría nada).
  assert.ok(sinCable >= 5, `sólo ${sinCable} casos sin cable del pin a la resistencia`)
})

test("PERSISTIBLE ⇒ RECARGABLE: un proyecto guardado con estos errores se recarga y queda NO listo, sin romper", () => {
  for (const [escenario, ops, causa] of CASOS) {
    const guardado = JSON.stringify(proyecto(ops))
    const r = cargarProyecto(guardado)
    assert.equal(r.ok, true, `${escenario}: no recarga: ${JSON.stringify(r)}`)
    assert.equal(listo(r.proyecto), false, escenario)
    assert.ok(bloqueantes(r.proyecto).some((m) => m.datos?.causa === causa), escenario)
  }
})

test("TXT la causa nueva tiene su texto PROPUESTO, armado sólo con los datos del motivo, sin datos internos", () => {
  const nombres = (id) => ({ led: "LED" })[id] ?? id
  const frase = "El LED tiene algo unido de más. Va así y nada más: el pin a su propia resistencia, la resistencia al LED, y ninguna otra conexión."
  assert.equal(explicacionDeMotivo("REQUISITO_INSATISFECHO", { componente: "led", requisito: "resistencia-serie", terminal: "anodo", esperado: "resistencia", causa: OTRA }, nombres), frase)
  // Y el motivo real del núcleo, como lo ve el alumno en la vista.
  const p = proyecto([...SANO, unir("cmp-0", "senal", "cmp-2", "b")])
  const textos = proyectarVista(p, K.catalogo).motivos.filter((m) => m.datos?.causa === OTRA).map((m) => m.explicacion)
  assert.equal(textos.length, 1, JSON.stringify(textos))
  assert.doesNotMatch(textos[0], /cmp-\d|resistencia-serie|con-otra-conexion|causa/, textos[0])
  assert.match(textos[0], /unido de más/)
})
