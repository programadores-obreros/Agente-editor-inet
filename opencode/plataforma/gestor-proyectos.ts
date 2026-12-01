// Gestor de proyectos — guardar el proyecto de esta carpeta en la cuenta del docente,
// y ver, renombrar o mandar a la papelera los que ya guardó.
//
// SIEMPRE A PEDIDO. Nada de esto corre solo (contrato del gestor de proyectos, §1,
// principio 5): el docente dice «guardá este proyecto en mi cuenta» y el bot hace
// eso y cuenta lo que pasó. Lo que devuelven estas funciones es el texto que el
// agente le repite al docente.
//
// CINCO REGLAS DE ESTE ARCHIVO:
//
// 1. NADA SE AFIRMA SIN COMPROBARLO. «Guardé» sale de que la plataforma confirmó la
//    versión nueva (o, en un reintento, de haber releído el proyecto). Si no se
//    sabe, se dice que no se sabe y qué hacer.
//
// 2. NUNCA SE PISA SIN QUE EL DOCENTE LO HAYA VISTO. Si otra compu guardó el mismo
//    proyecto, la primera llamada no cambia nada: muestra cuándo y desde dónde se
//    guardó lo otro. Recién una segunda llamada con `pisar` pisa, y sólo sobre
//    EXACTAMENTE lo que se mostró: el mismo proyecto, la misma versión de la cuenta
//    y el mismo circuito de esta carpeta (§5, obligación 4).
//
// 3. UN CREAR SE ANOTA ANTES DE MANDARLO. Si la respuesta se pierde, repetir el
//    guardado con el mismo nombre no crea un segundo proyecto: usa el mismo id
//    (ver `proyecto-en-cuenta.ts`).
//
// 4. LA PAPELERA NO ES BORRAR. Se dice «quedó en la papelera, se recupera desde la
//    web». Nunca «lo borré» (§5, obligación 6).
//
// 5. EN MODO AULA NO SE GUARDA NADA EN NINGUNA CUENTA (decisión D-10 del dueño).
//
// QUÉ NO HACE TODAVÍA: abrir en esta carpeta un proyecto guardado. Eso reemplaza
// el proyecto de trabajo y pide otra decisión. Por eso, ante un conflicto, acá se
// ofrecen dos de los tres caminos del contrato (pisar o guardar como nuevo) y se
// dice que el tercero todavía no está.
//
// CÓMO LLEGA EL CIRCUITO. Este archivo no sabe leer el proyecto de trabajo: se lo
// da quien lo usa (`leerCircuito`), ya como texto y con su resumen armado. Así
// `plataforma/` no depende del motor ni de la vista.
//
// LO QUE ESTE ARCHIVO TODAVÍA NO PROBÓ: nada de acá corrió contra la plataforma ni
// su emulador, ni dentro de OpenCode: ningún tool lo usa todavía.

import type { DependenciasConSesion, FetchLike } from "./api.ts"
import { anotar, huellaDe, leerAnotado } from "./proyecto-en-cuenta.ts"
import type { Anotado, Guardado } from "./proyecto-en-cuenta.ts"
import * as remotos from "./proyectos-remotos.ts"
import * as sesion from "./sesion-local.ts"
import { decirFalla, modoDelPerfil } from "./sincronizar.ts"

/** El proyecto de trabajo de esta carpeta, como lo necesita este archivo. */
export type Circuito =
  /** `vacio`: sin placa elegida y sin piezas ni reglas. */
  | { estado: "ok"; irJson: string; resumen: string; vacio: boolean }
  | { estado: "sin-proyecto" }
  | { estado: "ilegible" }

export interface DependenciasGestor {
  fetch: FetchLike
  /** URL base de la API del bot, ya validada. */
  api: string
  /** Carpeta de configuración de OpenCode: ahí están la sesión y el perfil. */
  carpeta: string
  /** Carpeta de datos del proyecto de trabajo (`.tecnia-vista-fisica`). */
  dirDatos: string
  leerCircuito: () => Circuito
  /** Cómo se le dice una fecha al docente. Se inyecta porque depende del idioma y la zona de la compu. */
  decirFecha: (ms: number) => string
}

export interface OpcionesGuardar {
  /** Obligatorio la primera vez que se guarda un proyecto, y al guardarlo como nuevo. */
  nombre?: string
  /** Sólo DESPUÉS de que se mostró un conflicto y el docente eligió pisar lo de la cuenta. */
  pisar?: boolean
  /** Guardarlo como un proyecto aparte, aunque esta carpeta ya tenga uno guardado. */
  comoNuevo?: boolean
}

