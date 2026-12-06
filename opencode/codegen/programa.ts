// Codegen MVP, Slice 1 — generación del programa (IR → C++ Arduino + platformio.ini).
//
// Una PROYECCIÓN de la IR, igual que la vista física o Blockly: la IR dice QUÉ, este backend
// decide CÓMO. `generarPrograma` es pura: misma IR + mismo catálogo → mismos bytes. No muta el
// proyecto, no lee reloj ni disco, no compila ni carga (eso es la tool `platformio`). No la usa
// el agente todavía (Slice 1b).
//
// Gate, en este orden, y nunca archivos parciales:
//   1. el proyecto está `listo` (validarProyecto + derivarReadiness);
//   2. la placa y cada tipo de componente del proyecto tienen admisión eléctrica oficial
//      PARA ESA PLACA (la autoridad es `conocimiento/admision.ts`, no se duplica);
//   3. el backend sabe derivar cada lectura, cada escritura, cada reposo y cada pin.
// Los errores son del backend (`CODEGEN_*`), no motivos del proyecto: el Engine no conoce
// el codegen.
//
// Programa generado: cooperativo, sin `delay`. `setup` configura los pines usados y deja cada
// actuador controlado en su reposo; `loop` lee una vez cada (sensor, capacidad) y escribe cada
// actuador. Multi-Rule Safety garantiza un solo dueño por actuador en un proyecto listo, así que
// el estado de cada salida es una función de las lecturas: sin prioridades ni conflictos.
//
// Slice 2 — lecturas por PROTOCOLO. Si Component Knowledge declara cómo se obtiene la capacidad
// (`lecturaDeCapacidad`), el backend se elige por ese protocolo (`protocolos.ts`), nunca por el
// tipo de componente; si no declara nada, la lectura se deriva de la topología (Slice 1).
// - Tiempos: la primera lectura espera `esperaTrasEncendido` y entre intentos pasa al menos
//   `periodoMinimo`, ambos de Component Knowledge, con `millis()` (sin bloquear el `loop`).
// - Lectura VÁLIDA o INVÁLIDA (D3 = A): sin una lectura válida (antes de la primera o si el
//   último intento falló) la condición NO se cumple y el actuador queda en su reposo; un fallo
//   invalida la lectura anterior, que nunca se reutiliza. No es estado de la IR: es del backend.

import type { Comparador, Componente, Proyecto } from "../nucleo/ir.ts"
import type { Motivo } from "../nucleo/motivos.ts"
import type { Cantidad, Capacidad, ComponenteCatalogo, CurvaAnalogica, NivelLogico, PropiedadDeclarada } from "../nucleo/catalogo.ts"
import type { Placa } from "../nucleo/placas.ts"
import { complementoDeAccion } from "../nucleo/catalogo.ts"
import { derivarReadiness, validarProyecto } from "../nucleo/validar.ts"
import { compararIdsLocales, ordinalPorTipo } from "../nucleo/id.ts"
import type { ComponentKnowledge } from "../conocimiento/conocimiento.ts"
import { admitirComponente, admitirPlaca, compatibilidadRevisada, REVISIONES_DEL_ANEXO, type RevisionesElectricas } from "../conocimiento/admision.ts"
import { derivarEscritura, derivarLectura, pinArduino, type Lectura, type NivelDigital, type PinArduino } from "./derivaciones.ts"
import {
  RechazoDeEmision,
  UINT32_MAX,
  UINT8_MAX,
  atomo,
  cadena,
  comentario,
  cpp,
  crearNombres,
  entero,
  expresionDeBackend,
  flotante,
  idLocal,
  lineaDeBackend,
  nombreDePin,
  numero,
  palabra,
  texto,
  unirLineas,
  type CodigoRechazoDeEmision,
  type Linea,
} from "./emision.ts"
import { renderizarPlatformioIni } from "./platformio-ini.ts"
import { BACKENDS_DE_PROTOCOLO, backendDeProtocolo, type BackendDeProtocolo, type CampoDeProtocolo } from "./protocolos.ts"
import { BACKENDS_DE_ESCRITURA, backendDeEscritura, type BackendDeEscritura } from "./escrituras.ts"
import { BACKENDS_DE_CONVERSOR, backendDeConversor, bitsDelTope, type AtenuacionDeConversor, type BackendDeConversor } from "./conversores.ts"
import { decimalesDe, lecturaParaValor, umbralAnalogico, valorParaMostrar, type ValorParaMostrar } from "./umbral-analogico.ts"

export type CodigoErrorCodegen =
  | "CODEGEN_PROYECTO_NO_LISTO"
  | "CODEGEN_NO_ADMITIDO"
  | "CODEGEN_SIN_LECTURA"
  | "CODEGEN_SIN_ESCRITURA"
  | "CODEGEN_REPOSO_NO_DECLARADO"
  | "CODEGEN_PIN_NO_DERIVABLE"
  | "CODEGEN_UMBRAL_NO_CONVERTIBLE"
  | "CODEGEN_CONVERSION_NO_MONOTONA"
  /** S2: la capacidad declara un protocolo de lectura que este backend no implementa. */
  | "CODEGEN_PROTOCOLO_SIN_BACKEND"
  /** S2: la lectura declarada no se puede cumplir tal cual (terminal, campo del protocolo o tiempos). */
  | "CODEGEN_LECTURA_INCOHERENTE"
  /** Codegen servo: la pieza declara un protocolo de escritura que este backend no implementa para esa placa. */
  | "CODEGEN_ESCRITURA_SIN_BACKEND"
  /** Codegen servo: la escritura declarada no se puede cumplir tal cual (terminal, tiempos, propiedad, valor o canales; por nivel: terminal o nivel). */
  | "CODEGEN_ESCRITURA_INCOHERENTE"
  /**
   * U-5a: la señal de esa pieza sólo sale por los pines que la placa declara como salidas del
   * temporizador, y la pieza está en otro (o la placa no declara ninguno). `datos.pinesValidos`
   * trae cuáles sirven. Es un código aparte del anterior porque el arreglo es otro: mover un cable.
   */
  | "CODEGEN_PIN_SIN_TEMPORIZADOR"
  /**
   * Lectura analógica (corte 2): la pieza entrega una tensión y la placa no declara un conversor
   * que este backend sepa usar (o no se sabe para qué placa). `datos.placa` dice cuál.
   */
  | "CODEGEN_LECTURA_SIN_BACKEND"
  /**
   * Lectura analógica (corte 2): con lo que el conversor de la placa puede leer, la regla no se
   * cumpliría nunca (`datos.cumplen: "ninguna"`) o se cumpliría siempre (`"todas"`). Un programa
   * con una regla que nunca dispara sería un OK falso. `datos.valorEnCero`/`valorEnTope` dicen
   * entre qué valores puede medir la pieza en esa placa.
   */
  | "CODEGEN_UMBRAL_INALCANZABLE"
  /**
   * H-02: un dato no se puede escribir en el programa sin cambiar lo que el programa dice
   * (`CODEGEN_IDENTIFICADOR_INVALIDO`: un id de la IR o del catálogo no forma un identificador
   * C++; `CODEGEN_DATO_NO_EMITIBLE`: un texto, un número o un valor del `.ini` no entra en su
   * clase léxica). Los emite `emision.ts`; `datos` trae `clase`, `causa`, `campo` y `valor`.
   */
  | CodigoRechazoDeEmision

export interface ErrorCodegen {
  readonly codigo: CodigoErrorCodegen
  readonly datos: Readonly<Record<string, unknown>>
}

export interface ArchivosGenerados {
  readonly "platformio.ini": string
  readonly "src/main.cpp": string
}

/** Un tramo de `src/main.cpp`: números de línea desde 1, los dos extremos incluidos. */
export interface RangoDeLineas {
  readonly desde: number
  readonly hasta: number
}

/** Una cosa que `setup` hace con UN pin. `reposo` (la acción en que arranca) sólo va en una salida. */
export interface PasoDeInicio {
  /** `disparo` (pulso-eco): el pin por el que el programa le pide la medición a un sensor que responde por OTRO pin. */
  readonly papel: "entrada" | "bus" | "disparo" | "salida" | "medicion"
  readonly componente: string
  readonly pin: string
  readonly reposo?: string
  readonly lineas: RangoDeLineas
}

/**
 * Dónde quedó cada parte en `src/main.cpp` (2026-11-26). Lo usa la ventana para mostrar la
 * estructura del programa en los bloques («al iniciar» / «por siempre») y para marcar qué líneas
 * salen de qué regla.
 *
 * Los números se anotan EN LA MISMA PASADA que escribe cada línea (`renderizarMain`): no se
 * buscan después en el texto. Buscarlos sería un segundo lector del programa, que puede
 * equivocarse sin que el programa cambie (un comentario que contenga «void loop», por ejemplo).
 * Sólo trae ids y números: las palabras las pone quien lo muestra.
 */
export interface MapaDelPrograma {
  /** `void setup() {` … `}`, y lo que hace adentro, en el orden en que lo hace. */
  readonly alIniciar: { readonly lineas: RangoDeLineas; readonly pasos: readonly PasoDeInicio[] }
  /** `void loop() {` … `}`. */
  readonly porSiempre: { readonly lineas: RangoDeLineas }
  /** Por regla, las líneas de `loop` que deciden y escriben su salida (las lecturas son compartidas y no van). */
  readonly reglas: readonly { readonly regla: string; readonly lineas: RangoDeLineas }[]
}

export type ResultadoGeneracion =
  | { readonly ok: true; readonly archivos: ArchivosGenerados; readonly environment: string; readonly advertencias: readonly Motivo[]; readonly mapa: MapaDelPrograma }
  | { readonly ok: false; readonly error: ErrorCodegen }

export interface OpcionesGeneracion {
  /** Revisiones eléctricas a consultar; por defecto, el anexo de Component Knowledge. */
  readonly revisiones?: RevisionesElectricas
  /** Backends de lectura por protocolo; por defecto, los de `protocolos.ts`. */
  readonly protocolos?: Readonly<Record<string, BackendDeProtocolo>>
  /** Backends de escritura por protocolo; por defecto, los de `escrituras.ts`. */
  readonly escrituras?: Readonly<Record<string, readonly BackendDeEscritura[]>>
  /** Backends de lectura analógica por conversor; por defecto, los de `conversores.ts`. */
  readonly conversores?: readonly BackendDeConversor[]
}

const falla = (codigo: CodigoErrorCodegen, datos: Readonly<Record<string, unknown>>): ResultadoGeneracion => ({ ok: false, error: { codigo, datos } })

// ════════════════════════════════════════════════════════════════════════════════════
// Umbral en la unidad de la lectura
// ════════════════════════════════════════════════════════════════════════════════════

export type ResultadoUmbral = { readonly ok: true; readonly valor: number; readonly unidad: string } | { readonly ok: false; readonly error: ErrorCodegen }

/**
 * El umbral de la IR expresado en la unidad en que se lee la capacidad (la que declara el
 * catálogo). La conversión es la de Component Knowledge (`convertirParaCapacidad`, normalizada),
 * en tiempo de generación: el firmware compara contra una constante, sin fórmula. La IR no
 * cambia. Guarda de monotonía: si la conversión no conserva el orden (convertir `v` y `v + 1`),
 * el comparador cambiaría de sentido, así que falla cerrado.
 */
export function umbralEnUnidadDeLectura(
  conocimiento: ComponentKnowledge,
  tipo: string,
  capacidad: Capacidad,
  umbral: { readonly valor: number; readonly unidad: string; readonly magnitud: string },
): ResultadoUmbral {
  const destino = capacidad.unidad
  if (destino === undefined || umbral.unidad === destino) return { ok: true, valor: umbral.valor, unidad: umbral.unidad }
  const datos = { tipo, capacidad: capacidad.id, unidad: umbral.unidad, unidadDestino: destino }
  const convertir = (valor: number) => conocimiento.convertirParaCapacidad(tipo, capacidad.id, { valor, unidad: umbral.unidad, magnitud: umbral.magnitud }, destino)
  const a = convertir(umbral.valor)
  if (!a.ok) return { ok: false, error: { codigo: "CODEGEN_UMBRAL_NO_CONVERTIBLE", datos: { ...datos, causa: a.error } } }
  const b = convertir(umbral.valor + 1)
  if (!b.ok || !(b.valor.valor > a.valor.valor)) return { ok: false, error: { codigo: "CODEGEN_CONVERSION_NO_MONOTONA", datos } }
  return { ok: true, valor: a.valor.valor, unidad: destino }
}

