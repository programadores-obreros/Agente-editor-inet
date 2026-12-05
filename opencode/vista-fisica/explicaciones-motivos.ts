// Explicación de motivos — Fase 2, Slice 2 (§3.4, HD-S2-8, A + C acotado, R-4).
//
// Tabla PURA `codigo → (datos, nombres) → string`. Sin LLM, sin inferir causas: sólo
// interpola `datos` DEL PROPIO motivo estructurado (`nucleo/motivos.ts::Motivo`) y el
// `nombreVisible` de catálogo (`nucleo/catalogo.ts:87`) que el llamador resuelve por
// `nombres`. Un código que esta tabla no conoce da `null` — el llamador
// (`snapshot-a-vista.ts`) nunca inventa un texto, y el browser muestra el código
// crudo tal cual (mismo criterio fail-closed que el resto del adaptador).
//
// Los ocho textos de acá son los APROBADOS por el HUMAN PRODUCT OWNER
// (PHASE_2_SLICE_2_DESIGN.md §3.4/§10, R-4) — no se reformulan libremente.
//
// `nombres` (un `ResolverNombreDeComponente`) es la ÚNICA vía para convertir un id
// (de instancia o de tipo de catálogo) en un nombre legible — esta tabla nunca
// importa `nucleo/catalogo-datos.ts` ni construye su propio catálogo paralelo.

// Semantic Vertical #3: el rótulo de un estado objetivo ("apagado") sale del anexo de
// pedagogía, nunca de una tabla propia. El texto de `ACCION_NO_SOPORTADA` es NUEVO y
// queda pendiente de aprobación humana (los textos aprobados de arriba no cambian).
import { etiquetaDeEstadoObjetivo, etiquetaDePropiedad, textoDeAvisoDeComponente } from "../conocimiento/anexos/pedagogia-es-AR.ts"

/** `idOTipo`: o bien un `Componente.id` de instancia ("cmp-0"), o bien un
 * `ComponenteCatalogo.id` de tipo ("led") — el resolver decide cuál es (ver
 * `snapshot-a-vista.ts::resolverNombreDeComponente`). Nunca lanza: si no puede
 * resolver un nombre real, devuelve el propio `idOTipo` sin cambios — "no inventes:
 * usá el valor crudo disponible o el id" (briefing). */
export type ResolverNombreDeComponente = (idOTipo: string) => string

type Datos = Readonly<Record<string, unknown>>
/** `null` = con estos datos no hay una explicación honesta (nunca se inventa una parte). */
type Plantilla = (datos: Datos, nombres: ResolverNombreDeComponente) => string | null

/** Valor crudo de `datos[clave]`, como string — si falta, se usa el propio NOMBRE de
 * la clave (nunca una oración inventada): no debería pasar con los ocho códigos de
 * abajo (sus `datos` siempre traen estos campos, ver `nucleo/catalogo.ts`/
 * `nucleo/validar-tecnico.ts`), pero esta función nunca lanza igual. */
function campo(datos: Datos, clave: string): string {
  const valor = datos[clave]
  return valor === undefined || valor === null ? clave : String(valor)
}

/** Número con coma decimal, como se escribe acá (3,3 y no 3.3). */
function numeroEsAR(valor: number): string {
  return String(valor).replace(".", ",")
}

/** Ohmios como se leen en una resistencia: 220 Ω, 4,7 kΩ. `null` si no es una cantidad en ohm. */
function ohmiosEsAR(cantidad: unknown): string | null {
  const c = cantidad as { valor?: unknown; unidad?: unknown } | null | undefined
  if (c?.unidad !== "ohm" || typeof c.valor !== "number" || !Number.isFinite(c.valor) || c.valor <= 0) return null
  return c.valor >= 1000 ? `${numeroEsAR(c.valor / 1000)} kΩ` : `${numeroEsAR(c.valor)} Ω`
}

/**
 * LDR suelta (tanda 3): los textos de la fija de un divisor (`resistencia-pull`). PROPUESTOS,
 * pendientes del dueño; el código estructurado es la verdad. Arrancan por el nombre de la pieza
 * (sin artículo: «Fotorresistencia (LDR) suelta» no es «el»). El riel sale de `hacia` y el valor
 * de `valor`, tal cual los declara el requisito; sin ellos, la frase no los nombra.
 */
