// Proyecto en cuenta — lo que esta compu recuerda sobre el proyecto que guardó en la cuenta.
//
// PARA QUÉ ESTÁ. El proyecto de trabajo de una carpeta es un solo archivo
// (`.tecnia-vista-fisica/activo.json`) que no sabe nada de la cuenta. Para volver a
// guardarlo sin crear otro proyecto hace falta acordarse de tres cosas: en qué
// proyecto de la cuenta se guardó, sobre qué versión, y cómo era el circuito en ese
// momento (contrato del gestor de proyectos, §5, obligación 8). Eso es este archivo,
// que vive al lado del proyecto: `.tecnia-vista-fisica/.proyecto-en-cuenta.json`.
//
// DOS COSAS DISTINTAS SE ANOTAN ACÁ:
//
// - `guardado`: el proyecto de la cuenta del que salió (o al que fue) el circuito de
//   esta carpeta. Se escribe DESPUÉS de que la plataforma confirmó.
//
// - `pendiente`: un crear que se mandó y todavía no se sabe cómo terminó. Se
//   escribe ANTES de mandar. Si la respuesta se pierde, el próximo intento usa el
//   MISMO id y la plataforma no crea un segundo proyecto: ése es todo el sentido de
//   que el id lo genere el bot (§3 y §5, obligación 2).
//
// LA HUELLA es el sha256 del texto del circuito tal como viajó. Sirve para una sola
// pregunta: «¿el circuito de esta carpeta es el mismo que guardé?». No se usa para
// nada de seguridad.
//
// LA DIRECCIÓN (`base`) se anota con cada dato. Un proyecto guardado contra el
// emulador no es un proyecto de la plataforma real: si la dirección cambia, lo
// anotado no se usa.
//
// LA CUENTA también se anota (`cuenta`), y por la misma razón. Este archivo viaja
// adentro de la carpeta del proyecto: si un docente le pasa la carpeta a un colega
// en un pendrive, o en la misma compu se vincula otra cuenta, lo anotado habla de
// un proyecto que en ESA cuenta no existe. La auditoría del 1/12/2026 encontró que
// sin este dato el bot le contestaba al colega «no cambió, no hizo falta guardar»
// sin mandar ningún pedido. No se guarda el email: se guarda una huella del email
// con la dirección, para que la carpeta no ande llevando el correo de nadie.
//
// QUÉ NO HACE: no le habla a la plataforma y no lee el circuito. Sólo este archivo.

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { esIdDeProyecto } from "./proyectos-remotos.ts"

const ARCHIVO = ".proyecto-en-cuenta.json"
const ESQUEMA = 1

export interface Guardado {
  /** La dirección de la API contra la que se guardó. */
  base: string
  /** De qué cuenta es: `huellaDeCuenta(base, email)`. */
  cuenta: string
  proyectoId: string
  /** La versión que confirmó la plataforma la última vez. Es la base del próximo guardado. */
  version: number
  /** El nombre que tenía en la plataforma la última vez que este lado lo supo. */
  nombre: string
  /** La huella del circuito de ESTA CARPETA en el momento en que coincidía con la cuenta. */
  huella: string
  /**
   * La huella del texto tal como está EN LA CUENTA, sólo cuando no es la misma que
   * `huella`. Pasa al abrir un proyecto guardado: el motor lo deja en disco con otro
   * número de revisión, así que el texto de la carpeta y el de la cuenta son el mismo
   * circuito con dos textos distintos. Sin este dato, «¿la cuenta sigue teniendo lo
   * que yo abrí?» no se podría contestar.
   */
  huellaEnCuenta?: string
}

export interface Pendiente {
  base: string
  cuenta: string
  proyectoId: string
  nombre: string
  huella: string
  /** Cuándo se anotó, en milisegundos. Un pendiente viejo no se reintenta a ciegas: ver `gestor-proyectos.ts`. */
  creado: number
}

export interface Anotado {
  guardado?: Guardado
  pendiente?: Pendiente
}

export type ResultadoLeerAnotado = ({ estado: "ok" } & Anotado) | { estado: "ilegible"; ruta: string }
export type ResultadoAnotar = { estado: "anotado" } | { estado: "no-pude-anotar"; ruta: string }

export function rutaDeLoAnotado(dirDatos: string): string {
  return join(dirDatos, ARCHIVO)
}

/** La huella de un circuito: sha256 del texto, en hexadecimal. */
export function huellaDe(irJson: string): string {
  return createHash("sha256").update(irJson, "utf8").digest("hex")
}

/**
 * La huella de una cuenta en una dirección de la plataforma. El email se compara
 * sin mayúsculas ni espacios de las puntas, que es como lo trata la plataforma.
 */
export function huellaDeCuenta(base: string, email: string): string {
  return createHash("sha256").update(`${base}\n${email.trim().toLowerCase()}`, "utf8").digest("hex")
}

