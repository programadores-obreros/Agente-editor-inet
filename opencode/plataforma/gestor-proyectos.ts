// Gestor de proyectos — guardar el proyecto de esta carpeta en la cuenta del docente,
// y ver, renombrar o mandar a la papelera los que ya guardó.
//
// SIEMPRE A PEDIDO. Nada de esto corre solo (contrato del gestor de proyectos, §1,
// principio 5): el docente dice «guardá este proyecto en mi cuenta» y el bot hace
// eso y cuenta lo que pasó. Lo que devuelven estas funciones es el texto que el
// agente le repite al docente.
//
// SIETE REGLAS DE ESTE ARCHIVO:
//
// 1. NADA SE AFIRMA SIN COMPROBARLO. «Guardé» sale de que la plataforma confirmó la
//    versión nueva (o, en un reintento, de haber releído el proyecto). «Ya está
//    guardado» sale de haberle preguntado a la plataforma AHORA, no de un recuerdo.
//    Si no se sabe, se dice que no se sabe y qué hacer.
//
// 2. NUNCA SE PISA SIN QUE EL DOCENTE LO HAYA VISTO. Si otra compu guardó el mismo
//    proyecto, la primera llamada no cambia nada: muestra cuándo y desde dónde se
//    guardó lo otro. Recién una segunda llamada con `pisar` pisa, y sólo sobre
//    EXACTAMENTE lo que se mostró: el mismo proyecto, la misma versión de la cuenta
//    y el mismo circuito de esta carpeta (§5, obligación 4).
//
// 3. UN CREAR SE ANOTA ANTES DE MANDARLO, Y ESE APUNTE VENCE. Si la respuesta se
//    pierde, repetir el guardado enseguida y con el mismo nombre no crea un segundo
//    proyecto: usa el mismo id. Pasado un rato, o si el circuito o el nombre son
//    otros, ese id ya no se vuelve a mandar: sólo se lee, para saber si quedó.
//
// 4. UN NOMBRE NO SE IGNORA EN SILENCIO. Si la carpeta ya tiene un proyecto en la
//    cuenta y llega un nombre sin «como nuevo», no se guarda nada y se pregunta.
//
// 5. LO ANOTADO ES DE UNA CUENTA. La carpeta puede haber llegado en un pendrive, o
//    en esta compu pudo vincularse otra cuenta. Lo anotado para otra cuenta no vale.
//
// 6. LA PAPELERA NO ES BORRAR. Se dice «quedó en la papelera, se recupera desde la
//    web». Nunca «lo borré» (§5, obligación 6).
//
// 7. EN MODO AULA NO SE GUARDA NADA EN NINGUNA CUENTA (decisión D-10 del dueño).
//
// HISTORIA. La primera versión de este archivo (PR #102) pasó sus tests y sus
// mutaciones y tenía once agujeros. Los encontró la auditoría del 1/12/2026, con un
// agente al que NO se le dio la opinión de quien lo había escrito:
//   - «guardar como nuevo» cortado por la red y reintentado sin la marca ignoraba
//     el nombre y pisaba el proyecto original, sin copia en ningún lado. Un test
//     daba por bueno que «el nombre que venga se ignora» (regla 4);
//   - «no cambió, no hizo falta guardar» se contestaba comparando con un recuerdo,
//     sin preguntarle nada a la plataforma: mentía si el proyecto estaba en la
//     papelera, si lo habían borrado, si había una versión más nueva o si la
//     carpeta era de otra cuenta (reglas 1 y 5);
//   - un guardado que entró pero cuya respuesta se perdió se mostraba, al
//     reintentar, como un conflicto contra otra compu (ahora lo resuelve
//     `proyectos-remotos.ts::guardarProyecto` releyendo);
//   - mandar a la papelera desataba la carpeta, y restaurar desde la web llevaba a
//     crear un duplicado.
// La lección que queda: mutar prueba que los tests miran lo que el código hace, no
// que el código haga lo que debe. Los escenarios con dos actores hay que
// escribirlos a propósito.
//
// ABRIR UN PROYECTO GUARDADO (`abrir`) reemplaza el circuito de la carpeta por el
// de la cuenta. Cuatro cuidados, todos del contrato (§5, obligaciones 5 y 18):
//   - si lo de la carpeta no está guardado en la cuenta, la primera llamada no
//     abre nada: lo dice, y recién una segunda con `confirmar` abre, y sólo sobre
//     lo mismo que se mostró;
//   - antes de reemplazar se deja una copia local de lo que había. Sin copia, no
//     se abre;
//   - lo anotado se BORRA antes de reemplazar y se anota después. Al revés, un
//     corte dejaría el circuito B atado al proyecto A de la cuenta, y el próximo
//     guardado pisaría A sin conflicto. Así, un corte deja a lo sumo un duplicado;
//   - lo que queda en disco no es el mismo texto que vino (el motor le cambia el
//     número de revisión): por eso se anotan dos huellas, la de la carpeta y la
//     de la cuenta (`huellaEnCuenta`).
//
// VOLVER A UNA VERSIÓN ANTERIOR (`versiones`, `volver`; agregado 7 del contrato,
// obligaciones 22 a 25). Volver es abrir esa versión en la carpeta, con los mismos
// cuidados que `abrir`, y después guardarla en la cuenta como una versión NUEVA sobre
// la actual: el historial es lineal y nunca se reescribe. Entre los dos pasos, la
// carpeta queda atada al proyecto en su versión actual y con el circuito distinto, así
// que si el guardado no sale, un 'guardar' normal termina el trabajo sin crear nada
// aparte. Al escribir esto el historial NO está publicado en la plataforma: sólo se
// probó contra un `fetch` falso.
//
// CÓMO LLEGA Y CÓMO SE CAMBIA EL CIRCUITO. Este archivo no sabe leer ni escribir el
// proyecto de trabajo: se lo da quien lo usa (`leerCircuito`, `respaldar`,
// `reemplazarCircuito`). Así `plataforma/` no depende del motor ni de la vista.
//
// QUÉ SE PROBÓ Y QUÉ NO. El 2/12/2026 `tests/plataforma-gestor-integracion.test.mjs`
// corrió entero contra el emulador de la plataforma (sgi-cenet, commit local
// f579241, etapa 2 sin publicar): nueve pruebas, incluida la de dos compus que se
// pasan un proyecto con `abrir`. NO se probó contra la plataforma publicada (esas
// rutas todavía no están), ni dentro de OpenCode: ningún tool usa esto todavía, y
// `respaldar` y `reemplazarCircuito` de verdad (los que pasan por el motor) no
// están escritos: en las pruebas son de mentira.

import type { DependenciasConSesion, FetchLike } from "./api.ts"
import { anotar, huellaDe, huellaDeCuenta, leerAnotado } from "./proyecto-en-cuenta.ts"
import type { Anotado, Guardado, Pendiente } from "./proyecto-en-cuenta.ts"
import * as remotos from "./proyectos-remotos.ts"
import type { Recuperable } from "./proyectos-remotos.ts"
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
  /**
   * Deja una copia del circuito de esta carpeta en un archivo aparte, en esta compu,
   * y dice dónde. No tira: si no pudo, devuelve `no-pude`.
   */
  respaldar: (irJson: string) => { estado: "ok"; ruta: string } | { estado: "no-pude" }
  /**
   * Reemplaza el proyecto de trabajo por este circuito, pasando por el motor.
   * `ok` trae el texto que quedó EN DISCO (no es el que entró: cambia la revisión),
   * o `null` si reemplazó pero no pudo releerlo. `rechazado` quiere decir que el
   * proyecto de la carpeta quedó como estaba.
   */
  reemplazarCircuito: (irJson: string) => { estado: "ok"; irJson: string | null } | { estado: "rechazado"; motivo: string }
  /** Cómo se le dice una fecha al docente. Se inyecta porque depende del idioma y la zona de la compu. */
  decirFecha: (ms: number) => string
  /** La hora de esta compu, en milisegundos. Sólo se usa para saber si un crear pendiente es reciente. */
  ahora: () => number
}

