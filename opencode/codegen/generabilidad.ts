// Generabilidad: qué placas, componentes, capacidades y acciones llegan HOY a un programa
// compilable por el camino canónico. Es una consulta de sólo lectura, para que el agente
// planifique antes de armar el proyecto.
//
// No es conocimiento nuevo ni una tabla aparte: compone, para cada placa y tipo del catálogo,
// los MISMOS pasos del gate de `generarPrograma` (`programa.ts`):
//   - paso 2: `admitirPlaca` y `admisionDeTipoEnPlaca` (la autoridad es `conocimiento/admision.ts`);
//   - paso 3: `resolverLectura` (protocolo declarado en Component Knowledge → registro de backends
//     de `protocolos.ts`, o topología) y `resolverEscritura` (complemento declarado + topología).
// Si cambia una revisión eléctrica, una lectura declarada o un backend, esto cambia solo.
//
// Es GUÍA, nunca autorización: el Project Engine, la admisión y `generarPrograma` vuelven a
// validar todo y siguen fallando cerrado. Lo que esto no mira (pines concretos, readiness del
// proyecto, Multi-Rule Safety) lo decide el gate final.
//
// Puro: sin I/O ni reloj.

import type { ComponentKnowledge } from "../conocimiento/conocimiento.ts"
import { admitirPlaca, REVISIONES_DEL_ANEXO, type RevisionesElectricas } from "../conocimiento/admision.ts"
import type { BackendDeProtocolo } from "./protocolos.ts"
import { BACKENDS_DE_PROTOCOLO } from "./protocolos.ts"
import type { BackendDeEscritura } from "./escrituras.ts"
import type { BackendDeConversor } from "./conversores.ts"
import { admisionDeTipoEnPlaca, resolverConversor, resolverEscritura, resolverLectura, type CodigoErrorCodegen } from "./programa.ts"

export interface OpcionesGenerabilidad {
  /** Revisiones eléctricas a consultar; por defecto, el anexo (las mismas que usa `generarPrograma`). */
  readonly revisiones?: RevisionesElectricas
  /** Backends de lectura por protocolo; por defecto, los de `protocolos.ts`. */
  readonly protocolos?: Readonly<Record<string, BackendDeProtocolo>>
  /** Backends de escritura por protocolo; por defecto, los de `escrituras.ts`. */
  readonly escrituras?: Readonly<Record<string, readonly BackendDeEscritura[]>>
  /** Backends de lectura analógica por conversor; por defecto, los de `conversores.ts`. */
  readonly conversores?: readonly BackendDeConversor[]
}

export interface PlacaGenerable {
  readonly placa: string
  /** Admisión oficial de la placa (paso 2 del gate). */
  readonly admitida: boolean
  readonly problemas: readonly string[]
}

export interface AdmisionEnPlaca {
  readonly placa: string
  /** El tipo tiene admisión oficial Y revisión eléctrica humana para esta placa (paso 2 del gate). */
  readonly admitido: boolean
  readonly problemas: readonly string[]
}

export interface SoporteDelBackend {
  readonly soportada: boolean
  /** Si no está soportada, el mismo `CODEGEN_*` que devolvería `programa`. */
  readonly codigo: CodigoErrorCodegen | null
  readonly datos: Readonly<Record<string, unknown>> | null
}

export interface CapacidadGenerable {
  readonly capacidad: string
  /** El backend sabe leerla: `mecanismo` "protocolo" (con su `protocolo`), "nivel" (topología) o "analogica" (con el conversor de la placa). */
  readonly lectura: SoporteDelBackend & { readonly mecanismo: "protocolo" | "nivel" | "analogica" | null; readonly protocolo: string | null }
  /** Placas donde esta capacidad llega hoy a un programa compilable. */
  readonly generableEn: readonly string[]
}

export interface AccionGenerable {
  readonly accion: string
  readonly escritura: SoporteDelBackend
  /** Placas donde esta acción (y su reposo) llega hoy a un programa compilable. */
  readonly generableEn: readonly string[]
}

export interface ComponenteGenerable {
  readonly tipo: string
  readonly porPlaca: readonly AdmisionEnPlaca[]
  readonly capacidades: readonly CapacidadGenerable[]
  readonly acciones: readonly AccionGenerable[]
  /** Placas donde el tipo entra a un programa compilable: admitido en la placa y, si mide o actúa,
   * con al menos una capacidad o acción soportada por el backend. */
  readonly generableEn: readonly string[]
}

export interface Generabilidad {
  readonly placas: readonly PlacaGenerable[]
  readonly componentes: readonly ComponenteGenerable[]
}

const soportada = (): SoporteDelBackend => ({ soportada: true, codigo: null, datos: null })

