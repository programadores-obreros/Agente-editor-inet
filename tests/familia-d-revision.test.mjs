// CK-FAMILIA-D — el potenciómetro y la LDR sueltos quedan revisados en ESP32 DevKit V1.
//   potenciometro (lineal 10 kΩ) · ldr (suelta, con su fija de 4,7 kΩ a GND)
//
// QUÉ CAMBIÓ. El 2026-12-05 el dueño (Alejandro Palestrini) escribió «sí al merge del LED con CI verde,
// sí al texto, y firmo la analógica y el ventilador» sobre FIRMA-FAMILIA-D-ESP32.md
// (~/tecnia-bot-docs/catalogo-30/revisiones, sha256
// 77fbb59a6f2a86715811c6a9c5a59e3c7d54a3b5192029950d5db8123038872e): el bloque del texto base de §1 y
// los dos bloques de fila de §2 (D1 potenciómetro, D2 LDR), literales.
// `opencode/conocimiento/anexos/revision-electrica.ts` gana dos pares (pieza, esp32-devkit-v1). Es dato
// de madurez: el hash del catálogo no cambia por ellos (sigue la 2.12.0).
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa (cada una se mutó después del commit):
//   1. cada par existe, es uno solo y lo firma una persona          → sacar el par, vaciar `revisadoPor`, poner `auto`
//   2. el texto de cada par es EXACTAMENTE el firmado (sha256)       → tocar una letra (una coma de la base)
//   3. el texto conserva sus fragmentos clave (base y fila)          → cambiar un fragmento de cada pieza o de la base
//   4. lo que el texto firmado dice que HACE Tecnia Bot es lo que hace → cambiar el motor (p. ej. ofrecer GPIO32)
//   5. con el ANEXO REAL los dos ejemplos generan programa, y sin el par de la pieza no
//   6. `generabilidad` las lista en ESP32 y no en el UNO              → sacar un par, o revisar de más
//
// SOBRE EL PUNTO 2. El sha256 está calculado sobre el texto del anexo, que se comparó con un script
// contra el documento firmado (el documento vive fuera del repo; este test no lo lee): los renglones
// del bloque base unidos por un espacio, y el bloque de la fila tal cual (ya viene en prosa y empieza
// con un espacio). Si alguien cambia el texto, aunque sea para mejorarlo, se pone rojo: un texto
// firmado no se mejora, se vuelve a firmar.
//
// SOBRE EL PUNTO 4. El texto dice cosas de Tecnia Bot, no sólo de la pieza: qué pines ofrece y
// bloquea, de qué riel se alimenta, que el programa sólo lee, cuántos bits, que promedia, que no pide
// capacitor, que la fija es de 4,7 kΩ a GND y que el motor no verifica su valor, y que el montaje al
// revés sólo lo ven la prueba y el autocontrol. Cada una se ata acá al motor real. El texto del aviso
// de autocontrol sigue PROPUESTO: acá se ata que el aviso EXISTE y no bloquea, no sus palabras.
//
// LO QUE ESTE ARCHIVO NO PRUEBA. Nada se probó en una placa: la prueba de la familia es el pote en
// GPIO34 y la LDR en GPIO35, con el montaje al revés a propósito. Los textos del alumno siguen
// PROPUESTOS; no se vio en el navegador ni con el agente en conversación.

