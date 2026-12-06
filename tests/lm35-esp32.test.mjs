// El LM35 suelto (TO-92) en el ESP32: la primera lectura analógica en TENSIÓN absoluta.
//
// POR QUÉ EXISTE ESTE ARCHIVO. El LM35 no es un divisor: entrega 10 mV por grado, una tensión que
// ES la temperatura. Leerlo en la escala del conversor (cuentas de 0 a 4095, como el potenciómetro
// y la LDR) daría un número que depende de cada chip. Decisiones del dueño del 2026-12-05
// (DECISIONES-HUMANAS-2026-12-04.md, última sección; REVISION-LM35-ESP32.md):
//   - D4: milivoltios calibrados (`analogReadMilliVolts`, con la calibración de fábrica del chip).
//   - 2,5 dB de atenuación sólo para el LM35, por lectura; el potenciómetro y la LDR siguen en 11 dB.
//   - 2 kΩ en serie entre la salida del LM35 y el pin: pieza suelta, requisito de la pieza.
//   - Modelos aprobados: TI LM35DZ, CZ y CAZ.
//   - Que el bot avise el margen y recomiende el DHT22 para reglas precisas (no bloquea). Texto del
//     aviso aprobado por el dueño el 2026-12-06: «unos 4 °C», de 24 a 32 °C para una regla de 28 °C.
//     El dibujo `pb-lm35`, aprobado por el dueño el mismo día (queda en la procedencia del asset).
//
// QUÉ PROTEGE, y con qué se rompe cada cosa:
//   DAT  el dato: tres patas (VIN, salida a un pin de sólo entrada, GND), la curva `lineal-en-tension`
//        (0 V → 0 °C, 1 V → 100 °C), el rango 2-100 °C, los 2 kΩ y el aviso; y la identidad: sin el
//        LM35 y sin la forma nueva del registro el catálogo da EXACTO la 2.12.0
//   CNV  el conversor en milivoltios: dato de la placa, su driver línea por línea, 2,5 dB elegida por
//        el rango de la pieza; y el de cuentas sigue igual (11 dB)
//   PIN  sólo GPIO34/35/36/39; GPIO32 da PIN_CON_SALIDA
//   MON  el montaje: con los 2 kΩ queda listo con el aviso; sin ellos, o puenteados, bloquea
//   AVI  el texto del aviso (aprobado el 2026-12-06; con el de unos 3 °C, rojo) y que el DHT22 que recomienda existe y genera en el ESP32
//   ADM  la admisión acepta la curva real y rechaza una curva en tensión rota, de a una cosa
//   VIS  el dibujo propio TO-92 (`pb-lm35`): patas +VS, VOUT, GND de izquierda a derecha, con su
//        nombre debajo, nunca el módulo NTC prestado; la resistencia en el medio del cable al pin
//   SIG  la firma del dueño (2026-12-06, corte L4): un par, humano, y el texto por sha256 (base y D4)
//   GEN  con el anexo REAL hay programa en el ESP32 (desde L4; antes, GEN-1 fijaba lo contrario),
//        sin el par no, en el UNO no; «> 28 °C» es «suma >= 17921», 2,5 dB en el pin y el monitor
//        en «C»; °F da el mismo límite
//   COH  para CADA milivoltio posible, el número del monitor y el LED dicen lo mismo
//   INV  la regla nunca se da vuelta
//   FC   falla cerrada: un rango fuera de la zona de la atenuación, una placa sin el conversor
//   MIX  el potenciómetro y el LM35 en el mismo programa: cada uno con su conversor
//   REG  la LDR (y el pote con la LDR) generan byte a byte lo de 36c2e50
//
// LO QUE NO PRUEBA: nada en una placa. Ni el error real del conversor (±30 mV es lo que dice la hoja
// de datos), ni el ruido, ni lo más alto que devuelve con 2,5 dB, ni un LM35 real. La revisión
// eléctrica del par (lm35, ESP32) está firmada desde el 2026-12-06 (FIRMA-LM35-ESP32.md); los tests
// GEN-2 en adelante siguen usando una revisión inyectada para no depender del anexo, y GEN-1 prueba
// que el anexo real da el mismo programa. Las condiciones de la firma (VIN ≥ 4,0 V, VOUT entre 50 y
// 600 mV antes de conectar, orden de patas con la pieza en la mano, LM35 con logo de TI) son de la
// mesa: ningún test las ve. Salvo el aviso de exactitud (aprobado), los textos del alumno son
// PROPUESTOS; no se vieron en el navegador ni con el agente en conversación.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import vm from "node:vm"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { REPO } from "./phase2-helpers.mjs"
import { ejecutar } from "./fixtures/placa-analogica.mjs"
import { huellasDeLaLdr } from "./fixtures/programas-de-regresion.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente, compatibilidadRevisada, esRevisorHumano, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { procedenciaDe } = await import(join(REPO, "opencode/conocimiento/anexos/procedencia.ts"))
const { construirCatalogo, proyeccionSemanticaCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { canonicalizar } = await import(join(REPO, "opencode/nucleo/canonico.ts"))
const { CURVAS_ANALOGICAS, AVISOS_DE_COMPONENTE } = await import(join(REPO, "opencode/nucleo/registros/vocabulario.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma, resolverLectura } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { BACKENDS_DE_CONVERSOR } = await import(join(REPO, "opencode/codegen/conversores.ts"))
const { proyectarVista, explicarMotivos } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))
const { hashDeLaPunta, hashDelCatalogoSin } = await import(join(REPO, "tests/fixtures/puntas-de-cadena.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const LM35 = "lm35"
const C = (valor) => ({ valor, unidad: "celsius", magnitud: "temperatura" })
const V = (valor) => ({ valor, unidad: "volt", magnitud: "tension" })
const IDENTIDAD_2120 = Object.freeze({ version: "2.12.0", hash: "2bf7d17ace9b16c525a89c0633668d0413d0484660179553eea7808d439ae39f" })
// Texto aprobado por el dueño el 2026-12-06, literal (DECISIONES-HUMANAS-2026-12-04.md). El anterior,
// «unos 3 °C … entre 25 y 31 °C», contaba sólo el conversor; con él este test se pone rojo.
const TEXTO_DEL_AVISO = "El LM35 mide con un margen de unos 4 °C: una regla de 28 °C puede activarse entre 24 y 32 °C. Si la regla tiene que ser precisa, usá el DHT22."

/** Revisión de PRUEBA del par (lm35, `placa`), encima del anexo real. No la firmó nadie. */
const conRevisionDePrueba = (placa = ESP32) => ({
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: [...REVISIONES_DEL_ANEXO.componentes, { tipo: LM35, placa, revisadoPor: "revisión de prueba del test lm35-esp32", evidencia: "inyectada en el test, no firmada" }],
})
const INYECTADA = conRevisionDePrueba()
/** El anexo real sin el par (lm35, `placa`). */
const sinElPar = (placa = ESP32) => ({ placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === LM35 && r.placa === placa)) })

// La firma (corte L4). El dueño escribió «firmo el LM35» el 2026-12-06 sobre FIRMA-LM35-ESP32.md
// (~/tecnia-bot-docs/catalogo-30/revisiones, sha256
// c55078156dfe034d903cc6358d71b184aeb6da01a7c9ae6b13d318d40fc1e7f1). Los sha256 de abajo están calculados
// sobre el texto del anexo, que se comparó con un script contra los dos bloques del documento (el
// documento vive fuera del repo; este test no lo lee): los renglones del bloque base unidos por un
// espacio, y el bloque de la fila D4 tal cual (empieza con un espacio). Un texto firmado no se mejora:
// si cambia una letra, se pone rojo, y se vuelve a firmar.
const FIRMA_LM35 = "revisión humana de Alejandro Palestrini (FIRMA-LM35-ESP32, Sensor de temperatura LM35 de TI con 2 kΩ en serie en ESP32 DevKit V1, 2026-12-06)"
const SHA256_DEL_TEXTO = "98005d9209d1f8ccb2947d00827161ad3f2ac26a13096555b506eea9662c5451"
const SHA256_DE_LA_BASE = "c4532b8230b971a73a99c06ee87caadbf9b0078dc8256d41c53cf1b8d2623d5a"
const SHA256_DE_LA_FILA = "d649589f69396838b9998fda9707f1c1f55e7868a62d4ba7d56f6b366ee74dc9"
const sha256 = (s) => createHash("sha256").update(s, "utf8").digest("hex")

/** Un catálogo con el LM35 cambiado por `transformar` (misma versión: sólo cambia el hash). */
const conocimientoCon = (transformar) =>
  crearConocimiento(construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === LM35 ? transformar(c) : c)), placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex))
