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
    return texto === undefined ? null : texto.replace("{pieza}", nombreDe(datos, "componente", nombres))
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
