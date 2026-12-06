// Llave con transistor — corte L6: el ventilador de 5 V, suelto, manejado por la misma llave que el buzzer.
//
// QUÉ FALTABA: la segunda carga de la tanda 2. Decisión del dueño del 2026-12-04: buzzer, relé y
// ventilador SUELTOS, cada uno con un PN2222A, 330 Ω en la base y un diodo 1N4007 («el ventilador,
// obligatorio»). El buzzer llegó en L5; este corte suma el ventilador con la MISMA forma.
//
// QUÉ CAMBIÓ:
// - `ventilador-5v` (catálogo 2.12.0): actuador, `positivo` fijo a 5 V (cable rojo), `llave` (cable
//   negro: salida digital, `nivelActivo: "alto"`) con `llave-transistor` (PN2222A, 330 Ω) y
//   `diodo-de-rueda-libre` (1N4007). Escritura por nivel con «encender» en alto: sólo prender y
//   apagar, nunca PWM (la hoja de referencia lo prohíbe). Uno por proyecto. Sólo ESP32.
// - Dibujo propio mínimo `pb-ventilador` en `piezas-tecnia.js` (el bundle no trae ventilador y el
//   `pb-motor` legado es un motor con escobillas que la vista no carga): «+» = cable rojo, «-» = negro.
// - El tope de 110 mA en marcha de la fila C7 NO es dato de la pieza: el catálogo no tiene dónde
//   declarar una corriente y Tecnia Bot no suma corrientes. Lo fija CAT-3 (ninguna corriente declarada).
// - Sin revisión eléctrica FIRMADA no hay programa. En el corte L6 los tests de programa inyectaban una
//   revisión de PRUEBA, como hizo `ck-buzzer` en L5.
// - REESCRITO a propósito (firma de la fila C7, 2026-12-05): el dueño firmó el par (ventilador-5v,
//   esp32-devkit-v1) y entró a `revision-electrica.ts`. ADM-1, VAL-1 y GEN-1 usan ahora el anexo REAL
//   (sin revisión de prueba); GEN-0 pasa a ser «sin SU par no genera» (sacándole el par al anexo real).
//   El texto firmado y su sha256 los fija `familia-c-revision.test.mjs`.
//
// Mutaciones que este archivo atrapa: ver el commit del corte.
//
// LO QUE NO PRUEBA: nada en una placa (la prueba es el ventilador en GPIO26 con VIN ≥ 4,3 V,
// colector-emisor ≤ 0,8 V, que la placa no se reinicie al arrancar, y el rotor trabado ≤ 5 s); que el
// ventilador del aula tome ≤ 110 mA; los textos (PROPUESTOS); el dibujo en un navegador con la vista
// (sólo se leyó su `pinInfo` en Chromium headless); el agente armándolo en una conversación.

import test from "node:test"
import assert from "node:assert/strict"
import vm from "node:vm"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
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
const { procedenciaDe } = await import(join(REPO, "opencode/conocimiento/anexos/procedencia.ts"))

const ESP32 = "esp32-devkit-v1"
const VENTILADOR = "ventilador-5v"
const BUZZER = "buzzer-activo-5v"
// La identidad de la 2.11.0 (L5, con el buzzer y sus firmas), literal.
const HASH_2110 = "48f2cca3500b19de22c22cb6cf5b57973ce37dd91a868cdc01564d7be047aa03"

/** El anexo real SIN el par firmado del ventilador en el ESP32 (lo demás, igual). */
const sinSuPar = () => ({
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === VENTILADOR && r.placa === ESP32)),
})

function proyecto(opsEnOrdenDeLectura) {
  // Todas las piezas antes de unir: los ids salen de un contador que también avanza con las conexiones.
  const esPieza = (op) => op[0] === "SetPlaca" || op[0] === "AgregarComponente"
  const ops = [...opsEnOrdenDeLectura.filter(esPieza), ...opsEnOrdenDeLectura.filter((op) => !esPieza(op))]
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-ck-ventilador", ahora: () => "2026-12-05T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const unir = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]
const agregar = (tipo, extra = {}) => ["AgregarComponente", { tipo, ...extra }]
const verdadero = (tipo) => K.estadosDeEntrada(tipo).find((e) => e.valor === "verdadero").condicion
const regla = (accion = "encender", tipoSensor = "pulsador") => ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...verdadero(tipoSensor) }, entonces: { actuador: "cmp-1", accion } } }]

