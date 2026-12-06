// Registros de vocabulario del catálogo — Component Knowledge F2a (CK-01 / CK-06,
// `component-knowledge/18_F2A_SCOPE.md` §2 F2a-1).
//
// Los vocabularios que el catálogo usa para describir piezas (magnitudes, unidades, roles
// de terminal, tipos eléctricos, direcciones y clases) son DATOS, y los tipos TS de
// `catalogo.ts` se DERIVAN de acá (`keyof typeof`, `(typeof X)[number]`). Antes eran uniones
// cerradas en `catalogo.ts` copiadas a mano en la admisión (`conocimiento/admision.ts`).
// Ahora hay una sola fuente: agregar un valor es agregar un dato acá, y `typecheck` sigue
// atrapando un typo en los datos de las piezas.
//
// Los ids son API PERSISTIDA (la IR guarda `umbral.unidad`, `umbral.magnitud`): nunca se
// renombran ni se reinterpretan (CTR-008). El código UCUM y el símbolo son atributos de la
// unidad, no su id (CK-06).
//
// Fuera del hash semántico en esta etapa: la proyección de identidad
// (`catalogo.ts::proyeccionSemanticaCatalogo`) no lee este archivo, igual que antes no leía
// las uniones de tipos ni la tabla de la admisión. Entran al hash en el cambio coordinado
// de catálogo, no acá.
//
// Puro, sin I/O, sin nombres de componentes ni de renderer.

import { congelarProfundo } from "../canonico.ts"

/** Unidades. id interno (persistido) → código UCUM (unitsofmeasure.org) + símbolo SI. */
export const UNIDADES = congelarProfundo({
  celsius: { ucum: "Cel", simbolo: "°C" },
  fahrenheit: { ucum: "[degF]", simbolo: "°F" },
  cm: { ucum: "cm", simbolo: "cm" },
  porcentaje: { ucum: "%", simbolo: "%" },
  ninguna: { ucum: "1", simbolo: "" },
  ohm: { ucum: "Ohm", simbolo: "Ω" },
  volt: { ucum: "V", simbolo: "V" },
  // CK-CG1: para restricciones de uso con tiempo (período mínimo entre lecturas, espera tras el
  // encendido). UCUM `s`.
  segundo: { ucum: "s", simbolo: "s" },
  // CK-SERVO: la posición de un servo. UCUM `deg`.
  grado: { ucum: "deg", simbolo: "°" },
} as const)

export type IdUnidad = keyof typeof UNIDADES

/**
 * Magnitudes y las unidades en que se pueden expresar. La información de la magnitud va en
 * la magnitud, nunca en la unidad (BIPM, SI Brochure §5.4.7): la humedad relativa es
 * magnitud `humedad` en `porcentaje`, no una unidad "%RH".
 */
export const MAGNITUDES = congelarProfundo({
  temperatura: { unidades: ["celsius", "fahrenheit"] },
  distancia: { unidades: ["cm"] },
  humedad: { unidades: ["porcentaje"] },
  estadoBooleano: { unidades: ["ninguna"] },
  porcentaje: { unidades: ["porcentaje"] },
  resistencia: { unidades: ["ohm"] },
  tension: { unidades: ["volt"] },
  tiempo: { unidades: ["segundo"] },
  angulo: { unidades: ["grado"] },
} as const satisfies Record<string, { readonly unidades: readonly IdUnidad[] }>)

export type IdMagnitud = keyof typeof MAGNITUDES

/**
 * Qué es una pata (dominio), no cómo se comporta eléctricamente.
 *
 * Llave con transistor (L2): `base`, `colector` y `emisor` son las tres patas de un transistor
 * bipolar. El evaluador de la llave busca las patas por estos roles, nunca por id de terminal.
 */
export const ROLES_DE_TERMINAL = congelarProfundo(["alimentacion", "tierra", "senal", "anodo", "catodo", "base", "colector", "emisor"] as const)

/** Tipo eléctrico de un terminal. `riel-fijo` = no acepta un GPIO lógico (D-04). */
export const ELECTRICAS = congelarProfundo(["digital", "analogica", "riel-fijo"] as const)

/** Sentido eléctrico real de un terminal asignable. */
export const DIRECCIONES = congelarProfundo(["entrada", "salida", "bidireccional"] as const)

