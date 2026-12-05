// Proyectos remotos — los proyectos del docente guardados en la plataforma Tecnia Lab.
//
// QUÉ ES Y QUÉ NO ES. Este módulo sabe listar, leer, guardar, renombrar y mandar a
// la papelera un proyecto a través de la API del bot (`api.ts`). No sabe de dónde
// sale el circuito, no toca el disco, no decide cuándo guardar ni le habla al
// docente: todo eso vive en quien lo llama. Por eso se prueba entero con un
// `fetch` falso.
//
// NO ES la memoria de progreso (`memoria-remota.ts`), que es un resumen de qué
// proyectos hizo el docente. Esto es el proyecto en sí: el circuito, para volver a
// abrirlo desde otra compu.
//
// EL CONTRATO. Es el «Gestor de proyectos del docente — contrato consolidado,
// versión 1» más su agregado 1, cerrado en papel con el repo de la plataforma el
// 1/12/2026. La autoridad vive allá; esto es el espejo del lado del bot. Los
// números de sección que aparecen en los comentarios (§3, §3.1, §5…) son los de
// ese contrato.
//
// CUATRO REGLAS QUE NO SE NEGOCIAN EN ESTE ARCHIVO:
//
// 1. «NO PUDE GUARDAR» NO ES «GUARDADO». Cada cosa que puede pasar tiene un
//    resultado con nombre. Sólo hay `guardado` cuando el servidor devolvió la
//    versión nueva y es exactamente la anterior + 1, o cuando, en el reintento
//    del crear, se volvió a leer el proyecto y es carácter por carácter lo que se
//    mandó (§5, obligación 2).
//
// 2. EL CIRCUITO VIAJA COMO TEXTO Y NO SE TOCA. `irJson` entra y sale de acá como
//    el string que es. Este archivo lo parsea sólo para comprobar su forma antes
//    de mandarlo; nunca lo vuelve a escribir, no lo reordena y no lo «arregla».
//
// 3. NADA SE CORRIGE EN SILENCIO. Si un nombre o un resumen no cumple, se dice.
//    Lo único que se normaliza es lo que el contrato manda normalizar, y quien
//    llama recibe el valor que de verdad se mandó.
//
// 4. LO QUE NO SE ENTIENDE NO SE DA POR BUENO. Una respuesta con otra forma, otro
//    `esquema` o el id de otro proyecto no se interpreta ni se completa con
//    valores por defecto.
//
// LO QUE ESTE ARCHIVO TODAVÍA NO PROBÓ: nada de acá corrió contra la API real ni
// contra el emulador de la plataforma; del otro lado estas rutas todavía no
// existen. Los tests ejercitan este código contra un `fetch` falso que responde
// lo que dice el contrato. La imagen del circuito (`PUT …/imagen`) no está: el bot
// hoy no puede generarla (§5, obligación 7).

import { randomBytes } from "node:crypto"
import { esObjeto, fallaComun, pedir } from "./api.ts"
import type { DependenciasConSesion, Falla } from "./api.ts"

export const ESQUEMA = 1
export const MAX_LARGO_NOMBRE = 80
export const MAX_LARGO_IR_JSON = 32_768
export const MAX_LARGO_IR_ESQUEMA = 20
export const MAX_LARGO_RESUMEN = 2_000

/**
 * 16 bytes al azar en base64url: 22 caracteres (§3).
 *
 * Quedan afuera los que empiezan y terminan con dos guiones bajos (`__…__`): la base
 * de datos de la plataforma reserva esa forma y la plataforma los rechaza. Lo
 * encontró la revisión de su código el 1/12/2026. El patrón se copia de allá para
 * que los dos lados digan lo mismo, pero `nuevoIdDeProyecto` no puede generar uno
 * así: 16 bytes son 128 bits, y el carácter 22 sólo lleva los 2 últimos, así que
 * siempre es `A`, `Q`, `g` o `w`, nunca `_`. Por eso no hay un «si sale reservado,
 * generar otro»: sería un chequeo que no puede fallar nunca. Lo cuida un test.
 */
export const PATRON_ID = /^(?!__.*__$)[A-Za-z0-9_-]{22}$/

export type Campo = "esquema" | "irJson" | "resumen" | "nombre"
const CAMPOS: readonly string[] = ["esquema", "irJson", "resumen", "nombre"]

export interface ProyectoEnLista {
  id: string
  nombre: string
  version: number
  /** Cuándo se guardó el circuito por última vez, en milisegundos. */
  actualizado: number
  /** Desde qué compu se guardó. La pone el servidor. */
  etiquetaCompu: string
  /** El `schemaVersion` del circuito, para avisar ANTES de abrir si este bot es más viejo. */
  irEsquema: string
  tieneImagen: boolean
}

export interface ProyectoLeido {
  id: string
  nombre: string
  /** El circuito, tal cual lo devolvió la plataforma. No se toca. */
  irJson: string
  resumen: string
  version: number
  actualizado: number
  etiquetaCompu: string
}

