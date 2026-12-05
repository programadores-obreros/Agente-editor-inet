// Llave con transistor — corte L5: el buzzer activo de 5 V, suelto, manejado por una llave.
//
// QUÉ FALTABA: la primera carga de la tanda 2 (decisión del dueño del 2026-12-04: buzzer, relé y
// ventilador SUELTOS, con PN2222A + 330 Ω y diodo 1N4007; se empieza por el buzzer). L1 a L4 dejaron
// listos los pines, las piezas de la llave, el evaluador y el dibujo, probados con una carga de PRUEBA.
// Este corte suma la pieza real.
//
// QUÉ CAMBIÓ:
// - `buzzer-activo-5v`: actuador, `positivo` fijo a 5 V, `llave` (salida digital, `nivelActivo:
//   "alto"`) con los requisitos `llave-transistor` (PN2222A, 330 Ω en la base) y
//   `diodo-de-rueda-libre` (1N4007). Escritura por nivel (#114) con «encender» en alto. Uno por
//   proyecto. Sólo ESP32. Dibujo `wokwi-buzzer` («2» = +, «1» = −, leído en Chromium contra el bundle).
// - Decisión 4 del dueño del 2026-12-05 (codegen/programa.ts): toda pieza que declara cómo se prende
//   escribe su reposo ANTES de `pinMode`, también con el reposo en bajo. El buzzer arranca callado.
// - Sin revisión eléctrica FIRMADA no hay programa: el anexo real no trae la del buzzer, ni la del
//   transistor ni la del diodo (revision-electrica.ts no se tocó; la firma es del dueño). Los tests de
//   programa inyectaban revisiones de prueba, como `familia-a-contacto` en 6bceda0.
//
// REESCRITO A PROPÓSITO en CK-FAMILIA-C (2026-12-05). El dueño firmó la base de la llave y las filas
// del buzzer, el transistor y el diodo en ESP32 («sí, firmo la base de la llave y las tres filas:
// buzzer, transistor y diodo»), y los tres pares entraron a `revision-electrica.ts`. Con eso eran
// falsas tres afirmaciones de acá: CAT-2 («el buzzer no es oficial»), ADM-1 («con el anexo REAL nadie
// firmó») y GEN-0 («con el anexo real el ejemplo da CODEGEN_NO_ADMITIDO»). Se reescribieron para
// proteger lo mismo dicho al revés: lo único que faltaba era la firma, y SIN ella (sacando los pares
// del anexo real) el programa se cae. GEN-1 y GEN-2 dejaron de inyectar revisiones de prueba: encima
// del anexo real ya no probaban nada sobre la firma (seguían verdes aunque se borrara), y ahora corren
// con el anexo real. La firma en sí la protege `familia-c-revision.test.mjs`.
//
// Mutaciones que este archivo atrapa: ver el commit del corte.
//
// LO QUE NO PRUEBA: nada en una placa (la prueba es el buzzer en GPIO25 sobre el montaje de la familia
// A); que el buzzer que compre la escuela sea magnético y de 5 V; los textos (PROPUESTOS); el dibujo en
// un navegador; el agente armándolo en una conversación.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { canonicalizarCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { crearProyecto, cargarProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))
const { hashDeLaPunta } = await import(join(REPO, "tests/fixtures/puntas-de-cadena.mjs"))

const ESP32 = "esp32-devkit-v1"
const BUZZER = "buzzer-activo-5v"
const DE_LA_LLAVE = [BUZZER, "transistor-pn2222a", "diodo-1n4007"]
// La identidad de L2 (2.11.0 antes de sumar el buzzer).
const HASH_L2 = "c683f32f6f8d1f19a10330d539ec6909cae23a857fc87529cffef67979092869"

/** El anexo real SIN los pares de `tipos` en el ESP32 (para ver qué pasa sin esa firma). */
const sinLosPares = (tipos = DE_LA_LLAVE) => ({
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(tipos.includes(r.tipo) && r.placa === ESP32)),
})

