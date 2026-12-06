// Identidad semántica de placa — Gate 1 (OD-01) de "Programación por Intención".
//
// QUÉ RESUELVE. `circuito.ts.Placa` (circuito.ts:213-764) mezcla en un solo objeto tres
// capas: identidad física/eléctrica (pools de pines, constraints, rieles, adcMax),
// identidad de render Wokwi (tag, escala, anchoColumna, métodos pinWokwi/rielWokwi) y
// prosa de rechazo en español (motivoRechazo/notaDePin). Este módulo separa SÓLO la
// capa 1 + una referencia opaca (como DATO, nunca como método) a la capa 2, y deja la
// capa 3 fuera: los motivos estructurados son responsabilidad de este y otros
// validadores del núcleo, la prosa es una proyección de UI que los traduce.
//
// Detalle completo, evidencia file:line y las secciones obligatorias del contrato en
// `docs/programacion-intencion/BOARD-CONTRACT.md`. Decisión registrada como OD-01 en
// `docs/programacion-intencion/DECISIONS.md`.
//
// NO se toca `circuito.ts` (prohibido en Fase 1): este archivo es dato declarativo
// nuevo, comparado contra `circuito.ts.PLACAS` por un test de caracterización
// (`tests/nucleo-placas.test.mjs`), nunca una copia que lo reemplace.

import type { Motivo } from "./motivos.ts"

// ════════════════════════════════════════════════════════════════════════════════════
// Tipos
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * El banco al que pertenece un pin. Igual que `circuito.ts:183`: en el ESP32 hay un solo
 * banco ("GPIO"); en el UNO, D4 y A4 son pines DISTINTOS que sólo comparten el número 4.
 */
export type Banco = "GPIO" | "D" | "A"

/**
 * Las únicas cuatro restricciones con evidencia real hoy (`circuito.ts:336-348`): enum
 * CERRADO para Fase 1 (decisión R5/orquestador — si Fase 2+ agrega ESP8266/Bhoot y
 * aparece una restricción nueva, se reabre esta decisión con evidencia, no antes).
 *
 * CK-CG1 reabrió el enum con evidencia: `strappingVddSdio` = el nivel del pin al reset elige
 * la tensión de la flash (Espressif, ESP32 Series Datasheet v5.3, §3.2). Revisión humana del
 * 2026-10-06 (R4).
 *
 * U-1 (Arduino UNO) lo reabrió otra vez: `ledDePlaca` = el pin tiene conectado el LED que la
 * placa trae soldado (el «L» del UNO, en D13). Como salida anda igual; como entrada puede leer
 * mal. Evidencia: esquemático UNO-TH_Rev3e y Arduino, «Digital Pins» («harder to use as a
 * digital input»). Reabierto con el visto bueno del dueño del 2026-12-04.
 *
 * CK-FAMILIA-A lo reabrió una vez más: `arranqueEnBajoSinPrograma` = si el pin está en BAJO
 * cuando la placa arranca, la placa no corre el programa (entra en modo de descarga). Evidencia:
 * Espressif, ESP32 Series Datasheet v5.3, Tablas 3-1 (GPIO0 con pull-up por defecto) y 3-3 (con
 * GPIO0 = 0 arranca en «Joint Download Boot»). Decisión del dueño del 2026-12-04 (recomendación 2
 * de la revisión de la familia A, firmada).
 *
 * La llave con transistor (corte L1) lo reabrió otra vez: `altoAlArrancar` = el pin queda en ALTO
 * entre el reset y el momento en que corre el programa, por un pull-up interno o porque es la
 * salida de la UART. Una pieza que se activa con el pin en alto se prendería sola al enchufar la
 * placa o al resetearla. Evidencia: Espressif, ESP32 Series Datasheet v5.3, Tabla 3-1 y tabla
 * IO_MUX («At Reset / After Reset»). Decisión del dueño del 2026-12-05 (decisión 3 de la llave:
 * bloquear GPIO0, 1, 3, 5, 14 y 15 para la base).
 */
export type Restriccion = "soloEntrada" | "strapping" | "flashReservado" | "uartUsb" | "strappingVddSdio" | "ledDePlaca" | "arranqueEnBajoSinPrograma" | "altoAlArrancar"