/**
 * Si un proyecto que contestó 410 todavía se puede recuperar desde la web.
 *
 * `si` SÓLO cuando la plataforma mandó `recuperable: true`. `no` cuando mandó
 * `false`: se está borrando del todo (estado `purgando`). `no-se` cuando no lo
 * mandó o mandó otra cosa: una plataforma anterior al agregado 5 del contrato.
 * Quien le habla al docente promete la recuperación sólo con `si` (obligación 20).
 */
export type Recuperable = "si" | "no" | "no-se"

/** El proyecto no está entre los activos: está en la papelera, o se está borrando. */
export type EnPapelera = { estado: "en-papelera"; recuperable: Recuperable }

function enPapelera(json: unknown): EnPapelera {
  const dicho = esObjeto(json) ? json.recuperable : undefined
  return { estado: "en-papelera", recuperable: dicho === true ? "si" : dicho === false ? "no" : "no-se" }
}

/** Un pedido que este módulo no manda porque está mal armado. Es un error de quien llama. */
export type PedidoMalArmado = { estado: "pedido-mal-armado"; detalle: string }

export type ResultadoListar = { estado: "ok"; proyectos: ProyectoEnLista[]; tope: number } | Falla

export type ResultadoLeer =
  | { estado: "ok"; proyecto: ProyectoLeido }
  | { estado: "sin-proyecto" }
  | EnPapelera
  | { estado: "esquema-desconocido"; esquema: string }
  | PedidoMalArmado
  | Falla

/** Lo que había en la plataforma cuando no se pudo escribir encima. */
export interface LoQueHabia {
  version: number
  actualizado: number
  etiquetaCompu: string
  /**
   * Nombre y resumen del proyecto en la cuenta en ese momento (agregado 7 §4). Una
   * plataforma anterior al agregado no los manda: por eso son opcionales, y cada uno
   * aparece sólo si vino con la forma de texto.
   */
  nombre?: string
  resumen?: string
}

/** Una versión anterior en el historial de un proyecto (agregado 7 §3). Sin el circuito. */
export interface VersionEnLista {
  version: number
  actualizado: number
  etiquetaCompu: string
  resumen: string
}

/** Una versión anterior entera, con su circuito. */
export interface VersionLeida {
  id: string
  version: number
  /** El circuito, tal cual lo devolvió la plataforma. No se toca. */
  irJson: string
  irEsquema: string
  resumen: string
  actualizado: number
  etiquetaCompu: string
}

export type ResultadoVersiones =
  | { estado: "ok"; versiones: VersionEnLista[]; tope: number }
  | { estado: "sin-proyecto" }
  | EnPapelera
  | PedidoMalArmado
  | Falla

export type ResultadoLeerVersion =
  | { estado: "ok"; version: VersionLeida }
  /** Esa versión no está: nunca existió, ya rotó, o es la actual (agregado 7 §3). */
  | { estado: "sin-version" }
  | { estado: "sin-proyecto" }
  | EnPapelera
  | { estado: "esquema-desconocido"; esquema: string }
  | PedidoMalArmado
  | Falla

export type ResultadoGuardar =
  | { estado: "guardado"; version: number }
  /** El guardado ya había entrado en un intento anterior: se releyó y es lo mismo que se mandó. */
  | { estado: "ya-guardado"; version: number; nombre: string }
  /** La plataforma dice que hay justo una versión más y no se pudo releer para saber si es la propia. */
  | { estado: "sin-comprobar"; porque: string }
  | ({ estado: "conflicto" } & LoQueHabia)
  | { estado: "sin-proyecto" }
  | EnPapelera
  | { estado: "no-cabe"; campo: Campo }
  | { estado: "tope-de-proyectos"; max: number }
  | PedidoMalArmado
  | Falla

export type ResultadoCrear =
  /** `nombre` es el que tiene el proyecto en la plataforma. Tras una relectura puede no ser el que se mandó. */
  | { estado: "guardado"; version: 1; nombre: string; resumen: string; comprobado: "respuesta" | "relectura" }
  /** Ya había un proyecto con ese id y NO es lo que se mandó. */
  | ({ estado: "conflicto" } & LoQueHabia)
  /** Ya había un proyecto con ese id y no se pudo volver a leer para comparar. No se sabe si es el mismo. */
  | { estado: "sin-comprobar"; porque: string }
  | EnPapelera
  | { estado: "no-cabe"; campo: Campo }
  | { estado: "tope-de-proyectos"; max: number }
  | PedidoMalArmado
  | Falla

export type ResultadoRenombrar =
  | { estado: "renombrado"; nombre: string }
  | { estado: "sin-proyecto" }
  | EnPapelera
  | { estado: "no-cabe"; campo: "nombre" }
  | PedidoMalArmado
  | Falla

export type ResultadoPapelera =
  /** `purgarEn`: cuándo se borra del todo, en milisegundos. Hasta entonces se recupera desde la web. */
  | { estado: "en-papelera"; purgarEn: number }
  /** No se mandó a la papelera porque ya no está entre los activos (un 410): típicamente, se está borrando. */
  | { estado: "ya-no-esta"; recuperable: Recuperable }
  | { estado: "sin-proyecto" }
  | { estado: "papelera-llena"; max: number }
  | PedidoMalArmado
  | Falla