export interface OpcionesGuardar {
  /** Obligatorio la primera vez que se guarda un proyecto, y al guardarlo como nuevo. */
  nombre?: string
  /** Sólo DESPUÉS de que se mostró un conflicto y el docente eligió pisar lo de la cuenta. */
  pisar?: boolean
  /** Guardarlo como un proyecto aparte, aunque esta carpeta ya tenga uno guardado. */
  comoNuevo?: boolean
}

export interface OpcionesVolver {
  /** El id del proyecto, como viene en 'listar'. Sin id: el que esta carpeta ya tiene en la cuenta. */
  id?: string
  /** El número de versión, como viene en 'versiones'. */
  version: number
  /** Sólo DESPUÉS de que se avisó que lo de esta carpeta no está guardado y el docente eligió volver igual. */
  confirmar?: boolean
}

export interface OpcionesAbrir {
  /** El id del proyecto a abrir, como viene en 'listar'. Sin id: el que esta carpeta ya tiene en la cuenta. */
  id?: string
  /** Sólo DESPUÉS de que se avisó que lo de esta carpeta no está guardado y el docente eligió abrir igual. */
  confirmar?: boolean
}

/**
 * Cuánto vale un crear pendiente para reintentarlo sobre su mismo id.
 *
 * Es corto a propósito (agregado 3 del contrato, obligación 13): si el docente borró
 * definitivamente ese proyecto desde la web, un reintento tardío con el mismo id lo
 * haría reaparecer, y «lo borré y volvió» es lo que no puede pasar.
 */
export const VIDA_DEL_PENDIENTE_MS = 15 * 60 * 1000

/** El conflicto que se le mostró al docente. `pisar` sólo vale sobre esto mismo. */
interface Mostrado {
  proyectoId: string
  version: number
  huella: string
}

/** Con qué hablarle a la plataforma, y de qué cuenta es la sesión. */
interface Listo {
  conSesion: DependenciasConSesion
  cuenta: string
}

const NOMBRE_DE_CAMPO: Record<remotos.Campo, string> = {
  nombre: `el nombre (de 1 a ${remotos.MAX_LARGO_NOMBRE} caracteres, en una sola línea)`,
  irJson: "el circuito (es demasiado grande para guardarlo en la cuenta)",
  resumen: "el resumen del circuito",
  esquema: "el formato del proyecto (esta versión de Tecnia Bot es más vieja que la plataforma: hay que actualizarla)",
}

const SIN_NOMBRE =
  "Para guardarlo hace falta un nombre. Preguntale al docente cómo quiere llamar al proyecto y repetí la acción con ese nombre. No guardé nada."

const COMO_TRAER =
  "Traer a esta carpeta lo que hay en la cuenta: usá la acción 'abrir'. Lo que hay ahora en la carpeta queda en una copia de seguridad en esta compu, no en la cuenta."

const FALLA_DE_TECNIA_BOT = "Es una falla de Tecnia Bot, no algo que el docente pueda corregir."

function decirCompu(etiqueta: string): string {
  return etiqueta ? `la compu «${etiqueta}»` : "otra compu (sin nombre)"
}

/**
 * Qué decir de un proyecto que la plataforma contestó con 410. Va después del
 * nombre: «"Semáforo" está en la papelera…».
 *
 * La recuperación se promete SÓLO si la plataforma dijo `recuperable: true`
 * (agregado 5 del contrato, obligación 20). Un proyecto que se está borrando del
 * todo contesta el mismo 410 que uno en la papelera: decir «se recupera desde la
 * plataforma» sin mirar ese campo sería prometer algo que ya no se puede.
 */
export function dondeQuedo(recuperable: Recuperable): string {
  if (recuperable === "si") return "está en la papelera de la cuenta. Se recupera desde la plataforma, en «Mis proyectos guardados»"
  if (recuperable === "no") return "se está borrando del todo de la cuenta y ya NO se puede recuperar"
  return "ya no está entre los proyectos guardados de la cuenta: está en la papelera o se está borrando, y la plataforma no me dijo si todavía se puede recuperar. Se puede mirar en la plataforma, en «Mis proyectos guardados»"
}

