// Lectura analógica, corte 2 (2026-12-05): el backend del conversor del ESP32 en el generador.
// Diseño: catalogo-30/analogica/DISENO-LECTURA-ANALOGICA.md (forma B, §3 y §4) y las decisiones del
// dueño del 2026-12-04: D1 (sin histéresis, sólo promedio), D3 (porcentaje de la escala) y D5 (el
// programa imprime cada medición por el puerto serie una vez por segundo).
//
// Todo con una revisión eléctrica INYECTADA para (potenciómetro, placa), como en codegen-servo: con
// el anexo real el potenciómetro sigue sin programa (lo fija `analogica-potenciometro` GEN-1).
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa:
//   DAT  el conversor es dato de la placa (fuera del hash) y el driver está fijado línea por línea
//   PRG  el programa de ejemplo (GPIO34, GPIO4, «posición > 50 %») tal cual, con su `.ini`
//   UMB  el redondeo del umbral en los bordes (0 %, 100 %, 50 %, los que caen en ,5) y el comentario
//   EQV  para CADA suma posible, la línea emitida decide lo mismo que la curva (oráculo aparte)
//   DIR  el sentido sale de recorrer las lecturas: una curva que baja da vuelta la comparación
//   INA  un umbral que el conversor no alcanza (o que alcanza siempre) no genera
//   RES  la resolución sale de `adcMax`, nunca escrita a mano; un tope raro no genera
//   SIM  el programa corrido: promedia, decide en el borde exacto e imprime una vez por segundo
//   MON  (corte 4) lo que ve el alumno: el nombre de la vista, la capacidad y el valor en la unidad
//        de la regla, redondeado para cruzar el umbral en la misma suma que la regla (todas las sumas)
//   SIN  sin conversor en la placa (el UNO, o un registro vacío) no hay programa
//   GNB  la generabilidad dice lo mismo que el generador, por placa
//   REG  los programas sin lectura analógica son byte a byte los de antes del corte
//   CAD  la cadena que se imprime no deja pasar una comilla
//
// LO QUE NO PRUEBA: nada en una placa. Ni el ruido real del conversor, ni cuánto tarda una
// medición de 64 conversiones, ni la no linealidad del ESP32 cerca de los extremos. El simulador
// de abajo traduce el C++ generado a JS: prueba la lógica del programa, no el core de Espressif.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"
import { huellasDeRegresion } from "./fixtures/programas-de-regresion.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { construirCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { generarPrograma, paraElMonitor, resolverLectura } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { BACKENDS_DE_CONVERSOR, bitsDelTope } = await import(join(REPO, "opencode/codegen/conversores.ts"))
const { decimalesDe, umbralAnalogico, valorParaMostrar } = await import(join(REPO, "opencode/codegen/umbral-analogico.ts"))
const { cadena, texto } = await import(join(REPO, "opencode/codegen/emision.ts"))
const { porQueNoHayPrograma } = await import(join(REPO, "opencode/codegen/por-que-no-hay-programa.ts"))
const { estructuraParaVista } = await import(join(REPO, "opencode/vista-fisica/programa-para-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { ordinalPorTipo } = await import(join(REPO, "opencode/nucleo/id.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const POTE = "potenciometro"
const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })
/** 64 conversiones de 0 a 4095: la suma más grande. */
const TOTAL = 64 * 4095

/** Revisión de PRUEBA para el potenciómetro en `placas`, encima del anexo real. No está firmada por nadie. */
const conRevisionDePrueba = (...placas) => ({
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: [...REVISIONES_DEL_ANEXO.componentes, ...placas.map((placa) => ({ tipo: POTE, placa, revisadoPor: "revisión de prueba del test codegen-analogica", evidencia: "inyectada en el test, no firmada" }))],
})
const REVISIONES = conRevisionDePrueba(ESP32)

/** Un catálogo con piezas o placas cambiadas (misma versión: sólo cambia el hash). */
const conocimientoCon = ({ componentes = COMPONENTES_CATALOGO_MINIMO, placas = PLACAS_CATALOGO_MINIMO } = {}) =>
  crearConocimiento(construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes, placas, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex))

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops, conocimiento = K) {
  let p = crearProyecto({ catalogoVersion: conocimiento.catalogo.version, catalogoHash: conocimiento.catalogo.hash, generadorId: () => "proyecto-analogica", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, conocimiento.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
/** Placa + pote (cmp-0, cursor en `pin`) + LED (cmp-1, `pinLed`) con su resistencia (cmp-2) + «mientras la posición sea <comparador> <valor> %, encender» (beh-4). */
const poteYLed = ({ placa = ESP32, pin = "GPIO34", pinLed = "GPIO4", comparador = ">", valor = 50 } = {}) => [
  ["SetPlaca", { placa }],
  ["AgregarComponente", { tipo: POTE }],
  ["AgregarComponente", { tipo: "led" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin }],
  ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: pinLed }],
  ["Conectar", { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } }],
  ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "posicion", comparador, umbral: PCT(valor) }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
]
const generar = (opciones = {}, conocimiento = K, generacion = { revisiones: REVISIONES }) => generarPrograma(proyecto(poteYLed(opciones), conocimiento), conocimiento, generacion)
const generarOk = (...args) => {
  const r = generar(...args)
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  return r
}
const mainDe = (...args) => generarOk(...args).archivos["src/main.cpp"]
/** La comparación que emite el programa: `[operador, límite]`. */
const comparacionDe = (cpp) => {
  const m = /^  const bool beh_4 = cmp_0_posicion (>=|<=) (\d+);$/m.exec(cpp)
  assert.ok(m, `sin comparación entera:\n${cpp}`)
  return [m[1], Number(m[2])]
}

// ════════════════════════════════════════════════════════════════════════════════════
// Una placa de mentira: traduce a JS el C++ que genera el backend y lo corre
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * Mismo arnés que `codegen-nivel`, con lo que usa un programa analógico. `analogRead` devuelve lo
 * que diga `placa.conversion(pin, i)` (la i-ésima conversión desde el arranque), el reloj lo mueve
 * el test, y cada `Serial.print`/`println` se junta en renglones. La división entera de C++ se
 * traduce a propósito: en JS `/` da decimales.
 */