// ── chequeos de forma ───────────────────────────────────────────────────────

function esEntero(x: unknown, minimo: number): x is number {
  return typeof x === "number" && Number.isSafeInteger(x) && x >= minimo
}

/** ¿Es texto que se puede guardar? Un sustituto suelto no es UTF-8 válido y el servidor lo rechaza (§3.4). */
function textoValido(x: unknown): x is string {
  return typeof x === "string" && !SUSTITUTO_SUELTO.test(x)
}

// Una mitad de par sustituto sin su otra mitad. Se busca a mano en vez de usar
// `String.prototype.isWellFormed` para no depender de qué tan nuevo es el motor.
const SUSTITUTO_SUELTO = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/

// Caracteres de control (C0, DEL y C1) y los dos separadores de línea de Unicode.
// Se escriben con escapes a propósito: son invisibles en un editor.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/
/**
 * Marcas de dirección del texto: invisibles, y pueden hacer que un nombre se lea al
 * revés de como está escrito. El nombre se muestra en la web: no caben.
 */
const BIDI = /[\u202a-\u202e\u2066-\u2069]/
/**
 * Al menos un carácter que se vea: ni separadores (Z), ni de control (Cc), de formato
 * (Cf), mitades de par sustituto (Cs) o de uso privado (Co).
 *
 * NO se usa `\p{C}` entera: incluye lo que Unicode todavía no asignó (Cn), y esa
 * lista depende de la versión de Unicode del motor. Un carácter nuevo que este Node
 * no conoce se rechazaría acá y entraría en una plataforma más nueva, o al revés. Lo
 * encontró la auditoría 6 (2/12/2026) en el lado de la plataforma, que tenía la
 * misma expresión; las dos se cambiaron por esta.
 */
const ALGO_VISIBLE = /[^\p{Z}\p{Cc}\p{Cf}\p{Cs}\p{Co}]/u
/** Lo mismo, pero dejando pasar `\n`: es el único salto de línea que acepta el resumen. */
const CONTROL_SALVO_SALTO = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/

export function esIdDeProyecto(x: unknown): x is string {
  return typeof x === "string" && PATRON_ID.test(x)
}

/**
 * Un id nuevo para un proyecto: 16 bytes al azar en base64url (§3).
 *
 * Lo genera el bot, no el servidor, para que el crear se pueda reintentar: si la
 * respuesta se pierde, el segundo intento va sobre el MISMO id y el servidor no
 * crea otro proyecto. `azar` se inyecta sólo en los tests.
 */
export function nuevoIdDeProyecto(azar: (n: number) => Uint8Array = randomBytes): string {
  const id = Buffer.from(azar(16)).toString("base64url")
  if (!esIdDeProyecto(id)) throw new Error("no pude generar un id de proyecto con la forma del contrato")
  return id
}

/**
 * Prepara el nombre de un proyecto como lo espera la plataforma (§3.3).
 *
 * Le quita los espacios de las puntas, que es lo que también hace el servidor, y
 * devuelve el nombre que va a viajar. Hacerlo acá es lo que permite decirle al
 * docente el nombre que de verdad quedó, y no el que escribió con un espacio de más.
 * Todo lo demás NO se arregla: un nombre vacío, de más de 80, con un salto de línea
 * o con un carácter de control devuelve `null`. Tampoco caben las marcas de
 * dirección del texto, ni un nombre hecho sólo de caracteres invisibles (pasaría el
 * recorte y se vería vacío en la web). Es la MISMA regla que aplica la plataforma
 * (`validarNombre` en su `bot-proyectos.ts`): si se separan, el bot aceptaría un
 * nombre que la plataforma rechaza, o al revés.
 */
export function prepararNombre(crudo: unknown): string | null {
  if (!textoValido(crudo)) return null
  const nombre = crudo.trim()
  if (nombre.length < 1 || nombre.length > MAX_LARGO_NOMBRE) return null
  if (CONTROL.test(nombre)) return null
  if (BIDI.test(nombre) || !ALGO_VISIBLE.test(nombre)) return null
  return nombre
}

/**
 * Prepara el resumen como lo espera la plataforma (agregado 1, punto 2).
 *
 * Lo único que normaliza es `\r\n` → `\n`: el bot corre en Windows y un resumen
 * armado con el salto de línea de Windows lo rechazaría el servidor entero. Un `\r`
 * suelto, una tabulación o cualquier otro carácter de control NO se arregla:
 * devuelve `null`. También un resumen vacío, de sólo espacios o de más de 2.000.
 */
export function prepararResumen(crudo: unknown): string | null {
  if (!textoValido(crudo)) return null
  const resumen = crudo.replaceAll("\r\n", "\n")
  if (resumen.length < 1 || resumen.length > MAX_LARGO_RESUMEN) return null
  if (resumen.trim().length === 0) return null
  if (CONTROL_SALVO_SALTO.test(resumen)) return null
  return resumen
}

