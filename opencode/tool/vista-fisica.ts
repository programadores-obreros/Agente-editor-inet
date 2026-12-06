/// <reference path="../env.d.ts" />
// Tool "vista física" — Phase 2, Slice 1 (writer W4, tarea 2,
// PHASE_2_SLICE_1_DESIGN.md §2.7). Abre en el navegador la vista física del
// proyecto activo (ESP32 + LED, este slice), servida por el MISMO servidor
// HTTP+SSE que usa cualquier otro consumidor (`opencode/servidor/servidor-proyecto.ts`).
//
// La tool NUNCA construye su propio motor ni cachea el estado del proyecto: sólo
// obtiene el `ServicioDeProyecto` a través de `obtenerServicioDeProyectoConVista`
// (`opencode/servidor/servicio-con-vista.ts`, el ÚNICO call site de producción
// autorizado a `obtenerServicioDeProyecto` — guardia estructural de W3,
// `scripts/guardia-servicio-con-vista.mjs`) y le pide a `iniciarServidor` que lo
// sirva. La tool y el navegador comparten el MISMO `MotorDeProyecto` en memoria
// (singleton por (directorio, idProyecto) de `composicion-raiz.ts`) — un solo
// Engine, sin importar quién lo pida primero.
import { tool } from "@opencode-ai/plugin"
import type { ServicioDeProyecto, Snapshot } from "../nucleo/composicion-raiz.ts"
import type { ServidorProyecto } from "../servidor/servidor-proyecto.ts"
import type { Catalogo } from "../nucleo/catalogo.ts"
import type { ComponentKnowledge } from "../conocimiento/conocimiento.ts"
import type { ModeloDeVista } from "../vista-fisica/modelo-vista.ts"

// Fase 2, Slice 2 (§3.1 del diseño, PHASE_2_SLICE_2_DESIGN.md, "Módulo compartido"):
// `directorioDeDatos`/`ID_PROYECTO_DEFAULT` vivían ACÁ (Slice 1, W4) — se mudaron a
// `../vista-fisica/ubicacion-proyecto.ts` porque la tool nueva
// (`opencode/tool/proyecto-fisico.ts`) necesita el MISMO cálculo de directorio (y "los
// tools no se importan entre sí"). Reexportadas tal cual, comportamiento IDÉNTICO —
// esta tool sigue siendo el único dueño histórico de la doc larga, que ahora vive en
// el módulo compartido.
export { directorioDeDatos, ID_PROYECTO_DEFAULT } from "../vista-fisica/ubicacion-proyecto.ts"
import { directorioDeDatos, ID_PROYECTO_DEFAULT, validarIdProyecto } from "../vista-fisica/ubicacion-proyecto.ts"

export interface ServidorYServicioVistaFisica {
  readonly servidor: ServidorProyecto
  readonly servicio: ServicioDeProyecto
}

/**
 * Un único servidor HTTP por (directorio de datos, idProyecto) EN ESTE PROCESO —
 * `Map` a nivel de módulo, mismo patrón de estado persistente ya usado en este
 * repo (`opencode/tool/platformio.ts:20`, `pioPathCache`, citado por el informe
 * ARCH-A §1 como precedente real). `servicio-con-vista.ts`/`composicion-raiz.ts`
 * YA memoizan el `ServicioDeProyecto` en sí (un solo Engine por proyecto, sin
 * importar quién lo pida) — este Map, en cambio, evita levantar un SEGUNDO
 * listener HTTP para ese mismo servicio si la tool se invoca más de una vez en
 * el mismo proceso.
 *
 * Deliberadamente cachea sólo la PROMESA del servidor — nunca la IR/el
 * snapshot. Cada consumidor sigue leyendo el estado siempre a través de
 * `servicio.snapshot()` (o del GET del servidor), nunca de un valor guardado
 * acá: si el proyecto cambia (por el navegador, por otra invocación de la
 * tool, o por cualquier actor), la PRÓXIMA lectura ya lo ve, porque nunca hay
 * una copia vieja escondida en este módulo (`tests/phase2-e2e.test.mjs`, "la
 * tool no cachea la IR").
 */
