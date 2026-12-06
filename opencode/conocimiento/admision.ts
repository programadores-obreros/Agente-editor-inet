// Admisión de componentes — Component System Foundation #1, F7 (Decision Freeze, D-13 /
// D-17 / 05-COMPONENT-ADMISSION-CONTRACT.md).
//
// Suite determinista, sin UI (D-14): para cada placa y cada tipo de componente del
// catálogo calcula flags de soporte INDEPENDIENTES (no hay un enum lineal: un tipo puede
// estar validado sin estar dibujado). `officiallySupported` se DERIVA de los flags; nunca se
// declara a mano. El único dato humano es la revisión eléctrica
// (`anexos/revision-electrica.ts`): ningún flag lo aprueba la IA ni un importador.
//
// Component Knowledge F2a: este módulo es sólo REGLAS de admisión. No contiene datos de
// piezas: la revisión eléctrica (por par componente/placa, CK-04) y el golden de pines
// Wokwi viven en anexos, y los vocabularios válidos (clases, roles, eléctricas, unidades por
// magnitud) salen de `nucleo/registros/vocabulario.ts`, la misma fuente de la que se derivan
// los tipos del catálogo.
//
// El flag `tests` del contrato es la propia suite (`tests/componentes-admision.test.mjs`)
// corriendo en `pnpm test`: no se calcula acá.
//
// Sólo lee: el catálogo (vía `ComponentKnowledge`) y los anexos. No muta nada.

import type { Cantidad, ComponenteCatalogo, LecturaAnalogica, PuntoDeCurva, PuntoEnTension, Requisito } from "../nucleo/catalogo.ts"
import { DEFINICIONES_ACCION, RIELES_DE_PULL, TIPOS_DE_REQUISITO_CON_EVALUADOR, complementoDeAccion, piezaDeBase } from "../nucleo/catalogo.ts"
import type { Placa } from "../nucleo/placas.ts"
import { AVISOS_DE_COMPONENTE, CLASES, CURVAS_ANALOGICAS, ELECTRICAS, MECANISMOS_DE_ESCRITURA, MECANISMOS_DE_LECTURA, NIVELES_LOGICOS, PROTOCOLOS_DE_ESCRITURA, PROTOCOLOS_DE_LECTURA, ROLES_DE_TERMINAL, unidadesDeMagnitud } from "../nucleo/registros/vocabulario.ts"
import { nombreWokwiDePin } from "./anexos/representacion.ts"
import { etiquetaDeEstadoObjetivo, etiquetaDePropiedad, textoDeAvisoDeComponente } from "./anexos/pedagogia-es-AR.ts"
import { PINES_VERIFICADOS_WOKWI } from "./anexos/golden-wokwi.ts"
import { REVISIONES_DE_COMPONENTE, REVISIONES_DE_PLACA, type RevisionDeComponente, type RevisionDePlaca } from "./anexos/revision-electrica.ts"
import type { ComponentKnowledge } from "./conocimiento.ts"