const conLectura = (cambio) => (c) => ({ ...c, capacidades: c.capacidades.map((k) => ({ ...k, ...cambio(k) })) })
const conCurva = (puntos) => conLectura((k) => ({ lectura: { ...k.lectura, curva: { ...k.lectura.curva, puntos } } }))

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops, conocimiento = K) {
  let p = crearProyecto({ catalogoVersion: conocimiento.catalogo.version, catalogoHash: conocimiento.catalogo.hash, generadorId: () => "proyecto-lm35", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, conocimiento.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const pin = (componente, terminal, gpio) => ["AsignarPin", { componente, terminal, pin: gpio }]
const conectar = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]

/**
 * El ejemplo del encargo: LM35 (cmp-0) en `pinLm35` con sus 2 kΩ (cmp-1) en la salida, LED (cmp-2) en
 * GPIO4 con su resistencia (cmp-3), y «mientras la temperatura sea <comparador> <umbral>, encender» (beh-6).
 */
const ejemplo = ({ placa = ESP32, pinLm35 = "GPIO36", pinLed = "GPIO4", comparador = ">", umbral = C(28) } = {}) => [
  ["SetPlaca", { placa }],
  agregar(LM35),
  agregar("resistencia"),
  agregar("led"),
  agregar("resistencia"),
  pin("cmp-0", "senal", pinLm35),
  conectar("cmp-1", "a", "cmp-0", "senal"),
  pin("cmp-2", "anodo", pinLed),
  conectar("cmp-3", "a", "cmp-2", "anodo"),
  ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "temperatura", comparador, umbral }, entonces: { actuador: "cmp-2", accion: "encender" } } }],
]
/** Placa + LM35 (cmp-0) en GPIO36 + resistencia (cmp-1) + lo que siga. */
const soloLm35 = (...resto) => [["SetPlaca", { placa: ESP32 }], agregar(LM35), agregar("resistencia"), pin("cmp-0", "senal", "GPIO36"), ...resto]

const motivos = (p, conocimiento = K) => validarProyecto(p, conocimiento.catalogo)
const bloqueantes = (p) => motivos(p).filter((m) => m.severidad === "blocking")
const listo = (p) => derivarReadiness(p, motivos(p)).listo
const generar = (opciones = {}, conocimiento = K, generacion = { revisiones: INYECTADA }) => generarPrograma(proyecto(ejemplo(opciones), conocimiento), conocimiento, generacion)
const mainDe = (opciones, conocimiento, generacion) => {
  const r = generar(opciones, conocimiento, generacion)
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  return r.archivos["src/main.cpp"]
}
/** Una placa que entrega una suma dada de milivoltios (mismo reparto que codegen-analogica). */
const conSuma = (s, muestras = 64) => (_pin, i) => Math.floor(s / muestras) + (i % muestras < s % muestras ? 1 : 0)
/** Una vuelta del loop con la suma `s`, un segundo después de la anterior: lo impreso y el LED (GPIO4). */
function medir(prog, s, muestras = 64) {
  prog.placa.conversion = conSuma(s, muestras)
  prog.placa.ahora += 1000
  prog.loop()
  return [prog.placa.renglones.at(-1), prog.placa.salidas.get(4)]
}
const CUMPLE = { ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b }
const MV = BACKENDS_DE_CONVERSOR.find((b) => b.entrada === "tension")
const unaMuestra = { revisiones: INYECTADA, conversores: BACKENDS_DE_CONVERSOR.map((b) => ({ ...b, muestras: 1 })) }

// ════════════════════════════════════════════════════════════════════════════════════
// El dato y la identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("DAT-1 el LM35 es suelto, de tres patas: +VS a VIN, la salida a una entrada analógica sin salida y GND; la temperatura por una curva lineal EN TENSIÓN (10 mV por grado)", () => {
  const c = K.tipoComponente(LM35)
  assert.ok(c, "el LM35 no está en el catálogo")
  assert.equal(c.clase, "entrada")
  assert.deepEqual(c.terminales.map((t) => [t.id, t.rol, t.electrica, t.direccion ?? null, t.destinoFijo ?? null, t.asignable, t.requierePinSinSalida ?? false]), [
    ["vcc", "alimentacion", "riel-fijo", null, "V5", false, false],
    ["senal", "senal", "analogica", "entrada", null, true, true],
    ["gnd", "tierra", "riel-fijo", null, "GND", false, false],
  ])
  assert.deepEqual(c.capacidades, [
    {
      id: "temperatura",
      magnitud: "temperatura",
      unidad: "celsius",
      rango: { min: C(2), max: C(100) },
      lectura: { terminal: "senal", mecanismo: "analogica", curva: { forma: "lineal-en-tension", puntos: [{ tension: V(0), valor: C(0) }, { tension: V(1), valor: C(100) }] } },
    },
  ])
  assert.deepEqual(Object.keys(CURVAS_ANALOGICAS), ["proporcional", "lineal-en-tension"])
  assert.deepEqual(CURVAS_ANALOGICAS["lineal-en-tension"], { entrada: "tension" })
  assert.equal(c.compatibilidades.placas.includes(ESP32), true)
})