/** Capacidades eléctricas del pin. `touch` se DIFIERE (ningún proyecto lo usa hoy). */
export interface Capacidades {
  readonly entradaDigital: boolean
  readonly salidaDigital: boolean
  readonly pwm: boolean
  readonly adc: boolean
  readonly touch: boolean
}

/** En qué pool(es) automático(s) entra el pin — distinto de "existe" (ver BOARD-CONTRACT §5/§9). */
export interface PoolAutomatico {
  readonly digital: boolean
  readonly analogico: boolean
}

export interface RegistroPin {
  /** Clave estable: "GPIO23" (ESP32) · "D4"/"A4" (UNO). Nunca un número pelado. */
  readonly id: string
  readonly banco: Banco
  readonly numero: number
  /** Nombres alternativos impresos en la placa o usados por hardware ("RX2", "VP"). */
  readonly etiquetas: readonly string[]
  readonly capacidades: Capacidades
  readonly restricciones: readonly Restriccion[]
  readonly enPoolAutomatico: PoolAutomatico
}

/**
 * Backend de COMPILACIÓN (toolchain). No es significado del proyecto: no entra al
 * hash semántico. El elemento de render Wokwi ya NO vive acá: es dato de
 * representación (`conocimiento/anexos/representacion.ts`, D-09 del Decision Freeze).
 */
export interface BackendsPlaca {
  readonly platformio: {
    readonly board: string
    readonly platform: string
    readonly framework: string
    /**
     * Codegen servo: temporizadores que el core de ESTA plataforma, en ESTA versión, le ofrece al
     * programa para generar una señal que se repite sola. Es un hecho del toolchain, como la
     * versión de arriba, y va atado a ella: si la plataforma cambia de versión hay que volver a
     * comprobarlo. Un backend de escritura (`codegen/escrituras.ts`) dice cuál necesita y se elige
     * por este id; sin el id, la placa no tiene ese backend y el generador falla cerrado.
     */
    readonly temporizadores?: readonly string[]
    /**
     * U-5a: pines por los que sale cada temporizador de `temporizadores`, cuando NO sale por
     * cualquiera. La clave es el id del temporizador; cada valor referencia un `RegistroPin.id`.
     * Es un hecho del chip y del core, atado a la versión de la plataforma igual que la lista de
     * arriba. Un temporizador sin entrada acá sale por cualquier pin que el backend acepte; uno
     * cuyo backend dice que sólo sale por sus salidas y no las tiene declaradas no genera
     * (`codegen/programa.ts` falla cerrado). `admitirPlaca` comprueba que el dato sea coherente.
     */
    readonly salidasDeTemporizador?: Readonly<Record<string, readonly string[]>>
    /**
     * Lectura analógica (corte 2): conversores que el core de ESTA plataforma, en ESTA versión, le
     * ofrece al programa para pasar una tensión a un número. Mismo criterio que `temporizadores`:
     * es un hecho del toolchain, atado a la versión de arriba; un backend de lectura analógica
     * (`codegen/conversores.ts`) se elige por este id, y sin el id la placa no tiene ese backend y
     * el generador falla cerrado. El tope del conversor NO va acá: es `adcMax`, que está en el hash.
     * LM35 (2026-12-05, D4 del dueño): el core 2.0.x del ESP32 ofrece además los milivoltios
     * calibrados (`analogReadMilliVolts`), que es otro conversor (`adc-mv-esp-arduino-2`): una
     * lectura en tensión absoluta usa ése; una en escala, el de cuentas.
     */
    readonly conversores?: readonly string[]
  }
}

/**
 * Terminal de potencia de la placa (D-05 del Decision Freeze): GND, 3V3, 5V, VIN.
 * Es un terminal FÍSICO y CONECTABLE (los terminales `riel-fijo` de los componentes
 * terminan acá) pero NO es un GPIO lógico: no está en `pines`, no se ofrece para
 * `AsignarPin` y una asignación a él se rechaza. physicalConnectable ≠ logicalAssignable.
 */