/**
 * CK-CG1: CÓMO obtiene físicamente una pieza una capacidad (`catalogo.ts::LecturaDeCapacidad`).
 * Sólo lo necesario hoy: una capacidad sin `lectura` se lee por el nivel de su terminal (la
 * derivación por topología de Codegen S1); `protocolo` = la pieza habla un protocolo de
 * PROTOCOLOS_DE_LECTURA. Familias futuras (I2C, SPI, UART…) se agregan acá con evidencia.
 *
 * Lectura analógica (tanda 3 de la meta de 30 piezas, forma B del diseño del 2026-12-04):
 * `analogica` = la pieza entrega una TENSIÓN en un terminal y la placa la convierte en un número
 * con su conversor. La pieza no dice cómo se lee (eso es de cada placa): dice qué significa lo que
 * entrega, con una curva de `CURVAS_ANALOGICAS`.
 */
export const MECANISMOS_DE_LECTURA = congelarProfundo(["protocolo", "analogica"] as const)

/**
 * Lectura analógica (forma B): cómo se pasa de lo que entrega el conversor de la placa a la
 * magnitud de la capacidad. Es un hecho de la pieza, nunca una implementación: sin fórmulas en C++
 * ni nombres de funciones. Cada forma dice sobre qué ENTRADA está definida.
 *
 * - `proporcional`: la magnitud es lineal en la ESCALA del conversor, entre dos puntos que declara
 *   la pieza. La escala es la fracción del tope del conversor: lectura / tope, de 0 a 1 (en una
 *   placa con tope 4095, la lectura 4095 es la escala 1). No es una medición física: no dice volts
 *   ni el giro de una perilla, dice qué tan arriba está la lectura en la escala de la placa
 *   (decisión D3 del dueño, 2026-12-04: «porcentaje de la escala»). Una curva que baja se declara
 *   con el valor más alto en la escala 0: el sentido sale del dato, no de un campo aparte.
 * - `lineal-en-tension` (LM35, 2026-12-05): la magnitud es lineal en la TENSIÓN ABSOLUTA que
 *   entrega la pieza, en volts, entre dos puntos que declara la pieza. A diferencia de
 *   `proporcional`, no depende de la tensión con que se alimenta la pieza ni del tope del
 *   conversor: la placa tiene que medir volts de verdad (decisión D4 del dueño: milivoltios
 *   calibrados). Una placa que sólo sabe dar cuentas no puede leerla.
 *
 * Entra al hash: lo que significa cada forma es semántica del catálogo.
 */
export const CURVAS_ANALOGICAS = congelarProfundo({
  proporcional: { entrada: "escala" },
  "lineal-en-tension": { entrada: "tension" },
} as const satisfies Record<string, { readonly entrada: string }>)

/**
 * CK-CG1: protocolos por los que una pieza ENTREGA una capacidad. Es un hecho de la pieza (qué
 * habla), nunca una implementación: sin librerías, clases, llamadas ni código. Un backend
 * elige su driver por este id, nunca por el id del componente.
 *
 * - `bus-unico-am2302`: formato de datos AM2302/DHT22 sobre un bus de un solo cable; el
 *   microcontrolador inicia cada lectura llevando el bus a bajo (Aosong, Manual AM2302 v1.1,
 *   §7.2 y §7.4). Otro formato (p. ej. el del DHT11) sería OTRO protocolo, no una variante.
 * - `bus-unico-dht11` (CK-CG2): formato de trama del chip DHT11 (ASAIR/Aosong) sobre el mismo
 *   bus de un cable. Difiere del AM2302 en lo que define al protocolo: el host inicia con el bus
 *   al menos 18 ms en bajo (no 0,8 ms) y los 40 bits son cuatro bytes entero/decimal más la
 *   suma de control, no dos enteros de 16 bits ×0,1 (Aosong, DHT11 Product Manual V1.3,
 *   2017-03-31, comunicación serie y tabla 10). Nombra el formato del chip, no la pieza del
 *   catálogo: cualquier pieza que hable este formato declara este id.
 * - `pulso-eco` (CK-HCSR04): la medición NO llega por una trama de bits. El microcontrolador
 *   dispara por un terminal (un pulso en alto de más de 10 µs) y la pieza responde por OTRO
 *   terminal con un pulso en alto cuyo ANCHO es la medición: el tiempo de ida y vuelta del
 *   sonido (AccuDIY, HC-SR04 Manual, 2011; Cytron, HC-SR04 User's Manual V1.0, 2013, §5.0). Es
 *   otra familia, no un bus de un cable: usa dos terminales con sentido fijo
 *   (`LecturaDeCapacidad.terminalDeDisparo` + `terminal`).
 */