// cmp-0 pulsador (GPIO18), cmp-1 ventilador (GPIO26), cmp-2 transistor, cmp-3 resistencia, cmp-4 diodo.
const BASE = (pin = "GPIO26") => [
  ["SetPlaca", { placa: ESP32 }],
  agregar("pulsador"),
  agregar(VENTILADOR),
  agregar("transistor-pn2222a"),
  agregar("resistencia"),
  agregar("diodo-1n4007"),
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }],
  ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin }],
]
const COLECTOR = unir("cmp-1", "llave", "cmp-2", "colector")
const RBASE = unir("cmp-2", "base", "cmp-3", "a")
const ANODO = unir("cmp-1", "llave", "cmp-4", "anodo")
/** «Mientras el pulsador esté presionado, el ventilador gira», con la llave bien armada. */
const ejemplo = (accion = "encender", pin = "GPIO26") => proyecto([...BASE(pin), COLECTOR, RBASE, ANODO, regla(accion)])

const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo
const bloqueantes = (p) => validarProyecto(p, K.catalogo).filter((m) => m.severidad === "blocking")
const lineasDe = (r) => r.archivos["src/main.cpp"].split("\n")
const bloque = (r, cabeza) => {
  const l = lineasDe(r)
  const desde = l.indexOf(cabeza)
  return l.slice(desde, l.indexOf("}", desde) + 1)
}

// ════════════════════════════════════════════════════════════════════════════════════
// Catálogo e identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("CAT-1 el ventilador está con la forma exacta: 5 V fijo (cable rojo), cable negro activo en alto con la llave y el diodo, escritura por nivel que enciende en alto, uno por proyecto, sólo ESP32", () => {
  const v = K.tipoComponente(VENTILADOR)
  assert.equal(v.clase, "actuador")
  assert.deepEqual(v.terminales.map((t) => [t.id, t.rol, t.electrica, t.destinoFijo ?? null, t.direccion ?? null, t.nivelActivo ?? null, t.asignable]), [
    ["positivo", "alimentacion", "riel-fijo", "V5", null, null, false],
    ["llave", "senal", "digital", null, "salida", "alto", true],
  ])
  assert.deepEqual(JSON.parse(JSON.stringify(v.requisitos)), [
    { tipo: "llave-transistor", enTerminal: "llave", spec: { tipoComponente: "transistor-pn2222a", resistenciaDeBase: { tipoComponente: "resistencia", valor: { valor: 330, unidad: "ohm", magnitud: "resistencia" } } } },
    { tipo: "diodo-de-rueda-libre", enTerminal: "llave", spec: { tipoComponente: "diodo-1n4007" } },
  ])
  assert.deepEqual([...v.acciones], ["encender", "apagar"])
  // Por NIVEL, nunca por protocolo: la hoja prohíbe variar la velocidad con PWM en la alimentación o la masa.
  assert.deepEqual(JSON.parse(JSON.stringify(v.escritura)), { terminal: "llave", mecanismo: "nivel", nivelDe: { encender: "alto", apagar: "bajo" } })
  assert.equal(v.maximoPorProyecto, 1)
  assert.deepEqual([...v.compatibilidades.placas], [ESP32])
  assert.deepEqual(v.propiedades ?? [], [], "dos estados: no hay velocidad que elegir")
  assert.deepEqual(v.avisos ?? [], [])
  // El 5 V resuelve a VIN en el ESP32, nunca a 3V3.
  assert.deepEqual(K.resolverDestino(ESP32, v.terminales[0]), { kind: "potencia", id: "VIN" })
})

