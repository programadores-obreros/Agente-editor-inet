// Los proyectos guardados en la cuenta, como los va a pedir el chat.
//
// PARA QUÉ. `gestor-proyectos.ts` sabe guardar, listar, abrir, renombrar y mandar a
// la papelera; `circuito-de-la-carpeta.ts` sabe leer, copiar y reemplazar el
// circuito de verdad. Acá se juntan los dos y se les pone adelante la puerta por
// la que va a entrar el modelo: una acción con nombre y unos argumentos sueltos.
//
// NO ESTÁ CONECTADO AL CHAT. Falta el archivo de `opencode/tool/`, que es un
// envoltorio de pocas líneas, y falta a propósito: OpenCode registra solo todo lo
// que haya en esa carpeta, y del lado de la plataforma estas funciones todavía no
// están publicadas. Con la herramienta a la vista, el docente pediría «guardá mi
// proyecto» y recibiría un error de una ruta que no existe.
//
// QUÉ SE REVISA ACÁ Y NO MÁS ADENTRO. Lo que manda el modelo no es de fiar en la
// forma: puede mandar una acción que no existe, `pisar: "true"` como texto, o un
// nombre que no es texto. Acá se rechaza eso con un mensaje que dice qué estuvo
// mal. Las tres llaves que cambian algo sin vuelta (`pisar`, `confirmar`,
// `comoNuevo`) valen sólo con un `true` de verdad: un texto, un 1 o cualquier otra
// cosa se rechazan en vez de interpretarse. El gestor, además, no acepta `pisar`
// ni `confirmar` si antes no mostró el aviso: son dos candados distintos.
//
// SIN DIRECCIÓN SEGURA, APAGADO. Igual que la cuenta (`cuenta.ts`,
// `direccionSegura`): https, o http sólo contra esta misma compu.
//
// UNA INSTANCIA POR CARPETA, Y QUE VIVA. El gestor recuerda qué conflicto o qué
// aviso le mostró al docente; si se arma uno nuevo en cada llamada, `pisar` y
// `confirmar` no valen nunca. Quien use esto tiene que guardar la instancia. Si
// Tecnia Bot se cierra en el medio, el docente vuelve a ver el aviso: es a
// propósito, una confirmación no sobrevive a cerrar el programa.
//
// QUÉ SE PROBÓ Y QUÉ NO: `tests/plataforma-proyectos-de-la-carpeta.test.mjs`, con el
// servicio real del proyecto y una plataforma simulada. No se probó adentro de
// OpenCode (no hay herramienta), ni en Windows.

import { join } from "node:path"
import type { FetchLike } from "./api.ts"
import { crearCircuitoDeLaCarpeta, type DependenciasCircuito } from "./circuito-de-la-carpeta.ts"
import { direccionSegura } from "./cuenta.ts"
import { crearGestor } from "./gestor-proyectos.ts"

export const ACCIONES = ["listar", "guardar", "abrir", "renombrar", "papelera", "versiones", "volver"] as const
export type AccionProyectos = (typeof ACCIONES)[number]

/** Lo que puede venir del modelo. Todo es `unknown` hasta que se revisa. */
export interface ArgumentosProyectos {
  nombre?: unknown
  id?: unknown
  pisar?: unknown
  confirmar?: unknown
  comoNuevo?: unknown
  /** El número de una versión anterior, como viene en 'versiones'. Sólo para 'volver'. */
  version?: unknown
}

export interface DependenciasProyectos {
  fetch: FetchLike
  /** URL base de la API del bot. Sin una dirección segura, está apagado. */
  api: string | undefined
  /** Carpeta de configuración de OpenCode: la sesión y el perfil. */
  carpeta: string
  /** Carpeta de datos del proyecto de trabajo (`.tecnia-vista-fisica`). */
  directorioDatos: string
  obtenerServicio: DependenciasCircuito["obtenerServicio"]
  canonicalizar: DependenciasCircuito["canonicalizar"]
  /** El reloj de esta compu, en milisegundos. Se inyecta sólo para poder probarlo. */
  ahora?: () => number
}

export const NO_DISPONIBLE = "Guardar proyectos en la cuenta de Tecnia Lab todavía no está disponible en esta versión de Tecnia Bot. No hice nada."

/** Dónde quedan las copias de seguridad que se hacen antes de abrir un proyecto guardado. */
export function carpetaDeRespaldos(directorioDatos: string): string {
  return join(directorioDatos, "respaldos")
}

const dos = (n: number): string => String(n).padStart(2, "0")

/** Una fecha como la lee un docente, en la hora de esta compu: «3/12/2026 a las 14:05». */
export function decirFecha(ms: number): string {
  const f = new Date(ms)
  return `${f.getDate()}/${f.getMonth() + 1}/${f.getFullYear()} a las ${dos(f.getHours())}:${dos(f.getMinutes())}`
}

/** Lo que no se pudo leer de un argumento: el mensaje para devolver tal cual. */
interface Malo {
  malo: string
}

const esMalo = (x: unknown): x is Malo => typeof x === "object" && x !== null && "malo" in x