// REESCRITO A PROPÓSITO en la integración del LM35 (catálogo 2.15.0, 2026-12-06): decía que el activo
// era la 2.13.0 y que `anterior` era la 2.12.0 analógica, y sacaba a mano el LM35 y su forma de curva.
// En la integración el activo es la 2.15.0 (con la cadena de la llave) y `anterior` es la 2.5.0 de
// main. Lo que protege sigue igual, un paso más abajo: sin lo de la llave es EXACTO la punta del LM35
// (su 2.13.0, c6cc38df…b493); desde ahí, sin el LM35 ni su forma, la 2.12.0 analógica; y sin el LM35
// ni su forma la 2.15.0 vuelve a la 2.13.0 de la integración (cf45eee9…8d54). Que la forma entra al
// hash se sigue probando: sacando sólo la pieza, la punta analógica NO aparece.
// En la integración del RCWL-1601 (catálogo 2.18.0, 2026-12-06) la vuelta a la 2.13.0 de la integración
// saca además lo de esa cadena (la pieza `rcwl1601` y los campos `bajoEnReposo` y `umbralAltoDeEntrada`,
// ver `puntas-de-cadena.mjs`); los dos pasos por la punta del LM35 no cambian.
const SIN_CADENA_RCWL = Object.freeze({ componentes: ["rcwl1601"], camposDeTerminal: ["bajoEnReposo"], camposDePlaca: ["umbralAltoDeEntrada"] })
const PUNTA_LM35 = Object.freeze({ version: "2.13.0", hash: "c6cc38dfeecf8cd6a1e95782c715e90b5d561fd624fb2abc32d218c933aeb493" })
const INTEGRACION_2130 = Object.freeze({ version: "2.13.0", hash: "cf45eee9e54f092d74b466c0cf8438b02c50b0fa67702f0bdec05832ffa28d54" })
test("DAT-2 pide 2 kΩ EN SERIE en la salida (decisión del dueño), avisa la exactitud limitada, y la identidad: sin lo de la llave es la punta del LM35, y sin el LM35 ni la forma nueva da EXACTO la 2.12.0 analógica", () => {
  const c = K.tipoComponente(LM35)
  assert.deepEqual(c.requisitos, [{ tipo: "resistencia-serie", enTerminal: "senal", spec: { tipoComponente: "resistencia", valor: { valor: 2000, unidad: "ohm", magnitud: "resistencia" } } }])
  assert.deepEqual(c.avisos, ["exactitud-limitada"])
  assert.ok(AVISOS_DE_COMPONENTE.includes("exactitud-limitada"))
  assert.equal(VERSION_CATALOGO_MINIMO, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.deepEqual(JSON.parse(JSON.stringify({ version: CATALOGO_FIJADO.puntasDeCadena.lm35.version, hash: CATALOGO_FIJADO.puntasDeCadena.lm35.hash })), PUNTA_LM35)
  assert.ok(CATALOGO_FIJADO.componentesShippeados.includes(LM35))
  assert.equal(CATALOGO_FIJADO.oficiales.includes(LM35), true, "con la revisión firmada (L4) es oficial")
  assert.equal(hashDeLaPunta("lm35"), PUNTA_LM35.hash, "la 2.15.0 sólo le sumó a la punta del LM35 lo de la cadena de la llave")
  assert.equal(hashDeLaPunta("lm35", { componentes: [LM35], formasDeCurva: ["lineal-en-tension"] }), IDENTIDAD_2120.hash, "la 2.13.0 del LM35 sólo sumó el LM35 y la forma de curva")
  assert.notEqual(hashDeLaPunta("lm35", { componentes: [LM35] }), IDENTIDAD_2120.hash, "la forma nueva del registro entra al hash")
  assert.equal(hashDelCatalogoSin({ ...SIN_CADENA_RCWL, componentes: [LM35, ...SIN_CADENA_RCWL.componentes], formasDeCurva: ["lineal-en-tension"] }), INTEGRACION_2130.hash, "la 2.15.0 sólo le sumó a la 2.13.0 de la integración el LM35 y su forma")
  const hashCon = (transformar) => conocimientoCon(transformar).catalogo.hash
  assert.notEqual(hashCon(conCurva([{ tension: V(0), valor: C(0) }, { tension: V(1), valor: C(99) }])), K.catalogo.hash, "un punto de la curva entra al hash")
  assert.notEqual(hashCon((x) => ({ ...x, requisitos: [{ ...x.requisitos[0], spec: { ...x.requisitos[0].spec, valor: { valor: 1000, unidad: "ohm", magnitud: "resistencia" } } }] })), K.catalogo.hash, "el valor en serie entra al hash")
  assert.notEqual(hashCon((x) => ({ ...x, avisos: [] })), K.catalogo.hash, "el aviso entra al hash")
})

// ════════════════════════════════════════════════════════════════════════════════════
// El conversor en milivoltios
// ════════════════════════════════════════════════════════════════════════════════════

test("CNV-1 el conversor en milivoltios es dato de la placa y su driver va fijado línea por línea: 64 muestras, la atenuación la pasa el programa por pin", () => {
  assert.ok(K.placa(ESP32).backends.platformio.conversores.includes("adc-mv-esp-arduino-2"))
  assert.equal(K.placa(UNO).backends.platformio.conversores, undefined)
  assert.deepEqual(
    { conversor: MV.conversor, entrada: MV.entrada, muestras: MV.muestras, iniciar: MV.iniciar ?? null, preparar: MV.preparar, sumar: MV.sumar, voltsPorLectura: MV.voltsPorLectura },
    { conversor: "adc-mv-esp-arduino-2", entrada: "tension", muestras: 64, iniciar: null, preparar: "conversor_mv_preparar", sumar: "conversor_mv_sumar", voltsPorLectura: 0.001 },
  )
  assert.deepEqual(JSON.parse(JSON.stringify(MV.atenuaciones)), [{ argumento: "ADC_2_5db", nombre: "2,5 dB", zona: { minimo: 100, maximo: 1250 } }])
  assert.deepEqual([...MV.driver], [
    "// Conversor en milivoltios (core Arduino 2.0 de Espressif): cada medicion es la SUMA de varias",
    "// lecturas en milivoltios, ya calibradas con los datos de fabrica del chip. Sin libreria.",
    "static void conversor_mv_preparar(uint8_t pin, adc_attenuation_t atenuacion) {",
    "  analogSetPinAttenuation(pin, atenuacion);",
    "}",
    "",
    "static uint32_t conversor_mv_sumar(uint8_t pin, uint16_t muestras) {",
    "  uint32_t suma = 0;",
    "  for (uint16_t i = 0; i < muestras; i++) {",
    "    suma += analogReadMilliVolts(pin);",
    "  }",
    "  return suma;",
    "}",
  ])
  // El de cuentas no cambió: sigue con 11 dB, fijo en su driver.
  const cuentas = BACKENDS_DE_CONVERSOR.find((b) => b.entrada === "escala")
  assert.ok(cuentas.driver.includes("  analogSetPinAttenuation(pin, ADC_11db);"))
})

// ════════════════════════════════════════════════════════════════════════════════════
// Pines y montaje
// ════════════════════════════════════════════════════════════════════════════════════

test("PIN-1 en el ESP32 la salida sólo va a GPIO34, 35, 36 y 39; GPIO32 da PIN_CON_SALIDA", () => {
  assert.deepEqual([...K.pinesPermitidos(ESP32, LM35, "senal").map((p) => p.id)].sort(), ["GPIO34", "GPIO35", "GPIO36", "GPIO39"])
  for (const gpio of ["GPIO34", "GPIO35", "GPIO36", "GPIO39"]) assert.deepEqual(bloqueantes(proyecto(ejemplo({ pinLm35: gpio }))), [], gpio)
  assert.deepEqual(bloqueantes(proyecto(ejemplo({ pinLm35: "GPIO32" }))).map((m) => [m.codigo, m.datos?.pin]), [["PIN_CON_SALIDA", "GPIO32"]])
})

test("MON-1 con los 2 kΩ entre la salida y el pin queda LISTO, con el aviso de exactitud como único motivo; sin ellos, o puenteados, bloquea con el requisito", () => {
  const p = proyecto(ejemplo())
  assert.deepEqual(bloqueantes(p), [])
  assert.equal(listo(p), true)
  assert.deepEqual(motivos(p).map((m) => [m.codigo, m.severidad, m.datos]), [["AVISO_DE_COMPONENTE", "warning", { componente: LM35, aviso: "exactitud-limitada" }]])
  const sinR = bloqueantes(proyecto(soloLm35()))
  assert.deepEqual(sinR.map((m) => [m.codigo, m.datos?.requisito, m.datos?.terminal]), [["REQUISITO_INSATISFECHO", "resistencia-serie", "senal"]])
  const puenteada = bloqueantes(proyecto(soloLm35(conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "senal"))))
  assert.deepEqual(puenteada.map((m) => [m.codigo, m.datos?.causa]), [["REQUISITO_INSATISFECHO", "puenteada"]])
})