function proyecto(opsEnOrdenDeLectura) {
  // Todas las piezas antes de unir: los ids salen de un contador que también avanza con las conexiones.
  const esPieza = (op) => op[0] === "SetPlaca" || op[0] === "AgregarComponente"
  const ops = [...opsEnOrdenDeLectura.filter(esPieza), ...opsEnOrdenDeLectura.filter((op) => !esPieza(op))]
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-ck-buzzer", ahora: () => "2026-12-05T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const unir = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
const regla = (accion = "encender") => ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion } } }]

// cmp-0 pulsador (GPIO18), cmp-1 buzzer (GPIO25), cmp-2 transistor, cmp-3 resistencia, cmp-4 diodo.
const BASE = (pin = "GPIO25") => [
  ["SetPlaca", { placa: ESP32 }],
  agregar("pulsador"),
  agregar(BUZZER),
  agregar("transistor-pn2222a"),
  agregar("resistencia"),
  agregar("diodo-1n4007"),
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }],
  ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin }],
]
const LLAVE = [unir("cmp-1", "llave", "cmp-2", "colector"), unir("cmp-2", "base", "cmp-3", "a"), unir("cmp-1", "llave", "cmp-4", "anodo")]
/** «Mientras el pulsador esté presionado, el buzzer suena», con la llave bien armada. */
const ejemplo = (accion = "encender", pin = "GPIO25") => proyecto([...BASE(pin), ...LLAVE, regla(accion)])

const lineasDe = (r) => r.archivos["src/main.cpp"].split("\n")
const bloque = (r, cabeza) => {
  const l = lineasDe(r)
  const desde = l.indexOf(cabeza)
  return l.slice(desde, l.indexOf("}", desde) + 1)
}

// ════════════════════════════════════════════════════════════════════════════════════
// Catálogo e identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("CAT-1 el buzzer está en el catálogo con la forma exacta: 5 V fijo, pata de control activa en alto con la llave y el diodo, escritura por nivel que enciende en alto, uno por proyecto, sólo ESP32", () => {
  const b = K.tipoComponente(BUZZER)
  assert.equal(b.clase, "actuador")
  assert.deepEqual(b.terminales.map((t) => [t.id, t.rol, t.electrica, t.destinoFijo ?? null, t.direccion ?? null, t.nivelActivo ?? null, t.asignable]), [
    ["positivo", "alimentacion", "riel-fijo", "V5", null, null, false],
    ["llave", "senal", "digital", null, "salida", "alto", true],
  ])
  assert.deepEqual(JSON.parse(JSON.stringify(b.requisitos)), [
    { tipo: "llave-transistor", enTerminal: "llave", spec: { tipoComponente: "transistor-pn2222a", resistenciaDeBase: { tipoComponente: "resistencia", valor: { valor: 330, unidad: "ohm", magnitud: "resistencia" } } } },
    { tipo: "diodo-de-rueda-libre", enTerminal: "llave", spec: { tipoComponente: "diodo-1n4007" } },
  ])
  assert.deepEqual([...b.acciones], ["encender", "apagar"])
  assert.deepEqual(JSON.parse(JSON.stringify(b.escritura)), { terminal: "llave", mecanismo: "nivel", nivelDe: { encender: "alto", apagar: "bajo" } })
  assert.equal(b.maximoPorProyecto, 1)
  assert.deepEqual([...b.compatibilidades.placas], [ESP32])
  // El 5 V resuelve a VIN en el ESP32, nunca a 3V3.
  assert.deepEqual(K.resolverDestino(ESP32, b.terminales[0]), { kind: "potencia", id: "VIN" })
})

