// ============================================================================
// La señal de solid-js, pedida desde un archivo aparte.
//
// Para que un dibujo del TUI cambie solo hace falta una señal de solid-js, y
// tiene que ser la del propio OpenCode (con otra copia, el dibujo no se entera).
// OpenCode reescribe los `import ... from "solid-js"` de los archivos de un
// plugin para que apunten a su copia de adentro. Medido en 1.18.18 (Linux,
// 2026-11-29): el import ESTÁTICO resuelve; `import("solid-js")` dinámico NO
// («Cannot find package 'solid-js'»).
//
// Por qué un archivo aparte. Un import estático que falla tira abajo el archivo
// entero. Puesto en tecnia-logo.tsx, una versión de OpenCode que no lo resuelva
// dejaría al docente sin logo ni avisos. Acá sólo se cae este archivo: el plugin
// lo carga con `import()` dentro de un `try`, y si falla se queda sin semáforo y
// nada más.
// ============================================================================

// solid-js no es dependencia de este repo (lo pone OpenCode al cargar el
// plugin), así que el typecheck no lo encuentra: por eso el tipo va escrito acá.
// @ts-ignore -- ver arriba
import { createSignal as deSolid } from "solid-js"

export type Senal<T> = [leer: () => T, escribir: (valor: T) => void]

export function crearSenal<T>(inicial: T): Senal<T> {
  const [leer, escribir] = (deSolid as (v: T) => [() => T, (valor: T) => unknown])(inicial)
  return [leer, (valor) => void escribir(valor)]
}
