// `carga/correr-con-tope.ts` — correr un comando auxiliar con un tope de tiempo PROPIO, sin
// `spawnSync`. Lo usan la foto de procesos de Windows (`procesos-windows.ts`) y el `taskkill`
// del corte de una carga (`arbol.ts`).
//
// POR QUÉ NO ES `spawnSync` con `timeout`, y por qué NO HAY QUE VOLVER A ESO. Prueba en
// placa del 2026-12-06 (H5), Windows 10, OpenCode 1.18.18: en cada proceso de OpenCode andaba
// sólo la PRIMERA carga. Las siguientes, minutos después, se rechazaban en 8 ms porque el
// `spawnSync` de PowerShell con `timeout: 20000` devolvía `status` null al instante. Por SSH, la
// misma consulta tardaba 287 ms y daba bien.
//
// La causa probable (INFERIDA del síntoma, no medida adentro de Bun) es el bug de Bun
// https://github.com/oven-sh/bun/issues/33932 , arreglado por el PR oven-sh/bun#33935 y
// publicado en Bun 1.4.0. Afecta a Bun 1.3.2–1.3.14 en Windows; OpenCode 1.18.18 corre sobre
// Bun 1.3.14 (también INFERIDO). Según el issue, `spawnSync` arma el timer del `timeout` en un
// loop de libuv cacheado por VM cuyo reloj queda viejo mientras está quieto: si desde el
// `spawnSync` anterior pasó más tiempo que el `timeout` del nuevo, el timer vence EN EL ACTO.
// Le pega también a `node:child_process.spawnSync` corriendo en Bun. Entre una carga y la
// siguiente siempre pasan más de 20 s, así que cualquier `spawnSync` con `timeout` en ese
// camino puede dispararse al instante.
//
// Acá el tope es un `setTimeout` del loop PRINCIPAL, el mismo que mueve todo OpenCode, y el
// hijo es un `spawn` asincrónico. Cuando vence se mata al hijo y la respuesta es la de un
// tiempo agotado (falla cerrado: `status` null, `ETIMEDOUT`), nunca un OK. La promesa se
// resuelve UNA vez: lo que llegue primero (el hijo terminó, no arrancó, o venció el tope)
// gana, y lo que llega después no cambia nada ni mata a nadie (el pid de un hijo que ya
// terminó puede ser de otro proceso).
//
// El resultado tiene la forma del de `spawnSync`, para no cambiar la semántica de quien lo usa.
//
// Este módulo importa sólo `node:`.

import { spawn, type ChildProcess } from "node:child_process"

export interface ResultadoDeComando {
  /** Código de salida; `null` si no arrancó, lo cortó el tope o terminó por una señal. */
  readonly status: number | null
  readonly stdout: string
  readonly stderr: string
  readonly signal: string | null
  /** Como en `spawnSync`: `ENOENT` si no arrancó, `ETIMEDOUT` si venció el tope, `ENOBUFS` si se pasó de `maxBuffer`. */
  readonly error: { readonly code?: unknown } | null
}

export interface OpcionesConTope {
  /** Cuánto se espera, en milisegundos, antes de matar al hijo y fallar cerrado. */
  readonly topeMs: number
  /** Bytes de stdout (y aparte de stderr) que se aceptan; pasado eso se mata al hijo (`ENOBUFS`). */
  readonly maxBuffer?: number
  readonly windowsHide?: boolean
  /** Inyectables para los tests. En producción, `spawn`, `setTimeout` y `clearTimeout`. */
  readonly lanzar?: (ejecutable: string, args: string[], opciones: { windowsHide: boolean; stdio: ["ignore", "pipe", "pipe"] }) => ChildProcess
  readonly programarTope?: (alVencer: () => void, ms: number) => unknown
  readonly cancelarTope?: (tope: unknown) => void
}

const MAX_BUFFER_POR_DEFECTO = 1024 * 1024

const codigoDe = (e: unknown): unknown => (typeof e === "object" && e !== null ? (e as { code?: unknown }).code : undefined)

/** Corre `ejecutable args` con tope de tiempo propio. Nunca rechaza: todo termina en un `ResultadoDeComando`. */
export function correrConTope(ejecutable: string, args: string[], o: OpcionesConTope): Promise<ResultadoDeComando> {
  const lanzar = o.lanzar ?? ((e, a, op) => spawn(e, a, op))
  const programarTope = o.programarTope ?? ((f, ms) => setTimeout(f, ms))
  const cancelarTope = o.cancelarTope ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>))
  const maxBuffer = o.maxBuffer ?? MAX_BUFFER_POR_DEFECTO

  return new Promise<ResultadoDeComando>((resolver) => {
    const salida: Buffer[] = []
    const errores: Buffer[] = []
    let bytesSalida = 0
    let bytesErrores = 0
    let listo = false
    let tope: unknown = undefined
    let hijo: ChildProcess | undefined

    const texto = (partes: Buffer[]) => Buffer.concat(partes).toString("utf8")
    /** La única salida de la promesa. Lo que llegue después de la primera vez se ignora. */
    const terminar = (r: Omit<ResultadoDeComando, "stdout" | "stderr">) => {
      if (listo) return
      listo = true
      if (tope !== undefined) cancelarTope(tope)
      resolver({ ...r, stdout: texto(salida), stderr: texto(errores) })
    }
    /** Corta al hijo y falla cerrado. Sólo si todavía no terminó: muerto el hijo, su pid puede ser de otro. */
    const cortar = (codigo: "ETIMEDOUT" | "ENOBUFS") => {
      if (listo) return
      try {
        hijo?.kill("SIGTERM")
      } catch {
        // ya no estaba: igual se falla cerrado
      }
      terminar({ status: null, signal: "SIGTERM", error: { code: codigo } })
    }

    try {
      hijo = lanzar(ejecutable, args, { windowsHide: o.windowsHide ?? false, stdio: ["ignore", "pipe", "pipe"] })
    } catch (error) {
      terminar({ status: null, signal: null, error: { code: codigoDe(error) } })
      return
    }
    tope = programarTope(() => cortar("ETIMEDOUT"), o.topeMs)

    hijo.stdout?.on("data", (d: Buffer) => {
      bytesSalida += d.length
      if (bytesSalida > maxBuffer) return cortar("ENOBUFS")
      salida.push(d)
    })
    hijo.stderr?.on("data", (d: Buffer) => {
      bytesErrores += d.length
      if (bytesErrores > maxBuffer) return cortar("ENOBUFS")
      errores.push(d)
    })
    hijo.on("error", (error) => terminar({ status: null, signal: null, error: { code: codigoDe(error) } }))
    // `close` (no `exit`): llega cuando el hijo terminó Y se leyó todo lo que escribió.
    hijo.on("close", (codigo: number | null, senal: NodeJS.Signals | null) => terminar({ status: codigo, signal: senal, error: null }))
  })
}