const registroServidores = new Map<string, Promise<ServidorYServicioVistaFisica>>()
/**
 * Las claves (directorio, idProyecto) para las que ESTE proceso ya le pidió al navegador
 * que abra una pestaña y el pedido no falló. Antes «ya estaba abierta» se decidía por si
 * el servidor estaba levantado: si la primera apertura fallaba, todas las llamadas
 * siguientes decían «ya estaba abierta… No abrí otra pestaña» y se negaban a reintentar.
 */
const pestanasPedidas = new Set<string>()

function claveDeServidor(directorioDatos: string, idProyecto: string): string {
  return `${directorioDatos}::${idProyecto}`
}

type ModuloServicioConVista = typeof import("../servidor/servicio-con-vista.ts")
type ModuloServidorProyecto = typeof import("../servidor/servidor-proyecto.ts")
type ModuloConocimientoActivo = typeof import("../conocimiento/conocimiento-activo.ts")

/**
 * Carga PEREZOSA de `../servidor/*` (D13, PHASE_2_SLICE_1_HARDENING_DESIGN.md,
 * decisión INST-2=A) — `await import()` acá adentro, y NUNCA como import de
 * valor en el top-level del archivo (los `import type` de arriba sí se quedan:
 * son sintaxis borrable, no generan ningún `import()` en runtime).
 *
 * Por qué: el registry de tools de OpenCode importa cada tool de `tool/` en un
 * loop SIN catch por archivo (`packages/opencode/src/tool/registry.ts:199-212`,
 * `for (match of matches) { const mod = yield* Effect.promise(() =>
 * import(...)) }`). Si este módulo importara `../servidor/*` como valor en el
 * top-level y esa carpeta faltara (instalación a medio copiar, actualización
 * interrumpida, o el rollback por overlay documentado en
 * ARCH_INSTALL_REPORT.md §4, escenario R), el `import()` de ESTA tool
 * rechazaría durante la carga del REGISTRO ENTERO — tirando abajo, con ella,
 * las otras nueve tools y los built-ins (reproducido: ARCH_INSTALL_REPORT.md
 * §0.2, "con el install de hoy, NINGUNA tool carga"). Con la carga acá adentro,
 * el import ESTÁTICO de `tool/vista-fisica.ts` no toca el disco de
 * `../servidor/` en absoluto — sólo lo hace la PRIMERA vez que alguien pide
 * abrir la vista física, y sólo ESTA tool se ve afectada si falta.
 *
 * El error, si falta la carpeta: NUNCA un catch vacío, NUNCA un fallback
 * simulado ni un "listo" que no se comprobó — se nombra la pieza que falta
 * (`servidor/`) y se sugiere reinstalar, determinista y comprensible.
 */
async function cargarServidor(): Promise<{
  obtenerServicioDeProyectoConVista: ModuloServicioConVista["obtenerServicioDeProyectoConVista"]
  iniciarServidor: ModuloServidorProyecto["iniciarServidor"]
  /** Component System Foundation #1 (F6): el ComponentKnowledge del runtime (MISMA
   * instancia de catálogo que la raíz de composición) — para nombrar placa/componentes
   * en el resumen del snapshot. Ya no se toma de la vista (`vista-real`). */
  conocimiento: ModuloConocimientoActivo["CONOCIMIENTO_ACTIVO"]
}> {
  let modServicio: ModuloServicioConVista
  let modServidor: ModuloServidorProyecto
  let modConocimiento: ModuloConocimientoActivo
  try {
    ;[modServicio, modServidor, modConocimiento] = await Promise.all([
      import("../servidor/servicio-con-vista.ts"),
      import("../servidor/servidor-proyecto.ts"),
      import("../conocimiento/conocimiento-activo.ts"),
    ])
  } catch (error) {
    const detalle = error instanceof Error ? error.message : String(error)
    throw new Error(
      `Falta una carpeta de Tecnia Bot ("servidor" o "conocimiento") junto a esta tool (no se pudo cargar: ${detalle}). ` +
        `Esto pasa con una instalación incompleta o interrumpida a mitad de una actualización. Reinstalá ` +
        `Tecnia Bot (o corré "Reparar Tecnia Bot" desde el menú inicio en Windows) para arreglarlo.`,
    )
  }
  return { obtenerServicioDeProyectoConVista: modServicio.obtenerServicioDeProyectoConVista, iniciarServidor: modServidor.iniciarServidor, conocimiento: modConocimiento.CONOCIMIENTO_ACTIVO }
}

