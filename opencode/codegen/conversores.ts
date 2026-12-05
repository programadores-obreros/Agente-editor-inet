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

/** Lo que `programa.ts` necesita de un backend de lectura analógica. */
export interface BackendDeConversor {
  /** Conversor que el driver usa: uno de `Placa.backends.platformio.conversores`. */
  readonly conversor: string
  /**
   * Cuántas conversiones seguidas forman UNA medición. El programa compara la SUMA (sin dividir),
   * así que el umbral se calcula sobre 0..muestras × tope y la comparación es entre enteros.
   */
  readonly muestras: number
  /** Forma eléctrica que el driver necesita en el terminal. */
  readonly terminal: { readonly electrica: "analogica"; readonly direccion: "entrada" }
  /** `void <iniciar>(uint8_t bits)`: deja el conversor con esa resolución. Va una vez en `setup`. */
  readonly iniciar: string
  /** `void <preparar>(uint8_t pin)`: deja el pin listo para medir. Va en `setup`, una vez por pin. */
  readonly preparar: string
  /** `uint32_t <sumar>(uint8_t pin, uint16_t muestras)`: la suma de `muestras` conversiones. */
  readonly sumar: string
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

/** Los backends de conversor, uno por id. */
export const BACKENDS_DE_CONVERSOR: readonly BackendDeConversor[] = Object.freeze([CONVERSOR_DEL_CORE_2])

/** El backend que usa alguno de los `conversores` que la placa declara, o `undefined`. */
export function backendDeConversor(backends: readonly BackendDeConversor[], conversores: readonly string[]): BackendDeConversor | undefined {
  return backends.find((b) => conversores.includes(b.conversor))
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
