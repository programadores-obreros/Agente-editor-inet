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
  /**
   * Por qué pines puede salir la señal. "cualquiera": por cualquier pin que tenga la forma de
   * `terminal`. "del-temporizador": sólo por los que la placa declara como salidas de ese
   * temporizador (`placas.ts::backends.platformio.salidasDeTemporizador`); en otro pin el driver
   * compila y no hace nada, así que `programa.ts` lo rechaza antes de generar. Va explícito en
   * cada backend: un valor por defecto sería un campo fantasma.
   */
  readonly salidas: "cualquiera" | "del-temporizador"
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
  salidas: "cualquiera",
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

/**
 * `pulso-de-posicion` con el temporizador de 16 bits de un AVR a 16 MHz, manejado por registros
 * (decisión del dueño, 2026-12-04: sin librería). Es el driver de la prueba de diseño
 * `uno-design-gate/servo-uno/b-timer1-registros`, con el reloj fijado en vez de derivado.
 *
 * - Modo 14 (Fast PWM con `ICR1` de tope: `WGM13`, `WGM12`, `WGM11`) y prescaler 8 (`CS11`):
 *   16 MHz ÷ 8 = 2 MHz, o sea 2 cuentas por microsegundo (0,5 µs por cuenta).
 * - Tope: `ICR1` = 20 000 × 2 − 1 = 39 999 → 40 000 cuentas = 20 ms = 50 Hz.
 * - Comparación: `OCR1x` = pulso × 2 − 1 (el pin está en alto desde 0 hasta la comparación,
 *   incluida): 1999 para 1000 µs, 2999 para 1500 µs, 3999 para 2000 µs. El pulso más largo que
 *   deja pasar `resolverEscritura` es menor que el período, así que la cuenta entra en 16 bits.
 * - No escribe ningún número de pin: le pregunta al core qué salida del temporizador tiene el pin
 *   (`digitalPinToTimer`) y la guarda por canal. En un pin que no es salida de ese temporizador
 *   `posicion_iniciar` no hace nada: por eso `salidas` es "del-temporizador" y el generador
 *   rechaza el pin antes de emitir.
 * - Pisa la configuración que deja el core (`init()` pone ese temporizador en PWM de 8 bits con
 *   prescaler 64) sin tocar los bits de la otra salida.
 * - Con otro reloj daría otra frecuencia sin avisar: no compila si `F_CPU` no es 16 MHz.
 * - Deuda UNO-PWM-TIMER1-01: con este driver en marcha, `analogWrite` en las dos salidas de ese
 *   temporizador deja de dar lo que promete. Hoy el generador no emite `analogWrite`.
 *
 * Verificado: compila sin advertencias con `-Wall -Wextra` y los valores de los registros se
 * vieron en el binario (2026-12-04). NO verificado: no se midió la señal con un instrumento
 * (UNO-SERVO-SENAL-01) ni se movió un servo.
 */
const POSICION_CON_TEMPORIZADOR_DE_16_BITS: BackendDeEscritura = Object.freeze({
  temporizador: "timer1-icr-16mhz",
  periodoUs: 20000,
  canales: 2,
  salidas: "del-temporizador",
  terminal: Object.freeze({ electrica: "digital", direccion: "salida" } as const),
  iniciar: "posicion_iniciar",
  escribir: "posicion_escribir",
  driver: Object.freeze([
    "// pulso-de-posicion (temporizador de 16 bits, por registros): la placa repite sola un pulso",
    "// cada 20 ms; el ancho del pulso, en microsegundos, es la posicion que se le pide a la pieza.",
    "// Sin libreria. Reloj de 16 MHz con prescaler 8: 2 cuentas por microsegundo. Solo sale por las",
    "// dos salidas de ese temporizador; cual es la de cada pin lo dice el core (digitalPinToTimer).",
    "#if F_CPU != 16000000L",
    "#error pulso-de-posicion: este driver supone un reloj de 16 MHz",
    "#endif",
    "static const uint32_t POSICION_PERIODO_US = 20000;",
    "static const uint8_t POSICION_CUENTAS_POR_US = 2;",
    "static const uint8_t POSICION_CANALES = 2;",
    "static uint8_t posicion_salida[POSICION_CANALES] = {NOT_ON_TIMER, NOT_ON_TIMER};",
    "",
    "static void posicion_iniciar(uint8_t pin, uint8_t canal) {",
    "  const uint8_t salida = digitalPinToTimer(pin);",
    "  if (canal >= POSICION_CANALES || (salida != TIMER1A && salida != TIMER1B)) return;",
    "  posicion_salida[canal] = salida;",
    "  // Modo 14: cuenta de 0 a ICR1 y vuelve a 0. No se pisan los bits de la otra salida.",
    "  ICR1 = (uint16_t)(POSICION_PERIODO_US * POSICION_CUENTAS_POR_US - 1UL);",
    "  TCCR1A = (TCCR1A & (_BV(COM1A1) | _BV(COM1B1))) | _BV(WGM11);",
    "  TCCR1B = _BV(WGM13) | _BV(WGM12) | _BV(CS11);",
    "  pinMode(pin, OUTPUT);",
    "}",
    "",
    "static void posicion_escribir(uint8_t canal, uint16_t pulso_us) {",
    "  if (canal >= POSICION_CANALES) return;",
    "  // El pin esta en alto desde 0 hasta la comparacion, incluida: comparacion = cuentas - 1.",
    "  const uint16_t comparacion = (uint16_t)((uint32_t)pulso_us * POSICION_CUENTAS_POR_US - 1UL);",
    "  const uint8_t estado = SREG;",
    "  noInterrupts();",
    "  if (posicion_salida[canal] == TIMER1A) {",
    "    OCR1A = comparacion;",
    "    TCCR1A |= _BV(COM1A1);",
    "  } else if (posicion_salida[canal] == TIMER1B) {",
    "    OCR1B = comparacion;",
    "    TCCR1A |= _BV(COM1B1);",
    "  }",
    "  SREG = estado;",
    "}",
  ]),
})

/** Protocolo → los backends que lo implementan (uno por temporizador). */
export const BACKENDS_DE_ESCRITURA: Readonly<Record<string, readonly BackendDeEscritura[]>> = Object.freeze({
  "pulso-de-posicion": Object.freeze([POSICION_CON_LEDC, POSICION_CON_TEMPORIZADOR_DE_16_BITS]),
})

/** El backend de `protocolo` que usa alguno de los `temporizadores` que la placa declara, o `undefined`. */
export function backendDeEscritura(backends: Readonly<Record<string, readonly BackendDeEscritura[]>>, protocolo: string, temporizadores: readonly string[]): BackendDeEscritura | undefined {
  return Object.hasOwn(backends, protocolo) ? backends[protocolo]?.find((b) => temporizadores.includes(b.temporizador)) : undefined
}