/**
 * Sección «Código» de la ventana (2026-11-24): el generador se carga APARTE y también perezoso.
 *
 * Aparte, porque si falta `codegen/` la vista tiene que abrir igual, sin esa sección: el montaje
 * y las reglas no dependen del generador. Por eso NO va en el `Promise.all` de `cargarServidor`
 * (ahí una carpeta que falta tira abajo la vista entera, con un mensaje que no la nombra).
 *
 * El generador es el MISMO que usa la tool `programa` para compilar y cargar
 * (`codegen/programa.ts::generarPrograma`), con el mismo conocimiento: para una revisión dada, lo
 * que se ve en la ventana son los mismos bytes que van a la placa.
 */
export async function cargarProgramaDe(
  conocimiento: ModuloConocimientoActivo["CONOCIMIENTO_ACTIVO"],
  /** Inyectable sólo para probar la instalación sin `codegen/`: por defecto, los `import()` reales. */
  importar: () => Promise<[typeof import("../codegen/programa.ts"), typeof import("../vista-fisica/programa-para-vista.ts")]> = () =>
    Promise.all([import("../codegen/programa.ts"), import("../vista-fisica/programa-para-vista.ts")]),
): Promise<((snapshot: Snapshot) => unknown) | null> {
  try {
    const [modCodegen, modPrograma] = await importar()
    return (snapshot) =>
      modPrograma.programaParaVista(modCodegen.generarPrograma(snapshot.proyecto, conocimiento), {
        proyecto: snapshot.proyecto,
        conocimiento,
        // Los nombres de las piezas son los del modelo de la vista: los mismos del esquema.
        nombreDePieza: (id) => (snapshot as SnapshotConVista).vista?.componentes.find((c) => c.id === id)?.nombre,
      })
  } catch {
    return null
  }
}

/**
 * Obtiene (o levanta, la primera vez en este proceso) el servidor de la vista
 * física para una carpeta de trabajo activa — función interna EXPORTADA para
 * que `tests/phase2-e2e.test.mjs` pueda verificar "la tool y el navegador
 * comparten el mismo Engine" sin pasar por `execute()` (que llama
 * `Bun.spawn`, sólo disponible bajo el runtime Bun de OpenCode — ver
 * `abrirEnNavegador` más abajo; importar este módulo entero SÍ funciona bajo
 * Node para testear, porque `@opencode-ai/plugin`/`tool()` no tiene efectos de
 * import — pero invocar la acción por defecto de la tool sí requeriría Bun).
 */
export async function obtenerServidorVistaFisica(directorioActivo: string, idProyecto: string = ID_PROYECTO_DEFAULT): Promise<ServidorYServicioVistaFisica> {
  const directorioDatos = directorioDeDatos(directorioActivo)
  const clave = claveDeServidor(directorioDatos, idProyecto)
  const existente = registroServidores.get(clave)
  if (existente) return existente

  const promesa = (async (): Promise<ServidorYServicioVistaFisica> => {
    const { obtenerServicioDeProyectoConVista, iniciarServidor, conocimiento } = await cargarServidor()
    const servicio = obtenerServicioDeProyectoConVista({ directorio: directorioDatos, idProyecto })
    const programaDe = await cargarProgramaDe(conocimiento)
    const servidor = await iniciarServidor({ servicio, ...(programaDe ? { programaDe } : {}) })
    return { servidor, servicio }
  })()

  registroServidores.set(clave, promesa)
  try {
    return await promesa
  } catch (error) {
    // Si falló levantar el servidor (ej. puerto/FS), no dejar la entrada rota
    // para siempre en el Map: la próxima invocación reintenta desde cero.
    registroServidores.delete(clave)
    pestanasPedidas.delete(clave)
    throw error
  }
}

