// Lectura analógica, corte 2 — el umbral de una regla, pasado a la SUMA que compara el programa.
//
// Forma B del diseño del 2026-12-04 (DISENO-LECTURA-ANALOGICA.md §3): el umbral entero NO sale de
// una fórmula inversa. Se recorren TODAS las sumas posibles (de 0 a muestras × tope), se evalúa la
// curva de la pieza en cada una y se anota cuáles cumplen la regla. Si las que cumplen forman un
// tramo pegado a un extremo, ese tramo da el número y el sentido de la comparación (`<=` si está
// pegado al 0, `>=` si está pegado al tope). Así el sentido se CALCULA: una curva que baja da vuelta
// la comparación sola, sin un dato `sentido`. Y esa misma pasada es la guarda de monotonía para las
// curvas que no son rectas: si lo que cumple no es un tramo pegado a un extremo, falla cerrado.
//
// Exacto, sin `float`: cada número del dato (los puntos de la curva y el umbral) se toma como el
// decimal que escribe JS y se opera con fracciones de enteros (`bigint`). Así la frontera no depende
// del redondeo: «mayor a 30 %» con 64 × 4095 es «suma >= 78 625», porque la suma 78 624 es EXACTO
// el 30 % y no lo supera. Con `float`, ese caso podía caer de cualquier lado.
//
// LM35 (2026-12-05): las dos formas de curva son una RECTA sobre su entrada; lo que cambia es qué
// entrada vale una lectura. En `proporcional` la entrada es la escala y una lectura vale 1/tope; en
// `lineal-en-tension` la entrada son volts y una lectura vale lo que diga el backend (0,001 V, un
// milivoltio). Todo lo de abajo trabaja sobre esa recta, así que las dos formas pasan por la MISMA
// cuenta exacta. Para `proporcional` la cuenta es la de antes escrita de otra manera: el signo, el
// límite y la fracción reducida del monitor dan los mismos números (lo fijan las huellas del
// potenciómetro y la LDR, byte a byte).
//
// Puro: sin I/O, sin reloj, sin estado.

import type { Comparador } from "../nucleo/ir.ts"
import type { CurvaAnalogica } from "../nucleo/catalogo.ts"

/** Una fracción exacta: `n / d`, con `d > 0`. */
interface Fraccion {
  readonly n: bigint
  readonly d: bigint
}

const DECIMAL = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/

/** El número tal como lo escribe JS (`30`, `30.5`, `1e-7`), como fracción exacta; `undefined` si no es finito. */
function fraccion(x: number): Fraccion | undefined {
  if (!Number.isFinite(x)) return undefined
  const m = DECIMAL.exec(String(x))
  if (!m) return undefined
  const [, signo, entera = "", decimales = "", exponente = "0"] = m
  let n = BigInt(entera + decimales) * (signo === "-" ? -1n : 1n)
  let d = 10n ** BigInt(decimales.length)
  const e = Number(exponente)
  if (e >= 0) n *= 10n ** BigInt(e)
  else d *= 10n ** BigInt(-e)
  return { n, d }
}

const entera = (x: bigint): Fraccion => ({ n: x, d: 1n })
const mas = (a: Fraccion, b: Fraccion): Fraccion => ({ n: a.n * b.d + b.n * a.d, d: a.d * b.d })
const menos = (a: Fraccion, b: Fraccion): Fraccion => ({ n: a.n * b.d - b.n * a.d, d: a.d * b.d })
const por = (a: Fraccion, b: Fraccion): Fraccion => ({ n: a.n * b.n, d: a.d * b.d })
const signo = (x: bigint): -1 | 0 | 1 => (x > 0n ? 1 : x < 0n ? -1 : 0)
/** `a / b`, con el denominador positivo; `undefined` si `b` es cero. */
const dividido = (a: Fraccion, b: Fraccion): Fraccion | undefined => (b.n === 0n ? undefined : b.n > 0n ? { n: a.n * b.d, d: a.d * b.n } : { n: -a.n * b.d, d: -a.d * b.n })

/** Un número de una fracción (para mostrarlo; nunca para decidir). */
const aNumero = (a: Fraccion): number => Number(a.n) / Number(a.d)

/** Cumple el comparador con el signo de (valor − umbral). Tabla cerrada. */
const CUMPLE: Readonly<Record<Comparador, (s: -1 | 0 | 1) => boolean>> = Object.freeze({
  ">": (s) => s > 0,
  ">=": (s) => s >= 0,
  "<": (s) => s < 0,
  "<=": (s) => s <= 0,
})

