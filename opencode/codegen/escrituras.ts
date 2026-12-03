// Codegen servo — backends de ESCRITURA por protocolo.
//
// Espejo de `protocolos.ts` (lectura): Component Knowledge dice QUÉ protocolo entiende una pieza
// (`ComponenteDatos.escritura.protocolo`) y sus números; acá vive CÓMO lo genera una placa. El
// backend se elige por el id del protocolo y por el temporizador que la placa declara, nunca por
// el id del componente ni por el de la placa.
//
// Diferencia con los backends de lectura: estos SÍ dependen de la placa. Un bus de un cable se
// maneja con `pinMode`/`digitalWrite`/`micros`, que existen en todo core Arduino. Un pulso que se
// repite solo necesita un temporizador, y cada familia de placas tiene el suyo. Por eso cada
// backend dice qué temporizador necesita, y es la PLACA la que declara cuáles ofrece
// (`placas.ts::backends.platformio.temporizadores`, atado a la versión de su plataforma). Acá no
// se nombra ninguna placa ni plataforma: una placa que no declara el temporizador no tiene backend.
//
// Sin librerías: el programa generado no lleva `lib_deps` (decisión del dueño, 2026-12-03).
//
// Puro: sin I/O, sin reloj, sin estado.

/** Lo que `programa.ts` necesita de un backend de escritura de posición por pulso. */
export interface BackendDeEscritura {
  /** Temporizador que el driver usa: uno de `Placa.backends.platformio.temporizadores`. */
  readonly temporizador: string
  /** Período del pulso que genera el driver, en microsegundos. Tiene que ser el que declara la pieza. */
  readonly periodoUs: number
  /** Cuántas señales independientes puede generar la placa con este driver (una por pieza). */
  readonly canales: number
  /** Forma eléctrica que el driver necesita en el terminal. */
  readonly terminal: { readonly electrica: "digital"; readonly direccion: "salida" }
  /** `void <iniciar>(uint8_t pin, uint8_t canal)`: deja el pin generando la señal. Va en `setup`. */
  readonly iniciar: string
  /** `void <escribir>(uint8_t canal, uint16_t pulso_us)`: cambia el ancho del pulso. */
  readonly escribir: string
  /** Definición C++ del driver (va una vez por programa, antes de `setup`). ASCII, sin acentos. */
  readonly driver: readonly string[]
}

/**
 * `pulso-de-posicion` con el temporizador LEDC del core Arduino 2.0.x de Espressif:
 * `ledcSetup(canal, frecuencia, bits)`, `ledcAttachPin(pin, canal)`, `ledcWrite(canal, ciclo)`.
 *
 * - 16 bits a 50 Hz: el ciclo de trabajo de un pulso de `pulso_us` es `pulso_us × 65535 / 20000`.
 *   La cuenta entra en 32 bits: el producto más grande es 65535 × 65535 = 4 294 836 225, menor
 *   que 2^32.
 * - La placa repite el pulso sola: el `loop` no tiene que sostener ningún ritmo, así que una
 *   lectura que tarda (un DHT, un ultrasónico) no le mueve el servo.
 *
 * Verificado: compila sin advertencias con `-Wall -Wextra` (2026-12-03). NO verificado: no se
 * midió la señal con un instrumento ni se movió un servo.
 */
const POSICION_CON_LEDC: BackendDeEscritura = Object.freeze({
  temporizador: "ledc-arduino-2",
  periodoUs: 20000,
  canales: 16,
  terminal: Object.freeze({ electrica: "digital", direccion: "salida" } as const),
  iniciar: "posicion_iniciar",
  escribir: "posicion_escribir",
  driver: Object.freeze([
    "// pulso-de-posicion (temporizador LEDC): la placa repite sola un pulso cada 20 ms;",
    "// el ancho del pulso, en microsegundos, es la posicion que se le pide a la pieza. Sin libreria.",
    "static const uint32_t POSICION_PERIODO_US = 20000;",
    "static const uint8_t POSICION_BITS = 16;",
    "",
    "static void posicion_iniciar(uint8_t pin, uint8_t canal) {",
    "  ledcSetup(canal, 1000000UL / POSICION_PERIODO_US, POSICION_BITS);",
    "  ledcAttachPin(pin, canal);",
    "}",
    "",
    "static void posicion_escribir(uint8_t canal, uint16_t pulso_us) {",
    "  ledcWrite(canal, ((uint32_t)pulso_us * ((1UL << POSICION_BITS) - 1UL)) / POSICION_PERIODO_US);",
    "}",
  ]),
})

/** Protocolo → los backends que lo implementan (uno por temporizador). */
export const BACKENDS_DE_ESCRITURA: Readonly<Record<string, readonly BackendDeEscritura[]>> = Object.freeze({
  "pulso-de-posicion": Object.freeze([POSICION_CON_LEDC]),
})

/** El backend de `protocolo` que usa alguno de los `temporizadores` que la placa declara, o `undefined`. */
export function backendDeEscritura(backends: Readonly<Record<string, readonly BackendDeEscritura[]>>, protocolo: string, temporizadores: readonly string[]): BackendDeEscritura | undefined {
  return Object.hasOwn(backends, protocolo) ? backends[protocolo]?.find((b) => temporizadores.includes(b.temporizador)) : undefined
}