// ════════════════════════════════════════════════════════════════════════════════════
// Plan (todo lo que el programa necesita, ya resuelto y en orden canónico)
// ════════════════════════════════════════════════════════════════════════════════════

interface PinPlan {
  readonly componente: string
  readonly tipo: string
  readonly terminal: string
  readonly pin: string
  readonly arduino: PinArduino
}

/** Lectura por el nivel del pin, derivada de la topología (Slice 1). */
interface LecturaNivelPlan {
  readonly kind: "nivel"
  readonly sensor: string
  readonly capacidad: string
  readonly pin: PinPlan
  readonly lectura: Lectura
}

/** Un bus de protocolo: un terminal de un sensor, leído por un driver, con sus tiempos. */
interface BusPlan {
  readonly componente: string
  readonly terminal: string
  readonly protocolo: string
  readonly backend: BackendDeProtocolo
  readonly pin: PinPlan
  /** El pin del terminal de disparo, si el protocolo se dispara por otro terminal. */
  readonly pinDeDisparo?: PinPlan
  readonly esperaMs: number
  readonly periodoMs: number
  /** Los tiempos tal como los declara Component Knowledge, en segundos (para el comentario del programa). */
  readonly declarado: { readonly espera: number | null; readonly periodo: number }
}

/** Lectura por protocolo (Slice 2): un campo de los datos del bus; puede ser inválida. */
interface LecturaProtocoloPlan {
  readonly kind: "protocolo"
  readonly sensor: string
  readonly capacidad: string
  readonly pin: PinPlan
  readonly bus: BusPlan
  readonly campo: CampoDeProtocolo
}

/** Lectura analógica (corte 2): la suma de `muestras` conversiones de un pin, con el conversor de la placa. */
interface LecturaAnalogicaPlan {
  readonly kind: "analogica"
  readonly sensor: string
  readonly tipo: string
  readonly capacidad: string
  readonly pin: PinPlan
  readonly curva: CurvaAnalogica
  readonly conversor: ConversorResuelto
}

/**
 * Corte 4 (D5): cómo sale una lectura analógica por el puerto serie. `nombre`, `etiqueta` y
 * `simbolo` son los que ve el alumno (pasados a ASCII, ver `paraElMonitor`); `valor` es la recta de
 * la curva en enteros (`umbral-analogico.ts::valorParaMostrar`), `undefined` si no entra.
 */
interface ImpresionPlan {
  readonly nombre: string
  readonly etiqueta: string
  readonly simbolo: string
  readonly valor: ValorParaMostrar | undefined
  readonly haciaArriba: boolean
}

type LecturaPlan = LecturaNivelPlan | LecturaProtocoloPlan | LecturaAnalogicaPlan

interface SalidaPlan {
  readonly regla: string
  readonly actuador: string
  readonly pin: PinPlan
  readonly lectura: LecturaPlan
  readonly comparador: Comparador
  readonly umbral: number
  readonly unidad: string
  readonly umbralIR: { readonly valor: number; readonly unidad: string }
  /** Lectura analógica: el umbral ya pasado a la suma que compara el programa, entero. */
  readonly enSuma?: { readonly operador: ">=" | "<="; readonly limite: number; readonly lecturaDelUmbral: number; readonly lecturaExacta: boolean }
  readonly accion: string
  readonly reposo: string
  readonly escritura: EscrituraPlan
}

/** Cómo se escribe UNA salida: un nivel (LED) o una posición por pulso (servo), ya con sus números. */
type EscrituraPlan =
  | { readonly kind: "nivel"; readonly nivelObjetivo: NivelDigital; readonly nivelReposo: NivelDigital; readonly declarada: boolean }
  | {
      readonly kind: "posicion"
      readonly protocolo: string
      readonly backend: BackendDeEscritura
      readonly objetivo: PosicionPlan
      readonly reposo: PosicionPlan
      /** Los tiempos tal como los declara Component Knowledge, en segundos (para el comentario del programa). */
      readonly declarado: { readonly periodo: number; readonly pulsoEnMinimo: number; readonly pulsoEnMaximo: number }
    }

/** Una posición: el valor que trae la pieza (en la unidad que declara su tipo) y el pulso que le corresponde. */
interface PosicionPlan {
  readonly valor: number
  readonly unidad: string
  readonly pulsoUs: number
}

const claveLectura = (sensor: string, capacidad: string) => `${sensor}\u0000${capacidad}`
const claveBus = (componente: string, terminal: string, protocolo: string) => `${componente}\u0000${terminal}\u0000${protocolo}`

/** Microsegundos (al más cercano) de un tiempo declarado en una unidad UCUM `s`. Cero o negativo no es un tiempo de pulso. */
function microsegundos(conocimiento: ComponentKnowledge, cantidad: Cantidad | undefined): number | undefined {
  if (cantidad === undefined || cantidad.magnitud !== "tiempo" || !Number.isFinite(cantidad.valor) || cantidad.valor <= 0) return undefined
  const unidad = conocimiento.unidad(cantidad.unidad)
  if (!unidad.ok || unidad.valor.ucum !== "s") return undefined
  return Math.round(cantidad.valor * 1_000_000)
}

/** Milisegundos (redondeados hacia arriba: «al menos») de un tiempo declarado en una unidad UCUM `s`. */
function milisegundos(conocimiento: ComponentKnowledge, cantidad: Cantidad | undefined): number | undefined {
  if (cantidad === undefined || cantidad.magnitud !== "tiempo" || !Number.isFinite(cantidad.valor) || cantidad.valor < 0) return undefined
  const unidad = conocimiento.unidad(cantidad.unidad)
  if (!unidad.ok || unidad.valor.ucum !== "s") return undefined
  return Math.ceil(cantidad.valor * 1000)
}
const compararPorComponente = (a: { readonly componente: string; readonly terminal: string }, b: { readonly componente: string; readonly terminal: string }) =>
  compararIdsLocales(a.componente, b.componente) || (a.terminal < b.terminal ? -1 : a.terminal > b.terminal ? 1 : 0)

function pinDe(componente: Componente, terminal: string, placa: Placa): PinPlan | undefined {
  const pin = componente.pines[terminal]
  const registro = pin === null || pin === undefined ? undefined : placa.pines.find((p) => p.id === pin)
  const arduino = registro ? pinArduino(registro) : undefined
  if (pin === null || pin === undefined || arduino === undefined) return undefined
  return { componente: componente.id, tipo: componente.tipo, terminal, pin, arduino }
}

// ════════════════════════════════════════════════════════════════════════════════════
// El gate de soporte, sin proyecto (pasos 2 y 3)
//
// Son los pasos 2 y 3 del gate de `generarPrograma` como funciones puras que no necesitan un
// proyecto. `generarPrograma` las usa tal cual, y `generabilidad.ts` las compone para que el
// agente planifique con EL MISMO criterio: hay una sola fuente de verdad y ninguna tabla aparte.
// ════════════════════════════════════════════════════════════════════════════════════

/** Por qué el backend no soporta algo. Los `datos` no traen contexto de proyecto: lo agrega quien llama. */
export interface FallaDeSoporte {
  readonly codigo: CodigoErrorCodegen
  readonly datos: Readonly<Record<string, unknown>>
}

/** Paso 2, por tipo: el tipo tiene admisión oficial Y revisión eléctrica humana PARA ESA placa. */
export function admisionDeTipoEnPlaca(
  conocimiento: ComponentKnowledge,
  tipo: string,
  placa: string,
  revisiones: RevisionesElectricas = REVISIONES_DEL_ANEXO,
): { readonly admitido: boolean; readonly problemas: readonly string[] } {
  const informe = admitirComponente(conocimiento, tipo, revisiones)
  const revisadoParaLaPlaca = compatibilidadRevisada(tipo, placa, revisiones)
  const problemas = [...informe.problemas, ...(revisadoParaLaPlaca ? [] : [`electrico: sin revisión eléctrica humana para la placa "${placa}"`])]
  return { admitido: informe.officiallySupported && revisadoParaLaPlaca, problemas }
}

/** Cómo lee el backend una capacidad, sin pines todavía: por nivel (topología) o por un bus de protocolo. */
export type LecturaResuelta =
  | { readonly kind: "nivel"; readonly terminal: string; readonly lectura: Lectura }
  | {
      readonly kind: "protocolo"
      readonly terminal: string
      /** El terminal por el que se dispara la lectura, si el protocolo usa uno aparte. */
      readonly terminalDeDisparo?: string
      readonly protocolo: string
      readonly backend: BackendDeProtocolo
      readonly campo: CampoDeProtocolo
      readonly esperaMs: number
      readonly periodoMs: number
      /** Los tiempos tal como los declara Component Knowledge (para los datos de un error). */
      readonly tiempos: { readonly esperaTrasEncendido: Cantidad | null; readonly periodoMinimo: Cantidad }
    }
  /** Lectura analógica (corte 2): un terminal que entrega una tensión y la curva que dice qué significa. El conversor es de la placa (`resolverConversor`). */
  | { readonly kind: "analogica"; readonly terminal: string; readonly curva: CurvaAnalogica }

/** Lectura analógica: el conversor de UNA placa, ya con sus números. */
export interface ConversorResuelto {
  readonly backend: BackendDeConversor
  /**
   * El tope de una conversión. En escala, `Placa.adcMax`, con los bits que le corresponden; en
   * tensión (LM35), el techo de la zona de la atenuación elegida, en milivoltios, sin bits (los
   * milivoltios no dependen de la resolución).
   */
  readonly tope: number
  readonly bits?: number
  readonly muestras: number
  /** Sólo en tensión: la atenuación de ESTA lectura y cuántos volts vale una lectura. */
  readonly atenuacion?: AtenuacionDeConversor
  readonly voltsPorLectura?: number
}

/**
 * Lectura analógica, paso 3 por placa: el conversor que la placa declara y este backend sabe usar.
 * Sin placa, o con una placa que no declara ninguno, no hay backend (`CODEGEN_LECTURA_SIN_BACKEND`).
 * Si el tope de la placa no da una resolución en bits (de 1 a 16), o las muestras no entran en el
 * `uint16_t` del driver, el programa no puede cumplir lo que dice: falla cerrado
 * (`CODEGEN_LECTURA_INCOHERENTE`). Con esas dos cotas la suma más grande ya entra en 32 bits sin
 * signo (65535 × 65535 < 2^32): un chequeo aparte de la suma no podría fallar nunca (la mutación que
 * lo sacaba quedó verde), así que no está.
 */
export function resolverConversor(
  placa: Placa | undefined,
  contexto: { readonly tipo: string; readonly capacidad: string },
  backends: readonly BackendDeConversor[] = BACKENDS_DE_CONVERSOR,
  lectura?: { readonly curva: CurvaAnalogica; readonly rango?: Capacidad["rango"] },
): { readonly ok: true; readonly valor: ConversorResuelto } | { readonly ok: false; readonly falla: FallaDeSoporte } {
  // LM35 (2026-12-05): el backend se elige también por la ENTRADA de la curva. Una curva en tensión
  // absoluta sólo se lee con un conversor que dé tensión; si la placa no tiene uno, no hay backend.
  const entrada = lectura?.curva.forma === "lineal-en-tension" ? "tension" : "escala"
  const datos = { ...contexto, mecanismo: "analogica", placa: placa?.id ?? null, ...(entrada === "tension" ? { entrada } : {}) }
  const backend = placa && backendDeConversor(backends, placa.backends.platformio.conversores ?? [], entrada)
  if (!placa || !backend) return { ok: false, falla: { codigo: "CODEGEN_LECTURA_SIN_BACKEND", datos } }
  if (entrada === "tension") return conversorEnTension(backend, lectura, datos)
  const tope = placa.adcMax
  const bits = bitsDelTope(tope)
  const { muestras } = backend
  if (bits === undefined || !Number.isSafeInteger(muestras) || muestras < 1 || muestras > UINT16_MAX)
    return { ok: false, falla: { codigo: "CODEGEN_LECTURA_INCOHERENTE", datos: { ...datos, causa: "conversor", conversor: backend.conversor, tope, muestras } } }
  return { ok: true, valor: { backend, tope, bits, muestras } }
}

/**
 * LM35 (decisión del dueño del 2026-12-05: «atenuación de 2,5 dB para el LM35, por lectura»): el
 * conversor en tensión de UNA lectura. La atenuación es dato de cada lectura: la primera del backend
 * (la de menos error) cuya zona llega a la tensión más alta del rango que declara la capacidad. Para
 * el LM35 (2 a 100 °C, 10 mV/°C) eso es 1000 mV, y la de 2,5 dB llega a 1250: 2,5 dB. El techo de esa
 * zona es el tope del recorrido del umbral (REVISION-LM35-ESP32.md §3.3, punto 3: lo más alto que
 * devuelve el core no está en ninguna fuente; como la comparación es `suma >= K` o `suma <= K` y la
 * curva es una recta, una lectura más alta que el techo decide igual que el techo).
 * Falla cerrado (`CODEGEN_LECTURA_INCOHERENTE`) si la capacidad no declara rango, si ninguna
 * atenuación lo cubre, o si el backend no dice cuántos volts vale una lectura: sin esos datos el
 * programa compararía en una zona que no se puede afirmar.
 */