function ejecutar(mainCpp) {
  const js = mainCpp
    .split("\n")
    .filter((linea) => !linea.trimStart().startsWith("//") && !linea.startsWith("#include"))
    .map((linea) => linea.replace(/\s*\/\/.*$/, ""))
    .join("\n")
    .replace(/static const uint(?:8|16|32)_t /g, "const ")
    .replace(/static uint32_t (\w+) = /g, "let $1 = ")
    .replace(/static (?:void|uint32_t|float) (\w+)\(([^)]*)\) \{/g, (_, nombre, parametros) => `function ${nombre}(${parametros.replace(/\b(?:u?int(?:8|16|32|64)_t|bool) /g, "")}) {`)
    .replace(/\buint32_t suma = /g, "let suma = ")
    .replace(/for \((?:uint16_t|int32_t) /g, "for (let ")
    .replace(/void (setup|loop)\(\)/g, "function $1()")
    .replace(/const (?:float|bool|uint32_t|int64_t) /g, "const ")
    .replace(/\bint64_t (\w+) = /g, "let $1 = ")
    .replace(/\(int32_t\)/g, "")
    .replace(/\b(\d+)LL\b/g, "$1")
    // Corte 4: toda división del programa es entera (los enteros del ejemplo entran exactos en un double).
    .replace(/(\w+) \/= (\w+)/g, "$1 = Math.trunc($1 / $2)")
    .replace(/(\w+) \/ (\w+)/g, "Math.trunc($1 / $2)")
  const placa = { ahora: 0, conversiones: 0, conversion: () => 0, salidas: new Map(), llamadas: [], renglones: [], renglon: "" }
  const hw = {
    HIGH: 1,
    LOW: 0,
    OUTPUT: "OUTPUT",
    ADC_11db: "ADC_11db",
    pinMode: (pin, modo) => placa.llamadas.push(["pinMode", pin, modo]),
    digitalWrite: (pin, nivel) => placa.salidas.set(pin, nivel),
    millis: () => placa.ahora,
    analogRead: (pin) => placa.conversion(pin, placa.conversiones++),
    analogReadResolution: (bits) => placa.llamadas.push(["analogReadResolution", bits]),
    analogSetPinAttenuation: (pin, atenuacion) => placa.llamadas.push(["analogSetPinAttenuation", pin, atenuacion]),
    Serial: {
      begin: (baudios) => placa.llamadas.push(["Serial.begin", baudios]),
      print: (x) => (placa.renglon += String(x)),
      println: (x) => {
        placa.renglones.push(placa.renglon + String(x))
        placa.renglon = ""
      },
    },
  }
  const nombres = Object.keys(hw)
  const programa = new Function("hw", `const { ${nombres.join(", ")} } = hw;\n${js}\nreturn { setup, loop };`)(hw)
  return { ...programa, placa }
}

// ════════════════════════════════════════════════════════════════════════════════════
// El dato y el driver
// ════════════════════════════════════════════════════════════════════════════════════

test("DAT-1 el conversor es dato de la placa, fuera del hash: el ESP32 declara uno, el UNO ninguno, y el catálogo sigue siendo el fijado", () => {
  assert.deepEqual(K.placa(ESP32).backends.platformio.conversores, ["adc-esp-arduino-2"])
  assert.equal(K.placa(UNO).backends.platformio.conversores, undefined)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash, "el corte 2 no cambia la identidad del catálogo")
  const sinConversor = conocimientoCon({ placas: PLACAS_CATALOGO_MINIMO.map((p) => ({ ...p, backends: { ...p.backends, platformio: { ...p.backends.platformio, conversores: undefined } } })) })
  assert.equal(sinConversor.catalogo.hash, K.catalogo.hash, "`conversores` no entra al hash, igual que `temporizadores`")
})

test("DAT-2 el driver del conversor, fijado línea por línea: 64 muestras, la atenuación de 11 dB y la resolución que le pasa el programa", () => {
  assert.equal(BACKENDS_DE_CONVERSOR.length, 1)
  const [b] = BACKENDS_DE_CONVERSOR
  assert.deepEqual({ conversor: b.conversor, muestras: b.muestras, terminal: { ...b.terminal }, iniciar: b.iniciar, preparar: b.preparar, sumar: b.sumar }, {
    conversor: "adc-esp-arduino-2",
    muestras: 64,
    terminal: { electrica: "analogica", direccion: "entrada" },
    iniciar: "conversor_iniciar",
    preparar: "conversor_preparar",
    sumar: "conversor_sumar",
  })
  assert.deepEqual([...b.driver], [
    "// Conversor analogico (core Arduino 2.0 de Espressif): cada medicion es la SUMA de varias",
    "// conversiones seguidas, para bajar el ruido. El programa compara esa suma. Sin libreria.",
    "static void conversor_iniciar(uint8_t bits) {",
    "  analogReadResolution(bits);",
    "}",
    "",
    "static void conversor_preparar(uint8_t pin) {",
    "  analogSetPinAttenuation(pin, ADC_11db);",
    "}",
    "",
    "static uint32_t conversor_sumar(uint8_t pin, uint16_t muestras) {",
    "  uint32_t suma = 0;",
    "  for (uint16_t i = 0; i < muestras; i++) {",
    "    suma += analogRead(pin);",
    "  }",
    "  return suma;",
    "}",
  ])
  // La suma más grande entra en el `uint32_t` del driver.
  assert.ok(b.muestras * K.placa(ESP32).adcMax <= 2 ** 32 - 1)
})

test("DAT-3 los bits salen del tope: 4095 da 12, 1023 da 10; un tope que no es potencia de dos menos uno no tiene resolución", () => {
  assert.equal(bitsDelTope(4095), 12)
  assert.equal(bitsDelTope(1023), 10)
  assert.equal(bitsDelTope(1), 1)
  assert.equal(bitsDelTope(65535), 16)
  for (const raro of [0, -1, 4000, 4096, 131071, 1.5, Number.NaN]) assert.equal(bitsDelTope(raro), undefined, String(raro))
})

// ════════════════════════════════════════════════════════════════════════════════════
// El programa de ejemplo
// ════════════════════════════════════════════════════════════════════════════════════