export interface TerminalPotencia {
  readonly id: "GND" | "3V3" | "5V" | "VIN"
  readonly rol: "tierra" | "alimentacion"
  /** Tensión nominal como `Cantidad` (magnitud `tension`, unidad `volt`). Ausente si
   * no hay un valor único honesto (p. ej. el VIN del UNO, entrada variable). */
  readonly tension?: { readonly valor: number; readonly unidad: "volt"; readonly magnitud: "tension" }
}

/** A qué terminal de potencia (o pin i2c) resuelve cada `destinoFijo` en ESTA placa. */
export interface DestinosDeRiel {
  readonly GND: TerminalPotencia["id"]
  readonly V3: TerminalPotencia["id"]
  readonly V5: TerminalPotencia["id"]
  readonly VLOGICA: TerminalPotencia["id"]
}

export interface Placa {
  /** Identidad semántica estable, kebab-case ASCII. Nunca se reutiliza. */
  readonly id: string
  readonly schemaVersion: string
  /** Alias humanos/LLM: vocabulario de ENTRADA, no significado (fuera del hash
   * semántico). Normalizados en la resolución, nunca en el dato. El nombre que ve la
   * docente vive en el anexo de pedagogía (D-10). */
  readonly alias: readonly string[]
  readonly backends: BackendsPlaca
  readonly voltaje: "3V3" | "5V"
  /** Tope de `analogRead`: 4095 en el ESP32, 1023 en el UNO (`circuito.ts:254,649,707`). */
  readonly adcMax: number
  readonly pines: readonly RegistroPin[]
  /** Referencian `RegistroPin.id`, nunca repiten el valor (evita una segunda fuente). */
  readonly i2c: { readonly sda: string; readonly scl: string }
  readonly terminalesDePotencia: readonly TerminalPotencia[]
  readonly destinosDeRiel: DestinosDeRiel
  /**
   * Familia E, fila E1 (2026-12-06), OPCIONAL: la tensión mínima que un pin de entrada lee
   * SEGURO como alto, como fracción de la tensión de la lógica (`VLOGICA`). Sale de la hoja
   * del microcontrolador; si no hay una hoja que lo diga claro, la placa no lo declara y nada
   * que dependa de él se afirma. `fraccionDeLogica` entra al hash semántico; `fuente` no (es la
   * cita, como `alias` es vocabulario).
   */
  readonly umbralAltoDeEntrada?: { readonly fraccionDeLogica: number; readonly fuente: string }
}

/**
 * Placa documentada (skill `placas`) pero fuera del set mínimo de Fase 1 — DEFER, no
 * UNKNOWN (B_board_design.md §4 punto 7). Sin pools de pines: agregarlos ahora sería
 * inventar datos de hardware que hoy sólo existen como prosa Markdown.
 */
export interface PlacaNoSoportada {
  readonly nombreVisible: string
  readonly alias: readonly string[]
}

export type ResultadoResolucionPlaca = { readonly ok: true; readonly id: string } | { readonly ok: false; readonly motivo: Motivo }

// ════════════════════════════════════════════════════════════════════════════════════
// Datos — ESP32 DevKit
//
// Todo con evidencia directa de circuito.ts (import dinámico, comparado en
// tests/nucleo-placas.test.mjs — el test COMPARA, no copia; ver B_board_design.md §6).
// ════════════════════════════════════════════════════════════════════════════════════