function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x)
}

const HUELLA = /^[0-9a-f]{64}$/

/** Lo que tienen en común un guardado y un pendiente. */
function comoBase(x: unknown): Omit<Pendiente, "creado"> | null {
  if (!esObjeto(x)) return null
  if (typeof x.base !== "string" || !x.base || !esIdDeProyecto(x.proyectoId)) return null
  if (typeof x.cuenta !== "string" || !HUELLA.test(x.cuenta)) return null
  if (typeof x.nombre !== "string" || !x.nombre || typeof x.huella !== "string" || !HUELLA.test(x.huella)) return null
  return { base: x.base, cuenta: x.cuenta, proyectoId: x.proyectoId, nombre: x.nombre, huella: x.huella }
}

function comoPendiente(x: unknown): Pendiente | null {
  const p = comoBase(x)
  if (!p || !esObjeto(x)) return null
  if (typeof x.creado !== "number" || !Number.isSafeInteger(x.creado) || x.creado < 0) return null
  return { ...p, creado: x.creado }
}

function comoGuardado(x: unknown): Guardado | null {
  const p = comoBase(x)
  if (!p || !esObjeto(x)) return null
  if (typeof x.version !== "number" || !Number.isSafeInteger(x.version) || x.version < 1) return null
  if (x.huellaEnCuenta === undefined) return { ...p, version: x.version }
  if (typeof x.huellaEnCuenta !== "string" || !HUELLA.test(x.huellaEnCuenta)) return null
  return { ...p, version: x.version, huellaEnCuenta: x.huellaEnCuenta }
}

/**
 * Lee lo anotado en esta carpeta.
 *
 * Que no haya archivo es «nada anotado», y es lo normal: la mayoría de los
 * proyectos nunca se guardan en una cuenta. Un archivo que está pero no se entiende
 * es `ilegible` y NO se trata como «nada anotado»: eso llevaría a crear un proyecto
 * nuevo en la cuenta por cada guardado, sin avisar.
 */
export function leerAnotado(dirDatos: string): ResultadoLeerAnotado {
  const ruta = rutaDeLoAnotado(dirDatos)
  if (!existsSync(ruta)) return { estado: "ok" }
  try {
    const doc: unknown = JSON.parse(readFileSync(ruta, "utf8"))
    if (!esObjeto(doc) || doc.esquema !== ESQUEMA) return { estado: "ilegible", ruta }
    const anotado: Anotado = {}
    if (doc.guardado !== undefined) {
      const g = comoGuardado(doc.guardado)
      if (!g) return { estado: "ilegible", ruta }
      anotado.guardado = g
    }
    if (doc.pendiente !== undefined) {
      const p = comoPendiente(doc.pendiente)
      if (!p) return { estado: "ilegible", ruta }
      anotado.pendiente = p
    }
    return { estado: "ok", ...anotado }
  } catch {
    return { estado: "ilegible", ruta }
  }
}

/**
 * Deja anotado exactamente lo que se le pasa, reemplazando lo que había.
 *
 * Con nada para anotar, borra el archivo. La escritura es atómica (temporal al
 * lado y `rename`): un corte a la mitad deja el archivo viejo, no uno partido.
 */
export function anotar(dirDatos: string, anotado: Anotado): ResultadoAnotar {
  const ruta = rutaDeLoAnotado(dirDatos)
  const guardado = anotado.guardado === undefined ? undefined : comoGuardado(anotado.guardado)
  const pendiente = anotado.pendiente === undefined ? undefined : comoPendiente(anotado.pendiente)
  // Algo que no tiene la forma no se escribe: después no se podría leer.
  if (guardado === null || pendiente === null) return { estado: "no-pude-anotar", ruta }

  if (!guardado && !pendiente) {
    try {
      unlinkSync(ruta)
    } catch {
      // Puede que no existiera, o que no se pudiera borrar: lo decide la relectura.
    }
    return existsSync(ruta) ? { estado: "no-pude-anotar", ruta } : { estado: "anotado" }
  }

  const temp = `${ruta}.${process.pid}.tmp`
  const doc: Record<string, unknown> = { esquema: ESQUEMA }
  if (guardado) doc.guardado = guardado
  if (pendiente) doc.pendiente = pendiente
  try {
    mkdirSync(dirDatos, { recursive: true })
    writeFileSync(temp, `${JSON.stringify(doc, null, 2)}\n`, "utf8")
    renameSync(temp, ruta)
  } catch {
    try {
      unlinkSync(temp)
    } catch {
      // El temporal no llegó a crearse o ya no está.
    }
    return { estado: "no-pude-anotar", ruta }
  }
  // No se relee, a propósito: con `node:fs` síncrono una falla ya tiró y cayó en el
  // `catch`. Es la misma decisión, con su historia, que `guardarSesionLocal`.
  return { estado: "anotado" }
}