test("PRG-1 el programa de ejemplo (pote en GPIO34, LED en GPIO4, «posición mayor a 50 %»), tal cual, y su .ini con los baudios del monitor", () => {
  const r = generarOk()
  assert.equal(
    r.archivos["platformio.ini"],
    [
      "; Generado por Tecnia Bot (codegen) desde el registro de placas. No editar: se regenera desde el proyecto.",
      "",
      "[env:esp32-devkit-v1]",
      "platform = espressif32@6.12.0",
      "board = esp32dev",
      "framework = arduino",
      "monitor_speed = 9600",
      "",
    ].join("\n"),
  )
  assert.equal(
    r.archivos["src/main.cpp"].replace(K.catalogo.hash, "<catalogo>"),
    [
      "// Generado por Tecnia Bot (codegen) desde la IR del proyecto. No editar: se regenera desde el proyecto.",
      "// proyecto: proyecto-analogica | revision: 0 | catalogo: <catalogo> | placa: esp32-devkit-v1",
      "//",
      "// Reglas de nivel: mientras la condicion vale, el actuador esta en el estado objetivo; si no, en su reposo.",
      "//   beh-4: cmp-0.posicion > 50 porcentaje -> cmp-1 encender (reposo: apagar)",
      "// Lecturas analogicas: cada medicion es la suma de 64 conversiones y la regla compara esa suma, sin decimales.",
      "// Una vez por segundo, cada medicion sale por el puerto serie (monitor a 9600 baudios).",
      "",
      "#include <Arduino.h>",
      "",
      "static const uint8_t PIN_CMP_0_SENAL = 34;  // cmp-0 (potenciometro).senal -> GPIO34",
      "static const uint8_t PIN_CMP_1_ANODO = 4;  // cmp-1 (led).anodo -> GPIO4",
      "",
      "// Conversor adc-esp-arduino-2: de 0 a 4095 (12 bits), 64 conversiones por medicion.",
      "static const uint8_t CONVERSOR_BITS = 12;",
      "static const uint16_t CONVERSOR_TOPE = 4095;",
      "static const uint16_t CONVERSOR_MUESTRAS = 64;",
      "static const uint32_t IMPRESION_MS = 1000;",
      "static uint32_t ultima_impresion = 0;",
      "",
      ...BACKENDS_DE_CONVERSOR[0].driver,
      "",
      "// Imprime numerador / divisor, que es el valor por paso (10, 100 o 1000), con coma decimal.",
      "// Redondea para el mismo lado que la regla: asi el numero del monitor cruza el umbral",
      "// en la misma lectura en que la regla cambia.",
      "static void imprimir_valor(int64_t numerador, int64_t divisor, bool hacia_arriba, int32_t paso) {",
      "  int64_t valor = numerador / divisor;",
      "  const int64_t resto = numerador % divisor;",
      "  if (hacia_arriba && resto > 0) valor += 1;",
      "  if (!hacia_arriba && resto < 0) valor -= 1;",
      "  if (valor < 0) {",
      '    Serial.print("-");',
      "    valor = -valor;",
      "  }",
      "  Serial.print((int32_t)(valor / paso));",
      '  Serial.print(",");',
      "  for (int32_t cifra = paso / 10; cifra > 0; cifra /= 10) Serial.print((int32_t)((valor / cifra) % 10));",
      "}",
      "",
      "void setup() {",
      "  Serial.begin(9600);  // para ver cada medicion en el monitor serie",
      "  conversor_iniciar(CONVERSOR_BITS);",
      "  conversor_preparar(PIN_CMP_0_SENAL);",
      "  pinMode(PIN_CMP_1_ANODO, OUTPUT);",
      "  digitalWrite(PIN_CMP_1_ANODO, LOW);  // cmp-1 arranca en reposo (apagar)",
      "}",
      "",
      "void loop() {",
      "  const uint32_t ahora = millis();",
      "  const uint32_t cmp_0_posicion = conversor_sumar(PIN_CMP_0_SENAL, CONVERSOR_MUESTRAS);",
      "  if (ahora - ultima_impresion >= IMPRESION_MS) {",
      "    ultima_impresion = ahora;",
      // Corte 4: 25 × suma / 6552 es la suma × 1000 / 262 080, el porcentaje en décimos.
      '    Serial.print("Potenciometro: posicion ");',
      "    imprimir_valor(25LL * cmp_0_posicion + 0LL, 6552LL, true, 10);",
      '    Serial.print(" % (lectura ");',
      "    Serial.print(cmp_0_posicion / CONVERSOR_MUESTRAS);",
      '    Serial.print(" de ");',
      "    Serial.print(CONVERSOR_TOPE);",
      '    Serial.println(")");',
      "  }",
      "",
      "  // beh-4 -> cmp-1",
      "  // beh-4: posicion > 50 porcentaje -> la suma de 64 lecturas >= 131041 (50 porcentaje cae en la lectura 2047,5 de 4095)",
      "  const bool beh_4 = cmp_0_posicion >= 131041;",
      "  digitalWrite(PIN_CMP_1_ANODO, beh_4 ? HIGH : LOW);",
      "}",
      "",
    ].join("\n"),
  )
  assert.doesNotMatch(r.archivos["src/main.cpp"], /delay\(|float/, "sin espera que bloquee y sin decimales: compara enteros")
})

test("PRG-2 el mapa: el cursor es un paso «medicion» de al iniciar, que la ventana dice en palabras (texto PROPUESTO)", () => {
  const r = generarOk()
  assert.deepEqual(r.mapa.alIniciar.pasos.map((p) => [p.papel, p.componente, p.pin]), [["medicion", "cmp-0", "GPIO34"], ["salida", "cmp-1", "GPIO4"]])
  const l = r.archivos["src/main.cpp"].split("\n")
  const [paso] = r.mapa.alIniciar.pasos
  assert.equal(l[paso.lineas.desde - 1], "  conversor_preparar(PIN_CMP_0_SENAL);")
  const [regla] = r.mapa.reglas
  // El tramo de la regla arranca en su comentario, como en las demás, e incluye la explicación del umbral.
  assert.deepEqual(l.slice(regla.lineas.desde - 1, regla.lineas.hasta), [
    "  // beh-4 -> cmp-1",
    "  // beh-4: posicion > 50 porcentaje -> la suma de 64 lecturas >= 131041 (50 porcentaje cae en la lectura 2047,5 de 4095)",
    "  const bool beh_4 = cmp_0_posicion >= 131041;",
    "  digitalWrite(PIN_CMP_1_ANODO, beh_4 ? HIGH : LOW);",
  ])
  const estructura = estructuraParaVista(r.mapa, (id) => ({ "cmp-0": "Potenciómetro", "cmp-1": "LED" })[id], r.archivos["src/main.cpp"])
  assert.equal(estructura.alIniciar.pasos[0].texto, "Potenciómetro en GPIO34: entrada, para medir su tensión")
})

// ════════════════════════════════════════════════════════════════════════════════════
// El umbral, en enteros
// ════════════════════════════════════════════════════════════════════════════════════

test("UMB-1 el umbral en la suma, en los bordes: 0 %, 100 %, 50 %, 30 % y los que caen en ,5 (cuentas hechas a mano)", () => {
  // [comparador, %, operador, límite]. 1 % de la suma es 2620,8; «mayor» excluye la suma que es
  // EXACTO el umbral, «mayor o igual» la incluye.
  const casos = [
    [">", 30, ">=", 78625], // 30 % de 262 080 es 78 624 exacto: «mayor» empieza en la siguiente
    [">=", 30, ">=", 78624],
    ["<", 30, "<=", 78623],
    ["<=", 30, "<=", 78624],
    [">", 50, ">=", 131041], // 131 040 exacto; por lectura, 2047,5
    [">=", 50, ">=", 131040],
    ["<", 50, "<=", 131039],
    ["<=", 50, "<=", 131040],
    [">", 0, ">=", 1],
    ["<=", 0, "<=", 0],
    [">=", 100, ">=", TOTAL],
    ["<", 100, "<=", TOTAL - 1],
    [">", 0.5, ">=", 1311], // 1310,4
    [">", 12.5, ">=", 32761], // 32 760 exacto
    [">", 30.5, ">=", 79935], // 79 934,4
    ["<", 30.5, "<=", 79934],
    [">", 33.3, ">=", 87273], // 87 272,64: 33,3 no es exacto en binario, y la cuenta es exacta igual
  ]
  for (const [comparador, valor, operador, limite] of casos) assert.deepEqual(comparacionDe(mainDe({ comparador, valor })), [operador, limite], `${comparador} ${valor}`)
})

test("UMB-2 el comentario explica el umbral convertido como lo propone el diseño: 30 % cae en la lectura 1228,5 y el LED se enciende desde la suma 78625", () => {
  const cpp = mainDe({ valor: 30 })
  assert.match(cpp, /^  \/\/ beh-4: posicion > 30 porcentaje -> la suma de 64 lecturas >= 78625 \(30 porcentaje cae en la lectura 1228,5 de 4095\)$/m)
  assert.match(mainDe({ comparador: "<", valor: 0.5 }), /\(0\.5 porcentaje cae en la lectura 20,475 de 4095\)$/m)
  // Un umbral que no cae en un número corto se muestra redondeado y lo dice.
  assert.match(mainDe({ valor: 100 / 3 }), /cae en la lectura aprox\. 1365 de 4095\)$/m)
})

