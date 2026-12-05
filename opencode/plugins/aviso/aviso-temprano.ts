// Aviso temprano al empezar a trabajar (agregado 3 del contrato del gestor de
// proyectos, obligación 17; decisión D-25 del dueño).
//
// QUÉ HACE. En la PRIMERA respuesta de una charla con el agente tecnia-bot, le pregunta a
// la plataforma si en la cuenta hay una versión más nueva del proyecto atado a esta
// carpeta. Si la hay, le pasa al modelo el aviso que arma el gestor
// (`plataforma/gestor-proyectos.ts`, `avisoTemprano`) para que se lo cuente al docente.
// Si no hay nada que avisar, no agrega nada.
//
// SÓLO MIRA Y AVISA (D-25). No trae ni guarda nada, no toca lo anotado en la carpeta. El
// texto que se le pasa al modelo se lo dice con todas las letras: si el docente quiere la
// versión de la cuenta, que la pida.
//
// CALLA CUANDO NO SABE. En modo aula, sin cuenta vinculada, sin conexión, con la carpeta sin
// atar o si la plataforma tarda más que el tope, no se dice nada: nadie pidió este aviso, y
// un error a destiempo es ruido. Eso lo decide el gestor; acá se agrega el tope de tiempo,
// porque esta consulta corre ANTES de que el modelo empiece a contestar y no puede trabarlo.
//
// UNA VEZ POR CHARLA, Y EN EL PRIMER TURNO. OpenCode arma el pedido al modelo en cada paso
// del turno (un paso por cada tool que el modelo llama), así que el aviso se agrega en todos
// los pasos del primer turno, con la consulta hecha una sola vez. En el segundo mensaje del
// docente ya no va: si el modelo no lo dijo en su primera respuesta, repetirlo después
// confundiría.
//
// CÓMO SE ENGANCHA (medido en OpenCode 1.18.18 el 4/12/2026, con un plugin de prueba en un
// perfil aislado): `chat.message` llega primero, con la sesión y el agente; después
// `experimental.chat.system.transform` llega una vez por paso, con la sesión y la lista de
// textos de sistema; lo que se agrega a esa lista le llega al modelo (el modelo obedeció
// una instrucción puesta ahí). El plugin conoce la carpeta de trabajo por `directory`.
//
// Este archivo no importa nada de OpenCode ni de la plataforma: recibe la consulta hecha.
// Por eso se prueba entero con funciones de mentira (`tests/aviso-temprano-plugin.test.mjs`).

export const AGENTE = "tecnia-bot"

/** Cuánto se espera a la plataforma antes de callar, en milisegundos. */
export const TOPE_MS = 5000

export interface DependenciasAviso {
  /** El aviso del gestor, o "" si no hay nada que decir. Puede tardar o fallar. */
  obtenerAviso: () => Promise<string>
  /** Cuánto esperar como mucho. */
  topeMs?: number
  /** Se inyecta sólo en las pruebas. */
  esperar?: (ms: number) => Promise<void>
}

/** El texto que se le agrega al sistema. Exportado para las pruebas. */
export function paraElModelo(aviso: string): string {
  return (
    `AVISO AL EMPEZAR (lo detectó Tecnia Bot solo; el docente no lo pidió): ${aviso}\n` +
    `En tu PRIMERA respuesta de esta charla, antes de cualquier otra cosa y en un párrafo aparte, contale este aviso al docente con tus palabras: ` +
    `qué proyecto, cuándo y desde qué compu se guardó la versión más nueva, y que no trajiste ni cambiaste nada. ` +
    `No le nombres acciones ni herramientas (nada de 'abrir' entre comillas): si quiere la versión de la cuenta, que te lo pida, y ahí la traés vos. ` +
    `Decilo una sola vez. No traigas ni guardes nada por tu cuenta.`
  )
}

interface Sesion {
  agente: string | undefined
  mensajes: number
  aviso?: Promise<string>
}

export function crearAvisoAlEmpezar(deps: DependenciasAviso): {
  alMensaje(sesion: string, agente: string | undefined): void
  alArmarSistema(sesion: string, sistema: string[]): Promise<void>
} {
  const sesiones = new Map<string, Sesion>()
  const tope = deps.topeMs ?? TOPE_MS
  const esperar = deps.esperar ?? ((ms: number) => new Promise<void>((listo) => setTimeout(listo, ms).unref?.()))

  function consultar(): Promise<string> {
    let aviso: Promise<string>
    try {
      aviso = deps.obtenerAviso().then((t) => (typeof t === "string" ? t : ""), () => "")
    } catch {
      return Promise.resolve("")
    }
    return Promise.race([aviso, esperar(tope).then(() => "")])
  }

  return {
    alMensaje(sesion, agente) {
      const s = sesiones.get(sesion) ?? { agente: undefined, mensajes: 0 }
      s.agente = agente
      s.mensajes++
      sesiones.set(sesion, s)
    },
    async alArmarSistema(sesion, sistema) {
      const s = sesiones.get(sesion)
      if (!s || s.agente !== AGENTE || s.mensajes !== 1) return
      s.aviso ??= consultar()
      const aviso = await s.aviso
      if (aviso) sistema.push(paraElModelo(aviso))
    },
  }
}
