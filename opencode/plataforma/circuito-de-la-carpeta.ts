// El circuito de la carpeta, visto desde el gestor de proyectos.
//
// PARA QUÉ ESTÁ. `gestor-proyectos.ts` no sabe dónde vive el circuito ni cómo se
// cambia: pide tres cosas (`leerCircuito`, `respaldar`, `reemplazarCircuito`) y hasta
// acá sólo existían de mentira, en los tests. Este archivo las hace de verdad, sobre
// el MISMO servicio del proyecto que usan `proyecto-fisico` y la ventana del
// circuito. Así, abrir un proyecto de la cuenta pasa por el motor (decisión D-26,
// camino C) y la ventana abierta se entera sola.
//
// QUÉ ES «EL TEXTO DEL CIRCUITO». Es la forma canónica del proyecto: la misma que el
// almacén escribe en el archivo (`nucleo/almacen.ts` guarda `canonicalizar(proyecto)`).
// Acá se arma desde la memoria del motor, no releyendo el archivo. Vale como «lo que
// quedó en disco» porque el motor persiste PRIMERO y recién después cambia su
// memoria; y no se da por cierto: `tests/plataforma-circuito-de-la-carpeta.test.mjs`
// lo compara contra el archivo real, byte a byte, antes y después de reemplazar.
//
// LA REVISIÓN QUE SE VIO ES LA QUE SE USA. `reemplazarCircuito` no le pregunta al
// motor «¿en qué revisión estás?» justo antes de reemplazar: usa la revisión que vio
// el último `leerCircuito`. Es a propósito. Entre que el gestor leyó el circuito
// (y avisó, y dejó la copia) y el momento de reemplazar, alguien puede haber movido
// una pieza en la ventana. Con la revisión vista, el motor rechaza y el docente no
// pierde ese cambio sin copia. Preguntarla de nuevo lo pisaría en silencio. Vale una
// sola vez: después de un intento hay que volver a leer.
//
// QUÉ NO HACE: no habla con la plataforma, no decide si corresponde abrir, y no
// borra copias viejas (ver `respaldar`). No importa nada de `nucleo/` ni de
// `vista-fisica/`: recibe el servicio y la función de forma canónica, como el resto
// de `plataforma/`.
//
// QUÉ SE PROBÓ Y QUÉ NO: con el servicio real y archivos reales en una carpeta
// temporal, en Linux; y con el gestor entero entre dos compus, contra una plataforma
// de mentira (`tests/plataforma-gestor-con-circuito-real.test.mjs`). El 3/12/2026
// corrió además contra el emulador de la plataforma (`sgi-cenet` en `ee42d6f`), con
// `tests/plataforma-gestor-circuito-real-integracion.test.mjs`: pasó, y nueve
// mutaciones de este lado dieron rojo. No se probó en Windows (el `rename` de la
// copia), ni con la ventana del circuito abierta en un navegador, ni contra la
// plataforma publicada, ni adentro de una herramienta: hoy nadie lo usa todavía.

import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { huellaDe } from "./proyecto-en-cuenta.ts"
import { resumenDeProyecto, type CircuitoParaResumen } from "./resumen-proyecto.ts"
import type { Circuito, DependenciasGestor } from "./gestor-proyectos.ts"

/** Lo que este archivo usa del proyecto. `Proyecto` (nucleo/ir.ts) lo cumple. */
interface ProyectoVisto {
  readonly placa: string | null
  readonly componentes: readonly unknown[]
  readonly comportamientos: readonly unknown[]
}

/** Lo que este archivo usa del servicio del proyecto. `ServicioDeProyecto` lo cumple. */
export interface ServicioDelCircuito {
  snapshot(): { readonly revision: number; readonly proyecto: ProyectoVisto; readonly vista?: unknown }
  reemplazar(importado: unknown, baseRevision: unknown): { readonly ok: boolean; readonly motivos: readonly { readonly codigo: string }[] }
}

export interface DependenciasCircuito {
  /**
   * El servicio del proyecto de esta carpeta, CON vista. Puede tirar: el proyecto
   * abierto en otro proceso, o el archivo roto.
   */
  obtenerServicio: () => ServicioDelCircuito
  /** `canonicalizar` de `nucleo/canonico.ts`. */
  canonicalizar: (valor: unknown) => string
  /** Dónde se dejan las copias de lo que se va a reemplazar. Se crea si no existe. */
  dirRespaldos: string
  /** La hora de esta compu, en milisegundos. Sólo para el nombre de la copia. */
  ahora: () => number
  /** Sólo para los tests: un disco que falla o que devuelve otra cosa. */
  fs?: DiscoDeRespaldos
}

/** Lo que `respaldar` usa del disco. `node:fs` lo cumple. */
export interface DiscoDeRespaldos {
  mkdirSync(ruta: string, opciones: { recursive: true }): unknown
  writeFileSync(ruta: string, texto: string, codificacion: "utf8"): void
  renameSync(desde: string, hasta: string): void
  readFileSync(ruta: string, codificacion: "utf8"): string
  unlinkSync(ruta: string): void
}