test("EQV-1 equivalencia exhaustiva: para CADA suma de 0 a 262080 y cada comparador, la línea emitida decide lo mismo que la curva (oráculo en enteros, aparte del generador)", () => {
  // Oráculo: posición(s) = 100·s / 262080. Con el umbral u = p/q (decimal exacto), comparar
  // 100·s·q contra p·262080, todo en enteros de JS (< 2^53): sin la aritmética del generador.
  for (const [p, q] of [[30, 1], [50, 1], [5, 10], [125, 10], [333, 10], [1, 1], [99, 1]]) {
    for (const comparador of [">", ">=", "<", "<="]) {
      const [operador, limite] = comparacionDe(mainDe({ comparador, valor: p / q }))
      const cumple = { ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b }
      for (let s = 0; s <= TOTAL; s++) {
        const curva = cumple[comparador](100 * s * q, p * TOTAL)
        const emitida = cumple[operador](s, limite)
        if (curva !== emitida) assert.fail(`${comparador} ${p / q}: la suma ${s} da ${emitida} en el programa y ${curva} en la curva`)
      }
    }
  }
})

test("DIR-1 el sentido sale del recorrido: con la curva dada vuelta (100 % en la escala 0) «mayor a 30 %» es «suma <= 183455», sin ningún dato de sentido", () => {
  const baja = (c) => (c.id === POTE ? { ...c, capacidades: c.capacidades.map((k) => ({ ...k, lectura: { ...k.lectura, curva: { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(100) }, { escala: 1, valor: PCT(0) }] } } })) } : c)
  const k = conocimientoCon({ componentes: COMPONENTES_CATALOGO_MINIMO.map(baja) })
  // 30 % en la curva que baja es la escala 0,7: 0,7 × 262 080 = 183 456 exacto, que NO es mayor a 30.
  const cpp = mainDe({ comparador: ">", valor: 30 }, k)
  assert.deepEqual(comparacionDe(cpp), ["<=", 183455])
  assert.match(cpp, /\(30 porcentaje cae en la lectura 2866,5 de 4095\)$/m)
  assert.deepEqual(comparacionDe(mainDe({ comparador: "<", valor: 30 }, k)), [">=", 183457])
  for (let s = 0; s <= TOTAL; s++) {
    if (100 * (TOTAL - s) > 30 * TOTAL !== s <= 183455) assert.fail(`la suma ${s}`)
  }
})

test("DIR-2 el recorrido falla cerrado con una curva que no sabe evaluar, y nunca adivina un sentido", () => {
  const rara = { forma: "logaritmica", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(100) }] }
  assert.deepEqual(umbralAnalogico(rara, ">", 50, 4095, 64), { ok: false, causa: "curva" })
  const plana = { forma: "proporcional", puntos: [{ escala: 0.5, valor: PCT(0) }, { escala: 0.5, valor: PCT(100) }] }
  assert.deepEqual(umbralAnalogico(plana, ">", 50, 4095, 64), { ok: false, causa: "curva" })
  // Una recta que sólo cubre el medio de la escala: lo que cumple igual queda pegado a un extremo.
  const medio = { forma: "proporcional", puntos: [{ escala: 0.25, valor: PCT(0) }, { escala: 0.75, valor: PCT(100) }] }
  assert.deepEqual(umbralAnalogico(medio, ">", 50, 4095, 64), { ok: true, operador: ">=", limite: 131041, lecturaDelUmbral: 2047.5, lecturaExacta: true })
  // La misma recta con los puntos en el otro orden (la escala baja de un punto al otro) es la misma
  // curva y da lo mismo. Agregado tras la mutación que ignoraba el signo de (e1 − e0): quedaba verde
  // porque todas las curvas de los tests tenían e0 < e1.
  const alReves = { forma: "proporcional", puntos: [{ escala: 1, valor: PCT(100) }, { escala: 0, valor: PCT(0) }] }
  for (const [c, u] of [[">", 30], ["<", 30], [">=", 50], ["<=", 0.5]]) {
    const directa = umbralAnalogico({ forma: "proporcional", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(100) }] }, c, u, 4095, 64)
    assert.deepEqual(umbralAnalogico(alReves, c, u, 4095, 64), directa, `${c} ${u}`)
  }
})

// Agregado tras la mutación que pasaba el umbral por `float` (Math.fround): quedó VERDE porque con
// 64 × 4095 (y con 64 × 1023) todo umbral que cae justo en una suma es un decimal con denominador
// potencia de dos, que `float` representa exacto. Con una curva de 0 a 0,9 % y 9 cuentas, la suma 3
// es EXACTO 0,3 %, que ni `double` (0,1 × 3 = 0,30000000000000004) ni `float` representan: ahí
// sólo la cuenta exacta decide bien.
test("DIR-3 la frontera es exacta aunque el umbral no sea representable en binario: 0,3 % en la suma 3 de una curva de 0 a 0,9 %", () => {
  const corta = { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(0.9) }] }
  assert.deepEqual(umbralAnalogico(corta, ">=", 0.3, 9, 1), { ok: true, operador: ">=", limite: 3, lecturaDelUmbral: 3, lecturaExacta: true })
  assert.deepEqual(umbralAnalogico(corta, ">", 0.3, 9, 1), { ok: true, operador: ">=", limite: 4, lecturaDelUmbral: 3, lecturaExacta: true })
  assert.deepEqual(umbralAnalogico(corta, "<=", 0.3, 9, 1), { ok: true, operador: "<=", limite: 3, lecturaDelUmbral: 3, lecturaExacta: true })
  assert.deepEqual(umbralAnalogico(corta, "<", 0.3, 9, 1), { ok: true, operador: "<=", limite: 2, lecturaDelUmbral: 3, lecturaExacta: true })
})

