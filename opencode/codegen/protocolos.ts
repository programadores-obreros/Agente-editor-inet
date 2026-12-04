// Codegen MVP, Slice 2 — backends de lectura POR PROTOCOLO (D2 = A).
//
// Component Knowledge declara QUÉ protocolo habla la pieza (`Capacidad.lectura.protocolo`, del
// registro `PROTOCOLOS_DE_LECTURA`) y sus restricciones de uso (período mínimo, espera tras el
// encendido). Este registro dice CÓMO lo implementa el backend Arduino: el driver en C++ y cómo
// sale cada capacidad de los datos del protocolo. Se elige por el id del PROTOCOLO, nunca por el
// id del componente: cualquier pieza que declare el mismo protocolo usa el mismo driver.
//
// El driver lo emite el backend (sin librería externa ni `lib_deps`): el programa generado
// compila sin red y no depende de la versión de un paquete de terceros. Los tiempos del protocolo
// (pulso de inicio, duración de los bits) son del driver; los que Component Knowledge declara
// (período, espera) NO están acá: los aplica `programa.ts` desde `lecturaDeCapacidad`.
//
// Puro: sin I/O, sin reloj, sin estado. Las líneas usan un subconjunto chico de C++ (enteros,
// `for`, `while`, arreglos) que los tests traducen y ejecutan contra un sensor simulado.
//
// Codegen S2b: dos protocolos comparten la capa física del bus de un solo cable (`driverDeBusUnico`)
// y difieren en lo que los define: la duración del pulso de inicio y el significado de los bytes.
// Cada backend emite SU driver con SU prefijo de funciones: si un proyecto tiene piezas de los dos
// protocolos, `programa.ts` emite los dos drivers en el mismo `main.cpp` sin colisión de nombres
// (deuda CG-DUP-01: primitivas duplicadas en ese caso, aceptada hasta que aparezca el caso real).

/** Cómo sale una capacidad de los datos de una lectura del protocolo. */
export interface CampoDeProtocolo {
  /** Magnitud (vocabulario del catálogo) que entrega el campo. */
  readonly magnitud: string
  /** Unidad en que la entrega, por su código UCUM: el backend no conoce ids de unidades ni convierte. */
  readonly ucum: string
  /** Expresión C++ `float` del valor, sobre el arreglo de bytes `datos`. */
  readonly expresion: (datos: string) => string
}

export interface BackendDeProtocolo {
  /**
   * Función C++ del driver: `bool <funcion>(uint8_t pin, uint8_t datos[])`, o con `disparo`,
   * `bool <funcion>(uint8_t pin, uint8_t pin_disparo, uint8_t datos[])`; `false` = lectura inválida.
   */
  readonly funcion: string
  /** Bytes que deja en `datos` una lectura válida. */
  readonly bytes: number
  /** Definición C++ del driver (va una vez por programa, antes de `setup`). */
  readonly driver: readonly string[]
  /**
   * Forma eléctrica que el driver necesita en el terminal de la lectura: `bidireccional` si el host
   * lo maneja Y lo lee (bus de un cable), `entrada` si sólo lo lee.
   */
  readonly terminal: { readonly electrica: "digital"; readonly direccion: "bidireccional" | "entrada" }
  /**
   * Si el protocolo se dispara por OTRO terminal (Codegen pulso-eco): la forma que el driver
   * necesita en él. Component Knowledge dice cuál es (`lectura.terminalDeDisparo`); `programa.ts`
   * lo deja en salida y en bajo en `setup` y se lo pasa al driver. Sin este campo, el driver
   * recibe un solo pin y una lectura que declare un terminal de disparo es incoherente.
   */
  readonly disparo?: { readonly electrica: "digital"; readonly direccion: "salida" }
  /**
   * Cómo queda en `setup` el pin de la lectura. Por defecto `INPUT_PULLUP` (bus de un cable, en
   * reposo en alto). `INPUT` para una señal que la pieza maneja sola: el pull-up interno no
   * existe en todos los pines y pelea con un divisor resistivo.
   */
  readonly reposoDelPin?: { readonly modo: "INPUT"; readonly comentario: string }
  /**
   * `true` si el protocolo no necesita esperar tras el encendido: Component Knowledge puede no
   * declarar `esperaTrasEncendido` y el primer intento es inmediato. Sin esto, una lectura sin
   * esa espera declarada es incoherente (falla cerrado), como siempre.
   */
  readonly esperaTrasEncendidoOpcional?: true
  readonly campos: readonly CampoDeProtocolo[]
}

// ════════════════════════════════════════════════════════════════════════════════════
// Capa física compartida: bus de un solo cable, en reposo en alto (familia `bus-unico`)
// ════════════════════════════════════════════════════════════════════════════════════