export function crearGestor(deps: DependenciasGestor): {
  listar(): Promise<string>
  guardar(opciones?: OpcionesGuardar): Promise<string>
  renombrar(nombre: string, id?: string): Promise<string>
  papelera(id?: string): Promise<string>
  abrir(opciones?: OpcionesAbrir): Promise<string>
  versiones(id?: string): Promise<string>
  volver(opciones: OpcionesVolver): Promise<string>
  avisoTemprano(): Promise<string>
} {
  let mostrado: Mostrado | null = null
  /** El aviso de «lo de esta carpeta no está guardado» que se mostró. `confirmar` sólo vale sobre esto mismo. */
  let avisado: Mostrado | null = null
  /** Lo mismo para `volver`: aparte, para que un aviso de `abrir` no habilite un `volver`, ni al revés. `version` es la versión a la que se vuelve. */
  let avisadoVolver: Mostrado | null = null

  /** Devuelve con qué hablarle a la plataforma, o el mensaje de por qué no se puede. */
  function preparar(): Listo | { no: string } {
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
    return {
      conSesion: { fetch: deps.fetch, base: deps.api, token: async () => token },
      cuenta: huellaDeCuenta(deps.api, guardada.sesion.cuenta.email),
    }
  }

  /**
   * Lo anotado en esta carpeta que vale para ESTA cuenta en ESTA dirección.
   *
   * `deOtraCuenta` avisa que había algo anotado y no se usó: quien llama se lo dice
   * al docente, porque explica por qué el bot trata como nuevo un proyecto que él
   * quizás cree guardado.
   */
  function loAnotado(cuenta: string): { guardado?: Guardado; pendiente?: Pendiente; deOtraCuenta: boolean } | { no: string } {
    const leido = leerAnotado(deps.dirDatos)
    if (leido.estado === "ilegible") {
      return { no: `En esta carpeta hay un archivo que dice a qué proyecto de la cuenta corresponde este circuito, pero no lo puedo leer (${leido.ruta}). No sigo sin saber qué dice: si lo ignorara, podría crear un proyecto duplicado en la cuenta. No hice nada.` }
    }
    const esDeAca = (x: { base: string; cuenta: string }): boolean => x.base === deps.api && x.cuenta === cuenta
    const guardado = leido.guardado && esDeAca(leido.guardado) ? leido.guardado : undefined
    const pendiente = leido.pendiente && esDeAca(leido.pendiente) ? leido.pendiente : undefined
    const deOtraCuenta = (leido.guardado !== undefined && !guardado) || (leido.pendiente !== undefined && !pendiente)
    return { guardado, pendiente, deOtraCuenta }
  }

  /** Reescribe lo anotado. Lo de otra cuenta no se conserva: esta carpeta pasa a hablar de ésta. */
  function dejarAnotado(anotado: Anotado): ReturnType<typeof anotar> {
    return anotar(deps.dirDatos, anotado)
  }

  const AVISO_OTRA_CUENTA =
    "Ojo: esta carpeta tiene anotado un proyecto guardado con OTRA cuenta de Tecnia Lab (o en otra dirección de la plataforma). Para la cuenta vinculada ahora, este proyecto no está guardado. "

  // ── aviso temprano ────────────────────────────────────────────────────────

  /**
   * Al empezar a trabajar en una carpeta atada a un proyecto de la cuenta: ¿hay en
   * la cuenta una versión más nueva? (agregado 3 del contrato, obligación 17, D-25).
   *
   * Devuelve el aviso, o "" si no hay nada que avisar. Es la única operación de este
   * archivo que CALLA en vez de explicar por qué no pudo: nadie se lo pidió, así que
   * en modo aula, sin cuenta, sin conexión, con la sesión caída o con la carpeta sin
   * atar no dice nada. Y no hace más que un pedido de lectura: no trae, no guarda y
   * no toca lo anotado en la carpeta, ni siquiera para ponerlo al día.
   *
   * «Más nueva» se dice sólo si la versión de la cuenta es mayor que la anotada
   * (obligación 11). Que el proyecto ya no exista o esté en la papelera no se avisa
   * acá: lo dice `guardar` cuando el docente lo pida.
   */
  async function avisoTemprano(): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return ""
    const local = loAnotado(listo.cuenta)
    if ("no" in local || !local.guardado) return ""
    const ya = local.guardado
    const leido = await remotos.leerProyecto(listo.conSesion, ya.proyectoId)
    if (leido.estado !== "ok" || leido.proyecto.version <= ya.version) return ""
    const p = leido.proyecto
    return (
      `En la cuenta de Tecnia Lab hay una versión de «${p.nombre}» MÁS NUEVA que la de esta carpeta: se guardó el ${deps.decirFecha(p.actualizado)} desde ${decirCompu(p.etiquetaCompu)}. ` +
      `No traje nada ni cambié nada: el circuito de esta carpeta sigue como estaba. ${COMO_TRAER}`
    )
  }

  // ── listar ────────────────────────────────────────────────────────────────

  async function listar(): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no
    const local = loAnotado(listo.cuenta)
    if ("no" in local) return local.no

    const lista = await remotos.listarProyectos(listo.conSesion)
    if (lista.estado !== "ok") return `No pude traer la lista de proyectos guardados: ${decirFalla(lista)}. No sé qué hay en la cuenta.`

    const ya = local.guardado
    const elDeAca = ya ? lista.proyectos.find((p) => p.id === ya.proyectoId) : undefined
    // El nombre pudo cambiarse desde la web: se anota el que tiene ahora.
    if (ya && elDeAca && elDeAca.nombre !== ya.nombre) dejarAnotado({ guardado: { ...ya, nombre: elDeAca.nombre }, pendiente: local.pendiente })

    let sobreElDeAca = ""
    if (ya && !elDeAca) {
      sobreElDeAca = `\n\nEl proyecto de esta carpeta («${ya.nombre}») NO figura en la lista: está en la papelera de la cuenta, o lo borraron del todo. El circuito sigue acá, en la carpeta.`
    }
    if (lista.proyectos.length === 0) {
      return `«Mis proyectos guardados» está vacío: en la cuenta todavía no hay ningún proyecto guardado (entran hasta ${lista.tope}).${sobreElDeAca}`
    }
    const renglones = lista.proyectos.map((p, i) => {
      let esEste = ""
      if (ya && p.id === ya.proyectoId) {
        esEste =
          p.version > ya.version
            ? " — es el de esta carpeta, pero EN LA CUENTA HAY UNA VERSIÓN MÁS NUEVA que la que salió de acá"
            : p.version < ya.version
              ? " — es el de esta carpeta, pero lo anotado acá no coincide con la cuenta"
              : " — es el que está abierto en esta carpeta"
      }
      return `${i + 1}. ${p.nombre}${esEste}\n   Guardado el ${deps.decirFecha(p.actualizado)} desde ${decirCompu(p.etiquetaCompu)}. [id: ${p.id}]`
    })
    return (
      `«Mis proyectos guardados» (${lista.proyectos.length} de ${lista.tope}), el más nuevo primero:\n\n${renglones.join("\n")}${sobreElDeAca}\n\n` +
      `El texto entre corchetes es el id de cada proyecto: usalo para renombrar o mandar a la papelera, pero NO se lo muestres al docente. ` +
      `Las notas de cada proyecto se ven y se editan en la plataforma, no acá.`
    )
  }

  // ── guardar ───────────────────────────────────────────────────────────────

  function decirNoCabe(campo: remotos.Campo): string {
    return `No se puede guardar: no entra ${NOMBRE_DE_CAMPO[campo]}. No se guardó nada.`
  }

  /**
   * Qué hacer con un crear que quedó a medias y que NO se va a reintentar sobre su id
   * (porque es viejo, o porque el circuito o el nombre de ahora son otros).
   *
   * No se manda nada con ese id: sólo se lee. Si el proyecto existe y su circuito es
   * el que se había mandado, quedó creado: se adopta como el proyecto de esta
   * carpeta. Si no existe, no quedó: el apunte se tira. En cualquier otro caso no se
   * sabe, y no se sigue.
   */
  async function resolverPendiente(
    listo: Listo,
    pendiente: Pendiente,
    guardado: Guardado | undefined,
  ): Promise<{ guardado: Guardado | undefined } | { no: string }> {
    const leido = await remotos.leerProyecto(listo.conSesion, pendiente.proyectoId)
    if (leido.estado === "sin-proyecto") {
      if (dejarAnotado({ guardado }).estado !== "anotado") return { no: "No pude actualizar lo anotado en esta carpeta. No guardé nada." }
      return { guardado }
    }
    if (leido.estado === "ok" && huellaDe(leido.proyecto.irJson) === pendiente.huella) {
      const adoptado: Guardado = {
        base: deps.api,
        cuenta: listo.cuenta,
        proyectoId: pendiente.proyectoId,
        version: leido.proyecto.version,
        nombre: leido.proyecto.nombre,
        huella: pendiente.huella,
      }
      if (dejarAnotado({ guardado: adoptado }).estado !== "anotado") return { no: "No pude actualizar lo anotado en esta carpeta. No guardé nada." }
      return { guardado: adoptado }
    }
    if (leido.estado === "en-papelera") {
      return { no: `Un intento anterior de guardar este proyecto («${pendiente.nombre}») sí lo había creado en la cuenta, y ahora ${dondeQuedo(leido.recuperable)}. No guardé nada nuevo, para no dejar dos.` }
    }
    const porque = leido.estado === "ok" ? "en la cuenta hay un proyecto con ese id que no es el que se había mandado" : decirFalla(leido as Parameters<typeof decirFalla>[0])
    return { no: `Quedó a medias un intento anterior de guardar este proyecto («${pendiente.nombre}») y no pude saber cómo terminó: ${porque}. No guardé nada, para no dejar dos. Probá de nuevo en un momento.` }
  }

  async function crear(listo: Listo, circuito: { irJson: string; resumen: string }, huella: string, guardado: Guardado | undefined, previo: Pendiente | undefined, nombreCrudo: string | undefined, comoNuevo: boolean): Promise<string> {
    if (nombreCrudo === undefined) return SIN_NOMBRE
    const nombre = remotos.prepararNombre(nombreCrudo)
    if (nombre === null) return decirNoCabe("nombre")

    // Sólo se reintenta sobre el id de un pendiente si es reciente y es de ESTE mismo
    // circuito con ESTE mismo nombre. `guardar` ya resolvió cualquier otro pendiente.
    const proyectoId = previo ? previo.proyectoId : remotos.nuevoIdDeProyecto()
    const pendiente: Pendiente = { base: deps.api, cuenta: listo.cuenta, proyectoId, nombre, huella, creado: previo ? previo.creado : deps.ahora() }
    if (dejarAnotado({ guardado, pendiente }).estado !== "anotado") {
      return "No pude anotar en esta carpeta que voy a guardar el proyecto, y sin eso un reintento podría duplicarlo en la cuenta. No mandé nada. Revisá que se pueda escribir en la carpeta del proyecto."
    }

    const r = await remotos.crearProyecto(listo.conSesion, proyectoId, { nombre, irJson: circuito.irJson, resumen: circuito.resumen })
    if (r.estado === "guardado") {
      const escrito = dejarAnotado({ guardado: { base: deps.api, cuenta: listo.cuenta, proyectoId, version: 1, nombre: r.nombre, huella } })
      const como = r.comprobado === "relectura" ? "Un intento anterior ya lo había guardado: lo volví a leer de la cuenta y es este mismo circuito." : "La plataforma lo confirmó."
      const otroNombre = r.nombre !== nombre ? ` En la cuenta se llama «${r.nombre}» (le cambiaron el nombre desde la web).` : ""
      if (escrito.estado !== "anotado") {
        return `Guardé el proyecto «${r.nombre}» en la cuenta. ${como}${otroNombre} PERO no pude anotarlo en esta carpeta (${escrito.ruta}): si lo volvés a guardar desde acá, va a pedir nombre y quedaría como otro proyecto. Avisale al docente.`
      }
      return `Guardé el proyecto «${r.nombre}» en la cuenta. ${como}${otroNombre} Ya aparece en «Mis proyectos guardados» de la plataforma, donde se le pueden agregar notas.`
    }

    // En estos casos se sabe que NO quedó guardado con este id: lo pendiente se quita.
    const quitarPendiente = (): void => void dejarAnotado({ guardado })
    if (r.estado === "no-cabe") {
      quitarPendiente()
      return decirNoCabe(r.campo)
    }
    if (r.estado === "tope-de-proyectos") {
      quitarPendiente()
      return `No se guardó: la cuenta ya tiene los ${r.max} proyectos que entran. Para hacer lugar hay que mandar alguno a la papelera (acción 'papelera', o desde la plataforma).`
    }
    if (r.estado === "conflicto") {
      quitarPendiente()
      return "No se guardó: la plataforma dice que ese proyecto ya existía con otro contenido. No lo toqué. Repetí la acción: va a intentar de nuevo como un proyecto distinto."
    }
    if (r.estado === "en-papelera") {
      // Lo pendiente QUEDA: es el mismo proyecto, creado por un intento anterior.
      // Tirarlo haría que el próximo intento cree otro y, al restaurar éste, queden dos.
      return `Un intento anterior ya había creado «${nombre}» en la cuenta, y ahora ${dondeQuedo(r.recuperable)}.${r.recuperable === "si" ? " Después de recuperarlo, repetí la acción con el mismo nombre." : ""} No guardé nada nuevo, para no dejar dos.`
    }
    if (r.estado === "pedido-mal-armado") {
      quitarPendiente()
      return `No se guardó: el proyecto de esta carpeta no tiene la forma que acepta la plataforma. ${FALLA_DE_TECNIA_BOT}`
    }
    // Acá no se sabe cómo terminó. Lo pendiente QUEDA: es lo que hace seguro reintentar.
    const porque = r.estado === "sin-comprobar" ? "la plataforma dice que ya había un proyecto con ese id y no pude volver a leerlo para comparar" : decirFalla(r)
    const conMarca = comoNuevo ? " y con comoNuevo en true" : ""
    return `NO SÉ si el proyecto quedó guardado: ${porque}. No doy nada por guardado. Repetí la acción con el mismo nombre («${nombre}»)${conMarca}: si ya había quedado, lo va a comprobar; si no, lo guarda. No se va a duplicar.`
  }

  /**
   * El circuito de la carpeta es el mismo que se guardó la última vez. Antes de decir
   * «ya está», se le pregunta a la plataforma cómo está ese proyecto AHORA.
   */
  async function confirmarSinCambios(listo: Listo, ya: Guardado, irJson: string, pendiente: Pendiente | undefined): Promise<string> {
    const leido = await remotos.leerProyecto(listo.conSesion, ya.proyectoId)
    if (leido.estado === "sin-proyecto") {
      const olvidado = dejarAnotado({ pendiente }).estado === "anotado"
      return `«${ya.nombre}» ya NO existe en la cuenta: lo borraron del todo, o pasó su tiempo en la papelera. El circuito sigue acá, en esta carpeta, sin cambios.${olvidado ? "" : " (No pude actualizar lo anotado en la carpeta.)"} Si el docente quiere tenerlo de nuevo en la cuenta, repetí 'guardar' con un nombre.`
    }
    if (leido.estado === "en-papelera") {
      return `«${ya.nombre}» ${dondeQuedo(leido.recuperable)}. El circuito de esta carpeta sigue acá y no cambió desde la última vez que lo guardé. No guardé nada.`
    }
    if (leido.estado !== "ok") {
      return `El circuito de esta carpeta no cambió desde la última vez que lo guardé como «${ya.nombre}», así que no mandé nada. Pero NO pude confirmar cómo está en la cuenta: ${decirFalla(leido as Parameters<typeof decirFalla>[0])}.`
    }
    const p = leido.proyecto
    if (p.version > ya.version) {
      return (
        `En la cuenta hay una versión de «${p.nombre}» MÁS NUEVA que la de esta carpeta: se guardó el ${deps.decirFecha(p.actualizado)} desde ${decirCompu(p.etiquetaCompu)}. ` +
        `El circuito de esta carpeta no cambió desde la última vez que lo guardé desde acá, así que no hay nada para subir. No guardé nada. ${COMO_TRAER}`
      )
    }
    if (p.version < ya.version || huellaDe(p.irJson) !== (ya.huellaEnCuenta ?? huellaDe(irJson))) {
      return `Lo que esta carpeta tiene anotado sobre «${p.nombre}» no coincide con lo que hay en la cuenta. No guardé nada y no toqué nada. ${FALLA_DE_TECNIA_BOT}`
    }
    // Es lo mismo, comprobado. De paso se anota el nombre si lo cambiaron desde la web.
    if (p.nombre !== ya.nombre) dejarAnotado({ guardado: { ...ya, nombre: p.nombre }, pendiente })
    return `«${p.nombre}» ya está guardado en la cuenta y es igual al circuito de esta carpeta; lo confirmé recién con la plataforma. No hizo falta guardar nada.`
  }

  async function guardar(opciones: OpcionesGuardar = {}): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no

    const circuito = deps.leerCircuito()
    if (circuito.estado === "sin-proyecto") return "En esta carpeta todavía no hay ningún proyecto armado, así que no hay nada para guardar. No hice nada."
    if (circuito.estado === "ilegible") return "No pude leer el proyecto de esta carpeta, así que no lo mando a la cuenta. No hice nada."
    if (circuito.vacio) return "El proyecto de esta carpeta está vacío (sin placa, piezas ni reglas): no hay nada para guardar. No hice nada."

    const local = loAnotado(listo.cuenta)
    if ("no" in local) return local.no
    const huella = huellaDe(circuito.irJson)
    const comoNuevo = opciones.comoNuevo === true
    let ya = local.guardado
    let pendiente = local.pendiente
    const aviso = local.deOtraCuenta ? AVISO_OTRA_CUENTA : ""

    // Un crear a medias. Se reintenta sobre su id sólo si es reciente y es este mismo
    // circuito con este mismo nombre. Si no, primero se averigua cómo terminó.
    if (pendiente) {
      const nombrePedido = opciones.nombre === undefined ? null : remotos.prepararNombre(opciones.nombre)
      const reciente = deps.ahora() - pendiente.creado <= VIDA_DEL_PENDIENTE_MS && deps.ahora() >= pendiente.creado
      const esElMismo = reciente && pendiente.huella === huella && pendiente.nombre === nombrePedido && (!ya || comoNuevo)
      if (!esElMismo) {
        const resuelto = await resolverPendiente(listo, pendiente, ya)
        if ("no" in resuelto) return aviso + resuelto.no
        ya = resuelto.guardado
        pendiente = undefined
      }
    }

    if (!ya || comoNuevo) {
      mostrado = null
      return aviso + (await crear(listo, circuito, huella, ya, pendiente, opciones.nombre, comoNuevo))
    }

    // La carpeta ya tiene un proyecto en la cuenta. Un nombre acá es ambiguo: puede
    // querer decir «cambiale el nombre» o «guardalo aparte». No se adivina.
    if (opciones.nombre !== undefined && remotos.prepararNombre(opciones.nombre) !== ya.nombre) {
      return (
        `No guardé nada. Esta carpeta ya tiene un proyecto guardado en la cuenta, «${ya.nombre}», y llegó otro nombre. Preguntale al docente qué quiere:\n` +
        `- Guardar los cambios en ese mismo proyecto: repetí 'guardar' SIN nombre.\n` +
        `- Guardarlo APARTE, como un proyecto nuevo, sin tocar «${ya.nombre}»: repetí 'guardar' con comoNuevo en true y el nombre nuevo.\n` +
        `- Sólo cambiarle el nombre: usá la acción 'renombrar'.`
      )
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
      return confirmarSinCambios(listo, ya, circuito.irJson, pendiente)
    }

    const r = await remotos.guardarProyecto(listo.conSesion, ya.proyectoId, { irJson: circuito.irJson, resumen: circuito.resumen, versionAnterior })
    if (r.estado === "guardado" || r.estado === "ya-guardado") {
      mostrado = null
      const nombre = r.estado === "ya-guardado" ? r.nombre : ya.nombre
      // Se arma de cero, sin `huellaEnCuenta`: lo que hay en la cuenta ahora ES este texto.
      const escrito = dejarAnotado({ guardado: { base: ya.base, cuenta: ya.cuenta, proyectoId: ya.proyectoId, nombre, version: r.version, huella }, pendiente })
      const como = r.estado === "ya-guardado" ? "un intento anterior ya los había guardado: los volví a leer de la cuenta y son estos mismos" : "la plataforma lo confirmó"
      if (escrito.estado !== "anotado") {
        return `Guardé los cambios de «${nombre}» en la cuenta; ${como}. PERO no pude anotarlo en esta carpeta (${escrito.ruta}): el próximo guardado desde acá va a avisar un conflicto que no es tal. Avisale al docente.`
      }
      return `Guardé los cambios de «${nombre}» en la cuenta; ${como}.`
    }
    if (r.estado === "conflicto") {
      if (r.version <= versionAnterior) {
        // La cuenta está en una versión igual o más vieja que la anotada: no hay «otra más nueva».
        mostrado = null
        return `No guardé nada: lo que esta carpeta tiene anotado sobre «${ya.nombre}» no coincide con lo que hay en la cuenta (acá figura una versión más adelantada que la de la cuenta). No toqué nada. ${FALLA_DE_TECNIA_BOT} Si el docente quiere conservar lo de esta carpeta, se puede guardar aparte: repetí 'guardar' con comoNuevo en true y un nombre nuevo.`
      }
      mostrado = { proyectoId: ya.proyectoId, version: r.version, huella }
      return (
        `NO guardé nada: en la cuenta hay una versión de «${ya.nombre}» más nueva que la que salió de esta carpeta. ` +
        `Se guardó el ${deps.decirFecha(r.actualizado)} desde ${decirCompu(r.etiquetaCompu)}.\n\n` +
        `Contale eso al docente y preguntale qué quiere hacer:\n` +
        `- Quedarse con lo de ESTA carpeta (se pierde lo que hay en la cuenta, y no se puede recuperar): repetí 'guardar' con pisar en true.\n` +
        `- Guardar lo de esta carpeta como un proyecto APARTE, sin tocar el otro: repetí 'guardar' con comoNuevo en true y un nombre nuevo.\n` +
        `- ${COMO_TRAER}`
      )
    }
    mostrado = null
    if (r.estado === "sin-comprobar") {
      return `NO SÉ si los cambios de «${ya.nombre}» quedaron guardados: la plataforma dice que en la cuenta hay justo una versión más, y no pude volver a leerla para saber si es la de esta carpeta. No doy nada por guardado. Repetí 'guardar': va a volver a comprobar.`
    }
    if (r.estado === "sin-proyecto") {
      // Se olvida el id y la versión: ese proyecto ya no existe y su id no se vuelve a usar.
      const olvidado = dejarAnotado({ pendiente }).estado === "anotado"
      return `No guardé nada: «${ya.nombre}» ya no existe en la cuenta (lo borraron del todo, o pasó su tiempo en la papelera). El circuito sigue acá, en esta carpeta.${olvidado ? "" : " (No pude actualizar lo anotado en la carpeta.)"} Si el docente quiere, se puede guardar como un proyecto nuevo: repetí 'guardar' con un nombre.`
    }
    if (r.estado === "en-papelera") {
      return `No guardé nada: «${ya.nombre}» ${dondeQuedo(r.recuperable)}.${r.recuperable === "si" ? " Después de recuperarlo se puede volver a guardar." : " El circuito sigue acá, en esta carpeta."} También se puede guardar lo de esta carpeta como un proyecto nuevo: repetí 'guardar' con comoNuevo en true y un nombre.`
    }
    if (r.estado === "no-cabe") return decirNoCabe(r.campo)
    if (r.estado === "pedido-mal-armado" || r.estado === "tope-de-proyectos") {
      return `No se guardó: la plataforma no aceptó el pedido tal como lo armó Tecnia Bot. ${FALLA_DE_TECNIA_BOT}`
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
    const local = loAnotado(listo.cuenta)
    if ("no" in local) return local.no
    const cual = elegir(id, local.guardado)
    if ("no" in cual) return cual.no
    const nombre = remotos.prepararNombre(nombreCrudo)
    if (nombre === null) return `No se puede usar ese nombre: tiene que tener de 1 a ${remotos.MAX_LARGO_NOMBRE} caracteres, en una sola línea. No cambié nada.`

    const r = await remotos.renombrarProyecto(listo.conSesion, cual.proyectoId, nombre)
    if (r.estado === "renombrado") {
      let resto = ""
      if (local.guardado?.proyectoId === cual.proyectoId) {
        const escrito = dejarAnotado({ guardado: { ...local.guardado, nombre: r.nombre }, pendiente: local.pendiente })
        if (escrito.estado !== "anotado") resto = ` En esta carpeta no pude anotar el nombre nuevo (${escrito.ruta}): acá lo voy a seguir nombrando con el anterior hasta el próximo guardado.`
      }
      return `El proyecto ahora se llama «${r.nombre}» en la cuenta; la plataforma lo confirmó.${resto}`
    }
    if (r.estado === "sin-proyecto") return "No cambié nada: ese proyecto ya no existe en la cuenta."
    if (r.estado === "en-papelera") return `No cambié nada: ese proyecto ${dondeQuedo(r.recuperable)}.${r.recuperable === "si" ? " Después de recuperarlo se le puede cambiar el nombre." : ""}`
    if (r.estado === "no-cabe") return "La plataforma no aceptó ese nombre. No cambié nada."
    if (r.estado === "pedido-mal-armado") return "No cambié nada: el pedido salió mal armado. Es una falla de Tecnia Bot."
    return `No pude cambiar el nombre: ${decirFalla(r)}. No doy nada por cambiado.`
  }

  async function papelera(id?: string): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no
    const local = loAnotado(listo.cuenta)
    if ("no" in local) return local.no
    const cual = elegir(id, local.guardado)
    if ("no" in cual) return cual.no

    const r = await remotos.mandarAPapelera(listo.conSesion, cual.proyectoId)
    if (r.estado === "en-papelera") {
      // La carpeta NO se desata del proyecto. Si el docente lo restaura desde la web,
      // sigue siendo el mismo: desatarla llevaba a que el próximo guardado creara un
      // duplicado. Mientras esté en la papelera, guardar lo dice.
      const resto =
        local.guardado?.proyectoId === cual.proyectoId
          ? " El circuito de esta carpeta sigue acá, sin cambios. Si el docente lo recupera desde la web, esta carpeta sigue siendo ese mismo proyecto."
          : ""
      return `El proyecto quedó en la papelera de la cuenta. NO está borrado: se puede recuperar desde la plataforma, en «Mis proyectos guardados», hasta el ${deps.decirFecha(r.purgarEn)}. Después de esa fecha se borra del todo.${resto}`
    }
    if (r.estado === "sin-proyecto") return "No hice nada: ese proyecto ya no existe en la cuenta."
    if (r.estado === "ya-no-esta") return `No hice nada: ese proyecto ${dondeQuedo(r.recuperable)}.`
    if (r.estado === "papelera-llena") {
      return `No lo mandé a la papelera: la papelera de la cuenta está llena (${r.max} proyectos). El proyecto sigue activo, sin cambios. Para hacer lugar hay que vaciar la papelera desde la plataforma.`
    }
    if (r.estado === "pedido-mal-armado") return "No hice nada: el pedido salió mal armado. Es una falla de Tecnia Bot."
    return `No pude mandarlo a la papelera: ${decirFalla(r)}. No doy nada por hecho: el proyecto puede seguir activo.`
  }

  // ── abrir ─────────────────────────────────────────────────────────────────

  async function abrir(opciones: OpcionesAbrir = {}): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no
    const local = loAnotado(listo.cuenta)
    if ("no" in local) return local.no
    const cual = elegir(opciones.id, local.guardado)
    if ("no" in cual) return cual.no

    const circuito = deps.leerCircuito()
    if (circuito.estado === "ilegible") {
      return "No pude leer el proyecto que hay ahora en esta carpeta, así que no lo reemplazo: no podría dejar una copia de lo que hay. No hice nada."
    }

    const leido = await remotos.leerProyecto(listo.conSesion, cual.proyectoId)
    if (leido.estado === "sin-proyecto") return "No abrí nada: ese proyecto ya no existe en la cuenta. El circuito de esta carpeta sigue como estaba."
    if (leido.estado === "en-papelera") {
      return `No abrí nada: ese proyecto ${dondeQuedo(leido.recuperable)}.${leido.recuperable === "si" ? " Después de recuperarlo se puede abrir." : ""} El circuito de esta carpeta sigue como estaba.`
    }
    if (leido.estado !== "ok") {
      return `No pude traer ese proyecto de la cuenta: ${decirFalla(leido as Parameters<typeof decirFalla>[0])}. No abrí nada: el circuito de esta carpeta sigue como estaba.`
    }
    const p = leido.proyecto
    const ya = local.guardado
    const hayAlgo = circuito.estado === "ok" && !circuito.vacio
    const huellaLocal = hayAlgo ? huellaDe(circuito.irJson) : ""
    const estaGuardado = ya !== undefined && !local.pendiente && huellaLocal === ya.huella

    if (hayAlgo && estaGuardado && ya.proyectoId === p.id && ya.version === p.version && huellaDe(p.irJson) === (ya.huellaEnCuenta ?? ya.huella)) {
      avisado = null
      return `«${p.nombre}» ya es lo que está abierto en esta carpeta, y es igual a lo que hay en la cuenta; lo confirmé recién con la plataforma. No hizo falta traer nada.`
    }

    const deCuando = `guardado el ${deps.decirFecha(p.actualizado)} desde ${decirCompu(p.etiquetaCompu)}`
    if (hayAlgo && !estaGuardado) {
      const eraLoAvisado = opciones.confirmar === true && avisado !== null && avisado.proyectoId === p.id && avisado.version === p.version && avisado.huella === huellaLocal
      if (!eraLoAvisado) {
        avisado = { proyectoId: p.id, version: p.version, huella: huellaLocal }
        const porque = !ya
          ? "el circuito que hay ahora en esta carpeta NO está guardado en la cuenta"
          : local.pendiente
            ? "quedó a medias un guardado del circuito de esta carpeta y no sé si entró en la cuenta"
            : `el circuito de esta carpeta tiene cambios que NO están guardados en la cuenta (desde la última vez que se guardó como «${ya.nombre}»)`
        return (
          `NO abrí nada: ${porque}. Abrir «${p.nombre}» (${deCuando}) reemplaza el circuito de esta carpeta por ése.\n\n` +
          `Contale eso al docente y preguntale qué quiere hacer:\n` +
          `- Guardar primero lo de esta carpeta en la cuenta (acción 'guardar') y después abrir.\n` +
          `- Abrir igual: repetí 'abrir' con el mismo proyecto y confirmar en true. Lo que hay ahora queda en una copia de seguridad en esta compu, pero NO en la cuenta.`
        )
      }
    }
    avisado = null

    let copia = ""
    if (hayAlgo) {
      const respaldo = deps.respaldar(circuito.irJson)
      if (respaldo.estado !== "ok") {
        return "No abrí nada: no pude dejar una copia de seguridad del circuito que hay ahora en esta carpeta, y sin copia no lo reemplazo. Revisá que se pueda escribir en la carpeta del proyecto."
      }
      copia = ` El circuito que había antes quedó en una copia de seguridad en esta compu: ${respaldo.ruta}`
    }

    // Lo anotado se borra ANTES de reemplazar. Se guarda tal cual estaba (también lo
    // de otra cuenta) para devolverlo si el motor rechaza y la carpeta no cambió.
    const crudo = leerAnotado(deps.dirDatos)
    const comoEstaba: Anotado = crudo.estado === "ok" ? { guardado: crudo.guardado, pendiente: crudo.pendiente } : {}
    if (dejarAnotado({}).estado !== "anotado") {
      return "No abrí nada: no pude actualizar lo anotado en esta carpeta, y sin eso un guardado posterior podría pisar otro proyecto de la cuenta. El circuito de esta carpeta sigue como estaba."
    }

    let r: ReturnType<DependenciasGestor["reemplazarCircuito"]>
    try {
      r = deps.reemplazarCircuito(p.irJson)
    } catch {
      // No se sabe si reemplazó. Lo anotado NO se devuelve: si reemplazó, devolverlo
      // ataría el circuito nuevo al proyecto viejo.
      mostrado = null
      return `NO SÉ si «${p.nombre}» quedó abierto: Tecnia Bot falló mientras reemplazaba el circuito de esta carpeta. Mirá el circuito antes de seguir.${copia} Esta carpeta quedó sin proyecto anotado en la cuenta: el próximo 'guardar' va a pedir un nombre.`
    }
    if (r.estado === "rechazado") {
      const devuelto = dejarAnotado(comoEstaba).estado === "anotado"
      return `No abrí «${p.nombre}»: ${r.motivo} El circuito de esta carpeta sigue como estaba.${devuelto ? "" : " (No pude volver a anotar a qué proyecto de la cuenta corresponde esta carpeta: el próximo 'guardar' va a pedir un nombre.)"}`
    }

    mostrado = null
    const abierto = `Abrí «${p.nombre}» en esta carpeta: es la versión de la cuenta, ${deCuando}.${copia}`
    const sinAnotar = " PERO no pude anotar en esta carpeta a qué proyecto de la cuenta corresponde: si se guarda desde acá, va a pedir nombre y quedaría como otro proyecto. Avisale al docente."
    if (r.irJson === null) return abierto + sinAnotar
    const huella = huellaDe(r.irJson)
    const enCuenta = huellaDe(p.irJson)
    const guardado: Guardado = { base: deps.api, cuenta: listo.cuenta, proyectoId: p.id, version: p.version, nombre: p.nombre, huella }
    if (enCuenta !== huella) guardado.huellaEnCuenta = enCuenta
    if (dejarAnotado({ guardado }).estado !== "anotado") return abierto + sinAnotar
    return abierto
  }

  // ── historial: versiones y volver (agregado 7) ────────────────────────────

  const QUE_ES_EL_HISTORIAL =
    "La cuenta guarda las últimas 10 versiones anteriores de cada proyecto: cada vez que se vuelve a guardar, la versión que se pisa pasa al historial. Los proyectos guardados antes de que la plataforma empezara a guardar el historial no tienen versiones anteriores a esa fecha."

  async function versiones(id?: string): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no
    const local = loAnotado(listo.cuenta)
    if ("no" in local) return local.no
    const cual = elegir(id, local.guardado)
    if ("no" in cual) return cual.no

    const r = await remotos.listarVersiones(listo.conSesion, cual.proyectoId)
    if (r.estado === "sin-proyecto") return "Ese proyecto ya no existe en la cuenta, así que no tiene versiones."
    if (r.estado === "en-papelera") return `Ese proyecto ${dondeQuedo(r.recuperable)}.${r.recuperable === "si" ? " Después de recuperarlo se pueden ver sus versiones." : ""}`
    if (r.estado === "pedido-mal-armado") return `No pude pedir las versiones: el pedido salió mal armado. ${FALLA_DE_TECNIA_BOT}`
    if (r.estado !== "ok") return `No pude traer las versiones anteriores: ${decirFalla(r)}. No sé qué versiones hay.`
    if (r.versiones.length === 0) {
      return `Ese proyecto todavía no tiene versiones anteriores en la cuenta: sólo está la actual. ${QUE_ES_EL_HISTORIAL}`
    }
    const renglones = r.versiones.map((v) => {
      const resumen = v.resumen.split("\n").map((l) => `     ${l}`).join("\n")
      return `- Versión ${v.version}: guardada el ${deps.decirFecha(v.actualizado)} desde ${decirCompu(v.etiquetaCompu)}.\n${resumen}`
    })
    return (
      `Versiones ANTERIORES de este proyecto en la cuenta (${r.versiones.length}; se guardan hasta ${r.tope}), la más nueva primero. La versión actual no está en esta lista: es la que se abre con 'abrir'.\n\n` +
      `${renglones.join("\n")}\n\n` +
      `Para volver a una: acción 'volver' con el número de versión. Volver no borra nada: lo que hay ahora en la cuenta pasa al historial, y la versión elegida queda como una versión nueva.`
    )
  }

  async function volver(opciones: OpcionesVolver): Promise<string> {
    const listo = preparar()
    if ("no" in listo) return listo.no
    const local = loAnotado(listo.cuenta)
    if ("no" in local) return local.no
    const cual = elegir(opciones.id, local.guardado)
    if ("no" in cual) return cual.no
    const n = opciones.version
    if (!Number.isSafeInteger(n) || n < 1 || n > remotos.MAX_NUMERO_DE_VERSION) {
      return "Ese número de versión no es válido. Usá la acción 'versiones' y pasá el número tal como aparece. No hice nada."
    }

    const circuito = deps.leerCircuito()
    if (circuito.estado === "ilegible") {
      return "No pude leer el proyecto que hay ahora en esta carpeta, así que no lo reemplazo: no podría dejar una copia de lo que hay. No hice nada."
    }

    const leida = await remotos.leerVersion(listo.conSesion, cual.proyectoId, n)
    const sinCambios = "No hice nada: ni la carpeta ni la cuenta cambiaron."
    if (leida.estado === "sin-version") {
      // Obligación 23: no es un error del bot.
      return `La versión ${n} no está en el historial de la cuenta: o pasaron más de 10 guardados desde entonces y ya rotó, o el proyecto es anterior al historial, o es la versión actual (ésa se abre con 'abrir'). ${sinCambios} Usá la acción 'versiones' para ver cuáles hay.`
    }
    if (leida.estado === "sin-proyecto") return `Ese proyecto ya no existe en la cuenta. ${sinCambios}`
    if (leida.estado === "en-papelera") return `Ese proyecto ${dondeQuedo(leida.recuperable)}. ${sinCambios}`
    if (leida.estado === "esquema-desconocido") {
      return `La versión ${n} está guardada en un formato más nuevo que el de esta versión de Tecnia Bot: hay que actualizar Tecnia Bot para abrirla. ${sinCambios}`
    }
    if (leida.estado !== "ok") return `No pude traer la versión ${n} de la cuenta: ${decirFalla(leida as Parameters<typeof decirFalla>[0])}. ${sinCambios}`
    const v = leida.version

    // La versión actual: sobre ella se guarda (obligación 22), y de ella sale el nombre.
    const actual = await remotos.leerProyecto(listo.conSesion, cual.proyectoId)
    if (actual.estado === "sin-proyecto") return `Ese proyecto ya no existe en la cuenta. ${sinCambios}`
    if (actual.estado === "en-papelera") return `Ese proyecto ${dondeQuedo(actual.recuperable)}. ${sinCambios}`
    if (actual.estado !== "ok") return `No pude leer la versión actual del proyecto: ${decirFalla(actual as Parameters<typeof decirFalla>[0])}. ${sinCambios}`
    const p = actual.proyecto
    const deCuando = `la versión ${n}, guardada el ${deps.decirFecha(v.actualizado)} desde ${decirCompu(v.etiquetaCompu)}`

    // Los cuidados de abrir (obligación 25): no se reemplaza lo que no está guardado sin avisar.
    const ya = local.guardado
    const hayAlgo = circuito.estado === "ok" && !circuito.vacio
    const huellaLocal = hayAlgo ? huellaDe(circuito.irJson) : ""
    const estaGuardado = ya !== undefined && !local.pendiente && huellaLocal === ya.huella
    if (hayAlgo && !estaGuardado) {
      const eraLoAvisado =
        opciones.confirmar === true && avisadoVolver !== null && avisadoVolver.proyectoId === p.id && avisadoVolver.version === n && avisadoVolver.huella === huellaLocal
      if (!eraLoAvisado) {
        avisadoVolver = { proyectoId: p.id, version: n, huella: huellaLocal }
        return (
          `NO hice nada: el circuito que hay ahora en esta carpeta NO está guardado en la cuenta. Volver a ${deCuando}, reemplaza el circuito de esta carpeta por ésa.\n\n` +
          `Contale eso al docente y preguntale qué quiere hacer:\n` +
          `- Guardar primero lo de esta carpeta (acción 'guardar') y después volver.\n` +
          `- Volver igual: repetí 'volver' con la misma versión y confirmar en true. Lo que hay ahora queda en una copia de seguridad en esta compu, pero NO en la cuenta.`
        )
      }
    }
    avisadoVolver = null

    let copia = ""
    if (hayAlgo) {
      const respaldo = deps.respaldar(circuito.irJson)
      if (respaldo.estado !== "ok") {
        return `No volví a ninguna versión: no pude dejar una copia de seguridad del circuito que hay ahora en esta carpeta, y sin copia no lo reemplazo. ${sinCambios}`
      }
      copia = ` El circuito que había antes en esta carpeta quedó en una copia de seguridad en esta compu: ${respaldo.ruta}`
    }

    // Igual que en abrir: lo anotado se borra ANTES de reemplazar.
    const crudo = leerAnotado(deps.dirDatos)
    const comoEstaba: Anotado = crudo.estado === "ok" ? { guardado: crudo.guardado, pendiente: crudo.pendiente } : {}
    if (dejarAnotado({}).estado !== "anotado") {
      return `No volví a ninguna versión: no pude actualizar lo anotado en esta carpeta. ${sinCambios}`
    }

    let r: ReturnType<DependenciasGestor["reemplazarCircuito"]>
    try {
      r = deps.reemplazarCircuito(v.irJson)
    } catch {
      mostrado = null
      return `NO SÉ si la carpeta quedó con ${deCuando}: Tecnia Bot falló mientras reemplazaba el circuito. Mirá el circuito antes de seguir.${copia} No guardé nada en la cuenta. Esta carpeta quedó sin proyecto anotado: el próximo 'guardar' va a pedir un nombre.`
    }
    if (r.estado === "rechazado") {
      // Obligación 25: si la versión vieja no se puede abrir, se dice y no se guarda nada.
      const devuelto = dejarAnotado(comoEstaba).estado === "anotado"
      return `No volví a ${deCuando}: ${r.motivo} Esa versión no se puede abrir con esta versión de Tecnia Bot. ${sinCambios}${devuelto ? "" : " (No pude volver a anotar a qué proyecto de la cuenta corresponde esta carpeta: el próximo 'guardar' va a pedir un nombre.)"}`
    }

    // La carpeta queda atada al proyecto EN SU VERSIÓN ACTUAL, con un circuito distinto
    // del de la cuenta. Si el guardado de abajo no sale, un 'guardar' normal termina
    // de volver sobre esta misma versión, sin crear nada aparte.
    const atada: Guardado = { base: deps.api, cuenta: listo.cuenta, proyectoId: p.id, version: p.version, nombre: p.nombre, huella: huellaDe(p.irJson) }
    const anotada = dejarAnotado({ guardado: atada }).estado === "anotado"
    const enLaCarpeta = `En esta carpeta ya está abierta ${deCuando}.${copia}`
    const paraTerminar = anotada
      ? ` Para terminar de volver, repetí 'guardar' (sin nombre): la guarda en la cuenta sobre la versión actual.`
      : ` PERO no pude anotar en esta carpeta a qué proyecto de la cuenta corresponde: si se guarda desde acá, va a pedir nombre y quedaría como otro proyecto. Avisale al docente.`

    const ahora = deps.leerCircuito()
    if (ahora.estado !== "ok") {
      mostrado = null
      return `${enLaCarpeta} PERO no la guardé en la cuenta: no pude releer el circuito de la carpeta después de abrirla. La cuenta sigue con la versión ${p.version}.${paraTerminar}`
    }
    const huellaNueva = huellaDe(ahora.irJson)
    const g = await remotos.guardarProyecto(listo.conSesion, p.id, { irJson: ahora.irJson, resumen: ahora.resumen, versionAnterior: p.version })
    if (g.estado === "guardado" || g.estado === "ya-guardado") {
      mostrado = null
      const quedo = dejarAnotado({ guardado: { ...atada, version: g.version, huella: huellaNueva } }).estado === "anotado"
      const base = `Volví «${p.nombre}» a ${deCuando}: quedó en la cuenta como la versión ${g.version}, y la plataforma lo confirmó. La que había hasta ahora (la ${p.version}) no se perdió: pasó al historial.${copia}`
      return quedo ? base : `${base} PERO no pude anotarlo en esta carpeta: el próximo guardado desde acá va a avisar un conflicto que no es tal. Avisale al docente.`
    }
    if (g.estado === "conflicto") {
      mostrado = { proyectoId: p.id, version: g.version, huella: huellaNueva }
      return (
        `${enLaCarpeta} PERO no la guardé en la cuenta: justo ahora se guardó otra versión de «${p.nombre}», el ${deps.decirFecha(g.actualizado)} desde ${decirCompu(g.etiquetaCompu)}.\n\n` +
        `Contale eso al docente y preguntale qué quiere hacer:\n` +
        `- Guardar igual la versión vieja encima de esa (lo que hay en la cuenta pasa al historial): repetí 'guardar' con pisar en true.\n` +
        `- Guardarla APARTE, como un proyecto nuevo: repetí 'guardar' con comoNuevo en true y un nombre nuevo.\n` +
        `- ${COMO_TRAER}`
      )
    }
    mostrado = null
    if (g.estado === "sin-comprobar") {
      return `${enLaCarpeta} NO SÉ si quedó guardada en la cuenta: la plataforma dice que hay justo una versión más y no pude volver a leerla. No doy nada por guardado. Repetí 'guardar': va a volver a comprobar.`
    }
    return `${enLaCarpeta} PERO no la pude guardar en la cuenta: ${g.estado === "no-cabe" ? "la plataforma dijo que no cabe" : g.estado === "pedido-mal-armado" || g.estado === "tope-de-proyectos" ? `el pedido salió mal armado. ${FALLA_DE_TECNIA_BOT}` : g.estado === "sin-proyecto" ? "el proyecto ya no existe en la cuenta" : g.estado === "en-papelera" ? `el proyecto ${dondeQuedo(g.recuperable)}` : decirFalla(g)}. La cuenta sigue con la versión ${p.version}; no doy nada por guardado.${g.estado === "sin-proyecto" || g.estado === "en-papelera" ? "" : paraTerminar}`
  }

  return { listar, guardar, renombrar, papelera, abrir, versiones, volver, avisoTemprano }
}
