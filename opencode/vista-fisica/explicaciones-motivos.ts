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

/** «330 Ω» si el motivo trae el valor de la resistencia de base en ohm; `null` si no (no se inventa). */
function ohmDe(datos: Datos): string | null {
  const valor = datos.valor as { valor?: unknown; unidad?: unknown } | undefined
  return valor && typeof valor.valor === "number" && valor.unidad === "ohm" ? `${numeroEsAR(valor.valor)} Ω` : null
}

/** «a la base» / «al emisor»: la pata del transistor, con su artículo. */
const PATA_DEL_TRANSISTOR: Readonly<Record<string, string>> = { base: "a la base", emisor: "al emisor", colector: "al colector" }

/**
 * Llave con transistor (L3): una frase por `causa` de `llave-transistor` y `diodo-de-rueda-libre`.
 * Textos PROPUESTOS, sin aprobar. `{pieza}` es el nombre de la carga; nada más que los datos del motivo.
 */
function textoDeLlave(datos: Datos, nombres: ResolverNombreDeComponente): string | null {
  const pieza = nombreDe(datos, "componente", nombres)
  const ohm = ohmDe(datos)
  switch (datos.causa) {
    case "sin-llave":
      if (typeof datos.transistoresEnProyecto === "number" && datos.transistoresEnProyecto > 0) return `Hay un transistor en el proyecto, pero la pata − del ${pieza} no está unida a su colector.`
      return `El ${pieza} no puede ir directo al pin: pide más corriente de la que da la placa. Va con una llave de transistor: la pata − del ${pieza} al colector, el emisor a GND, y el pin a la base a través de una resistencia${ohm === null ? "" : ` de ${ohm}`}.`
    case "pata-equivocada": {
      const pata = typeof datos.rol === "string" ? PATA_DEL_TRANSISTOR[datos.rol] : undefined
      return pata === undefined ? null : `La pata − del ${pieza} está unida ${pata} del transistor. Tiene que ir al colector.`
    }
    case "compartida":
      return datos.requisito === "llave-transistor"
        ? `El ${pieza} comparte el transistor con ${nombreDe(datos, "compartidaCon", nombres)}. Cada carga lleva su propia llave.`
        : `El ${pieza} comparte el diodo con ${nombreDe(datos, "compartidaCon", nombres)}. Cada carga lleva el suyo.`
    // Fix de la revisión del 2026-12-05: lo que sobra en la pata de la carga (otra pieza, otro
    // transistor u otro diodo, o la carga unida consigo misma). Mismo texto en los dos requisitos.
    case "pata-de-control-con-otra-conexion":
      return `La pata − del ${pieza} va sólo al colector de su transistor y al ánodo de su diodo, y a nada más.`
    case "colector-con-otra-conexion":
      return `El colector del transistor del ${pieza} va sólo a la pata − del ${pieza}, y a nada más.`
    case "sin-resistencia-de-base":
      return `Falta la resistencia entre el pin y la base del transistor. Sin ella el pin entrega más corriente de la que aguanta y se puede dañar.${ohm === null ? "" : ` Poné una de ${ohm}.`}`
    case "base-con-otra-conexion":
      return `La base del transistor del ${pieza} está unida a algo más que su resistencia. La base va sólo a la resistencia, y la resistencia al pin.`
    case "resistencia-de-base-compartida":
      return `La resistencia de la base del ${pieza} la comparte con otra pieza. Una pata va a la base y la otra al pin, y a nada más.`
    case "resistencia-de-base-puenteada":
      return `La resistencia de la base del ${pieza} tiene las dos patas en el mismo lugar. Una pata va a la base y la otra al pin, y a nada más.`
    case "resistencia-de-base-sin-pata-libre":
      return `La resistencia de la base del ${pieza} tiene la otra pata ocupada. Una pata va a la base y la otra al pin, y a nada más.`
    case "emisor-con-otra-conexion":
      return `El emisor del transistor va sólo a GND. Así como está, la corriente del ${pieza} no pasa por la llave.`
    case "sin-diodo":
      return `Al ${pieza} le falta el diodo entre sus dos patas. Cada vez que se apaga, su bobina devuelve un golpe de tensión, y sin el diodo ese golpe puede quemar el transistor. Poné el diodo con la raya del lado de los 5 V.`
    case "al-reves":
      return `El diodo del ${pieza} está al revés. La raya tiene que quedar del lado de los 5 V. Así como está, cuando se prende, la corriente pasa por el diodo y puede quemar el transistor.`
    case "diodo-con-otra-conexion":
      return `El diodo del ${pieza} va con el ánodo a la pata − del ${pieza} y con la raya a 5 V, y a nada más.`
    default:
      return null
  }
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
    // Llave con transistor (L3): textos PROPUESTOS (DISENO-LLAVE-TRANSISTOR.md §2.4), pendientes de
    // aprobación del dueño; el código estructurado es la verdad. Van ANTES que las ramas de NUC-03
    // porque comparten la causa «compartida» y no dicen lo mismo.
    if (datos.requisito === "llave-transistor" || datos.requisito === "diodo-de-rueda-libre") return textoDeLlave(datos, nombres)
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
    // Fix de la revisión del 2026-12-05: el armado tiene algo de más (la señal de otro pin, otra
    // pieza, o el componente unido consigo mismo). Texto aprobado por el dueño el 2026-12-05.
    if (datos.causa === "con-otra-conexion") {
      const pieza = nombreDe(datos, "componente", nombres)
      return `El ${pieza} tiene algo unido de más. Va así y nada más: el pin a su propia resistencia, la resistencia al ${pieza}, y ninguna otra conexión.`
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
  // Familia E, fila E1 (2026-12-06): texto PROPUESTO, pendiente de aprobación del dueño; el código
  // estructurado es la verdad. Las tensiones se dicen sólo si el motivo las trae como números.
  ALIMENTACION_FUERA_DE_RIEL: (datos, nombres) => {
    const riel = typeof datos.tension === "number" ? `${campo(datos, "riel")} (${numeroEsAR(datos.tension)} V)` : campo(datos, "riel")
    const otro = typeof datos.otraTension === "number" ? `${campo(datos, "otroRiel")} (${numeroEsAR(datos.otraTension)} V)` : campo(datos, "otroRiel")
    return `El ${nombreDe(datos, "componente", nombres)} se alimenta de ${riel}, y su pata de alimentación (${campo(datos, "terminal")}) quedó unida al ${nombreDe(datos, "unidoA", nombres)}, que va a ${otro}. Así la pieza recibe otra tensión y dos alimentaciones de la placa quedan unidas. Sacá esa conexión.`
  },
  // Familia E, fila E1 (2026-12-06): el código estructurado es la verdad. El dueño pidió que diga
  // claro que con el divisor puede NO MEDIR NADA, no sólo medir mal. Texto propuesto por la revisión
  // del 2026-12-06: «El RCWL-1601 ya trabaja a 3,3 V y no lleva divisor en Echo. Con el divisor, la
  // señal queda tan baja que la placa puede no verla, y el sensor no mide nada. Sacá las dos
  // resistencias y uní Echo directo al pin.» Se conserva la interpolación que ya había: el nombre
  // de la pieza sale del anexo («Sensor ultrasónico RCWL-1601 (3,3 V)»), la tensión del motivo y la
  // pata es el id del terminal («echo», en minúscula). «Queda» y no «puede quedar»: el motivo sólo
  // sale si la cuenta ya dio debajo del umbral de alto de la placa. Sin las dos tensiones como
  // números no hay texto honesto: `null`.
  ADAPTACION_DE_NIVEL_DE_MAS: (datos, nombres) =>
    typeof datos.tensionEntregada === "number" && typeof datos.tensionLogica === "number"
      ? `El ${nombreDe(datos, "componente", nombres)} ya trabaja a ${numeroEsAR(datos.tensionEntregada)} V y no lleva divisor en ${campo(datos, "terminal")}. Con el divisor, la señal queda tan baja que la placa puede no verla, y el sensor no mide nada. Sacá las dos resistencias y uní ${campo(datos, "terminal")} directo al pin.`
      : null,
  PIN_STRAPPING: (datos) => `${campo(datos, "pin")} participa del arranque de la placa: puede molestar al encenderla.`,
  // CK-CG1 (R4): texto PROPUESTO para revisión de producto; el código estructurado es la verdad.
  PIN_STRAPPING_PULLUP_EXTERNO: (datos, nombres) =>
    `${campo(datos, "pin")} decide cómo arranca la placa, y la señal del ${nombreDe(datos, "componente", nombres)} queda en alto por su resistencia de pull-up: así la placa puede no arrancar. Elegí otro pin.`,
  // CK-FAMILIA-A: texto PROPUESTO, pendiente de aprobación del dueño; el código estructurado es la verdad.
  PIN_ARRANQUE_CON_CONTACTO: (datos, nombres) =>
    `${campo(datos, "pin")} decide cómo arranca la placa: si el ${nombreDe(datos, "componente", nombres)} está cerrado al encenderla, la placa no corre el programa. Elegí otro pin.`,
  // Llave con transistor (L1): texto PROPUESTO, pendiente de aprobación del dueño; el código estructurado es la verdad.
  PIN_ACTIVA_CARGA_AL_ARRANCAR: (datos, nombres) =>
    `${campo(datos, "pin")} queda en alto mientras la placa arranca, antes de que corra el programa: el ${nombreDe(datos, "componente", nombres)} se prendería solo cada vez que la enchufás o la reseteás. Elegí otro pin.`,
  // Lectura analógica (decisión del dueño, 2026-12-05): texto PROPUESTO, pendiente de aprobación del
  // dueño; el código estructurado es la verdad.
  PIN_CON_SALIDA: (datos, nombres) =>
    `El ${nombreDe(datos, "componente", nombres)} va en un pin que sólo puede leer, y ${campo(datos, "pin")} también puede ser salida: si el programa lo usara como salida, la pieza le podría hacer pasar corriente de más. Elegí un pin de sólo lectura.`,
  // Catálogo 2.16.0: texto PROPUESTO, pendiente de aprobación del dueño; el código estructurado es la verdad.
  // No habla de contactos: la pieza deja el pin en bajo sin que nada se cierre (el Echo del HC-SR04).
  PIN_ARRANQUE_EN_BAJO: (datos, nombres) =>
    `El ${nombreDe(datos, "componente", nombres)} no puede ir al ${campo(datos, "pin")}: mientras no mide, deja ese pin en bajo, y si la placa arranca así entra en modo de descarga y tu programa no corre. Elegí otro pin.`,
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
