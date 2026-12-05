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
 * Para cada suma `s` de 0 a `muestras × tope`, el signo de (curva(s) − umbral), exacto. La escala de
 * la suma es `s / (muestras × tope)`: la misma que la de una sola lectura dividida por el tope.
 * `undefined` si la forma no se sabe evaluar o algún número no es finito.
 */
function evaluador(curva: CurvaAnalogica, umbral: number, total: bigint): ((s: bigint) => -1 | 0 | 1) | undefined {
  if (curva.forma !== "proporcional" || curva.puntos.length !== 2) return undefined
  const [p0, p1] = curva.puntos
  const e0 = fraccion(p0.escala)
  const e1 = fraccion(p1.escala)
  const v0 = fraccion(p0.valor.valor)
  const v1 = fraccion(p1.valor.valor)
  const u = fraccion(umbral)
  if (!e0 || !e1 || !v0 || !v1 || !u) return undefined
  // valor(s) = v0 + (v1 − v0)·(s/T − e0)/(e1 − e0), con T = total y D = e1 − e0.
  // (valor(s) − u)·T·D = (v1 − v0)·s + [(v0 − u)·T·D − (v1 − v0)·e0·T]  =  a·s + b.
  // El signo de (valor(s) − u) es el de (a·s + b) por el signo de D.
  const D = menos(e1, e0)
  const sD = signo(D.n)
  if (sD === 0) return undefined
  const T = entera(total)
  const a = menos(v1, v0)
  const b = menos(por(por(menos(v0, u), T), D), por(por(a, e0), T))
  // A común denominador (los dos positivos): signo(a·s + b) = signo(an·bd·s + bn·ad).
  const A = a.n * b.d
  const B = b.n * a.d
  return (s) => (signo(A * s + B) * sD) as -1 | 0 | 1
}

/** Lo que la curva vale en la escala `e` (para mostrarlo). */
function valorEn(curva: CurvaAnalogica, e: Fraccion): number | undefined {
  const [p0, p1] = curva.puntos
  const e0 = fraccion(p0.escala)
  const e1 = fraccion(p1.escala)
  const v0 = fraccion(p0.valor.valor)
  const v1 = fraccion(p1.valor.valor)
  if (!e0 || !e1 || !v0 || !v1) return undefined
  const cociente = dividido(menos(e, e0), menos(e1, e0))
  return cociente && aNumero(mas(v0, por(menos(v1, v0), cociente)))
}

/**
 * El umbral de la regla (ya en la unidad de la capacidad) como un límite entero sobre la suma de
 * `muestras` lecturas de un conversor de tope `tope`.
 */
export function umbralAnalogico(curva: CurvaAnalogica, comparador: Comparador, umbral: number, tope: number, muestras: number): ResultadoUmbralAnalogico {
  const maximo = tope * muestras
  if (!Number.isSafeInteger(maximo) || maximo < 1 || !Object.hasOwn(CUMPLE, comparador)) return { ok: false, causa: "curva" }
  const total = BigInt(maximo)
  const evaluar = evaluador(curva, umbral, total)
  if (!evaluar) return { ok: false, causa: "curva" }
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
  const extremos = { valorEnCero: valorEn(curva, entera(0n)), valorEnTope: valorEn(curva, entera(1n)) }
  if (primera < 0) return { ok: false, causa: "inalcanzable", cumplen: "ninguna", ...extremos }
  if (primera === 0 && ultima === maximo && tramos === 1) return { ok: false, causa: "inalcanzable", cumplen: "todas", ...extremos }
  if (tramos !== 1 || (primera !== 0 && ultima !== maximo)) return { ok: false, causa: "curva" }
  const operador = primera === 0 ? "<=" : ">="
  const limite = primera === 0 ? ultima : primera
  const lectura = lecturaDelUmbral(curva, umbral, tope)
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
 */
export interface ValorParaMostrar {
  readonly multiplicador: number
  readonly sumando: number
  readonly divisor: number
  readonly paso: number
}

const MAXIMO_MOSTRABLE = 2n ** 31n - 1n

export function valorParaMostrar(curva: CurvaAnalogica, tope: number, muestras: number, decimales: number): ValorParaMostrar | undefined {
  const maximo = tope * muestras
  if (!Number.isSafeInteger(maximo) || maximo < 1 || !Number.isSafeInteger(decimales) || decimales < 0) return undefined
  if (curva.forma !== "proporcional" || curva.puntos.length !== 2) return undefined
  const [p0, p1] = curva.puntos
  const e0 = fraccion(p0.escala)
  const e1 = fraccion(p1.escala)
  const v0 = fraccion(p0.valor.valor)
  const v1 = fraccion(p1.valor.valor)
  if (!e0 || !e1 || !v0 || !v1) return undefined
  // valor(s) = v0 + (v1 − v0)·(s/T − e0)/D  ⇒  valor(s)·T·D = a·s + c, con a = v1 − v0 y c = v0·T·D − a·e0·T.
  const T = entera(BigInt(maximo))
  const D = menos(e1, e0)
  if (D.n === 0n) return undefined
  const a = menos(v1, v0)
  const c = menos(por(por(v0, T), D), por(por(a, e0), T))
  // valor·paso = paso·(a·s + c)/(T·D); a común denominador y con el divisor positivo.
  const paso = 10n ** BigInt(decimales)
  let multiplicador = paso * a.n * c.d * D.d
  let sumando = paso * c.n * a.d * D.d
  let divisor = a.d * c.d * T.n * D.n
  if (divisor < 0n) [multiplicador, sumando, divisor] = [-multiplicador, -sumando, -divisor]
  const comun = mcd(mcd(multiplicador, sumando), divisor)
  multiplicador /= comun
  sumando /= comun
  divisor /= comun
  const seguro = BigInt(Number.MAX_SAFE_INTEGER)
  const extremos = [sumando, multiplicador * T.n + sumando]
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
 * del programa («30 porcentaje cae en la lectura 1228,5 de 4095»). Exacta si tiene a lo sumo tres
 * decimales; si no, redondeada a dos.
 */
function lecturaDelUmbral(curva: CurvaAnalogica, umbral: number, tope: number): { readonly valor: number; readonly exacta: boolean } | undefined {
  const [p0, p1] = curva.puntos
  const e0 = fraccion(p0.escala)
  const e1 = fraccion(p1.escala)
  const v0 = fraccion(p0.valor.valor)
  const v1 = fraccion(p1.valor.valor)
  const u = fraccion(umbral)
  if (!e0 || !e1 || !v0 || !v1 || !u) return undefined
  // e* = e0 + (u − v0)·(e1 − e0)/(v1 − v0); lectura = e*·tope.
  const fraccionDelTramo = dividido(menos(u, v0), menos(v1, v0))
  if (!fraccionDelTramo) return undefined
  const lectura = por(mas(e0, por(fraccionDelTramo, menos(e1, e0))), entera(BigInt(tope)))
  const exacta = (lectura.n * 1000n) % lectura.d === 0n
  const valor = aNumero(lectura)
  return { valor: exacta ? valor : Math.round(valor * 100) / 100, exacta }
}