test("INA-1 un umbral que el conversor nunca alcanza, o que alcanza siempre, no genera: CODEGEN_UMBRAL_INALCANZABLE, y el alumno lee entre qué valores elegir (texto PROPUESTO)", () => {
  for (const [comparador, valor, cumplen] of [[">", 100, "ninguna"], ["<", 0, "ninguna"], [">=", 0, "todas"], ["<=", 100, "todas"]]) {
    const p = proyecto(poteYLed({ comparador, valor }))
    const r = generarPrograma(p, K, { revisiones: REVISIONES })
    assert.equal(r.ok, false, `${comparador} ${valor}`)
    assert.equal("archivos" in r, false)
    assert.deepEqual(r.error, {
      codigo: "CODEGEN_UMBRAL_INALCANZABLE",
      datos: { comportamiento: "beh-4", componente: "cmp-0", tipo: POTE, capacidad: "posicion", comparador, umbral: valor, unidad: "porcentaje", cumplen, valorEnCero: 0, valorEnTope: 100 },
    })
    const texto = porQueNoHayPrograma(r.error, { proyecto: p, conocimiento: K })
    assert.equal(
      texto,
      `Todavía no hay programa: con esta placa, «Potenciómetro» mide entre 0 % y 100 %, y con ese número ${cumplen === "ninguna" ? "la regla no se cumpliría nunca" : "la regla se cumpliría siempre, sin importar lo que mida"}. Elegí un umbral entre esos dos valores. El montaje y las reglas siguen valiendo.`,
    )
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// La resolución
// ════════════════════════════════════════════════════════════════════════════════════

test("RES-1 la resolución sale de adcMax: con un tope de 1023 el programa pide 10 bits y el umbral se recalcula sobre 64 × 1023; con un tope raro no genera", () => {
  const conTope = (adcMax) => conocimientoCon({ placas: PLACAS_CATALOGO_MINIMO.map((p) => (p.id === ESP32 ? { ...p, adcMax } : p)) })
  const k = conTope(1023)
  const cpp = mainDe({}, k)
  assert.match(cpp, /^static const uint8_t CONVERSOR_BITS = 10;$/m)
  assert.match(cpp, /^static const uint16_t CONVERSOR_TOPE = 1023;$/m)
  // 50 % de 64 × 1023 = 32 736 exacto.
  assert.deepEqual(comparacionDe(cpp), [">=", 32737])
  const raro = conTope(4000)
  const r = generarPrograma(proyecto(poteYLed(), raro), raro, { revisiones: REVISIONES })
  assert.equal(r.ok, false)
  assert.deepEqual(r.error, {
    codigo: "CODEGEN_LECTURA_INCOHERENTE",
    datos: { comportamiento: "beh-4", componente: "cmp-0", tipo: POTE, capacidad: "posicion", mecanismo: "analogica", placa: ESP32, causa: "conversor", conversor: "adc-esp-arduino-2", tope: 4000, muestras: 64 },
  })
})

test("RES-2 un backend con más muestras de las que entran en el uint16_t del driver no genera (y con eso la suma ya entra en 32 bits)", () => {
  const demasiadas = [{ ...BACKENDS_DE_CONVERSOR[0], muestras: 2 ** 20 }]
  const r = generar({}, K, { revisiones: REVISIONES, conversores: demasiadas })
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_LECTURA_INCOHERENTE")
  assert.equal(r.error.datos.causa, "conversor")
  // Y con otro número de muestras, el programa usa ESE número en las dos puntas (la constante y el umbral).
  const ocho = generarOk({}, K, { revisiones: REVISIONES, conversores: [{ ...BACKENDS_DE_CONVERSOR[0], muestras: 8 }] }).archivos["src/main.cpp"]
  assert.match(ocho, /^static const uint16_t CONVERSOR_MUESTRAS = 8;$/m)
  assert.deepEqual(comparacionDe(ocho), [">=", 16381]) // 50 % de 8 × 4095 = 16 380 exacto
})

// ════════════════════════════════════════════════════════════════════════════════════
// El programa, corrido
// ════════════════════════════════════════════════════════════════════════════════════

test("SIM-1 al arrancar: el puerto serie a 9600, la resolución de 12 bits y la atenuación de 11 dB en el pin del cursor; el LED arranca apagado", () => {
  const prog = ejecutar(mainDe())
  prog.setup()
  assert.deepEqual(prog.placa.llamadas, [["Serial.begin", 9600], ["analogReadResolution", 12], ["analogSetPinAttenuation", 34, "ADC_11db"], ["pinMode", 4, "OUTPUT"]])
  assert.equal(prog.placa.salidas.get(4), 0)
})

test("SIM-2 la regla decide sobre la SUMA de 64 conversiones, en el borde exacto: 131040 no enciende, 131041 sí", () => {
  const prog = ejecutar(mainDe())
  prog.setup()
  // 32 conversiones de 2047 y 32 de 2048 suman 131 040: EXACTO el 50 %, que no es «mayor a 50».
  prog.placa.conversion = (_pin, i) => (i % 64 < 32 ? 2047 : 2048)
  prog.loop()
  assert.equal(prog.placa.salidas.get(4), 0, "131040 es el 50 % justo")
  // Una conversión más en 2048 (y una menos en 2047): 131 041.
  prog.placa.conversion = (_pin, i) => (i % 64 < 31 ? 2047 : 2048)
  prog.loop()
  assert.equal(prog.placa.salidas.get(4), 1, "131041 ya es más del 50 %")
  assert.equal(prog.placa.conversiones, 128, "cada vuelta del loop lee 64 conversiones")
  // Una conversión suelta alta no alcanza: lo que decide es el promedio.
  prog.placa.conversion = (_pin, i) => (i % 64 === 0 ? 4095 : 2000)
  prog.loop()
  assert.equal(prog.placa.salidas.get(4), 0)
})

test("SIM-3 imprime cada medición una vez por segundo, sin bloquear: nada antes del segundo, una vez en cada segundo, y el loop sigue decidiendo entre medio", () => {
  const prog = ejecutar(mainDe())
  prog.setup()
  prog.placa.conversion = () => 1228
  const vueltaEn = (ms) => {
    prog.placa.ahora = ms
    prog.loop()
  }
  vueltaEn(0)
  vueltaEn(999)
  assert.deepEqual(prog.placa.renglones, [], "antes del primer segundo no imprime")
  vueltaEn(1000)
  // 78 592 / 262 080 = 29,987… %: hacia arriba, 30,0 (y la regla «> 50 %» no se cumple).
  assert.deepEqual(prog.placa.renglones, ["Potenciometro: posicion 30,0 % (lectura 1228 de 4095)"])
  vueltaEn(1500)
  prog.placa.conversion = () => 3000
  vueltaEn(1999)
  assert.equal(prog.placa.renglones.length, 1, "no imprime de nuevo antes de otro segundo")
  assert.equal(prog.placa.salidas.get(4), 1, "pero la regla sí se evaluó entre medio")
  vueltaEn(2000)
  assert.deepEqual(prog.placa.renglones.at(-1), "Potenciometro: posicion 73,3 % (lectura 3000 de 4095)") // 73,26… hacia arriba
  // El reloj de 32 bits da la vuelta: la resta sin signo sigue contando bien en la placa. En JS no
  // hay desborde, así que esto sólo se fija como texto: la cuenta es `ahora - ultima_impresion`.
  assert.match(mainDe(), /^  if \(ahora - ultima_impresion >= IMPRESION_MS\) \{$/m)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Lo que ve el alumno en el monitor (corte 4, D5)
// ════════════════════════════════════════════════════════════════════════════════════

/** Una placa que entrega una suma dada: `r` conversiones de q + 1 y el resto de q, con s = muestras·q + r. */
const conSuma = (s, muestras = 64) => (_pin, i) => Math.floor(s / muestras) + (i % muestras < s % muestras ? 1 : 0)
/** Corre una vuelta del loop con la suma `s`, un segundo después de la anterior: lo impreso y el LED. */
function medir(prog, s, muestras = 64) {
  prog.placa.conversion = conSuma(s, muestras)
  prog.placa.ahora += 1000
  prog.loop()
  return [prog.placa.renglones.at(-1), prog.placa.salidas.get(4)]
}
const CUMPLE = { ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b }

test("MON-1 en el borde: si el monitor dice 50,0 %, la regla de 50 % está justo en el borde, para los cuatro comparadores", () => {
  // `>` y `<=` redondean hacia arriba: 131 041 es 50,0004 % y se muestra 50,1 (ahí la regla `>` ya cambió).
  // `>=` y `<` hacia abajo: 131 039 es 49,9996 % y se muestra 49,9 (ahí la regla `>=` todavía no se cumple).
  // Con el redondeo al revés, el monitor diría 50,0 con el LED ya prendido: el umbral elegido a ciegas otra vez.
  const casos = [
    [">", [[131040, "50,0", 0], [131041, "50,1", 1]]],
    ["<=", [[131040, "50,0", 1], [131041, "50,1", 0]]],
    [">=", [[131039, "49,9", 0], [131040, "50,0", 1]]],
    ["<", [[131039, "49,9", 1], [131040, "50,0", 0]]],
  ]
  for (const [comparador, medidas] of casos) {
    const prog = ejecutar(mainDe({ comparador }))
    prog.setup()
    for (const [s, numero, led] of medidas) {
      assert.deepEqual(medir(prog, s), [`Potenciometro: posicion ${numero} % (lectura ${Math.floor(s / 64)} de 4095)`, led], `${comparador} 50 con la suma ${s}`)
    }
  }
})

test("MON-2 para CADA suma posible, el número del monitor comparado con el umbral dice lo mismo que el LED (curvas que suben, que bajan y con negativos)", () => {
  // Con 1 muestra hay 4096 sumas: se recorren todas, con el programa corrido. El oráculo lee el
  // número que imprime el programa, no lo recalcula: si el monitor y la regla no cruzan el umbral
  // en la misma suma, alguna de estas comparaciones da distinto.
  const unaMuestra = { revisiones: REVISIONES, conversores: [{ ...BACKENDS_DE_CONVERSOR[0], muestras: 1 }] }
  const conCurva = (desde, hasta) =>
    conocimientoCon({ componentes: COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === POTE ? { ...c, capacidades: c.capacidades.map((k) => ({ ...k, lectura: { ...k.lectura, curva: { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(desde) }, { escala: 1, valor: PCT(hasta) }] } } })) } : c)) })
  const curvas = [
    ["sube", K, [50, 30, 0.3, 12.25, 99.9]],
    ["baja", conCurva(100, 0), [50, 30, 12.25]],
    ["negativos", conCurva(-50, 50), [0, -10.5, 12.25]],
  ]
  let medidas = 0
  for (const [nombre, k, umbrales] of curvas) {
    for (const comparador of Object.keys(CUMPLE)) {
      for (const valor of umbrales) {
        const r = generar({ comparador, valor }, k, unaMuestra)
        if (!r.ok) assert.fail(`${nombre} ${comparador} ${valor}: ${JSON.stringify(r.error)}`)
        const prog = ejecutar(r.archivos["src/main.cpp"])
        prog.setup()
        const decimales = Math.max(1, (String(valor).split(".")[1] ?? "").length)
        for (let s = 0; s <= 4095; s++) {
          const [renglon, led] = medir(prog, s, 1)
          const m = /^Potenciometro: posicion (-?\d+),(\d+) % \(lectura (\d+) de 4095\)$/.exec(renglon)
          assert.ok(m, `${nombre}: renglón inesperado ${renglon}`)
          assert.equal(m[2].length, decimales, `${nombre} ${valor}: los decimales del umbral`)
          const mostrado = Number(`${m[1]}.${m[2]}`)
          if (CUMPLE[comparador](mostrado, valor) !== (led === 1)) assert.fail(`${nombre} ${comparador} ${valor}: la suma ${s} muestra ${mostrado} y el LED está en ${led}`)
          medidas++
        }
      }
    }
  }
  assert.equal(medidas, 4096 * 4 * 11)
})

test("MON-3 el nombre es el de la vista: el segundo potenciómetro sale «Potenciometro 2», en el orden del proyecto", () => {
  const ops = [
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo: POTE }],
    ["AgregarComponente", { tipo: POTE }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO35" }],
    ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: "GPIO34" }],
    ["AsignarPin", { componente: "cmp-2", terminal: "anodo", pin: "GPIO4" }],
    ["AsignarPin", { componente: "cmp-4", terminal: "anodo", pin: "GPIO5" }],
    ["Conectar", { desde: { componente: "cmp-3", terminal: "a" }, hasta: { componente: "cmp-2", terminal: "anodo" } }],
    ["Conectar", { desde: { componente: "cmp-5", terminal: "a" }, hasta: { componente: "cmp-4", terminal: "anodo" } }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-1", capacidad: "posicion", comparador: ">", umbral: PCT(50) }, entonces: { actuador: "cmp-2", accion: "encender" } } }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "posicion", comparador: "<", umbral: PCT(20) }, entonces: { actuador: "cmp-4", accion: "encender" } } }],
  ]
  const r = generarPrograma(proyecto(ops), K, { revisiones: REVISIONES })
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  const impresiones = r.archivos["src/main.cpp"].split("\n").filter((l) => /^    (Serial\.print\("Pot|imprimir_valor)/.test(l))
  assert.deepEqual(impresiones, [
    '    Serial.print("Potenciometro: posicion ");',
    "    imprimir_valor(25LL * cmp_0_posicion + 0LL, 6552LL, false, 10);",
    '    Serial.print("Potenciometro 2: posicion ");',
    "    imprimir_valor(25LL * cmp_1_posicion + 0LL, 6552LL, true, 10);",
  ])
  // La regla es una sola, en `nucleo/id.ts`, y la usa también la vista física (F-09): lo que no está, 0.
  const piezas = [{ id: "cmp-0", tipo: "a" }, { id: "cmp-1", tipo: "b" }, { id: "cmp-2", tipo: "a" }]
  assert.deepEqual(["cmp-0", "cmp-1", "cmp-2", "cmp-9"].map((id) => ordinalPorTipo(piezas, id)), [1, 1, 2, 0])
})

test("MON-4 un valor que el programa no puede calcular sin perder nada no se imprime: queda sólo la lectura, y la función no se escribe", () => {
  // 10^12 % a fondo de escala: en décimos no entra en 31 bits. Un número mal calculado sería peor que ninguno.
  const enorme = conocimientoCon({ componentes: COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === POTE ? { ...c, capacidades: c.capacidades.map((k) => ({ ...k, lectura: { ...k.lectura, curva: { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(1e12) }] } } })) } : c)) })
  const cpp = mainDe({}, enorme)
  assert.doesNotMatch(cpp, /imprimir_valor/)
  const prog = ejecutar(cpp)
  prog.setup()
  assert.deepEqual(medir(prog, 64 * 1228), ["Potenciometro: posicion (lectura 1228 de 4095)", 1]) // con esta curva, 1228 ya es mucho más del 50 %
  // Y el borde exacto de lo que entra: 2^31 − 1 décimos es lo más grande que se muestra.
  assert.equal(valorParaMostrar({ forma: "proporcional", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(214748364.6) }] }, 1, 1, 1)?.paso, 10)
  assert.equal(valorParaMostrar({ forma: "proporcional", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(214748364.7) }] }, 1, 1, 1), undefined)
})