// circuito.ts:329 — pool digital automático, en orden de riesgo creciente.
const ESP32_POOL_DIGITAL: readonly number[] = [4, 5, 18, 19, 23, 25, 26, 27, 33, 13, 14, 15, 2]
// circuito.ts:330 — pool analógico automático.
const ESP32_POOL_ANALOGICO: readonly number[] = [34, 35, 36, 39, 32, 33]
// circuito.ts:334 — GPIOs que existen físicamente y NO son flash (unión con el set de abajo).
//
// D9 (PHASE_2_SLICE_1_HARDENING_DESIGN.md §1, gate final de hardening, 2026-09-29):
// SIN 37 y 38 — DIVERGE a propósito de `circuito.ts:334`, que sí los incluye en su
// `GPIO_VALIDOS` (ese archivo NO se toca, prohibido en Fase 1/2). A nivel chip existen
// como `SENSOR_CAPP`/`SENSOR_CAPN` (solo-entrada), pero NO salen a ningún pin del
// módulo WROOM que traen las escuelas — "un matiz honesto sobre 'son cuatro'"
// (`opencode/skills/esp32/SKILL.md:82-85`) y confirmado contra el bundle Wokwi real
// (`tests/circuito.test.mjs:2524-2527`: "GPIO37 y GPIO38 son SENSOR_CAPP/SENSOR_CAPN
// y el módulo WROOM no los expone... no se pueden 'mapear': no están"). Declararlos
// VALIDOS acá era mentirle al registro: esta placa (`esp32-devkit-v1`, no el chip
// desnudo) no los tiene. Asignarlos por operación da el mismo rechazo que cualquier
// otro pin inexistente (`PIN_INEXISTENTE_EN_PLACA`); un estado histórico con GPIO37/38
// se diagnostica con `PIN_INEXISTENTE_EN_DOCUMENTO` (D10, `validar-tecnico.ts`).
// Ningún test `tests/nucleo-*` (Phase 1, intocable) referencia 37/38 — verificado.
const ESP32_GPIO_VALIDOS: readonly number[] = [
  0, 1, 2, 3, 4, 5, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 23, 25, 26, 27, 32, 33, 34, 35, 36, 39,
]
// circuito.ts:336 — flash SPI: existen físicamente, `motivoRechazo` los frena ANTES que
// el chequeo de "no existe" (por eso van acá, no en GPIO_VALIDOS: circuito.ts los trata
// como un caso más específico que "no existe", nunca como "no existen").
const ESP32_GPIO_FLASH: readonly number[] = [6, 7, 8, 9, 10, 11]
// circuito.ts:338
//
// Deuda ESP-STRAP-05 (CK-CG1): Espressif también lista GPIO5 como strapping pin (ESP32 Series
// Datasheet v5.3, Tabla 3-1); este registro no lo marca. No se cambia acá: necesita su propia
// revisión.
const ESP32_GPIO_STRAPPING: readonly number[] = [0, 2, 12, 15]
// CK-CG1 (R4, revisión humana 2026-10-06): MTDI (GPIO12) elige la tensión de VDD_SDIO al reset;
// en alto, el LDO de 1,8 V (Espressif, ESP32 Series Datasheet v5.3, §3.2), y VDD_SDIO alimenta
// la flash. Un terminal elevado por un pull-up externo no puede ir acá
// (`catalogo.ts::evaluarRestriccionesPin`). Los demás strapping conservan su política.
const ESP32_GPIO_STRAPPING_VDD_SDIO: readonly number[] = [12]
// CK-FAMILIA-A (recomendación 2, firmada por el dueño el 2026-12-04): con GPIO0 en BAJO al arrancar
// el ESP32 entra en modo de descarga y no corre el programa (ESP32 Series Datasheet v5.3, Tablas 3-1
// y 3-3). Un contacto cerrado a GND en ese momento lo deja en bajo: un pull-up débil no le gana a un
// contacto directo a masa. Es SÓLO GPIO0 a propósito: en GPIO2 y GPIO12 un contacto cerrado al
// arrancar deja el mismo valor que su configuración por defecto (pull-down), y GPIO15 en bajo sólo
// silencia el mensaje de arranque (y, con GPIO5, cambia tiempos de SDIO esclavo, que esta placa no
// usa): en ninguno de los tres un contacto cerrado al arrancar frena el programa (§2 de
// REVISION-FAMILIA-A-ESP32.md, firmado). Lo consume `catalogo.ts::evaluarRestriccionesPin`.
const ESP32_GPIO_ARRANQUE_EN_BAJO_SIN_PROGRAMA: readonly number[] = [0]
// Llave con transistor, corte L1 (decisión 3 del dueño, 2026-12-05): pines que quedan en ALTO entre
// el reset y el programa. Espressif, ESP32 Series Datasheet v5.3, tabla IO_MUX, columnas «At Reset»
// y «After Reset»: con pull-up GPIO0, GPIO5 y GPIO15 (MTDO); GPIO14 (MTMS) con pull-up después del
// reset; GPIO1 (U0TXD) y GPIO3 (U0RXD) con pull-up, y GPIO1 queda además en su función 0, la UART que
// manda el mensaje de arranque. Los de pull-down (2, 4, 12, 13) dejan apagada a una pieza activa en
// alto: no van acá. Los ~75 µA de un pull-up entrando a una base por 330 Ω son ≥ 2,6 mA de colector
// con la ganancia mínima del PN2222A (CALCULADO en DISENO-LLAVE-TRANSISTOR.md §4.1; no medido).
// Lo consume `catalogo.ts::evaluarRestriccionesPin`, sólo para un terminal con `nivelActivo: "alto"`.
const ESP32_GPIO_ALTO_AL_ARRANCAR: readonly number[] = [0, 1, 3, 5, 14, 15]
// circuito.ts:344
const ESP32_GPIO_SOLO_ENTRADA: readonly number[] = [34, 35, 36, 39]
// circuito.ts:348
const ESP32_GPIO_UART_USB: readonly number[] = [1, 3]
// circuito.ts:627-630 — los únicos 4 GPIO que la placa NO serigrafía como "GPIO<n>".
const ESP32_ETIQUETAS_ALTERNATIVAS: Readonly<Record<number, string>> = { 16: "RX2", 17: "TX2", 36: "VP", 39: "VN" }

