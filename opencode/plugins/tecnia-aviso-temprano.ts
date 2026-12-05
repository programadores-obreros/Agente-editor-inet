// ============================================================================
// Tecnia Bot — plugin de servidor que, al empezar una charla, avisa si en la
// cuenta de Tecnia Lab hay una versión más nueva del proyecto de esta carpeta.
// El porqué, lo medido y las reglas están en aviso/aviso-temprano.ts.
//
// Se carga solo, igual que tecnia-idioma.ts y tecnia-resguardo.ts: OpenCode
// levanta `plugins/*.ts` del config y exige `export default { id, server }`.
// De este archivo sólo sale el `default`: un export suelto que sea función lo
// tomaría el cargador viejo de OpenCode por otro plugin.
//
// LA CONSULTA ES LA MISMA DE LA TOOL proyectos-guardados (`obtenerProyectos`):
// las mismas direcciones (`direccionesDe`), la misma carpeta de datos y el mismo
// gestor, que no escribe nada en el aviso. Se importa perezoso: si falta una
// carpeta de la instalación, este plugin calla en vez de romper el arranque.
// ============================================================================
import type { Plugin, PluginModule } from "@opencode-ai/plugin"
import { crearAvisoAlEmpezar } from "./aviso/aviso-temprano.ts"

const SERVICIO = "tecnia-aviso-temprano"

const server: Plugin = async ({ directory }) => {
  const aviso = crearAvisoAlEmpezar({
    obtenerAviso: async () => {
      const [{ direccionesDe }, { directorioDeDatos }, { obtenerProyectos }] = await Promise.all([
        import("../tool/cuenta.ts"),
        import("../vista-fisica/ubicacion-proyecto.ts"),
        import("../tool/proyectos-guardados.ts"),
      ])
      const direcciones = direccionesDe(process.env)
      if (direcciones.estado !== "ok") return ""
      const proyectos = await obtenerProyectos(direcciones.api, directorioDeDatos(directory))
      return proyectos.avisoTemprano()
    },
  })
  return {
    "chat.message": async (input) => {
      aviso.alMensaje(input.sessionID, input.agent)
    },
    "experimental.chat.system.transform": async (input, output) => {
      if (input.sessionID) await aviso.alArmarSistema(input.sessionID, output.system)
    },
  }
}

export default { id: SERVICIO, server } satisfies PluginModule