/**
 * Revisa el circuito contra lo que valida el servidor (§3), ANTES de mandarlo.
 *
 * Devuelve `"no-cabe"` si pasa un tope, `"invalido"` si no es lo que el servidor
 * acepta, o `null` si está bien. Lo parsea para mirarlo y descarta el resultado:
 * lo que viaja es el texto que entró.
 */
export function revisarIrJson(irJson: unknown): "no-cabe" | "invalido" | null {
  if (!textoValido(irJson)) return "invalido"
  if (irJson.length > MAX_LARGO_IR_JSON) return "no-cabe"
  let doc: unknown
  try {
    doc = JSON.parse(irJson)
  } catch {
    return "invalido"
  }
  if (!esObjeto(doc) || typeof doc.schemaVersion !== "string") return "invalido"
  if (doc.schemaVersion.length > MAX_LARGO_IR_ESQUEMA) return "no-cabe"
  return null
}

function malArmado(detalle: string): PedidoMalArmado {
  return { estado: "pedido-mal-armado", detalle }
}

function loQueHabia(json: Record<string, unknown>): LoQueHabia | null {
  if (!esEntero(json.version, 1) || !esEntero(json.actualizado, 1) || typeof json.etiquetaCompu !== "string") return null
  const habia: LoQueHabia = { version: json.version, actualizado: json.actualizado, etiquetaCompu: json.etiquetaCompu }
  // Agregado 7 §4. Si vienen con otra forma, se ignoran: el conflicto sigue sirviendo
  // con los tres campos de siempre, y no se le muestra al docente un nombre inventado.
  if (typeof json.nombre === "string" && json.nombre.length > 0) habia.nombre = json.nombre
  if (typeof json.resumen === "string") habia.resumen = json.resumen
  return habia
}

// ── listar ──────────────────────────────────────────────────────────────────

function deItemDeLista(x: unknown): ProyectoEnLista | null {
  if (!esObjeto(x)) return null
  if (!esIdDeProyecto(x.id)) return null
  if (typeof x.nombre !== "string" || x.nombre.length < 1) return null
  if (!esEntero(x.version, 1) || !esEntero(x.actualizado, 1)) return null
  if (typeof x.etiquetaCompu !== "string" || typeof x.irEsquema !== "string" || typeof x.tieneImagen !== "boolean") return null
  return {
    id: x.id,
    nombre: x.nombre,
    version: x.version,
    actualizado: x.actualizado,
    etiquetaCompu: x.etiquetaCompu,
    irEsquema: x.irEsquema,
    tieneImagen: x.tieneImagen,
  }
}

/**
 * Lista los proyectos activos del docente, el más nuevo primero. Sin el circuito.
 *
 * Es estricta: si UN solo renglón no tiene la forma del contrato, la lista entera
 * es `respuesta-invalida`. Mostrar los que sí se entendieron dejaría al docente
 * creyendo que el que falta no existe.
 */
export async function listarProyectos(deps: DependenciasConSesion): Promise<ResultadoListar> {
  const res = await pedir(deps, "GET", "/proyectos")
  if (res.tipo === "falla") return res.falla
  const r = res.respuesta
  if (r.status !== 200) return fallaComun(r)
  if (!esObjeto(r.json) || !Array.isArray(r.json.proyectos) || !esEntero(r.json.tope, 1)) {
    return { estado: "respuesta-invalida", detalle: "la lista de proyectos no tiene la forma esperada" }
  }
  const proyectos: ProyectoEnLista[] = []
  const vistos = new Set<string>()
  for (const crudo of r.json.proyectos) {
    const item = deItemDeLista(crudo)
    if (!item) return { estado: "respuesta-invalida", detalle: "un proyecto de la lista no tiene la forma esperada" }
    if (vistos.has(item.id)) return { estado: "respuesta-invalida", detalle: "la lista trae dos veces el mismo proyecto" }
    vistos.add(item.id)
    proyectos.push(item)
  }
  return { estado: "ok", proyectos, tope: r.json.tope }
}

// ── leer ────────────────────────────────────────────────────────────────────

/**
 * Lee un proyecto entero, con su circuito.
 *
 * Que no exista es `sin-proyecto` SÓLO si la plataforma lo dice con su código. Un
 * 404 pelado —una URL mal armada, un proxy— es un error: tomarlo por «no existe»
 * invitaría a crear encima de lo que sí hay.
 *
 * Comprueba que el id que vuelve sea el que se pidió: abrir el circuito de otro
 * proyecto creyendo que es éste lo pisaría en el próximo guardado.
 */
