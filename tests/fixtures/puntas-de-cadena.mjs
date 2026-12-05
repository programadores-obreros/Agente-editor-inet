// Rama de integración para la prueba en placa (catálogo 2.13.0, 2026-12-05). Las dos cadenas de
// piezas (la de la llave y la analógica) numeraron cada una su 2.11.0 y su 2.12.0, y sus tests
// reconstruían su `anterior` quitando de los datos lo que la versión había sumado. Con la 2.13.0
// `anterior` es la 2.5.0 de main y esa cuenta ya no vuelve atrás (ver `catalogo-fijado.mjs`). Esto
// es la misma cuenta, ahora en dos pasos: primero se le quita a la 2.13.0 lo que dice
// `CATALOGO_FIJADO.puntasDeCadena` para volver a la punta de UNA cadena, y desde ahí lo que cada
// test quitaba antes. Una sola definición para todos los tests de las dos cadenas.

import { join } from "node:path"
import { REPO } from "../phase2-helpers.mjs"
import { CATALOGO_FIJADO } from "./catalogo-fijado.mjs"

const { proyeccionSemanticaCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { canonicalizar } = await import(join(REPO, "opencode/nucleo/canonico.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))

/** Hash de los datos del catálogo activo sin esas piezas, esas restricciones de pin y esas claves
 * de la proyección semántica (registros que entran al hash). Sin nada que quitar, es el activo. */
export function hashDelCatalogoSin({ componentes = [], restricciones = [], registros = [] } = {}) {
  const placas = PLACAS_CATALOGO_MINIMO.map((p) => ({ ...p, pines: p.pines.map((pin) => ({ ...pin, restricciones: pin.restricciones.filter((r) => !restricciones.includes(r)) })) }))
  const proyeccion = proyeccionSemanticaCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: COMPONENTES_CATALOGO_MINIMO.filter((c) => !componentes.includes(c.id)), placas, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } })
  for (const r of registros) delete proyeccion[r]
  return sha256Hex(canonicalizar(proyeccion))
}

/** Hash de la punta de la cadena `cadena` («llave» o «analogica»), y además sin lo que diga `ademas`. */
export function hashDeLaPunta(cadena, ademas = {}) {
  const punta = CATALOGO_FIJADO.puntasDeCadena[cadena]
  if (!punta) throw new Error(`no hay punta de cadena «${cadena}»`)
  const { quitar } = punta
  return hashDelCatalogoSin({
    componentes: [...quitar.componentes, ...(ademas.componentes ?? [])],
    restricciones: [...quitar.restricciones, ...(ademas.restricciones ?? [])],
    registros: [...quitar.registros, ...(ademas.registros ?? [])],
  })
}
