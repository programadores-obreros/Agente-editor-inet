// Lectura analógica, corte 2 — backends de CONVERSOR (forma B del diseño del 2026-12-04).
//
// Espejo de `escrituras.ts`: la pieza dice QUÉ entrega (una tensión, y qué significa con su curva,
// `catalogo.ts::LecturaAnalogica`); la placa dice QUÉ conversor le ofrece su core
// (`placas.ts::backends.platformio.conversores`, atado a la versión de la plataforma); acá vive
// CÓMO se lee con ese conversor. El backend se elige por el id del conversor, nunca por el id de la
// placa ni del componente: una placa que no declara un conversor no tiene backend y el generador
// falla cerrado.
//
// Lo que el backend NO trae: el tope ni la resolución. El tope es `Placa.adcMax`, que está en el
// hash del catálogo; la resolución en bits se calcula desde ese tope (`bitsDelTope`) y la escribe
// el generador con `entero()`. Así no hay un segundo dato que pueda contradecir al primero.
//
// Sin librerías: el programa generado no lleva `lib_deps` (decisión del dueño, 2026-12-03).
//
// Puro: sin I/O, sin reloj, sin estado.

/**
 * LM35 (2026-12-05): una atenuación que el backend en milivoltios sabe poner en un pin, con la zona
 * en la que la fuente la recomienda. La zona es en milivoltios y su techo es el TOPE del recorrido
 * del umbral para una lectura con esta atenuación (qué es lo más alto que devuelve el core con cada
 * atenuación no está en ninguna fuente: REVISION-LM35-ESP32.md §3.3, punto 3).
 */
export interface AtenuacionDeConversor {
  /** El valor del enumerado del core que se le pasa a `preparar` (un identificador C++). */
  readonly argumento: string
  /** Cómo se la nombra en el comentario del programa («2,5 dB»). ASCII. */
  readonly nombre: string
  /** Zona recomendada, en milivoltios enteros. */
  readonly zona: { readonly minimo: number; readonly maximo: number }
}

/** Lo que `programa.ts` necesita de un backend de lectura analógica. */
export interface BackendDeConversor {
  /** Conversor que el driver usa: uno de `Placa.backends.platformio.conversores`. */
  readonly conversor: string
  /**
   * LM35 (2026-12-05): sobre qué ENTRADA de curva (`CURVAS_ANALOGICAS`) entrega su lectura. `escala`:
   * cuentas de 0 al tope de la placa (`adcMax`); `tension`: milivoltios. Una curva se lee sólo con
   * un backend de su misma entrada: una tensión absoluta no se puede sacar de una escala.
   */
  readonly entrada: "escala" | "tension"
  /**
   * Cuántas conversiones seguidas forman UNA medición. El programa compara la SUMA (sin dividir),
   * así que el umbral se calcula sobre 0..muestras × tope y la comparación es entre enteros.
   */
  readonly muestras: number
  /** Forma eléctrica que el driver necesita en el terminal. */
  readonly terminal: { readonly electrica: "analogica"; readonly direccion: "entrada" }
  /** `void <iniciar>(uint8_t bits)`: deja el conversor con esa resolución. Va una vez en `setup`. Sólo `escala`. */
  readonly iniciar?: string
  /**
   * `void <preparar>(uint8_t pin)`: deja el pin listo para medir. Va en `setup`, una vez por pin.
   * Con `atenuaciones`, `void <preparar>(uint8_t pin, adc_attenuation_t atenuacion)`.
   */
  readonly preparar: string
  /** `uint32_t <sumar>(uint8_t pin, uint16_t muestras)`: la suma de `muestras` conversiones. */
  readonly sumar: string
  /**
   * Sólo `tension`: las atenuaciones que sabe poner, en orden de preferencia (la de menos error
   * primero). Cada lectura usa la PRIMERA cuya zona cubre todo el rango que declara su capacidad.
   */
  readonly atenuaciones?: readonly AtenuacionDeConversor[]
  /**
   * Sólo `tension`: cuántos volts vale una unidad de lo que devuelve una conversión, como lo escribe
   * JS (0.001: un milivoltio). El generador lo pasa a fracción exacta.
   */
  readonly voltsPorLectura?: number
  /** Definición C++ del driver (va una vez por programa, antes de `setup`). ASCII, sin acentos. */
  readonly driver: readonly string[]
}

/**
 * El conversor del core Arduino 2.0.x de Espressif (2.0.17 es el que trae `espressif32@6.12.0`),
 * leído en `esp32-hal-adc.c` de esa versión (copia en
 * catalogo-30/analogica/evidencia/fuentes/arduino-esp32-2.0.17-esp32-hal-adc.c):
 * - `analogReadResolution(bits)` fija los bits que devuelve `analogRead` (`:141-150`). El valor por
 *   defecto ya es el del chip; se escribe igual, desde el tope de la placa, para que lo que el
 *   programa compara no dependa de un valor por defecto.
 * - `analogSetPinAttenuation(pin, ADC_11db)`: la atenuación de 11 dB, que es la que deja medir
 *   hasta cerca de la tensión de la lógica (rango recomendado 150-2450 mV, ESP-IDF v4.4.7, «ADC
 *   Attenuation»). También es la de por defecto (`:27`); se escribe por la misma razón.
 * - 64 muestras: Espressif recomienda promediar para bajar el ruido y su gráfico usa 64 (ESP-IDF
 *   v4.4.7, «Minimizing Noise»). La suma más grande, 64 × 4095 = 262 080, entra en 32 bits.
 *
 * Verificado: compila sin advertencias con `-Wall -Wextra` (2026-12-05). NO verificado: no se
 * midió en una placa ni se cronometró cuánto tarda una medición.
 */