// REESCRITO a propósito en la rama de integración (catálogo 2.13.0, 2026-12-05): decía «es la 2.12.0»
// y miraba `anterior` (2.11.0) y `sumaSobreAnterior` (sólo el ventilador). En la integración el activo
// es la 2.13.0 (con la cadena analógica), `anterior` es la 2.5.0 de main y `sumaSobreAnterior` no
// existe. Lo que protege sigue igual, un paso más abajo: quitando lo analógico da EXACTO la 2.12.0
// de esta cadena, y desde ahí el ventilador es lo único que sumó (sin él, exacto la 2.11.0).
// REESCRITO OTRA VEZ en la integración del LM35 (catálogo 2.15.0, 2026-12-06): «lo analógico» suma el
// LM35, y cada `quitar` suma `formasDeCurva` (vacía para la llave: saca el registro de curvas entero).
// REESCRITO OTRA VEZ en la integración del RCWL-1601 (catálogo 2.18.0, 2026-12-06): el `quitar` de la
// llave suma la pieza `rcwl1601` y los campos que trajo esa cadena (`bajoEnReposo` en los terminales,
// `umbralAltoDeEntrada` en las placas). Se sigue fijando literal, entero.
const HASH_2120_LLAVE = "15967e9e4f8b7c2979ef8f2e6e0bf6b1cc8dfb906cd9e52007129b1a741887ef"
test("CAT-2 identidad: el catálogo es el fijado; sin lo analógico es la 2.12.0 de la llave, el ventilador es lo único que esa versión sumó y sin él da exacto el hash de la 2.11.0", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.ok(CATALOGO_FIJADO.componentesShippeados.includes(VENTILADOR))
  assert.deepEqual(JSON.parse(JSON.stringify(CATALOGO_FIJADO.puntasDeCadena.llave)), { version: "2.12.0", hash: HASH_2120_LLAVE, quitar: { componentes: ["potenciometro", "ldr", "lm35", "rcwl1601"], restricciones: [], registros: ["curvasAnalogicas"], formasDeCurva: [], camposDeTerminal: ["bajoEnReposo"], camposDePlaca: ["umbralAltoDeEntrada"] } })
  const hashDe = (componentes) => sha256Hex(canonicalizarCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }))
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO), K.catalogo.hash, "control: sin quitar nada da el hash activo")
  assert.equal(hashDeLaPunta("llave"), HASH_2120_LLAVE)
  assert.equal(hashDeLaPunta("llave", { componentes: [VENTILADOR] }), HASH_2110)
})

// HUECO ENCONTRADO POR MUTACIÓN en la integración del LM35 (2026-12-06): al unir el `revisadoPor` de
// `tecnia-piezas-propias` (el del LM35 suma «pb-lm35: dibujo aprobado por el dueño»), sumarle también
// una aprobación del ventilador dejaba TODA la suite en verde. El dueño no aprobó ni vio
// `pb-ventilador` (procedencia.ts, renglón de L6): esa aprobación no puede aparecer por un merge.
// Se fija el texto entero, literal, para que ninguna aprobación entre sin que se vea.
test("CAT-2b el dibujo del ventilador NO figura como aprobado: el revisadoPor del asset propio es literal y no nombra al ventilador", () => {
  const { revisadoPor } = procedenciaDe("tecnia-piezas-propias")
  assert.equal(
    revisadoPor,
    "revisión humana de Alejandro Palestrini (Design Gate DHT11, opción A: pieza propia <pb-dht11>, 2026-10-12; llave con transistor, opción A: transistor y diodo como piezas propias, 2026-12-05); pb-lm35: dibujo aprobado por el dueño el 2026-12-06",
  )
  assert.doesNotMatch(revisadoPor, /ventilador/i)
})