/** Por qué el motor no aceptó el reemplazo, dicho para el docente. Los códigos son un vocabulario cerrado del motor. */
function decirRechazo(motivos: readonly { readonly codigo: string }[]): string {
  const codigos = [...new Set(motivos.map((m) => m.codigo))]
  if (codigos.includes("BASE_REVISION_DESACTUALIZADA")) {
    return "el circuito de esta carpeta cambió mientras lo estaba abriendo (por ejemplo, desde la ventana del circuito). Volvé a pedirlo."
  }
  if (codigos.includes("PERSIST_FAILED")) return "no pude escribir el proyecto en el disco de esta compu."
  const cuales = codigos.slice(0, 3).join(", ") || "sin motivo informado"
  return `este Tecnia Bot no pudo aceptar el proyecto guardado (${cuales}). Puede estar hecho con una versión más nueva de Tecnia Bot.`
}

export function crearCircuitoDeLaCarpeta(deps: DependenciasCircuito): Pick<DependenciasGestor, "leerCircuito" | "respaldar" | "reemplazarCircuito"> {
  const fs: DiscoDeRespaldos = deps.fs ?? { mkdirSync, writeFileSync, renameSync, readFileSync, unlinkSync }
  /** La revisión que vio el último `leerCircuito`, o `null` si no hay ninguna por usar. */
  let revisionVista: number | null = null

  function leerCircuito(): Circuito {
    revisionVista = null
    try {
      const foto = deps.obtenerServicio().snapshot()
      const irJson = deps.canonicalizar(foto.proyecto)
      // Sin vista, o con una vista a medias, `resumenDeProyecto` tira y esto sale
      // como `ilegible` por el `catch` de abajo: no se guarda con un resumen
      // inventado. Acá había además un chequeo propio de la forma de la vista; al
      // verificarlo por mutación, sacarlo no ponía rojo nada, porque este camino ya
      // lo cubre. Se sacó.
      const resumen = resumenDeProyecto(foto.vista as CircuitoParaResumen)
      const vacio = foto.proyecto.placa === null && foto.proyecto.componentes.length === 0 && foto.proyecto.comportamientos.length === 0
      revisionVista = foto.revision
      return { estado: "ok", irJson, resumen, vacio }
    } catch {
      return { estado: "ilegible" }
    }
  }

  /**
   * Deja `irJson` en un archivo aparte y sólo dice `ok` si lo releyó y es igual.
   *
   * El nombre lleva la hora y la huella del contenido: dos copias distintas no se
   * pisan, y la misma copia pedida dos veces es el mismo archivo.
   *
   * NO BORRA COPIAS VIEJAS. Cada una pesa a lo sumo unos 32 KB y sólo se hace al
   * abrir un proyecto encima de otro. Borrarlas es borrar trabajo del docente:
   * queda para cuando haya una regla decidida, no para un límite puesto a ojo.
   */
  function respaldar(irJson: string): { estado: "ok"; ruta: string } | { estado: "no-pude" } {
    const cuando = new Date(deps.ahora()).toISOString().replace(/[:.]/g, "-")
    const ruta = join(deps.dirRespaldos, `circuito-${cuando}-${huellaDe(irJson).slice(0, 12)}.json`)
    const temporal = `${ruta}.tmp-${process.pid}`
    try {
      fs.mkdirSync(deps.dirRespaldos, { recursive: true })
      fs.writeFileSync(temporal, irJson, "utf8")
      fs.renameSync(temporal, ruta)
      if (fs.readFileSync(ruta, "utf8") !== irJson) return { estado: "no-pude" }
      return { estado: "ok", ruta }
    } catch {
      try {
        fs.unlinkSync(temporal)
      } catch {
        // Puede que ni se haya creado. La copia no quedó, y eso es lo que se informa.
      }
      return { estado: "no-pude" }
    }
  }

  function reemplazarCircuito(irJson: string): { estado: "ok"; irJson: string | null } | { estado: "rechazado"; motivo: string } {
    const base = revisionVista
    revisionVista = null
    if (base === null) return { estado: "rechazado", motivo: "Tecnia Bot no había leído el circuito de esta carpeta justo antes de reemplazarlo." }
    let importado: unknown
    try {
      importado = JSON.parse(irJson)
    } catch {
      return { estado: "rechazado", motivo: "lo que vino de la cuenta no es un proyecto que Tecnia Bot pueda leer." }
    }
    let servicio: ServicioDelCircuito
    try {
      servicio = deps.obtenerServicio()
    } catch {
      return { estado: "rechazado", motivo: "no pude abrir el proyecto de esta carpeta (puede estar abierto en otro Tecnia Bot)." }
    }
    // Si `reemplazar` tira, NO se atrapa: ahí no se sabe si reemplazó, y eso lo dice
    // el gestor («NO SÉ si quedó abierto»). Atraparlo acá lo convertiría en un
    // «sigue como estaba» que nadie comprobó.
    const r = servicio.reemplazar(importado, base)
    if (!r.ok) return { estado: "rechazado", motivo: decirRechazo(r.motivos) }
    try {
      return { estado: "ok", irJson: deps.canonicalizar(servicio.snapshot().proyecto) }
    } catch {
      return { estado: "ok", irJson: null }
    }
  }

  return { leerCircuito, respaldar, reemplazarCircuito }
}