function crearPinEsp32(n: number): RegistroPin {
  const flash = ESP32_GPIO_FLASH.includes(n)
  const soloEntrada = ESP32_GPIO_SOLO_ENTRADA.includes(n)
  const strapping = ESP32_GPIO_STRAPPING.includes(n)
  const uartUsb = ESP32_GPIO_UART_USB.includes(n)
  const adc = ESP32_POOL_ANALOGICO.includes(n)
  const restricciones: Restriccion[] = []
  if (flash) restricciones.push("flashReservado")
  if (soloEntrada) restricciones.push("soloEntrada")
  if (strapping) restricciones.push("strapping")
  if (uartUsb) restricciones.push("uartUsb")
  if (ESP32_GPIO_STRAPPING_VDD_SDIO.includes(n)) restricciones.push("strappingVddSdio")
  if (ESP32_GPIO_ARRANQUE_EN_BAJO_SIN_PROGRAMA.includes(n)) restricciones.push("arranqueEnBajoSinPrograma")
  if (ESP32_GPIO_ALTO_AL_ARRANCAR.includes(n)) restricciones.push("altoAlArrancar")

  const salidaDigital = !soloEntrada
  const etiquetaAlternativa = ESP32_ETIQUETAS_ALTERNATIVAS[n]
  return {
    id: `GPIO${n}`,
    banco: "GPIO",
    numero: n,
    etiquetas: etiquetaAlternativa ? [`GPIO${n}`, etiquetaAlternativa] : [`GPIO${n}`],
    capacidades: {
      entradaDigital: true,
      salidaDigital,
      // circuito.ts no tiene poolPwm para el ESP32: "cualquier salida hace PWM" (ledc).
      pwm: salidaDigital,
      adc,
      touch: false,
    },
    restricciones,
    enPoolAutomatico: {
      digital: ESP32_POOL_DIGITAL.includes(n),
      analogico: ESP32_POOL_ANALOGICO.includes(n),
    },
  }
}

const ESP32_PINES: readonly RegistroPin[] = [...ESP32_GPIO_VALIDOS, ...ESP32_GPIO_FLASH]
  .sort((a, b) => a - b)
  .map(crearPinEsp32)