// Integración del LM35 (2026-12-06): la rama del LM35 salió antes del evaluador ESTRICTO de topología
// de #129 (f813971: «esto y nada más» para `resistencia-serie`, por dato, no sólo para el LED), y la
// firma dice «Tecnia Bot exige que la salida de la pieza tenga su propia resistencia y no comprueba su
// valor». Esto prueba el LM35 contra ese evaluador, con las operaciones reales y el anexo REAL: con los
// 2 kΩ entre VOUT y el pin queda listo y genera; sin ellos, o con algo de más en el nodo, no queda
// listo, no genera, y el motivo es el del requisito en la salida, con SU causa (un caso bloqueado por
// otra razón no se da por bueno). El valor no se mira: la resistencia no tiene valor en la IR.
/** LM35 (cmp-0) en GPIO36, sus 2 kΩ (cmp-1) si `conSuR`, LED (cmp-2) en GPIO4 con su resistencia (cmp-3),
 * las `piezas` de más (cmp-4, cmp-5, …), las `ops` de más y la regla «> 28 °C → LED». */
const armadoLm35 = ({ piezas = [], ops = [], conSuR = true } = {}) => [
  ["SetPlaca", { placa: ESP32 }],
  agregar(LM35),
  agregar("resistencia"),
  agregar("led"),
  agregar("resistencia"),
  ...piezas.map(agregar),
  pin("cmp-0", "senal", "GPIO36"),
  ...(conSuR ? [conectar("cmp-1", "a", "cmp-0", "senal")] : []),
  pin("cmp-2", "anodo", "GPIO4"),
  conectar("cmp-3", "a", "cmp-2", "anodo"),
  ...ops,
  ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "temperatura", comparador: ">", umbral: C(28) }, entonces: { actuador: "cmp-2", accion: "encender" } } }],
]
/** Los motivos bloqueantes del requisito de la salida del LM35: [requisito, terminal, causa]. */
const delRequisitoDelLm35 = (p) => bloqueantes(p).filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos?.componente === LM35).map((m) => [m.datos.requisito, m.datos.terminal, m.datos.causa ?? null])