function conversorEnTension(
  backend: BackendDeConversor,
  lectura: { readonly curva: CurvaAnalogica; readonly rango?: Capacidad["rango"] } | undefined,
  datos: Readonly<Record<string, unknown>>,
): { readonly ok: true; readonly valor: ConversorResuelto } | { readonly ok: false; readonly falla: FallaDeSoporte } {
  const { muestras, voltsPorLectura } = backend
  const incoherente = (causa: string, extra: Readonly<Record<string, unknown>> = {}) =>
    ({ ok: false as const, falla: { codigo: "CODEGEN_LECTURA_INCOHERENTE" as const, datos: { ...datos, causa, conversor: backend.conversor, ...extra } } })
  if (!Number.isSafeInteger(muestras) || muestras < 1 || muestras > UINT16_MAX || voltsPorLectura === undefined || !lectura)
    return incoherente("conversor", { muestras })
  const rango = lectura.rango
  const enLosExtremos = rango ? [rango.min.valor, rango.max.valor].map((v) => lecturaParaValor(lectura.curva, v, voltsPorLectura)) : []
  if (enLosExtremos.length !== 2 || enLosExtremos.some((x) => x === undefined)) return incoherente("rango")
  const necesaria = Math.max(...(enLosExtremos as number[]))
  const atenuacion = (backend.atenuaciones ?? []).find((a) => Number.isSafeInteger(a.zona.maximo) && a.zona.maximo >= 1 && a.zona.maximo >= necesaria)
  if (!atenuacion) return incoherente("atenuacion", { necesaria, atenuaciones: (backend.atenuaciones ?? []).map((a) => a.nombre) })
  const tope = atenuacion.zona.maximo
  if (tope > UINT16_MAX) return incoherente("conversor", { tope })
  return { ok: true, valor: { backend, tope, muestras, atenuacion, voltsPorLectura } }
}

/**
 * Paso 3, lectura: si Component Knowledge declara cómo se obtiene la capacidad, el backend se
 * elige por ese PROTOCOLO. Si no declara nada, se deriva de la topología (Slice 1).
 */
export function resolverLectura(
  conocimiento: ComponentKnowledge,
  sensor: ComponenteCatalogo,
  capacidad: Capacidad,
  backends: Readonly<Record<string, BackendDeProtocolo>> = BACKENDS_DE_PROTOCOLO,
): { readonly ok: true; readonly valor: LecturaResuelta } | { readonly ok: false; readonly falla: FallaDeSoporte } {
  const fallo = (codigo: CodigoErrorCodegen, datos: Readonly<Record<string, unknown>>) => ({ ok: false as const, falla: { codigo, datos } })
  const contexto = { tipo: sensor.id, capacidad: capacidad.id }
  const declarada = conocimiento.lecturaDeCapacidad(sensor.id, capacidad.id)
  if (declarada === undefined) {
    // Sin mecanismo declarado: por el nivel del pin, si la topología lo permite (Slice 1).
    const derivada = derivarLectura(sensor, capacidad)
    if (!derivada) return fallo("CODEGEN_SIN_LECTURA", contexto)
    return { ok: true, valor: { kind: "nivel", terminal: derivada.terminal, lectura: derivada } }
  }
  // Un mecanismo que este backend no conoce no se trata como ninguno de los que conoce.
  const mecanismo: string = declarada.mecanismo
  // Lectura analógica (corte 2): acá sólo lo que no depende de la placa. El terminal tiene que ser
  // una entrada analógica (que va a un pin) y la curva, una que este backend sabe recorrer. El
  // conversor lo pone la placa (`resolverConversor`).
  if (declarada.mecanismo === "analogica") {
    const datosLectura = { ...contexto, mecanismo: declarada.mecanismo }
    const terminal = sensor.terminales.find((t) => t.id === declarada.terminal)
    if (!terminal || !terminal.asignable || terminal.electrica !== "analogica" || terminal.direccion !== "entrada")
      return fallo("CODEGEN_LECTURA_INCOHERENTE", { ...datosLectura, causa: "terminal", terminal: declarada.terminal })
    const curva = declarada.curva
    const forma: unknown = curva?.forma
    // LM35 (2026-12-05): una curva en tensión se recorre en volts. Que sus puntos estén en volts lo
    // dice el UCUM de su unidad (Component Knowledge), no un id escrito acá.
    const enVolts = (c: CurvaAnalogica) =>
      c.forma === "lineal-en-tension" && Array.isArray(c.puntos) && c.puntos.length === 2 && c.puntos.every((p) => { const u = conocimiento.unidad(p?.tension?.unidad); return u.ok && u.valor.ucum === "V" })
    if (forma !== "proporcional" && !(forma === "lineal-en-tension" && enVolts(curva))) return fallo("CODEGEN_LECTURA_INCOHERENTE", { ...datosLectura, causa: "curva", forma: curva?.forma ?? null })
    return { ok: true, valor: { kind: "analogica", terminal: terminal.id, curva } }
  }
  // Mecanismo declarado: el backend lo elige el PROTOCOLO, no el tipo de componente.
  if (declarada.mecanismo !== "protocolo") return fallo("CODEGEN_SIN_LECTURA", { ...contexto, mecanismo })
  const datosLectura = { ...contexto, protocolo: declarada.protocolo }
  const backend = backendDeProtocolo(backends, declarada.protocolo)
  if (!backend) return fallo("CODEGEN_PROTOCOLO_SIN_BACKEND", datosLectura)
  const terminal = sensor.terminales.find((t) => t.id === declarada.terminal)
  if (!terminal || !terminal.asignable || terminal.electrica !== backend.terminal.electrica || terminal.direccion !== backend.terminal.direccion)
    return fallo("CODEGEN_LECTURA_INCOHERENTE", { ...datosLectura, causa: "terminal", terminal: declarada.terminal })
  // El disparo: el backend lo necesita si y sólo si Component Knowledge lo declara. Un driver de
  // un pin con un disparo declarado (o al revés) no se genera: falla cerrado. Alcanza con la forma
  // eléctrica y la dirección: un terminal digital siempre va a un pin, y no puede ser el mismo de
  // la lectura porque el backend pide direcciones distintas para cada uno (dos condiciones más
  // acá no podrían fallar nunca: la verificación por mutación las mostró como adorno).
  const disparo = declarada.terminalDeDisparo === undefined ? undefined : sensor.terminales.find((t) => t.id === declarada.terminalDeDisparo)
  const disparoCoherente = backend.disparo
    ? disparo !== undefined && disparo.electrica === backend.disparo.electrica && disparo.direccion === backend.disparo.direccion
    : declarada.terminalDeDisparo === undefined
  if (!disparoCoherente) return fallo("CODEGEN_LECTURA_INCOHERENTE", { ...datosLectura, causa: "disparo", terminalDeDisparo: declarada.terminalDeDisparo ?? null })
  const ucum = capacidad.unidad === undefined ? undefined : conocimiento.unidad(capacidad.unidad)
  const campo = ucum?.ok ? backend.campos.find((c) => c.magnitud === capacidad.magnitud && c.ucum === ucum.valor.ucum) : undefined
  if (!campo) return fallo("CODEGEN_LECTURA_INCOHERENTE", { ...datosLectura, causa: "campo", magnitud: capacidad.magnitud ?? null, unidad: capacidad.unidad ?? null })
  // La espera tras el encendido puede faltar sólo si el backend dice que su protocolo no la
  // necesita: entonces el primer intento es inmediato. Si está declarada, se respeta siempre.
  const sinEspera = declarada.esperaTrasEncendido === undefined && backend.esperaTrasEncendidoOpcional === true
  const esperaMs = sinEspera ? 0 : milisegundos(conocimiento, declarada.esperaTrasEncendido)
  const periodoMs = milisegundos(conocimiento, declarada.periodoMinimo)
  if (esperaMs === undefined || periodoMs === undefined || !declarada.periodoMinimo || (!declarada.esperaTrasEncendido && !sinEspera))
    return fallo("CODEGEN_LECTURA_INCOHERENTE", { ...datosLectura, causa: "tiempos", esperaTrasEncendido: declarada.esperaTrasEncendido ?? null, periodoMinimo: declarada.periodoMinimo ?? null })
  const tiempos = { esperaTrasEncendido: declarada.esperaTrasEncendido ?? null, periodoMinimo: declarada.periodoMinimo }
  return {
    ok: true,
    valor: { kind: "protocolo", terminal: terminal.id, ...(backend.disparo && disparo ? { terminalDeDisparo: disparo.id } : {}), protocolo: declarada.protocolo, backend, campo, esperaMs, periodoMs, tiempos },
  }
}

/** Lo que hace falta para resolver una escritura por PROTOCOLO: depende de la placa (el temporizador es de cada familia). */
export interface ContextoDeEscritura {
  readonly conocimiento: ComponentKnowledge
  readonly placa: Placa
  /** Backends de escritura por protocolo; por defecto, los de `escrituras.ts`. */
  readonly escrituras?: Readonly<Record<string, readonly BackendDeEscritura[]>>
}

/** Cómo escribe el backend una acción, sin pines ni valores todavía: por nivel (declarado por la pieza, o derivado de la topología) o por un protocolo de posición. */
export type EscrituraResuelta =
  | {
      readonly ok: true
      readonly kind: "nivel"
      readonly terminal: string
      readonly reposo: string
      readonly nivelObjetivo: NivelDigital
      readonly nivelReposo: NivelDigital
      /** N1: `true` si los niveles los DECLARA la pieza (`mecanismo: "nivel"`). Ausente = salieron de la topología (un LED). */
      readonly declarada?: true
    }
  | {
      readonly ok: true
      readonly kind: "posicion"
      readonly terminal: string
      readonly reposo: string
      readonly protocolo: string
      readonly backend: BackendDeEscritura
      /** La propiedad de la pieza que trae el valor de la acción, y la de su reposo. */
      readonly propiedadObjetivo: PropiedadDeclarada
      readonly propiedadReposo: PropiedadDeclarada
      readonly pulsoEnMinimoUs: number
      readonly pulsoEnMaximoUs: number
      readonly declarado: { readonly periodo: number; readonly pulsoEnMinimo: number; readonly pulsoEnMaximo: number }
    }

const UINT16_MAX = 65535

/**
 * Escritura por nivel (N1): el nivel que declara la pieza, en la palabra del core Arduino. Tabla
 * cerrada: un nivel que no está acá no se traduce a nada (nunca a un HIGH o un LOW por defecto).
 */
const NIVEL_DIGITAL_DE: Readonly<Record<NivelLogico, NivelDigital>> = Object.freeze({ alto: "HIGH", bajo: "LOW" })
const nivelDigitalDe = (nivel: unknown): NivelDigital | undefined => (typeof nivel === "string" && Object.hasOwn(NIVEL_DIGITAL_DE, nivel) ? NIVEL_DIGITAL_DE[nivel as NivelLogico] : undefined)

/**
 * Paso 3, escritura: la acción tiene complemento declarado (su reposo) y, o bien la pieza declara
 * un protocolo de escritura que este backend implementa PARA ESA PLACA, o bien declara el nivel de
 * cada acción, o bien la topología da un nivel para las dos (un LED).
 *
 * Por nivel declarado (N1): los dos niveles salen del dato de la pieza, nunca de su forma. No
 * depende de la placa (escribir un nivel existe en todo core Arduino), así que no pide `contexto`
 * ni temporizador. El terminal tiene que ser una salida digital que va a un pin, y la acción y su
 * reposo tienen que tener niveles declarados, conocidos y DISTINTOS: si no, falla cerrado.
 *
 * Con protocolo, el backend y el dato tienen que estar de acuerdo, igual que en `resolverLectura`:
 * el terminal es el que el driver sabe manejar, el período declarado es el que el driver genera,
 * los pulsos están en orden y entran en la variable del programa, y cada acción tiene su valor en
 * una propiedad sobre el mismo rango. Si algo no cierra, falla cerrado: nunca un pulso por defecto.
 * Sin `contexto` (no se sabe para qué placa) una escritura por protocolo no tiene backend.
 */