interface ParametrosBusUnico {
  /** Id del protocolo en `PROTOCOLOS_DE_LECTURA`; el prefijo de las funciones C++ es su último segmento. */
  readonly protocolo: string
  /** Fuente del protocolo, tal como va en el comentario del driver. */
  readonly cita: string
  /** Microsegundos que el host mantiene el bus en bajo para iniciar la lectura (espera activa: bloquea el `loop`). */
  readonly pulsoInicioUs: number
  /** Comentarios del programa generado (una línea cada uno, sin acentos: el C++ generado es ASCII). */
  readonly comentarios: { readonly inicio: string; readonly respuesta: string; readonly bits: string }
}

/** Prefijo de las funciones del driver: el último segmento del id del protocolo (`bus-unico-am2302` → `am2302`). */
export function prefijoDeProtocolo(protocolo: string): string {
  return protocolo.slice(protocolo.lastIndexOf("-") + 1)
}

/**
 * Driver de un bus de un solo cable. El host lleva el bus a bajo `pulsoInicioUs` y lo suelta; el
 * sensor responde con un bajo y un alto y manda 40 bits, cada uno un bajo seguido de un alto corto
 * (0) o largo (1); al final baja el bus y lo suelta. El bit se decide comparando su alto con su
 * propio bajo (no contra una constante de reloj). Los 5 bytes se validan con la suma de control de
 * los primeros 4. Qué significan los bytes NO es de esta capa: lo dicen los `campos` del backend.
 */
function driverDeBusUnico({ protocolo, cita, pulsoInicioUs, comentarios }: ParametrosBusUnico): readonly string[] {
  const p = prefijoDeProtocolo(protocolo)
  return [
    `// Driver del protocolo ${protocolo} (lo elige el backend por el protocolo que declara`,
    `// Component Knowledge, no por el componente). ${cita}.`,
    "// Espera mientras el bus esta en `nivel`: devuelve los us que duro + 1, o 0 si paso el limite.",
    `static uint32_t ${p}_esperar(uint8_t pin, int nivel, uint32_t limite_us) {`,
    "  const uint32_t inicio = micros();",
    "  while (digitalRead(pin) == nivel) {",
    "    if (micros() - inicio > limite_us) return 0;",
    "  }",
    "  return micros() - inicio + 1;",
    "}",
    "",
    "// Una lectura completa: 5 bytes con suma de control. false = lectura invalida.",
    `static bool ${p}_leer(uint8_t pin, uint8_t datos[]) {`,
    "  for (int i = 0; i < 5; i++) datos[i] = 0;",
    `  // ${comentarios.inicio}`,
    "  pinMode(pin, OUTPUT);",
    "  digitalWrite(pin, LOW);",
    `  delayMicroseconds(${pulsoInicioUs});`,
    "  pinMode(pin, INPUT_PULLUP);",
    "  bool ok = true;",
    "  noInterrupts();",
    `  // ${comentarios.respuesta}`,
    `  if (${p}_esperar(pin, HIGH, 250) == 0) ok = false;`,
    `  if (ok && ${p}_esperar(pin, LOW, 150) == 0) ok = false;`,
    `  if (ok && ${p}_esperar(pin, HIGH, 150) == 0) ok = false;`,
    `  // ${comentarios.bits}`,
    "  for (int i = 0; ok && i < 40; i++) {",
    `    const uint32_t bajo = ${p}_esperar(pin, LOW, 150);`,
    `    const uint32_t alto = ${p}_esperar(pin, HIGH, 150);`,
    "    if (bajo == 0 || alto == 0) ok = false;",
    "    datos[i >> 3] = (datos[i >> 3] << 1) | (alto > bajo ? 1 : 0);",
    "  }",
    "  interrupts();",
    "  if (!ok) return false;",
    "  return ((datos[0] + datos[1] + datos[2] + datos[3]) & 0xFF) == datos[4];",
    "}",
  ]
}

// ════════════════════════════════════════════════════════════════════════════════════
// Backends
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * `bus-unico-am2302`: el host lleva el bus a bajo ≥ 800 µs (típico 1 ms) y lo suelta; el sensor
 * responde ~80 µs en bajo y ~80 µs en alto y manda 40 bits: cada uno empieza con ~50 µs en bajo y
 * sigue con ~26-28 µs en alto (0) o ~70 µs (1); al final baja el bus ~50 µs y lo suelta. Datos:
 * humedad (16 bits, ×0,1 %), temperatura (15 bits, ×0,1 °C, bit 15 = signo) y suma de control de
 * los 4 bytes (Aosong, Manual AM2302 v1.1, §7.3-§7.4).
 *
 * S2b: el driver sale de `driverDeBusUnico` con EXACTAMENTE las mismas líneas que antes del
 * refactor (test REG-2 de `codegen-s2b-dht11.test.mjs`: hash fijado en el baseline 4f53b65).
 */