test("CAT-3 el tope de 110 mA no es un dato de la pieza: ninguna pieza declara una corriente (no hay presupuesto de corriente que sumar)", () => {
  const texto = JSON.stringify(K.tipoComponente(VENTILADOR))
  assert.ok(!/corriente|consumo|"mA"|miliampere|110/i.test(texto), texto)
  // Control del instrumento: la misma búsqueda sí marca un dato de corriente si alguien lo agrega.
  assert.ok(/corriente|consumo|"mA"|miliampere|110/i.test(JSON.stringify({ ...K.tipoComponente(VENTILADOR), corrienteMaxima: { valor: 110, unidad: "mA" } })))
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO a propósito (firma C7): antes pedía que no hubiera revisión y que sólo faltara lo eléctrico.
test("ADM-1 con el anexo REAL el ventilador queda admitido en ESP32 por la firma de la fila C7; sin ese par, lo único que falta es lo eléctrico", () => {
  const revisiones = REVISIONES_DE_COMPONENTE.filter((r) => r.tipo === VENTILADOR)
  assert.deepEqual(revisiones.map((r) => [r.placa, r.revisadoPor]), [[ESP32, "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Ventilador de 5 V en ESP32 DevKit V1, 2026-12-05)"]])
  const informe = admitirComponente(K, VENTILADOR)
  assert.deepEqual({ ...informe.flags, representacion: { ...informe.flags.representacion } }, { semantico: true, electrico: true, representacion: { wokwi: true }, pedagogia: true, procedencia: true, acciones: true })
  assert.deepEqual(informe.problemas, [])
  assert.equal(informe.officiallySupported, true)
  assert.ok(CATALOGO_FIJADO.oficiales.includes(VENTILADOR))
  // Es ESE par el que lo sostiene: sin él, se cae por lo eléctrico y sólo por eso.
  const sinFirma = admitirComponente(K, VENTILADOR, sinSuPar())
  assert.equal(sinFirma.officiallySupported, false)
  assert.deepEqual(sinFirma.problemas, ["electrico: sin revisión eléctrica humana"])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Validación
// ════════════════════════════════════════════════════════════════════════════════════

test("VAL-1 sin llave o sin diodo el ventilador bloquea: directo al pin, con la llave y sin el diodo, con el diodo y sin la llave", () => {
  const causas = (p) => bloqueantes(p).filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos.componente === VENTILADOR).map((m) => [m.datos.requisito, m.datos.causa])
  assert.equal(listo(ejemplo()), true, "control: la llave sana queda lista")
  const directo = proyecto([...BASE(), regla()])
  assert.deepEqual(causas(directo), [["llave-transistor", "sin-llave"], ["diodo-de-rueda-libre", "sin-diodo"]])
  const sinDiodo = proyecto([...BASE(), COLECTOR, RBASE, regla()])
  assert.deepEqual(causas(sinDiodo), [["diodo-de-rueda-libre", "sin-diodo"]])
  const sinLlave = proyecto([...BASE(), ANODO, regla()])
  assert.deepEqual(causas(sinLlave), [["llave-transistor", "sin-llave"]])
  for (const [nombre, p] of [["directo", directo], ["sin diodo", sinDiodo], ["sin llave", sinLlave]]) {
    assert.equal(listo(p), false, nombre)
    const r = generarPrograma(p, K)
    assert.equal(r.ok, false, nombre)
    assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO", `${nombre}: por el proyecto, no por la firma`)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// Programa
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO a propósito (firma C7): antes usaba el anexo real tal cual, que todavía no tenía el par.
test("GEN-0 SIN su par NO hay programa: el anexo real sin la fila C7 da, para el ejemplo bien armado y listo, CODEGEN_NO_ADMITIDO sólo por el ventilador", () => {
  const p = ejemplo()
  assert.equal(listo(p), true, "control: el proyecto está listo; lo único que falta es la firma")
  assert.equal(generarPrograma(p, K).ok, true, "control: con el anexo real sí genera")
  const r = generarPrograma(p, K, { revisiones: sinSuPar() })
  assert.equal(r.ok, false)
  assert.equal("archivos" in r, false)
  assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(r.error.datos.noAdmitidos.map((n) => n.id), [VENTILADOR], "el transistor y el diodo ya están firmados (C5, C6)")
})

// REESCRITO a propósito (firma C7): antes inyectaba una revisión de PRUEBA; ahora es el anexo REAL.
test("GEN-1 con el anexo REAL: el ventilador arranca apagado con el BAJO escrito ANTES de pinMode, gira con la base en ALTO, y el programa nunca usa PWM", () => {
  const r = generarPrograma(ejemplo(), K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.equal(r.environment, ESP32)
  const l = lineasDe(r)
  assert.ok(l.includes("static const uint8_t PIN_CMP_1_LLAVE = 26;  // cmp-1 (ventilador-5v).llave -> GPIO26"), l.join("\n"))
  assert.deepEqual(bloque(r, "void setup() {"), [
    "void setup() {",
    "  pinMode(PIN_CMP_0_SENAL, INPUT_PULLUP);",
    "  digitalWrite(PIN_CMP_1_LLAVE, LOW);  // cmp-1 arranca en reposo (apagar)",
    "  pinMode(PIN_CMP_1_LLAVE, OUTPUT);  // el reposo ya esta escrito antes de hacer el pin salida",
    "}",
  ])
  const [escritura, ...otras] = bloque(r, "void loop() {").filter((x) => x.includes("PIN_CMP_1_LLAVE"))
  assert.match(escritura, /^  digitalWrite\(PIN_CMP_1_LLAVE, beh_\d+ \? HIGH : LOW\);$/)
  assert.deepEqual(otras, [])
  // Sólo prender y apagar: ni ledc ni analogWrite en todo el programa.
  assert.doesNotMatch(r.archivos["src/main.cpp"], /ledc|analogWrite/)
  // Ni el transistor, ni la resistencia, ni el diodo tienen pin: el programa maneja la base por la pata de la carga.
  assert.equal(l.filter((x) => x.startsWith("static const uint8_t PIN_")).length, 2)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Pines, límite y recarga
// ════════════════════════════════════════════════════════════════════════════════════

test("PIN-1 la base no va en GPIO0, 1, 3, 5, 14 ni 15: el ventilador daría PIN_ACTIVA_CARGA_AL_ARRANCAR y esos pines no se le ofrecen; GPIO26 sí", () => {
  const vedados = ["GPIO0", "GPIO1", "GPIO3", "GPIO5", "GPIO14", "GPIO15"]
  const ofrecidos = K.pinesPermitidos(ESP32, VENTILADOR, "llave").map((p) => p.id)
  for (const pin of vedados) assert.ok(!ofrecidos.includes(pin), pin)
  assert.ok(ofrecidos.includes("GPIO26"))
  for (const pin of vedados) {
    assert.deepEqual(validarProyecto(ejemplo("encender", pin), K.catalogo).filter((m) => m.severidad === "blocking").map((m) => [m.codigo, m.entidad?.id, m.datos.pin]), [["PIN_ACTIVA_CARGA_AL_ARRANCAR", "cmp-1", pin]], pin)
  }
  // «Pines no válidos de más: ninguno además de la base»: el ventilador ve los mismos pines que el buzzer.
  assert.deepEqual(ofrecidos, K.pinesPermitidos(ESP32, BUZZER, "llave").map((p) => p.id))
})

test("LIM-1 un solo ventilador por proyecto (un buzzer al lado no cuenta); persistible ⇒ recargable", () => {
  const dos = proyecto([...BASE(), COLECTOR, RBASE, ANODO, agregar(VENTILADOR)])
  assert.deepEqual(validarProyecto(dos, K.catalogo).filter((m) => m.codigo === "LIMITE_DE_PIEZAS_EXCEDIDO").map((m) => m.entidad.id), ["cmp-5"])
  const conBuzzer = proyecto([...BASE(), COLECTOR, RBASE, ANODO, agregar(BUZZER)])
  assert.deepEqual(validarProyecto(conBuzzer, K.catalogo).filter((m) => m.codigo === "LIMITE_DE_PIEZAS_EXCEDIDO"), [], "el límite es por tipo, no una suma de cargas")
  const p = ejemplo()
  const r = cargarProyecto(JSON.parse(JSON.stringify(p)))
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.deepEqual(JSON.parse(JSON.stringify(r.proyecto)), JSON.parse(JSON.stringify(p)))
})

// ════════════════════════════════════════════════════════════════════════════════════
// Vista y palabras del alumno
// ════════════════════════════════════════════════════════════════════════════════════

function piezaPropia(nombre) {
  const registro = new Map()
  const contexto = { customElements: { get: (n) => registro.get(n), define: (n, c) => registro.set(n, c) }, HTMLElement: class {} }
  vm.createContext(contexto)
  vm.runInContext(readFileSync(join(REPO, "opencode/tecniabot-web/piezas-tecnia.js"), "utf8"), contexto, { filename: "piezas-tecnia.js" })
  const Pieza = registro.get(nombre)
  assert.ok(Pieza, `piezas-tecnia.js no define ${nombre}`)
  const el = new Pieza()
  el.style = {}
  el.connectedCallback()
  return el
}

test("VIS-1 el ventilador se dibuja con `pb-ventilador` («+» = cable rojo, «-» = negro, anclas verificadas, asset propio), con su llave al lado, y el pin sale de la resistencia, nunca del ventilador", () => {
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["pb-ventilador"], ["+", "-"])
  const rep = K.representacionWokwi("componente", VENTILADOR)
  assert.deepEqual({ elemento: rep.elemento, terminales: { ...rep.terminales }, assetId: rep.assetId }, { elemento: "pb-ventilador", terminales: { positivo: "+", llave: "-" }, assetId: "tecnia-piezas-propias" })
  const v = proyectarVista(ejemplo(), K.catalogo)
  const ventilador = v.componentes.find((c) => c.id === "cmp-1")
  assert.equal(ventilador.nombre, "Ventilador de 5 V")
  assert.equal(ventilador.elementoWokwi, "pb-ventilador")
  assert.deepEqual(Object.fromEntries(Object.entries(ventilador.terminales).map(([t, x]) => [t, [x.nombreWokwiPieza, x.etiqueta]])), { positivo: ["+", "cable rojo (+, a 5 V)"], llave: ["-", "cable negro (−, a la llave)"] })
  const delPin = v.cables.filter((c) => c.desde.tipo === "pinPlaca" && c.desde.pinSemantico === "GPIO26")
  assert.deepEqual(delPin.map((c) => [c.hasta.componente, c.hasta.terminal]), [["cmp-3", "b"]])
  assert.deepEqual(v.componentes.map((c) => [c.id, c.agrupadoCon]), [["cmp-0", null], ["cmp-3", "cmp-1"], ["cmp-2", "cmp-1"], ["cmp-4", "cmp-1"], ["cmp-1", null]])
})

test("VIS-2 el pinInfo que leyó Chromium real (2026-12-05) queda fijado acá, coincide con el archivo y con el golden; cada cable termina en un borne dibujado con su color, rojo el + y negro el −", () => {
  // Leído con `chromium --headless=new --dump-dom` contra una página que carga piezas-tecnia.js (sha256
  // del archivo = el de `procedencia.ts`) y vuelca `el.pinInfo`; el <svg> arranca en el borde del
  // elemento (dx = dy = 0). Si el dibujo cambia, este literal se vuelve a leer en el navegador.
  const leidoEnChromium = [
    { name: "+", x: 32, y: 92, signals: [] },
    { name: "-", x: 48, y: 92, signals: [] },
  ]
  const el = piezaPropia("pb-ventilador")
  assert.deepEqual(JSON.parse(JSON.stringify(el.pinInfo)), leidoEnChromium)
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["pb-ventilador"], leidoEnChromium.map((p) => p.name))
  assert.match(el.innerHTML, /<circle cx="32" cy="92" r="3" fill="#c0392b"\/>/, "el + es la punta del cable rojo")
  assert.match(el.innerHTML, /<circle cx="48" cy="92" r="3" fill="#1c1c1c"\/>/, "el − es la punta del cable negro")
})

test("TXT-1 el alumno lee la regla y lo que falta con el nombre del ventilador (textos PROPUESTOS)", () => {
  const [r] = proyectarVista(ejemplo(), K.catalogo).reglas
  assert.equal(r.texto, "Mientras el Pulsador esté presionado, el Ventilador de 5 V está encendido.")
  const directo = proyecto([["SetPlaca", { placa: ESP32 }], agregar("pulsador"), agregar(VENTILADOR), ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin: "GPIO26" }]])
  assert.deepEqual(proyectarVista(directo, K.catalogo).motivos.filter((m) => m.codigo === "REQUISITO_INSATISFECHO").map((m) => m.explicacion), [
    "El Ventilador de 5 V no puede ir directo al pin: pide más corriente de la que da la placa. Va con una llave de transistor: la pata − del Ventilador de 5 V al colector, el emisor a GND, y el pin a la base a través de una resistencia de 330 Ω.",
    "Al Ventilador de 5 V le falta el diodo entre sus dos patas. Cada vez que se apaga, su bobina devuelve un golpe de tensión, y sin el diodo ese golpe puede quemar el transistor. Poné el diodo con la raya del lado de los 5 V.",
  ])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Lo que ya se generaba no cambió
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * Programas de piezas que ya generaban, con el sha256 que tenían en 078b1e1 (antes de L6), sobre
 * `src/main.cpp` + NUL + `platformio.ini` con el hash del catálogo reemplazado por «<catalogo>» (la
 * 2.12.0 cambia ese comentario y nada más). Calculados con estas mismas operaciones sobre una
 * exportación de 078b1e1 (`git archive`), no copiados de un test en rojo.
 */
const PROGRAMAS_DE_078B1E1 = [
  ["pulsador en GPIO18 + buzzer por llave en GPIO25", [["SetPlaca", { placa: ESP32 }], agregar("pulsador"), agregar(BUZZER), agregar("transistor-pn2222a"), agregar("resistencia"), agregar("diodo-1n4007"), ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }], ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin: "GPIO25" }], COLECTOR, RBASE, ANODO, regla("encender")], "16627a417f7f3ced71438e73152b8a19375cabd345fdd9218421199b6161fb87"],
  ["sensor de inclinación en GPIO18 + LED en GPIO4", [["SetPlaca", { placa: ESP32 }], agregar("sensor-inclinacion"), agregar("led"), agregar("resistencia"), ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }], ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO4" }], unir("cmp-2", "a", "cmp-1", "anodo"), regla("encender", "sensor-inclinacion")], "3e6bf7e7da76cb4ca88ac3c4bc15814b083e7a8ee46769cd6bb064eeff13dc64"],
  ["final de carrera en GPIO18 + LED en GPIO4", [["SetPlaca", { placa: ESP32 }], agregar("final-de-carrera"), agregar("led"), agregar("resistencia"), ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }], ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO4" }], unir("cmp-2", "a", "cmp-1", "anodo"), regla("encender", "final-de-carrera")], "418a5601a93d7b4d90489cda8f0ca14abc45d28bfed8e61ef42f506644deb76b"],
  ["pulsador en GPIO4 + servo en GPIO18", [["SetPlaca", { placa: ESP32 }], agregar("pulsador"), agregar("servo-sg90", { propiedades: { posicionDeTrabajo: 90, posicionDeReposo: 0 } }), ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }], ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: "GPIO18" }], regla("mover")], "622a9bc53d57370562cf0db5c322be9ea45e2e64d790317f9b50966451e65938"],
]

test("REG-1 el buzzer, la familia A y el servo generan el mismo programa que en 078b1e1, byte a byte (salvo el hash del catálogo)", () => {
  for (const [nombre, ops, sha256] of PROGRAMAS_DE_078B1E1) {
    const r = generarPrograma(proyecto(ops), K)
    assert.equal(r.ok, true, `${nombre}: ${JSON.stringify(r.error ?? null)}`)
    const texto = `${r.archivos["src/main.cpp"]}\u0000${r.archivos["platformio.ini"]}`
    assert.equal(texto.split(K.catalogo.hash).length - 1, 1, `${nombre}: el hash del catálogo aparece una sola vez`)
    assert.equal(createHash("sha256").update(texto.replaceAll(K.catalogo.hash, "<catalogo>")).digest("hex"), sha256, nombre)
  }
})