export function resolverEscritura(actuador: ComponenteCatalogo, accion: string, contexto?: ContextoDeEscritura): EscrituraResuelta | { readonly ok: false; readonly falla: FallaDeSoporte } {
  const reposo = complementoDeAccion(actuador, accion)
  if (reposo === undefined) return { ok: false, falla: { codigo: "CODEGEN_REPOSO_NO_DECLARADO", datos: { tipo: actuador.id, accion } } }
  const declarada = actuador.escritura
  if (declarada !== undefined && declarada.mecanismo === "nivel") {
    const incoherente = (causa: string) => ({ ok: false as const, falla: { codigo: "CODEGEN_ESCRITURA_INCOHERENTE" as const, datos: { tipo: actuador.id, mecanismo: declarada.mecanismo, causa } } })
    const terminal = actuador.terminales.find((t) => t.id === declarada.terminal)
    // Un terminal digital siempre va a un pin (`asignable` se deriva de la eléctrica): mirarlo
    // aparte sería una condición que no puede fallar sola.
    if (!terminal || terminal.electrica !== "digital" || terminal.direccion !== "salida") return incoherente("terminal")
    const niveles: Readonly<Record<string, unknown>> = declarada.nivelDe ?? {}
    const nivelObjetivo = nivelDigitalDe(niveles[accion])
    const nivelReposo = nivelDigitalDe(niveles[reposo])
    if (nivelObjetivo === undefined || nivelReposo === undefined || nivelObjetivo === nivelReposo) return incoherente("nivel")
    return { ok: true, kind: "nivel", terminal: terminal.id, reposo, nivelObjetivo, nivelReposo, declarada: true }
  }
  if (declarada !== undefined) {
    // Un mecanismo que este backend no conoce no se trata como un protocolo: no hay escritura.
    const mecanismo: string = declarada.mecanismo
    if (mecanismo !== "protocolo") return { ok: false, falla: { codigo: "CODEGEN_SIN_ESCRITURA", datos: { tipo: actuador.id, acciones: [accion, reposo], mecanismo } } }
    const backend = contexto && backendDeEscritura(contexto.escrituras ?? BACKENDS_DE_ESCRITURA, declarada.protocolo, contexto.placa.backends.platformio.temporizadores ?? [])
    if (!contexto || !backend) return { ok: false, falla: { codigo: "CODEGEN_ESCRITURA_SIN_BACKEND", datos: { tipo: actuador.id, protocolo: declarada.protocolo, placa: contexto?.placa.id ?? null } } }
    const incoherente = (causa: string) => ({ ok: false as const, falla: { codigo: "CODEGEN_ESCRITURA_INCOHERENTE" as const, datos: { tipo: actuador.id, protocolo: declarada.protocolo, causa } } })
    const terminal = actuador.terminales.find((t) => t.id === declarada.terminal)
    if (!terminal || !terminal.asignable || terminal.electrica !== backend.terminal.electrica || terminal.direccion !== backend.terminal.direccion) return incoherente("terminal")
    const periodoUs = microsegundos(contexto.conocimiento, declarada.periodo)
    const pulsoEnMinimoUs = microsegundos(contexto.conocimiento, declarada.pulsoEnMinimo)
    const pulsoEnMaximoUs = microsegundos(contexto.conocimiento, declarada.pulsoEnMaximo)
    if (periodoUs === undefined || pulsoEnMinimoUs === undefined || pulsoEnMaximoUs === undefined) return incoherente("tiempos")
    if (periodoUs !== backend.periodoUs || !(pulsoEnMinimoUs < pulsoEnMaximoUs) || !(pulsoEnMaximoUs < periodoUs) || pulsoEnMaximoUs > UINT16_MAX) return incoherente("tiempos")
    const propiedadObjetivo = actuador.propiedades?.find((p) => p.estadoDe === accion)
    const propiedadReposo = actuador.propiedades?.find((p) => p.estadoDe === reposo)
    if (!propiedadObjetivo || !propiedadReposo) return incoherente("propiedad")
    const mismoRango = propiedadObjetivo.unidad === propiedadReposo.unidad && propiedadObjetivo.rango.min.valor === propiedadReposo.rango.min.valor && propiedadObjetivo.rango.max.valor === propiedadReposo.rango.max.valor
    if (!mismoRango || !(propiedadObjetivo.rango.min.valor < propiedadObjetivo.rango.max.valor)) return incoherente("propiedad")
    return {
      ok: true,
      kind: "posicion",
      terminal: declarada.terminal,
      reposo,
      protocolo: declarada.protocolo,
      backend,
      propiedadObjetivo,
      propiedadReposo,
      pulsoEnMinimoUs,
      pulsoEnMaximoUs,
      declarado: { periodo: declarada.periodo.valor, pulsoEnMinimo: declarada.pulsoEnMinimo.valor, pulsoEnMaximo: declarada.pulsoEnMaximo.valor },
    }
  }
  const escritura = derivarEscritura(actuador)
  const nivelObjetivo = escritura?.nivelDe[accion]
  const nivelReposo = escritura?.nivelDe[reposo]
  if (!escritura || !nivelObjetivo || !nivelReposo) return { ok: false, falla: { codigo: "CODEGEN_SIN_ESCRITURA", datos: { tipo: actuador.id, acciones: [accion, reposo] } } }
  return { ok: true, kind: "nivel", terminal: escritura.terminal, reposo, nivelObjetivo, nivelReposo }
}

/**
 * El pulso, en microsegundos, de UN valor de una propiedad: lineal entre el pulso del mínimo y el
 * del máximo de su rango, al microsegundo más cercano. `undefined` si el valor no es un número
 * finito o está fuera del rango: el generador no recorta ni inventa (un proyecto listo ya lo
 * validó; esto es la segunda capa, que no supone que lo hizo).
 */
export function pulsoDePosicion(propiedad: PropiedadDeclarada, valor: unknown, pulsoEnMinimoUs: number, pulsoEnMaximoUs: number): number | undefined {
  const { min, max } = propiedad.rango
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < min.valor || valor > max.valor) return undefined
  return Math.round(pulsoEnMinimoUs + ((valor - min.valor) / (max.valor - min.valor)) * (pulsoEnMaximoUs - pulsoEnMinimoUs))
}

// ════════════════════════════════════════════════════════════════════════════════════
// Generación
// ════════════════════════════════════════════════════════════════════════════════════

export function generarPrograma(proyecto: Proyecto, conocimiento: ComponentKnowledge, opciones: OpcionesGeneracion = {}): ResultadoGeneracion {
  // H-02: cualquier dato que no entre en su clase léxica corta la generación ENTERA. El rechazo
  // viaja como excepción desde `emision.ts` y acá se vuelve un error del backend, sin archivos:
  // no hay forma de devolver medio programa. Cualquier otra excepción no es un rechazo y sigue.
  try {
    return generar(proyecto, conocimiento, opciones)
  } catch (error) {
    if (error instanceof RechazoDeEmision) return falla(error.codigo, error.datos)
    throw error
  }
}

