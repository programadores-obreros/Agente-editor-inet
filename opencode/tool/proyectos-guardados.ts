/// <reference path="../env.d.ts" />
// Tool "proyectos-guardados" — guardar el proyecto de esta carpeta en la cuenta de
// Tecnia Lab del docente, y volver a abrirlo desde cualquier compu.
//
// Este archivo es sólo el envoltorio. La lógica y sus porqués están en
// `opencode/plataforma/proyectos-de-la-carpeta.ts` (qué se acepta del modelo),
// `gestor-proyectos.ts` (qué se hace con cada pedido) y
// `circuito-de-la-carpeta.ts` (cómo se lee, se copia y se reemplaza el circuito).
// Acá se le da lo que sólo existe dentro de OpenCode: la carpeta de trabajo de
// esta sesión y las direcciones de la plataforma.
//
// LAS DIRECCIONES SON LAS MISMAS QUE LAS DE `cuenta`, y salen de la misma función
// (`direccionesDe`): si esta tool hablara con otra dirección que la que usó
// `cuenta` para vincular, la sesión guardada no serviría, y lo diría el gestor.
//
// UNA INSTANCIA POR CARPETA, QUE VIVE MIENTRAS VIVA EL PROCESO. El gestor recuerda
// qué aviso o qué conflicto le mostró al docente; `confirmar` y `pisar` sólo
// valen sobre eso. Si acá se armara una instancia por llamada, no valdrían nunca.
//
// EL SERVICIO DEL PROYECTO SE PIDE EN CADA USO, no una vez: es el mismo que usan
// `proyecto-fisico` y `vista-fisica` (uno por carpeta y por proceso), y si otro
// Tecnia Bot tiene abierto este proyecto, pedirlo tira. Ese error lo recibe
// `circuito-de-la-carpeta.ts`, que lo dice como «no pude leer el proyecto».

import { tool } from "@opencode-ai/plugin"
import { decirAMedias, direccionesDe } from "./cuenta.ts"
import { directorioDeDatos, ID_PROYECTO_DEFAULT } from "../vista-fisica/ubicacion-proyecto.ts"

type ModuloProyectos = typeof import("../plataforma/proyectos-de-la-carpeta.ts")
type Proyectos = ReturnType<ModuloProyectos["crearProyectosDeLaCarpeta"]>