const CONVERSOR_DEL_CORE_2: BackendDeConversor = Object.freeze({
  conversor: "adc-esp-arduino-2",
  entrada: "escala",
  muestras: 64,
  terminal: Object.freeze({ electrica: "analogica", direccion: "entrada" } as const),
  iniciar: "conversor_iniciar",
  preparar: "conversor_preparar",
  sumar: "conversor_sumar",
  driver: Object.freeze([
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
  ]),
})

/**
 * LM35 (decisiones del dueño del 2026-12-05: D4 milivoltios calibrados y 2,5 dB sólo para el LM35).
 * El mismo core, leído en la misma copia de `esp32-hal-adc.c` (2.0.17):
 * - `analogReadMilliVolts(pin)` lee la conversión cruda y la pasa a milivoltios ENTEROS con la
 *   calibración de fábrica del chip (eFuse «Two Point» o «Vref»; si no la hay, Vref de 1100 mV),
 *   usando la atenuación DEL PIN si el pin tiene una propia (`:187-254`, en especial `:224-232`).
 * - `analogSetPinAttenuation(pin, ADC_2_5db)`: la atenuación de 2,5 dB sólo en ese pin (`:92-106`);
 *   las lecturas en escala (potenciómetro, LDR) siguen con su 11 dB en su propio pin. El nombre del
 *   enumerado está en `esp32-hal-adc.h` del paquete instalado (`ADC_0db, ADC_2_5db, ADC_6db,
 *   ADC_11db`) y se comprobó compilando.
 * - Zona de 2,5 dB: de 100 a 1250 mV (ESP-IDF v4.4.7, «ADC Attenuation»); error tras calibrar de
 *   hasta ±30 mV (ESP32 Series Datasheet v5.3, Tabla 4-4). Fuera de la zona el conversor no es
 *   parejo: el número sale, pero no se puede afirmar.
 * - No hace falta fijar la resolución: los milivoltios ya salen de la calibración, sea cual sea el
 *   ancho del conversor (`analogReadResolution` cambiaría las cuentas, no los milivoltios).
 * - 64 muestras, como el de cuentas. La suma más grande que puede llegar a importar, 64 × 3300 mV,
 *   entra holgada en 32 bits.
 *
 * Verificado: compila sin advertencias con `-Wall -Wextra` (2026-12-05). NO verificado: no se midió
 * en una placa (ni el error real del conversor, ni el ruido, ni lo más alto que devuelve).
 */
const CONVERSOR_EN_MILIVOLTIOS_DEL_CORE_2: BackendDeConversor = Object.freeze({
  conversor: "adc-mv-esp-arduino-2",
  entrada: "tension",
  muestras: 64,
  terminal: Object.freeze({ electrica: "analogica", direccion: "entrada" } as const),
  preparar: "conversor_mv_preparar",
  sumar: "conversor_mv_sumar",
  atenuaciones: Object.freeze([Object.freeze({ argumento: "ADC_2_5db", nombre: "2,5 dB", zona: Object.freeze({ minimo: 100, maximo: 1250 }) })]),
  voltsPorLectura: 0.001,
  driver: Object.freeze([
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
  ]),
})

/** Los backends de conversor, uno por id. */
export const BACKENDS_DE_CONVERSOR: readonly BackendDeConversor[] = Object.freeze([CONVERSOR_DEL_CORE_2, CONVERSOR_EN_MILIVOLTIOS_DEL_CORE_2])

/**
 * El backend que usa alguno de los `conversores` que la placa declara y lee la `entrada` de la
 * curva, o `undefined`. Sin `entrada`, la escala (lo que leían todas las piezas antes del LM35).
 */
export function backendDeConversor(backends: readonly BackendDeConversor[], conversores: readonly string[], entrada: BackendDeConversor["entrada"] = "escala"): BackendDeConversor | undefined {
  return backends.find((b) => conversores.includes(b.conversor) && b.entrada === entrada)
}

/**
 * Los bits de un conversor cuyo tope es `tope` (4095 → 12; 1023 → 10), o `undefined` si el tope no
 * es una potencia de dos menos uno o se sale de lo que acepta un `uint8_t` razonable (de 1 a 16
 * bits). No hay «por defecto»: un tope raro no tiene resolución y el generador falla cerrado.
 */
export function bitsDelTope(tope: number): number | undefined {
  if (!Number.isSafeInteger(tope) || tope < 1) return undefined
  for (let bits = 1; bits <= 16; bits++) if (2 ** bits - 1 === tope) return bits
  return undefined
}