import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, compatibilidadRevisada, esRevisorHumano, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { textoDeAvisoDeComponente } = await import(join(REPO, "opencode/conocimiento/anexos/pedagogia-es-AR.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))
const { hashDeLaPunta } = await import(join(REPO, "tests/fixtures/puntas-de-cadena.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const POTE = "potenciometro"
const LDR = "ldr"
const FAMILIA = [POTE, LDR]
const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })
const sha256 = (s) => createHash("sha256").update(s, "utf8").digest("hex")

const FIRMA = {
  [POTE]: "revisión humana de Alejandro Palestrini (CK-FAMILIA-D, Potenciómetro lineal 10 kΩ en ESP32 DevKit V1, 2026-12-05)",
  [LDR]: "revisión humana de Alejandro Palestrini (CK-FAMILIA-D, LDR suelta con fija de 4,7 kΩ en ESP32 DevKit V1, 2026-12-05)",
}
/** sha256 del texto de cada par, tal como se comparó contra el documento firmado. */
const SHA256_DEL_TEXTO = {
  [POTE]: "527cf736de85ebc70d1bfa2b2da3c3cd1530924fa3534019126e9ecbec2fa331",
  [LDR]: "0821a279c05355dd768df3d5359c81a2bdcc54a5793d46e878fcb5d5e9b77df4",
}
/** sha256 del texto base (§1, renglones unidos por un espacio), el mismo en los dos. */
const SHA256_DE_LA_BASE = "57bc365b74b4dc5b04d336be21bed9a15a7af6f60e814e606b0134baa2b10f43"

const esElPar = (tipo, placa = ESP32) => (r) => r.tipo === tipo && r.placa === placa
const revisionDe = (tipo) => REVISIONES_DE_COMPONENTE.find(esElPar(tipo))
const anexoCon = (cambiar) => ({ placas: REVISIONES_DEL_ANEXO.placas, componentes: cambiar(REVISIONES_DEL_ANEXO.componentes) })
const sinElPar = (tipo) => anexoCon((cs) => cs.filter((r) => !esElPar(tipo)(r)))
/** La base es todo lo que va antes de « Fila D<n>, ». */
const baseDe = (evidencia) => evidencia.slice(0, evidencia.search(/ Fila D\d, /))

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops) {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-familia-d-revision", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const asignar = (componente, terminal, pin) => ["AsignarPin", { componente, terminal, pin }]
const conectar = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]
const encender = (sensor, capacidad, comparador, valor, actuador) => ["SetComportamiento", { comportamiento: { cuando: { sensor, capacidad, comparador, umbral: PCT(valor) }, entonces: { actuador, accion: "encender" } } }]

/** El ejemplo del pote: cursor (cmp-0) en `pin`, LED (cmp-1) en GPIO4 con su resistencia (cmp-2), «posición > 50 %». */
const ejemploPote = (pin = "GPIO34", placa = ESP32, pinLed = "GPIO4") => [
  ["SetPlaca", { placa }],
  agregar(POTE),
  agregar("led"),
  agregar("resistencia"),
  asignar("cmp-0", "senal", pin),
  asignar("cmp-1", "anodo", pinLed),
  conectar("cmp-2", "a", "cmp-1", "anodo"),
  encender("cmp-0", "posicion", ">", 50, "cmp-1"),
]
/** El ejemplo de la LDR: LDR (cmp-0) en `pin` con su fija (cmp-1), LED (cmp-2) en GPIO4 con su resistencia (cmp-3), «luz < 20 %». */
const ejemploLdr = (pin = "GPIO35", { conFija = true, placa = ESP32, pinLed = "GPIO4" } = {}) => [
  ["SetPlaca", { placa }],
  agregar(LDR),
  agregar("resistencia"),
  agregar("led"),
  agregar("resistencia"),
  asignar("cmp-0", "senal", pin),
  ...(conFija ? [conectar("cmp-1", "a", "cmp-0", "senal")] : []),
  asignar("cmp-2", "anodo", pinLed),
  conectar("cmp-3", "a", "cmp-2", "anodo"),
  encender("cmp-0", "luz", "<", 20, "cmp-2"),
]
const EJEMPLO = { [POTE]: (pin) => proyecto(ejemploPote(pin)), [LDR]: (pin) => proyecto(ejemploLdr(pin)) }
const motivos = (p) => validarProyecto(p, K.catalogo)
const listo = (p) => derivarReadiness(p, motivos(p)).listo
const delPin = (p, pin) => motivos(p).filter((m) => m.datos?.pin === pin && m.datos?.terminal === "senal")

// ════════════════════════════════════════════════════════════════════════════════════
// 1-3. El anexo: quién firmó y qué firmó
// ════════════════════════════════════════════════════════════════════════════════════

for (const tipo of FAMILIA) {
  test(`1. (${tipo}, esp32) tiene UNA revisión, firmada por una persona, y el par queda revisado por ella`, () => {
    const revisiones = REVISIONES_DE_COMPONENTE.filter(esElPar(tipo))
    assert.equal(revisiones.length, 1)
    assert.equal(revisiones[0].revisadoPor, FIRMA[tipo])
    assert.equal(esRevisorHumano(revisiones[0].revisadoPor), true)
    assert.equal(compatibilidadRevisada(tipo, ESP32), true)
    assert.equal(admitirComponente(K, tipo).officiallySupported, true)
    // Es ESE par el que lo sostiene: sin él, o con un revisor vacío o automático, se cae.
    assert.equal(compatibilidadRevisada(tipo, ESP32, sinElPar(tipo)), false)
    assert.equal(admitirComponente(K, tipo, sinElPar(tipo)).officiallySupported, false)
    for (const malo of ["", "auto"]) {
      assert.equal(compatibilidadRevisada(tipo, ESP32, anexoCon((cs) => cs.map((r) => (esElPar(tipo)(r) ? { ...r, revisadoPor: malo } : r)))), false, `revisadoPor = "${malo}"`)
    }
    // Y en el UNO no hay ninguna: la firma es sólo para ESP32 DevKit V1.
    assert.deepEqual(REVISIONES_DE_COMPONENTE.filter(esElPar(tipo, UNO)), [])
    assert.equal(compatibilidadRevisada(tipo, UNO), false)
  })
}

test("2. el texto de cada par es EXACTAMENTE el que se comparó contra el documento firmado (sha256), y empieza por la MISMA base", () => {
  for (const tipo of FAMILIA) {
    const { evidencia } = revisionDe(tipo)
    assert.equal(sha256(evidencia), SHA256_DEL_TEXTO[tipo], `${tipo}: el texto firmado cambió`)
    assert.equal(sha256(baseDe(evidencia)), SHA256_DE_LA_BASE, `${tipo}: la base cambió`)
  }
  // Control del instrumento: una letra de más cambia el sha256 (si no, el test de arriba no diría nada).
  assert.notEqual(sha256(revisionDe(LDR).evidencia + " "), SHA256_DEL_TEXTO[LDR])
  assert.notEqual(sha256(baseDe(revisionDe(POTE).evidencia) + " "), SHA256_DE_LA_BASE)
})

// Lo que la base no puede perder: los números, lo que dice que Tecnia Bot hace o no hace, las
// deudas y lo que no cubre. Mismo enfoque que `familia-a-revision.test.mjs` (punto 3).
const FRAGMENTOS_DE_LA_BASE = [
  "texto base; vale junto con la fila de cada pieza en la tabla de diferencias, nunca solo",
  "una pieza pasiva y suelta (sin plaquita, sin LED, sin electrónica propia)",
  "El programa sólo lee esa entrada (analogRead): nunca la usa como salida.",
  "No cubre el Arduino UNO ni las versiones en módulo",
  "el divisor se alimenta SÓLO desde 3V3 (VLOGICA de esta placa) y GND. Nunca desde VIN ni desde 5 V",
  "VDD + 0,3 V = 3,6 V",
  "toma como mucho 50 nA (Tabla 5-3, IIH/IIL)",
  "Pines válidos: GPIO34, GPIO35, GPIO36 (VP) y GPIO39 (VN).",
  "Los pines del ADC2 no se usan",
  "Tecnia Bot no los ofrece y los bloquea para la señal de cada pieza de la familia (PIN_CON_SALIDA), lo que cierra la deuda FAMD-PIN-SALIDA-01.",
  "GPIO37 y GPIO38 no salen en esta placa.",
  "el ESP32 lee con 12 bits (de 0 a 4095) y 11 dB de atenuación",
  "entre 150 mV y 2450 mV",
  "el porcentaje con el que compara la regla es confiable entre ≈4,5 % y ≈74 % de 3,3 V",
  "(1000 a 1200 mV)",
  "Ruido: el programa promedia varias lecturas.",
  "un capacitor de 100 nF en la entrada; esta familia no lo exige.",
  "luz solar directa sobre la LDR (la curva de la hoja llega a 100 lux)",
  "FAMD-VREF-01",
  "FAMD-IMPEDANCIA-01",
  "No se probó en una placa real.",
  "a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf",
  "8927d461969bbaadd8cac8555fcdbea682d1104064fde1310d587cf8e4cec25e",
  "b7e8413767b21ffc1f4253eaf9a2663e7bf33f3249b31831afb7690bdc32465f",
]
const FRAGMENTOS_DE_LA_FILA = {
  [POTE]: [
    "Fila D1, Potenciómetro.",
    "Potenciómetro rotativo de carbón, 3 terminales, lineal, 10 kΩ.",
    "Bourns PTV09A, cono lineal «(0B): B0», código de resistencia 103 — EXTRAÍDO",
    "«PTV09A-4020F-B0 103» no lo comprobé — INFERIDO",
    "No cubre potes logarítmicos («A»), presets/trimmers, potes dobles, ni el joystick.",
    "3,3 V / 10 kΩ = 0,33 mA",
    "0,05 W y 20 V DC máx. — EXTRAÍDO: 45 veces de margen — CALCULADO",
    "máx. R/4 = 2,5 kΩ con el cursor al medio",
    "con 218 Ω ya son los 50 mW de toda la pista",
    "Una resistencia en serie en el pin no protege de esto.",
    "giro > 72 % (5 + 0,742 × 90) — CALCULADO",
    "D1-MODELO-01",
    "D1-RESIDUAL-01",
    "411cdb6a62e61f9c5bc2df76ed64ee21d7bcfbee035c1ba36beff08c43f28558",
    "2b4a3fb768cfe410a96275377ef45214ec33dc0873d91d44d31e6119e8ea06bb",
    "Veredicto de la fila: FIRMABLE CON CONDICIÓN",
  ],
  [LDR]: [
    "Fila D2, Fotorresistencia (LDR) suelta.",
    "Fotorresistencia de CdS GL5528, Ø5 mm, dos patas, sin plaquita — EXTRAÍDO",
    "Una LDR sin marca se trata como GL5528",
    "la resistencia fija de 4,7 kΩ entre el pin y GND",
    "ni el montaje invertido (fija arriba): ese sería otra pieza con otro id.",
    "Máx. 3,3 V / 4,7 kΩ = 0,70 mA (LDR ≈ 0 Ω)",
    "3,3² / 18,8 kΩ = 0,58 mW contra 100 mW de la hoja",
    "La fija disipa ≤ 3,3² / 4,7 kΩ = 2,3 mW — CALCULADO (su potencia nominal: NO ENCONTRADO",
    "lee alto siempre, no rompe nada — INFERIDO",
    "la lectura queda típicamente entre ≈ 56 % y ≈ 86 % (300 lux, extrapolado fuera del gráfico — INFERIDO)",
    "Subida 30 ms, bajada 30 ms — EXTRAÍDO (Senba)",
    "cadmio: la celda es de CdS — EXTRAÍDO",
    "D2-FUENTE-01",
    "LDR-PULL-01 (el motor exige la fija pero no verifica su valor ni que vaya a GND)",
    "D2-MONTAJE-01 (montada al revés, el programa «anda» con la lógica invertida: sólo la prueba y el autocontrol lo ven)",
    "260a5d94295119f764d8e730c849ae66351a1261e1b142f6787b167e2c09fbf4",
    "568ea23f647b2c7b14daee99984244c5134cbc0d0ed63f4f424615c96d90384d",
    "c11b2ac83273db4657606b77ab962fe3fcadc90c0d321c7b840af1ea3f7e1ba5",
    "Veredicto de la fila: FIRMABLE:",
  ],
}

for (const tipo of FAMILIA) {
  test(`3. el texto firmado de «${tipo}» conserva sus fragmentos clave (base y fila)`, () => {
    const { evidencia } = revisionDe(tipo)
    for (const f of FRAGMENTOS_DE_LA_BASE) assert.ok(baseDe(evidencia).includes(f), `${tipo}: la base perdió: ${f}`)
    for (const f of FRAGMENTOS_DE_LA_FILA[tipo]) assert.ok(evidencia.slice(baseDe(evidencia).length).includes(f), `${tipo}: la fila perdió: ${f}`)
    // La fila de una pieza no se cuela en la otra.
    for (const otra of FAMILIA.filter((t) => t !== tipo)) assert.ok(!evidencia.includes(FRAGMENTOS_DE_LA_FILA[otra][0]), `${tipo} trae la fila de ${otra}`)
  })
}

// ════════════════════════════════════════════════════════════════════════════════════
// 4. Lo que el texto firmado dice que Tecnia Bot HACE, contra el motor
// ════════════════════════════════════════════════════════════════════════════════════

test("4a. «Pines válidos: GPIO34, GPIO35, GPIO36 (VP) y GPIO39 (VN) … sólo entrada»: son los que se ofrecen, y en cada uno el ejemplo queda listo sin motivos del pin", () => {
  const placa = K.placa(ESP32)
  for (const tipo of FAMILIA) {
    assert.deepEqual([...K.pinesPermitidos(ESP32, tipo, "senal").map((p) => p.id)].sort(), ["GPIO34", "GPIO35", "GPIO36", "GPIO39"], tipo)
    assert.equal(K.terminales(tipo).find((t) => t.id === "senal").requierePinSinSalida, true, `${tipo}: la frase habla de la señal de cada pieza`)
    for (const pin of ["GPIO34", "GPIO35", "GPIO36", "GPIO39"]) {
      const registro = placa.pines.find((p) => p.id === pin)
      assert.equal(registro.capacidades.salidaDigital, false, `${pin} no tiene salida`)
      assert.equal(registro.capacidades.adc, true, `${pin} es del ADC1`)
      const p = EJEMPLO[tipo](pin)
      assert.deepEqual(delPin(p, pin), [], `${tipo} en ${pin}`)
      assert.equal(listo(p), true, `${tipo} en ${pin}`)
    }
  }
  assert.deepEqual(placa.pines.find((p) => p.id === "GPIO36").etiquetas, ["GPIO36", "VP"])
  assert.deepEqual(placa.pines.find((p) => p.id === "GPIO39").etiquetas, ["GPIO39", "VN"])
})

test("4b. «GPIO32 y GPIO33 son del ADC1 pero tienen salida … Tecnia Bot no los ofrece y los bloquea … (PIN_CON_SALIDA)»: con cada pieza ahí el motor da ESE código, bloqueante, y no hay programa", () => {
  const placa = K.placa(ESP32)
  for (const pin of ["GPIO32", "GPIO33"]) {
    const registro = placa.pines.find((p) => p.id === pin)
    assert.deepEqual([registro.capacidades.adc, registro.capacidades.salidaDigital], [true, true], `${pin}: del ADC1 y con salida`)
    for (const tipo of FAMILIA) {
      assert.ok(!K.pinesPermitidos(ESP32, tipo, "senal").some((p) => p.id === pin), `${tipo}: ${pin} no se ofrece`)
      const p = EJEMPLO[tipo](pin)
      assert.deepEqual(delPin(p, pin).filter((m) => m.severidad === "blocking").map((m) => [m.codigo, m.severidad]), [["PIN_CON_SALIDA", "blocking"]], `${tipo} en ${pin}`)
      assert.equal(listo(p), false, `${tipo} en ${pin}`)
      assert.equal(generarPrograma(p, K).ok, false, `${tipo} en ${pin}`)
    }
  }
})

test("4c. «Los pines del ADC2 no se usan» y «GPIO37 y GPIO38 no salen en esta placa»: sólo los seis del ADC1 tienen conversor; 37 y 38 no existen", () => {
  const placa = K.placa(ESP32)
  assert.deepEqual(placa.pines.filter((p) => p.capacidades.adc).map((p) => p.id).sort(), ["GPIO32", "GPIO33", "GPIO34", "GPIO35", "GPIO36", "GPIO39"])
  for (const tipo of FAMILIA) {
    // GPIO25 es del ADC2: la señal no entra por la capacidad del pin.
    assert.ok(delPin(EJEMPLO[tipo]("GPIO25"), "GPIO25").some((m) => m.codigo === "CAPACIDAD_PIN_INCOMPATIBLE" && m.severidad === "blocking"), tipo)
  }
  for (const pin of ["GPIO37", "GPIO38"]) {
    assert.equal(placa.pines.some((p) => p.id === pin), false, pin)
    const base = proyecto([["SetPlaca", { placa: ESP32 }], agregar(POTE)])
    const r = ejecutarOperacion(base, { idOperacion: "op-x", actor: "agente", baseRevision: base.revision, tipo: "AsignarPin", payload: { componente: "cmp-0", terminal: "senal", pin } }, K.catalogo)
    assert.equal(r.ok, false, pin)
    assert.equal(r.motivos[0].codigo, "PIN_INEXISTENTE_EN_PLACA", pin)
  }
})

test("4d. «el divisor se alimenta SÓLO desde 3V3 (VLOGICA de esta placa) y GND»; D2 «la resistencia fija de 4,7 kΩ entre el pin y GND»; «esta familia no lo exige» (el capacitor)", () => {
  assert.equal(K.placa(ESP32).destinosDeRiel.VLOGICA, "3V3")
  assert.deepEqual(K.terminales(POTE).map((t) => [t.id, t.electrica, t.destinoFijo ?? null]), [["vcc", "riel-fijo", "VLOGICA"], ["senal", "analogica", null], ["gnd", "riel-fijo", "GND"]])
  assert.deepEqual(K.terminales(LDR).map((t) => [t.id, t.electrica, t.destinoFijo ?? null]), [["alimentacion", "riel-fijo", "VLOGICA"], ["senal", "analogica", null]])
  // El pote es su propio divisor; la LDR pide SÓLO su fija, de 4,7 kΩ, a GND. Ningún capacitor.
  assert.deepEqual(K.tipoComponente(POTE).requisitos, [])
  assert.deepEqual(K.tipoComponente(LDR).requisitos, [{ tipo: "resistencia-pull", enTerminal: "senal", spec: { tipoComponente: "resistencia", valor: { valor: 4700, unidad: "ohm", magnitud: "resistencia" }, hacia: "GND" } }])
  assert.equal(K.catalogo.componentes.some((c) => /capacitor|condensador/.test(c.id)), false, "el catálogo no tiene capacitor")
  // «Límite por proyecto: ninguno» (las dos filas).
  for (const tipo of FAMILIA) assert.equal(K.tipoComponente(tipo).maximoPorProyecto, undefined, tipo)
})

test("4e. «El programa sólo lee esa entrada (analogRead): nunca la usa como salida», «12 bits … 11 dB» y «el programa promedia varias lecturas»", () => {
  for (const tipo of FAMILIA) {
    const r = generarPrograma(EJEMPLO[tipo](tipo === POTE ? "GPIO34" : "GPIO35"), K)
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.error ?? null)}`)
    const cpp = r.archivos["src/main.cpp"]
    const usos = cpp.split("\n").filter((l) => l.includes("PIN_CMP_0_SENAL") && !l.startsWith("static const uint8_t PIN_CMP_0_SENAL"))
    assert.deepEqual(usos.map((l) => l.trim()), [
      "conversor_preparar(PIN_CMP_0_SENAL);",
      `const uint32_t cmp_0_${tipo === POTE ? "posicion" : "luz"} = conversor_sumar(PIN_CMP_0_SENAL, CONVERSOR_MUESTRAS);`,
    ], `${tipo}: el pin de la señal sólo se prepara y se suma (nada de pinMode ni digitalWrite)`)
    assert.match(cpp, /^ {4}suma \+= analogRead\(pin\);$/m, tipo)
    assert.match(cpp, /^ {2}analogSetPinAttenuation\(pin, ADC_11db\);$/m, tipo)
    assert.match(cpp, /^static const uint8_t CONVERSOR_BITS = 12;$/m, tipo)
    assert.match(cpp, /^static const uint16_t CONVERSOR_TOPE = 4095;$/m, tipo)
    assert.match(cpp, /^static const uint16_t CONVERSOR_MUESTRAS = 64;$/m, tipo)
  }
})

test("4f. LDR-PULL-01 «el motor exige la fija pero no verifica su valor ni que vaya a GND»: sin la fija bloquea; con una resistencia cualquiera colgada, queda lista", () => {
  const sinFija = proyecto(ejemploLdr("GPIO35", { conFija: false }))
  assert.ok(motivos(sinFija).some((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.severidad === "blocking" && m.datos?.requisito === "resistencia-pull"))
  assert.equal(listo(sinFija), false)
  // La fija del ejemplo no lleva ningún valor ni ninguna conexión a GND en la IR, y alcanza.
  const conFija = proyecto(ejemploLdr())
  const fija = conFija.componentes.find((c) => c.id === "cmp-1")
  assert.equal(fija.tipo, "resistencia")
  assert.equal(conFija.conexiones.filter((cx) => cx.desde.componente === "cmp-1" || cx.hasta.componente === "cmp-1").length, 1, "una sola pata conectada: la otra no va a nada en la IR")
  assert.equal(listo(conFija), true)
})

test("4g. D2-MONTAJE-01 «sólo la prueba y el autocontrol lo ven»: la LDR declara el aviso de autocontrol, que tiene texto y no bloquea", () => {
  assert.deepEqual(K.tipoComponente(LDR).avisos, ["montaje-invertido-no-detectable"])
  assert.equal(typeof textoDeAvisoDeComponente("montaje-invertido-no-detectable"), "string", "el texto existe (PROPUESTO)")
  const p = proyecto(ejemploLdr())
  const avisos = motivos(p).filter((m) => m.codigo === "AVISO_DE_COMPONENTE")
  assert.deepEqual(avisos.map((m) => [m.severidad, m.datos.aviso]), [["warning", "montaje-invertido-no-detectable"]])
  assert.equal(listo(p), true, "no bloquea: el motor no puede ver el montaje")
})

test("4h. «el porcentaje con el que compara la regla»: la capacidad de cada pieza está en porcentaje de la escala", () => {
  assert.deepEqual(K.tipoComponente(POTE).capacidades.map((k) => [k.id, k.magnitud, k.unidad, k.lectura.mecanismo]), [["posicion", "porcentaje", "porcentaje", "analogica"]])
  assert.deepEqual(K.tipoComponente(LDR).capacidades.map((k) => [k.id, k.magnitud, k.unidad, k.lectura.mecanismo]), [["luz", "porcentaje", "porcentaje", "analogica"]])
})

// ════════════════════════════════════════════════════════════════════════════════════
// 5. Los dos ejemplos, con el ANEXO REAL
// ════════════════════════════════════════════════════════════════════════════════════

test("5a. con el ANEXO REAL «pote en GPIO34 + LED en GPIO4, > 50 %» genera programa; sin el par del pote, no, y el motivo lo nombra a él solo", () => {
  const r = generarPrograma(proyecto(ejemploPote()), K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.match(r.archivos["src/main.cpp"], /^static const uint8_t PIN_CMP_0_SENAL = 34;  \/\/ cmp-0 \(potenciometro\)\.senal -> GPIO34$/m)
  assert.match(r.archivos["src/main.cpp"], /^ {2}const bool beh_4 = cmp_0_posicion >= 131041;$/m)
  const sin = generarPrograma(proyecto(ejemploPote()), K, { revisiones: sinElPar(POTE) })
  assert.equal(sin.ok, false)
  assert.equal(sin.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(sin.error.datos.noAdmitidos.map((x) => x.id), [POTE])
})

test("5b. con el ANEXO REAL «LDR en GPIO35 con 4,7 kΩ + LED en GPIO4, luz < 20 %» genera programa; sin el par de la LDR, no, y el motivo la nombra a ella sola", () => {
  const r = generarPrograma(proyecto(ejemploLdr()), K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.match(r.archivos["src/main.cpp"], /^static const uint8_t PIN_CMP_0_SENAL = 35;  \/\/ cmp-0 \(ldr\)\.senal -> GPIO35$/m)
  assert.match(r.archivos["src/main.cpp"], /^ {2}const bool beh_6 = cmp_0_luz <= 52415;$/m)
  const sin = generarPrograma(proyecto(ejemploLdr()), K, { revisiones: sinElPar(LDR) })
  assert.equal(sin.ok, false)
  assert.equal(sin.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(sin.error.datos.noAdmitidos.map((x) => x.id), [LDR])
  // La fija es una `resistencia`, que tiene su propio par en ESP32: sin él, tampoco (y nombra a ella).
  const sinR = generarPrograma(proyecto(ejemploLdr()), K, { revisiones: sinElPar("resistencia") })
  assert.equal(sinR.ok, false)
  assert.deepEqual(sinR.error.datos.noAdmitidos.map((x) => x.id), ["resistencia"])
})

// ════════════════════════════════════════════════════════════════════════════════════
// 6. Generabilidad e identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("6. `generabilidad` las lista en ESP32 y no en el UNO («No cubre el Arduino UNO»): en el UNO falta la revisión del par y además el conversor", () => {
  const g = generabilidad(K)
  for (const tipo of FAMILIA) {
    const de = g.componentes.find((c) => c.tipo === tipo)
    assert.deepEqual(de.generableEn, [ESP32], tipo)
    assert.deepEqual(de.porPlaca.find((a) => a.placa === ESP32), { placa: ESP32, admitido: true, problemas: [] }, tipo)
    assert.deepEqual(de.porPlaca.find((a) => a.placa === UNO), { placa: UNO, admitido: false, problemas: [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`] }, tipo)
    assert.deepEqual(de.capacidades.map((c) => c.generableEn), [[ESP32]], tipo)
  }
  // En el UNO el ejemplo se arma (A0), pero no hay programa.
  const enUno = generarPrograma(proyecto(ejemploPote("A0", UNO, "D7")), K)
  assert.equal(enUno.ok, false)
  assert.equal(enUno.error.codigo, "CODEGEN_NO_ADMITIDO")
})

// REESCRITO a propósito en la rama de integración (catálogo 2.13.0, 2026-12-05): decía «es la fijada
// (2.12.0)», con el literal de la 2.12.0 de esta cadena. En la integración el activo es la 2.13.0 (las
// dos cadenas juntas), que tampoco suben las revisiones. Lo que protege sigue igual, y el literal no
// se pierde: quitando lo de la cadena de la llave, el catálogo es EXACTO la 2.12.0 analógica con la
// que se firmaron estos dos pares.
// La rama del LM35 movió el literal a «2.13.0» (la suya). En la integración del LM35 (2.15.0,
// 2026-12-06) queda esta forma: la punta analógica ahora quita también el LM35 y su forma de curva.
test("6b. las revisiones no tocan la identidad del catálogo: es la fijada, sin lo de la llave ni el LM35 es exacto la 2.12.0 analógica, y las dos piezas son oficiales", () => {
  assert.equal(hashDeLaPunta("analogica"), "2bf7d17ace9b16c525a89c0633668d0413d0484660179553eea7808d439ae39f")
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  for (const tipo of FAMILIA) assert.ok(CATALOGO_FIJADO.oficiales.includes(tipo), tipo)
})