export type ResultadoUmbralAnalogico =
  | {
      readonly ok: true
      /** El programa compara `suma <operador> limite`. */
      readonly operador: ">=" | "<="
      readonly limite: number
      /** La lectura (de 0 a `tope`, una sola conversión) en la que la curva vale el umbral. Para el comentario del programa. */
      readonly lecturaDelUmbral: number
      /** Si `lecturaDelUmbral` es exacta o está redondeada para mostrarla. */
      readonly lecturaExacta: boolean
    }
  | {
      readonly ok: false
      /** `inalcanzable`: ninguna suma o todas cumplen. `curva`: lo que cumple no es un tramo pegado a un extremo, o la curva no se sabe evaluar. */
      readonly causa: "inalcanzable" | "curva"
      /** En el caso `inalcanzable`, cuál de los dos. */
      readonly cumplen?: "ninguna" | "todas"
      /** Lo que la curva vale en la suma 0 y en la suma máxima (para decirle al alumno entre qué valores elegir). */
      readonly valorEnCero?: number
      readonly valorEnTope?: number
    }

/**
 * La curva como recta exacta sobre su entrada: pasa por (x0, v0) y (x1, v1), y UNA lectura del
 * conversor vale `porLectura` de entrada. `undefined` si la forma no se sabe evaluar, algún número no
 * es finito, la recta no tiene ancho (x0 = x1) o una lectura no vale una entrada positiva.
 *
 * - `proporcional`: la entrada es la escala; una lectura vale 1/tope.
 * - `lineal-en-tension`: la entrada es la tensión de los puntos; una lectura vale `voltsPorLectura`
 *   (lo da el backend: 0,001 si devuelve milivoltios). Que los puntos estén en volts lo mira quien
 *   llama (`programa.ts`, por el UCUM de su unidad): acá sólo hay números.
 */
interface Recta {
  readonly x0: Fraccion
  readonly v0: Fraccion
  readonly x1: Fraccion
  readonly v1: Fraccion
  readonly porLectura: Fraccion
}

function recta(curva: CurvaAnalogica, tope: number, voltsPorLectura: number | undefined): Recta | undefined {
  if (!Array.isArray(curva?.puntos) || curva.puntos.length !== 2) return undefined
  let x0: Fraccion | undefined
  let x1: Fraccion | undefined
  let porLectura: Fraccion | undefined
  if (curva.forma === "proporcional") {
    x0 = fraccion(curva.puntos[0].escala)
    x1 = fraccion(curva.puntos[1].escala)
    porLectura = Number.isSafeInteger(tope) && tope >= 1 ? { n: 1n, d: BigInt(tope) } : undefined
  } else if (curva.forma === "lineal-en-tension") {
    x0 = fraccion(curva.puntos[0].tension?.valor)
    x1 = fraccion(curva.puntos[1].tension?.valor)
    porLectura = voltsPorLectura === undefined ? undefined : fraccion(voltsPorLectura)
  } else return undefined
  const v0 = fraccion(curva.puntos[0].valor?.valor)
  const v1 = fraccion(curva.puntos[1].valor?.valor)
  if (!x0 || !x1 || !v0 || !v1 || !porLectura || porLectura.n <= 0n) return undefined
  if (menos(x1, x0).n === 0n) return undefined
  return { x0, v0, x1, v1, porLectura }
}

/** Lo que vale de entrada una SUMA de `muestras` lecturas, por cada unidad de la suma. */
const porSuma = (r: Recta, muestras: number): Fraccion => ({ n: r.porLectura.n, d: r.porLectura.d * BigInt(muestras) })

/**
 * Para cada suma `s` de 0 a `muestras × tope`, el signo de (curva(s) − umbral), exacto. La entrada
 * de la suma es `s × K`, con K = porLectura / muestras: la de una sola lectura promediada.
 * `undefined` si el umbral no es finito.
 */
function evaluador(r: Recta, umbral: number, muestras: number): ((s: bigint) => -1 | 0 | 1) | undefined {
  const u = fraccion(umbral)
  if (!u) return undefined
  // valor(s) = v0 + (v1 − v0)·(s·K − x0)/D, con D = x1 − x0.
  // (valor(s) − u)·D = (v1 − v0)·K·s + [(v0 − u)·D − (v1 − v0)·x0]  =  A·s + B.
  // El signo de (valor(s) − u) es el de (A·s + B) por el signo de D.
  const D = menos(r.x1, r.x0)
  const sD = signo(D.n)
  const a = menos(r.v1, r.v0)
  const A = por(a, porSuma(r, muestras))
  const B = menos(por(menos(r.v0, u), D), por(a, r.x0))
  // A común denominador (los dos positivos): signo(A·s + B) = signo(An·Bd·s + Bn·Ad).
  const coeficiente = A.n * B.d
  const constante = B.n * A.d
  return (s) => (signo(coeficiente * s + constante) * sD) as -1 | 0 | 1
}