// Import perezoso (mismo criterio que `cuenta.ts` y `proyecto-fisico.ts`): si falta
// una carpeta en la instalación, sólo esta tool se entera, y recién cuando se usa.
async function armar(api: string, directorioDatos: string): Promise<Proyectos> {
  let modProyectos: ModuloProyectos
  let modSesion: typeof import("../plataforma/sesion-local.ts")
  let modServicio: typeof import("../servidor/servicio-con-vista.ts")
  let modCanonico: typeof import("../nucleo/canonico.ts")
  try {
    ;[modProyectos, modSesion, modServicio, modCanonico] = await Promise.all([
      import("../plataforma/proyectos-de-la-carpeta.ts"),
      import("../plataforma/sesion-local.ts"),
      import("../servidor/servicio-con-vista.ts"),
      import("../nucleo/canonico.ts"),
    ])
  } catch (error) {
    const detalle = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Falta una carpeta de Tecnia Bot ("plataforma", "servidor" o "nucleo") junto a esta tool (no se pudo cargar: ${detalle}). ` +
        `Reinstalá Tecnia Bot (o corré "Reparar Tecnia Bot" desde el menú inicio en Windows) para arreglarlo. No hice nada.`,
    )
  }
  return modProyectos.crearProyectosDeLaCarpeta({
    fetch: (url, init) => fetch(url, init),
    api,
    carpeta: modSesion.carpetaPorDefecto(),
    directorioDatos,
    obtenerServicio: () => modServicio.obtenerServicioDeProyectoConVista({ directorio: directorioDatos, idProyecto: ID_PROYECTO_DEFAULT }),
    canonicalizar: modCanonico.canonicalizar,
  })
}

const instancias = new Map<string, Promise<Proyectos>>()

/** La instancia de esta carpeta contra esta dirección. Exportada para el aviso temprano y para las pruebas. */
export function obtenerProyectos(api: string, directorioDatos: string): Promise<Proyectos> {
  const clave = `${api}\n${directorioDatos}`
  const ya = instancias.get(clave)
  if (ya) return ya
  const nueva = armar(api, directorioDatos)
  instancias.set(clave, nueva)
  // Si la carga falló, la próxima llamada vuelve a intentar en vez de quedarse con el error.
  nueva.catch(() => {
    if (instancias.get(clave) === nueva) instancias.delete(clave)
  })
  return nueva
}

export default tool({
  description: `Proyectos guardados en la cuenta de Tecnia Lab del DOCENTE. Guarda en su cuenta el circuito de esta carpeta (el de proyecto-fisico) y lo vuelve a abrir, en esta compu o en otra. Hace falta una cuenta vinculada (tool cuenta). NO es para alumnos, y en modo aula no hace nada.

SÓLO cuando el docente lo pide ("guardá mi proyecto en mi cuenta", "abrí el semáforo que guardé", "¿qué proyectos tengo guardados?"). No lo ofrezcas ni lo uses por tu cuenta, y nunca para "dejar a salvo" algo sin que te lo pidan.

Acciones:
- listar: los proyectos guardados en la cuenta, con su id.
- guardar: guarda el circuito de esta carpeta. La primera vez hace falta 'nombre': preguntáselo al docente, no lo inventes. Si ya estaba guardado, guarda los cambios sobre el mismo proyecto.
- abrir: trae un proyecto de la cuenta y REEMPLAZA el circuito de esta carpeta. Con 'id' (el de 'listar') abre ése; sin id, el que esta carpeta ya tiene en la cuenta.
- renombrar: cambia el nombre en la cuenta. Hace falta 'nombre'.
- papelera: manda el proyecto a la papelera de la cuenta. NO lo borra: nunca digas "lo borré".
- versiones: las versiones ANTERIORES de un proyecto (las últimas 10), con su número. La actual no aparece: es la que se abre con 'abrir'.
- volver: vuelve a una versión anterior. Hace falta 'version' (el número de 'versiones'). Reemplaza el circuito de esta carpeta por esa versión y la guarda en la cuenta como una versión nueva: lo que había pasa al historial, no se pierde.

TRES LLAVES QUE NUNCA VAN EN LA PRIMERA LLAMADA:
- pisar: sólo DESPUÉS de que 'guardar' devolvió que en la cuenta hay una versión más nueva, se lo mostraste al docente y él eligió quedarse con lo de esta carpeta.
- confirmar: sólo DESPUÉS de que 'abrir' o 'volver' avisó que el circuito de esta carpeta no está guardado, se lo contaste al docente y él eligió seguir igual.
- comoNuevo: sólo si el docente pidió guardarlo como un proyecto APARTE, con otro nombre.
Las tres deciden algo que no tiene vuelta atrás fácil: las decide el docente, no vos. Si dudás, preguntá.

Repetile al docente lo que devuelve el tool tal como viene. Si dice "NO guardé nada", "NO abrí nada" o "NO SÉ si quedó guardado", es eso: no digas que salió bien. Si dice que no se puede recuperar, no prometas que sí.`,
  args: {
    accion: tool.schema
      .enum(["listar", "guardar", "abrir", "renombrar", "papelera", "versiones", "volver"])
      .describe("'listar' los proyectos de la cuenta; 'guardar' el circuito de esta carpeta; 'abrir' uno guardado (reemplaza el de esta carpeta); 'renombrar'; 'papelera' (no borra); 'versiones' anteriores de un proyecto; 'volver' a una de ellas."),
    nombre: tool.schema.string().optional().describe("El nombre del proyecto, como lo dijo el docente. Para 'guardar' la primera vez o con comoNuevo, y para 'renombrar'."),
    id: tool.schema.string().optional().describe("El id de un proyecto, copiado tal cual de lo que devolvió 'listar'. Para 'abrir', 'renombrar', 'papelera', 'versiones' o 'volver' sobre un proyecto que no es el de esta carpeta."),
    pisar: tool.schema.boolean().optional().describe("Sólo para 'guardar', y sólo DESPUÉS de que el tool mostró un conflicto y el docente eligió pisar lo de la cuenta. Nunca en la primera llamada."),
    confirmar: tool.schema.boolean().optional().describe("Sólo para 'abrir' o 'volver', y sólo DESPUÉS de que el tool avisó que lo de esta carpeta no está guardado y el docente eligió seguir igual. Nunca en la primera llamada."),
    comoNuevo: tool.schema.boolean().optional().describe("Sólo para 'guardar': guardarlo como un proyecto aparte. Sólo si el docente lo pidió."),
    version: tool.schema.number().int().optional().describe("Sólo para 'volver': el número de una versión, copiado de lo que devolvió 'versiones'. La elige el docente."),
  },
  async execute(args, ctx) {
    // Antes de cargar nada: una configuración a medias no llega a tocar la carpeta ni la red.
    const direcciones = direccionesDe(process.env)
    if (direcciones.estado === "a-medias") return decirAMedias(direcciones)
    let proyectos: Proyectos
    try {
      proyectos = await obtenerProyectos(direcciones.api, directorioDeDatos(ctx.directory))
    } catch (error) {
      // Acá sólo puede fallar la carga de las carpetas: ese mensaje sí se muestra.
      return error instanceof Error ? error.message : "No pude cargar los proyectos guardados. No hice nada."
    }
    try {
      return await proyectos.ejecutar(args.accion, { nombre: args.nombre, id: args.id, pisar: args.pisar, confirmar: args.confirmar, comoNuevo: args.comoNuevo, version: args.version })
    } catch {
      // El detalle no se muestra: un error de acá adentro podría traer el token.
      return "No pude completar la acción por un error inesperado. NO doy nada por hecho: usá la acción 'listar' para ver cómo quedó en la cuenta."
    }
  },
})