export const PROTOCOLOS_DE_LECTURA = congelarProfundo({
  "bus-unico-am2302": { familia: "bus-unico" },
  "bus-unico-dht11": { familia: "bus-unico" },
  "pulso-eco": { familia: "pulso-eco" },
} as const satisfies Record<string, { readonly familia: string }>)

/** Clase funcional de un componente. */
/**
 * Codegen servo: protocolos por los que el microcontrolador le ESCRIBE un estado a una pieza
 * (`catalogo.ts::EscrituraDeAccion`). Igual que los de lectura: es un hecho de la pieza (qué
 * entiende), nunca una implementación. Un backend elige su driver por este id.
 *
 * - `pulso-de-posicion`: la pieza recibe por un terminal un pulso en alto que se repite con un
 *   período fijo; el ANCHO del pulso es la posición pedida, lineal entre dos anchos que la pieza
 *   declara (Kjell & Company, hoja del artículo 87897: «50 Hz / 20 ms square wave», 1 ms = 0°,
 *   1,5 ms = 90°, 2 ms = 180°). Es el control de un servo de radiocontrol.
 */
export const PROTOCOLOS_DE_ESCRITURA = congelarProfundo({
  "pulso-de-posicion": { familia: "pulso-de-posicion" },
} as const satisfies Record<string, { readonly familia: string }>)

/**
 * Escritura por nivel (N1): CÓMO recibe una pieza el estado de una acción
 * (`catalogo.ts::EscrituraDeAccion`). `protocolo` = la pieza entiende un protocolo de
 * PROTOCOLOS_DE_ESCRITURA; `nivel` = la pieza mira el nivel de un terminal, y ELLA declara qué
 * nivel es cada acción. Una pieza sin `escritura` sigue por la derivación de topología (un LED).
 *
 * Estos dos registros no entran al hash por sí solos: entra la `escritura` de la pieza que los usa.
 */
export const MECANISMOS_DE_ESCRITURA = congelarProfundo(["protocolo", "nivel"] as const)

/**
 * Escritura por nivel (N1): los dos niveles lógicos de un terminal digital. Es el dato eléctrico
 * de la pieza, en palabras; cómo se escribe en un programa lo decide cada backend.
 */
export const NIVELES_LOGICOS = congelarProfundo(["alto", "bajo"] as const)

/**
 * CK-SERVO: avisos que una pieza puede declarar sobre sí misma. Un aviso NO bloquea: es un hecho
 * que el alumno tiene que saber y que el motor no puede comprobar. Entra al hash con la pieza.
 * - `alimentacion-no-garantizada`: la pieza puede pedir más corriente de la que entrega el riel
 *   de la placa del que se alimenta. Tecnia Bot no modela corriente, así que no lo calcula: avisa.
 * - `patas-segun-modelo` (llave con transistor, L2): el orden físico de las patas depende del modelo
 *   y del fabricante (el PN2222A de onsemi es E-B-C, el BC547 de onsemi es C-B-E). El motor no ve
 *   qué pieza hay en la mesa: avisa que hay que leerlo antes de pincharla.
 * - `montaje-invertido-no-detectable` (LDR suelta, 2026-12-05): la pieza y su resistencia fija
 *   pueden quedar cambiadas de lugar en la protoboard y la IR no lo ve (deuda D2-MONTAJE-01): la
 *   lectura anda, pero al revés. Es el texto de autocontrol del addendum «sueltas primero» §3.5 (i).
 *   El registro NO entra al hash (sólo los avisos que declara cada pieza).
 * - `exactitud-limitada` (LM35, pedido del dueño del 2026-12-05): lo que mide la pieza en la placa
 *   puede correrse varios grados del valor real, y eso no lo corrige ni lo ve el programa. Una regla
 *   puede activarse antes o después del número que dice. El texto (por pieza) recomienda la pieza
 *   precisa que hay en el catálogo.
 */
export const AVISOS_DE_COMPONENTE = congelarProfundo(["alimentacion-no-garantizada", "patas-segun-modelo", "montaje-invertido-no-detectable", "exactitud-limitada"] as const)

export const CLASES = congelarProfundo(["sensor", "actuador", "pasivo", "entrada"] as const)

/** Unidades válidas para `magnitud`, o `[]` si la magnitud no está registrada. */
export function unidadesDeMagnitud(magnitud: string): readonly string[] {
  return Object.hasOwn(MAGNITUDES, magnitud) ? MAGNITUDES[magnitud as IdMagnitud].unidades : []
}