/** Lo que la curva vale en la entrada `x` (para mostrarlo). */
function valorEn(r: Recta, x: Fraccion): number | undefined {
  const cociente = dividido(menos(x, r.x0), menos(r.x1, r.x0))
  return cociente && aNumero(mas(r.v0, por(menos(r.v1, r.v0), cociente)))
}

/**
 * El umbral de la regla (ya en la unidad de la capacidad) como un límite entero sobre la suma de
 * `muestras` lecturas de un conversor de tope `tope`. Para una curva `lineal-en-tension`,
 * `voltsPorLectura` dice cuántos volts vale una lectura (sin él, la curva no se sabe evaluar) y
 * `tope` es la lectura más alta que se recorre (el techo de la zona de la atenuación).
 */
export function umbralAnalogico(curva: CurvaAnalogica, comparador: Comparador, umbral: number, tope: number, muestras: number, voltsPorLectura?: number): ResultadoUmbralAnalogico {
  const maximo = tope * muestras
  if (!Number.isSafeInteger(maximo) || maximo < 1 || !Number.isSafeInteger(muestras) || muestras < 1 || !Object.hasOwn(CUMPLE, comparador)) return { ok: false, causa: "curva" }
  const r = recta(curva, tope, voltsPorLectura)
  const evaluar = r && evaluador(r, umbral, muestras)
  if (!r || !evaluar) return { ok: false, causa: "curva" }
  const cumple = CUMPLE[comparador]
  // Una sola pasada: dónde empieza y dónde termina lo que cumple, y si es un solo tramo.
  let primera = -1
  let ultima = -1
  let tramos = 0
  let anterior = false
  for (let s = 0; s <= maximo; s++) {
    const si = cumple(evaluar(BigInt(s)))
    if (si) {
      if (!anterior) tramos++
      if (primera < 0) primera = s
      ultima = s
    }
    anterior = si
  }
  const extremos = { valorEnCero: valorEn(r, entera(0n)), valorEnTope: valorEn(r, por(entera(BigInt(maximo)), porSuma(r, muestras))) }
  if (primera < 0) return { ok: false, causa: "inalcanzable", cumplen: "ninguna", ...extremos }
  if (primera === 0 && ultima === maximo && tramos === 1) return { ok: false, causa: "inalcanzable", cumplen: "todas", ...extremos }
  if (tramos !== 1 || (primera !== 0 && ultima !== maximo)) return { ok: false, causa: "curva" }
  const operador = primera === 0 ? "<=" : ">="
  const limite = primera === 0 ? ultima : primera
  const lectura = lecturaDelUmbral(r, umbral)
  if (!lectura) return { ok: false, causa: "curva" }
  return { ok: true, operador, limite, lecturaDelUmbral: lectura.valor, lecturaExacta: lectura.exacta }
}

/** Cuántos decimales tiene el número tal como lo escribe JS (`50` → 0, `0.3` → 1, `1e-7` → 7). */
export function decimalesDe(x: number): number {
  const m = Number.isFinite(x) ? DECIMAL.exec(String(x)) : null
  if (!m) return 0
  return Math.max(0, (m[3] ?? "").length - Number(m[4] ?? "0"))
}

/**
 * Corte 4: el valor de la curva en la unidad de la regla, para mostrarlo por el puerto serie. Es la
 * misma recta que usa `umbralAnalogico`, al derecho: de la suma `s` al valor. El programa lo calcula
 * con enteros como `valor × paso = (multiplicador·s + sumando) / divisor`, con `paso` = 10^decimales,
 * y redondea el cociente hacia el lado que le indique quien imprime.
 *
 * Por qué el lado importa (D5, «sin ver el número el alumno elige el umbral a ciegas»): con un
 * decimal, la suma 131 041 vale 50,0004 %. Redondeado hacia abajo se muestra «50,0 %» y la regla
 * «> 50 %» ya se cumple: el monitor diría 50 y el LED estaría prendido. Hacia arriba se muestra
 * «50,1 %». Con un umbral que cae justo en un escalón de `paso` (por eso los decimales se eligen a
 * partir de los umbrales), «hacia arriba» deja coherentes a `>` y `<=`, y «hacia abajo» a `>=` y `<`:
 * lo que muestra el monitor cruza el umbral en la misma suma en que lo cruza la regla.
 *
 * Los tres enteros se reducen y tienen que entrar en lo que el programa sabe operar sin perder nada:
 * `multiplicador·s + sumando` y `divisor` como enteros exactos de JS (que el programa opera en 64
 * bits) y el valor mostrado, por `paso`, en 31 bits con signo. Si no entran, `undefined`: el
 * programa imprime sólo la lectura, sin un número que podría salir mal.
 *
 * Reducidos y con el divisor positivo, los tres enteros son únicos para una misma recta: por eso
 * escribir la cuenta sobre la entrada genérica (LM35) no movió ni un número del potenciómetro.
 */