// REESCRITO a propósito (ventilador, L6, catálogo 2.12.0, 2026-12-05): decía «el buzzer es lo que
// sumó L5 y sin él da exacto el hash de L2», mirando `sumaSobreAnterior`. Con la 2.12.0 el buzzer ya
// es parte de `anterior` (2.11.0) y el catálogo suma además el ventilador. Lo que protege sigue
// igual, con las identidades literales: sin el ventilador es la 2.11.0, y sin el buzzer además, L2.
//
// REESCRITO OTRA VEZ en la rama de integración (catálogo 2.13.0, 2026-12-05): `anterior` ya no es la
// 2.11.0 (es la 2.5.0 de main) y el activo suma la cadena analógica. Las identidades literales no
// cambian: se llega a ellas quitando primero lo analógico (la punta de la llave, 2.12.0).
const HASH_2110 = "48f2cca3500b19de22c22cb6cf5b57973ce37dd91a868cdc01564d7be047aa03"
test("CAT-2 identidad: el catálogo es el fijado, el buzzer es lo que sumó L5: sin lo analógico ni el ventilador (L6) da la 2.11.0, y sin el buzzer además, exacto el hash de L2", () => {
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.ok(CATALOGO_FIJADO.componentesShippeados.includes(BUZZER))
  // REESCRITO (CK-FAMILIA-C): decía «no es oficial». Con la revisión firmada lo es, como resultado derivado.
  assert.ok(CATALOGO_FIJADO.oficiales.includes(BUZZER))
  const hashDe = (componentes) => sha256Hex(canonicalizarCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }))
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO), K.catalogo.hash, "control: sin quitar nada da el hash activo")
  assert.equal(hashDeLaPunta("llave", { componentes: ["ventilador-5v"] }), HASH_2110)
  assert.equal(hashDeLaPunta("llave", { componentes: ["ventilador-5v", BUZZER] }), HASH_L2)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión y firma
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO a propósito (CK-FAMILIA-C): afirmaba que con el anexo REAL nadie había firmado. Ahora
// están firmados los tres; lo que se sigue protegiendo es que al buzzer sólo le faltaba lo eléctrico.
test("ADM-1 el buzzer sólo dependía de lo eléctrico: con el anexo REAL los tres están admitidos, y sin el par del buzzer vuelve a faltarle sólo la revisión", () => {
  assert.deepEqual(REVISIONES_DE_COMPONENTE.filter((r) => DE_LA_LLAVE.includes(r.tipo)).map((r) => [r.tipo, r.placa]), DE_LA_LLAVE.map((t) => [t, ESP32]))
  for (const tipo of DE_LA_LLAVE) assert.equal(admitirComponente(K, tipo).officiallySupported, true, tipo)
  const informe = admitirComponente(K, BUZZER, sinLosPares([BUZZER]))
  assert.deepEqual({ ...informe.flags, representacion: { ...informe.flags.representacion } }, { semantico: true, electrico: false, representacion: { wokwi: true }, pedagogia: true, procedencia: true, acciones: true })
  assert.deepEqual(informe.problemas, ["electrico: sin revisión eléctrica humana"])
  assert.equal(informe.officiallySupported, false)
})