export async function leerProyecto(deps: DependenciasConSesion, id: string): Promise<ResultadoLeer> {
  if (!esIdDeProyecto(id)) return malArmado("el id del proyecto no tiene la forma del contrato")
  const res = await pedir(deps, "GET", `/proyectos/${id}`)
  if (res.tipo === "falla") return res.falla
  const r = res.respuesta
  if (r.status === 404 && r.codigo === "sin-proyecto") return { estado: "sin-proyecto" }
  if (r.status === 410 && r.codigo === "en-papelera") return enPapelera(r.json)
  if (r.status !== 200) return fallaComun(r)

  const json = r.json
  if (!esObjeto(json)) return { estado: "respuesta-invalida", detalle: "la respuesta no es un objeto" }
  if (json.esquema !== ESQUEMA) {
    if (typeof json.esquema === "number") return { estado: "esquema-desconocido", esquema: String(json.esquema) }
    return { estado: "respuesta-invalida", detalle: "falta el esquema" }
  }
  if (json.id !== id) return { estado: "respuesta-invalida", detalle: "la plataforma devolvió otro proyecto" }
  if (typeof json.nombre !== "string" || json.nombre.length < 1) return { estado: "respuesta-invalida", detalle: "falta el nombre" }
  if (typeof json.irJson !== "string") return { estado: "respuesta-invalida", detalle: "falta el circuito" }
  if (typeof json.resumen !== "string") return { estado: "respuesta-invalida", detalle: "falta el resumen" }
  if (!esEntero(json.version, 1)) return { estado: "respuesta-invalida", detalle: "falta la versión" }
  if (!esEntero(json.actualizado, 1)) return { estado: "respuesta-invalida", detalle: "falta la fecha" }
  if (typeof json.etiquetaCompu !== "string") return { estado: "respuesta-invalida", detalle: "falta la compu" }
  return {
    estado: "ok",
    proyecto: {
      id,
      nombre: json.nombre,
      irJson: json.irJson,
      resumen: json.resumen,
      version: json.version,
      actualizado: json.actualizado,
      etiquetaCompu: json.etiquetaCompu,
    },
  }
}

// ── historial de versiones (agregado 7) ─────────────────────────────────────

/** Tope de la forma de `{n}` en la ruta (agregado 7 §3): de 1 a 999 999 999. */
export const MAX_NUMERO_DE_VERSION = 999_999_999

function deVersionEnLista(x: unknown): VersionEnLista | null {
  if (!esObjeto(x)) return null
  if (!esEntero(x.version, 1) || x.version > MAX_NUMERO_DE_VERSION || !esEntero(x.actualizado, 1)) return null
  if (typeof x.etiquetaCompu !== "string" || typeof x.resumen !== "string") return null
  return { version: x.version, actualizado: x.actualizado, etiquetaCompu: x.etiquetaCompu, resumen: x.resumen }
}

/**
 * Lista las versiones ANTERIORES de un proyecto, la más nueva primero. No incluye la
 * actual (agregado 7 §3). Vacía si todavía no hay historial.
 *
 * Estricta, como la lista de proyectos: si un renglón no tiene la forma del contrato,
 * o el orden no es de la más nueva a la más vieja sin repetir, la lista entera es
 * `respuesta-invalida`. Elegir «a cuál vuelvo» sobre una lista que no se entendió
 * entera podría llevar al docente a la versión equivocada.
 */
export async function listarVersiones(deps: DependenciasConSesion, id: string): Promise<ResultadoVersiones> {
  if (!esIdDeProyecto(id)) return malArmado("el id del proyecto no tiene la forma del contrato")
  const res = await pedir(deps, "GET", `/proyectos/${id}/versiones`)
  if (res.tipo === "falla") return res.falla
  const r = res.respuesta
  if (r.status === 404 && r.codigo === "sin-proyecto") return { estado: "sin-proyecto" }
  if (r.status === 410 && r.codigo === "en-papelera") return enPapelera(r.json)
  if (r.status !== 200) return fallaComun(r)
  if (!esObjeto(r.json) || !Array.isArray(r.json.versiones) || !esEntero(r.json.tope, 1)) {
    return { estado: "respuesta-invalida", detalle: "la lista de versiones no tiene la forma esperada" }
  }
  const versiones: VersionEnLista[] = []
  for (const crudo of r.json.versiones) {
    const v = deVersionEnLista(crudo)
    if (!v) return { estado: "respuesta-invalida", detalle: "una versión de la lista no tiene la forma esperada" }
    const anterior = versiones[versiones.length - 1]
    if (anterior && v.version >= anterior.version) {
      return { estado: "respuesta-invalida", detalle: "las versiones no vienen de la más nueva a la más vieja" }
    }
    versiones.push(v)
  }
  return { estado: "ok", versiones, tope: r.json.tope }
}

/**
 * Lee una versión anterior entera, con su circuito.
 *
 * `sin-version` SÓLO si la plataforma lo dice con su código: la versión rotó, es
 * anterior al historial, o es la actual (la actual se lee con `leerProyecto`). Y,
 * como en `leerProyecto`, se comprueba que vuelva el proyecto y la versión que se
 * pidieron: volver a otra versión creyendo que es ésta pisaría la cuenta con algo que
 * el docente no eligió.
 */
