// Contenido mínimo shippeado del catálogo — Gate 3.
//
// Puro, declarativo, sin I/O. Cada componente cita su evidencia de `circuito.ts`
// (mismo criterio que `placas.ts`, Gate 1): un dato de hardware que no está en el
// código real de hoy no se inventa acá. `REGISTRO_PLACAS` se REFERENCIA desde
// `placas.ts` (Gate 1), nunca se redefine.

import type { ComponenteDatos, ConversionUnidad, LecturaDeCapacidad, Requisito } from "./catalogo.ts"
import { REGISTRO_PLACAS } from "./placas.ts"

export const PLACAS_CATALOGO_MINIMO = Object.values(REGISTRO_PLACAS)

// ── LED ────────────────────────────────────────────────────────────────────────────
// circuito.ts:947-975 (`COMPONENTES.led`): ánodo digital (con resistencia serie),
// cátodo a GND fijo. Requiere 220Ω en serie (circuito.ts:972-973, "sin la resistencia
// el LED se destruye"). Nombre visible y conceptos: anexo de pedagogía (D-10).
export const LED: ComponenteDatos = {
  id: "led",
  clase: "actuador",
  terminales: [
    { id: "anodo", rol: "anodo", electrica: "digital", direccion: "salida" },
    { id: "catodo", rol: "catodo", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [],
  requisitos: [{ tipo: "resistencia-serie", enTerminal: "anodo", spec: { tipoComponente: "resistencia", valor: { valor: 220, unidad: "ohm", magnitud: "resistencia" } } }],
  // D-11 (Decision Freeze): las acciones que ESTE actuador ofrece, como dato.
  acciones: ["encender", "apagar"],
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── resistencia ────────────────────────────────────────────────────────────────────
// Pasivo auxiliar, generado por el requisito "resistencia-serie" del LED (nunca se
// agrega manualmente por su cuenta en Fase 1 — igual que hoy circuito.ts la dibuja
// "en el medio del cable", circuito.ts:117). Dos terminales sin rol fijo: es un
// puente, no tiene polaridad.
export const RESISTENCIA: ComponenteDatos = {
  id: "resistencia",
  clase: "pasivo",
  terminales: [
    { id: "a", rol: "senal", electrica: "riel-fijo" },
    { id: "b", rol: "senal", electrica: "riel-fijo" },
  ],
  capacidades: [],
  requisitos: [],
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── pulsador ────────────────────────────────────────────────────────────────────────
// circuito.ts:1089-1105 (`COMPONENTES.boton`): INPUT_PULLUP, sin resistencia externa
// ("no hace falta ninguna resistencia externa", circuito.ts:1104) — por eso
// `requisitos: []`. Capacidad "estadoBooleano" para que un `ComportamientoRegla`
// pueda leer "presionado"/"no presionado" (mismo id de tipo que usa `skills/` —
// T_diseno_consolidado.md §0, `pushbutton`→`pulsador`).
export const PULSADOR: ComponenteDatos = {
  id: "pulsador",
  clase: "entrada",
  terminales: [
    // requierePullUpInterno (D5/H-4=A, PHASE_2_SLICE_1_HARDENING_DESIGN.md §1-2):
    // el pulsador se cablea SIN resistencia externa porque usa el pull-up interno
    // del pin (INPUT_PULLUP, circuito.ts:1104) — un pin `soloEntrada` (GPIO34/35/
    // 36/39) NO tiene pull-up/pull-down real (circuito.ts:339-343), así que ahí el
    // pulsador nunca va a leer bien. `evaluarRestriccionesPin` (catalogo.ts) combina
    // este dato con `RegistroPin.restricciones` para emitir `PIN_SIN_PULLUP_INTERNO`.
    { id: "senal", rol: "senal", electrica: "digital", direccion: "entrada", requierePullUpInterno: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [{ id: "estadoBooleano", magnitud: "estadoBooleano", unidad: "ninguna" }],
  requisitos: [],
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── dht22 ───────────────────────────────────────────────────────────────────────────
// circuito.ts:1040-1051 (`COMPONENTES.dht22`): VCC a VLOGICA, DATA digital, GND fijo.
// Rango de temperatura OBSERVED en `SENSOR_SIM.dht22` (circuito.ts:1851): 0-60°C.
// Rango de humedad: el hardware real del DHT22 mide 0-100% RH (INFERRED — circuito.ts
// no simula humedad hoy, `SENSOR_SIM` sólo tiene la rama de temperatura; se documenta
// como inferencia razonable, no como dato leído del código).
//
// CK-CG1 (revisión eléctrica humana de Alejandro Palestrini, 2026-10-06; fuente primaria: Aosong,
// Manual AM2302 v1.1). Modelo pedagógico: DHT22/AM2302 representado por VCC, DATA y GND.
// - DATA es BIDIRECCIONAL: el microcontrolador lleva el bus a bajo ≥ 800 µs para iniciar cada
//   lectura (§7.4 paso 2), así que pide un pin con entrada Y salida digital.
// - El bus requiere un pull-up a VCC (§7.2): `pullUpExterno`. Tecnia Bot NO verifica que esté
//   montado ni su valor (deuda DHT-PULLUP-01).
// - Temperatura y humedad llegan por el mismo protocolo (`LECTURA_DHT22`): intervalo mínimo
//   2 s (§7.1 nota 3) y espera de 2 s tras el encendido (§7.4 paso 1).
// - Deuda H-01: el rango 0-60 °C de abajo (heredado de `SENSOR_SIM`) difiere del fabricante
//   (−40-80 °C); no se corrige acá.
const LECTURA_DHT22: LecturaDeCapacidad = {
  terminal: "senal",
  mecanismo: "protocolo",
  protocolo: "bus-unico-am2302",
  periodoMinimo: { valor: 2, unidad: "segundo", magnitud: "tiempo" },
  esperaTrasEncendido: { valor: 2, unidad: "segundo", magnitud: "tiempo" },
}

export const DHT22: ComponenteDatos = {
  id: "dht22",
  clase: "sensor",
  terminales: [
    { id: "vcc", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "VLOGICA" },
    { id: "senal", rol: "senal", electrica: "digital", direccion: "bidireccional", pullUpExterno: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [
    {
      id: "temperatura",
      magnitud: "temperatura",
      unidad: "celsius",
      rango: { min: { valor: 0, unidad: "celsius", magnitud: "temperatura" }, max: { valor: 60, unidad: "celsius", magnitud: "temperatura" } },
      lectura: LECTURA_DHT22,
    },
    {
      id: "humedad",
      magnitud: "humedad",
      unidad: "porcentaje",
      rango: { min: { valor: 0, unidad: "porcentaje", magnitud: "humedad" }, max: { valor: 100, unidad: "porcentaje", magnitud: "humedad" } },
      lectura: LECTURA_DHT22,
    },
  ],
  requisitos: [],
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── dht11 ───────────────────────────────────────────────────────────────────────────
// CK-CG2 (revisión eléctrica humana de Alejandro Palestrini, 2026-10-12; fuentes primarias: Aosong,
// DHT11 Product Manual V1.3 (2017-03-31) y DFRobot, esquemático DFR0067 Revision V2). Modelo
// pedagógico: el MÓDULO DFRobot Gravity DHT11 de tres cables (SKU DFR0067), representado por VCC,
// DATA y GND. Mismo molde que el DHT22; lo que lo distingue es el protocolo y los números:
// - DATA es BIDIRECCIONAL: el microcontrolador lleva el bus a bajo al menos 18 ms para iniciar
//   cada lectura, así que pide un pin con entrada Y salida digital (GPIO34-39 no sirven).
// - El bus requiere un pull-up a VCC: `pullUpExterno` (el módulo trae R1 según el esquemático; el
//   Engine NO lo verifica: deuda DHT-PULLUP-02, hermana de DHT-PULLUP-01).
// - Protocolo `bus-unico-dht11` (`registros/vocabulario.ts`): no es una variante del AM2302, y
//   hasta Codegen S2b no tiene backend: el DHT11 queda NO GENERABLE (CODEGEN_PROTOCOLO_SIN_BACKEND).
// - Intervalo mínimo entre lecturas: el manual V1.3 dice «> 2 s» (estrictamente mayor). Se
//   declara 3 s, el entero más chico que lo cumple con margen; la revisión eléctrica aprobada
//   dice «2 s» y lleva un addendum explícito con esta resolución (no se corrigió en silencio).
//   Espera tras el encendido: 1 s (V1.3).
// - Rango declarado 0-50 °C / 20-90 %RH: lo que DFRobot garantiza para el módulo y el mínimo
//   común de las revisiones del chip (la V1.3 indica −20-60 °C / 5-95 %RH): deuda DHT11-RANGO-01.
//   Resolución 1 °C / 1 %RH (bytes enteros; informativa, no bloquea umbrales).
const LECTURA_DHT11: LecturaDeCapacidad = {
  terminal: "senal",
  mecanismo: "protocolo",
  protocolo: "bus-unico-dht11",
  periodoMinimo: { valor: 3, unidad: "segundo", magnitud: "tiempo" },
  esperaTrasEncendido: { valor: 1, unidad: "segundo", magnitud: "tiempo" },
}

export const DHT11: ComponenteDatos = {
  id: "dht11",
  clase: "sensor",
  terminales: [
    { id: "vcc", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "VLOGICA" },
    { id: "senal", rol: "senal", electrica: "digital", direccion: "bidireccional", pullUpExterno: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [
    {
      id: "temperatura",
      magnitud: "temperatura",
      unidad: "celsius",
      rango: { min: { valor: 0, unidad: "celsius", magnitud: "temperatura" }, max: { valor: 50, unidad: "celsius", magnitud: "temperatura" } },
      resolucion: { valor: 1, unidad: "celsius", magnitud: "temperatura" },
      lectura: LECTURA_DHT11,
    },
    {
      id: "humedad",
      magnitud: "humedad",
      unidad: "porcentaje",
      rango: { min: { valor: 20, unidad: "porcentaje", magnitud: "humedad" }, max: { valor: 90, unidad: "porcentaje", magnitud: "humedad" } },
      resolucion: { valor: 1, unidad: "porcentaje", magnitud: "humedad" },
      lectura: LECTURA_DHT11,
    },
  ],
  requisitos: [],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── ntc ─────────────────────────────────────────────────────────────────────────────
// circuito.ts:1312-1320 (`COMPONENTES.ntc`): VCC a VLOGICA, salida ANALÓGICA, GND
// fijo. Rango OBSERVED en `SENSOR_SIM.ntc` (circuito.ts:1852): 0-60°C, mismo valor que
// el DHT22 — sólo mide temperatura (sin humedad): es justo lo que ejercita la rama D
// de `reemplazarSensor` (dht22→ntc pidiendo humedad → incompatible).
export const NTC: ComponenteDatos = {
  id: "ntc",
  clase: "sensor",
  terminales: [
    { id: "vcc", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "VLOGICA" },
    { id: "senal", rol: "senal", electrica: "analogica", direccion: "entrada" },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [
    {
      id: "temperatura",
      magnitud: "temperatura",
      unidad: "celsius",
      rango: { min: { valor: 0, unidad: "celsius", magnitud: "temperatura" }, max: { valor: 60, unidad: "celsius", magnitud: "temperatura" } },
    },
  ],
  requisitos: [],
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── interruptor ─────────────────────────────────────────────────────────────────────
// Component Knowledge D0 (canario "sólo datos"): un contacto de estado MANTENIDO (queda
// abierto o cerrado hasta que lo vuelvan a mover), a diferencia del pulsador, que es
// MOMENTÁNEO. Para el núcleo los dos son la misma forma: una entrada binaria leída con el
// pull-up interno del pin. La diferencia (mantenido vs. momentáneo) es pedagógica y de
// representación: hoy ningún evaluador la consume, así que no entra al núcleo (anexo de
// pedagogía + evidencia, `component-knowledge/20_D0_IMPLEMENTATION_REPORT.md`).
//
// Modelo eléctrico (ESP32): `senal` a un GPIO configurado con pull-up interno (≈45 kΩ
// típ., ESP32 Series Datasheet v5.3, Tabla 5-3); `gnd` a la masa de la placa. Contacto
// abierto → el pull-up deja el pin en ALTO; contacto cerrado → el pin queda en BAJO. Un pin
// solo-entrada (GPIO34-39) no tiene pull-up interno (datasheet, apéndice IO_MUX), y eso lo
// diagnostica `PIN_SIN_PULLUP_INTERNO` a partir de `requierePullUpInterno`, sin ninguna
// regla nueva. Corriente por el contacto cerrado ≈ 3,3 V / 45 kΩ ≈ 73 µA (inferido), muy
// por debajo del rating típico de un interruptor deslizante (100 mA @ 12 V DC, C&K OS102011MS2QN1).
//
// Capacidad: la MISMA `estadoBooleano` del pulsador, con el mismo significado: verdadero =
// contacto cerrado. Los rótulos para el alumno ("cerrado"/"abierto") viven en el anexo de
// pedagogía; la tríada canónica es la de `estado-booleano.ts` (no se redefine acá).
export const INTERRUPTOR: ComponenteDatos = {
  id: "interruptor",
  clase: "entrada",
  terminales: [
    { id: "senal", rol: "senal", electrica: "digital", direccion: "entrada", requierePullUpInterno: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [{ id: "estadoBooleano", magnitud: "estadoBooleano", unidad: "ninguna" }],
  requisitos: [],
  // Placas existentes en el catálogo. La validez eléctrica por placa NO sale de esta lista:
  // sale de la revisión humana por par (componente, placa) en `conocimiento/anexos/revision-electrica.ts`.
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── hcsr04 ──────────────────────────────────────────────────────────────────────────
// CK-HCSR04 (revisión eléctrica humana de Alejandro Palestrini, 2026-12-02; fuentes: AccuDIY,
// HC-SR04 Manual, 2011, y Cytron, HC-SR04 User's Manual V1.0, 2013; son manuales de revendedores,
// no hay hoja del diseñador: deuda HCSR04-FUENTE-01). Modelo pedagógico: el módulo ultrasónico
// HC-SR04 CLÁSICO de 5 V y cuatro patas (VCC, Trig, Echo, GND). Las variantes que se alimentan
// desde 3,3 V (HC-SR04-33, HC-SR04P, RCWL-1601) son otra pieza, con otro id.
// - VCC al riel de 5 V (`V5`): los manuales declaran 5 V DC (4,5-5,5 V). Nunca a 3,3 V.
// - Trig es ENTRADA del módulo: el pin de la placa es salida (GPIO34-39 no sirven).
// - Echo es SALIDA del módulo: el pin de la placa es entrada. Entrega en alto la tensión con la
//   que se alimenta la pieza (`nivelDeSalida: "vcc"`). Ningún manual da ese número (dicen
//   «TTL»): se asume igual a la alimentación como criterio conservador (deuda HCSR04-ECHO-01).
// - Por eso el requisito `adaptacion-nivel`: en una placa cuya lógica trabaja a menos tensión
//   (ESP32, 3,3 V; su GPIO tolera 3,6 V) Echo NO va directo, va por un divisor de 1 kΩ (entre
//   Echo y el pin) y 2 kΩ (entre el pin y masa): 5 V × 2/3 = 3,33 V. En una placa de 5 V el
//   requisito no aplica. Lo decide `requiereAdaptacionDeNivel` por dato, no una tabla por placa.
//   El motor exige que el divisor esté en el proyecto; no verifica que esté montado ni sus
//   valores (deuda HCSR04-DIVISOR-01).
// - Protocolo `pulso-eco`: se dispara por Trig y la medición es el ancho del pulso de Echo. Hasta
//   el corte de código no tiene backend: la pieza queda NO GENERABLE (CODEGEN_PROTOCOLO_SIN_BACKEND).
// - Intervalo entre mediciones: el manual dice «más de 60 ms» (estricto). La única unidad de
//   tiempo registrada es `segundo`; se declara 0,1 s, que lo cumple con margen (mismo criterio
//   que llevó el DHT11 de «> 2 s» a 3 s). Espera tras el encendido: sin dato en las fuentes, no
//   se declara.
// - Rango 2-400 cm y resolución 0,3 cm: lo que declaran los manuales.
// - Echo `bajoEnReposo` (catálogo 2.16.0): Echo está en bajo mientras el módulo no mide, y en el
//   ESP32 el divisor pone 2 kΩ entre el pin y GND; contra el pull-up de ≈45 kΩ el pin queda en
//   3,3 V × 2 / (2 + 45) ≈ 0,14 V (CALCULADO). En GPIO0 eso manda la placa a modo de descarga:
//   `PIN_ARRANQUE_EN_BAJO`, que bloquea. Trig no lo declara: es una salida de la placa.
//
// La lectura y el divisor son constantes con nombre (`LECTURA_PULSO_ECO`, `DIVISOR_DE_ECHO`) desde
// el corte del RCWL-1601: las dos piezas declaran el MISMO dato, no una copia que pueda desviarse.
// El valor no cambió: el HC-SR04 sigue siendo byte a byte lo que era.
const LECTURA_PULSO_ECO: LecturaDeCapacidad = {
  terminal: "echo",
  terminalDeDisparo: "trig",
  mecanismo: "protocolo",
  protocolo: "pulso-eco",
  periodoMinimo: { valor: 0.1, unidad: "segundo", magnitud: "tiempo" },
}

const DIVISOR_DE_ECHO: Requisito = {
  tipo: "adaptacion-nivel",
  enTerminal: "echo",
  spec: {
    tipoComponente: "resistencia",
    serie: { valor: 1000, unidad: "ohm", magnitud: "resistencia" },
    aMasa: { valor: 2000, unidad: "ohm", magnitud: "resistencia" },
  },
}

export const HCSR04: ComponenteDatos = {
  id: "hcsr04",
  clase: "sensor",
  terminales: [
    { id: "vcc", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5" },
    { id: "trig", rol: "senal", electrica: "digital", direccion: "salida" },
    { id: "echo", rol: "senal", electrica: "digital", direccion: "entrada", nivelDeSalida: "vcc", bajoEnReposo: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [
    {
      id: "distancia",
      magnitud: "distancia",
      unidad: "cm",
      rango: { min: { valor: 2, unidad: "cm", magnitud: "distancia" }, max: { valor: 400, unidad: "cm", magnitud: "distancia" } },
      resolucion: { valor: 0.3, unidad: "cm", magnitud: "distancia" },
      lectura: LECTURA_PULSO_ECO,
    },
  ],
  requisitos: [DIVISOR_DE_ECHO],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── servo-sg90 ──────────────────────────────────────────────────────────────────────
// CK-SERVO (revisión eléctrica humana de Alejandro Palestrini, 2026-12-03; fuentes: TowerPro,
// página del producto SG90, con sus respuestas a compradores; Kjell & Company, hoja del artículo
// 87897; y la hoja sin firma «SG90 9 g Micro Servo». No hay hoja formal del fabricante: deuda
// SERVO-FUENTE-01). Modelo pedagógico: el micro servo SG90 de 9 g, tres cables y 180° nominales.
// El fabricante avisa que circulan copias: la pieza del aula puede serlo (deuda SERVO-COPIA-01).
// - Rojo al riel de 5 V (`V5`): 4,8 a 6 V. Marrón a GND.
// - Naranja (señal): la placa le manda un pulso, así que el pin es SALIDA y tiene que poder
//   generar esa señal (`requierePwm`). El servo no entrega tensión por ese cable (inferido: es
//   una entrada de control), por eso NO declara `nivelDeSalida` ni pide adaptación de nivel.
// - Dos posiciones, en grados, de 0 a 180: la de trabajo (acción `mover`) y la de reposo
//   (`volver`). El recorrido real está en conflicto entre fuentes (TowerPro responde «0 a 150°
//   salvo que se indique») y no se midió: «180°» puede quedar corto (deuda SERVO-RECORRIDO-01).
// - Un solo servo por proyecto y un aviso de alimentación: el consumo está en conflicto entre
//   fuentes («0,5 A a 2 A» según TowerPro, que recomienda fuente externa; menos de 600 mA según
//   Kjell), no se midió y no hay dato de cuánto entrega VIN. Es un límite declarado por decisión
//   del dueño, no una garantía (deuda SERVO-CORRIENTE-01).
// - Cómo se le escribe (`escritura`, protocolo `pulso-de-posicion`): un pulso que se repite cada
//   20 ms, de 1,0 ms para 0° a 2,0 ms para 180° (Kjell; la hoja sin firma da los mismos valores
//   como aproximados). Son los números del texto aprobado en la revisión eléctrica. La única
//   unidad de tiempo registrada es `segundo`: 0,02 s, 0,001 s y 0,002 s.
const ANGULO_DEL_SERVO = { min: { valor: 0, unidad: "grado", magnitud: "angulo" }, max: { valor: 180, unidad: "grado", magnitud: "angulo" } } as const
export const SERVO_SG90: ComponenteDatos = {
  id: "servo-sg90",
  clase: "actuador",
  terminales: [
    { id: "vcc", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5" },
    { id: "senal", rol: "senal", electrica: "digital", direccion: "salida", requierePwm: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [],
  requisitos: [],
  acciones: ["mover", "volver"],
  propiedades: [
    { id: "posicionDeTrabajo", magnitud: "angulo", unidad: "grado", rango: ANGULO_DEL_SERVO, estadoDe: "mover" },
    { id: "posicionDeReposo", magnitud: "angulo", unidad: "grado", rango: ANGULO_DEL_SERVO, estadoDe: "volver" },
  ],
  escritura: {
    terminal: "senal",
    mecanismo: "protocolo",
    protocolo: "pulso-de-posicion",
    periodo: { valor: 0.02, unidad: "segundo", magnitud: "tiempo" },
    pulsoEnMinimo: { valor: 0.001, unidad: "segundo", magnitud: "tiempo" },
    pulsoEnMaximo: { valor: 0.002, unidad: "segundo", magnitud: "tiempo" },
  },
  maximoPorProyecto: 1,
  avisos: ["alimentacion-no-garantizada"],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── rcwl1601 ────────────────────────────────────────────────────────────────────────
// Familia E (pulso y eco) en ESP32 DevKit V1, fila E1 (`REVISION-FAMILIA-E-ESP32.md`, PROPUESTA;
// decisión del dueño del 2026-12-06: «sí a las cuatro de los ultrasónicos»). Modelo: el ultrasónico
// RCWL-1601 de Adafruit (producto 4007), «3V or 5V, HC-SR04 compatible». Otra pieza, otro id: no es
// el HC-SR04 clásico. SIN la revisión eléctrica firmada no entra a `revision-electrica.ts`, así que
// con el anexo real NO genera programa (lo fija `tests/ck-rcwl1601.test.mjs`).
// - VCC fijo al riel de 3,3 V (`V3`, no `VLOGICA`: en el UNO `VLOGICA` es 5 V). La pieza admite
//   3 a 5,5 V y consume 2,2 mA (Adafruit 4007, EXTRAÍDO), pero el riel lo fija el dato.
// - Echo entrega en alto la tensión con la que se alimenta la pieza: Adafruit dice «the logic level
//   will be the same» (EXTRAÍDO; que sea igual a la alimentación es INFERIDO, sin número en ninguna
//   fuente: deuda E1-ECHO-01). Por eso declara `nivelDeSalida` y el MISMO requisito
//   `adaptacion-nivel` que el clásico: con VCC en 3V3 lo que entrega (3,3 V) no supera la lógica
//   de la placa (3,3 V) y `requiereAdaptacionDeNivel` dice que NO hace falta divisor. Nadie lo
//   decide por el id: sale del riel. Si alguien pone el divisor igual, la placa no corre riesgo
//   pero la lectura puede fallar del todo: 3,3 × 2/3 = 2,2 V, debajo de los 2,475 V que el ESP32
//   lee como alto (CALCULADO). Desde el 2026-12-06 el motor lo AVISA sin bloquear
//   (`ADAPTACION_DE_NIVEL_DE_MAS`, `catalogo.ts::evaluarRequisito`), por el mismo dato y el
//   umbral de alto que declara la placa (`placas.ts::umbralAltoDeEntrada`).
// - Si VCC termina unido a otro riel (VIN, 5 V), lo bloquea `ALIMENTACION_FUERA_DE_RIEL`
//   (`validar-tecnico.ts`), por dato: vale para cualquier pieza con alimentación a un riel fijo.
// - La lectura es la MISMA que la del clásico (`LECTURA_PULSO_ECO`): disparo de 15 µs (decisión 4
//   del dueño: se mide en la prueba, FAME-DISPARO-01), medición cada 0,1 s (Adafruit da 50 ms y la
//   hoja del chip RCWL-9610, 70 ms: los dos entran). El backend no sabe qué pieza es.
// - Rango 2-400 cm: Adafruit dice 2-450 cm; 400 es el tope de la familia. Resolución: ninguna
//   fuente la da con un número claro, no se declara.
// - Echo `bajoEnReposo` (catálogo 2.17.0, 2026-12-06): como el del clásico, Echo está en bajo
//   mientras el módulo no mide (INFERIDO: Adafruit lo vende «HC-SR04 compatible» y el protocolo es
//   el mismo; ninguna fuente da el nivel en reposo con un número, no se midió). Acá no hay divisor:
//   lo que deja el pin en bajo es la salida misma de Echo. En GPIO0 del ESP32 eso manda la placa a
//   modo de descarga: `PIN_ARRANQUE_EN_BAJO`, que bloquea. Trig no lo declara: es una salida de la
//   placa.
export const RCWL1601: ComponenteDatos = {
  id: "rcwl1601",
  clase: "sensor",
  terminales: [
    { id: "vcc", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V3" },
    { id: "trig", rol: "senal", electrica: "digital", direccion: "salida" },
    { id: "echo", rol: "senal", electrica: "digital", direccion: "entrada", nivelDeSalida: "vcc", bajoEnReposo: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [
    {
      id: "distancia",
      magnitud: "distancia",
      unidad: "cm",
      rango: { min: { valor: 2, unidad: "cm", magnitud: "distancia" }, max: { valor: 400, unidad: "cm", magnitud: "distancia" } },
      lectura: LECTURA_PULSO_ECO,
    },
  ],
  requisitos: [DIVISOR_DE_ECHO],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── Familia A: contacto seco con pull-up interno ────────────────────────────────────
// Tanda 1 de la meta de 30 piezas (aprobada por el dueño el 2026-12-04). Las cuatro tienen la
// MISMA forma que el `interruptor`: un contacto que se abre o se cierra, con una pata a un pin
// con pull-up interno y la otra a GND. Por eso el generador las lee sin código nuevo (lectura
// por nivel derivada de la topología: `INPUT_PULLUP`, verdadero = el pin en BAJO = contacto
// cerrado). En las cuatro, `estadoBooleano` verdadero = contacto cerrado, igual que el interruptor.
// Lo que cambia es QUÉ cierra el contacto, y eso es pedagogía (los rótulos viven en el anexo).
//
// Acá no hay ningún dato eléctrico: tensiones, corrientes y qué modelo concreto se cubre los
// dice la revisión eléctrica humana de cada par (componente, placa). El dueño firmó las cuatro en
// ESP32 DevKit V1 el 2026-12-04 (CK-FAMILIA-A, `conocimiento/anexos/revision-electrica.ts`); en el
// UNO no hay revisión, así que ahí la admisión no las da por oficiales y el generador no les escribe
// programa (`CODEGEN_NO_ADMITIDO`): se pueden agregar, cablear y dibujar, nada más.

// Sensor de inclinación de bolita (SW-520D): una bolita de metal adentro de un tubito que, según
// la posición, une o separa las dos patas. Verdadero = contacto cerrado. Qué posición lo cierra
// (derecho o inclinado) no tenía fuente al sumarla: se asumió «derecho = cerrado» sólo para el
// rótulo del alumno (SW520D-POSICION-01). La revisión firmada (CK-FAMILIA-A, fila A1) dice que
// cierra con la punta de la pata dorada más de 10° por debajo de la horizontal (XKB) y que depende
// de cómo se monte (deuda A1-ORIENTACION-01); el rótulo sigue PROPUESTO.
export const SENSOR_INCLINACION: ComponenteDatos = {
  id: "sensor-inclinacion",
  clase: "entrada",
  terminales: [
    { id: "senal", rol: "senal", electrica: "digital", direccion: "entrada", requierePullUpInterno: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [{ id: "estadoBooleano", magnitud: "estadoBooleano", unidad: "ninguna" }],
  requisitos: [],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// Final de carrera (microinterruptor de palanca): se modela por su contacto normalmente abierto
// (NA), que se cierra mientras algo aprieta la palanca. Verdadero = contacto cerrado = apretado.
// El contacto normalmente cerrado (NC) de la misma pieza no se modela.
export const FINAL_DE_CARRERA: ComponenteDatos = {
  id: "final-de-carrera",
  clase: "entrada",
  terminales: [
    { id: "senal", rol: "senal", electrica: "digital", direccion: "entrada", requierePullUpInterno: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [{ id: "estadoBooleano", magnitud: "estadoBooleano", unidad: "ninguna" }],
  requisitos: [],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// Interruptor reed (ampolla de vidrio con dos láminas): se modela el normalmente abierto, que se
// cierra mientras hay un imán cerca. Verdadero = contacto cerrado = imán cerca. El imán no es una
// pieza del catálogo (no se conecta a nada).
export const REED: ComponenteDatos = {
  id: "reed",
  clase: "entrada",
  terminales: [
    { id: "senal", rol: "senal", electrica: "digital", direccion: "entrada", requierePullUpInterno: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [{ id: "estadoBooleano", magnitud: "estadoBooleano", unidad: "ninguna" }],
  requisitos: [],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// Interruptor de nivel de boya (flotante): se modela montado de modo que el contacto se cierra
// cuando el líquido sube la boya. Verdadero = contacto cerrado = nivel alcanzado. Si un modelo
// concreto se monta al revés (abre al subir), eso lo dice su revisión eléctrica, no este dato.
export const BOYA: ComponenteDatos = {
  id: "boya",
  clase: "entrada",
  terminales: [
    { id: "senal", rol: "senal", electrica: "digital", direccion: "entrada", requierePullUpInterno: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [{ id: "estadoBooleano", magnitud: "estadoBooleano", unidad: "ninguna" }],
  requisitos: [],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// ── Llave con transistor (tanda 2): las piezas sueltas de la llave ───────────────────
// Decisión del dueño del 2026-12-05 (decisión 1 de DISENO-LLAVE-TRANSISTOR.md, opción A): el
// transistor y el diodo son piezas elementales del catálogo, que el alumno pincha y el agente conecta.
// Las cargas que las necesitan (buzzer, ventilador, relé) las piden con los requisitos
// `llave-transistor` y `diodo-de-rueda-libre`. Acá no hay ningún dato eléctrico de corriente o
// tensión: eso lo dice la revisión eléctrica humana de cada par (pieza, placa), y sin ella no son
// oficiales ni llegan a programa. Sólo ESP32: el UNO no está en esta tanda.

// Transistor NPN PN2222A (onsemi, TO-92). Tres patas, ninguna va a un pin de la placa: la base se une
// a una resistencia (cuya otra pata es el pin, como en el LED), el colector a la pata de control de la
// carga, y el emisor a GND por dato. Que el emisor sólo pueda ir a GND por dato vuelve imposible de
// representar un emisor que no va a masa (DISENO §2.1). El orden físico de las patas cambia según el
// modelo (el PN2222A de onsemi es E-B-C mirando la cara plana; el BC547 es C-B-E): la pieza lo avisa.
export const TRANSISTOR_PN2222A: ComponenteDatos = {
  id: "transistor-pn2222a",
  clase: "pasivo",
  terminales: [
    { id: "base", rol: "base", electrica: "riel-fijo" },
    { id: "colector", rol: "colector", electrica: "riel-fijo" },
    { id: "emisor", rol: "emisor", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [],
  requisitos: [],
  avisos: ["patas-segun-modelo"],
  compatibilidades: { placas: ["esp32-devkit-v1"] },
}

// Diodo 1N4007 (rueda libre). El cátodo (la raya) va fijo a 5 V por dato (decisión 2 del dueño,
// 2026-12-05): el alumno sólo une el ánodo a la pata de control de la carga. Así un diodo puesto al
// revés sobre la bobina no se puede armar en el proyecto (lo que nadie ve es cómo se pinchó en la mesa).
export const DIODO_1N4007: ComponenteDatos = {
  id: "diodo-1n4007",
  clase: "pasivo",
  terminales: [
    { id: "anodo", rol: "anodo", electrica: "riel-fijo" },
    { id: "catodo", rol: "catodo", electrica: "riel-fijo", destinoFijo: "V5" },
  ],
  capacidades: [],
  requisitos: [],
  compatibilidades: { placas: ["esp32-devkit-v1"] },
}

// ── buzzer activo de 5 V (tanda 2, primera carga por llave) ───────────────────────────
// Decisión del dueño del 2026-12-04: el buzzer va SUELTO, manejado por una llave con un PN2222A y una
// resistencia de 330 Ω en la base, con diodo 1N4007 también en el buzzer magnético. Se alimenta de
// 5 V (VIN en el ESP32) y su pata − va al colector: no puede ir directo al pin (pide más corriente
// de la que da la placa). En la IR el pin se asigna a la pata `llave` (la convención del repo: el pin
// va en la pieza que lo necesita y los requisitos dicen qué va en el medio); por eso se llama `llave`
// y no `negativo` («llave en GPIO25» no miente). Con la base en ALTO el NPN conduce y el buzzer suena:
// `nivelActivo: "alto"` y `encender` en alto (regla 3 de la admisión). Uno por proyecto (revisión
// de la familia C, §3.2). Sin revisión eléctrica firmada no es oficial ni llega a programa.
export const BUZZER_ACTIVO_5V: ComponenteDatos = {
  id: "buzzer-activo-5v",
  clase: "actuador",
  terminales: [
    { id: "positivo", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5" },
    { id: "llave", rol: "senal", electrica: "digital", direccion: "salida", nivelActivo: "alto" },
  ],
  capacidades: [],
  requisitos: [
    {
      tipo: "llave-transistor",
      enTerminal: "llave",
      spec: { tipoComponente: "transistor-pn2222a", resistenciaDeBase: { tipoComponente: "resistencia", valor: { valor: 330, unidad: "ohm", magnitud: "resistencia" } } },
    },
    { tipo: "diodo-de-rueda-libre", enTerminal: "llave", spec: { tipoComponente: "diodo-1n4007" } },
  ],
  acciones: ["encender", "apagar"],
  escritura: { terminal: "llave", mecanismo: "nivel", nivelDe: { encender: "alto", apagar: "bajo" } },
  maximoPorProyecto: 1,
  compatibilidades: { placas: ["esp32-devkit-v1"] },
}

// ── ventilador de 5 V (tanda 2, corte L6: segunda carga por llave) ─────────────────────
// Decisión del dueño del 2026-12-04: el ventilador va SUELTO, con la misma llave que el buzzer (un
// PN2222A y 330 Ω en la base) y el diodo 1N4007 OBLIGATORIO («el ventilador, obligatorio»). Es un
// ventilador axial de 5 V y dos cables (rojo +, negro −): el rojo va a 5 V (VIN en el ESP32) y el
// negro al colector, nunca al pin. Mismo molde que el buzzer: el pin va en la pata `llave` (el cable
// negro), `nivelActivo: "alto"`, «encender» en alto (gira) y arranca apagado. Sólo prender y apagar:
// la hoja de referencia prohíbe variar la velocidad con PWM en la alimentación o la masa, y la
// escritura por nivel sólo escribe ALTO o BAJO. Uno por proyecto: no hay presupuesto de corriente.
// El tope de 110 mA en marcha (firmado el 2026-12-05 con la fila C7) NO es un dato de esta pieza: el
// catálogo no tiene dónde declarar una corriente y Tecnia Bot no suma corrientes (texto base firmado).
// Va en el texto de la fila C7, en la revisión eléctrica del par (ventilador, ESP32), como condición
// de la firma, y lo verifica una persona con el rótulo o el multímetro (C7-FABRICANTE-01).
export const VENTILADOR_5V: ComponenteDatos = {
  id: "ventilador-5v",
  clase: "actuador",
  terminales: [
    { id: "positivo", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5" },
    { id: "llave", rol: "senal", electrica: "digital", direccion: "salida", nivelActivo: "alto" },
  ],
  capacidades: [],
  requisitos: [
    {
      tipo: "llave-transistor",
      enTerminal: "llave",
      spec: { tipoComponente: "transistor-pn2222a", resistenciaDeBase: { tipoComponente: "resistencia", valor: { valor: 330, unidad: "ohm", magnitud: "resistencia" } } },
    },
    { tipo: "diodo-de-rueda-libre", enTerminal: "llave", spec: { tipoComponente: "diodo-1n4007" } },
  ],
  acciones: ["encender", "apagar"],
  escritura: { terminal: "llave", mecanismo: "nivel", nivelDe: { encender: "alto", apagar: "bajo" } },
  maximoPorProyecto: 1,
  compatibilidades: { placas: ["esp32-devkit-v1"] },
}

// ── potenciometro ───────────────────────────────────────────────────────────────────
// Tanda 3 de la meta de 30 piezas (lectura analógica, forma B del diseño del 2026-12-04; el dueño
// decidió ese día empezar por las piezas sueltas, D2 al revés). El potenciómetro SUELTO de tres
// patas, sin plaquita: es su propio divisor de tensión, así que no pide ninguna pieza más
// (`requisitos: []`). Mismo cableado que el legacy (`circuito.ts`, `COMPONENTES.potenciometro`):
// un extremo al riel de la lógica, el cursor a una entrada analógica, el otro extremo a GND.
// - Extremo a `VLOGICA` (3,3 V en el ESP32) y el otro a GND: el cursor recorre de 0 V a la tensión
//   de la lógica. OJO, eso NO es la referencia del conversor del ESP32: mide contra una referencia
//   interna de unos 1,1 V («per design the ADC reference voltage is 1100 mV», entre 1000 y 1200 mV
//   según el chip) y llega a tensiones mayores con un atenuador; con 11 dB el rango recomendado es
//   de 150 a 2450 mV, y fuera de él (cerca de 0 V y arriba de ~74 % de la escala) la conversión no
//   es lineal (ESP-IDF v4.4.7, «ADC Attenuation» y «ADC Calibration»; copia en
//   catalogo-30/analogica/evidencia/fuentes/espidf-v4.4.7-esp32-adc.html, sha256 8927d461…c25e).
//   Por eso la escala es la del conversor y no los volts ni el giro. Dar vuelta los extremos no
//   rompe nada: sólo cambia hacia qué lado se gira.
// - El cursor es una ENTRADA ANALÓGICA: el núcleo sólo se lo deja asignar a un pin con conversor
//   (`asignarPin`), que en el ESP32 son los seis del ADC1 (`placas.ts`).
// - Y además pide un pin SIN SALIDA (`requierePinSinSalida`; decisión del dueño del 2026-12-05,
//   «sí a las cuatro del potenciómetro y la LDR», recomendada por la revisión eléctrica de la
//   familia D, firmada el mismo día): si el pin quedara como salida por error con el cursor en un
//   extremo, el pin y el riel se pelearían sin resistencia en el medio. En el ESP32 eso deja
//   GPIO34, 35, 36 y 39 (los del ADC1 que no pueden ser salida); GPIO32 y 33 dan `PIN_CON_SALIDA`,
//   que bloquea. Sale de la capacidad `salidaDigital` del pin, no de una lista. En el UNO el
//   núcleo modela A0-A5 como pines sólo analógicos (`salidaDigital: false`), así que siguen
//   sirviendo; que en el chip también puedan ser salida queda para la revisión del par en el UNO.
// - Capacidad `posicion` en `porcentaje` (D3 del dueño: porcentaje de la escala, con un id de
//   capacidad propio). 0 % = el cursor en el extremo de GND, 100 % = en el de la lógica. Es la
//   escala de la placa, no el giro: en el ESP32 el conversor no es parejo cerca de los extremos.
// - Sin datos eléctricos del modelo (valor nominal, potencia): eso es de la revisión eléctrica por
//   par. La de (potenciometro, esp32-devkit-v1) la firmó el dueño el 2026-12-05 (CK-FAMILIA-D,
//   `conocimiento/anexos/revision-electrica.ts`): pote lineal de 10 kΩ. En el UNO no hay.
export const POTENCIOMETRO: ComponenteDatos = {
  id: "potenciometro",
  clase: "entrada",
  terminales: [
    { id: "vcc", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "VLOGICA" },
    { id: "senal", rol: "senal", electrica: "analogica", direccion: "entrada", requierePinSinSalida: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [
    {
      id: "posicion",
      magnitud: "porcentaje",
      unidad: "porcentaje",
      rango: { min: { valor: 0, unidad: "porcentaje", magnitud: "porcentaje" }, max: { valor: 100, unidad: "porcentaje", magnitud: "porcentaje" } },
      lectura: {
        terminal: "senal",
        mecanismo: "analogica",
        curva: {
          forma: "proporcional",
          puntos: [
            { escala: 0, valor: { valor: 0, unidad: "porcentaje", magnitud: "porcentaje" } },
            { escala: 1, valor: { valor: 100, unidad: "porcentaje", magnitud: "porcentaje" } },
          ],
        },
      },
    },
  ],
  requisitos: [],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// Fotorresistencia (LDR) SUELTA, tanda 3, corte 2 (decisiones del dueño del 2026-12-04 y del
// 2026-12-05; addendum «sueltas primero», opción (b)). Es la mitad de un divisor de tensión: la LDR
// va entre la lógica y la señal, y una resistencia FIJA entre la señal y GND. Sin la fija, el pin
// queda tirado a la lógica y lee siempre arriba.
// - Una pata a `VLOGICA` (3,3 V en el ESP32) y la otra a una ENTRADA ANALÓGICA sin salida
//   (`requierePinSinSalida`, la misma razón que el cursor del potenciómetro; en el ESP32 deja GPIO34,
//   35, 36 y 39, decisión del dueño del 2026-12-05).
// - La fija es el requisito `resistencia-pull`: 4,7 kΩ (decisión del dueño del 2026-12-05, no
//   10 kΩ) `hacia: "GND"`. El núcleo verifica que esté y sea de ESTA LDR, no su valor ni que su
//   otra pata llegue a GND (la IR no tiene nodos de riel: deuda LDR-PULL-01). El dibujo de esa pata
//   sale del mismo `hacia`.
// - Capacidad `luz` en `porcentaje` de la escala (D3). Con la LDR arriba y la fija abajo, más luz =
//   menos resistencia de la LDR = más tensión en el punto medio = más cuentas: la curva SUBE, y la
//   admisión rechaza una curva que contradiga `hacia` (addendum §3). 0 % = el pin en GND (oscuridad
//   total), 100 % = el pin en la lógica. Es la escala del conversor, no lux: la LDR no es lineal y
//   cada modelo es distinto.
// - Montada al revés (la fija arriba, la LDR abajo) la lectura anda pero al revés, y eso no se ve
//   desde el software: la pieza lo AVISA (`montaje-invertido-no-detectable`, texto de autocontrol).
// - Una LDR sin marca se trata como una GL5528 (decisión del dueño del 2026-12-05). Ese dato es de la
//   revisión eléctrica por par: la de (ldr, esp32-devkit-v1) la firmó el dueño el 2026-12-05
//   (CK-FAMILIA-D, `conocimiento/anexos/revision-electrica.ts`). En el UNO no hay.
export const LDR: ComponenteDatos = {
  id: "ldr",
  clase: "entrada",
  terminales: [
    { id: "alimentacion", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "VLOGICA" },
    { id: "senal", rol: "senal", electrica: "analogica", direccion: "entrada", requierePinSinSalida: true },
  ],
  capacidades: [
    {
      id: "luz",
      magnitud: "porcentaje",
      unidad: "porcentaje",
      rango: { min: { valor: 0, unidad: "porcentaje", magnitud: "porcentaje" }, max: { valor: 100, unidad: "porcentaje", magnitud: "porcentaje" } },
      lectura: {
        terminal: "senal",
        mecanismo: "analogica",
        curva: {
          forma: "proporcional",
          puntos: [
            { escala: 0, valor: { valor: 0, unidad: "porcentaje", magnitud: "porcentaje" } },
            { escala: 1, valor: { valor: 100, unidad: "porcentaje", magnitud: "porcentaje" } },
          ],
        },
      },
    },
  ],
  requisitos: [{ tipo: "resistencia-pull", enTerminal: "senal", spec: { tipoComponente: "resistencia", valor: { valor: 4700, unidad: "ohm", magnitud: "resistencia" }, hacia: "GND" } }],
  // Lo que el motor no puede ver: la LDR y la fija cambiadas de lugar dan una lectura al revés
  // (deuda D2-MONTAJE-01). Avisa con el texto de autocontrol; no bloquea.
  avisos: ["montaje-invertido-no-detectable"],
  // La validez eléctrica por placa sale de la revisión por par, no de esta lista (ver `INTERRUPTOR`).
  compatibilidades: { placas: ["esp32-devkit-v1", "arduino-uno"] },
}

// Sensor de temperatura LM35 SUELTO (TO-92, tres patas, sin plaquita), lectura analógica de la
// tanda 3. Revisión: catalogo-30/revisiones/REVISION-LM35-ESP32.md (PROPUESTA, sin firmar), con la
// hoja de Texas Instruments SNIS159H (sha256 889c0c94…cbf1). Decisiones del dueño del 2026-12-05:
// D4 milivoltios calibrados; atenuación de 2,5 dB sólo para el LM35; 2 kΩ en serie entre la salida
// y el pin; se aprueban LM35DZ, CZ y CAZ de TI; y el aviso de su margen. Del 2026-12-06: un LM35
// sin logo de TI no está aprobado; el texto del aviso dice unos 4 °C (pedagogia-es-AR.ts); y entre
// 2 y 10 °C (debajo de la zona de 2,5 dB) se genera sin aviso, por ahora: límite conocido.
// - No es un divisor ni una pieza pasiva: es un circuito integrado que entrega en `senal` una
//   tensión ABSOLUTA, 10 mV/°C (TI, ec. (1)), que no depende de con cuánto se lo alimenta. Por eso
//   su curva es `lineal-en-tension` (0 V = 0 °C, 1 V = 100 °C) y no `proporcional`.
// - `vcc` a `V5` (VIN en el ESP32): la hoja pide de 4 a 30 V (TI §6.3); a 3,3 V no garantiza nada.
//   Su salida no es la tensión de la alimentación (sale de una etapa interna: 1,0 V a 100 °C), así
//   que NO declara `nivelDeSalida`: no pide adaptar el nivel.
// - La señal sólo a un pin sin salida (`requierePinSinSalida`, igual que el potenciómetro): en el
//   ESP32, GPIO34, 35, 36 y 39.
// - Requisito `resistencia-serie` de 2 kΩ en la señal (decisión del dueño): la resistencia de
//   aislamiento de la hoja (TI Fig. 12) y, si la pieza quedó dada vuelta, un límite a la corriente
//   hacia el pin. No hace segura una tensión mayor a 3,6 V: eso lo ataja medir la salida antes de
//   conectarla (texto base de la revisión). El núcleo verifica que esté y sea propia, no su valor.
// - Capacidad `temperatura` en `celsius` (la misma del DHT22: cambiar uno por el otro conserva la
//   regla), con rango 2-100 °C: el piso del circuito básico (TI Fig. 14) y el techo del LM35DZ.
// - Avisa `exactitud-limitada`: con 2,5 dB el conversor del ESP32 se corre hasta ±30 mV, unos
//   ±3 °C (Datasheet v5.3, Tabla 4-4), más lo del sensor. El texto recomienda el DHT22.
// - Sólo ESP32: el UNO no tiene un conversor que entregue tensión (y no tiene revisión).
export const LM35: ComponenteDatos = {
  id: "lm35",
  clase: "entrada",
  terminales: [
    { id: "vcc", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5" },
    { id: "senal", rol: "senal", electrica: "analogica", direccion: "entrada", requierePinSinSalida: true },
    { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" },
  ],
  capacidades: [
    {
      id: "temperatura",
      magnitud: "temperatura",
      unidad: "celsius",
      rango: { min: { valor: 2, unidad: "celsius", magnitud: "temperatura" }, max: { valor: 100, unidad: "celsius", magnitud: "temperatura" } },
      lectura: {
        terminal: "senal",
        mecanismo: "analogica",
        curva: {
          forma: "lineal-en-tension",
          puntos: [
            { tension: { valor: 0, unidad: "volt", magnitud: "tension" }, valor: { valor: 0, unidad: "celsius", magnitud: "temperatura" } },
            { tension: { valor: 1, unidad: "volt", magnitud: "tension" }, valor: { valor: 100, unidad: "celsius", magnitud: "temperatura" } },
          ],
        },
      },
    },
  ],
  requisitos: [{ tipo: "resistencia-serie", enTerminal: "senal", spec: { tipoComponente: "resistencia", valor: { valor: 2000, unidad: "ohm", magnitud: "resistencia" } } }],
  avisos: ["exactitud-limitada"],
  compatibilidades: { placas: ["esp32-devkit-v1"] },
}

// Rama de integración para la prueba en placa (2026-12-05): primero las piezas de la cadena de la
// llave, después las de la cadena analógica, cada grupo en el orden que tenía en su rama. El LM35
// (2026-12-06) va al final, donde lo puso su rama. El RCWL-1601 (integración 2, 2026-12-06) va
// después del LM35: en su rama también es la última pieza.
export const COMPONENTES_CATALOGO_MINIMO: readonly ComponenteDatos[] = [LED, RESISTENCIA, PULSADOR, DHT22, NTC, INTERRUPTOR, DHT11, HCSR04, SERVO_SG90, SENSOR_INCLINACION, FINAL_DE_CARRERA, REED, BOYA, TRANSISTOR_PN2222A, DIODO_1N4007, BUZZER_ACTIVO_5V, VENTILADOR_5V, POTENCIOMETRO, LDR, LM35, RCWL1601]

// Sólo °C↔°F (T_diseno_consolidado.md §4.1: "unidades? ... sólo °C↔°F"). Ningún
// componente shippeado usa Fahrenheit hoy — esta conversión existe para que la rama B
// de `reemplazarSensor` sea demostrable con datos reales de conversión, aunque el
// sensor que la ejercita (`sensor-temp-f`) es un fixture de TEST, no de catálogo
// shippeado (T_diseno_consolidado.md §4.3).
export const CONVERSIONES_UNIDAD_MINIMAS: readonly ConversionUnidad[] = [
  { de: "celsius", a: "fahrenheit", magnitud: "temperatura", factor: 1.8, offset: 32 },
  { de: "fahrenheit", a: "celsius", magnitud: "temperatura", factor: 5 / 9, offset: -32 * (5 / 9) },
]

// 2.0.0 — Component System Foundation #1: cambio único y coordinado del dominio de
// identidad (hash semántico sin presentación, terminales de potencia, `asignable`
// derivado, requisito con `Cantidad`, acciones declaradas). Ver `identidad-catalogo.ts`.
// 2.1.0 — Semantic Vertical #3: `DEFINICIONES_ACCION` declara la relación complementaria
// encender ↔ apagar (de ella se deriva el reposo de una regla de nivel). Cambia el
// significado de una regla con `apagar`: los proyectos creados con 2.0.0 lo muestran con
// `CATALOGO_CAMBIO_DETECTADO` (no se migran, `createdWith` no se reescribe).
// 2.2.0 — Component Knowledge D0: se agrega `interruptor` (cambio MENOR: se suma un tipo sin
// cambiar el significado de los existentes). Los proyectos creados con 2.1.0 lo ven con
// `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe ni se migra).
// 2.3.0 — CK-CG1: `Capacidad.lectura` (cómo se obtiene la capacidad: protocolo, intervalo mínimo,
// espera tras el encendido), registro de protocolos en el hash, `pullUpExterno`, DATA del DHT22
// bidireccional y GPIO12 con `strappingVddSdio`. Cambio MENOR, mismo criterio que 2.1.0: cambia
// el significado de piezas existentes (el DHT22 en GPIO34-39 o GPIO12 deja de estar listo); los
// proyectos 2.2.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// 2.4.0 — CK-CG2: se agrega `dht11` (módulo DFRobot Gravity) con el protocolo `bus-unico-dht11` en el
// registro. Cambio MENOR, mismo criterio que 2.2.0: se suma un tipo sin cambiar el significado de los
// existentes; el hash cambia porque el registro de protocolos entra al hash. Los proyectos 2.3.0 lo
// ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe ni se migra).
// 2.5.0 — CK-HCSR04: se agrega `hcsr04` (ultrasónico clásico de 5 V) con el protocolo `pulso-eco` en
// el registro, `Terminal.nivelDeSalida` (entra al hash), `LecturaDeCapacidad.terminalDeDisparo` y el
// requisito `adaptacion-nivel`. Cambio MENOR, mismo criterio que 2.2.0 y 2.4.0: se suma un tipo sin
// cambiar el significado de los existentes (ninguna pieza anterior declara los campos nuevos). Los
// proyectos 2.4.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// 2.6.0 — CK-SERVO: se agrega `servo-sg90` con las acciones complementarias `mover` ↔ `volver` en el
// registro, la magnitud `angulo` en `grado`, y tres campos nuevos de la pieza que entran al hash:
// `propiedades` (las dos posiciones), `maximoPorProyecto` y `avisos`. Cambio MENOR, mismo criterio
// que 2.2.0, 2.4.0 y 2.5.0: se suma un tipo sin cambiar el significado de los existentes (ninguna
// pieza anterior declara los campos nuevos ni ofrece las acciones nuevas). Los proyectos 2.5.0 lo
// ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// 2.7.0 — Codegen servo: `ComponenteDatos.escritura` (cómo se le escribe un estado a la pieza: protocolo,
// período y anchos de pulso) y el registro de protocolos de escritura, los dos en el hash. El
// `servo-sg90` declara `pulso-de-posicion`. Cambio MENOR, mismo criterio que 2.3.0: ninguna pieza
// anterior declara el campo nuevo; el hash cambia para todos porque el registro entra al hash.
// Los proyectos 2.6.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// 2.8.0 — U-1 (Arduino UNO): D0 y D1 llevan `uartUsb` (el puerto serie del USB), D13 lleva la
// restricción nueva `ledDePlaca` y los tres salen del reparto automático. No se suma ni se quita
// ninguna pieza. Cambio MENOR, mismo criterio que 2.3.0: cambia el significado de una placa
// existente (un proyecto en UNO con algo en D0, D1 o con una entrada en D13 pasa a mostrar un
// aviso, sin dejar de estar listo); `restricciones` y `enPoolAutomatico` entran al hash. El ESP32
// no cambia. Los proyectos 2.7.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith`
// no se reescribe).
// 2.9.0 — Familia A (tanda 1 de la meta de 30 piezas): se agregan `sensor-inclinacion`,
// `final-de-carrera`, `reed` y `boya`, con la misma forma que el `interruptor` (contacto seco a GND
// con pull-up interno). Cambio MENOR, mismo criterio que 2.2.0: se suman tipos sin cambiar el
// significado de los existentes ni del registro. Sin revisión eléctrica firmada no son oficiales ni
// generan programa. Los proyectos 2.8.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo;
// `createdWith` no se reescribe).
// 2.10.0 — CK-FAMILIA-A, recomendación 2 (firmada por el dueño el 2026-12-04): GPIO0 del ESP32 lleva
// la restricción nueva `arranqueEnBajoSinPrograma` (en bajo al arrancar, la placa no corre el
// programa; ESP32 Series Datasheet v5.3, Tablas 3-1 y 3-3), y un terminal con `requierePullUpInterno`
// en ese pin da `PIN_ARRANQUE_CON_CONTACTO`, que bloquea. No se suma ni se quita ninguna pieza.
// Cambio MENOR, mismo criterio que 2.8.0: cambia el significado de una placa existente (un proyecto
// en ESP32 con un pulsador, un interruptor o una pieza de la familia A en GPIO0 deja de estar listo;
// se sigue cargando: el motivo es `representable`). El UNO no cambia. Los proyectos 2.9.0 lo ven con
// `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// De acá en adelante hubo DOS historias en paralelo, que salieron del mismo punto (la 2.10.0, en la
// escritura por nivel, 159c06a) y numeraron 2.11.0 y 2.12.0 cada una por su lado, con hashes
// distintos. Se dejan las dos tal cual, primero la de la llave y después la analógica; la 2.13.0, al
// final, las une.
// Cadena de la llave (feat/llave-ventilador):
// 2.11.0 — Llave con transistor (rama del buzzer, decisiones del dueño del 2026-12-05). Una sola
// versión para toda la rama; se fue armando por cortes:
// - L1: los pines del ESP32 que quedan en alto entre el reset y el programa (GPIO0, 1, 3, 5, 14 y 15)
//   llevan la restricción nueva `altoAlArrancar`, y el dato del terminal `nivelActivo` entra al
//   hash. Un terminal con `nivelActivo: "alto"` en uno de esos pines da `PIN_ACTIVA_CARGA_AL_ARRANCAR`
//   (bloquea). Ninguna pieza existente declara `nivelActivo`: ninguna cambia de significado. El UNO
//   no cambia.
// - L2: se agregan `transistor-pn2222a` y `diodo-1n4007` (pasivos de la llave), con los roles nuevos
//   `base`, `colector` y `emisor` y el aviso de pieza `patas-segun-modelo`. Ninguna pieza anterior
//   usa los roles ni el aviso nuevos. Sin revisión eléctrica firmada no son oficiales.
// - L5: se agrega `buzzer-activo-5v`, la primera pieza que pide `llave-transistor` y
//   `diodo-de-rueda-libre` y que declara `nivelActivo`. Sin revisión eléctrica firmada no es oficial.
// Cambio MENOR, mismo criterio que 2.8.0 y 2.10.0: cambia el significado de una placa existente. Los
// proyectos 2.10.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// 2.12.0 — Ventilador de 5 V (corte L6 de la llave con transistor; decisión del dueño del 2026-12-04:
// suelto, con la misma llave y diodo obligatorio). Se agrega `ventilador-5v`, la segunda pieza que
// pide `llave-transistor` y `diodo-de-rueda-libre`, con la misma forma que el buzzer. No cambia el
// registro ni ninguna placa. Cambio MENOR, mismo criterio que 2.2.0 y 2.9.0: se suma un tipo sin
// cambiar el significado de los existentes. Sin revisión eléctrica firmada no es oficial. Los
// proyectos 2.11.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// Cadena analógica (feat/analogica-revision), con su propia 2.11.0 y su propia 2.12.0:
// 2.11.0 — Lectura analógica, corte 1 (tanda 3 de la meta de 30 piezas; decisiones del dueño del
// 2026-12-04: D2 piezas sueltas primero, D3 porcentaje de la escala): `LecturaDeCapacidad` pasa a
// tener dos formas, la de `protocolo` (igual que antes) y la `analogica` (terminal + curva), con el
// registro `CURVAS_ANALOGICAS` en el hash (hoy sólo `proporcional`). Se agrega `potenciometro`.
// Cambio MENOR, mismo criterio que 2.4.0 y 2.7.0: se suma un tipo sin cambiar el significado de los
// existentes (ninguna pieza anterior declara una lectura analógica; el NTC sigue sin lectura); el
// hash cambia para todos porque el registro entra al hash. Sin revisión eléctrica firmada el
// potenciómetro no es oficial ni genera programa. Los proyectos 2.10.0 lo ven con
// `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// Dentro de la misma 2.11.0 (una sola versión para toda la rama de la lectura analógica, pedido
// del 2026-12-05): el cursor suma `requierePinSinSalida`, que entra al hash con la pieza. Ninguna
// pieza anterior lo declara, así que sin el potenciómetro el hash sigue dando la 2.10.0.
// 2.12.0 — Lectura analógica, corte 2 (LDR suelta; decisiones del dueño del 2026-12-05: fija de
// 4,7 kΩ, sólo GPIO34/35/36/39, una LDR sin marca es una GL5528, capacidad `luz` en porcentaje): se
// agrega `ldr`, que declara el requisito `resistencia-pull` con su riel (`spec.hacia`, entra al hash
// con la pieza). Cambio MENOR, mismo criterio que 2.2.0 y 2.9.0: se suma un tipo sin cambiar el
// significado de los existentes (ninguna pieza anterior declara `resistencia-pull`; su evaluador no
// entra al hash), así que sin la LDR el hash sigue dando la 2.11.0. Sin revisión eléctrica firmada
// la LDR no es oficial ni genera programa. Los proyectos 2.11.0 lo ven con
// `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// 2.13.0 — Integración de las dos cadenas para la sesión de prueba en placa (rama
// integracion/sesion-placa, 2026-12-05): todas las piezas de las dos, sin cambiar ninguna. Ninguna
// de las dos 2.12.0 es anterior a la otra, así que la unión no puede llevar ninguno de esos dos
// números: es una versión nueva, con su propio hash. Cambio MENOR, mismo criterio que 2.2.0 y 2.9.0:
// se suman tipos sin cambiar el significado de los existentes. Los proyectos de cualquier versión
// anterior (la 2.5.0 publicada en main, o las 2.11.0/2.12.0 de cada cadena) lo ven con
// `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// La rama del LM35 (feat/analogica-lm35) salió de la punta analógica (su 2.12.0) y numeró su propia
// 2.13.0, con otro hash que la 2.13.0 de arriba:
// 2.13.0 — Lectura analógica, LM35 suelto (decisiones del dueño del 2026-12-05: D4 milivoltios
// calibrados, 2,5 dB, 2 kΩ en serie, LM35DZ/CZ/CAZ de TI): el registro `CURVAS_ANALOGICAS` suma la
// forma `lineal-en-tension` (tensión absoluta en volts) y se agrega `lm35`, con el aviso nuevo
// `exactitud-limitada`. Cambio MENOR, mismo criterio que 2.4.0 y 2.11.0: se suma un tipo sin cambiar
// el significado de los existentes (ninguna pieza anterior usa la forma nueva); el hash cambia para
// todos porque el registro de curvas entra al hash, así que sin el LM35 el hash ya no da la 2.12.0:
// da la 2.12.0 sólo si además se saca la forma nueva del registro (lo fija `lm35-esp32.test.mjs`).
// Sin revisión eléctrica firmada el LM35 no es oficial ni genera programa. Los proyectos 2.12.0 lo
// ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// 2.15.0 — Integración del LM35 en la rama de la sesión de prueba (2026-12-06): la 2.13.0 de la
// integración más la 2.13.0 del LM35, sin cambiar ninguna pieza. Ninguna de las dos 2.13.0 es
// anterior a la otra, así que la unión es una versión nueva; la 2.14.0 ya la usa otra rama sin
// mergear (RCWL-1601), así que salta a la 2.15.0. Cambio MENOR, mismo criterio que la 2.13.0 de la
// integración: se suman tipos y una forma de curva sin cambiar el significado de los existentes. Los
// proyectos de cualquier versión anterior (la 2.5.0 publicada en main, o las de cada cadena) lo ven
// con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se reescribe).
// La cadena del Echo y del RCWL-1601 (feat/rcwl-1601-v2) salió de la familia A después de la 2.10.0
// (a3606dd, que esta rama ya tenía) y numeró su 2.16.0 y su 2.17.0:
// 2.16.0 — Echo en GPIO0 (OK falso hallado el 2026-12-06, en revisión de tecnia-bot-67): el Echo del
// HC-SR04 declara `Terminal.bajoEnReposo` (entra al hash) y en un pin `arranqueEnBajoSinPrograma` da
// `PIN_ARRANQUE_EN_BAJO`, que bloquea. Antes, con Echo en GPIO0 el proyecto quedaba listo con sólo
// el `PIN_STRAPPING` informativo, aunque la placa arrancaría en modo de descarga (inferido de la
// hoja del ESP32, no medido). Se salta de la 2.10.0 a
// la 2.16.0 a propósito: de la 2.11.0 a la 2.15.0 las usan otras ramas. `anterior` es la 2.10.0. No
// se suma ni se quita ninguna pieza. Cambio MENOR, mismo criterio que 2.10.0: un proyecto en ESP32
// con Echo en GPIO0 deja de estar listo (se sigue cargando: el motivo es `representable`). El UNO
// no cambia. Los proyectos 2.10.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo;
// `createdWith` no se reescribe).
// 2.17.0 — Familia E, fila E1: se agrega `rcwl1601` (ultrasónico de 3,3 V) con la MISMA lectura
// `pulso-eco` y el MISMO requisito `adaptacion-nivel` que el clásico; su VCC va a `V3` y por eso el
// divisor no hace falta. Cambio MENOR, mismo criterio que 2.5.0: se suma un tipo sin cambiar el
// significado de los existentes (el HC-SR04 declara el mismo dato que antes). Historia: la pieza se
// cortó primero sobre main como 2.14.0 (con `anterior` 2.5.0, rama `feat/rcwl-1601`); se rehízo
// sobre la 2.16.0 para que el Echo del HC-SR04 en GPIO0 ya esté bloqueado. La 2.14.0 queda como la
// de aquel corte y la 2.15.0 la usa otra rama: ésta toma la 2.17.0. `anterior` es la 2.16.0. Los
// proyectos 2.16.0 lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo; `createdWith` no se
// reescribe). La regla nueva `ALIMENTACION_FUERA_DE_RIEL` es del motor, no del catálogo: no entra al
// hash. La misma 2.17.0 suma el campo OPCIONAL de placa `umbralAltoDeEntrada` (ESP32 0,75, UNO 0,6;
// `placas.ts`), que sí entra al hash: cambio menor, ninguna placa cambia lo que ya declaraba. Sin la
// pieza y sin el campo, el hash es exactamente el de la 2.16.0. Y la misma 2.17.0 declara
// `bajoEnReposo` en el Echo del RCWL-1601 (entra al hash): con Echo en GPIO0 del ESP32 da
// `PIN_ARRANQUE_EN_BAJO`, igual que el clásico desde la 2.16.0. La 2.17.0 todavía no salió de esta
// rama: lo absorbe sin subir de número.
// 2.18.0 — Integración del RCWL-1601 en la rama de la sesión de prueba 2 (2026-12-06): la 2.15.0 de
// la integración más la 2.17.0 de feat/rcwl-1601-v2 (que trae la 2.16.0), sin cambiar ninguna pieza.
// Ninguna de las dos es anterior a la otra, así que la unión es una versión nueva; la 2.16.0 y la
// 2.17.0 ya son de esa cadena, así que salta a la 2.18.0. Cambio MENOR, mismo criterio que la 2.15.0:
// se suman un tipo, un dato de terminal (`bajoEnReposo`) y un campo opcional de placa
// (`umbralAltoDeEntrada`) sin cambiar el significado de los existentes salvo el Echo en GPIO0, que
// deja de estar listo (como en la 2.16.0). Los proyectos de cualquier versión anterior (la 2.5.0
// publicada en main, o las de cada cadena) lo ven con `CATALOGO_CAMBIO_DETECTADO` (informativo;
// `createdWith` no se reescribe).
export const VERSION_CATALOGO_MINIMO = "2.18.0"