/** Lo que se puede saber de un intento de abrir el navegador. NO existe "abierta": ver abajo. */
export type Apertura = "pedida" | "fallo"

/** Cuánto se espera al lanzador (`xdg-open`, `open`, `cmd /c start`) para ver si termina con error. */
export const ESPERA_DEL_LANZADOR_MS = 1_500

type ProcesoLanzado = { exited: Promise<number>; unref?: () => void }

/**
 * Le pide al sistema que abra una URL en el navegador por defecto.
 *
 * QUÉ SE PUEDE AFIRMAR Y QUÉ NO. Antes devolvía `true` con sólo que el lanzamiento no
 * tirara una excepción, y la tool contestaba «Vista física abierta en el navegador».
 * Pero `xdg-open` puede arrancar y terminar con error (sin navegador por defecto, una
 * sesión sin escritorio): la tool afirmaba «abierta» sin que se abriera nada
 * (auditoría del 2026-11-22, VIS-03). Ahora se espera un momento al lanzador:
 *
 *  - no se pudo lanzar, o terminó con un código distinto de 0 → "fallo";
 *  - terminó en 0, o sigue corriendo pasada la espera          → "pedida".
 *
 * "pedida" NO es "abierta": que el lanzador termine bien no prueba que haya aparecido
 * una ventana, y desde acá no hay forma de comprobarlo. Por eso la tool nunca dice
 * «abierta»: dice que lo pidió y deja la URL.
 *
 * CITA: misma lógica mínima que `opencode/tool/circuito.ts::abrirEnNavegador`,
 * replicada acá porque los tools de este repo no se importan entre sí. A diferencia de
 * `circuito.ts`, acá NUNCA hace falta `comoUrl`: la URL YA es
 * `http://127.0.0.1:<puerto>/`, servida por `servidor-proyecto.ts`.
 *
 * `lanzar` y `esperaMs` son inyectables para probar las tres salidas sin abrir nada.
 */
export async function abrirEnNavegador(
  url: string,
  lanzar: (cmd: string[]) => ProcesoLanzado = (cmd) => Bun.spawn(cmd, { stdin: "ignore", stdout: "ignore", stderr: "ignore" }),
  esperaMs: number = ESPERA_DEL_LANZADOR_MS,
): Promise<Apertura> {
  const cmd =
    process.platform === "win32"
      ? ["cmd", "/c", "start", "", url]
      : process.platform === "darwin"
        ? ["open", url]
        : ["xdg-open", url]
  let proc: ProcesoLanzado
  try {
    proc = lanzar(cmd)
  } catch {
    return "fallo"
  }
  let reloj: ReturnType<typeof setTimeout> | undefined
  const pasoLaEspera = new Promise<"sigue">((listo) => {
    reloj = setTimeout(() => listo("sigue"), esperaMs)
  })
  let como: number | "sigue"
  try {
    como = await Promise.race([proc.exited, pasoLaEspera])
  } catch {
    return "fallo"
  } finally {
    if (reloj !== undefined) clearTimeout(reloj)
    try {
      proc.unref?.()
    } catch {
      /* ya terminó */
    }
  }
  return como === "sigue" || como === 0 ? "pedida" : "fallo"
}

/** `Snapshot` (composicion-raiz.ts) nunca declara `vista` en su tipo estático — ver la
 * misma nota en `tool/proyecto-fisico.ts::SnapshotConVista`. Mismo criterio acá. */
type SnapshotConVista = Snapshot & { readonly vista?: ModeloDeVista }