test("MON-2 contra el evaluador estricto de #129: con los 2 kΩ entre VOUT y el pin, listo y con programa; sin ellos o con algo de más en el nodo, ni listo ni programa, por el requisito de la salida", () => {
  const sano = proyecto(armadoLm35())
  assert.deepEqual(bloqueantes(sano), [])
  assert.equal(listo(sano), true)
  assert.equal(generarPrograma(sano, K).ok, true, "control: el armado sano genera con el anexo real")
  const casos = [
    ["sin los 2 kΩ", armadoLm35({ conSuR: false }), null],
    ["una segunda resistencia en VOUT", armadoLm35({ piezas: ["resistencia"], ops: [conectar("cmp-4", "a", "cmp-0", "senal")] }), "con-otra-conexion"],
    ["la pata libre de los 2 kΩ a otra pieza", armadoLm35({ piezas: ["resistencia"], ops: [conectar("cmp-1", "b", "cmp-4", "a")] }), "con-otra-conexion"],
    ["la señal de otro pin en VOUT", armadoLm35({ piezas: ["pulsador"], ops: [pin("cmp-4", "senal", "GPIO18"), conectar("cmp-4", "senal", "cmp-0", "senal")] }), "con-otra-conexion"],
    ["el LM35 unido consigo mismo (VOUT con GND)", armadoLm35({ ops: [conectar("cmp-0", "senal", "cmp-0", "gnd")] }), "con-otra-conexion"],
    ["algo en GND, que va fijo al riel", armadoLm35({ piezas: ["resistencia"], ops: [conectar("cmp-4", "a", "cmp-0", "gnd")] }), "con-otra-conexion"],
    ["los 2 kΩ compartidos con el ánodo del LED", armadoLm35({ ops: [conectar("cmp-1", "b", "cmp-2", "anodo")] }), "compartida"],
  ]
  for (const [nombre, ops, causa] of casos) {
    const p = proyecto(ops)
    assert.equal(listo(p), false, nombre)
    assert.deepEqual(delRequisitoDelLm35(p), [["resistencia-serie", "senal", causa]], nombre)
    const g = generarPrograma(p, K)
    assert.equal(g.ok, false, nombre)
    assert.equal(g.error.codigo, "CODEGEN_PROYECTO_NO_LISTO", nombre)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// El aviso
// ════════════════════════════════════════════════════════════════════════════════════

test("AVI-1 el aviso (no bloquea) dice, con el texto aprobado, el margen de unos 4 °C y recomienda el DHT22, que existe en el catálogo y genera programa en el ESP32 con el anexo REAL", () => {
  const p = proyecto(ejemplo())
  const avisos = motivos(p).filter((m) => m.codigo === "AVISO_DE_COMPONENTE")
  assert.deepEqual(explicarMotivos(avisos, p, K.catalogo).map((m) => m.explicacion), [TEXTO_DEL_AVISO])
  // Lo que el aviso recomienda tiene que existir y andar: el DHT22, con la misma capacidad, en el ESP32.
  assert.ok(K.tipoComponente("dht22").capacidades.some((k) => k.id === "temperatura" && k.unidad === "celsius"))
  const dht = proyecto([
    ["SetPlaca", { placa: ESP32 }],
    agregar("dht22"),
    agregar("led"),
    agregar("resistencia"),
    pin("cmp-0", "senal", "GPIO13"),
    pin("cmp-1", "anodo", "GPIO4"),
    conectar("cmp-2", "a", "cmp-1", "anodo"),
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "temperatura", comparador: ">", umbral: C(28) }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ])
  const r = generarPrograma(dht, K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
})

// ════════════════════════════════════════════════════════════════════════════════════
// La firma
// ════════════════════════════════════════════════════════════════════════════════════

test("SIG-1 (lm35, ESP32) tiene UNA revisión, firmada por una persona, y es ESE par el que lo hace oficial; en el UNO no hay ninguna", () => {
  const revisiones = REVISIONES_DE_COMPONENTE.filter((r) => r.tipo === LM35 && r.placa === ESP32)
  assert.equal(revisiones.length, 1)
  assert.equal(revisiones[0].revisadoPor, FIRMA_LM35)
  assert.equal(esRevisorHumano(revisiones[0].revisadoPor), true)
  assert.equal(compatibilidadRevisada(LM35, ESP32), true)
  assert.equal(compatibilidadRevisada(LM35, ESP32, sinElPar()), false)
  for (const malo of ["", "auto"]) {
    const conRevisor = { placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.map((r) => (r.tipo === LM35 ? { ...r, revisadoPor: malo } : r)) }
    assert.equal(compatibilidadRevisada(LM35, ESP32, conRevisor), false, `revisadoPor = "${malo}"`)
  }
  assert.deepEqual(REVISIONES_DE_COMPONENTE.filter((r) => r.tipo === LM35 && r.placa !== ESP32), [])
  assert.equal(compatibilidadRevisada(LM35, UNO), false)
  // La resistencia de 2 kΩ es una `resistencia`: su par en el ESP32 ya estaba (FREEZE). Generar pide
  // TODAS las piezas admitidas; sin él, el ejemplo no genera aunque el LM35 esté firmado.
  assert.equal(compatibilidadRevisada("resistencia", ESP32), true)
  const sinResistencia = { placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === "resistencia" && r.placa === ESP32)) }
  assert.equal(generarPrograma(proyecto(ejemplo()), K, { revisiones: sinResistencia }).ok, false)
})

test("SIG-2 el texto es EXACTAMENTE el firmado (sha256 del texto, de la base y de la fila D4)", () => {
  const { evidencia } = REVISIONES_DE_COMPONENTE.find((r) => r.tipo === LM35 && r.placa === ESP32)
  const corte = evidencia.indexOf(" Fila D4, ")
  assert.ok(corte > 0, "no está la fila D4")
  assert.equal(sha256(evidencia), SHA256_DEL_TEXTO, "el texto firmado cambió")
  assert.equal(sha256(evidencia.slice(0, corte)), SHA256_DE_LA_BASE, "la base cambió")
  assert.equal(sha256(evidencia.slice(corte)), SHA256_DE_LA_FILA, "la fila D4 cambió")
  // Es una base PROPIA: no es la de la familia D del divisor (que va a 3V3).
  const pote = REVISIONES_DE_COMPONENTE.find((r) => r.tipo === "potenciometro" && r.placa === ESP32).evidencia
  assert.equal(evidencia.startsWith(pote.slice(0, pote.indexOf(" Fila D1, "))), false)
  // Control del instrumento: una letra de más cambia el sha256.
  assert.notEqual(sha256(evidencia + " "), SHA256_DEL_TEXTO)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión
// ════════════════════════════════════════════════════════════════════════════════════

test("ADM-1 la admisión acepta la curva real y rechaza una curva en tensión rota, de a una cosa por caso; con la revisión firmada el LM35 es oficial, sin ella no", () => {
  const real = admitirComponente(K, LM35)
  assert.equal(real.flags.semantico, true, `control: ${real.problemas}`)
  assert.deepEqual(real.problemas, [])
  assert.equal(real.officiallySupported, true)
  assert.deepEqual(admitirComponente(K, LM35, sinElPar()).problemas, ["electrico: sin revisión eléctrica humana"])
  const rota = (nombre, puntos) => {
    const informe = admitirComponente(conocimientoCon(conCurva(puntos)), LM35)
    assert.equal(informe.flags.semantico, false, `${nombre}: tenía que rechazarse`)
    assert.ok(informe.problemas.some((x) => /curva lineal en tensión/.test(x)), `${nombre}: ${informe.problemas}`)
  }
  rota("un solo punto", [{ tension: V(0), valor: C(0) }])
  rota("la tensión no es una tensión", [{ tension: C(0), valor: C(0) }, { tension: C(1), valor: C(100) }])
  rota("el valor en otra unidad", [{ tension: V(0), valor: { valor: 0, unidad: "fahrenheit", magnitud: "temperatura" } }, { tension: V(1), valor: { valor: 212, unidad: "fahrenheit", magnitud: "temperatura" } }])
  rota("la misma tensión", [{ tension: V(1), valor: C(0) }, { tension: V(1), valor: C(100) }])
  rota("el mismo valor", [{ tension: V(0), valor: C(50) }, { tension: V(1), valor: C(50) }])
})

// La mutación «la regla de la fija no mira la forma de la curva» quedaba VERDE: ninguna pieza real
// junta una curva en tensión con una fija. Sin la regla, una curva en tensión no trae `escala`, la
// comparación de escalas da «iguales» y la admisión la dejaba pasar sin decir nada.
test("ADM-2 una fija de divisor (`resistencia-pull`) con una curva en tensión no se admite: un divisor se lee en la escala de la placa", () => {
  const conFija = conocimientoCon((c) => ({ ...c, requisitos: [{ tipo: "resistencia-pull", enTerminal: "senal", spec: { tipoComponente: "resistencia", valor: { valor: 4700, unidad: "ohm", magnitud: "resistencia" }, hacia: "GND" } }] }))
  const informe = admitirComponente(conFija, LM35)
  assert.equal(informe.flags.semantico, false)
  assert.ok(informe.problemas.some((x) => /un divisor con una fija se lee en la escala de la placa/.test(x)), String(informe.problemas))
})

// ════════════════════════════════════════════════════════════════════════════════════
// El dibujo
// ════════════════════════════════════════════════════════════════════════════════════

// Reescrito a propósito el 2026-12-05. Antes fijaba el módulo NTC prestado (GND, VCC, OUT), con las
// patas en otro orden que el LM35. Decisión del dueño, literal: «el LM35 no va a la sesión de placa
// con un dibujo que tenga las patas en otro orden: o el dibujo muestra el orden real con el nombre de
// cada pata, o el LM35 espera». Ahora es `pb-lm35`, pieza propia en `piezas-tecnia.js`.
test("VIS-1 se dibuja con `pb-lm35` (pieza propia, nunca el módulo NTC prestado), con un ancla VERIFICADA por pata y las etiquetas de la hoja de TI", () => {
  assert.equal(PINES_VERIFICADOS_WOKWI["wokwi-ntc-temperature-sensor"], undefined, "el módulo NTC ya no respalda a nadie")
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["pb-lm35"], ["+VS", "VOUT", "GND"])
  const r = K.representacionWokwi("componente", LM35)
  assert.equal(r.elemento, "pb-lm35")
  assert.notEqual(r.elemento, "wokwi-ntc-temperature-sensor")
  assert.equal(r.assetId, "tecnia-piezas-propias")
  // El dueño vio el dibujo (a32f993) y lo aprobó el 2026-12-06: la procedencia del asset lo registra.
  assert.match(procedenciaDe(r.assetId).revisadoPor, /pb-lm35: dibujo aprobado por el dueño el 2026-12-06/)
  assert.deepEqual({ ...r.terminales }, { vcc: "+VS", senal: "VOUT", gnd: "GND" })
  const pieza = proyectarVista(proyecto(ejemplo()), K.catalogo).componentes.find((c) => c.id === "cmp-0")
  assert.equal(pieza.nombre, "Sensor de temperatura LM35")
  assert.equal(pieza.elementoWokwi, "pb-lm35")
  assert.deepEqual(Object.fromEntries(Object.entries(pieza.terminales).map(([id, t]) => [id, [t.estado, t.nombreWokwiPieza, t.etiqueta]])), {
    vcc: ["rielFijo", "+VS", "+VS (a VIN)"],
    senal: ["asignado", "VOUT", "VOUT (señal)"],
    gnd: ["rielFijo", "GND", "GND"],
  })
})

/** Corre piezas-tecnia.js con un customElements postizo y devuelve `pb-lm35` dibujado. */
function lm35Dibujado() {
  const registro = new Map()
  const contexto = { customElements: { get: (n) => registro.get(n), define: (n, c) => registro.set(n, c) }, HTMLElement: class {} }
  vm.createContext(contexto)
  vm.runInContext(readFileSync(join(REPO, "opencode/tecniabot-web/piezas-tecnia.js"), "utf8"), contexto, { filename: "piezas-tecnia.js" })
  const Pieza = registro.get("pb-lm35")
  assert.ok(Pieza, "piezas-tecnia.js no define pb-lm35")
  const el = new Pieza()
  el.style = {}
  el.connectedCallback()
  return el
}

// El orden de las patas es lo que el dueño pidió cuidar. Fuente: TI SNIS159H, p. 3, «LP Package
// 3-Pin TO-92 (Bottom View)», cara plana arriba: 1 = +VS, 2 = VOUT, 3 = GND de izquierda a derecha;
// pasado a la vista de frente (cara plana hacia el que mira) el orden no cambia (la cuenta está en el
// comentario de la pieza). Lo que se mide es la x de cada ancla, no el orden de la lista: una lista
// en orden con las x cruzadas dibujaría las patas cambiadas.
test("VIS-1b de izquierda a derecha, las anclas de `pb-lm35` son +VS, VOUT, GND (TI p. 3), cada una sobre la punta de una pata y con su nombre escrito debajo", () => {
  const el = lm35Dibujado()
  const pines = Array.from(el.pinInfo)
  const porX = [...pines].sort((a, b) => a.x - b.x).map((p) => p.name)
  assert.deepEqual(porX, ["+VS", "VOUT", "GND"], "el orden de las patas en el dibujo no es el de la hoja de TI")
  assert.deepEqual(pines.map((p) => p.name), PINES_VERIFICADOS_WOKWI["pb-lm35"])
  const svg = el.innerHTML
  assert.match(svg, /<svg width="80" height="112" viewBox="0 0 80 112"/, "SVG 1:1: pinInfo en píxeles desde el borde")
  for (const p of pines) {
    assert.match(svg, new RegExp(`<circle cx="${p.x}" cy="${p.y}" r="3"`), `el pin ${p.name} no es la punta de una pata dibujada`)
    // La etiqueta visible: un <text> con el nombre de la pata, a la misma x y DEBAJO de la punta.
    const rotulo = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)].find((m) => m[3] === p.name)
    assert.ok(rotulo, `la pata ${p.name} no tiene su nombre escrito en el dibujo`)
    assert.equal(Number(rotulo[1]), p.x, `el nombre ${p.name} no está debajo de su pata`)
    assert.ok(Number(rotulo[2]) > p.y, `el nombre ${p.name} no está debajo de la punta`)
  }
  assert.match(svg, />LM35<\/text>/, "la cara plana dice LM35")
  assert.doesNotMatch(svg, /NTC/)
})