test("MON-5 el redondeo y los decimales salen de las reglas: dos grupos mezclados redondean hacia abajo, y a lo sumo 3 decimales", () => {
  const llamada = (cpp) => /^    imprimir_valor\((.*)\);$/m.exec(cpp)?.[1]
  assert.equal(llamada(mainDe({ comparador: ">=", valor: 12.25 })), "125LL * cmp_0_posicion + 0LL, 3276LL, false, 100")
  assert.equal(llamada(mainDe({ comparador: "<=", valor: 0.0001 })), "625LL * cmp_0_posicion + 0LL, 1638LL, true, 1000")
  const ops = [...poteYLed(), ["AgregarComponente", { tipo: "led" }], ["AgregarComponente", { tipo: "resistencia" }], ["AsignarPin", { componente: "cmp-5", terminal: "anodo", pin: "GPIO5" }], ["Conectar", { desde: { componente: "cmp-6", terminal: "a" }, hasta: { componente: "cmp-5", terminal: "anodo" } }], ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "posicion", comparador: ">=", umbral: PCT(30) }, entonces: { actuador: "cmp-5", accion: "encender" } } }]]
  const r = generarPrograma(proyecto(ops), K, { revisiones: REVISIONES })
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  assert.equal(llamada(r.archivos["src/main.cpp"]), "25LL * cmp_0_posicion + 0LL, 6552LL, false, 10")
})