const BUS_UNICO_AM2302: BackendDeProtocolo = {
  funcion: "am2302_leer",
  bytes: 5,
  driver: driverDeBusUnico({
    protocolo: "bus-unico-am2302",
    cita: "Aosong, Manual AM2302 v1.1, 7.3-7.4",
    pulsoInicioUs: 1100,
    comentarios: {
      inicio: "Senal de inicio: el host lleva el bus a bajo al menos 800 us (tipico 1 ms) y lo suelta.",
      respuesta: "Respuesta del sensor: baja el bus (~80 us) y lo sube (~80 us).",
      bits: "40 bits: ~50 us en bajo y despues ~26-28 us (0) o ~70 us (1) en alto.",
    },
  }),
  terminal: { electrica: "digital", direccion: "bidireccional" },
  campos: [
    { magnitud: "humedad", ucum: "%", expresion: (d) => `((${d}[0] << 8) | ${d}[1]) * 0.1f` },
    { magnitud: "temperatura", ucum: "Cel", expresion: (d) => `(((${d}[2] & 0x7F) << 8) | ${d}[3]) * ((${d}[2] & 0x80) ? -0.1f : 0.1f)` },
  ],
}

/**
 * `bus-unico-dht11` (Codegen S2b): el host lleva el bus a bajo al menos 18 ms y no más de 30 ms
 * (se usan 20 ms: espera activa que bloquea el `loop` esos 20 ms, una vez por período del catálogo);
 * el sensor responde ~83 µs en bajo y ~87 µs en alto y manda 40 bits: ~54 µs en bajo y ~24 µs (0)
 * o ~71 µs (1) en alto; al final baja el bus ~54 µs y lo suelta. Datos: humedad entera, humedad
 * decimal, temperatura entera, temperatura decimal y suma de control; el bit 7 del byte decimal de
 * temperatura es el signo (Aosong, DHT11 Product Manual V1.3, 2017-03-31, comunicación serie y
 * tabla 10). La misma capa física que el AM2302; OTRO significado de los bytes: por eso es otro
 * protocolo y otro decodificador, nunca una variante.
 *
 * Política ante fallas (D3 = A, igual que el AM2302): sin respuesta, bit fuera de tiempo o suma de
 * control incorrecta → `false`; `programa.ts` deja la lectura inválida y el actuador en su reposo.
 */
const BUS_UNICO_DHT11: BackendDeProtocolo = {
  funcion: `${prefijoDeProtocolo("bus-unico-dht11")}_leer`,
  bytes: 5,
  driver: driverDeBusUnico({
    protocolo: "bus-unico-dht11",
    cita: "Aosong, DHT11 Product Manual V1.3 (2017-03-31), comunicacion serie y tabla 10",
    pulsoInicioUs: 20000,
    comentarios: {
      inicio: "Senal de inicio: el host lleva el bus a bajo al menos 18 ms (maximo 30 ms); 20 ms, bloqueantes, una vez por periodo.",
      respuesta: "Respuesta del sensor: baja el bus (~83 us) y lo sube (~87 us).",
      bits: "40 bits: ~54 us en bajo y despues ~24 us (0) o ~71 us (1) en alto.",
    },
  }),
  terminal: { electrica: "digital", direccion: "bidireccional" },
  campos: [
    { magnitud: "humedad", ucum: "%", expresion: (d) => `${d}[0] + ${d}[1] * 0.1f` },
    { magnitud: "temperatura", ucum: "Cel", expresion: (d) => `(${d}[2] + (${d}[3] & 0x7F) * 0.1f) * ((${d}[3] & 0x80) ? -1.0f : 1.0f)` },
  ],
}

// ════════════════════════════════════════════════════════════════════════════════════
// Pulso y eco: se dispara por un terminal y se mide el ancho del pulso de respuesta en otro
// ════════════════════════════════════════════════════════════════════════════════════

/** Microsegundos de pulso de respuesta por centímetro (ida y vuelta del sonido a 340 m/s). */
const US_POR_CM = 58
/** Pulso de disparo: el protocolo pide más de 10 µs en alto. */
const PULSO_DE_DISPARO_US = 15
/** Tope para que el módulo suba la respuesta después del disparo (emite 8 ciclos a 40 kHz = 200 µs). */
const LIMITE_INICIO_US = 2000
/**
 * Tope del pulso de respuesta: 25 ms, algo más que los 23,2 ms de los 400 cm del rango declarado.
 * Pasado el tope la lectura es inválida. Tiene que caber en dos bytes sin bit de signo (< 32 768).
 */
const LIMITE_RESPUESTA_US = 25000