// ════════════════════════════════════════════════════════════════════════════════════
// Revisión eléctrica (dato en `anexos/revision-electrica.ts`)
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * Marcadores que la convención del repo reserva para una revisión NO humana. `auto` es el que
 * ya documentan la procedencia ("Revisión HUMANA (nunca 'auto')") y D-13 ("ningún flag lo
 * aprueba la IA ni un importador").
 */
const MARCADORES_DE_REVISION_NO_HUMANA: ReadonlySet<string> = new Set(["auto"])

/**
 * La ÚNICA regla de "revisor humano válido" de la admisión (post-D0, cierra L-5): un texto no
 * vacío que no sea un marcador de revisión no humana, comparado sin distinguir mayúsculas ni
 * espacios alrededor. La usan la revisión eléctrica (componente, placa, par) y la procedencia.
 * Antes la revisión eléctrica sólo miraba si existía una entrada para el id, sin leer
 * `revisadoPor`. No autentica a nadie: hace cumplir la convención declarada en los anexos.
 */
export function esRevisorHumano(revisadoPor: unknown): boolean {
  if (typeof revisadoPor !== "string") return false
  const normalizado = revisadoPor.trim().toLowerCase()
  return normalizado.length > 0 && !MARCADORES_DE_REVISION_NO_HUMANA.has(normalizado)
}

/** Revisiones eléctricas que lee la admisión. Por defecto, el anexo; inyectable en tests. */
export interface RevisionesElectricas {
  readonly componentes: readonly RevisionDeComponente[]
  readonly placas: readonly RevisionDePlaca[]
}

export const REVISIONES_DEL_ANEXO: RevisionesElectricas = Object.freeze({ componentes: REVISIONES_DE_COMPONENTE, placas: REVISIONES_DE_PLACA })

type EstadoDeRevision = "valida" | "no-humana" | "ausente"

function estadoDeRevision(candidatas: readonly { readonly revisadoPor: unknown }[]): EstadoDeRevision {
  if (candidatas.length === 0) return "ausente"
  return candidatas.some((r) => esRevisorHumano(r.revisadoPor)) ? "valida" : "no-humana"
}

function revisionDeComponente(tipo: string, revisiones: RevisionesElectricas): EstadoDeRevision {
  return estadoDeRevision(revisiones.componentes.filter((r) => r.tipo === tipo))
}

function revisionDePlaca(placa: string, revisiones: RevisionesElectricas): EstadoDeRevision {
  return estadoDeRevision(revisiones.placas.filter((r) => r.placa === placa))
}

/** El problema que se reporta para una revisión eléctrica que no es válida. */
function problemaDeRevision(estado: Exclude<EstadoDeRevision, "valida">): string {
  return estado === "ausente" ? "electrico: sin revisión eléctrica humana" : "electrico: la revisión eléctrica no es humana (revisadoPor vacío o marcador de revisión automática)"
}

/**
 * CK-04: ¿hay revisión eléctrica humana VÁLIDA de `tipo` PARA `placa`? Es un reporte: no
 * entra en los flags ni en `officiallySupported` (el flag `electrico` sigue siendo "revisado
 * para alguna placa").
 */
export function compatibilidadRevisada(tipo: string, placa: string, revisiones: RevisionesElectricas = REVISIONES_DEL_ANEXO): boolean {
  return revisiones.componentes.some((r) => r.tipo === tipo && r.placa === placa && esRevisorHumano(r.revisadoPor))
}

/**
 * Vista DERIVADA por id de las revisiones (placas y componentes), con la forma que tenía antes
 * de F2a. La fuente es el anexo; esto sólo la reexpone.
 */
export const REVISION_ELECTRICA: Readonly<Record<string, { readonly revisadoPor: string; readonly evidencia: string }>> = Object.freeze(
  Object.fromEntries([
    ...REVISIONES_DE_PLACA.map((r) => [r.placa, Object.freeze({ revisadoPor: r.revisadoPor, evidencia: r.evidencia })] as const),
    ...REVISIONES_DE_COMPONENTE.map((r) => [r.tipo, Object.freeze({ revisadoPor: r.revisadoPor, evidencia: r.evidencia })] as const),
  ]),
)

// ════════════════════════════════════════════════════════════════════════════════════
// Tipos
// ════════════════════════════════════════════════════════════════════════════════════

export type Categoria = "placa" | "pasivo" | "entrada" | "sensor" | "actuador"

export interface FlagsDeSoporte {
  readonly semantico: boolean
  readonly electrico: boolean
  readonly representacion: { readonly wokwi: boolean }
  /** `null` = no aplica (no es actuador). */
  readonly acciones: boolean | null
  readonly pedagogia: boolean
  readonly procedencia: boolean
}

export interface InformeDeAdmision {
  readonly kind: "placa" | "componente"
  readonly id: string
  readonly categoria: Categoria
  readonly flags: FlagsDeSoporte
  readonly officiallySupported: boolean
  /** Por qué falla cada flag (vacío si todo pasa). Texto de ingeniería, no pedagógico. */
  readonly problemas: readonly string[]
}

const ID_ESTABLE = /^[a-z0-9]+(-[a-z0-9]+)*$/
const CLASES_VALIDAS: ReadonlySet<string> = new Set(CLASES)
const ROLES_VALIDOS: ReadonlySet<string> = new Set(ROLES_DE_TERMINAL)
const ELECTRICAS_VALIDAS: ReadonlySet<string> = new Set(ELECTRICAS)

function esCantidadValida(c: unknown): boolean {
  if (typeof c !== "object" || c === null) return false
  const { valor, unidad, magnitud } = c as { valor?: unknown; unidad?: unknown; magnitud?: unknown }
  return typeof valor === "number" && Number.isFinite(valor) && typeof magnitud === "string" && unidadesDeMagnitud(magnitud).includes(unidad as string)
}

function derivar(flags: FlagsDeSoporte): boolean {
  return flags.semantico && flags.electrico && flags.representacion.wokwi && flags.pedagogia && flags.procedencia && flags.acciones !== false
}

function chequearProcedencia(conocimiento: ComponentKnowledge, assetId: string | undefined, problemas: string[]): boolean {
  if (assetId === undefined) return false // sin representación no hay asset que registrar
  const registro = conocimiento.procedencia(assetId)
  if (!registro) {
    problemas.push(`procedencia: el asset "${assetId}" no tiene registro`)
    return false
  }
  const completo =
    registro.fuente.nombre.length > 0 &&
    registro.fuente.version.length > 0 &&
    /^[0-9a-f]{64}$/.test(registro.fuente.sha256) &&
    registro.licencia.spdx.length > 0 &&
    esRevisorHumano(registro.revisadoPor)
  if (!completo) problemas.push(`procedencia: el registro de "${assetId}" está incompleto`)
  return completo
}

// ════════════════════════════════════════════════════════════════════════════════════
// Componentes
// ════════════════════════════════════════════════════════════════════════════════════

/** Llave con transistor (L3): los terminales de `pieza` con rol `rol`. */
function terminalesConRol(pieza: ComponenteCatalogo, rol: string): ComponenteCatalogo["terminales"] {
  return pieza.terminales.filter((t) => t.rol === rol)
}

/**
 * Llave con transistor (L3): una llave o un diodo a medio declarar no se dan por buenos. Reglas 1 y 2
 * de DISENO-LLAVE-TRANSISTOR.md §1.4. Por dato y por rol: nunca nombra una pieza.
 */
function chequearRequisitoDeLlave(conocimiento: ComponentKnowledge, componente: ComponenteCatalogo, requisito: Requisito, problemas: string[]): boolean {
  let ok = true
  const falla = (texto: string) => {
    problemas.push(`electrico: el requisito "${requisito.tipo}" ${texto}`)
    ok = false
  }
  const tipoPieza = requisito.spec.tipoComponente
  const pieza = typeof tipoPieza === "string" ? conocimiento.tipoComponente(tipoPieza) : undefined
  if (!pieza) {
    falla("no dice con qué pieza del catálogo se arma (tipoComponente)")
    return ok
  }
  if (requisito.tipo === "llave-transistor") {
    // Regla 1: un transistor de tres patas por rol, con el emisor a GND por dato.
    for (const rol of ["base", "colector", "emisor"]) if (terminalesConRol(pieza, rol).length !== 1) falla(`pide una pieza sin exactamente una pata con rol "${rol}"`)
    const [emisor] = terminalesConRol(pieza, "emisor")
    if (emisor && emisor.destinoFijo !== "GND") falla("pide una pieza cuyo emisor no va fijo a GND")
    const deBase = piezaDeBase(requisito)
    const tipoDeBase = deBase.tipoComponente
    if (typeof tipoDeBase !== "string" || !conocimiento.tipoComponente(tipoDeBase)) falla("no dice con qué pieza del catálogo va la base al pin")
    const valor = deBase.valor
    if (valor === undefined || !esCantidadValida(valor) || valor.unidad !== "ohm" || valor.valor <= 0) falla("no trae un valor en ohm válido para la pieza de la base")
  } else {
    // Regla 2: un diodo con ánodo y cátodo; si el cátodo es fijo, al mismo riel que la alimentación de la carga.
    const anodos = terminalesConRol(pieza, "anodo")
    const catodos = terminalesConRol(pieza, "catodo")
    if (anodos.length !== 1 || catodos.length !== 1) falla("pide una pieza sin exactamente un ánodo y un cátodo")
    const [catodo] = catodos
    if (catodo?.destinoFijo !== undefined) {
      const alimentaciones = terminalesConRol(componente, "alimentacion")
      if (!alimentaciones.some((t) => JSON.stringify(t.destinoFijo) === JSON.stringify(catodo.destinoFijo))) falla("pide un diodo con el cátodo fijo a un riel que no es el de la alimentación de la carga")
    }
  }
  return ok
}

function chequearRequisito(conocimiento: ComponentKnowledge, componente: ComponenteCatalogo, requisito: Requisito, problemas: string[]): boolean {
  let ok = true
  if (requisito.tipo === "llave-transistor" || requisito.tipo === "diodo-de-rueda-libre") {
    if (!chequearRequisitoDeLlave(conocimiento, componente, requisito, problemas)) ok = false
  }
  if (!TIPOS_DE_REQUISITO_CON_EVALUADOR.has(requisito.tipo)) {
    // Un requisito sin evaluador no se finge validado (D-13).
    problemas.push(`electrico: el requisito "${requisito.tipo}" no tiene evaluador en el motor`)
    ok = false
  }
  if (requisito.enTerminal !== undefined && !componente.terminales.some((t) => t.id === requisito.enTerminal)) {
    problemas.push(`electrico: el requisito "${requisito.tipo}" apunta a un terminal inexistente "${requisito.enTerminal}"`)
    ok = false
  }
  if (requisito.spec.valor !== undefined && !esCantidadValida(requisito.spec.valor)) {
    problemas.push(`electrico: el valor del requisito "${requisito.tipo}" no es una Cantidad válida`)
    ok = false
  }
  // CK-HCSR04: un divisor a medio declarar no se da por bueno. El requisito tiene que apuntar a un
  // terminal que DECLARE lo que entrega, decir con qué pieza se arma y traer sus dos valores.
  if (requisito.tipo === "adaptacion-nivel") {
    const terminal = componente.terminales.find((t) => t.id === requisito.enTerminal)
    if (terminal?.nivelDeSalida === undefined) {
      problemas.push(`electrico: el requisito "adaptacion-nivel" apunta a un terminal que no declara nivelDeSalida`)
      ok = false
    }
    if (typeof requisito.spec.tipoComponente !== "string") {
      problemas.push(`electrico: el requisito "adaptacion-nivel" no dice con qué pieza se arma (tipoComponente)`)
      ok = false
    }
    for (const campo of ["serie", "aMasa"] as const) {
      const cantidad = requisito.spec[campo]
      if (cantidad === undefined || !esCantidadValida(cantidad) || cantidad.unidad !== "ohm" || cantidad.valor <= 0) {
        problemas.push(`electrico: el requisito "adaptacion-nivel" no trae un valor en ohm válido en "${campo}"`)
        ok = false
      }
    }
  }
  // LDR suelta (tanda 3): la fija de un divisor se declara entera. Dice con qué pieza se arma, su
  // valor en ohm (que el motor no verifica pero el dibujo muestra) y a qué riel va su otra pata.
  if (requisito.tipo === "resistencia-pull") {
    if (typeof requisito.spec.tipoComponente !== "string") {
      problemas.push(`electrico: el requisito "resistencia-pull" no dice con qué pieza se arma (tipoComponente)`)
      ok = false
    }
    const valor = requisito.spec.valor
    if (valor === undefined || !esCantidadValida(valor) || valor.unidad !== "ohm" || valor.valor <= 0) {
      problemas.push(`electrico: el requisito "resistencia-pull" no trae un valor en ohm válido`)
      ok = false
    }
    if (!(RIELES_DE_PULL as readonly unknown[]).includes(requisito.spec.hacia)) {
      problemas.push(`electrico: el requisito "resistencia-pull" no dice a qué riel va la fija (hacia: "${String(requisito.spec.hacia)}")`)
      ok = false
    }
  }
  return ok
}

/**
 * LDR suelta (tanda 3; addendum «sueltas primero» §3): el sentido de la curva se CHEQUEA contra el
 * montaje, no se cree. Un `resistencia-pull` arma un divisor con la pieza: en el terminal, la pieza
 * va a un riel y la fija al otro. Lo que se exige, con `hacia` de la fija:
 * - el terminal es una entrada analógica (lo que se lee es la tensión del punto medio);
 * - la pieza tiene exactamente UNA pata más, que va al riel OPUESTO a `hacia` (si van las dos al
 *   mismo riel no hay divisor: el pin lee ese riel siempre);
 * - toda lectura analógica de ese terminal tiene la curva en el sentido del montaje. Con la fija a
 *   GND, cuanto más conduce la pieza, más sube la tensión: la curva SUBE. Con la fija a VLOGICA,
 *   BAJA. La regla supone que la capacidad crece cuando la pieza conduce más (la luz en una LDR, la
 *   temperatura en un NTC); una pieza al revés de eso no puede usar este requisito sin otro dato.
 * Una contradicción no se admite: el recorrido del umbral calcula el comparador desde la curva, así
 * que curva, requisito y comparador quedan atados a un mismo dato.
 */
function problemasDeResistenciaPull(componente: ComponenteCatalogo, requisito: Requisito): readonly string[] {
  const problemas: string[] = []
  const terminal = componente.terminales.find((t) => t.id === requisito.enTerminal)
  if (!terminal) return problemas // el requisito apuntando a un terminal inexistente ya lo marca `chequearRequisito`
  if (terminal.electrica !== "analogica" || terminal.direccion !== "entrada") problemas.push(`el requisito "resistencia-pull" está en un terminal que no es una entrada analógica "${terminal.id}"`)
  const hacia = requisito.spec.hacia
  if (hacia !== "GND" && hacia !== "VLOGICA") return problemas // sin riel no hay sentido que chequear (lo marca `chequearRequisito`)
  const opuesto = hacia === "GND" ? "VLOGICA" : "GND"
  const otras = componente.terminales.filter((t) => t.id !== terminal.id)
  if (otras.length !== 1 || otras[0]?.asignable !== false || otras[0]?.destinoFijo !== opuesto) {
    problemas.push(`el requisito "resistencia-pull" pide la fija hacia ${hacia} y la pieza no tiene una sola pata más, al riel ${opuesto}: no hay divisor`)
  }
  for (const capacidad of componente.capacidades) {
    const lectura = capacidad.lectura
    if (lectura?.mecanismo !== "analogica" || lectura.terminal !== terminal.id) continue
    // Un divisor sólo se lee en la escala de la placa: una curva en tensión absoluta con una fija
    // no arma un divisor que esta regla sepa mirar (la marca la lectura analógica, abajo).
    if (lectura.curva?.forma !== "proporcional") {
      problemas.push(`capacidad "${capacidad.id}": un divisor con una fija se lee en la escala de la placa, no con una curva "${String(lectura.curva?.forma)}"`)
      continue
    }
    const [a, b] = lectura.curva.puntos ?? []
    if (a === undefined || b === undefined || a.escala === b.escala) continue // una curva rota ya la marca la lectura analógica
    const sube = (b.valor.valor - a.valor.valor) / (b.escala - a.escala) > 0
    if (sube !== (hacia === "GND")) problemas.push(`capacidad "${capacidad.id}": la curva ${sube ? "sube" : "baja"} y la fija va a ${hacia}: con ese montaje tiene que ${hacia === "GND" ? "subir" : "bajar"}`)
  }
  return problemas
}

/**
 * Lectura analógica (tanda 3, forma B): qué no cierra en una lectura `analogica` declarada. Vacío =
 * está bien. Lo que se exige:
 * - el terminal es una ENTRADA ANALÓGICA (el conversor lee una tensión; un terminal digital iría a
 *   un pin sin conversor);
 * - no trae campos de un protocolo (protocolo, disparo, tiempos): una lectura que es las dos cosas
 *   no se sabe cómo leerla;
 * - la curva es de una forma registrada (`CURVAS_ANALOGICAS`) y, para `proporcional`, trae dos
 *   puntos con la escala entre 0 y 1, en escalas distintas y con valores distintos (si no, no es
 *   una recta: no se puede decir qué escala corresponde a un umbral), y cada valor está en la
 *   magnitud y la unidad de la capacidad (la curva entrega ESA capacidad, no otra);
 * - para `lineal-en-tension` (LM35, 2026-12-05), lo mismo con la tensión en lugar de la escala: dos
 *   puntos con una tensión finita (magnitud `tension`, en una unidad registrada de esa magnitud), en
 *   tensiones distintas y con valores distintos. No se acota la tensión: lo que el pin aguanta es de
 *   la revisión eléctrica, y lo que el conversor alcanza lo decide el generador por placa.
 */
function problemasDeLecturaAnalogica(capacidad: ComponenteCatalogo["capacidades"][number], lectura: LecturaAnalogica, terminal: ComponenteCatalogo["terminales"][number] | undefined): readonly string[] {
  const problemas: string[] = []
  if (terminal !== undefined && (terminal.electrica !== "analogica" || terminal.direccion !== "entrada")) problemas.push(`la lectura analógica apunta a un terminal que no es una entrada analógica "${terminal.id}"`)
  const declarada = lectura as unknown as Readonly<Record<string, unknown>>
  for (const campo of ["protocolo", "terminalDeDisparo", "periodoMinimo", "esperaTrasEncendido"]) {
    if (declarada[campo] !== undefined) problemas.push(`la lectura analógica trae un campo de protocolo ("${campo}")`)
  }
  const curva: unknown = lectura.curva
  const forma = typeof curva === "object" && curva !== null ? (curva as { forma?: unknown }).forma : undefined
  if (typeof forma !== "string" || !Object.hasOwn(CURVAS_ANALOGICAS, forma)) {
    problemas.push(`la curva de la lectura analógica es de una forma desconocida "${String(forma)}"`)
    return problemas
  }
  const puntos: unknown = (curva as { puntos?: unknown }).puntos
  const lista: readonly unknown[] = Array.isArray(puntos) ? puntos : []
  const valorDeLaCapacidad = (valor: unknown) => esCantidadValida(valor) && (valor as Cantidad).magnitud === capacidad.magnitud && (valor as Cantidad).unidad === capacidad.unidad
  if (forma === "lineal-en-tension") {
    const enTension = (p: unknown): p is PuntoEnTension => {
      if (typeof p !== "object" || p === null) return false
      const { tension, valor } = p as { tension?: unknown; valor?: unknown }
      return esCantidadValida(tension) && (tension as Cantidad).magnitud === "tension" && valorDeLaCapacidad(valor)
    }
    if (lista.length !== 2 || !lista.every(enTension)) {
      problemas.push("la curva lineal en tensión no trae dos puntos con una tensión y el valor en la magnitud y la unidad de la capacidad")
      return problemas
    }
    const [a, b] = lista as readonly PuntoEnTension[]
    if (a!.tension.unidad !== b!.tension.unidad || a!.tension.valor === b!.tension.valor || a!.valor.valor === b!.valor.valor)
      problemas.push("la curva lineal en tensión no es una recta: sus dos puntos tienen la misma tensión, el mismo valor o la tensión en unidades distintas")
    return problemas
  }
  const puntoValido = (p: unknown): p is PuntoDeCurva => {
    if (typeof p !== "object" || p === null) return false
    const { escala, valor } = p as { escala?: unknown; valor?: unknown }
    return typeof escala === "number" && Number.isFinite(escala) && escala >= 0 && escala <= 1 && esCantidadValida(valor) && (valor as Cantidad).magnitud === capacidad.magnitud && (valor as Cantidad).unidad === capacidad.unidad
  }
  if (lista.length !== 2 || !lista.every(puntoValido)) {
    problemas.push("la curva proporcional no trae dos puntos con la escala entre 0 y 1 y el valor en la magnitud y la unidad de la capacidad")
    return problemas
  }
  const [a, b] = lista as readonly PuntoDeCurva[]
  if (a!.escala === b!.escala || a!.valor.valor === b!.valor.valor) problemas.push("la curva proporcional no es una recta: sus dos puntos tienen la misma escala o el mismo valor")
  return problemas
}

export function admitirComponente(conocimiento: ComponentKnowledge, tipo: string, revisiones: RevisionesElectricas = REVISIONES_DEL_ANEXO): InformeDeAdmision {
  const problemas: string[] = []
  const componente = conocimiento.tipoComponente(tipo)
  if (!componente) {
    const flags = { semantico: false, electrico: false, representacion: { wokwi: false }, acciones: null, pedagogia: false, procedencia: false }
    return { kind: "componente", id: tipo, categoria: "pasivo", flags, officiallySupported: false, problemas: [`semantico: "${tipo}" no está en el catálogo`] }
  }
  const categoria = componente.clase as Categoria

  // ── semántico (checks 1-3, 6) ──
  let semantico = true
  const fallaSemantica = (texto: string) => {
    semantico = false
    problemas.push(`semantico: ${texto}`)
  }
  if (!ID_ESTABLE.test(componente.id)) fallaSemantica(`id "${componente.id}" no es kebab-case ASCII`)
  if (conocimiento.catalogo.componentes.filter((c) => c.id === componente.id).length !== 1) fallaSemantica(`id "${componente.id}" duplicado`)
  if (!CLASES_VALIDAS.has(componente.clase)) fallaSemantica(`clase "${componente.clase}" inválida`)
  if (componente.terminales.length === 0) fallaSemantica("sin terminales")
  const idsTerminales = new Set<string>()
  for (const t of componente.terminales) {
    if (idsTerminales.has(t.id)) fallaSemantica(`terminal "${t.id}" duplicado`)
    idsTerminales.add(t.id)
    if (!ROLES_VALIDOS.has(t.rol)) fallaSemantica(`terminal "${t.id}" con rol inválido`)
    if (!ELECTRICAS_VALIDAS.has(t.electrica)) fallaSemantica(`terminal "${t.id}" con eléctrica inválida`)
    // `asignable` sólo derivado (D-04): tiene que coincidir con la regla única.
    if (t.asignable !== (t.electrica !== "riel-fijo")) fallaSemantica(`terminal "${t.id}" con asignable no derivado`)
    if (t.asignable && t.direccion === undefined) fallaSemantica(`terminal asignable "${t.id}" sin dirección`)
    // CK-HCSR04: `nivelDeSalida` nombra la alimentación de la MISMA pieza, y esa alimentación
    // tiene que ir a un riel (de ahí sale la tensión). Si no, el dato no significa nada.
    if (t.nivelDeSalida !== undefined) {
      const alimentacion = componente.terminales.find((o) => o.id === t.nivelDeSalida)
      if (!t.asignable) fallaSemantica(`terminal "${t.id}": nivelDeSalida en un terminal que no va a un pin`)
      if (!alimentacion || alimentacion.rol !== "alimentacion" || alimentacion.destinoFijo === undefined) {
        fallaSemantica(`terminal "${t.id}": nivelDeSalida no nombra un terminal de alimentación con destino fijo ("${t.nivelDeSalida}")`)
      }
    }
    // Llave con transistor (L1): `nivelActivo` dice con qué nivel del PIN actúa la pieza, así que
    // sólo significa algo en un terminal digital de salida que va a un pin, y con un nivel registrado.
    if (t.nivelActivo !== undefined) {
      if (!(NIVELES_LOGICOS as readonly unknown[]).includes(t.nivelActivo)) fallaSemantica(`terminal "${t.id}": nivelActivo desconocido "${String(t.nivelActivo)}"`)
      if (!t.asignable || t.electrica !== "digital" || t.direccion !== "salida") fallaSemantica(`terminal "${t.id}": nivelActivo en un terminal que no es una salida digital asignable`)
    }
  }
  for (const c of componente.capacidades) {
    if (c.magnitud !== undefined && !unidadesDeMagnitud(c.magnitud).includes(c.unidad as string)) fallaSemantica(`capacidad "${c.id}" con unidad incoherente`)
    if (c.rango && (!esCantidadValida(c.rango.min) || !esCantidadValida(c.rango.max) || c.rango.min.valor > c.rango.max.valor)) fallaSemantica(`capacidad "${c.id}" con rango inválido`)
    // CK-CG1: el mecanismo de lectura tiene que ser coherente con la pieza y con los vocabularios.
    const lectura = c.lectura
    if (lectura !== undefined) {
      const terminal = componente.terminales.find((t) => t.id === lectura.terminal)
      if (!terminal || !terminal.asignable) fallaSemantica(`capacidad "${c.id}": la lectura apunta a un terminal inexistente o no asignable "${lectura.terminal}"`)
      const mecanismo: string = lectura.mecanismo
      if (!(MECANISMOS_DE_LECTURA as readonly string[]).includes(mecanismo)) fallaSemantica(`capacidad "${c.id}": mecanismo de lectura desconocido "${mecanismo}"`)
      else if (lectura.mecanismo === "analogica") {
        for (const texto of problemasDeLecturaAnalogica(c, lectura, terminal)) fallaSemantica(`capacidad "${c.id}": ${texto}`)
        continue
      }
      // Desde acá, una lectura por protocolo (la única otra forma registrada).
      if (lectura.mecanismo !== "protocolo") continue
      if (!Object.hasOwn(PROTOCOLOS_DE_LECTURA, lectura.protocolo)) fallaSemantica(`capacidad "${c.id}": protocolo de lectura desconocido "${lectura.protocolo}"`)
      // CK-HCSR04: el terminal de disparo lo maneja el microcontrolador: tiene que existir, ir a
      // un pin, ser de salida y no ser el mismo por el que llega la respuesta.
      if (lectura.terminalDeDisparo !== undefined) {
        const disparo = componente.terminales.find((t) => t.id === lectura.terminalDeDisparo)
        if (!disparo || !disparo.asignable || disparo.direccion !== "salida" || disparo.id === lectura.terminal) {
          fallaSemantica(`capacidad "${c.id}": el terminal de disparo "${lectura.terminalDeDisparo}" no existe, no es una salida asignable o es el mismo de la lectura`)
        }
      }
      for (const [campo, cantidad] of [["periodoMinimo", lectura.periodoMinimo], ["esperaTrasEncendido", lectura.esperaTrasEncendido]] as const) {
        if (cantidad !== undefined && (!esCantidadValida(cantidad) || cantidad.magnitud !== "tiempo" || cantidad.valor < 0)) fallaSemantica(`capacidad "${c.id}": ${campo} no es un tiempo válido`)
      }
    }
  }
  // CK-SERVO: una propiedad declarada tiene que tener unidad y rango coherentes, y si dice de qué
  // acción es el valor, esa acción tiene que ser una que la pieza ofrece (y no repetirse).
  const idsPropiedades = new Set<string>()
  const accionesConValor = new Set<string>()
  for (const p of componente.propiedades ?? []) {
    if (idsPropiedades.has(p.id)) fallaSemantica(`propiedad "${p.id}" duplicada`)
    idsPropiedades.add(p.id)
    if (!unidadesDeMagnitud(p.magnitud).includes(p.unidad as string)) fallaSemantica(`propiedad "${p.id}" con unidad incoherente`)
    const rangoValido =
      esCantidadValida(p.rango?.min) && esCantidadValida(p.rango?.max) && p.rango.min.valor <= p.rango.max.valor && [p.rango.min, p.rango.max].every((c) => c.magnitud === p.magnitud && c.unidad === p.unidad)
    if (!rangoValido) fallaSemantica(`propiedad "${p.id}" con rango inválido`)
    if (p.estadoDe !== undefined) {
      if (!(componente.acciones ?? []).includes(p.estadoDe)) fallaSemantica(`propiedad "${p.id}": estadoDe nombra una acción que la pieza no ofrece ("${p.estadoDe}")`)
      if (accionesConValor.has(p.estadoDe)) fallaSemantica(`propiedad "${p.id}": la acción "${p.estadoDe}" ya tiene otra propiedad`)
      accionesConValor.add(p.estadoDe)
    }
  }
  if (componente.maximoPorProyecto !== undefined && (!Number.isInteger(componente.maximoPorProyecto) || componente.maximoPorProyecto < 1)) {
    fallaSemantica(`maximoPorProyecto no es un entero positivo (${String(componente.maximoPorProyecto)})`)
  }
  for (const a of componente.avisos ?? []) if (!(AVISOS_DE_COMPONENTE as readonly string[]).includes(a)) fallaSemantica(`aviso desconocido "${a}"`)
  // La escritura declarada tiene que ser coherente con la pieza, y lo que se le exige depende del
  // mecanismo (`MECANISMOS_DE_ESCRITURA`). Un mecanismo que no está en el registro no se revisa
  // como ninguno de los dos: falla y listo.
  //
  // Codegen servo, `protocolo`: el terminal es una salida digital asignable que puede generar la
  // señal; el protocolo está registrado; los tres tiempos son válidos y están en orden (pulso
  // mínimo < pulso máximo < período); y cada acción tiene su valor en una propiedad, todas sobre
  // el MISMO rango (el pulso es lineal sobre uno solo).
  //
  // Escritura por nivel (N1), `nivel`: el terminal es una salida digital asignable (no hace falta
  // PWM: es un nivel, no una señal); `nivelDe` nombra exactamente las acciones de la pieza, cada
  // una con un nivel del registro; y una acción y su complemento llevan niveles OPUESTOS. Esto
  // último es lo que impide una pieza que «encendida» y «apagada» escriban lo mismo, y una acción
  // sin complemento no tendría nivel de reposo: tampoco pasa.
  const escritura = componente.escritura
  if (escritura !== undefined) {
    const terminal = componente.terminales.find((t) => t.id === escritura.terminal)
    const esSalidaDigital = terminal !== undefined && terminal.asignable && terminal.electrica === "digital" && terminal.direccion === "salida"
    const mecanismo: string = escritura.mecanismo
    if (!(MECANISMOS_DE_ESCRITURA as readonly string[]).includes(mecanismo)) fallaSemantica(`escritura: mecanismo desconocido "${String(mecanismo)}"`)
    else if (escritura.mecanismo === "nivel") {
      if (!esSalidaDigital) fallaSemantica(`escritura: el terminal "${escritura.terminal}" no existe o no es una salida digital asignable`)
      const declarado: unknown = escritura.nivelDe
      const nivelDe: Readonly<Record<string, unknown>> = typeof declarado === "object" && declarado !== null && !Array.isArray(declarado) ? (declarado as Record<string, unknown>) : {}
      if (nivelDe !== declarado) fallaSemantica("escritura: nivelDe no dice el nivel de cada acción")
      const acciones = componente.acciones ?? []
      if (acciones.length === 0) fallaSemantica("escritura: la pieza no ofrece ninguna acción a la que darle un nivel")
      for (const a of acciones) if (!Object.hasOwn(nivelDe, a)) fallaSemantica(`escritura: la acción "${a}" no tiene un nivel declarado`)
      for (const [a, nivel] of Object.entries(nivelDe)) {
        if (!acciones.includes(a)) fallaSemantica(`escritura: nivelDe nombra una acción que la pieza no ofrece ("${a}")`)
        if (!(NIVELES_LOGICOS as readonly unknown[]).includes(nivel)) fallaSemantica(`escritura: la acción "${a}" tiene un nivel desconocido "${String(nivel)}"`)
      }
      for (const a of acciones) {
        const complemento = complementoDeAccion(componente, a)
        if (complemento === undefined) fallaSemantica(`escritura: la acción "${a}" no tiene complemento entre las de la pieza: no habría nivel de reposo`)
        else if (nivelDe[a] === nivelDe[complemento]) fallaSemantica(`escritura: la acción "${a}" y su complemento "${complemento}" no tienen niveles opuestos`)
      }
    } else {
      if (!esSalidaDigital || terminal.requierePwm !== true) {
        fallaSemantica(`escritura: el terminal "${escritura.terminal}" no existe o no es una salida digital asignable con PWM`)
      }
      if (!Object.hasOwn(PROTOCOLOS_DE_ESCRITURA, escritura.protocolo)) fallaSemantica(`escritura: protocolo desconocido "${escritura.protocolo}"`)
      const tiempos = [escritura.pulsoEnMinimo, escritura.pulsoEnMaximo, escritura.periodo]
      const tiemposValidos = tiempos.every((c) => esCantidadValida(c) && c.magnitud === "tiempo" && c.unidad === tiempos[0]?.unidad && c.valor > 0)
      if (!tiemposValidos || !(escritura.pulsoEnMinimo.valor < escritura.pulsoEnMaximo.valor && escritura.pulsoEnMaximo.valor < escritura.periodo.valor)) {
        fallaSemantica("escritura: los tiempos no son válidos o no están en orden (pulso mínimo < pulso máximo < período)")
      }
      const conValor = (componente.propiedades ?? []).filter((p) => p.estadoDe !== undefined)
      for (const a of componente.acciones ?? []) if (!conValor.some((p) => p.estadoDe === a)) fallaSemantica(`escritura: la acción "${a}" no tiene una propiedad que le dé su valor`)
      const [primera, ...resto] = conValor
      if (primera && resto.some((p) => p.magnitud !== primera.magnitud || p.unidad !== primera.unidad || p.rango?.min?.valor !== primera.rango?.min?.valor || p.rango?.max?.valor !== primera.rango?.max?.valor)) {
        fallaSemantica("escritura: las propiedades de las acciones no comparten magnitud, unidad y rango")
      }
      if (primera && !(primera.rango?.min?.valor < primera.rango?.max?.valor)) fallaSemantica("escritura: el rango de las propiedades no tiene ancho")
    }
  }
  // LDR suelta (tanda 3): un divisor con una fija tiene que ser coherente con su curva.
  for (const r of componente.requisitos) if (r.tipo === "resistencia-pull") for (const texto of problemasDeResistenciaPull(componente, r)) fallaSemantica(texto)
  const placasCompatibles = componente.compatibilidades?.placas ?? []
  for (const p of placasCompatibles) if (!conocimiento.placa(p)) fallaSemantica(`compatibilidad con placa inexistente "${p}"`)

  // ── eléctrico (checks 5, 7 + revisión humana) ──
  let electrico = semantico
  for (const t of componente.terminales) {
    if (t.asignable) continue
    if (t.destinoFijo === undefined) {
      // Sin destino = puente: sólo un pasivo puede no ir a ningún riel.
      if (componente.clase !== "pasivo") {
        problemas.push(`electrico: terminal "${t.id}" riel-fijo sin destino en un componente no pasivo`)
        electrico = false
      }
      continue
    }
    for (const p of placasCompatibles) {
      const destino = conocimiento.resolverDestino(p, t)
      if (destino.kind !== "potencia" && destino.kind !== "pin" && destino.kind !== "externo") {
        problemas.push(`electrico: terminal "${t.id}" no resuelve a un terminal de potencia en "${p}"`)
        electrico = false
      }
    }
  }
  for (const r of componente.requisitos) if (!chequearRequisito(conocimiento, componente, r, problemas)) electrico = false
  // Llave con transistor (L3), regla 3: la polaridad declarada no puede contradecir a la llave NPN a
  // masa (con la base en alto, conduce). Un terminal con `nivelActivo` tiene que estar protegido por
  // una llave, y una llave pide escritura por nivel en ese terminal con «encender» en alto y
  // `nivelActivo: "alto"`. Si no, el motor dejaría escribir al revés de lo que la llave hace.
  for (const t of componente.terminales) {
    const llave = componente.requisitos.some((r) => r.tipo === "llave-transistor" && r.enTerminal === t.id)
    if (t.nivelActivo !== undefined && !llave) {
      problemas.push(`electrico: el terminal "${t.id}" declara nivelActivo y ningún requisito "llave-transistor" lo protege`)
      electrico = false
    }
    if (!llave) continue
    const escritura = componente.escritura
    const porNivel = escritura?.mecanismo === "nivel" && escritura.terminal === t.id ? escritura : undefined
    if (t.nivelActivo !== "alto" || porNivel === undefined || porNivel.nivelDe["encender"] !== "alto") {
      problemas.push(`electrico: el terminal "${t.id}" pide "llave-transistor" y no declara nivelActivo "alto" con escritura por nivel que encienda en alto`)
      electrico = false
    }
  }
  // CK-HCSR04: declarar que un terminal entrega una tensión propia y no exigir nada con ese dato
  // sería un hecho sin consecuencia: el motor dejaría cablearlo directo. Se exige el requisito.
  for (const t of componente.terminales) {
    if (t.nivelDeSalida !== undefined && !componente.requisitos.some((r) => r.tipo === "adaptacion-nivel" && r.enTerminal === t.id)) {
      problemas.push(`electrico: el terminal "${t.id}" declara nivelDeSalida y ningún requisito "adaptacion-nivel" lo protege`)
      electrico = false
    }
  }
  const revisionComponente = revisionDeComponente(componente.id, revisiones)
  if (revisionComponente !== "valida") {
    problemas.push(problemaDeRevision(revisionComponente))
    electrico = false
  }

  // ── acciones (check 8, sólo actuadores) ──
  let acciones: boolean | null = null
  if (componente.clase === "actuador") {
    const declaradas = componente.acciones ?? []
    const registradas = new Set(DEFINICIONES_ACCION.map((d) => d.id))
    acciones = declaradas.length > 0 && declaradas.every((a) => registradas.has(a))
    if (!acciones) problemas.push("acciones: el actuador no declara acciones registradas")
    // Semantic Vertical #3: un complemento declarado tiene que ser coherente (simétrico y
    // registrado); de él se deriva el reposo de una regla de nivel.
    for (const a of declaradas) {
      const complemento = DEFINICIONES_ACCION.find((d) => d.id === a)?.complementaria
      if (complemento === undefined) continue
      const vuelta = DEFINICIONES_ACCION.find((d) => d.id === complemento)?.complementaria
      if (!registradas.has(complemento) || vuelta !== a) {
        problemas.push(`acciones: el complemento de "${a}" no es simétrico o no está registrado`)
        acciones = false
      }
    }
  }

  // ── representación Wokwi (check 9) ──
  const representacion = conocimiento.representacionWokwi("componente", componente.id)
  let wokwi = representacion !== undefined
  if (!representacion) problemas.push("representacion.wokwi: sin entrada en el anexo")
  else {
    const verificados = PINES_VERIFICADOS_WOKWI[representacion.elemento] ?? []
    for (const t of componente.terminales) {
      const ancla = representacion.terminales[t.id]
      if (typeof ancla !== "string" || !verificados.includes(ancla)) {
        problemas.push(`representacion.wokwi: terminal "${t.id}" sin ancla verificada`)
        wokwi = false
      }
    }
  }

  // ── pedagogía (check 10) ──
  let pedagogia = conocimiento.nombre("componente", componente.id) !== undefined
  if (!pedagogia) problemas.push("pedagogia: sin nombre es-AR")
  // CK-SERVO: lo que la pieza declara y el alumno va a leer tiene que tener su texto.
  for (const p of componente.propiedades ?? []) {
    if (etiquetaDePropiedad(p.id) === undefined) {
      problemas.push(`pedagogia: propiedad "${p.id}" caería al id crudo`)
      pedagogia = false
    }
  }
  for (const a of componente.avisos ?? []) {
    if (textoDeAvisoDeComponente(a) === undefined) {
      problemas.push(`pedagogia: aviso "${a}" sin texto`)
      pedagogia = false
    }
  }
  for (const a of componente.clase === "actuador" ? (componente.acciones ?? []) : []) {
    if (etiquetaDeEstadoObjetivo(a) === undefined) {
      problemas.push(`pedagogia: acción "${a}" caería al id crudo`)
      pedagogia = false
    }
  }
  for (const t of componente.terminales) {
    if (conocimiento.etiquetaDeTerminal(componente.id, t.id) === undefined) {
      problemas.push(`pedagogia: terminal "${t.id}" caería al id crudo`)
      pedagogia = false
    }
  }

  // ── procedencia (check 11) ──
  const procedencia = chequearProcedencia(conocimiento, representacion?.assetId, problemas)

  const flags: FlagsDeSoporte = { semantico, electrico, representacion: { wokwi }, acciones, pedagogia, procedencia }
  return { kind: "componente", id: componente.id, categoria, flags, officiallySupported: derivar(flags), problemas }
}

// ════════════════════════════════════════════════════════════════════════════════════
// Placas
// ════════════════════════════════════════════════════════════════════════════════════

export function admitirPlaca(conocimiento: ComponentKnowledge, id: string, revisiones: RevisionesElectricas = REVISIONES_DEL_ANEXO): InformeDeAdmision {
  const problemas: string[] = []
  const placa: Placa | undefined = conocimiento.placa(id)
  if (!placa) {
    const flags = { semantico: false, electrico: false, representacion: { wokwi: false }, acciones: null, pedagogia: false, procedencia: false }
    return { kind: "placa", id, categoria: "placa", flags, officiallySupported: false, problemas: [`semantico: placa "${id}" no está en el catálogo`] }
  }

  // ── semántico (checks 1, 2, 4, 6) ──
  let semantico = true
  const fallaSemantica = (texto: string) => {
    semantico = false
    problemas.push(`semantico: ${texto}`)
  }
  if (!ID_ESTABLE.test(placa.id)) fallaSemantica(`id "${placa.id}" no es kebab-case ASCII`)
  if (conocimiento.catalogo.placas.filter((p) => p.id === placa.id).length !== 1) fallaSemantica(`id "${placa.id}" duplicado`)
  if (placa.pines.length === 0) fallaSemantica("sin pines")
  const idsPines = new Set(placa.pines.map((p) => p.id))
  if (idsPines.size !== placa.pines.length) fallaSemantica("pines duplicados")
  if (!idsPines.has(placa.i2c.sda) || !idsPines.has(placa.i2c.scl)) fallaSemantica("i2c apunta a pines inexistentes")
  if (!(placa.adcMax > 0)) fallaSemantica("adcMax inválido")
  const idsPotencia = new Set(placa.terminalesDePotencia.map((t) => t.id))
  if (!idsPotencia.has("GND")) fallaSemantica("sin terminal de potencia GND")
  for (const t of placa.terminalesDePotencia) {
    if (idsPines.has(t.id)) fallaSemantica(`terminal de potencia "${t.id}" también figura como pin asignable`)
    if (t.tension !== undefined && !esCantidadValida(t.tension)) fallaSemantica(`tensión de "${t.id}" no es una Cantidad válida`)
  }
  for (const [destino, terminal] of Object.entries(placa.destinosDeRiel)) {
    if (!idsPotencia.has(terminal)) fallaSemantica(`destino de riel ${destino} → "${terminal}" no es un terminal de potencia`)
  }
  // U-5a: las salidas de un temporizador son un dato de la placa que el generador usa para
  // rechazar un pin. Si el dato está mal (un temporizador que la placa no ofrece, una lista vacía,
  // un pin que no existe o que no es salida) el rechazo señalaría pines que no sirven.
  const temporizadores = placa.backends.platformio.temporizadores ?? []
  for (const [temporizador, salidas] of Object.entries(placa.backends.platformio.salidasDeTemporizador ?? {})) {
    if (!temporizadores.includes(temporizador)) fallaSemantica(`salidasDeTemporizador nombra "${temporizador}", que la placa no declara en temporizadores`)
    if (salidas.length === 0) fallaSemantica(`salidasDeTemporizador de "${temporizador}" no tiene ningún pin`)
    for (const pin of salidas) {
      const registro = placa.pines.find((p) => p.id === pin)
      if (!registro) fallaSemantica(`salida "${pin}" del temporizador "${temporizador}" no es un pin de la placa`)
      else if (!registro.capacidades.salidaDigital) fallaSemantica(`salida "${pin}" del temporizador "${temporizador}" no es una salida digital`)
    }
  }

  // ── eléctrico (revisión humana) ──
  let electrico = semantico
  const revisionPlaca = revisionDePlaca(placa.id, revisiones)
  if (revisionPlaca !== "valida") {
    problemas.push(problemaDeRevision(revisionPlaca))
    electrico = false
  }

  // ── representación Wokwi (check 9): potencia + pines asignables con nombre real ──
  const representacion = conocimiento.representacionWokwi("placa", placa.id)
  let wokwi = representacion !== undefined
  if (!representacion) problemas.push("representacion.wokwi: sin entrada en el anexo")
  else {
    const verificados = PINES_VERIFICADOS_WOKWI[representacion.elemento] ?? []
    for (const t of placa.terminalesDePotencia) {
      const anclas = representacion.terminales[t.id]
      if (!Array.isArray(anclas) || anclas.length === 0 || !anclas.every((a) => verificados.includes(a))) {
        problemas.push(`representacion.wokwi: terminal de potencia "${t.id}" sin anclas verificadas`)
        wokwi = false
      }
    }
    for (const pin of placa.pines) {
      const nombre = nombreWokwiDePin(pin)
      // `null` = la pieza no dibuja ese GPIO (decisión de presentación documentada en el anexo).
      if (nombre !== null && !verificados.includes(nombre)) {
        problemas.push(`representacion.wokwi: pin "${pin.id}" mapea a "${nombre}", que la pieza no expone`)
        wokwi = false
      }
    }
  }

  // ── pedagogía (check 10) ──
  let pedagogia = conocimiento.nombre("placa", placa.id) !== undefined
  if (!pedagogia) problemas.push("pedagogia: sin nombre es-AR")
  for (const t of placa.terminalesDePotencia) {
    if (conocimiento.etiquetaDeTerminalDePotencia(t.id) === undefined) {
      problemas.push(`pedagogia: terminal de potencia "${t.id}" sin etiqueta`)
      pedagogia = false
    }
  }

  // ── procedencia (check 11) ──
  const procedencia = chequearProcedencia(conocimiento, representacion?.assetId, problemas)

  const flags: FlagsDeSoporte = { semantico, electrico, representacion: { wokwi }, acciones: null, pedagogia, procedencia }
  return { kind: "placa", id: placa.id, categoria: "placa", flags, officiallySupported: derivar(flags), problemas }
}

/** Informe de TODO el catálogo: placas primero, después componentes, en orden de datos. */
export function admitirCatalogo(conocimiento: ComponentKnowledge, revisiones: RevisionesElectricas = REVISIONES_DEL_ANEXO): readonly InformeDeAdmision[] {
  return [
    ...conocimiento.catalogo.placas.map((p) => admitirPlaca(conocimiento, p.id, revisiones)),
    ...conocimiento.catalogo.componentes.map((c) => admitirComponente(conocimiento, c.id, revisiones)),
  ]
}

/** Ids oficialmente soportados, ordenados (para fijarlos en un test). */
export function oficialmenteSoportados(conocimiento: ComponentKnowledge, revisiones: RevisionesElectricas = REVISIONES_DEL_ANEXO): readonly string[] {
  return admitirCatalogo(conocimiento, revisiones)
    .filter((i) => i.officiallySupported)
    .map((i) => i.id)
    .sort()
}