test("MON-6 los textos de la pedagogía, pasados a ASCII: sin acentos ni eñe, y lo que no se puede pasar sale como el id", () => {
  assert.equal(paraElMonitor("Potenciómetro", "potenciometro"), "Potenciometro")
  assert.equal(paraElMonitor("posición", "posicion"), "posicion")
  assert.equal(paraElMonitor("Año Ünico", "x"), "Ano Unico")
  assert.equal(paraElMonitor("°C", "celsius"), "celsius")
  assert.equal(paraElMonitor('dice "hola"', "x"), "x")
  assert.equal(paraElMonitor("barra \\ suelta", "x"), "x")
  assert.equal(paraElMonitor("tri??grafo", "x"), "x")
  assert.equal(paraElMonitor("", "x"), "x")
  assert.equal(paraElMonitor(undefined, "x"), "x")
  // Lo que se emite pasa igual por `cadena`, que sigue rechazando lo que no es ASCII visible.
  assert.throws(() => cadena`${texto("Potenciómetro", "x")}`)
  // La etiqueta sale de la pedagogía, no del id. Con «posicion» las dos se escriben igual una vez
  // sin tilde, y la mutación «etiqueta = id» quedaba verde: por eso una capacidad de prueba que se
  // llama «humedad», cuya etiqueta es «humedad relativa».
  const conHumedad = conocimientoCon({ componentes: COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === POTE ? { ...c, capacidades: c.capacidades.map((k) => ({ ...k, id: "humedad" })) } : c)) })
  const ops = poteYLed().map(([tipo, payload]) => (tipo === "SetComportamiento" ? [tipo, { comportamiento: { ...payload.comportamiento, cuando: { ...payload.comportamiento.cuando, capacidad: "humedad" } } }] : [tipo, payload]))
  const r = generarPrograma(proyecto(ops, conHumedad), conHumedad, { revisiones: REVISIONES })
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  assert.match(r.archivos["src/main.cpp"], /^    Serial\.print\("Potenciometro: humedad relativa "\);$/m)
})

test("MON-7 la recta del monitor es la de la curva aunque no arranque en 0, venga al revés o el número tenga exponente", () => {
  // Cada mutación de abajo quedó verde la primera vez (corte 4): con la curva del potenciómetro
  // (de 0 a 1, en orden) el término de e0 vale 0, el divisor ya es positivo y ningún umbral tiene
  // exponente. Por eso estas curvas y números a propósito.
  const curva = (...puntos) => ({ forma: "proporcional", puntos: puntos.map(([escala, valor]) => ({ escala, valor: PCT(valor) })) })
  const mostrar = (v, s) => (v.multiplicador * s + v.sumando) / v.divisor / v.paso
  // De 0,1 a 0,9 de la escala va de 0 a 100: con 10 lecturas de una muestra, la 5 es el 50 % justo.
  for (const c of [curva([0.1, 0], [0.9, 100]), curva([0.9, 100], [0.1, 0])]) {
    const v = valorParaMostrar(c, 10, 1, 1)
    assert.ok(v && v.divisor > 0, "el divisor siempre positivo, aunque los puntos vengan al revés")
    assert.deepEqual([0, 1, 5, 9, 10].map((s) => mostrar(v, s)), [-12.5, 0, 50, 100, 112.5])
  }
  // Una escala con muchos decimales: el valor es chico pero los enteros no entran exactos en JS.
  assert.equal(valorParaMostrar(curva([0, 0], [0.123456789012345, 100]), 4095, 64, 1), undefined)
  // Los decimales de un umbral con exponente (`String(1e-7)` es «1e-7»).
  assert.deepEqual([decimalesDe(1e-7), decimalesDe(2.5e-7), decimalesDe(50), decimalesDe(12.25), decimalesDe(1e21)], [7, 8, 0, 2, 0])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Sin conversor
// ════════════════════════════════════════════════════════════════════════════════════

test("SIN-1 en el UNO (que no declara conversor), aun con revisión, no hay programa: CODEGEN_LECTURA_SIN_BACKEND, y el alumno lee que todavía no se sabe leer la pieza", () => {
  const p = proyecto(poteYLed({ placa: UNO, pin: "A0", pinLed: "D7" }))
  const r = generarPrograma(p, K, { revisiones: conRevisionDePrueba(ESP32, UNO) })
  assert.equal(r.ok, false)
  assert.deepEqual(r.error, { codigo: "CODEGEN_LECTURA_SIN_BACKEND", datos: { comportamiento: "beh-4", componente: "cmp-0", tipo: POTE, capacidad: "posicion", mecanismo: "analogica", placa: UNO } })
  assert.equal(porQueNoHayPrograma(r.error, { proyecto: p, conocimiento: K }), "Todavía no hay programa: esta versión de Tecnia Bot todavía no sabe leer «Potenciómetro» para la regla que la usa. El montaje y las reglas siguen valiendo.")
})

test("SIN-2 en el ESP32 con el registro de conversores vacío, o con uno de otro id, tampoco: el backend se elige por el id que declara la placa", () => {
  for (const conversores of [[], [{ ...BACKENDS_DE_CONVERSOR[0], conversor: "otro-conversor" }]]) {
    const r = generar({}, K, { revisiones: REVISIONES, conversores })
    assert.equal(r.ok, false)
    assert.equal(r.error.codigo, "CODEGEN_LECTURA_SIN_BACKEND")
    assert.equal(r.error.datos.placa, ESP32)
  }
})

// Agregado tras la mutación que dejaba pasar un terminal digital en `resolverLectura`: quedó VERDE
// porque la admisión ya lo frena antes y ningún proyecto llega. Pero la generabilidad y el gate usan
// `resolverLectura` como segunda capa, y se prueba sola, sin la admisión adelante.
test("SIN-3 resolverLectura sola (sin la admisión adelante) falla cerrado con un cursor que no es entrada analógica o una curva que no sabe recorrer", () => {
  const conPote = (cambiar) => conocimientoCon({ componentes: COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === POTE ? cambiar(c) : c)) })
  const leer = (k) => resolverLectura(k, k.tipoComponente(POTE), k.tipoComponente(POTE).capacidades[0])
  const digital = conPote((c) => ({ ...c, terminales: c.terminales.map((t) => (t.id === "senal" ? { ...t, electrica: "digital" } : t)) }))
  assert.deepEqual(leer(digital), { ok: false, falla: { codigo: "CODEGEN_LECTURA_INCOHERENTE", datos: { tipo: POTE, capacidad: "posicion", mecanismo: "analogica", causa: "terminal", terminal: "senal" } } })
  const salida = conPote((c) => ({ ...c, terminales: c.terminales.map((t) => (t.id === "senal" ? { ...t, direccion: "salida" } : t)) }))
  assert.equal(leer(salida).falla.datos.causa, "terminal")
  const rara = conPote((c) => ({ ...c, capacidades: c.capacidades.map((k) => ({ ...k, lectura: { ...k.lectura, curva: { ...k.lectura.curva, forma: "logaritmica" } } })) }))
  assert.deepEqual(leer(rara).falla.datos, { tipo: POTE, capacidad: "posicion", mecanismo: "analogica", causa: "curva", forma: "logaritmica" })
  assert.deepEqual(leer(K), { ok: true, valor: { kind: "analogica", terminal: "senal", curva: K.lecturaDeCapacidad(POTE, "posicion").curva } })
})