function textoDeLaFija(datos: Datos, nombres: ResolverNombreDeComponente): string {
  const pieza = nombreDe(datos, "componente", nombres)
  const riel = datos.hacia === "GND" ? "GND" : datos.hacia === "VLOGICA" ? "la alimentación (+)" : "su riel"
  const valor = ohmiosEsAR(datos.valor)
  const deValor = valor === null ? "" : ` de ${valor}`
  switch (datos.causa) {
    case "varias":
      return `En la señal de ${pieza} hay ${campo(datos, "cantidad")} resistencias. Lleva una sola${deValor}, entre la señal y ${riel}.`
    case "puenteada":
      return `La resistencia de ${pieza} tiene las dos patas en el mismo lugar: así no arma el divisor. Una pata va a la señal y la otra a ${riel}.`
    case "compartida":
      return `La resistencia conectada a la señal de ${pieza} también está conectada a ${nombreDe(datos, "compartidaCon", nombres)}, que necesita la suya. Cada pieza lleva su propia resistencia: la de ${pieza} va sólo entre su señal y ${riel}.`
    case "otra-pata-conectada": {
      const donde = datos.enLaMismaPieza === true ? `a otra pata de ${pieza}` : `a ${nombreDe(datos, "conectadaA", nombres)}`
      return `La otra pata de la resistencia de ${pieza} está conectada ${donde}. Esa pata va a ${riel} y a nada más: si no, el divisor no se arma y la lectura no sirve.`
    }
    default: {
      const sinElla = datos.hacia === "GND" ? " Sin ella la lectura queda siempre arriba." : datos.hacia === "VLOGICA" ? " Sin ella la lectura queda siempre abajo." : ""
      return `${pieza} necesita una resistencia${deValor} entre su señal y ${riel}.${sinElla} Agregala y conectá una de sus patas a la señal.`
    }
  }
}

/** Como `campo`, pero además resuelve el nombre visible vía `nombres` — para
 * `{componente}`/`{ocupadoPor}`, que siempre refieren a UN componente (de instancia
 * o de tipo de catálogo, según el código — ver el comentario de cabecera). */
function nombreDe(datos: Datos, clave: string, nombres: ResolverNombreDeComponente): string {
  const valor = datos[clave]
  if (valor === undefined || valor === null) return clave
  return nombres(String(valor))
}

// ════════════════════════════════════════════════════════════════════════════════════
// Los 8 textos APROBADOS (§3.4/§10 R-4) — cita textual, sin parafrasear.
//
// Phase 3 — Pre-Human-Test Hardening, HD-W0-A (docs/programacion-intencion/
// PHASE_3_PRE_HUMAN_TEST_DESIGN.md §1) agrega una 9na entrada, `TERMINAL_NO_ASIGNABLE`
// — no es parte de los 8 textos ya aprobados por el Human Product Owner de Slice 2,
// es la explicación pedagógica nueva que esa decisión pide (fila "Explicación
// pedagógica" del diseño): mismo criterio de la tabla (`nombreDe`, nunca ids crudos),
// evitando un pronombre con género fijo (el `componente` referido puede ser masculino
// o femenino — "terminal" en español es siempre masculino, así que "lo" referido al
// terminal es correcto sin importar el componente).
// ════════════════════════════════════════════════════════════════════════════════════

// Phase 3, vertical #1 (contrato B6): plantillas de las reglas. Nunca interpolan ids
// internos, la `clase` de catálogo ni nombres de capacidad.
const FALTANTE_EN_LENGUAJE_HUMANO: Readonly<Record<string, string>> = {
  sensor: "qué entrada",
  estado: "qué estado de la entrada",
  actuador: "qué salida",
  salida: "qué hace la salida",
}