test("VIS-1c el pinInfo que leyó Chromium real (2026-12-05, dx = dy = 0) queda fijado acá y coincide con el archivo", () => {
  // Leído con `chromium --headless=new --dump-dom` contra una página que carga piezas-tecnia.js (sha256
  // del archivo = el de `procedencia.ts`) y vuelca `el.pinInfo`; el <svg> arranca en el borde del
  // elemento (dx = dy = 0). Si el dibujo cambia, este literal se vuelve a leer en el navegador.
  const leidoEnChromium = [
    { name: "+VS", x: 16, y: 92, signals: [{ type: "power", signal: "VCC" }] },
    { name: "VOUT", x: 40, y: 92, signals: [] },
    { name: "GND", x: 64, y: 92, signals: [{ type: "power", signal: "GND" }] },
  ]
  assert.deepEqual(JSON.parse(JSON.stringify(lm35Dibujado().pinInfo)), leidoEnChromium)
})

test("VIS-2 la resistencia de 2 kΩ queda EN EL MEDIO: el cable del pin llega a su pata libre y la otra a la salida; +VS va a VIN; su explicación es la del LM35, no la del LED", () => {
  const vista = proyectarVista(proyecto(ejemplo()), K.catalogo)
  const r = vista.componentes.find((c) => c.id === "cmp-1")
  assert.equal(r.atributos.value, "2000")
  assert.equal(r.zona, "entrada", "va con el LM35")
  assert.equal(r.explicacion, "Va entre la salida del Sensor de temperatura LM35 y el pin. Si algo quedó mal armado, limita la corriente que llega al pin; igual, la salida se mide con el multímetro antes de conectarla.")
  const resumen = (cable) => [cable.id, cable.desde.tipo === "terminal" ? `${cable.desde.componente}.${cable.desde.terminal}` : cable.desde.pinSemantico, cable.hasta.tipo === "terminal" ? `${cable.hasta.componente}.${cable.hasta.terminal}` : `${cable.hasta.destino}:${cable.hasta.potencia?.id ?? "?"}`]
  assert.deepEqual(vista.cables.filter((c) => c.camino === "cmp-0").map(resumen), [
    ["cable-riel-cmp-0-vcc", "cmp-0.vcc", "V5:VIN"],
    ["cable-pin-cmp-0-senal", "GPIO36", "cmp-1.b"],
    ["cable-conexion-conn-4", "cmp-1.a", "cmp-0.senal"],
    ["cable-riel-cmp-0-gnd", "cmp-0.gnd", "GND:GND"],
  ])
  // La del LED sigue con su texto general.
  const delLed = vista.componentes.find((c) => c.id === "cmp-3")
  assert.equal(delLed.explicacion, "Protege al LED limitando la corriente.")
  const [regla] = vista.reglas
  assert.equal(regla.texto, "Mientras la lectura de temperatura del Sensor de temperatura LM35 sea mayor a 28 °C, el LED está encendido.")
})

// ════════════════════════════════════════════════════════════════════════════════════
// El programa
// ════════════════════════════════════════════════════════════════════════════════════