/** El conflicto que se le mostró al docente. `pisar` sólo vale sobre esto mismo. */
interface Mostrado {
  proyectoId: string
  version: number
  huella: string
}

const NOMBRE_DE_CAMPO: Record<remotos.Campo, string> = {
  nombre: `el nombre (de 1 a ${remotos.MAX_LARGO_NOMBRE} caracteres, en una sola línea)`,
  irJson: "el circuito (es demasiado grande para guardarlo en la cuenta)",
  resumen: "el resumen del circuito",
  esquema: "el formato del proyecto (esta versión de Tecnia Bot es más vieja que la plataforma: hay que actualizarla)",
}

const SIN_NOMBRE =
  "Para guardarlo hace falta un nombre. Preguntale al docente cómo quiere llamar al proyecto y repetí la acción con ese nombre. No guardé nada."

function decirCompu(etiqueta: string): string {
  return etiqueta ? `la compu «${etiqueta}»` : "otra compu (sin nombre)"
}

export function crearGestor(deps: DependenciasGestor): {
  listar(): Promise<string>
  guardar(opciones?: OpcionesGuardar): Promise<string>
  renombrar(nombre: string, id?: string): Promise<string>
  papelera(id?: string): Promise<string>
} {
  let mostrado: Mostrado | null = null

  /** Devuelve con qué hablarle a la plataforma, o el mensaje de por qué no se puede. */
  function preparar(): { conSesion: DependenciasConSesion } | { no: string } {
    if (modoDelPerfil(deps.carpeta) === "aula") {
      return { no: "Esta compu está en modo aula: los proyectos que se arman acá son del grupo, no de una persona, así que no se guardan en ninguna cuenta. No hice nada." }
    }
    const guardada = sesion.leerSesionGuardada(deps.carpeta)
    if (guardada.estado === "sin-sesion") {
      return { no: "No hay ninguna cuenta de Tecnia Lab vinculada en esta compu. Primero hay que vincularla con la acción 'vincular'. No hice nada." }
    }
    if (guardada.estado === "ilegible" || guardada.sesion.base !== deps.api) {
      return { no: "La sesión guardada en esta compu no se puede usar. Usá la acción 'estado' para ver qué pasa. No hice nada." }
    }
    const token = guardada.sesion.token
    return { conSesion: { fetch: deps.fetch, base: deps.api, token: async () => token } }
  }

  /** Lo anotado en esta carpeta que vale para ESTA dirección de la plataforma. */
  function loAnotado(): { guardado?: Guardado; anotado: Anotado } | { no: string } {
    const leido = leerAnotado(deps.dirDatos)
    if (leido.estado === "ilegible") {
      return { no: `En esta carpeta hay un archivo que dice a qué proyecto de la cuenta corresponde este circuito, pero no lo puedo leer (${leido.ruta}). No sigo sin saber qué dice: si lo ignorara, podría crear un proyecto duplicado en la cuenta. No hice nada.` }
    }
    const anotado: Anotado = {}
    if (leido.guardado?.base === deps.api) anotado.guardado = leido.guardado
    if (leido.pendiente?.base === deps.api) anotado.pendiente = leido.pendiente
    return { guardado: anotado.guardado, anotado }
  }

  // ── listar ────────────────────────────────────────────────────────────────

  async function listar(): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no
    const local = loAnotado()
    if ("no" in local) return local.no

    const lista = await remotos.listarProyectos(listo.conSesion)
    if (lista.estado !== "ok") return `No pude traer la lista de proyectos guardados: ${decirFalla(lista)}. No sé qué hay en la cuenta.`
    if (lista.proyectos.length === 0) {
      return `«Mis proyectos guardados» está vacío: en la cuenta todavía no hay ningún proyecto guardado (entran hasta ${lista.tope}).`
    }
    const renglones = lista.proyectos.map((p, i) => {
      const esEste = local.guardado?.proyectoId === p.id ? " — es el que está abierto en esta carpeta" : ""
      return `${i + 1}. ${p.nombre}${esEste}\n   Guardado el ${deps.decirFecha(p.actualizado)} desde ${decirCompu(p.etiquetaCompu)}. [id: ${p.id}]`
    })
    return (
      `«Mis proyectos guardados» (${lista.proyectos.length} de ${lista.tope}), el más nuevo primero:\n\n${renglones.join("\n")}\n\n` +
      `El texto entre corchetes es el id de cada proyecto: usalo para renombrar o mandar a la papelera, pero NO se lo muestres al docente. ` +
      `Las notas y los archivos de cada proyecto se ven y se editan en la plataforma, no acá.`
    )
  }

  // ── guardar ───────────────────────────────────────────────────────────────

  function decirNoCabe(campo: remotos.Campo): string {
    return `No se puede guardar: no entra ${NOMBRE_DE_CAMPO[campo]}. No se guardó nada.`
  }

  async function crear(conSesion: DependenciasConSesion, circuito: { irJson: string; resumen: string }, huella: string, anotado: Anotado, nombreCrudo: string | undefined): Promise<string> {
    if (nombreCrudo === undefined) return SIN_NOMBRE
    const nombre = remotos.prepararNombre(nombreCrudo)
    if (nombre === null) return decirNoCabe("nombre")

    // Si quedó un crear a medias de ESTE mismo circuito con ESTE mismo nombre, se
    // reintenta sobre su id: así no aparece un segundo proyecto en la cuenta.
    const previo = anotado.pendiente
    const proyectoId = previo && previo.huella === huella && previo.nombre === nombre ? previo.proyectoId : remotos.nuevoIdDeProyecto()
    const pendiente = { base: deps.api, proyectoId, nombre, huella }
    if (anotar(deps.dirDatos, { guardado: anotado.guardado, pendiente }).estado !== "anotado") {
      return "No pude anotar en esta carpeta que voy a guardar el proyecto, y sin eso un reintento podría duplicarlo en la cuenta. No mandé nada. Revisá que se pueda escribir en la carpeta del proyecto."
    }

    const r = await remotos.crearProyecto(conSesion, proyectoId, { nombre, irJson: circuito.irJson, resumen: circuito.resumen })
    if (r.estado === "guardado") {
      const escrito = anotar(deps.dirDatos, { guardado: { base: deps.api, proyectoId, version: 1, nombre: r.nombre, huella } })
      const como = r.comprobado === "relectura" ? "Un intento anterior ya lo había guardado: lo volví a leer de la cuenta y es este mismo circuito." : "La plataforma lo confirmó."
      const otroNombre = r.nombre !== nombre ? ` En la cuenta se llama «${r.nombre}» (le cambiaron el nombre desde la web).` : ""
      if (escrito.estado !== "anotado") {
        return `Guardé el proyecto «${r.nombre}» en la cuenta. ${como}${otroNombre} PERO no pude anotarlo en esta carpeta (${escrito.ruta}): si lo volvés a guardar desde acá, va a pedir nombre y quedaría como otro proyecto. Avisale al docente.`
      }
      return `Guardé el proyecto «${r.nombre}» en la cuenta. ${como}${otroNombre} Ya aparece en «Mis proyectos guardados» de la plataforma, donde se le pueden agregar notas y archivos.`
    }

    // En estos casos se sabe que NO quedó guardado con este id: lo pendiente se quita.
    const quitarPendiente = (): void => void anotar(deps.dirDatos, { guardado: anotado.guardado })
    if (r.estado === "no-cabe") {
      quitarPendiente()
      return decirNoCabe(r.campo)
    }
    if (r.estado === "tope-de-proyectos") {
      quitarPendiente()
      return `No se guardó: la cuenta ya tiene los ${r.max} proyectos que entran. Para hacer lugar hay que mandar alguno a la papelera (acción 'papelera', o desde la plataforma).`
    }
    if (r.estado === "conflicto" || r.estado === "en-papelera") {
      quitarPendiente()
      return "No se guardó: la plataforma dice que ese proyecto ya existía con otro contenido. No lo toqué. Repetí la acción: va a intentar de nuevo como un proyecto distinto."
    }
    if (r.estado === "pedido-mal-armado") {
      quitarPendiente()
      return "No se guardó: el proyecto de esta carpeta no tiene la forma que acepta la plataforma. Es una falla de Tecnia Bot, no algo que el docente pueda corregir."
    }
    // Acá no se sabe cómo terminó. Lo pendiente QUEDA: es lo que hace seguro reintentar.
    const porque = r.estado === "sin-comprobar" ? "la plataforma dice que ya había un proyecto con ese id y no pude volver a leerlo para comparar" : decirFalla(r)
    return `NO SÉ si el proyecto quedó guardado: ${porque}. No doy nada por guardado. Repetí la acción con el mismo nombre («${nombre}»): si ya había quedado, lo va a comprobar; si no, lo guarda. No se va a duplicar.`
  }

  async function guardar(opciones: OpcionesGuardar = {}): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no

    const circuito = deps.leerCircuito()
    if (circuito.estado === "sin-proyecto") return "En esta carpeta todavía no hay ningún proyecto armado, así que no hay nada para guardar. No hice nada."
    if (circuito.estado === "ilegible") return "No pude leer el proyecto de esta carpeta, así que no lo mando a la cuenta. No hice nada."
    if (circuito.vacio) return "El proyecto de esta carpeta está vacío (sin placa, piezas ni reglas): no hay nada para guardar. No hice nada."

    const local = loAnotado()
    if ("no" in local) return local.no
    const huella = huellaDe(circuito.irJson)
    const ya = local.guardado

    if (!ya || opciones.comoNuevo === true) {
      mostrado = null
      return crear(listo.conSesion, circuito, huella, local.anotado, opciones.nombre)
    }

    // Volver a guardar el proyecto que esta carpeta ya tiene en la cuenta.
    let versionAnterior = ya.version
    if (opciones.pisar === true) {
      const eraLoMostrado = mostrado !== null && mostrado.proyectoId === ya.proyectoId && mostrado.huella === huella
      if (!eraLoMostrado) {
        mostrado = null
        return "No pisé nada: 'pisar' sólo vale justo después de que mostré que en la cuenta había otra versión de este proyecto, y sobre el mismo circuito que había en ese momento. Repetí 'guardar' sin 'pisar' para ver cómo está ahora."
      }
      versionAnterior = mostrado!.version
    } else if (huella === ya.huella) {
      return `El proyecto «${ya.nombre}» no cambió desde la última vez que lo guardé en la cuenta. No hizo falta guardar nada.`
    }

    const r = await remotos.guardarProyecto(listo.conSesion, ya.proyectoId, { irJson: circuito.irJson, resumen: circuito.resumen, versionAnterior })
    if (r.estado === "guardado") {
      mostrado = null
      const escrito = anotar(deps.dirDatos, { guardado: { ...ya, version: r.version, huella }, pendiente: local.anotado.pendiente })
      if (escrito.estado !== "anotado") {
        return `Guardé los cambios de «${ya.nombre}» en la cuenta; la plataforma lo confirmó. PERO no pude anotarlo en esta carpeta (${escrito.ruta}): el próximo guardado desde acá va a avisar un conflicto que no es tal. Avisale al docente.`
      }
      return `Guardé los cambios de «${ya.nombre}» en la cuenta; la plataforma lo confirmó.`
    }
    if (r.estado === "conflicto") {
      mostrado = { proyectoId: ya.proyectoId, version: r.version, huella }
      return (
        `NO guardé nada: en la cuenta hay una versión de «${ya.nombre}» más nueva que la que salió de esta carpeta. ` +
        `Se guardó el ${deps.decirFecha(r.actualizado)} desde ${decirCompu(r.etiquetaCompu)}.\n\n` +
        `Contale eso al docente y preguntale qué quiere hacer:\n` +
        `- Quedarse con lo de ESTA carpeta (se pierde lo que hay en la cuenta): repetí 'guardar' con pisar en true.\n` +
        `- Guardar lo de esta carpeta como un proyecto APARTE, sin tocar el otro: repetí 'guardar' con comoNuevo en true y un nombre nuevo.\n` +
        `- Traer a esta carpeta lo que hay en la cuenta: todavía no se puede hacer desde Tecnia Bot. Decíselo así, no lo inventes.`
      )
    }
    mostrado = null
    if (r.estado === "sin-proyecto") {
      return `No guardé nada: «${ya.nombre}» ya no existe en la cuenta (lo borraron del todo, o pasó su tiempo en la papelera). El circuito sigue acá, en esta carpeta. Si el docente quiere, se puede guardar como un proyecto nuevo: repetí 'guardar' con comoNuevo en true y un nombre.`
    }
    if (r.estado === "en-papelera") {
      return `No guardé nada: «${ya.nombre}» está en la papelera de la cuenta. Se recupera desde la plataforma, en «Mis proyectos guardados»; después se puede volver a guardar. O se guarda lo de esta carpeta como un proyecto nuevo: repetí 'guardar' con comoNuevo en true y un nombre.`
    }
    if (r.estado === "no-cabe") return decirNoCabe(r.campo)
    if (r.estado === "pedido-mal-armado" || r.estado === "tope-de-proyectos") {
      return "No se guardó: la plataforma no aceptó el pedido tal como lo armó Tecnia Bot. Es una falla de Tecnia Bot, no algo que el docente pueda corregir."
    }
    return `No pude guardar los cambios de «${ya.nombre}» en la cuenta: ${decirFalla(r)}. No doy nada por guardado.`
  }

  // ── renombrar y papelera ──────────────────────────────────────────────────

  /** Sobre qué proyecto actuar: el id que vino, o el de esta carpeta. */
  function elegir(id: string | undefined, guardado: Guardado | undefined): { proyectoId: string } | { no: string } {
    if (id !== undefined) {
      if (!remotos.esIdDeProyecto(id)) return { no: "Ese id de proyecto no es válido. Usá la acción 'listar' y copiá el id tal como viene entre corchetes. No hice nada." }
      return { proyectoId: id }
    }
    if (!guardado) return { no: "El proyecto de esta carpeta no está guardado en la cuenta, así que no sé a cuál te referís. Usá la acción 'listar' y pasá el id del proyecto. No hice nada." }
    return { proyectoId: guardado.proyectoId }
  }

  async function renombrar(nombreCrudo: string, id?: string): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no
    const local = loAnotado()
    if ("no" in local) return local.no
    const cual = elegir(id, local.guardado)
    if ("no" in cual) return cual.no
    const nombre = remotos.prepararNombre(nombreCrudo)
    if (nombre === null) return `No se puede usar ese nombre: tiene que tener de 1 a ${remotos.MAX_LARGO_NOMBRE} caracteres, en una sola línea. No cambié nada.`

    const r = await remotos.renombrarProyecto(listo.conSesion, cual.proyectoId, nombre)
    if (r.estado === "renombrado") {
      let resto = ""
      if (local.guardado?.proyectoId === cual.proyectoId) {
        const escrito = anotar(deps.dirDatos, { guardado: { ...local.guardado, nombre: r.nombre }, pendiente: local.anotado.pendiente })
        if (escrito.estado !== "anotado") resto = ` En esta carpeta no pude anotar el nombre nuevo (${escrito.ruta}): acá lo voy a seguir nombrando con el anterior hasta el próximo guardado.`
      }
      return `El proyecto ahora se llama «${r.nombre}» en la cuenta; la plataforma lo confirmó.${resto}`
    }
    if (r.estado === "sin-proyecto") return "No cambié nada: ese proyecto ya no existe en la cuenta."
    if (r.estado === "en-papelera") return "No cambié nada: ese proyecto está en la papelera. Se recupera desde la plataforma y después se le puede cambiar el nombre."
    if (r.estado === "no-cabe") return "La plataforma no aceptó ese nombre. No cambié nada."
    if (r.estado === "pedido-mal-armado") return "No cambié nada: el pedido salió mal armado. Es una falla de Tecnia Bot."
    return `No pude cambiar el nombre: ${decirFalla(r)}. No doy nada por cambiado.`
  }

  async function papelera(id?: string): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no
    const local = loAnotado()
    if ("no" in local) return local.no
    const cual = elegir(id, local.guardado)
    if ("no" in cual) return cual.no

    const r = await remotos.mandarAPapelera(listo.conSesion, cual.proyectoId)
    if (r.estado === "en-papelera") {
      let resto = ""
      if (local.guardado?.proyectoId === cual.proyectoId) {
        // El circuito de esta carpeta NO se toca. Sólo deja de estar atado a ese proyecto.
        const escrito = anotar(deps.dirDatos, { pendiente: local.anotado.pendiente })
        resto =
          escrito.estado === "anotado"
            ? " El circuito de esta carpeta sigue acá, sin cambios; ya no está atado a ese proyecto de la cuenta."
            : ` El circuito de esta carpeta sigue acá, sin cambios, pero no pude desatarlo de ese proyecto (${escrito.ruta}): si lo guardás, va a avisar que está en la papelera.`
      }
      return `El proyecto quedó en la papelera de la cuenta. NO está borrado: se puede recuperar desde la plataforma, en «Mis proyectos guardados», hasta el ${deps.decirFecha(r.purgarEn)}. Después de esa fecha se borra del todo.${resto}`
    }
    if (r.estado === "sin-proyecto") return "No hice nada: ese proyecto ya no existe en la cuenta."
    if (r.estado === "papelera-llena") {
      return `No lo mandé a la papelera: la papelera de la cuenta está llena (${r.max} proyectos). El proyecto sigue activo, sin cambios. Para hacer lugar hay que vaciar la papelera desde la plataforma.`
    }
    if (r.estado === "pedido-mal-armado") return "No hice nada: el pedido salió mal armado. Es una falla de Tecnia Bot."
    return `No pude mandarlo a la papelera: ${decirFalla(r)}. No doy nada por hecho: el proyecto puede seguir activo.`
  }

  return { listar, guardar, renombrar, papelera }
}