// ════════════════════════════════════════════════════════════════════════════════════
// Phase 3, Wave 0 (W-W0-TOOL, F-05 + "varias pestañas", PHASE_3_WAVE_0_DESIGN.md)
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * "Varias pestañas" (fila final del mapa de hallazgos): si el servidor de este
 * (directorio, idProyecto) YA estaba levantado EN ESTE PROCESO (`registroServidores`,
 * arriba — `execute()` consulta `registroServidores.has(clave)` ANTES de llamar
 * `obtenerServidorVistaFisica`, que lo crea si hace falta), no corresponde abrir una
 * pestaña nueva — el alumno ya la tiene abierta y un GET/SSE la mantiene viva. Pura,
 * sin Bun/navegador real: exportada para testear la decisión sin depender de
 * `Bun.spawn` (`abrirEnNavegador`, más abajo).
 */
export function debeAbrirNuevaPestana(yaAbiertoEnEsteProceso: boolean, reabrir: boolean | undefined): boolean {
  return !yaAbiertoEnEsteProceso || reabrir === true
}

/** Texto para cuando `debeAbrirNuevaPestana` da `false` — nombra la URL ya abierta y
 * cómo forzar otra pestaña igual. */
export function mensajeYaAbierta(url: string): string {
  return `En esta sesión ya le pedí al navegador que abra la vista física: ${url}. No pedí otra pestaña (pasá reabrir:true si no la ves o si querés abrir una nueva).`
}

/**
 * F-05 (PHASE_2_SIMULATED_ROLE_TRIAL.md: "vista-fisica abrió un proyecto vacío y el
 * bot afirmó que había piezas — la tool no le informa al agente que está vacío"):
 * resumen en texto llano del snapshot vigente, derivado del `Proyecto` (IR) y del
 * catálogo — nunca de una tabla hardcodeada ni de lo que el agente "cree" que armó.
 * `ModeloDeVista.placa`/`.componentes` (modelo-vista.ts) no traen nombres legibles
 * (sólo ids/datos de render Wokwi) — por eso hace falta el ComponentKnowledge acá
 * (F6: catálogo + nombres del anexo de pedagogía, nunca a través de la vista).
 */
export function resumenDelProyecto(snapshot: SnapshotConVista, conocimiento: Pick<ComponentKnowledge, "catalogo" | "nombre">): string {
  const catalogo: Catalogo = conocimiento.catalogo
  const proyecto = snapshot.proyecto
  if (!proyecto.placa && proyecto.componentes.length === 0) {
    return "El proyecto está VACÍO: todavía no tiene placa ni componentes."
  }

  const nombrePlaca = proyecto.placa ? ((catalogo.tienePlaca(proyecto.placa) ? conocimiento.nombre("placa", proyecto.placa) : undefined) ?? proyecto.placa) : "sin placa"
  const piezas = proyecto.componentes.map((componente) => {
    const nombre = (catalogo.obtenerComponente(componente.tipo) ? conocimiento.nombre("componente", componente.tipo) : undefined) ?? componente.tipo
    const asignados = Object.entries(componente.pines)
      .filter((entrada): entrada is [string, string] => entrada[1] !== null)
      .map(([terminal, pin]) => `${terminal} en ${pin}`)
    return asignados.length > 0 ? `${nombre} — ${asignados.join(", ")}` : nombre
  })
  const motivosBloqueantes = (snapshot.vista?.motivos ?? []).filter((motivo) => motivo.severidad === "blocking").length
  const partes = [nombrePlaca, ...piezas, comoEstaElProyecto(snapshot.vista?.resumen?.estado?.texto, motivosBloqueantes)]
  return `${noSePuedeCargar(motivosBloqueantes)}Muestra: ${partes.join("; ")}.`
}

/**
 * H3 (sesión de placa del 2026-12-06): «con 1 aviso para corregir» no alcanzó. El asistente le
 * presentó al docente un pin no permitido como algo opcional («podrías cambiar el pin») y el
 * docente no entendió que así no se podía cargar. «Aviso» suena a sugerencia; esta línea dice,
 * antes que nada, que con eso así NO se genera ni se carga. Sin nada que frene, no dice nada (y
 * eso no es «listo»: el estado lo dice `comoEstaElProyecto`). Sin la palabra «bloqueante»: es la
 * que el asistente le repetía al docente (ver `comoEstaElProyecto`).
 */