/** Una llave: `true` o `false` de verdad. Ausente vale como `false`. Cualquier otra cosa no se interpreta. */
function leerLlave(nombre: string, valor: unknown): boolean | Malo {
  if (valor === undefined) return false
  if (valor === true || valor === false) return valor
  return { malo: `No hice nada: '${nombre}' tiene que ser true o false, y llegó otra cosa. Es una falla de cómo se armó el pedido, no algo que el docente tenga que corregir.` }
}

function leerTexto(nombre: string, valor: unknown): string | undefined | Malo {
  if (valor === undefined || typeof valor === "string") return valor
  return { malo: `No hice nada: '${nombre}' tiene que ser un texto, y llegó otra cosa. Es una falla de cómo se armó el pedido, no algo que el docente tenga que corregir.` }
}

/**
 * Un número de versión: un entero de verdad, 1 o más. Ausente vale como ausente. Un
 * texto como "3" no se interpreta: es señal de un pedido que no se entendió, igual que
 * con las llaves.
 */
function leerVersion(valor: unknown): number | undefined | Malo {
  if (valor === undefined) return undefined
  if (typeof valor === "number" && Number.isSafeInteger(valor) && valor >= 1) return valor
  return { malo: "No hice nada: 'version' tiene que ser un número entero, el de la lista de 'versiones', y llegó otra cosa. Es una falla de cómo se armó el pedido, no algo que el docente tenga que corregir." }
}

export function crearProyectosDeLaCarpeta(deps: DependenciasProyectos): {
  ejecutar(accion: unknown, argumentos?: ArgumentosProyectos): Promise<string>
  avisoTemprano(): Promise<string>
} {
  const api = direccionSegura(deps.api)
  const ahora = deps.ahora ?? Date.now
  const gestor = api
    ? crearGestor({
        fetch: deps.fetch,
        api,
        carpeta: deps.carpeta,
        dirDatos: deps.directorioDatos,
        ...crearCircuitoDeLaCarpeta({
          obtenerServicio: deps.obtenerServicio,
          canonicalizar: deps.canonicalizar,
          dirRespaldos: carpetaDeRespaldos(deps.directorioDatos),
          ahora,
        }),
        decirFecha,
        ahora,
      })
    : null

  async function ejecutar(accion: unknown, argumentos: ArgumentosProyectos = {}): Promise<string> {
    if (!gestor) return NO_DISPONIBLE
    // Sin `accion`: en el OpenCode real (5/12/2026) el modelo mandó `action`, en inglés, y
    // con «no conozco esa acción» creyó que el VALOR estaba mal y repitió lo mismo tres
    // veces. Hay que decirle cuál es el nombre del campo.
    if (accion === undefined) {
      return `No hice nada: falta el campo 'accion' (se escribe así, en castellano y sin tilde; no 'action'). Los valores posibles son: ${ACCIONES.join(", ")}.`
    }
    if (typeof accion !== "string" || !(ACCIONES as readonly string[]).includes(accion)) {
      return `No hice nada: no conozco esa acción. Las que hay son: ${ACCIONES.join(", ")}.`
    }
    // Se leen los seis antes de mirar la acción: una llave mal armada se rechaza
    // aunque esa acción no la use, porque es señal de un pedido que no se entendió.
    const nombre = leerTexto("nombre", argumentos.nombre)
    if (esMalo(nombre)) return nombre.malo
    const id = leerTexto("id", argumentos.id)
    if (esMalo(id)) return id.malo
    const pisar = leerLlave("pisar", argumentos.pisar)
    if (esMalo(pisar)) return pisar.malo
    const confirmar = leerLlave("confirmar", argumentos.confirmar)
    if (esMalo(confirmar)) return confirmar.malo
    const comoNuevo = leerLlave("comoNuevo", argumentos.comoNuevo)
    if (esMalo(comoNuevo)) return comoNuevo.malo
    const version = leerVersion(argumentos.version)
    if (esMalo(version)) return version.malo

    switch (accion as AccionProyectos) {
      case "listar":
        return gestor.listar()
      case "guardar":
        return gestor.guardar({ nombre, pisar, comoNuevo })
      case "abrir":
        return gestor.abrir({ id, confirmar })
      case "renombrar":
        if (nombre === undefined) return "No hice nada: para cambiar el nombre hace falta el nombre nuevo. Preguntáselo al docente."
        return gestor.renombrar(nombre, id)
      case "papelera":
        return gestor.papelera(id)
      case "versiones":
        return gestor.versiones(id)
      case "volver":
        if (version === undefined) return "No hice nada: para volver a una versión hace falta su número. Usá primero la acción 'versiones' y preguntale al docente a cuál quiere volver."
        return gestor.volver({ id, version, confirmar })
    }
  }

  /** "" si no hay nada que avisar o si esto está apagado. Ver `avisoTemprano` en el gestor. */
  async function avisoTemprano(): Promise<string> {
    return gestor ? gestor.avisoTemprano() : ""
  }

  return { ejecutar, avisoTemprano }
}