function generar(proyecto: Proyecto, conocimiento: ComponentKnowledge, opciones: OpcionesGeneracion): ResultadoGeneracion {
  const revisiones = opciones.revisiones ?? REVISIONES_DEL_ANEXO
  const catalogo = conocimiento.catalogo

  // ── 1. readiness ──
  const motivos = validarProyecto(proyecto, catalogo)
  const readiness = derivarReadiness(proyecto, motivos)
  const bloqueantes = motivos.filter((m) => m.severidad === "blocking")
  const noListo = () => falla("CODEGEN_PROYECTO_NO_LISTO", { incompleto: readiness.incompleto, invalido: readiness.invalido, motivos: bloqueantes })
  if (!readiness.listo || proyecto.placa === null) return noListo()
  const placa = conocimiento.placa(proyecto.placa)
  if (!placa) return noListo()

  // ── 1b. identidad (H-02) ──
  // Segunda capa, independiente del cargador: el codegen no supone que el proyecto entró por
  // `cargarProyecto`. TODOS los ids locales tienen que tener el formato de la IR, también los
  // de lo que el programa no nombra (una resistencia, una conexión): de un proyecto con un id
  // que no es un id no se genera nada. Va después de la readiness para que un proyecto que no
  // está listo siga diciendo por qué no está listo.
  for (const c of proyecto.componentes) idLocal("cmp", c.id, "componente.id")
  for (const cx of proyecto.conexiones) idLocal("conn", cx.id, "conexion.id")
  for (const b of proyecto.comportamientos) idLocal("beh", b.id, "comportamiento.id")

  // ── 2. admisión eléctrica ──
  const noAdmitidos: { readonly kind: "placa" | "componente"; readonly id: string; readonly problemas: readonly string[] }[] = []
  const informePlaca = admitirPlaca(conocimiento, placa.id, revisiones)
  if (!informePlaca.officiallySupported) noAdmitidos.push({ kind: "placa", id: placa.id, problemas: [...informePlaca.problemas] })
  for (const tipo of [...new Set(proyecto.componentes.map((c) => c.tipo))].sort()) {
    const admision = admisionDeTipoEnPlaca(conocimiento, tipo, placa.id, revisiones)
    if (!admision.admitido) noAdmitidos.push({ kind: "componente", id: tipo, problemas: [...admision.problemas] })
  }
  if (noAdmitidos.length > 0) return falla("CODEGEN_NO_ADMITIDO", { placa: placa.id, noAdmitidos })

  // ── 3. soporte del backend ──
  const porId = new Map(proyecto.componentes.map((c) => [c.id, c] as const))
  const lecturas = new Map<string, LecturaPlan>()
  const buses = new Map<string, BusPlan>()
  const salidas: SalidaPlan[] = []
  const backends = opciones.protocolos ?? BACKENDS_DE_PROTOCOLO
  for (const regla of [...proyecto.comportamientos].sort((a, b) => compararIdsLocales(a.id, b.id))) {
    const { cuando, entonces } = regla
    const sensor = cuando?.sensor === undefined ? undefined : porId.get(cuando.sensor)
    const actuador = entonces?.actuador === undefined ? undefined : porId.get(entonces.actuador)
    const catSensor = sensor && catalogo.obtenerComponente(sensor.tipo)
    const catActuador = actuador && catalogo.obtenerComponente(actuador.tipo)
    const capacidad = catSensor?.capacidades.find((c) => c.id === cuando?.capacidad)
    // Un proyecto listo tiene todo esto; si faltara, no se genera nada.
    if (!cuando?.comparador || !cuando.umbral || !entonces?.accion || !sensor || !actuador || !catSensor || !catActuador || !capacidad) return noListo()

    const umbral = umbralEnUnidadDeLectura(conocimiento, sensor.tipo, capacidad, cuando.umbral)
    if (!umbral.ok) return { ok: false, error: { codigo: umbral.error.codigo, datos: { comportamiento: regla.id, componente: sensor.id, ...umbral.error.datos } } }

    let lectura = lecturas.get(claveLectura(sensor.id, capacidad.id))
    if (!lectura) {
      const resuelta = resolverLectura(conocimiento, catSensor, capacidad, backends)
      if (!resuelta.ok) return falla(resuelta.falla.codigo, { comportamiento: regla.id, componente: sensor.id, ...resuelta.falla.datos })
      const r = resuelta.valor
      const pin = pinDe(sensor, r.terminal, placa)
      if (!pin) return falla("CODEGEN_PIN_NO_DERIVABLE", { componente: sensor.id, terminal: r.terminal, pin: sensor.pines[r.terminal] ?? null, placa: placa.id })
      if (r.kind === "nivel") {
        lectura = { kind: "nivel", sensor: sensor.id, capacidad: capacidad.id, pin, lectura: r.lectura }
      } else if (r.kind === "analogica") {
        const conversor = resolverConversor(placa, { tipo: sensor.tipo, capacidad: capacidad.id }, opciones.conversores, { curva: r.curva, rango: capacidad.rango })
        if (!conversor.ok) return falla(conversor.falla.codigo, { comportamiento: regla.id, componente: sensor.id, ...conversor.falla.datos })
        lectura = { kind: "analogica", sensor: sensor.id, tipo: sensor.tipo, capacidad: capacidad.id, pin, curva: r.curva, conversor: conversor.valor }
      } else {
        const clave = claveBus(sensor.id, r.terminal, r.protocolo)
        let bus = buses.get(clave)
        if (!bus) {
          // `espera: null` = Component Knowledge no la declara (y el backend lo permite): 0 ms.
          const declarado = { espera: r.tiempos.esperaTrasEncendido?.valor ?? null, periodo: r.tiempos.periodoMinimo.valor }
          const pinDeDisparo = r.terminalDeDisparo === undefined ? undefined : pinDe(sensor, r.terminalDeDisparo, placa)
          if (r.terminalDeDisparo !== undefined && !pinDeDisparo)
            return falla("CODEGEN_PIN_NO_DERIVABLE", { componente: sensor.id, terminal: r.terminalDeDisparo, pin: sensor.pines[r.terminalDeDisparo] ?? null, placa: placa.id })
          bus = { componente: sensor.id, terminal: r.terminal, protocolo: r.protocolo, backend: r.backend, pin, ...(pinDeDisparo ? { pinDeDisparo } : {}), esperaMs: r.esperaMs, periodoMs: r.periodoMs, declarado }
          buses.set(clave, bus)
        } else if (bus.esperaMs !== r.esperaMs || bus.periodoMs !== r.periodoMs) {
          // Dos capacidades del mismo bus con tiempos distintos: no hay un único horario que cumpla ambas.
          return falla("CODEGEN_LECTURA_INCOHERENTE", { comportamiento: regla.id, componente: sensor.id, tipo: sensor.tipo, capacidad: capacidad.id, protocolo: r.protocolo, causa: "tiempos", ...r.tiempos })
        }
        lectura = { kind: "protocolo", sensor: sensor.id, capacidad: capacidad.id, pin, bus, campo: r.campo }
      }
      lecturas.set(claveLectura(sensor.id, capacidad.id), lectura)
    }

    // Lectura analógica: el umbral (ya en la unidad de la capacidad) pasa a un límite ENTERO sobre
    // la suma que lee el programa, recorriendo todas las sumas posibles (`umbral-analogico.ts`).
    let enSuma: SalidaPlan["enSuma"]
    if (lectura.kind === "analogica") {
      const { tope, muestras, voltsPorLectura } = lectura.conversor
      const r = umbralAnalogico(lectura.curva, cuando.comparador, umbral.valor, tope, muestras, voltsPorLectura)
      const datos = { comportamiento: regla.id, componente: sensor.id, tipo: sensor.tipo, capacidad: capacidad.id }
      if (!r.ok && r.causa === "inalcanzable")
        return falla("CODEGEN_UMBRAL_INALCANZABLE", { ...datos, comparador: cuando.comparador, umbral: umbral.valor, unidad: umbral.unidad, cumplen: r.cumplen ?? null, valorEnCero: r.valorEnCero ?? null, valorEnTope: r.valorEnTope ?? null })
      if (!r.ok) return falla("CODEGEN_CONVERSION_NO_MONOTONA", { ...datos, causa: "curva" })
      enSuma = { operador: r.operador, limite: r.limite, lecturaDelUmbral: r.lecturaDelUmbral, lecturaExacta: r.lecturaExacta }
    }

    const escritura = resolverEscritura(catActuador, entonces.accion, { conocimiento, placa, escrituras: opciones.escrituras })
    if (!escritura.ok) return falla(escritura.falla.codigo, { comportamiento: regla.id, componente: actuador.id, ...escritura.falla.datos })
    const { reposo } = escritura
    const pin = pinDe(actuador, escritura.terminal, placa)
    if (!pin) return falla("CODEGEN_PIN_NO_DERIVABLE", { componente: actuador.id, terminal: escritura.terminal, pin: actuador.pines[escritura.terminal] ?? null, placa: placa.id })
    let escrituraPlan: EscrituraPlan
    if (escritura.kind === "nivel") escrituraPlan = { kind: "nivel", nivelObjetivo: escritura.nivelObjetivo, nivelReposo: escritura.nivelReposo, declarada: escritura.declarada === true }
    else {
      // U-5a: hay temporizadores que sólo salen por algunos pines. En otro pin el driver compila y
      // no mueve nada (un OK falso), así que se frena acá, que es donde ya se conoce el pin. Se
      // mira si el backend lo pide o si la placa declara salidas para ese temporizador; un backend
      // que las necesita en una placa que no las declara no tiene ningún pin válido (falla cerrado).
      const { temporizador } = escritura.backend
      const declaradas = placa.backends.platformio.salidasDeTemporizador
      const salidasDelTemporizador = declaradas !== undefined && Object.hasOwn(declaradas, temporizador) ? declaradas[temporizador] : undefined
      if ((escritura.backend.salidas === "del-temporizador" || salidasDelTemporizador !== undefined) && !salidasDelTemporizador?.includes(pin.pin)) {
        return falla("CODEGEN_PIN_SIN_TEMPORIZADOR", { comportamiento: regla.id, componente: actuador.id, tipo: catActuador.id, terminal: escritura.terminal, pin: pin.pin, placa: placa.id, temporizador, pinesValidos: [...(salidasDelTemporizador ?? [])] })
      }
      const posicion = (propiedad: PropiedadDeclarada): PosicionPlan | undefined => {
        const valor = actuador.propiedades[propiedad.id]
        const pulsoUs = pulsoDePosicion(propiedad, valor, escritura.pulsoEnMinimoUs, escritura.pulsoEnMaximoUs)
        return pulsoUs === undefined ? undefined : { valor: valor as number, unidad: propiedad.unidad, pulsoUs }
      }
      const objetivo = posicion(escritura.propiedadObjetivo)
      const enReposo = posicion(escritura.propiedadReposo)
      if (!objetivo || !enReposo) return falla("CODEGEN_ESCRITURA_INCOHERENTE", { comportamiento: regla.id, componente: actuador.id, tipo: catActuador.id, protocolo: escritura.protocolo, causa: "valor" })
      // Cada salida de este protocolo usa una señal propia de la placa: no puede haber más que las que el driver tiene.
      const yaUsadas = salidas.filter((x) => x.escritura.kind === "posicion" && x.escritura.backend === escritura.backend).length
      if (yaUsadas >= escritura.backend.canales) return falla("CODEGEN_ESCRITURA_INCOHERENTE", { comportamiento: regla.id, componente: actuador.id, tipo: catActuador.id, protocolo: escritura.protocolo, causa: "canales", canales: escritura.backend.canales })
      escrituraPlan = { kind: "posicion", protocolo: escritura.protocolo, backend: escritura.backend, objetivo, reposo: enReposo, declarado: escritura.declarado }
    }

    salidas.push({
      regla: regla.id,
      actuador: actuador.id,
      pin,
      lectura,
      comparador: cuando.comparador,
      umbral: umbral.valor,
      unidad: umbral.unidad,
      umbralIR: { valor: cuando.umbral.valor, unidad: cuando.umbral.unidad },
      ...(enSuma ? { enSuma } : {}),
      accion: entonces.accion,
      reposo,
      escritura: escrituraPlan,
    })
  }

  // D5 (dueño, 2026-12-04): un programa con lecturas analógicas imprime cada medición por el puerto
  // serie. El monitor lee los baudios del `.ini`: van los dos desde la misma constante.
  const usaPuertoSerie = [...lecturas.values()].some((x) => x.kind === "analogica")
  const ini = renderizarPlatformioIni(placa, usaPuertoSerie ? { baudiosDelMonitor: BAUDIOS_DEL_MONITOR } : {})
  const main = renderizarMain(proyecto, catalogo.hash, placa, [...lecturas.values()], [...buses.values()], salidas, (lectura) => impresionDeLectura(conocimiento, proyecto, lectura, salidas))
  return Object.freeze({
    ok: true as const,
    archivos: Object.freeze({ "platformio.ini": ini.contenido, "src/main.cpp": main.texto }),
    environment: ini.environment,
    advertencias: Object.freeze(motivos.filter((m) => m.severidad === "warning")),
    mapa: main.mapa,
  })
}

// ════════════════════════════════════════════════════════════════════════════════════
// Render (orden canónico: por id de componente y terminal, nunca por orden de entrada)
//
// H-02 (SEC-04 / BUG-04): acá NO hay plantillas de string. Cada línea se arma con `cpp` y cada
// comentario con `comentario` (`emision.ts`), que sólo aceptan fragmentos ya codificados por la
// clase léxica que les toca: un id de la IR pasa por `idLocal`, un id del catálogo por `atomo`
// (identificador) o `texto` (comentario), un número por `entero`/`nombreDePin`/`flotante`/`numero`, un
// operador o un nivel por `palabra`. Interpolar un string crudo es un rechazo, no un descuido
// posible. Antes de H-02 todo esto era `l.push(\`…${dato}…\`)`: un salto de línea en un id
// terminaba el comentario y lo que seguía era código (evidencia `inyeccion-ids.out`).
//
// El texto fijo de cada línea es byte a byte el de antes: para un proyecto válido la salida no
// cambia (test D1 de `codegen-h02-inyeccion.test.mjs` y la comparación de evidencia/H02/determinismo).
// ════════════════════════════════════════════════════════════════════════════════════

/** Tablas cerradas del backend: lo que se emite es el valor de la tabla, el dato sólo elige. */
const OPERADORES: Readonly<Record<Comparador, string>> = Object.freeze({ ">": ">", "<": "<", ">=": ">=", "<=": "<=" })
const NIVELES: Readonly<Record<NivelDigital, string>> = Object.freeze({ HIGH: "HIGH", LOW: "LOW" })
const MODOS_DE_PIN: Readonly<Record<Lectura["modo"], string>> = Object.freeze({ INPUT_PULLUP: "INPUT_PULLUP" })
/** Modos que un backend puede pedir para el pin de su lectura en reposo (`BackendDeProtocolo.reposoDelPin`). */
const MODOS_DE_REPOSO: Readonly<Record<string, string>> = Object.freeze({ INPUT: "INPUT" })

/**
 * Lectura analógica (D5): baudios del puerto serie y cada cuánto se imprime cada medición. 9600 es
 * lo que usa el monitor de la tool `platformio` cuando el `.ini` no dice nada; igual se escribe
 * en el `.ini`, para no depender de ese valor por defecto.
 */
const BAUDIOS_DEL_MONITOR = 9600
const IMPRESION_CADA_MS = 1000

/** Corte 4: el signo del sumando y el lado del redondeo de `imprimir_valor`, tablas cerradas. */
const SIGNOS: Readonly<Record<string, string>> = Object.freeze({ "+": "+", "-": "-" })
const HACIA_ARRIBA: Readonly<Record<string, string>> = Object.freeze({ arriba: "true", abajo: "false" })

/**
 * LM35: la constante con las muestras de cada conversor, por la entrada que lee. Tabla cerrada: con
 * los dos conversores en el mismo programa, cada uno tiene la suya. La de la escala es la de siempre.
 */
const MUESTRAS_POR_ENTRADA: Readonly<Record<string, string>> = Object.freeze({ escala: "CONVERSOR_MUESTRAS", tension: "CONVERSOR_MV_MUESTRAS" })

/** Hasta cuántos decimales se muestra una lectura: un umbral con más ya no cae en un escalón del monitor. */
const DECIMALES_MAXIMOS = 3

/**
 * Corte 4: un texto de la pedagogía, como puede salir por el puerto serie. El generador emite sólo
 * ASCII visible (`emision.ts::cadena`), así que los acentos y la eñe se pierden: «Potenciómetro» sale
 * «Potenciometro». Se descompone cada letra (NFD) y se sacan las marcas que quedan sueltas. Lo que
 * aun así no es ASCII visible no se inventa: sale el id del catálogo.
 *
 * LM35 (2026-12-05, pedido del dueño: «°» no es ASCII, escribí «C» o «grados»): el «°» pegado a una
 * letra se saca, así «°C» sale «C» («28,1 C») y no el id «celsius». Un «°» solo (el grado de un
 * ángulo) sigue saliendo como el id: no hay una letra que lo nombre.
 *
 * Por qué no se mandan los bytes UTF-8 tal cual: el monitor de la tool (`pio device monitor`) decodifica
 * UTF-8 por defecto, pero se abre en una consola de Windows y cómo se dibujan ahí no está medido. Y
 * escribirlos en el programa pide escapes en la cadena, que hoy `cadena` rechaza a propósito. Es una
 * decisión pendiente, no un descuido.
 */