export function noSePuedeCargar(avisosQueFrenan: number): string {
  if (avisosQueFrenan === 0) return ""
  const cuantos = avisosQueFrenan === 1 ? "lo que marca" : `las ${avisosQueFrenan} cosas que marca`
  return `Así como está NO SE PUEDE GENERAR NI CARGAR el programa: primero hay que corregir ${cuantos} (con \`proyecto-fisico leer\` ves qué es). No lo presentes como opcional. `
}

/**
 * Cómo está el proyecto, con las MISMAS palabras que el resumen de arriba de la ventana
 * («El proyecto está completo», «Todavía le falta algo», «Hay algo para corregir»), más cuántos
 * avisos hay que corregir.
 *
 * POR QUÉ EXISTE (2026-11-29, prueba 14 en la notebook real). Este renglón decía «0 motivos
 * bloqueantes» y el asistente se lo repitió al docente tal cual: «Cero motivos bloqueantes, así
 * que está listo para seguir». «Motivo bloqueante» es el nombre que tiene ADENTRO.
 *
 * POR QUÉ NO ALCANZA CON CONTAR (auditoría independiente del 2026-11-30). El primer arreglo decía
 * «ningún aviso que frene el proyecto» cuando la cuenta daba cero. Es FALSO para un proyecto al
 * que le falta un pin o una regla: ahí no hay ningún aviso de los que frenan y el proyecto igual
 * no está listo (el generador lo rechaza y la ventana dice «Todavía le falta algo»). De esa frase
 * el asistente sacaba «está listo para seguir». Cero avisos no es «está completo»: el estado lo
 * deriva el núcleo, y acá se repite el texto que la ventana ya muestra.
 *
 * Sin `estado` (un snapshot sin vista) NO se afirma nada sobre cómo está: se dice que no se sabe.
 */
export function comoEstaElProyecto(estado: string | undefined, avisosParaCorregir: number): string {
  const avisos = avisosParaCorregir === 0 ? "" : avisosParaCorregir === 1 ? ", con 1 aviso para corregir" : `, con ${avisosParaCorregir} avisos para corregir`
  if (estado === undefined || estado.trim() === "") return `no pude saber cómo está el proyecto${avisos}: miralo con \`proyecto-fisico leer\``
  return `cómo está: «${estado}»${avisos}`
}