export function generabilidad(conocimiento: ComponentKnowledge, opciones: OpcionesGenerabilidad = {}): Generabilidad {
  const revisiones = opciones.revisiones ?? REVISIONES_DEL_ANEXO
  const backends = opciones.protocolos ?? BACKENDS_DE_PROTOCOLO
  const catalogo = conocimiento.catalogo

  const placas: PlacaGenerable[] = catalogo.placas.map((p) => {
    const informe = admitirPlaca(conocimiento, p.id, revisiones)
    return { placa: p.id, admitida: informe.officiallySupported, problemas: [...informe.problemas] }
  })
  const placasAdmitidas = placas.filter((p) => p.admitida).map((p) => p.placa)

  const componentes: ComponenteGenerable[] = catalogo.componentes.map((componente) => {
    const porPlaca: AdmisionEnPlaca[] = catalogo.placas.map((p) => {
      const admision = admisionDeTipoEnPlaca(conocimiento, componente.id, p.id, revisiones)
      return { placa: p.id, admitido: admision.admitido, problemas: [...admision.problemas] }
    })
    // Placas donde el tipo pasa el paso 2 entero (la placa y el tipo en esa placa).
    const admitidoEn = porPlaca.filter((a) => a.admitido && placasAdmitidas.includes(a.placa)).map((a) => a.placa)

    const capacidades: CapacidadGenerable[] = componente.capacidades.map((capacidad) => {
      const r = resolverLectura(conocimiento, componente, capacidad, backends)
      if (!r.ok) return { capacidad: capacidad.id, lectura: { soportada: false, codigo: r.falla.codigo, datos: r.falla.datos, mecanismo: null, protocolo: null }, generableEn: [] }
      if (r.valor.kind !== "analogica") return { capacidad: capacidad.id, lectura: { ...soportada(), mecanismo: r.valor.kind, protocolo: r.valor.kind === "protocolo" ? r.valor.protocolo : null }, generableEn: admitidoEn }
      // Lectura analógica (corte 2): el conversor es de cada placa, igual que el temporizador de una
      // escritura. Se resuelve PARA CADA placa donde el tipo está admitido; si en ninguna, por qué no
      // en la primera (o, sin ninguna placa admitida, sin placa).
      const contexto = { tipo: componente.id, capacidad: capacidad.id }
      // LM35: el conversor depende también de la curva (escala o tensión) y del rango (la atenuación).
      const lectura = { curva: r.valor.curva, rango: capacidad.rango }
      const porPlacaAdmitida = admitidoEn.map((id) => ({ placa: id, c: resolverConversor(conocimiento.placa(id), contexto, opciones.conversores, lectura) }))
      const generableEn = porPlacaAdmitida.filter((x) => x.c.ok).map((x) => x.placa)
      const referencia = porPlacaAdmitida.find((x) => x.c.ok)?.c ?? porPlacaAdmitida[0]?.c ?? resolverConversor(undefined, contexto, opciones.conversores, lectura)
      const soporte: SoporteDelBackend = referencia.ok ? soportada() : { soportada: false, codigo: referencia.falla.codigo, datos: referencia.falla.datos }
      return { capacidad: capacidad.id, lectura: { ...soporte, mecanismo: "analogica" as const, protocolo: null }, generableEn }
    })

    // Codegen servo: una escritura puede depender de la placa (el temporizador es de cada familia),
    // así que se resuelve PARA CADA placa donde el tipo está admitido. `escritura` cuenta si el
    // backend la sabe hacer en alguna; si en ninguna, por qué no en la primera (o, sin ninguna
    // placa admitida, sin placa: una escritura por nivel no la necesita).
    const acciones: AccionGenerable[] = (componente.acciones ?? []).map((accion) => {
      const porPlacaAdmitida = admitidoEn.map((id) => {
        const placa = conocimiento.placa(id)
        return { placa: id, r: resolverEscritura(componente, accion, placa ? { conocimiento, placa, escrituras: opciones.escrituras } : undefined) }
      })
      const generableEn = porPlacaAdmitida.filter((x) => x.r.ok).map((x) => x.placa)
      const referencia = porPlacaAdmitida.find((x) => x.r.ok)?.r ?? porPlacaAdmitida[0]?.r ?? resolverEscritura(componente, accion)
      const escritura: SoporteDelBackend = referencia.ok ? soportada() : { soportada: false, codigo: referencia.falla.codigo, datos: referencia.falla.datos }
      return { accion, escritura, generableEn }
    })

    // Un pasivo (sin capacidades ni acciones) entra si está admitido. Uno que mide o actúa, sólo
    // si el backend soporta algo de lo que hace.
    const hace = capacidades.length + acciones.length > 0
    const dondeHaceAlgo = new Set([...capacidades.flatMap((c) => c.generableEn), ...acciones.flatMap((a) => a.generableEn)])
    return { tipo: componente.id, porPlaca, capacidades, acciones, generableEn: !hace ? admitidoEn : admitidoEn.filter((id) => dondeHaceAlgo.has(id)) }
  })

  return { placas, componentes }
}