function listaHumana(items: readonly string[]): string {
  if (items.length <= 1) return items.join("")
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`
}

const PLANTILLAS: Readonly<Record<string, Plantilla>> = {
  COMPORTAMIENTO_INCOMPLETO: (datos) => {
    const faltan = Array.isArray(datos.faltan) ? datos.faltan.map((f) => FALTANTE_EN_LENGUAJE_HUMANO[String(f)]).filter((t): t is string => t !== undefined) : []
    return `A la regla le falta: ${listaHumana(faltan)}.`
  },
  ACTUADOR_INVALIDO: (datos, nombres) => `${nombreDe(datos, "componente", nombres)} no es una salida: la regla no puede encenderlo. Elegí una salida.`,
  // Multi-Rule Safety: texto NUEVO, pendiente de aprobación humana. No nombra ganador.
  MULTIPLES_AUTORIDADES_ACTUADOR: (datos, nombres) => {
    const actuador = nombreDe(datos, "actuador", nombres)
    return `Hay más de una regla que intenta decidir cómo queda el ${actuador}. Por ahora, cada salida puede tener una sola regla. Revisá esas reglas y dejá una sola para el ${actuador}.`
  },
  ACCION_NO_SOPORTADA: (datos, nombres) => {
    const estado = typeof datos.accion === "string" ? (etiquetaDeEstadoObjetivo(datos.accion) ?? datos.accion) : "ese estado"
    return `${nombreDe(datos, "componente", nombres)} no puede quedar ${estado}: no es un estado que tenga. Elegí otro estado u otra salida.`
  },
  SENSOR_INVALIDO: (datos, nombres) => `${nombreDe(datos, "componente", nombres)} no entrega un estado que la regla pueda leer. Elegí una entrada.`,
  REMOCION_CON_DEPENDIENTES: () => "Este componente lo usa una regla. Quitá o cambiá la regla primero.",
  TERMINAL_NO_ASIGNABLE: (datos, nombres) =>
    `${nombreDe(datos, "componente", nombres)}: este terminal no se conecta directo a un pin de la placa, va en el medio del cable. Usá 'Conectar' para unirlo a la pieza que lo necesita.`,
  PIN_SIN_PULLUP_INTERNO: (datos, nombres) =>
    `El ${nombreDe(datos, "componente", nombres)} necesita la resistencia interna (pull-up) del pin, y ${campo(datos, "pin")} no la tiene: es sólo de entrada. Elegí otro pin.`,
  PIN_OCUPADO: (datos, nombres) =>
    `${campo(datos, "pin")} ya lo está usando otro componente (${nombreDe(datos, "ocupadoPor", nombres)}). Cada pin puede tener una sola conexión de señal.`,
  // CK-HCSR04: la rama `adaptacion-nivel` es un texto PROPUESTO para revisión de producto; el
  // código estructurado es la verdad. Se arma sólo si el motivo trae las dos tensiones como
  // números: sin ellas vale el texto general (nunca se inventa un valor).
  REQUISITO_INSATISFECHO: (datos, nombres) => {
    if (datos.requisito === "adaptacion-nivel" && typeof datos.tensionEntregada === "number" && typeof datos.tensionLogica === "number") {
      return `El ${nombreDe(datos, "componente", nombres)} entrega ${numeroEsAR(datos.tensionEntregada)} V por ${campo(datos, "terminal")} y esta placa trabaja con ${numeroEsAR(datos.tensionLogica)} V: conectado directo la puede dañar. Poné un divisor de tensión: dos resistencias en serie entre esa pata y GND, con el pin de la placa en el medio.`
    }
    // LDR suelta (tanda 3): la fija de un divisor tiene sus propios textos (PROPUESTOS).
    if (datos.requisito === "resistencia-pull") return textoDeLaFija(datos, nombres)
    // NUC-03 (2026-11-23): hay una resistencia conectada pero no sirve para ESTA pieza.
    // Los dos textos de `causa` son NUEVOS y quedan pendientes de aprobación del owner;
    // el de abajo es el aprobado y no cambia.
    if (datos.causa === "compartida") {
      return `Al ${nombreDe(datos, "componente", nombres)} le falta su propia resistencia: la que tiene conectada la comparte con otra pieza (${nombreDe(datos, "compartidaCon", nombres)}). Cada una lleva la suya.`
    }
    if (datos.causa === "puenteada") {
      return `La resistencia del ${nombreDe(datos, "componente", nombres)} no está limitando nada: tiene las dos patas en el mismo lugar. Tiene que ir con una pata de cada lado.`
    }
    return `Al ${nombreDe(datos, "componente", nombres)} le falta algo que necesita para funcionar sin riesgo (${campo(datos, "requisito")} en ${campo(datos, "terminal")}).`
  },
  // CK-SERVO: tres textos PROPUESTOS para revisión del dueño; el código estructurado es la verdad.
  // Cada rama se arma sólo con los datos que el motivo trae: sin ellos, `null` (no se inventa).
  PROPIEDAD_INVALIDA: (datos, nombres) => {
    if (typeof datos.propiedad !== "string") return null
    const propiedad = etiquetaDePropiedad(datos.propiedad) ?? datos.propiedad
    const pieza = nombreDe(datos, "componente", nombres)
    const rango = typeof datos.minimo === "number" && typeof datos.maximo === "number" ? `entre ${numeroEsAR(datos.minimo)} y ${numeroEsAR(datos.maximo)}` : null
    if (datos.causa === "faltante") return `Al ${pieza} le falta su ${propiedad}${rango === null ? "" : `: un número ${rango}`}.`
    if (datos.causa === "fuera-de-rango" && typeof datos.valor === "number") return `La ${propiedad} del ${pieza} es ${numeroEsAR(datos.valor)}${rango === null ? " y la pieza no lo admite" : ` y tiene que estar ${rango}`}.`
    if (datos.causa === "no-numerica") return `La ${propiedad} del ${pieza} tiene que ser un número${rango === null ? "" : ` ${rango}`}.`
    return null
  },
  LIMITE_DE_PIEZAS_EXCEDIDO: (datos, nombres) => {
    if (typeof datos.maximo !== "number") return null
    const pieza = nombreDe(datos, "componente", nombres)
    return datos.maximo === 1 ? `Este proyecto admite un solo ${pieza}. Quitá el que sobra.` : `Este proyecto admite ${datos.maximo} piezas de este tipo como mucho (${pieza}). Quitá las que sobran.`
  },
  AVISO_DE_COMPONENTE: (datos, nombres) => {
    const texto = typeof datos.aviso === "string" ? textoDeAvisoDeComponente(datos.aviso) : undefined
    // LDR suelta: el texto de autocontrol nombra la pieza dos veces; `replaceAll`, no `replace`.
    return texto === undefined ? null : texto.replaceAll("{pieza}", nombreDe(datos, "componente", nombres))
  },
  PIN_STRAPPING: (datos) => `${campo(datos, "pin")} participa del arranque de la placa: puede molestar al encenderla.`,
  // CK-CG1 (R4): texto PROPUESTO para revisión de producto; el código estructurado es la verdad.
  PIN_STRAPPING_PULLUP_EXTERNO: (datos, nombres) =>
    `${campo(datos, "pin")} decide cómo arranca la placa, y la señal del ${nombreDe(datos, "componente", nombres)} queda en alto por su resistencia de pull-up: así la placa puede no arrancar. Elegí otro pin.`,
  // CK-FAMILIA-A: texto PROPUESTO, pendiente de aprobación del dueño; el código estructurado es la verdad.
  PIN_ARRANQUE_CON_CONTACTO: (datos, nombres) =>
    `${campo(datos, "pin")} decide cómo arranca la placa: si el ${nombreDe(datos, "componente", nombres)} está cerrado al encenderla, la placa no corre el programa. Elegí otro pin.`,
  // Lectura analógica (decisión del dueño, 2026-12-05): texto PROPUESTO, pendiente de aprobación del
  // dueño; el código estructurado es la verdad.
  PIN_CON_SALIDA: (datos, nombres) =>
    `El ${nombreDe(datos, "componente", nombres)} va en un pin que sólo puede leer, y ${campo(datos, "pin")} también puede ser salida: si el programa lo usara como salida con la perilla en un extremo, podría pasar corriente de más. Elegí un pin de sólo lectura.`,
  PIN_UART_USB: (datos) => `${campo(datos, "pin")} lo usa el USB: puede interferir con la carga del programa y con el Monitor Serie.`,
  // U-1 (Arduino UNO): texto aprobado por el dueño el 2026-12-04; el código estructurado es la verdad.
  PIN_LED_DE_PLACA: (datos) => `${campo(datos, "pin")} tiene conectado el LED de la placa: como entrada puede leer mal. Elegí otro pin.`,
  PIN_FLASH_RESERVADO: (datos) => `${campo(datos, "pin")} está conectado a la memoria interna de la placa: no se puede usar.`,
  CAPACIDAD_PIN_INCOMPATIBLE: (datos, nombres) =>
    `${campo(datos, "pin")} no puede hacer lo que necesita el ${nombreDe(datos, "componente", nombres)} en ${campo(datos, "terminal")}.`,
  PIN_INEXISTENTE_EN_DOCUMENTO: (datos) => `${campo(datos, "pin")} no existe en esta placa. Elegí otro pin.`,
  // Numeric Conditions S1 (N-11): mecanismo aprobado; el TEXTO está pendiente de aprobación
  // externa/humana. Los rótulos, símbolos y el rango declarado llegan de Component Knowledge
  // (CK-REQ-N1) a través de `datos` (`snapshot-a-vista.ts::datosDeCondicionNumerica`); sin ellos,
  // no hay explicación. No afirman consecuencias físicas ni presentan el rango del catálogo como
  // un dato verificado: sólo qué no coincide y qué revisar.
  // NUC-01 (2026-11-23): textos NUEVOS, pendientes de aprobación del owner. No afirman qué
  // va a hacer el actuador (eso depende de la acción de la regla): sólo que la condición
  // no depende del sensor.
  CONDICION_SIN_EFECTO: (datos, nombres) =>
    datos.desenlace === "siempre"
      ? `Esta condición se cumple siempre, esté como esté el ${nombreDe(datos, "sensor", nombres)}: la regla no depende de él. Revisá la comparación.`
      : datos.desenlace === "nunca"
        ? `Esta condición no se cumple nunca, esté como esté el ${nombreDe(datos, "sensor", nombres)}: la regla no depende de él. Revisá la comparación.`
        : null,
  // 2026-11-29 (notebook): decía «El rango declarado en el catálogo…». «El catálogo» es jerga nuestra,
  // y el dato tampoco es siempre del fabricante (ver `condicion-numerica.ts`): se dice como propio.
  UMBRAL_FUERA_DE_RANGO: (datos, nombres) =>
    textos(datos, ["etiquetaCapacidad", "cantidadGuardada", "rangoEnTexto", "sensorDeRegla"])
      ? `Tecnia Bot considera que la lectura de ${campo(datos, "etiquetaCapacidad")} del ${nombreDe(datos, "sensorDeRegla", nombres)} va ${campo(datos, "rangoEnTexto")}. ${campo(datos, "cantidadGuardada")} queda fuera de ese rango: revisá el número de la regla.`
      : null,
  MAGNITUD_INCOMPATIBLE: (datos, nombres) =>
    textos(datos, ["etiquetaCapacidad", "cantidadGuardada", "sensorDeRegla"])
      ? `La regla compara la lectura de ${campo(datos, "etiquetaCapacidad")} del ${nombreDe(datos, "sensorDeRegla", nombres)} con ${campo(datos, "cantidadGuardada")}, que no es una unidad de ${campo(datos, "etiquetaCapacidad")}. Elegí una unidad que corresponda.`
      : null,
  CAPACIDAD_INEXISTENTE_EN_CATALOGO: (datos, nombres) =>
    textos(datos, ["sensorDeRegla"]) ? `El ${nombreDe(datos, "sensorDeRegla", nombres)} ya no ofrece la medición que usa esta regla. Elegí otra condición.` : null,
}

/** Todos los campos están y son texto no vacío. */
function textos(datos: Datos, claves: readonly string[]): boolean {
  return claves.every((k) => typeof datos[k] === "string" && datos[k] !== "")
}

/**
 * `codigo` → texto llano, o `null` si el código no está en la tabla (fail-closed: el
 * browser muestra la fila cruda). `datos` es `motivo.datos`, ya combinado por el
 * llamador con `motivo.entidad` cuando corresponde (ver
 * `snapshot-a-vista.ts::datosParaExplicacion`) — esta función nunca mira `entidad`
 * directamente, sólo el objeto plano que ya le llega.
 */
export function explicacionDeMotivo(codigo: string, datos: Datos | undefined, nombres: ResolverNombreDeComponente): string | null {
  const plantilla = PLANTILLAS[codigo]
  if (!plantilla) return null
  return plantilla(datos ?? {}, nombres)
}