export default tool({
  description: `Abre en el navegador la vista física del circuito (ESP32 + LED, este slice) del proyecto activo: piezas Wokwi reales, con selectores de GPIO editables desde la propia página. A diferencia de \`circuito\` (que genera un HTML estático de una sola vez), esta vista queda VIVA — cualquier cambio que hagas sobre el proyecto (con otras tools, o el que haga el alumno desde el navegador) usa el MISMO motor, así que un GET/refresh posterior ya lo refleja.

Usala cuando el alumno/docente quiera VER y tocar el circuito en el navegador, no un archivo para imprimir o pegar en otro lado.

La respuesta siempre incluye un resumen del proyecto (vacío, o placa/piezas/pines y cómo está, con las mismas palabras que muestra la ventana). «El proyecto está completo» habla del armado: no dice que el programa esté generado ni cargado — no asumas que está armado sólo porque la tool abrió. Si el servidor de este proyecto ya estaba abierto en esta sesión, no abre una pestaña nueva salvo que pidas \`reabrir: true\`.`,
  args: {
    idProyecto: tool.schema
      .string()
      .optional()
      .describe(`Id del proyecto de vista física a abrir. Por defecto "${ID_PROYECTO_DEFAULT}" — un único proyecto activo por carpeta de trabajo; no hace falta pasarlo salvo que quieras separar varios proyectos en la misma carpeta.`),
    reabrir: tool.schema
      .boolean()
      .optional()
      .describe("Por defecto, si el servidor de este (directorio, idProyecto) ya estaba levantado en esta sesión, NO se abre otra pestaña. Pasá true para forzar abrir una igual."),
  },
  async execute(args, ctx) {
    const idProyecto = args.idProyecto?.trim() || ID_PROYECTO_DEFAULT

    // Fix C-01 (CRITICAL, red team Phase 2 Slice 2, RED-S2-TOOL/INFORME.md — "mismo bug
    // preexistente de Slice 1"): `idProyecto` viajaba SIN VALIDAR hasta
    // `obtenerServicioDeProyectoConVista` (servidor/servicio-con-vista.ts, capa
    // PROTEGIDA), que arma la ruta final (y la del candado) sin chequear separadores de
    // ruta ni "..". Se rechaza ACÁ, ANTES de `obtenerServidorVistaFisica`: nunca abre un
    // servidor, nunca toca disco, nunca toma el candado con un id inválido.
    if (!validarIdProyecto(idProyecto)) {
      return `No pude abrir la vista física: idProyecto inválido (${JSON.stringify(idProyecto)}). Tiene que ser alfanumérico (con "-"/"_" opcionales, sin espacios ni "/", "\\" o ".."), de 1 a 64 caracteres.`
    }

    // "Varias pestañas" (PHASE_3_WAVE_0_DESIGN.md): hay que saber si ESTE proceso ya
    // tenía el servidor levantado ANTES de pedirlo (`obtenerServidorVistaFisica` lo crea
    // si hace falta) — por eso la consulta al Map va PRIMERO.
    const directorioDatos = directorioDeDatos(ctx.directory)
    const claveServidor = claveDeServidor(directorioDatos, idProyecto)
    const yaAbiertoEnEsteProceso = registroServidores.has(claveServidor) && pestanasPedidas.has(claveServidor)

    // Fix H5 (red-team Phase 2 Slice 1): si otro proceso (otra sesión de OpenCode)
    // ya tiene este proyecto abierto, obtenerServidorVistaFisica (vía
    // obtenerServicioDeProyectoConVista, candado de propiedad por proceso) lanza —
    // se devuelve un mensaje claro a la conversación en vez de dejar que la tool
    // termine en una excepción cruda.
    let servidor: ServidorProyecto
    let servicio: ServicioDeProyecto
    try {
      ;({ servidor, servicio } = await obtenerServidorVistaFisica(ctx.directory, idProyecto))
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : String(error)
      return `No pude abrir la vista física: ${mensaje}`
    }

    // F-05: el resumen es aditivo y nunca bloquea la apertura — si por lo que sea no se
    // puede calcular (instalación con vista-fisica/vista-real.ts dañado), la tool sigue
    // abriendo la vista igual, nunca rompe el flujo principal por un resumen no crítico.
    let resumen: string
    try {
      const { conocimiento } = await cargarServidor()
      resumen = resumenDelProyecto(servicio.snapshot() as SnapshotConVista, conocimiento)
    } catch {
      resumen = "(no pude armar un resumen del proyecto)"
    }

    if (!debeAbrirNuevaPestana(yaAbiertoEnEsteProceso, args.reabrir)) {
      return `${mensajeYaAbierta(servidor.urlParaAbrir)} ${resumen}`
    }

    const apertura = await abrirEnNavegador(servidor.urlParaAbrir)
    if (apertura === "pedida") pestanasPedidas.add(claveServidor)
    else pestanasPedidas.delete(claveServidor)
    const mensajeApertura =
      apertura === "pedida"
        ? `Le pedí al navegador que abra la vista física: ${servidor.urlParaAbrir} — no puedo comprobar que la ventana haya aparecido: si no se abrió, abrí esa dirección a mano.`
        : `No pude abrir el navegador solo. Abrí esta URL a mano: ${servidor.urlParaAbrir}`
    return `${mensajeApertura} ${resumen}`
  },
})