export function paraElMonitor(textoPedagogico: string | undefined, respaldo: string): string {
  const ascii = (textoPedagogico ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u00b0(?=[A-Za-z])/g, "")
  return /^[\x20-\x7e]+$/.test(ascii) && !/["\\]|\?\?/.test(ascii) ? ascii : respaldo
}

/**
 * Corte 4 (D5): lo que imprime una lectura analógica. El nombre es el de la vista física: el del
 * anexo pedagógico y, desde la segunda pieza del mismo tipo, con su número («Potenciómetro 2»), en el
 * orden de `Proyecto.componentes`: la misma regla que la vista (`nucleo/id.ts::ordinalPorTipo`, F-09).
 *
 * El redondeo sale de las reglas que leen esta medición (ver `valorParaMostrar`): hacia arriba si
 * todas son `>` o `<=`, hacia abajo si no. Con reglas de los dos grupos sobre la misma medición, el
 * número del monitor queda coherente sólo con las de abajo; en ese caso puede mostrar el umbral
 * justo cuando una regla `>` ya se cumple. Los decimales son los del umbral con más (al menos uno,
 * hasta `DECIMALES_MAXIMOS`).
 */
function impresionDeLectura(conocimiento: ComponentKnowledge, proyecto: Proyecto, lectura: LecturaAnalogicaPlan, salidas: readonly SalidaPlan[]): ImpresionPlan {
  const ocurrencia = ordinalPorTipo(proyecto.componentes, lectura.sensor)
  const base = paraElMonitor(conocimiento.nombre("componente", lectura.tipo), lectura.tipo)
  const capacidad = conocimiento.capacidadCuantitativa(lectura.tipo, lectura.capacidad)
  const unidad = lectura.curva.puntos[0]?.valor.unidad ?? ""
  const conocida = conocimiento.unidad(unidad)
  const reglas = salidas.filter((s) => s.lectura === lectura)
  const decimales = Math.min(DECIMALES_MAXIMOS, Math.max(1, ...reglas.map((s) => decimalesDe(s.umbral))))
  return {
    nombre: ocurrencia > 1 ? `${base} ${ocurrencia}` : base,
    etiqueta: paraElMonitor(capacidad.ok ? (capacidad.valor.etiqueta ?? undefined) : undefined, lectura.capacidad),
    simbolo: paraElMonitor(conocida.ok ? conocida.valor.simbolo : undefined, unidad),
    valor: valorParaMostrar(lectura.curva, lectura.conversor.tope, lectura.conversor.muestras, decimales, lectura.conversor.voltsPorLectura),
    haciaArriba: reglas.every((s) => s.comparador === ">" || s.comparador === "<="),
  }
}

/** Un número para el texto de un comentario, con coma decimal (`1228,5`), como lo lee el alumno. */
const conComa = (valor: number, campo: string) => texto(numero(valor, campo).texto.replace(".", ","), campo)

const compararBuses = (a: BusPlan, b: BusPlan) => compararPorComponente(a, b) || (a.protocolo < b.protocolo ? -1 : a.protocolo > b.protocolo ? 1 : 0)

function renderizarMain(
  proyecto: Proyecto,
  catalogoHash: string,
  placa: Placa,
  lecturasSinOrden: readonly LecturaPlan[],
  busesSinOrden: readonly BusPlan[],
  salidasSinOrden: readonly SalidaPlan[],
  impresionDe: (lectura: LecturaAnalogicaPlan) => ImpresionPlan,
): { readonly texto: string; readonly mapa: MapaDelPrograma } {
  const lecturas = [...lecturasSinOrden].sort((a, b) => compararIdsLocales(a.sensor, b.sensor) || (a.capacidad < b.capacidad ? -1 : a.capacidad > b.capacidad ? 1 : 0))
  const nivel = lecturas.filter((x): x is LecturaNivelPlan => x.kind === "nivel")
  // Lectura analógica: cada una usa el conversor de la placa que lee la entrada de su curva. Desde
  // el LM35 puede haber dos en el mismo programa (cuentas y milivoltios): uno por backend, en el
  // orden de su id. Con uno solo (todo lo anterior al LM35) el programa es el de antes, byte a byte.
  const analogicas = lecturas.filter((x): x is LecturaAnalogicaPlan => x.kind === "analogica")
  const conversores = [...new Map(analogicas.map((x) => [x.conversor.backend.conversor, x.conversor] as const)).entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, c]) => c)
  const hayAnalogicas = conversores.length > 0
  const buses = [...busesSinOrden].sort(compararBuses)
  const salidas = [...salidasSinOrden].sort((a, b) => compararIdsLocales(a.actuador, b.actuador))
  const pinesPorClave = new Map<string, PinPlan>()
  const pinesDeDisparo = buses.flatMap((b) => (b.pinDeDisparo ? [b.pinDeDisparo] : []))
  for (const p of [...lecturas.map((l) => l.pin), ...pinesDeDisparo, ...salidas.map((s) => s.pin)]) pinesPorClave.set(`${p.componente}\u0000${p.terminal}`, p)
  const pines = [...pinesPorClave.values()].sort(compararPorComponente)
  const drivers = [...new Map(buses.map((b) => [b.protocolo, b.backend] as const)).entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  // Codegen servo: las salidas que se escriben por un protocolo de posición, en el orden canónico.
  // El canal de cada una es su lugar entre las que comparten driver: determinista, sale del orden.
  type SalidaDePosicion = SalidaPlan & { readonly escritura: Extract<EscrituraPlan, { kind: "posicion" }> }
  const dePosicion = salidas.filter((x): x is SalidaDePosicion => x.escritura.kind === "posicion")
  const canalDe = (x: SalidaDePosicion) => dePosicion.filter((o) => o.escritura.backend === x.escritura.backend).indexOf(x)
  const driversDeEscritura = [...new Map(dePosicion.map((x) => [x.escritura.protocolo, x.escritura.backend] as const)).entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

  // ── Nombres: un registro por programa; cada identificador sale de acá ──
  const nombres = crearNombres()
  const componente = (id: string) => idLocal("cmp", id, "componente.id")
  const regla = (id: string) => idLocal("beh", id, "comportamiento.id")
  const partesDePin = (p: { readonly componente: string; readonly terminal: string }) => [componente(p.componente), atomo(p.terminal, "terminal")]
  const partesDeLectura = (l: LecturaPlan) => [componente(l.sensor), atomo(l.capacidad, "capacidad")]
  const constanteDePin = (p: PinPlan) => nombres.identificador("pin", "PIN_", partesDePin(p), { mayusculas: true })
  const variableDeLectura = (l: LecturaPlan) => nombres.identificador("lectura", "", partesDeLectura(l))
  const funcionDeLectura = (l: LecturaPlan) => nombres.identificador("funcion-de-lectura", "leer_", partesDeLectura(l))
  const validezDeLectura = (l: LecturaPlan) => nombres.identificador("validez-de-lectura", "valida_", partesDeLectura(l))
  const esperaDeBus = (b: BusPlan) => nombres.identificador("espera-de-bus", "ESPERA_MS_", partesDePin(b), { mayusculas: true })
  const periodoDeBus = (b: BusPlan) => nombres.identificador("periodo-de-bus", "PERIODO_MS_", partesDePin(b), { mayusculas: true })
  const datosDeBus = (b: BusPlan) => nombres.identificador("datos-de-bus", "datos_", partesDePin(b))
  const validezDeBus = (b: BusPlan) => nombres.identificador("validez-de-bus", "valida_", partesDePin(b))
  const intentadaDeBus = (b: BusPlan) => nombres.identificador("intentada-de-bus", "intentada_", partesDePin(b))
  const ultimoIntentoDeBus = (b: BusPlan) => nombres.identificador("ultimo-intento-de-bus", "ultimo_intento_", partesDePin(b))
  const activaDeRegla = (s: SalidaPlan) => nombres.identificador("regla", "", [regla(s.regla)])
  const canalDeSalida = (s: SalidaPlan) => nombres.identificador("canal-de-salida", "CANAL_", partesDePin(s.pin), { mayusculas: true })
  const pulsoDeAccion = (s: SalidaPlan, accion: string, campo: string) => nombres.identificador("pulso-de-accion", "PULSO_US_", [...partesDePin(s.pin), atomo(accion, campo)], { mayusculas: true })
  const pulsoActualDeSalida = (s: SalidaPlan) => nombres.identificador("pulso-actual-de-salida", "pulso_actual_", partesDePin(s.pin))
  const pulsoPedidoDeSalida = (s: SalidaPlan) => nombres.identificador("pulso-pedido-de-salida", "pulso_pedido_", partesDePin(s.pin))

  const valorDePin = (p: PinPlan) => nombreDePin(p.arduino, "pin.numero")
  const operador = (s: SalidaPlan) => palabra(s.comparador, OPERADORES, "cuando.comparador")
  const nivelDe = (valor: NivelDigital, campo: string) => palabra(valor, NIVELES, campo)

  /** La regla, como la lee una persona; si el umbral se convirtió, también el de la IR. */
  const reglaEnComentario = (s: SalidaPlan) => {
    const id = regla(s.regla).dato
    const sensor = componente(s.lectura.sensor).dato
    const capacidad = texto(s.lectura.capacidad, "capacidad")
    const comparador = texto(operador(s).texto, "cuando.comparador")
    const umbral = numero(s.umbral, "umbral")
    const unidad = texto(s.unidad, "umbral.unidad")
    const actuador = componente(s.actuador).dato
    const accion = texto(s.accion, "entonces.accion")
    const reposo = texto(s.reposo, "reposo")
    if (s.umbralIR.unidad === s.unidad) return comentario`  ${id}: ${sensor}.${capacidad} ${comparador} ${umbral} ${unidad} -> ${actuador} ${accion} (reposo: ${reposo})`
    const umbralIR = numero(s.umbralIR.valor, "cuando.umbral.valor")
    const unidadIR = texto(s.umbralIR.unidad, "cuando.umbral.unidad")
    return comentario`  ${id}: ${sensor}.${capacidad} ${comparador} ${umbral} ${unidad} (en la IR: ${umbralIR} ${unidadIR}) -> ${actuador} ${accion} (reposo: ${reposo})`
  }

  const l: Linea[] = []
  l.push(cpp`${comentario`Generado por Tecnia Bot (codegen) desde la IR del proyecto. No editar: se regenera desde el proyecto.`}`)
  l.push(
    cpp`${comentario`proyecto: ${texto(proyecto.id, "proyecto.id")} | revision: ${numero(proyecto.revision, "proyecto.revision")} | catalogo: ${texto(catalogoHash, "catalogo.hash")} | placa: ${texto(placa.id, "placa.id")}`}`,
  )
  if (salidas.length > 0) {
    l.push(cpp`${comentario``}`)
    l.push(cpp`${comentario`Reglas de nivel: mientras la condicion vale, el actuador esta en el estado objetivo; si no, en su reposo.`}`)
    for (const s of salidas) l.push(cpp`${reglaEnComentario(s)}`)
  }
  if (buses.length > 0) {
    l.push(cpp`${comentario`Lecturas por protocolo: sin una lectura valida (antes de la primera, o si el ultimo intento fallo)`}`)
    l.push(cpp`${comentario`la condicion no se cumple y el actuador queda en su reposo.`}`)
  }
  if (hayAnalogicas) {
    for (const muestras of new Set(conversores.map((c) => c.muestras)))
      l.push(cpp`${comentario`Lecturas analogicas: cada medicion es la suma de ${numero(muestras, "conversor.muestras")} conversiones y la regla compara esa suma, sin decimales.`}`)
    l.push(cpp`${comentario`Una vez por segundo, cada medicion sale por el puerto serie (monitor a ${numero(BAUDIOS_DEL_MONITOR, "baudios")} baudios).`}`)
  }
  l.push(cpp``)
  l.push(cpp`#include <Arduino.h>`)
  if (pines.length > 0) {
    l.push(cpp``)
    for (const p of pines) {
      const detalle = comentario`${componente(p.componente).dato} (${texto(p.tipo, "componente.tipo")}).${texto(p.terminal, "terminal")} -> ${texto(p.pin, "pin")}`
      l.push(cpp`static const uint8_t ${constanteDePin(p)} = ${valorDePin(p)};  ${detalle}`)
    }
  }
  for (const [protocolo, backend] of drivers) {
    l.push(cpp``)
    for (const linea of backend.driver) l.push(lineaDeBackend(linea, `backend[${protocolo}].driver`))
  }
  for (const [protocolo, backend] of driversDeEscritura) {
    l.push(cpp``)
    for (const linea of backend.driver) l.push(lineaDeBackend(linea, `escritura[${protocolo}].driver`))
  }
  if (hayAnalogicas) {
    l.push(cpp``)
    for (const conversor of conversores) {
      if (conversor.backend.entrada === "tension") {
        // LM35: en milivoltios no hay resolución ni tope que fijar en el programa; la atenuación va
        // con cada pin (en `setup`), porque es dato de cada lectura.
        l.push(cpp`${comentario`Conversor ${texto(conversor.backend.conversor, "conversor")}: en milivoltios calibrados, ${numero(conversor.muestras, "conversor.muestras")} conversiones por medicion; la atenuacion va por pin.`}`)
        l.push(cpp`static const uint16_t ${palabra(conversor.backend.entrada, MUESTRAS_POR_ENTRADA, "conversor.entrada")} = ${entero(conversor.muestras, "conversor.muestras", { min: 1, max: UINT16_MAX })};`)
        continue
      }
      l.push(cpp`${comentario`Conversor ${texto(conversor.backend.conversor, "conversor")}: de 0 a ${numero(conversor.tope, "placa.adcMax")} (${numero(conversor.bits, "bits")} bits), ${numero(conversor.muestras, "conversor.muestras")} conversiones por medicion.`}`)
      l.push(cpp`static const uint8_t CONVERSOR_BITS = ${entero(conversor.bits, "bits", { min: 1, max: UINT8_MAX })};`)
      l.push(cpp`static const uint16_t CONVERSOR_TOPE = ${entero(conversor.tope, "placa.adcMax", { min: 1, max: UINT16_MAX })};`)
      l.push(cpp`static const uint16_t ${palabra(conversor.backend.entrada, MUESTRAS_POR_ENTRADA, "conversor.entrada")} = ${entero(conversor.muestras, "conversor.muestras", { min: 1, max: UINT16_MAX })};`)
    }
    l.push(cpp`static const uint32_t IMPRESION_MS = ${entero(IMPRESION_CADA_MS, "impresion (ms)", { min: 1, max: UINT32_MAX })};`)
    l.push(cpp`static uint32_t ultima_impresion = 0;`)
    for (const conversor of conversores) {
      l.push(cpp``)
      for (const linea of conversor.backend.driver) l.push(lineaDeBackend(linea, `conversor[${conversor.backend.conversor}].driver`))
    }
  }
  // Corte 4: el valor de cada medición en la unidad de la regla, con enteros (`valorParaMostrar`).
  // Sin ninguna que se pueda mostrar, la función no se escribe (quedaría sin usar).
  if (analogicas.some((x) => impresionDe(x).valor)) {
    l.push(cpp``)
    l.push(cpp`${comentario`Imprime numerador / divisor, que es el valor por paso (10, 100 o 1000), con coma decimal.`}`)
    l.push(cpp`${comentario`Redondea para el mismo lado que la regla: asi el numero del monitor cruza el umbral`}`)
    l.push(cpp`${comentario`en la misma lectura en que la regla cambia.`}`)
    l.push(cpp`static void imprimir_valor(int64_t numerador, int64_t divisor, bool hacia_arriba, int32_t paso) {`)
    l.push(cpp`  int64_t valor = numerador / divisor;`)
    l.push(cpp`  const int64_t resto = numerador % divisor;`)
    l.push(cpp`  if (hacia_arriba && resto > 0) valor += 1;`)
    l.push(cpp`  if (!hacia_arriba && resto < 0) valor -= 1;`)
    l.push(cpp`  if (valor < 0) {`)
    l.push(cpp`    Serial.print("-");`)
    l.push(cpp`    valor = -valor;`)
    l.push(cpp`  }`)
    l.push(cpp`  Serial.print((int32_t)(valor / paso));`)
    l.push(cpp`  Serial.print(",");`)
    l.push(cpp`  for (int32_t cifra = paso / 10; cifra > 0; cifra /= 10) Serial.print((int32_t)((valor / cifra) % 10));`)
    l.push(cpp`}`)
  }
  for (const s of dePosicion) {
    const e = s.escritura
    const posicionEnComentario = (p: PosicionPlan) => comentario`${numero(p.valor, "propiedad.valor")} ${texto(p.unidad, "propiedad.unidad")}`
    l.push(cpp``)
    l.push(
      cpp`${comentario`${componente(s.actuador).dato}.${texto(s.pin.terminal, "terminal")}: protocolo ${texto(e.protocolo, "protocolo")}. Component Knowledge: periodo ${numero(e.declarado.periodo, "escritura.periodo")} s, pulso de ${numero(e.declarado.pulsoEnMinimo, "escritura.pulsoEnMinimo")} s a ${numero(e.declarado.pulsoEnMaximo, "escritura.pulsoEnMaximo")} s.`}`,
    )
    l.push(cpp`static const uint8_t ${canalDeSalida(s)} = ${entero(canalDe(s), "canal", { max: UINT8_MAX })};`)
    l.push(cpp`static const uint16_t ${pulsoDeAccion(s, s.accion, "entonces.accion")} = ${entero(e.objetivo.pulsoUs, "pulso (us)", { min: 1, max: UINT16_MAX })};  ${posicionEnComentario(e.objetivo)}`)
    l.push(cpp`static const uint16_t ${pulsoDeAccion(s, s.reposo, "reposo")} = ${entero(e.reposo.pulsoUs, "pulso (us)", { min: 1, max: UINT16_MAX })};  ${posicionEnComentario(e.reposo)}`)
    l.push(cpp`static uint16_t ${pulsoActualDeSalida(s)} = ${pulsoDeAccion(s, s.reposo, "reposo")};`)
  }
  for (const b of buses) {
    const detalle = b.declarado.espera === null
      ? comentario`${componente(b.componente).dato}.${texto(b.terminal, "terminal")}: protocolo ${texto(b.protocolo, "protocolo")}. Component Knowledge: espera tras el encendido no declarada (0 s), periodo minimo ${numero(b.declarado.periodo, "periodoMinimo")} s.`
      : comentario`${componente(b.componente).dato}.${texto(b.terminal, "terminal")}: protocolo ${texto(b.protocolo, "protocolo")}. Component Knowledge: espera tras el encendido ${numero(b.declarado.espera, "esperaTrasEncendido")} s, periodo minimo ${numero(b.declarado.periodo, "periodoMinimo")} s.`
    l.push(cpp``)
    l.push(cpp`${detalle}`)
    l.push(cpp`static const uint32_t ${esperaDeBus(b)} = ${entero(b.esperaMs, "esperaTrasEncendido (ms)", { max: UINT32_MAX })};`)
    l.push(cpp`static const uint32_t ${periodoDeBus(b)} = ${entero(b.periodoMs, "periodoMinimo (ms)", { max: UINT32_MAX })};`)
    l.push(cpp`static uint8_t ${datosDeBus(b)}[${entero(b.backend.bytes, "backend.bytes", { min: 1, max: UINT8_MAX })}];`)
    l.push(cpp`static bool ${validezDeBus(b)} = false;`)
    l.push(cpp`static bool ${intentadaDeBus(b)} = false;`)
    l.push(cpp`static uint32_t ${ultimoIntentoDeBus(b)} = 0;`)
  }
  for (const lectura of nivel) {
    l.push(cpp``)
    l.push(cpp`static float ${funcionDeLectura(lectura)}() {`)
    l.push(cpp`  return digitalRead(${constanteDePin(lectura.pin)}) == ${nivelDe(lectura.lectura.nivelVerdadero, "lectura.nivelVerdadero")} ? 1.0f : 0.0f;`)
    l.push(cpp`}`)
  }
  // ── Mapa: el número de cada línea se anota al escribirla (`l.length` es el de la última). ──
  const pasos: PasoDeInicio[] = []
  const reglasEnElLoop: { regla: string; lineas: RangoDeLineas }[] = []
  l.push(cpp``)
  l.push(cpp`void setup() {`)
  const setupDesde = l.length
  if (hayAnalogicas) {
    l.push(cpp`  Serial.begin(${entero(BAUDIOS_DEL_MONITOR, "baudios", { min: 1, max: UINT32_MAX })});  ${comentario`para ver cada medicion en el monitor serie`}`)
    for (const conversor of conversores) if (conversor.backend.entrada === "escala") l.push(cpp`  ${nombres.deBackend(conversor.backend.iniciar, "conversor.iniciar")}(CONVERSOR_BITS);`)
  }
  for (const lectura of nivel) {
    l.push(cpp`  pinMode(${constanteDePin(lectura.pin)}, ${palabra(lectura.lectura.modo, MODOS_DE_PIN, "lectura.modo")});`)
    pasos.push({ papel: "entrada", componente: lectura.pin.componente, pin: lectura.pin.pin, lineas: { desde: l.length, hasta: l.length } })
  }
  for (const lectura of analogicas) {
    const { atenuacion } = lectura.conversor
    if (lectura.conversor.backend.entrada === "tension")
      // LM35: la atenuación de ESTA lectura, en su pin (las de escala siguen con la suya).
      l.push(
        cpp`  ${nombres.deBackend(lectura.conversor.backend.preparar, "conversor.preparar")}(${constanteDePin(lectura.pin)}, ${nombres.deBackend(atenuacion?.argumento, "conversor.atenuacion")});  ${comentario`${texto(atenuacion?.nombre, "conversor.atenuacion.nombre")}: se recomienda de ${numero(atenuacion?.zona.minimo, "zona.minimo")} a ${numero(atenuacion?.zona.maximo, "zona.maximo")} mV`}`,
      )
    else l.push(cpp`  ${nombres.deBackend(lectura.conversor.backend.preparar, "conversor.preparar")}(${constanteDePin(lectura.pin)});`)
    pasos.push({ papel: "medicion", componente: lectura.pin.componente, pin: lectura.pin.pin, lineas: { desde: l.length, hasta: l.length } })
  }
  for (const b of buses) {
    const reposo = b.backend.reposoDelPin
    if (reposo) l.push(cpp`  pinMode(${constanteDePin(b.pin)}, ${palabra(reposo.modo, MODOS_DE_REPOSO, "backend.reposoDelPin.modo")});  ${comentario`${texto(b.protocolo, "protocolo")}: ${texto(reposo.comentario, "backend.reposoDelPin.comentario")}`}`)
    else l.push(cpp`  pinMode(${constanteDePin(b.pin)}, INPUT_PULLUP);  ${comentario`${texto(b.protocolo, "protocolo")}: bus suelto (en reposo queda en alto)`}`)
    pasos.push({ papel: "bus", componente: b.pin.componente, pin: b.pin.pin, lineas: { desde: l.length, hasta: l.length } })
    if (b.pinDeDisparo) {
      l.push(cpp`  pinMode(${constanteDePin(b.pinDeDisparo)}, OUTPUT);`)
      const desde = l.length
      l.push(cpp`  digitalWrite(${constanteDePin(b.pinDeDisparo)}, LOW);  ${comentario`${texto(b.protocolo, "protocolo")}: el disparo arranca en bajo`}`)
      pasos.push({ papel: "disparo", componente: b.pinDeDisparo.componente, pin: b.pinDeDisparo.pin, lineas: { desde, hasta: l.length } })
    }
  }
  for (const s of salidas) {
    if (s.escritura.kind === "posicion") {
      // El driver deja el pin generando la señal; la primera posición que se le pide es la de reposo.
      l.push(cpp`  ${nombres.deBackend(s.escritura.backend.iniciar, "escritura.iniciar")}(${constanteDePin(s.pin)}, ${canalDeSalida(s)});`)
      const desde = l.length
      l.push(cpp`  ${nombres.deBackend(s.escritura.backend.escribir, "escritura.escribir")}(${canalDeSalida(s)}, ${pulsoDeAccion(s, s.reposo, "reposo")});  ${comentario`${componente(s.actuador).dato} arranca en reposo (${texto(s.reposo, "reposo")})`}`)
      pasos.push({ papel: "salida", componente: s.pin.componente, pin: s.pin.pin, reposo: s.reposo, lineas: { desde, hasta: l.length } })
      continue
    }
    // Escritura por nivel (N1): el orden de las dos líneas del arranque.
    // - Lo de siempre: se configura la salida y después se escribe el reposo. Así arrancan todas
    //   las salidas con reposo en BAJO y todas las que sacan su nivel de la topología (un LED).
    //   El texto de esos programas no cambia ni un carácter.
    // - Una pieza que DECLARA sus niveles y tiene el reposo en ALTO: se escribe PRIMERO y después
    //   se configura la salida. Al revés, entre una línea y la otra el pin ya es salida y todavía
    //   tiene el nivel que traía (bajo, al arrancar): una pieza que se activa en bajo quedaría
    //   activada ese instante. Escribiendo antes, el pin pasa de entrada a salida ya en alto.
    //   Que escribir antes de configurar deje el nivel puesto depende del core de la placa: leído
    //   en el core de Espressif instalado (`digitalWrite` no mira el modo del pin y `pinMode` no
    //   escribe ningún nivel); NO medido con un instrumento.
    //
    // Por qué no alcanza a un LED con la regla «apagar» (su reposo también es ALTO): el diseño
    // proponía decidir sólo por el nivel, creyendo que ningún test fijaba ese programa. Sí lo
    // fijan, byte a byte (`codegen-h02-inyeccion` D1, `codegen-pulso-eco` REG-1). En un LED el
    // instante en bajo es un LED apagado unos microsegundos antes de quedar encendido: no activa
    // nada. Extenderlo a toda salida con reposo en alto es sacar `s.escritura.declarada` de esta
    // condición y recalcular esas huellas: es una decisión, no un descuido.
    //
    // Decisión del dueño del 2026-12-05 (decisión 4 de la llave con transistor): TODA pieza que
    // declara cómo se prende arranca apagada, con el reposo escrito ANTES de `pinMode`, también con
    // el reposo en BAJO (el buzzer por llave: con la base en bajo, la carga no suena). El orden deja
    // de depender del nivel para las piezas que lo declaran; el LED, que lo saca de la topología,
    // sigue como siempre. El comentario del `pinMode` dice el nivel que ya quedó escrito.
    const reposoPrimero = s.escritura.declarada
    const reposoEnAlto = s.escritura.nivelReposo === NIVEL_DIGITAL_DE.alto
    const configurar = reposoPrimero
      ? reposoEnAlto
        ? cpp`  pinMode(${constanteDePin(s.pin)}, OUTPUT);  ${comentario`el reposo ya esta escrito: asi el pin no arranca como salida en bajo`}`
        : cpp`  pinMode(${constanteDePin(s.pin)}, OUTPUT);  ${comentario`el reposo ya esta escrito antes de hacer el pin salida`}`
      : cpp`  pinMode(${constanteDePin(s.pin)}, OUTPUT);`
    const dejarEnReposo = cpp`  digitalWrite(${constanteDePin(s.pin)}, ${nivelDe(s.escritura.nivelReposo, "nivelReposo")});  ${comentario`${componente(s.actuador).dato} arranca en reposo (${texto(s.reposo, "reposo")})`}`
    l.push(reposoPrimero ? dejarEnReposo : configurar)
    const desde = l.length
    l.push(reposoPrimero ? configurar : dejarEnReposo)
    pasos.push({ papel: "salida", componente: s.pin.componente, pin: s.pin.pin, reposo: s.reposo, lineas: { desde, hasta: l.length } })
  }
  l.push(cpp`}`)
  const setupHasta = l.length
  l.push(cpp``)
  l.push(cpp`void loop() {`)
  const loopDesde = l.length
  if (buses.length > 0 || hayAnalogicas) l.push(cpp`  const uint32_t ahora = millis();`)
  for (const b of buses) {
    l.push(cpp`  ${comentario`${componente(b.componente).dato}.${texto(b.terminal, "terminal")}: el primer intento despues de la espera tras el encendido; despues, uno por periodo.`}`)
    l.push(cpp`  if (${intentadaDeBus(b)} ? ahora - ${ultimoIntentoDeBus(b)} >= ${periodoDeBus(b)} : ahora >= ${esperaDeBus(b)}) {`)
    l.push(cpp`    ${intentadaDeBus(b)} = true;`)
    l.push(cpp`    ${ultimoIntentoDeBus(b)} = ahora;`)
    if (b.pinDeDisparo) l.push(cpp`    ${validezDeBus(b)} = ${nombres.deBackend(b.backend.funcion, "backend.funcion")}(${constanteDePin(b.pin)}, ${constanteDePin(b.pinDeDisparo)}, ${datosDeBus(b)});`)
    else l.push(cpp`    ${validezDeBus(b)} = ${nombres.deBackend(b.backend.funcion, "backend.funcion")}(${constanteDePin(b.pin)}, ${datosDeBus(b)});`)
    l.push(cpp`  }`)
  }
  for (const lectura of lecturas) {
    if (lectura.kind === "nivel") l.push(cpp`  const float ${variableDeLectura(lectura)} = ${funcionDeLectura(lectura)}();`)
    else if (lectura.kind === "analogica")
      l.push(cpp`  const uint32_t ${variableDeLectura(lectura)} = ${nombres.deBackend(lectura.conversor.backend.sumar, "conversor.sumar")}(${constanteDePin(lectura.pin)}, ${palabra(lectura.conversor.backend.entrada, MUESTRAS_POR_ENTRADA, "conversor.entrada")});`)
    else {
      const datos = datosDeBus(lectura.bus)
      l.push(cpp`  const bool ${validezDeLectura(lectura)} = ${validezDeBus(lectura.bus)};`)
      l.push(cpp`  const float ${variableDeLectura(lectura)} = ${expresionDeBackend(lectura.campo.expresion(datos.texto), "backend.campo.expresion")};`)
    }
  }
  if (hayAnalogicas) {
    // D5: una vez por segundo, sin `delay`: la misma cuenta con `millis()` que los buses.
    l.push(cpp`  if (ahora - ultima_impresion >= IMPRESION_MS) {`)
    l.push(cpp`    ultima_impresion = ahora;`)
    for (const lectura of analogicas) {
      // Corte 4: lo que ve el alumno («Potenciometro: posicion 47,3 %») y, al final, la lectura
      // para el docente. Sin un valor que se pueda mostrar, sólo la lectura.
      const variable = variableDeLectura(lectura)
      const impresion = impresionDe(lectura)
      const nombre = texto(impresion.nombre, "impresion.nombre")
      const etiqueta = texto(impresion.etiqueta, "impresion.etiqueta")
      const v = impresion.valor
      // LM35: en milivoltios lo que va al final es la tensión, «(281 mV)»; en escala, «(lectura X de 4095)».
      const enTension = lectura.conversor.backend.entrada === "tension"
      const muestras = palabra(lectura.conversor.backend.entrada, MUESTRAS_POR_ENTRADA, "conversor.entrada")
      if (v) {
        const signo = palabra(v.sumando < 0 ? "-" : "+", SIGNOS, "impresion.sumando")
        const sumando = entero(Math.abs(v.sumando), "impresion.sumando", { max: Number.MAX_SAFE_INTEGER })
        const multiplicador = entero(v.multiplicador, "impresion.multiplicador", { min: -Number.MAX_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER })
        const divisor = entero(v.divisor, "impresion.divisor", { min: 1, max: Number.MAX_SAFE_INTEGER })
        const paso = entero(v.paso, "impresion.paso", { min: 1, max: UINT16_MAX })
        const redondeo = palabra(impresion.haciaArriba ? "arriba" : "abajo", HACIA_ARRIBA, "impresion.haciaArriba")
        const simbolo = texto(impresion.simbolo, "impresion.simbolo")
        l.push(cpp`    Serial.print(${cadena`${nombre}: ${etiqueta} `});`)
        l.push(cpp`    imprimir_valor(${multiplicador}LL * ${variable} ${signo} ${sumando}LL, ${divisor}LL, ${redondeo}, ${paso});`)
        l.push(enTension ? cpp`    Serial.print(${cadena` ${simbolo} (`});` : cpp`    Serial.print(${cadena` ${simbolo} (lectura `});`)
      } else {
        l.push(enTension ? cpp`    Serial.print(${cadena`${nombre}: ${etiqueta} (`});` : cpp`    Serial.print(${cadena`${nombre}: ${etiqueta} (lectura `});`)
      }
      l.push(cpp`    Serial.print(${variable} / ${muestras});`)
      if (enTension) {
        l.push(cpp`    Serial.println(" mV)");`)
        continue
      }
      l.push(cpp`    Serial.print(" de ");`)
      l.push(cpp`    Serial.print(CONVERSOR_TOPE);`)
      l.push(cpp`    Serial.println(")");`)
    }
    l.push(cpp`  }`)
  }
  for (const s of salidas) {
    const activa = activaDeRegla(s)
    const umbral = flotante(s.umbral, "umbral")
    l.push(cpp``)
    l.push(cpp`  ${comentario`${regla(s.regla).dato} -> ${componente(s.actuador).dato}`}`)
    // El tramo de la regla arranca en su comentario, como en todas (lo fija el mapa).
    const reglaDesde = l.length
    if (s.lectura.kind === "analogica" && s.enSuma) {
      // El umbral convertido, explicado para quien lee el programa: la suma que se compara y en qué
      // lectura de una sola conversión cae el número de la regla.
      const e = s.enSuma
      const lectura = e.lecturaExacta ? conComa(e.lecturaDelUmbral, "lecturaDelUmbral") : texto(`aprox. ${conComa(e.lecturaDelUmbral, "lecturaDelUmbral").texto}`, "lecturaDelUmbral")
      // LM35: en milivoltios el número de la regla cae en una tensión, no en una lectura de un tope.
      l.push(
        s.lectura.conversor.backend.entrada === "tension"
          ? cpp`  ${comentario`${regla(s.regla).dato}: ${texto(s.lectura.capacidad, "capacidad")} ${texto(operador(s).texto, "cuando.comparador")} ${numero(s.umbral, "umbral")} ${texto(s.unidad, "umbral.unidad")} -> la suma de ${numero(s.lectura.conversor.muestras, "conversor.muestras")} lecturas en mV ${texto(palabra(e.operador, OPERADORES, "enSuma.operador").texto, "enSuma.operador")} ${numero(e.limite, "enSuma.limite")} (${numero(s.umbral, "umbral")} ${texto(s.unidad, "umbral.unidad")} cae en ${lectura} mV)`}`
          : cpp`  ${comentario`${regla(s.regla).dato}: ${texto(s.lectura.capacidad, "capacidad")} ${texto(operador(s).texto, "cuando.comparador")} ${numero(s.umbral, "umbral")} ${texto(s.unidad, "umbral.unidad")} -> la suma de ${numero(s.lectura.conversor.muestras, "conversor.muestras")} lecturas ${texto(palabra(e.operador, OPERADORES, "enSuma.operador").texto, "enSuma.operador")} ${numero(e.limite, "enSuma.limite")} (${numero(s.umbral, "umbral")} ${texto(s.unidad, "umbral.unidad")} cae en la lectura ${lectura} de ${numero(s.lectura.conversor.tope, "placa.adcMax")})`}`,
      )
    }
    if (s.lectura.kind === "analogica" && s.enSuma)
      l.push(cpp`  const bool ${activa} = ${variableDeLectura(s.lectura)} ${palabra(s.enSuma.operador, OPERADORES, "enSuma.operador")} ${entero(s.enSuma.limite, "enSuma.limite", { max: UINT32_MAX })};`)
    else if (s.lectura.kind === "protocolo") l.push(cpp`  const bool ${activa} = ${validezDeLectura(s.lectura)} && ${variableDeLectura(s.lectura)} ${operador(s)} ${umbral};`)
    else l.push(cpp`  const bool ${activa} = ${variableDeLectura(s.lectura)} ${operador(s)} ${umbral};`)
    if (s.escritura.kind === "posicion") {
      // Sólo se le escribe al temporizador cuando la posición pedida cambia, no en cada vuelta.
      const pedido = pulsoPedidoDeSalida(s)
      const actual = pulsoActualDeSalida(s)
      l.push(cpp`  const uint16_t ${pedido} = ${activa} ? ${pulsoDeAccion(s, s.accion, "entonces.accion")} : ${pulsoDeAccion(s, s.reposo, "reposo")};`)
      l.push(cpp`  if (${pedido} != ${actual}) {`)
      l.push(cpp`    ${actual} = ${pedido};`)
      l.push(cpp`    ${nombres.deBackend(s.escritura.backend.escribir, "escritura.escribir")}(${canalDeSalida(s)}, ${pedido});`)
      l.push(cpp`  }`)
    } else l.push(cpp`  digitalWrite(${constanteDePin(s.pin)}, ${activa} ? ${nivelDe(s.escritura.nivelObjetivo, "nivelObjetivo")} : ${nivelDe(s.escritura.nivelReposo, "nivelReposo")});`)
    reglasEnElLoop.push({ regla: s.regla, lineas: { desde: reglaDesde, hasta: l.length } })
  }
  l.push(cpp`}`)
  const loopHasta = l.length
  l.push(cpp``)
  const congelar = (r: RangoDeLineas): RangoDeLineas => Object.freeze({ desde: r.desde, hasta: r.hasta })
  const mapa: MapaDelPrograma = Object.freeze({
    alIniciar: Object.freeze({ lineas: congelar({ desde: setupDesde, hasta: setupHasta }), pasos: Object.freeze(pasos.map((p) => Object.freeze({ ...p, lineas: congelar(p.lineas) }))) }),
    porSiempre: Object.freeze({ lineas: congelar({ desde: loopDesde, hasta: loopHasta }) }),
    reglas: Object.freeze(reglasEnElLoop.map((r) => Object.freeze({ regla: r.regla, lineas: congelar(r.lineas) }))),
  })
  return { texto: unirLineas(l), mapa }
}