export interface ValorParaMostrar {
  readonly multiplicador: number
  readonly sumando: number
  readonly divisor: number
  readonly paso: number
}

const MAXIMO_MOSTRABLE = 2n ** 31n - 1n

export function valorParaMostrar(curva: CurvaAnalogica, tope: number, muestras: number, decimales: number, voltsPorLectura?: number): ValorParaMostrar | undefined {
  const maximo = tope * muestras
  if (!Number.isSafeInteger(maximo) || maximo < 1 || !Number.isSafeInteger(muestras) || muestras < 1 || !Number.isSafeInteger(decimales) || decimales < 0) return undefined
  const r = recta(curva, tope, voltsPorLectura)
  if (!r) return undefined
  // valor(s) = v0 + a·(s·K − x0)/D  ⇒  valor(s)·D = m·s + c, con a = v1 − v0, m = a·K y c = v0·D − a·x0.
  const D = menos(r.x1, r.x0)
  const a = menos(r.v1, r.v0)
  const m = por(a, porSuma(r, muestras))
  const c = menos(por(r.v0, D), por(a, r.x0))
  // valor·paso = paso·(m·s + c)/D; a común denominador y con el divisor positivo.
  const paso = 10n ** BigInt(decimales)
  let multiplicador = paso * m.n * c.d * D.d
  let sumando = paso * c.n * m.d * D.d
  let divisor = m.d * c.d * D.n
  if (divisor < 0n) [multiplicador, sumando, divisor] = [-multiplicador, -sumando, -divisor]
  const comun = mcd(mcd(multiplicador, sumando), divisor)
  multiplicador /= comun
  sumando /= comun
  divisor /= comun
  const seguro = BigInt(Number.MAX_SAFE_INTEGER)
  const extremos = [sumando, multiplicador * BigInt(maximo) + sumando]
  if ([multiplicador, divisor, ...extremos].some((x) => abs(x) > seguro)) return undefined
  // El cociente redondeado no pasa de |extremo|/divisor + 1.
  if (extremos.some((x) => abs(x) / divisor + 1n > MAXIMO_MOSTRABLE)) return undefined
  return { multiplicador: Number(multiplicador), sumando: Number(sumando), divisor: Number(divisor), paso: Number(paso) }
}

const abs = (x: bigint) => (x < 0n ? -x : x)
function mcd(x: bigint, y: bigint): bigint {
  let [p, q] = [abs(x), abs(y)]
  while (q !== 0n) [p, q] = [q, p % q]
  return p === 0n ? 1n : p
}

/**
 * La lectura de UNA conversión (de 0 a `tope`) en la que la curva vale `umbral`, para el comentario
 * del programa («30 porcentaje cae en la lectura 1228,5 de 4095»; en el LM35, «28 celsius cae en
 * 280 mV»). Exacta si tiene a lo sumo tres decimales; si no, redondeada a dos.
 */
function lecturaDelUmbral(r: Recta, umbral: number): { readonly valor: number; readonly exacta: boolean } | undefined {
  const u = fraccion(umbral)
  if (!u) return undefined
  // x* = x0 + (u − v0)·(x1 − x0)/(v1 − v0); lectura = x* / porLectura.
  const fraccionDelTramo = dividido(menos(u, r.v0), menos(r.v1, r.v0))
  const lectura = fraccionDelTramo && dividido(mas(r.x0, por(fraccionDelTramo, menos(r.x1, r.x0))), r.porLectura)
  if (!lectura) return undefined
  const exacta = (lectura.n * 1000n) % lectura.d === 0n
  const valor = aNumero(lectura)
  return { valor: exacta ? valor : Math.round(valor * 100) / 100, exacta }
}

/**
 * LM35 (2026-12-05): la lectura (en la unidad de `voltsPorLectura`, milivoltios) en la que la curva
 * vale `valor`, redondeada hacia arriba. La usa el generador para elegir la atenuación: la primera
 * cuya zona llega a la lectura más alta del rango de la capacidad. `undefined` si la curva no se
 * sabe evaluar o el valor no es finito.
 */
export function lecturaParaValor(curva: CurvaAnalogica, valor: number, voltsPorLectura: number): number | undefined {
  const r = recta(curva, 1, voltsPorLectura)
  const u = fraccion(valor)
  if (!r || !u) return undefined
  const tramo = dividido(menos(u, r.v0), menos(r.v1, r.v0))
  const lectura = tramo && dividido(mas(r.x0, por(tramo, menos(r.x1, r.x0))), r.porLectura)
  if (!lectura) return undefined
  // Hacia arriba, con el denominador positivo: el cociente entero de JS trunca hacia el cero.
  const cociente = lectura.n / lectura.d
  return Number(lectura.n % lectura.d !== 0n && lectura.n > 0n ? cociente + 1n : cociente)
}