/**
 * `pulso-eco` (Codegen pulso-eco): el host sube el terminal de disparo más de 10 µs; el módulo
 * emite 8 ciclos de 40 kHz y sube el terminal de respuesta durante un tiempo proporcional a la
 * distancia: cm = µs ÷ 58 (AccuDIY, "Ultrasonic Ranging Module HC-SR04", 2011; Cytron, "HC-SR04
 * User's Manual" V1.0, 2013, §5). Los datos son el ancho del pulso en µs, en dos bytes.
 *
 * Política ante fallas (la misma D3 = A de los buses): la respuesta ya estaba en alto antes de
 * disparar (medición anterior sin terminar), no sube a tiempo, o dura más que el tope → `false`;
 * `programa.ts` deja la lectura inválida y el actuador en su reposo. Qué hace un módulo real
 * cuando no vuelve eco NO está en los manuales consultados (deuda HCSR04-ECO-AUSENTE-01): el
 * driver no lo supone, corta por tiempo y no vuelve a disparar mientras la respuesta siga en alto.
 *
 * Bloquea el `loop` hasta ~27 ms por intento (uno por período del catálogo). No apaga las
 * interrupciones: son decenas de milisegundos y `millis()` perdería cuentas; el costo es un
 * error de pocos µs (décimas de milímetro).
 */
function driverDePulsoEco(protocolo: string): readonly string[] {
  const p = prefijoDeProtocolo(protocolo)
  return [
    `// Driver del protocolo ${protocolo} (lo elige el backend por el protocolo que declara`,
    "// Component Knowledge, no por el componente). AccuDIY, HC-SR04 (2011); Cytron, HC-SR04 User's Manual V1.0 (2013), 5.",
    "// Espera mientras el pin esta en `nivel`: devuelve los us que duro + 1, o 0 si paso el limite.",
    `static uint32_t ${p}_esperar(uint8_t pin, int nivel, uint32_t limite_us) {`,
    "  const uint32_t inicio = micros();",
    "  while (digitalRead(pin) == nivel) {",
    "    if (micros() - inicio > limite_us) return 0;",
    "  }",
    "  return micros() - inicio + 1;",
    "}",
    "",
    "// Una medicion: el ancho del pulso de respuesta en us, en 2 bytes. false = lectura invalida.",
    `static bool ${p}_leer(uint8_t pin, uint8_t pin_disparo, uint8_t datos[]) {`,
    "  for (int i = 0; i < 2; i++) datos[i] = 0;",
    "  // La respuesta sigue en alto: la medicion anterior no termino. No se dispara de nuevo.",
    "  if (digitalRead(pin) == HIGH) return false;",
    "  // Disparo: mas de 10 us en alto.",
    "  digitalWrite(pin_disparo, HIGH);",
    `  delayMicroseconds(${PULSO_DE_DISPARO_US});`,
    "  digitalWrite(pin_disparo, LOW);",
    "  // El modulo emite 8 ciclos de 40 kHz y sube la respuesta.",
    `  if (${p}_esperar(pin, LOW, ${LIMITE_INICIO_US}) == 0) return false;`,
    "  // El ancho del pulso es proporcional a la distancia. Pasado el limite no hay medicion.",
    `  const uint32_t alto = ${p}_esperar(pin, HIGH, ${LIMITE_RESPUESTA_US});`,
    "  if (alto == 0) return false;",
    "  datos[0] = (alto >> 8) & 0xFF;",
    "  datos[1] = alto & 0xFF;",
    "  return true;",
    "}",
  ]
}

const PULSO_ECO: BackendDeProtocolo = {
  funcion: `${prefijoDeProtocolo("pulso-eco")}_leer`,
  bytes: 2,
  driver: driverDePulsoEco("pulso-eco"),
  terminal: { electrica: "digital", direccion: "entrada" },
  disparo: { electrica: "digital", direccion: "salida" },
  reposoDelPin: { modo: "INPUT", comentario: "la respuesta la maneja el modulo (sin pull-up interno)" },
  esperaTrasEncendidoOpcional: true,
  campos: [{ magnitud: "distancia", ucum: "cm", expresion: (d) => `((${d}[0] << 8) | ${d}[1]) / ${US_POR_CM}.0f` }],
}

/** Registro protocolo → backend. Un protocolo de Component Knowledge sin entrada acá no se genera. */
export const BACKENDS_DE_PROTOCOLO: Readonly<Record<string, BackendDeProtocolo>> = Object.freeze({
  "bus-unico-am2302": BUS_UNICO_AM2302,
  "bus-unico-dht11": BUS_UNICO_DHT11,
  "pulso-eco": PULSO_ECO,
})

export function backendDeProtocolo(backends: Readonly<Record<string, BackendDeProtocolo>>, protocolo: string): BackendDeProtocolo | undefined {
  return Object.hasOwn(backends, protocolo) ? backends[protocolo] : undefined
}