// REESCRITO a propósito (CK-FAMILIA-C): decía «con el anexo real no hay programa». Con la firma sí lo
// hay (GEN-1); este test ahora saca los pares del anexo REAL y comprueba que el programa se cae.
test("GEN-0 SIN firma NO hay programa: sacando los pares del anexo real, el ejemplo bien armado y listo da CODEGEN_NO_ADMITIDO por el buzzer, el transistor y el diodo", () => {
  const p = ejemplo()
  assert.equal(derivarReadiness(p, validarProyecto(p, K.catalogo)).listo, true, "control: el proyecto está listo; lo único que falta es la firma")
  assert.equal(generarPrograma(p, K).ok, true, "control: con el anexo real genera")
  const r = generarPrograma(p, K, { revisiones: sinLosPares() })
  assert.equal(r.ok, false)
  assert.equal("archivos" in r, false)
  assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(r.error.datos.noAdmitidos.map((n) => n.id).sort(), [...DE_LA_LLAVE].sort())
  // Firmar sólo el buzzer no alcanza: el transistor y el diodo también van en la mesa.
  const soloBuzzer = generarPrograma(p, K, { revisiones: sinLosPares(["transistor-pn2222a", "diodo-1n4007"]) })
  assert.equal(soloBuzzer.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(soloBuzzer.error.datos.noAdmitidos.map((n) => n.id).sort(), ["diodo-1n4007", "transistor-pn2222a"])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Programa (con el anexo REAL, desde CK-FAMILIA-C)
// ════════════════════════════════════════════════════════════════════════════════════

test("GEN-1 con el anexo real: el buzzer arranca callado con el reposo escrito ANTES de pinMode (decisión 4), y suena con la base en ALTO mientras el pulsador está presionado", () => {
  const r = generarPrograma(ejemplo(), K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.equal(r.environment, ESP32)
  const l = lineasDe(r)
  assert.ok(l.includes("static const uint8_t PIN_CMP_1_LLAVE = 25;  // cmp-1 (buzzer-activo-5v).llave -> GPIO25"), l.join("\n"))
  assert.deepEqual(bloque(r, "void setup() {"), [
    "void setup() {",
    "  pinMode(PIN_CMP_0_SENAL, INPUT_PULLUP);",
    "  digitalWrite(PIN_CMP_1_LLAVE, LOW);  // cmp-1 arranca en reposo (apagar)",
    "  pinMode(PIN_CMP_1_LLAVE, OUTPUT);  // el reposo ya esta escrito antes de hacer el pin salida",
    "}",
  ])
  const loop = bloque(r, "void loop() {")
  const [escritura] = loop.filter((x) => x.includes("digitalWrite(PIN_CMP_1_LLAVE"))
  assert.match(escritura, /^  digitalWrite\(PIN_CMP_1_LLAVE, beh_\d+ \? HIGH : LOW\);$/)
  // Ni el transistor, ni la resistencia, ni el diodo tienen pin: el programa sólo maneja la base por la pata de la carga.
  assert.equal(l.filter((x) => x.startsWith("static const uint8_t PIN_")).length, 2)
  // Con la regla «apagar» el reposo es encendido (ALTO), y también va antes de pinMode.
  const alReves = generarPrograma(ejemplo("apagar"), K)
  assert.deepEqual(bloque(alReves, "void setup() {").slice(2, 4), [
    "  digitalWrite(PIN_CMP_1_LLAVE, HIGH);  // cmp-1 arranca en reposo (encender)",
    "  pinMode(PIN_CMP_1_LLAVE, OUTPUT);  // el reposo ya esta escrito: asi el pin no arranca como salida en bajo",
  ])
})

test("GEN-2 con el anexo real pero la llave mal armada (directo al pin): no hay programa, por el proyecto, no por la firma", () => {
  const directo = proyecto([["SetPlaca", { placa: ESP32 }], agregar("pulsador"), agregar(BUZZER), ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }], ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin: "GPIO25" }], regla()])
  const r = generarPrograma(directo, K)
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
  assert.deepEqual(r.error.datos.motivos.map((m) => [m.datos.requisito, m.datos.causa]), [["llave-transistor", "sin-llave"], ["diodo-de-rueda-libre", "sin-diodo"]])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Pines, límite y recarga
// ════════════════════════════════════════════════════════════════════════════════════

test("PIN-1 la base no va en GPIO0, 1, 3, 5, 14 ni 15: el buzzer daría PIN_ACTIVA_CARGA_AL_ARRANCAR y esos pines no se le ofrecen", () => {
  const vedados = ["GPIO0", "GPIO1", "GPIO3", "GPIO5", "GPIO14", "GPIO15"]
  const ofrecidos = K.pinesPermitidos(ESP32, BUZZER, "llave").map((p) => p.id)
  for (const pin of vedados) assert.ok(!ofrecidos.includes(pin), pin)
  assert.ok(ofrecidos.includes("GPIO25"))
  const p = ejemplo("encender", "GPIO5")
  assert.deepEqual(validarProyecto(p, K.catalogo).filter((m) => m.severidad === "blocking").map((m) => [m.codigo, m.entidad?.id, m.datos.pin]), [["PIN_ACTIVA_CARGA_AL_ARRANCAR", "cmp-1", "GPIO5"]])
})

test("LIM-1 un solo buzzer por proyecto; persistible ⇒ recargable", () => {
  const dos = proyecto([...BASE(), ...LLAVE, agregar(BUZZER)])
  assert.deepEqual(validarProyecto(dos, K.catalogo).filter((m) => m.codigo === "LIMITE_DE_PIEZAS_EXCEDIDO").map((m) => m.entidad.id), ["cmp-5"])
  const p = ejemplo()
  const r = cargarProyecto(JSON.parse(JSON.stringify(p)))
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.deepEqual(JSON.parse(JSON.stringify(r.proyecto)), JSON.parse(JSON.stringify(p)))
})

// ════════════════════════════════════════════════════════════════════════════════════
// Vista y palabras del alumno
// ════════════════════════════════════════════════════════════════════════════════════

test("VIS-1 el buzzer se dibuja con el wokwi-buzzer («2» = +, «1» = −, anclas verificadas), con su llave al lado, y el pin sale de la resistencia, nunca de la pata del buzzer", () => {
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["wokwi-buzzer"], ["1", "2"])
  const rep = K.representacionWokwi("componente", BUZZER)
  assert.deepEqual({ elemento: rep.elemento, terminales: { ...rep.terminales }, assetId: rep.assetId }, { elemento: "wokwi-buzzer", terminales: { positivo: "2", llave: "1" }, assetId: "wokwi-elements-bundle" })
  const v = proyectarVista(ejemplo(), K.catalogo)
  const buzzer = v.componentes.find((c) => c.id === "cmp-1")
  assert.equal(buzzer.nombre, "Buzzer activo")
  assert.deepEqual(Object.fromEntries(Object.entries(buzzer.terminales).map(([t, x]) => [t, [x.nombreWokwiPieza, x.etiqueta]])), { positivo: ["2", "pata + (5 V)"], llave: ["1", "pata − (a la llave)"] })
  const delPin = v.cables.filter((c) => c.desde.tipo === "pinPlaca" && c.desde.pinSemantico === "GPIO25")
  assert.deepEqual(delPin.map((c) => [c.hasta.componente, c.hasta.terminal]), [["cmp-3", "b"]])
  assert.deepEqual(v.componentes.map((c) => [c.id, c.agrupadoCon]), [["cmp-0", null], ["cmp-3", "cmp-1"], ["cmp-2", "cmp-1"], ["cmp-4", "cmp-1"], ["cmp-1", null]])
})

test("TXT-1 el alumno lee la regla y lo que falta con el nombre del buzzer (textos PROPUESTOS)", () => {
  const [r] = proyectarVista(ejemplo(), K.catalogo).reglas
  assert.equal(r.texto, "Mientras el Pulsador esté presionado, el Buzzer activo está encendido.")
  const directo = proyecto([["SetPlaca", { placa: ESP32 }], agregar("pulsador"), agregar(BUZZER), ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin: "GPIO25" }]])
  assert.deepEqual(proyectarVista(directo, K.catalogo).motivos.filter((m) => m.codigo === "REQUISITO_INSATISFECHO").map((m) => m.explicacion), [
    "El Buzzer activo no puede ir directo al pin: pide más corriente de la que da la placa. Va con una llave de transistor: la pata − del Buzzer activo al colector, el emisor a GND, y el pin a la base a través de una resistencia de 330 Ω.",
    "Al Buzzer activo le falta el diodo entre sus dos patas. Cada vez que se apaga, su bobina devuelve un golpe de tensión, y sin el diodo ese golpe puede quemar el transistor. Poné el diodo con la raya del lado de los 5 V.",
  ])
})