export async function leerVersion(deps: DependenciasConSesion, id: string, n: number): Promise<ResultadoLeerVersion> {
  if (!esIdDeProyecto(id)) return malArmado("el id del proyecto no tiene la forma del contrato")
  if (!esEntero(n, 1) || n > MAX_NUMERO_DE_VERSION) return malArmado("el número de versión no tiene la forma del contrato")
  const res = await pedir(deps, "GET", `/proyectos/${id}/versiones/${n}`)
  if (res.tipo === "falla") return res.falla
  const r = res.respuesta
  if (r.status === 404 && r.codigo === "sin-version") return { estado: "sin-version" }
  if (r.status === 404 && r.codigo === "sin-proyecto") return { estado: "sin-proyecto" }
  if (r.status === 410 && r.codigo === "en-papelera") return enPapelera(r.json)
  if (r.status !== 200) return fallaComun(r)

  const json = r.json
  if (!esObjeto(json)) return { estado: "respuesta-invalida", detalle: "la respuesta no es un objeto" }
  if (json.esquema !== ESQUEMA) {
    if (typeof json.esquema === "number") return { estado: "esquema-desconocido", esquema: String(json.esquema) }
    return { estado: "respuesta-invalida", detalle: "falta el esquema" }
  }
  if (json.id !== id) return { estado: "respuesta-invalida", detalle: "la plataforma devolvió otro proyecto" }
  if (json.version !== n) return { estado: "respuesta-invalida", detalle: "la plataforma devolvió otra versión" }
  if (typeof json.irJson !== "string") return { estado: "respuesta-invalida", detalle: "falta el circuito" }
  if (typeof json.irEsquema !== "string") return { estado: "respuesta-invalida", detalle: "falta el esquema del circuito" }
  if (typeof json.resumen !== "string") return { estado: "respuesta-invalida", detalle: "falta el resumen" }
  if (!esEntero(json.actualizado, 1)) return { estado: "respuesta-invalida", detalle: "falta la fecha" }
  if (typeof json.etiquetaCompu !== "string") return { estado: "respuesta-invalida", detalle: "falta la compu" }
  return {
    estado: "ok",
    version: {
      id,
      version: n,
      irJson: json.irJson,
      irEsquema: json.irEsquema,
      resumen: json.resumen,
      actualizado: json.actualizado,
      etiquetaCompu: json.etiquetaCompu,
    },
  }
}

// ── guardar ─────────────────────────────────────────────────────────────────

interface CuerpoGuardar {
  esquema: number
  irJson: string
  resumen: string
  versionAnterior: number
  nombre?: string
}

/** El `PUT` y la lectura de su respuesta. Lo comparten el crear y el volver a guardar. */
async function ponerProyecto(deps: DependenciasConSesion, id: string, cuerpo: CuerpoGuardar): Promise<ResultadoGuardar> {
  const res = await pedir(deps, "PUT", `/proyectos/${id}`, cuerpo)
  if (res.tipo === "falla") return res.falla
  const r = res.respuesta
  const json = esObjeto(r.json) ? r.json : {}

  if (r.status === 404 && r.codigo === "sin-proyecto") return { estado: "sin-proyecto" }
  if (r.status === 410 && r.codigo === "en-papelera") return enPapelera(r.json)
  if (r.status === 409 && r.codigo === "conflicto") {
    const habia = loQueHabia(json)
    // Un conflicto que no dice contra qué no sirve para mostrárselo al docente.
    if (!habia) return { estado: "respuesta-invalida", detalle: "la plataforma avisó un conflicto sin decir qué había" }
    return { estado: "conflicto", ...habia }
  }
  if (r.status === 422 && r.codigo === "no-cabe" && typeof json.campo === "string" && CAMPOS.includes(json.campo)) {
    return { estado: "no-cabe", campo: json.campo as Campo }
  }
  if (r.status === 422 && r.codigo === "tope" && json.de === "proyectos" && esEntero(json.max, 1)) {
    return { estado: "tope-de-proyectos", max: json.max }
  }
  if (r.status !== 200) return fallaComun(r)

  // Un 200 solo no alcanza. La versión que vuelve es la base de la próxima
  // escritura; si no es la anterior + 1, decir «guardado» sería afirmar algo que
  // no se comprobó.
  if (json.version !== cuerpo.versionAnterior + 1) {
    return { estado: "respuesta-invalida", detalle: "la plataforma no confirmó la versión nueva" }
  }
  return { estado: "guardado", version: cuerpo.versionAnterior + 1 }
}

/** Lo que se revisa igual al crear y al volver a guardar. Devuelve el resumen que va a viajar. */
function revisarCircuitoYResumen(irJson: string, resumen: string): { resumen: string } | { estado: "no-cabe"; campo: Campo } | PedidoMalArmado {
  const circuito = revisarIrJson(irJson)
  if (circuito === "invalido") return malArmado("el circuito no es un JSON con la forma que acepta la plataforma")
  if (circuito === "no-cabe") return { estado: "no-cabe", campo: "irJson" }
  const listo = prepararResumen(resumen)
  if (listo === null) return { estado: "no-cabe", campo: "resumen" }
  return { resumen: listo }
}