test("GNB-1 la generabilidad dice lo mismo que el generador: sin revisión, en ninguna placa; con revisión en las dos, sólo en el ESP32 (el UNO no tiene conversor)", () => {
  const de = (revisiones) => generabilidad(K, { revisiones }).componentes.find((c) => c.tipo === POTE)
  const sin = de(REVISIONES_DEL_ANEXO)
  assert.deepEqual(sin.generableEn, [])
  assert.deepEqual(sin.capacidades, [{ capacidad: "posicion", lectura: { soportada: false, codigo: "CODEGEN_LECTURA_SIN_BACKEND", datos: { tipo: POTE, capacidad: "posicion", mecanismo: "analogica", placa: null }, mecanismo: "analogica", protocolo: null }, generableEn: [] }])
  const con = de(conRevisionDePrueba(ESP32, UNO))
  assert.deepEqual(con.porPlaca.map((a) => [a.placa, a.admitido]), [[ESP32, true], [UNO, true]])
  assert.deepEqual(con.generableEn, [ESP32])
  assert.deepEqual(con.capacidades, [{ capacidad: "posicion", lectura: { soportada: true, codigo: null, datos: null, mecanismo: "analogica", protocolo: null }, generableEn: [ESP32] }])
  // Sólo en el UNO: soportada no, y por qué.
  const soloUno = de(conRevisionDePrueba(UNO))
  assert.deepEqual(soloUno.generableEn, [])
  assert.equal(soloUno.capacidades[0].lectura.codigo, "CODEGEN_LECTURA_SIN_BACKEND")
  assert.equal(soloUno.capacidades[0].lectura.datos.placa, UNO)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Lo que no podía cambiar
// ════════════════════════════════════════════════════════════════════════════════════

// Las huellas se calcularon con `fixtures/programas-de-regresion.mjs` contra una copia del commit
// 62a46e7 (el corte 1, ANTES de tocar el generador), sacada con `git archive`. Con el árbol de este
// corte dieron exactamente lo mismo, una por una.
const HUELLAS_ANTES_DEL_CORTE_2 = Object.freeze({
  "pulsador-led": "3cf13d5a9cb94b3b3bd42585055251fc637919aa87aca6e1a694b9df42f9e6bd",
  "sensor-inclinacion-led": "816767b58d0c943bd0cf2d62562dfbae125833be556c556cc28f8e9f4d35426f",
  "final-de-carrera-led": "037a304d239c31f616ea3e57e672045cc6be81200c87911fe761733738635552",
  "reed-led": "55deee6a267a57afe08034af139fc26e3a08679241cb69a9dc014f19b96517b9",
  "boya-led": "42422be5719cacfbdcd5b44c7e65f2f49d788a005e7f5e11a26506eebd14d454",
  "dht22-led": "3df1bd3d944120db24f2688a1054cdf01a344e095d173f7b85423b36f144c759",
  "dht11-led": "4628075f699de237251ca1e9f6d8194162c47148638619eb870d7465996192af",
  "hcsr04-led": "5e04f1fb6faced23acc0b8783c7da1f01c742b682a5bfa543ab1e81a4d24cd60",
  "pulsador-servo-esp32": "785affd50d69bb9ecd066b5dbaa229152673d5f9bb1ee2e46f3df7c8cec35580",
  "pulsador-servo-uno": "6e285b67fe480a6149f0a8956a9f0c3c42bd0beb3a9a90bbc64521bb354dc53c",
  "hcsr04-servo": "eb69c892a9b4e26e5f7ecf19009fc91dd55226eeef1ff077524e43efc3a3df21",
})

test("REG-1 familia A, pulsador, DHT22, DHT11, ultrasónico y servo (ESP32 y UNO) generan byte a byte el programa y el .ini de antes del corte", async () => {
  assert.deepEqual(await huellasDeRegresion(REPO), HUELLAS_ANTES_DEL_CORTE_2)
})

test("CAD-1 la cadena que se imprime no deja pasar una comilla ni un dato sin codificar: se rechaza el programa, no se escapa", () => {
  assert.equal(cadena`${texto("cmp-0", "id")}.${texto("posicion", "capacidad")}: x`.texto, '"cmp-0.posicion: x"')
  assert.throws(() => cadena`${texto('a"); x("', "capacidad")}`, (e) => e.codigo === "CODEGEN_DATO_NO_EMITIBLE" && e.datos.causa === "comilla-en-cadena")
  assert.throws(() => cadena`${"crudo"}`, (e) => e.codigo === "CODEGEN_DATO_NO_EMITIBLE" && e.datos.causa === "dato-sin-codificar")
  assert.throws(() => cadena(Object.assign(['a"b'], { raw: [""] })), (e) => e.datos.causa === "comilla-en-cadena")
})