const PLACA_ESP32_DEVKIT_V1: Placa = {
  id: "esp32-devkit-v1",
  schemaVersion: "1.0.0",
  // B_board_design.md §3: alias humanos/LLM. Deliberadamente SIN "esp32dev" ni el
  // elemento Wokwi — ver la regla "backend id != alias implícito" (§4 punto 6) y los
  // tests platformio-id-no-es-semantico / wokwi-id-no-es-semantico.
  alias: ["esp32", "esp32 devkit", "devkit", "esp-32", "esp32 dev kit"],
  backends: {
    // `ledc-arduino-2`: la API LEDC del core Arduino 2.0.x (`ledcSetup`/`ledcAttachPin`/`ledcWrite`),
    // que es el que trae esta versión de la plataforma. Comprobado compilando (2026-12-03); el
    // core 3.x cambió esos nombres, así que subir la plataforma obliga a revisar este id.
    // `adc-esp-arduino-2` (lectura analógica, corte 2): la API del conversor del core Arduino 2.0.x
    // de Espressif (`analogReadResolution`, `analogSetPinAttenuation` con `ADC_11db`,
    // `analogRead`), leída en `esp32-hal-adc.c` de la 2.0.17 y comprobada compilando. Igual que el
    // temporizador: subir la plataforma obliga a revisar este id.
    platformio: { board: "esp32dev", platform: "espressif32@6.12.0", framework: "arduino", temporizadores: ["ledc-arduino-2"], conversores: ["adc-esp-arduino-2", "adc-mv-esp-arduino-2"] }, // ejemplos/blink-esp32/platformio.ini:4-6
  },
  voltaje: "3V3",
  adcMax: 4095, // circuito.ts:648
  pines: ESP32_PINES,
  i2c: { sda: "GPIO21", scl: "GPIO22" }, // circuito.ts:646
  // circuito.ts:656-667 (`rielWokwi` del ESP32): el riel de 5V sale por VIN ("VIN a
  // secas"), 3.3V por 3V3, y hay masa física (dos GND en la pieza: GND.1/GND.2 — eso es
  // representación, no semántica). No hay un pin "5V" separado en esta placa.
  terminalesDePotencia: [
    { id: "GND", rol: "tierra" },
    { id: "3V3", rol: "alimentacion", tension: { valor: 3.3, unidad: "volt", magnitud: "tension" } },
    { id: "VIN", rol: "alimentacion", tension: { valor: 5, unidad: "volt", magnitud: "tension" } },
  ],
  destinosDeRiel: { GND: "GND", V3: "3V3", V5: "VIN", VLOGICA: "3V3" },
  // EXTRAÍDO: Espressif, ESP32 Series Datasheet v5.3, Tabla 5-3 «DC Characteristics (3.3 V,
  // 25 °C)», V_IH mínimo = 0,75 × VDD (sha256 a7917e6b…6adf).
  umbralAltoDeEntrada: {
    fraccionDeLogica: 0.75,
    fuente: "Espressif, ESP32 Series Datasheet v5.3, Tabla 5-3 (V_IH mín. 0,75 × VDD), sha256 a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf",
  },
}

// ════════════════════════════════════════════════════════════════════════════════════
// Datos — Arduino UNO
// ════════════════════════════════════════════════════════════════════════════════════

// U-1: D13, D0 y D1 NO entran al reparto automático. `circuito.ts` (legacy congelado) los sigue
// ofreciendo, últimos de su lista; acá el bot ya no los elige solo. Siguen existiendo y se pueden
// elegir a mano. El orden de esta lista no importa: sólo marca `recomendado`.
const UNO_POOL_DIGITAL: readonly number[] = [2, 4, 7, 8, 12, 3, 5, 6, 9, 10, 11]
// D0 = RX y D1 = TX: el puerto serie que comparte el cable USB (esquemático UNO-TH_Rev3e).
const UNO_UART_USB: readonly number[] = [0, 1]
// D13: el LED «L» de la placa.
const UNO_LED_DE_PLACA: readonly number[] = [13]
// circuito.ts:362
const UNO_POOL_PWM: readonly number[] = [3, 5, 6, 9, 10, 11]
// circuito.ts:365
const UNO_POOL_ANALOGICO: readonly number[] = [0, 1, 2, 3, 4, 5]