/**
 * Vuelve a guardar el circuito de un proyecto que ya existe, sobre la versión que se leyó.
 *
 * `versionAnterior` es la versión de la última lectura o del último guardado, y
 * tiene que ser 1 o más: para crear está `crearProyecto`. No lleva nombre: el
 * nombre se cambia con `renombrarProyecto` (§3).
 *
 * Si otra compu guardó antes, devuelve `conflicto` con lo que había y NO reintenta
 * solo: quien llama se lo muestra al docente y él elige (§5, obligación 4).
 *
 * EL REINTENTO (agregado 3 del contrato, obligación 12). Si un guardado entra y su
 * respuesta se pierde, el intento siguiente sale sobre la misma versión y la
 * plataforma contesta `conflicto` con exactamente una versión más. Eso es
 * indistinguible, desde afuera, de que otra compu haya guardado en el medio. Por
 * eso, en ese caso y sólo en ese, se vuelve a leer: si el circuito y el resumen
 * que hay en la cuenta son los que se mandaron, es `ya-guardado`. Si son otros, es
 * un conflicto de verdad. Si no se pudo releer, `sin-comprobar`.
 * Lo encontraron por separado las dos mitades de la auditoría del 1/12/2026: sin
 * esto el bot le mostraba al docente un conflicto contra sí mismo y le ofrecía
 * pisar o duplicar su propio trabajo.
 */
export async function guardarProyecto(
  deps: DependenciasConSesion,
  id: string,
  datos: { irJson: string; resumen: string; versionAnterior: number },
): Promise<ResultadoGuardar> {
  if (!esIdDeProyecto(id)) return malArmado("el id del proyecto no tiene la forma del contrato")
  if (!esEntero(datos.versionAnterior, 1)) return malArmado("para volver a guardar hace falta la versión que se leyó (1 o más)")
  const revisado = revisarCircuitoYResumen(datos.irJson, datos.resumen)
  if ("estado" in revisado) return revisado
  // Campo por campo: lo que viaje de más lo rechaza el servidor.
  const puesto = await ponerProyecto(deps, id, {
    esquema: ESQUEMA,
    irJson: datos.irJson,
    resumen: revisado.resumen,
    versionAnterior: datos.versionAnterior,
  })
  if (puesto.estado !== "conflicto" || puesto.version !== datos.versionAnterior + 1) return puesto

  const leido = await leerProyecto(deps, id)
  if (leido.estado !== "ok") return { estado: "sin-comprobar", porque: leido.estado }
  const p = leido.proyecto
  if (p.version === puesto.version && p.irJson === datos.irJson && p.resumen === revisado.resumen) {
    return { estado: "ya-guardado", version: p.version, nombre: p.nombre }
  }
  // No es lo que se mandó: otra compu guardó. Se informa lo que hay AHORA, que es lo que se releyó.
  return { estado: "conflicto", version: p.version, actualizado: p.actualizado, etiquetaCompu: p.etiquetaCompu, nombre: p.nombre, resumen: p.resumen }
}

/**
 * Crea un proyecto nuevo en la cuenta, con el id que generó el bot.
 *
 * EL REINTENTO (§5, obligación 2). Si la respuesta de un crear se pierde, quien
 * llama vuelve a llamar con el MISMO id. Ese segundo pedido encuentra el proyecto
 * ya creado y el servidor contesta `conflicto`. Eso solo no dice si lo que quedó
 * guardado es lo que se mandó. Por eso, ante un conflicto en la versión 1, acá se
 * vuelve a leer el proyecto y se compara: sólo si el circuito y el resumen son
 * exactamente los que se mandaron, y la versión sigue siendo la 1, se informa
 * `guardado`, con `comprobado: "relectura"`. Si son otros, es `conflicto`. Si no
 * se pudo volver a leer, es `sin-comprobar`: ni «guardado» ni «no guardado».
 *
 * EL NOMBRE NO SE COMPARA, SE INFORMA. Entre el pedido que se perdió y la
 * relectura el docente pudo cambiarle el nombre desde la web, y renombrar no
 * cambia la versión. El circuito quedó guardado igual: decir «no es lo que mandé»
 * sería falso. Por eso `nombre` es siempre el que tiene el proyecto en la
 * plataforma, que puede no ser el que se mandó; quien llama le dice ése al docente.
 * (Lo avisó la sesión de la plataforma al revisar este lado, el 1/12/2026.)
 *
 * Un conflicto en una versión mayor que 1 no puede ser este crear (el crear deja
 * la versión en 1): es otro proyecto con el mismo id que ya se volvió a guardar.
 */