// INVERTIDO A PROPÓSITO el 2026-12-06 (corte L4). Hasta 9f7a1a8 este test fijaba lo contrario: con
// el anexo real el ejemplo daba CODEGEN_NO_ADMITIDO, porque el par (lm35, ESP32) no tenía revisión
// eléctrica humana. El dueño firmó FIRMA-LM35-ESP32.md («firmo el LM35») y el texto entró al anexo
// (SIG-1/SIG-2, abajo). El texto firmado dice «Tecnia Bot genera el programa» (base y fila D4): este
// test es lo que ata esa frase al generador. Sin el par en el anexo vuelve el CODEGEN_NO_ADMITIDO de
// antes, y en el UNO no hay programa aunque se firme (no hay conversor en milivoltios ni par).
test("GEN-1 con el anexo REAL, «LM35 en GPIO36 con 2 kΩ + LED en GPIO4, > 28 °C» genera programa en el ESP32 (el mismo que con la revisión inyectada); sin el par, no; en el UNO, no", () => {
  const r = generarPrograma(proyecto(ejemplo()), K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.equal(r.archivos["src/main.cpp"], mainDe(), "el anexo real y la revisión inyectada dan el mismo programa")
  assert.match(r.archivos["src/main.cpp"], /^  conversor_mv_preparar\(PIN_CMP_0_SENAL, ADC_2_5db\);  \/\/ 2,5 dB: se recomienda de 100 a 1250 mV$/m)
  assert.match(r.archivos["src/main.cpp"], /^  const bool beh_6 = cmp_0_temperatura >= 17921;$/m)
  // La única advertencia es el aviso de exactitud: el límite de 2-10 °C no avisa (decisión del 2026-12-06).
  assert.deepEqual(r.advertencias.map((m) => [m.codigo, m.datos?.aviso]), [["AVISO_DE_COMPONENTE", "exactitud-limitada"]])
  // Control: es ESE par el que lo habilita. Sin él, el motivo de antes.
  const sinPar = { placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.filter((x) => !(x.tipo === LM35 && x.placa === ESP32)) }
  const sin = generarPrograma(proyecto(ejemplo()), K, { revisiones: sinPar })
  assert.equal(sin.ok, false)
  assert.equal(sin.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(sin.error.datos.noAdmitidos, [{ kind: "componente", id: LM35, problemas: ["electrico: sin revisión eléctrica humana", `electrico: sin revisión eléctrica humana para la placa "${ESP32}"`] }])
  // En el UNO, con el anexo real, no hay programa.
  const enUno = generarPrograma(proyecto(ejemplo({ placa: UNO, pinLm35: "A0", pinLed: "D7" })), K)
  assert.equal(enUno.ok, false)
  assert.equal("archivos" in enUno, false)
})

test("GEN-2 con una revisión INYECTADA: «> 28 °C» es «suma >= 17921» (64 × 280 mV + 1), el pin con 2,5 dB y sin pinMode, y el monitor en «C»", () => {
  const cpp = mainDe()
  assert.match(cpp, /^static const uint8_t PIN_CMP_0_SENAL = 36;  \/\/ cmp-0 \(lm35\)\.senal -> GPIO36$/m)
  assert.match(cpp, /^static const uint16_t CONVERSOR_MV_MUESTRAS = 64;$/m)
  assert.match(cpp, /^  conversor_mv_preparar\(PIN_CMP_0_SENAL, ADC_2_5db\);  \/\/ 2,5 dB: se recomienda de 100 a 1250 mV$/m)
  assert.match(cpp, /^  const uint32_t cmp_0_temperatura = conversor_mv_sumar\(PIN_CMP_0_SENAL, CONVERSOR_MV_MUESTRAS\);$/m)
  assert.match(cpp, /^  \/\/ beh-6: temperatura > 28 celsius -> la suma de 64 lecturas en mV >= 17921 \(28 celsius cae en 280 mV\)$/m)
  assert.match(cpp, /^  const bool beh_6 = cmp_0_temperatura >= 17921;$/m)
  assert.match(cpp, /^    Serial\.print\("Sensor de temperatura LM35: temperatura "\);$/m)
  assert.match(cpp, /^    Serial\.print\(" C \("\);$/m)
  assert.match(cpp, /^    Serial\.println\(" mV\)"\);$/m)
  assert.doesNotMatch(cpp, /°|[^\x00-\x7f]/, "el programa es ASCII")
  assert.doesNotMatch(cpp, /analogReadResolution|CONVERSOR_TOPE|ADC_11db/, "nada del conversor de cuentas")
  assert.doesNotMatch(cpp, /pinMode\(PIN_CMP_0_SENAL/, "la salida del LM35 nunca es salida de la placa")
  const prog = ejecutar(cpp)
  prog.setup()
  assert.deepEqual(prog.placa.llamadas, [["Serial.begin", 9600], ["analogSetPinAttenuation", 36, "ADC_2_5db"], ["pinMode", 4, "OUTPUT"]])
})

test("GEN-3 el monitor y el LED en el borde de «> 28 °C»: 17920 dice 28,0 C con el LED apagado; 17921 dice 28,1 C y lo prende; 25 °C y 31 °C se leen así", () => {
  const prog = ejecutar(mainDe())
  prog.setup()
  assert.deepEqual(medir(prog, 17920), ["Sensor de temperatura LM35: temperatura 28,0 C (280 mV)", 0])
  assert.deepEqual(medir(prog, 17921), ["Sensor de temperatura LM35: temperatura 28,1 C (280 mV)", 1])
  assert.deepEqual(medir(prog, 64 * 250), ["Sensor de temperatura LM35: temperatura 25,0 C (250 mV)", 0])
  assert.deepEqual(medir(prog, 64 * 310), ["Sensor de temperatura LM35: temperatura 31,0 C (310 mV)", 1])
})

test("GEN-4 la misma regla en °F («> 82,4 °F», que es 28 °C) da el mismo límite: la unidad se convierte antes de recorrer las sumas", () => {
  const cpp = mainDe({ umbral: { valor: 82.4, unidad: "fahrenheit", magnitud: "temperatura" } })
  assert.match(cpp, /^  const bool beh_6 = cmp_0_temperatura >= 17921;$/m)
  // Con «>=» el límite es el primer milivoltio que llega: 28 °C justo es la suma 17920.
  assert.match(mainDe({ comparador: ">=" }), /^  const bool beh_6 = cmp_0_temperatura >= 17920;$/m)
  assert.match(mainDe({ comparador: "<" }), /^  const bool beh_6 = cmp_0_temperatura <= 17919;$/m)
  assert.match(mainDe({ comparador: "<=" }), /^  const bool beh_6 = cmp_0_temperatura <= 17920;$/m)
})

test("COH-1 para CADA milivoltio de la zona (1 muestra), el número del monitor comparado con el umbral dice lo mismo que el LED, en los cuatro comparadores", () => {
  let medidas = 0
  for (const comparador of Object.keys(CUMPLE)) {
    for (const valor of [28, 37.5, 2.25, 99.9]) {
      const prog = ejecutar(mainDe({ comparador, umbral: C(valor) }, K, unaMuestra))
      prog.setup()
      for (let s = 0; s <= 1250; s++) {
        const [renglon, led] = medir(prog, s, 1)
        const m = /^Sensor de temperatura LM35: temperatura (\d+),(\d+) C \((\d+) mV\)$/.exec(renglon)
        assert.ok(m, `renglón inesperado ${renglon}`)
        assert.equal(Number(m[3]), s)
        const mostrado = Number(`${m[1]}.${m[2]}`)
        if (CUMPLE[comparador](mostrado, valor) !== (led === 1)) assert.fail(`${comparador} ${valor}: ${s} mV muestra ${mostrado} y el LED está en ${led}`)
        medidas++
      }
    }
  }
  assert.equal(medidas, 1251 * 4 * 4)
})

test("INV-1 la regla nunca se da vuelta: con «mayor a» más calor nunca apaga, con «menor a» nunca prende (todos los milivoltios, en orden)", () => {
  for (const [comparador, valor] of [[">", 28], [">=", 28], ["<", 40], ["<=", 40]]) {
    const prog = ejecutar(mainDe({ comparador, umbral: C(valor) }, K, unaMuestra))
    prog.setup()
    const leds = []
    for (let s = 0; s <= 1250; s++) leds.push(medir(prog, s, 1)[1])
    assert.equal(leds.filter((x, i) => i > 0 && x !== leds[i - 1]).length, 1, `${comparador} ${valor}: un solo cruce`)
    assert.deepEqual([leds[0], leds.at(-1)], comparador.startsWith(">") ? [0, 1] : [1, 0], `${comparador} ${valor}`)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// Falla cerrada
// ════════════════════════════════════════════════════════════════════════════════════

test("FC-1 un rango que se sale de la zona de toda atenuación del conversor no genera (no se elige otra en silencio), y en el UNO no hay conversor en milivoltios", () => {
  const hasta130 = conocimientoCon(conLectura((k) => ({ rango: { ...k.rango, max: C(130) } })))
  const r = generar({}, hasta130)
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_LECTURA_INCOHERENTE")
  assert.equal(r.error.datos.causa, "atenuacion")
  // Sin el backend en milivoltios (sólo el de cuentas), el LM35 no se lee en cuentas: falla.
  const sinMv = generar({}, K, { revisiones: INYECTADA, conversores: BACKENDS_DE_CONVERSOR.filter((b) => b.entrada === "escala") })
  assert.equal(sinMv.ok, false)
  assert.equal(sinMv.error.codigo, "CODEGEN_LECTURA_SIN_BACKEND")
  const enUno = generar({ placa: UNO, pinLm35: "A0", pinLed: "D7" }, K, { revisiones: conRevisionDePrueba(UNO) })
  assert.equal(enUno.ok, false)
})

// La mutación «resolverLectura acepta cualquier curva en tensión, sin mirar que esté en volts»
// quedaba VERDE: con el catálogo real la admisión ya rechaza otra unidad y el generador no llega a
// preguntar. El chequeo del generador es otra defensa (lo usa también la generabilidad), así que
// se lo prueba directo, con un catálogo que no pasó por la admisión.
test("FC-2 el generador no recorre una curva en tensión cuyos puntos no están en volts (lo dice el UCUM de la unidad, no un id)", () => {
  const leer = (k) => resolverLectura(k, k.tipoComponente(LM35), k.tipoComponente(LM35).capacidades[0])
  assert.equal(leer(K).ok, true, "control: la curva real se lee")
  const enOhm = conocimientoCon(conCurva([{ tension: { valor: 0, unidad: "ohm", magnitud: "tension" }, valor: C(0) }, { tension: { valor: 1, unidad: "ohm", magnitud: "tension" }, valor: C(100) }]))
  const r = leer(enOhm)
  assert.equal(r.ok, false)
  assert.deepEqual([r.falla.codigo, r.falla.datos.causa], ["CODEGEN_LECTURA_INCOHERENTE", "curva"])
})

// La mutación «la generabilidad no le pasa la curva al conversor» quedaba VERDE con el anexo real
// (el LM35 no está admitido) y también con la revisión inyectada (el conversor de cuentas existe y
// la generabilidad decía «sí» por el conversor equivocado). Sin el de milivoltios se ve la diferencia.
test("GEN-5 la generabilidad pregunta por el conversor de la curva: sin el de milivoltios dice que no, igual que generarPrograma", () => {
  const conMv = generabilidad(K, { revisiones: INYECTADA })
  const cap = (g) => g.componentes.find((c) => c.tipo === LM35).capacidades.find((c) => c.capacidad === "temperatura")
  assert.deepEqual(cap(conMv).generableEn, [ESP32])
  const soloCuentas = BACKENDS_DE_CONVERSOR.filter((b) => b.entrada === "escala")
  assert.deepEqual(cap(generabilidad(K, { revisiones: INYECTADA, conversores: soloCuentas })).generableEn, [])
  assert.equal(generar({}, K, { revisiones: INYECTADA, conversores: soloCuentas }).ok, false)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Mezcla y regresión
// ════════════════════════════════════════════════════════════════════════════════════

test("MIX-1 el potenciómetro y el LM35 en el mismo programa: cada uno con su conversor, su atenuación y sus muestras; el potenciómetro sigue en cuentas y 11 dB", () => {
  const ops = [
    ...ejemplo().slice(0, 5),
    agregar("potenciometro"),
    agregar("led"),
    agregar("resistencia"),
    ...ejemplo().slice(5),
    pin("cmp-4", "senal", "GPIO34"),
    pin("cmp-5", "anodo", "GPIO5"),
    conectar("cmp-6", "a", "cmp-5", "anodo"),
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-4", capacidad: "posicion", comparador: ">", umbral: { valor: 50, unidad: "porcentaje", magnitud: "porcentaje" } }, entonces: { actuador: "cmp-5", accion: "encender" } } }],
  ]
  const revisiones = { placas: INYECTADA.placas, componentes: [...INYECTADA.componentes, { tipo: "potenciometro", placa: ESP32, revisadoPor: "prueba", evidencia: "inyectada" }] }
  const r = generarPrograma(proyecto(ops), K, { revisiones })
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  const cpp = r.archivos["src/main.cpp"]
  assert.equal(cpp.match(/^  conversor_iniciar\(CONVERSOR_BITS\);$/gm).length, 1, "la resolución se fija una vez, sólo para el de cuentas")
  assert.match(cpp, /^static const uint16_t CONVERSOR_MUESTRAS = 64;$/m)
  assert.match(cpp, /^static const uint16_t CONVERSOR_MV_MUESTRAS = 64;$/m)
  assert.match(cpp, /^  conversor_preparar\(PIN_CMP_4_SENAL\);$/m)
  assert.match(cpp, /^  conversor_mv_preparar\(PIN_CMP_0_SENAL, ADC_2_5db\);/m)
  assert.match(cpp, /^  const uint32_t cmp_4_posicion = conversor_sumar\(PIN_CMP_4_SENAL, CONVERSOR_MUESTRAS\);$/m)
  assert.match(cpp, /^  const uint32_t cmp_0_temperatura = conversor_mv_sumar\(PIN_CMP_0_SENAL, CONVERSOR_MV_MUESTRAS\);$/m)
  assert.match(cpp, /^  const bool beh_\d+ = cmp_4_posicion >= \d+;$/m)
  const prog = ejecutar(cpp)
  prog.setup()
  assert.deepEqual(prog.placa.llamadas, [["Serial.begin", 9600], ["analogReadResolution", 12], ["analogSetPinAttenuation", 36, "ADC_2_5db"], ["analogSetPinAttenuation", 34, "ADC_11db"], ["pinMode", 4, "OUTPUT"], ["pinMode", 5, "OUTPUT"]])
})

// Huellas calculadas el 2026-12-05 corriendo `huellasDeLaLdr` contra una copia de 36c2e50 (catálogo
// 2.12.0, el commit anterior al LM35) sacada con `git archive`; el mismo cálculo contra este árbol
// da lo mismo. El potenciómetro lo cubre `ldr-suelta` REG-1 y la familia A y el servo
// `codegen-analogica` REG-1, que siguen verdes con el render nuevo.
const HUELLAS_DE_LA_LDR_EN_36C2E50 = Object.freeze({
  "ldr-<-20": "8fe8244b328a02973e11cf7e6304b687e84415a31a96836fb759f67dd18f848e",
  "ldr->-62.5": "4f2b9b55b494b8e9fbb0ad44d5555f362eb76ec75830d0dcec51ca8c30ca583e",
  "ldr->=-12.25": "1f1e6c5f59ae612ce91084adefe99d86ab4ffe17a8021b43a8a28cb228bcc8c0",
  "ldr-<=-0.3": "46c5d0e24e30dc7393385fb6dd72d4e1c065791b5221b29707dfe290db5abf21",
  "potenciometro-y-ldr": "9d6b2dd7d6464fd4af434c4dedc6028af459dcd6d43033227a5bdb9c3dc7c980",
})

test("REG-1 la LDR, y el potenciómetro con la LDR, generan byte a byte el programa y el .ini de 36c2e50 (salvo el hash del catálogo)", async () => {
  assert.deepEqual(await huellasDeLaLdr(REPO), HUELLAS_DE_LA_LDR_EN_36C2E50)
})