function crearPinUnoDigital(n: number): RegistroPin {
  const pwm = UNO_POOL_PWM.includes(n)
  return {
    id: `D${n}`,
    banco: "D",
    numero: n,
    etiquetas: [`D${n}`],
    capacidades: { entradaDigital: true, salidaDigital: true, pwm, adc: false, touch: false },
    // El UNO no tiene flash reservada, ni strapping, ni pines de sólo entrada
    // (skills/placas/SKILL.md:133). Sí tiene tres pines con algo conectado en la placa (U-1):
    // D0 y D1 van al puerto serie del USB, D13 al LED «L». Los otros once quedan con la lista
    // vacía por dato, no por un default fantasma.
    restricciones: [...(UNO_UART_USB.includes(n) ? ["uartUsb" as const] : []), ...(UNO_LED_DE_PLACA.includes(n) ? ["ledDePlaca" as const] : [])],
    enPoolAutomatico: { digital: UNO_POOL_DIGITAL.includes(n), analogico: false },
  }
}

function crearPinUnoAnalogico(n: number): RegistroPin {
  return {
    id: `A${n}`,
    banco: "A",
    numero: n,
    etiquetas: [`A${n}`],
    // circuito.ts nunca trata un pin de poolAnalogico como digital (Sets separados por
    // banco): A0-A5 son entradas analógicas, no digitales, en este modelo.
    capacidades: { entradaDigital: false, salidaDigital: false, pwm: false, adc: true, touch: false },
    restricciones: [],
    enPoolAutomatico: { digital: false, analogico: UNO_POOL_ANALOGICO.includes(n) },
  }
}

const UNO_PINES: readonly RegistroPin[] = [
  ...Array.from({ length: 14 }, (_, n) => crearPinUnoDigital(n)), // D0-D13
  ...Array.from({ length: 6 }, (_, n) => crearPinUnoAnalogico(n)), // A0-A5
]

const PLACA_ARDUINO_UNO: Placa = {
  id: "arduino-uno",
  schemaVersion: "1.0.0",
  alias: ["uno", "arduino uno", "arduino", "arduino uno original", "arduino uno clon"],
  backends: {
    // ejemplos/blink-uno/platformio.ini:4-6 (board, platform, framework).
    // U-5a (decisión del dueño, 2026-12-04: el servo se maneja sin librería, con el temporizador
    // de 16 bits a mano). El id ata el supuesto de reloj: el driver da 50 Hz sólo a 16 MHz
    // (`boards.txt` del core: `uno.build.f_cpu=16000000L`). Ese temporizador sale únicamente por
    // D9 y D10: `variants/standard/pins_arduino.h` de atmelavr@5.2.0 pone `TIMER1A` y `TIMER1B` en
    // las posiciones 9 y 10 de su tabla. Va en `backends`: no entra al hash del catálogo.
    platformio: {
      board: "uno",
      platform: "atmelavr@5.2.0",
      framework: "arduino",
      temporizadores: ["timer1-icr-16mhz"],
      salidasDeTemporizador: { "timer1-icr-16mhz": ["D9", "D10"] },
    },
  },
  voltaje: "5V",
  adcMax: 1023, // circuito.ts:707
  pines: UNO_PINES,
  i2c: { sda: "A4", scl: "A5" }, // circuito.ts:703, skills/educabot/SKILL.md:52,102
  // circuito.ts:704-727 (riel del UNO: 5V, 3.3V, GND) + docs/wokwi-pinout-dump.md:49-52
  // (la pieza tiene `5V`, `VIN` y tres GND). VIN sin tensión declarada: es una entrada
  // variable, no un valor único (no se inventa).
  terminalesDePotencia: [
    { id: "GND", rol: "tierra" },
    { id: "3V3", rol: "alimentacion", tension: { valor: 3.3, unidad: "volt", magnitud: "tension" } },
    { id: "5V", rol: "alimentacion", tension: { valor: 5, unidad: "volt", magnitud: "tension" } },
    { id: "VIN", rol: "alimentacion" },
  ],
  destinosDeRiel: { GND: "GND", V3: "3V3", V5: "5V", VLOGICA: "5V" },
  // EXTRAÍDO: Microchip DS40002061B (ATmega48A/PA/88A/PA/168A/PA/328/P), Tabla 30-1 «Common DC
  // characteristics», p. 322: V_IH mínimo = 0,6 × VCC con VCC = 2,4 a 5,5 V, «the lowest value
  // where the pin is ensured to be read as high» (nota 2). sha256 b9b9d83c…320e.
  umbralAltoDeEntrada: {
    fraccionDeLogica: 0.6,
    fuente: "Microchip DS40002061B (ATmega328P), Tabla 30-1, p. 322 (V_IH mín. 0,6 × VCC, VCC = 2,4–5,5 V), sha256 b9b9d83cda56a95d999ea8d54fe5a540748ae9020e5e7ae19b913d384ba9320e",
  },
}