export async function crearProyecto(
  deps: DependenciasConSesion,
  id: string,
  datos: { nombre: string; irJson: string; resumen: string },
): Promise<ResultadoCrear> {
  if (!esIdDeProyecto(id)) return malArmado("el id del proyecto no tiene la forma del contrato")
  const nombre = prepararNombre(datos.nombre)
  if (nombre === null) return { estado: "no-cabe", campo: "nombre" }
  const revisado = revisarCircuitoYResumen(datos.irJson, datos.resumen)
  if ("estado" in revisado) return revisado
  const resumen = revisado.resumen

  const puesto = await ponerProyecto(deps, id, { esquema: ESQUEMA, irJson: datos.irJson, resumen, versionAnterior: 0, nombre })
  if (puesto.estado === "guardado") return { estado: "guardado", version: 1, nombre, resumen, comprobado: "respuesta" }
  // Al crear no existe «ya no existe»: un `sin-proyecto` acá es una respuesta que no corresponde.
  if (puesto.estado === "sin-proyecto") {
    return { estado: "respuesta-invalida", detalle: "la plataforma dijo que el proyecto no existe al crearlo" }
  }
  // `ya-guardado` y `sin-comprobar` no salen de `ponerProyecto`: son del volver a guardar.
  if (puesto.estado === "ya-guardado" || puesto.estado === "sin-comprobar") {
    return { estado: "respuesta-invalida", detalle: "resultado que no corresponde a un crear" }
  }
  if (puesto.estado !== "conflicto" || puesto.version !== 1) return puesto

  const leido = await leerProyecto(deps, id)
  if (leido.estado !== "ok") {
    return { estado: "sin-comprobar", porque: leido.estado }
  }
  const p = leido.proyecto
  if (p.version === 1 && p.irJson === datos.irJson && p.resumen === resumen) {
    return { estado: "guardado", version: 1, nombre: p.nombre, resumen, comprobado: "relectura" }
  }
  return { estado: "conflicto", version: p.version, actualizado: p.actualizado, etiquetaCompu: p.etiquetaCompu, nombre: p.nombre, resumen: p.resumen }
}

// ── renombrar ───────────────────────────────────────────────────────────────

/**
 * Cambia el nombre de un proyecto. No cambia su versión ni la fecha del circuito (§3.5).
 *
 * Sólo hay `renombrado` si la plataforma devolvió el mismo nombre que se mandó: si
 * devolviera otro, el bot diría un nombre y la web mostraría otro.
 */
export async function renombrarProyecto(deps: DependenciasConSesion, id: string, nombreCrudo: string): Promise<ResultadoRenombrar> {
  if (!esIdDeProyecto(id)) return malArmado("el id del proyecto no tiene la forma del contrato")
  const nombre = prepararNombre(nombreCrudo)
  if (nombre === null) return { estado: "no-cabe", campo: "nombre" }

  const res = await pedir(deps, "PUT", `/proyectos/${id}/nombre`, { nombre })
  if (res.tipo === "falla") return res.falla
  const r = res.respuesta
  const json = esObjeto(r.json) ? r.json : {}
  if (r.status === 404 && r.codigo === "sin-proyecto") return { estado: "sin-proyecto" }
  if (r.status === 410 && r.codigo === "en-papelera") return enPapelera(r.json)
  if (r.status === 422 && r.codigo === "no-cabe" && json.campo === "nombre") return { estado: "no-cabe", campo: "nombre" }
  if (r.status !== 200) return fallaComun(r)
  if (json.nombre !== nombre) return { estado: "respuesta-invalida", detalle: "la plataforma no confirmó el nombre nuevo" }
  return { estado: "renombrado", nombre }
}

// ── papelera ────────────────────────────────────────────────────────────────

/**
 * Manda un proyecto a la papelera. NO lo borra: queda 30 días y se recupera desde
 * la web (§5, obligación 6). Quien llama nunca dice «lo borré».
 *
 * Es idempotente: sobre un proyecto que ya está en la papelera devuelve lo mismo,
 * con la fecha que ya tenía (§3). Con la papelera llena no pasa nada: el proyecto
 * sigue activo y el docente tiene que vaciarla desde la web (D-19).
 */
export async function mandarAPapelera(deps: DependenciasConSesion, id: string): Promise<ResultadoPapelera> {
  if (!esIdDeProyecto(id)) return malArmado("el id del proyecto no tiene la forma del contrato")
  const res = await pedir(deps, "DELETE", `/proyectos/${id}`)
  if (res.tipo === "falla") return res.falla
  const r = res.respuesta
  const json = esObjeto(r.json) ? r.json : {}
  if (r.status === 404 && r.codigo === "sin-proyecto") return { estado: "sin-proyecto" }
  if (r.status === 410 && r.codigo === "en-papelera") return { estado: "ya-no-esta", recuperable: enPapelera(r.json).recuperable }
  if (r.status === 422 && r.codigo === "tope" && json.de === "papelera" && esEntero(json.max, 1)) {
    return { estado: "papelera-llena", max: json.max }
  }
  if (r.status !== 200) return fallaComun(r)
  if (json.enPapelera !== true || !esEntero(json.purgarEn, 1)) {
    return { estado: "respuesta-invalida", detalle: "la plataforma no confirmó que quedó en la papelera" }
  }
  return { estado: "en-papelera", purgarEn: json.purgarEn }
}