// ════════════════════════════════════════════════════════════════════════════════════
// Registro público
// ════════════════════════════════════════════════════════════════════════════════════

export const REGISTRO_PLACAS: Readonly<Record<string, Placa>> = {
  "esp32-devkit-v1": PLACA_ESP32_DEVKIT_V1,
  "arduino-uno": PLACA_ARDUINO_UNO,
}

/**
 * Placas conocidas pero fuera del set mínimo de Fase 1 (decisión del orquestador:
 * ESP8266 diferido explícito). Sin pools de pines: sólo lo mínimo para distinguir
 * "no soportada" de "desconocida" (B_board_design.md §4 punto 7).
 */
export const PLACAS_NO_SOPORTADAS: readonly PlacaNoSoportada[] = [
  {
    nombreVisible: "ESP8266 (NodeMCU / Wemos D1 mini)",
    // skills/placas/SKILL.md:248-274
    alias: ["esp8266", "nodemcu", "nodemcu v2", "d1 mini", "wemos d1 mini"],
  },
]

// ════════════════════════════════════════════════════════════════════════════════════
// Resolución alias → id (B_board_design.md §4)
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * Normalización de texto para comparar aliases: trim + colapsar espacios + lowercase +
 * quitar tildes (NFD, strip combining marks). NUNCA fuzzy: dos aliases que se "parecen"
 * pero no coinciden tras esta normalización son entradas DISTINTAS.
 */
export function normalizarAlias(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
}

/**
 * Resuelve un alias humano/LLM al id semántico de placa, o da un motivo estructurado.
 *
 * `registro` es inyectable (default: `REGISTRO_PLACAS`) para poder ejercitar el caso
 * ambiguo con un fixture sintético sin tocar los datos reales (ninguna de las 2 placas
 * del set mínimo comparte alias hoy).
 *
 * Nunca fuzzy, nunca substring, nunca "el primero que matchea", nunca un backend id
 * (`board=`/`tag` de Wokwi) resuelto implícitamente salvo que esté declarado en
 * `alias[]` del registro.
 */
export function resolverAliasPlaca(
  entrada: string,
  registro: Readonly<Record<string, Placa>> = REGISTRO_PLACAS,
): ResultadoResolucionPlaca {
  const normalizada = normalizarAlias(entrada)

  const candidatos: string[] = []
  for (const p of Object.values(registro)) {
    if (p.alias.some((a) => normalizarAlias(a) === normalizada)) candidatos.push(p.id)
  }

  if (candidatos.length === 1) {
    const id = candidatos[0]
    if (id !== undefined) return { ok: true, id }
  }

  if (candidatos.length > 1) {
    return {
      ok: false,
      motivo: {
        codigo: "PLACA_ALIAS_AMBIGUA",
        categoria: "operacion",
        severidad: "blocking",
        clasificacion: "rechazo",
        datos: { entrada, candidatos: [...candidatos].sort() },
      },
    }
  }

  const noSoportada = PLACAS_NO_SOPORTADAS.find((p) => p.alias.some((a) => normalizarAlias(a) === normalizada))
  if (noSoportada) {
    return {
      ok: false,
      motivo: {
        codigo: "PLACA_CONOCIDA_NO_SOPORTADA",
        categoria: "operacion",
        severidad: "blocking",
        clasificacion: "rechazo",
        datos: { entrada, nombreVisible: noSoportada.nombreVisible },
      },
    }
  }

  return {
    ok: false,
    motivo: {
      codigo: "PLACA_DESCONOCIDA",
      categoria: "operacion",
      severidad: "blocking",
      clasificacion: "rechazo",
      datos: { entrada },
    },
  }
}
