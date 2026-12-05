// Catálogo — Gate 3 de "Programación por Intención".
//
// Tipos + reglas GENÉRICAS del core, traducidos de D_catalog_design.md y
// T_diseno_consolidado.md §4. Puro, sin I/O: el hashing real de catálogo vive
// ÚNICAMENTE en `adaptadores/hash-catalogo.node.ts` (único import de `node:crypto`),
// inyectado acá como `(texto: string) => string` — este archivo NUNCA importa
// `node:crypto` directo (R4).
//
// Las reglas (`evaluarRequisito`, `asignarPin`, `propagarMagnitud`, `validarConexion`,
// `reemplazarSensor`) despachan SIEMPRE por `tipo`/`rol`/`clase` genérico — nunca por
// id de componente. Es lo que permite el test
// `catalogo-sin-cambio-de-core-al-agregar-componente`: un componente sintético nuevo,
// agregado sólo como DATO en `catalogo-datos.ts` (o un fixture de test), se procesa
// sin tocar ningún `.ts` de este módulo.

import type { Placa, RegistroPin, Restriccion } from "./placas.ts"
import type { ComportamientoRegla } from "./ir.ts"
import type { Motivo } from "./motivos.ts"
import { canonicalizar, clonarProfundo, congelarProfundo } from "./canonico.ts"
import type { AVISOS_DE_COMPONENTE, CLASES, DIRECCIONES, ELECTRICAS, MAGNITUDES, MECANISMOS_DE_LECTURA, NIVELES_LOGICOS, ROLES_DE_TERMINAL, UNIDADES } from "./registros/vocabulario.ts"
import { CURVAS_ANALOGICAS, PROTOCOLOS_DE_ESCRITURA, PROTOCOLOS_DE_LECTURA } from "./registros/vocabulario.ts"

// ════════════════════════════════════════════════════════════════════════════════════
// Tipos (T_diseno_consolidado.md §4.1)
// ════════════════════════════════════════════════════════════════════════════════════

// Component System Foundation #1 (D-03/D-05 del Decision Freeze): `resistencia`/`ohm`
// para el valor del requisito del LED como `Cantidad` (nunca un número suelto) y
// `tension`/`volt` para los terminales de potencia de la placa.
// Component Knowledge F2a (CK-01): los vocabularios son datos (`registros/vocabulario.ts`)
// y estos tipos se DERIVAN de ellos. Sólo cambió de dónde sale el tipo, no su valor.
export type Magnitud = keyof typeof MAGNITUDES
export type Unidad = keyof typeof UNIDADES

export interface Cantidad {
  readonly valor: number
  readonly unidad: Unidad
  readonly magnitud: Magnitud
}

export interface Rango {
  readonly min: Cantidad
  readonly max: Cantidad
}

export type DestinoFijo = "V5" | "V3" | "VLOGICA" | "GND" | "SDA" | "SCL" | { readonly externo: string }

/**
 * Terminal tal como lo DECLARAN los datos (`catalogo-datos.ts`, fixtures). No trae
 * `asignable`: eso no es dato fuente, se deriva una sola vez en `construirCatalogo`
 * (D-04 del Decision Freeze) — ver `Terminal`, abajo.
 */
export interface TerminalDatos {
  readonly id: string
  readonly rol: (typeof ROLES_DE_TERMINAL)[number]
  readonly electrica: (typeof ELECTRICAS)[number]
  readonly requierePwm?: boolean
  readonly destinoFijo?: DestinoFijo
  /**
   * Dato declarativo del catálogo (D5/H-4, `PHASE_2_SLICE_1_HARDENING_DESIGN.md` §1-2):
   * este terminal necesita un pull-up (o pull-down) INTERNO del pin para leer bien —
   * hoy sólo `pulsador.senal` lo declara (`catalogo-datos.ts`, INPUT_PULLUP,
   * `circuito.ts:1104`). Lo consume `evaluarRestriccionesPin` (más abajo): combinado
   * con `RegistroPin.restricciones.includes("soloEntrada")` (esos pines NO tienen
   * pull-up/pull-down real, `circuito.ts:339-343`) emite `PIN_SIN_PULLUP_INTERNO`.
   * `undefined`/`false` es "no lo necesita" (default) — nunca se infiere del `rol` ni
   * del nombre del componente, sólo del dato explícito del catálogo.
   */
  readonly requierePullUpInterno?: boolean
  /**
   * CK-CG1: el terminal queda en ALTO en reposo por un pull-up EXTERNO a la pieza (un bus de un
   * solo cable lo requiere: Aosong, Manual AM2302 v1.1, §7.2). Es un hecho del terminal, no una
   * verificación: el Engine NO comprueba que el pull-up esté montado ni su valor (deuda
   * DHT-PULLUP-01). Lo consume `evaluarRestriccionesPin`: un pin cuya configuración de arranque
   * depende de su nivel al reset (`strappingVddSdio`) no sirve para un terminal así.
   */
  readonly pullUpExterno?: boolean
  /**
   * Lectura analógica (decisión del dueño, 2026-12-05: «sí a las cuatro del potenciómetro y la
   * LDR»): el terminal sólo puede ir a un pin que NO se puede manejar como salida
   * (`RegistroPin.capacidades.salidaDigital` en `false`). Es un hecho de la pieza: el cursor de un
   * potenciómetro puede quedar pegado a un extremo, y si el pin quedara como salida por error (un
   * programa equivocado, otra regla) el pin y el riel se pelearían sin ninguna resistencia en el
   * medio. En un pin que no puede ser salida eso no pasa nunca. Lo consume `evaluarRestriccionesPin`
   * (`PIN_CON_SALIDA`, bloqueante), mirando la CAPACIDAD del pin, nunca su número.
   * `undefined`/`false` = cualquier pin que acepte el terminal.
   */
  readonly requierePinSinSalida?: boolean
  /**
   * CK-HCSR04: el terminal ENTREGA en alto la tensión del terminal de alimentación de la MISMA
   * pieza que se nombra acá (su `id`). Es un hecho de la pieza: un módulo que se alimenta con
   * 5 V y saca su señal con esa misma tensión. Cuánto es en volts depende de la placa (a qué
   * riel resuelve esa alimentación), así que no se escribe un número: lo resuelve
   * `tensionEntregada`. Lo consume el requisito `adaptacion-nivel` de `evaluarRequisito`.
   * Ausente = el terminal no impone una tensión propia a la placa.
   */
  readonly nivelDeSalida?: string
  /**
   * Sentido eléctrico real del terminal — NO se infiere del `rol` (un rol es un
   * nombre de dominio, no una propiedad eléctrica): un ánodo de LED necesariamente
   * empuja corriente ("salida"), pero un terminal "senal" puede ser cualquiera de
   * las tres según el componente (un pulsador LEE, un DHT22 también LEE por su pin
   * DATA). Sin declarar esto, `asignarPin` no puede distinguir "GPIO34 sirve para
   * leer un sensor" de "GPIO34 sirve para prender un LED" — y GPIO34 sólo sirve
   * para lo primero (circuito.ts: GPIO_SOLO_ENTRADA, Gate 1). `undefined` en un
   * terminal `riel-fijo` es correcto: no se le asigna un pin, va directo al riel.
   */
  readonly direccion?: (typeof DIRECCIONES)[number]
}

/**
 * Terminal tal como lo EXPONE un catálogo construido. `asignable` es la ÚNICA
 * derivación autorizada (D-04): `true` si el terminal acepta `AsignarPin` (un GPIO
 * lógico). Ningún consumidor vuelve a interpretar `electrica` por su cuenta — leen
 * este campo (o la fachada `conocimiento/`).
 *
 * `asignable: false` NO significa "no se puede conectar": un terminal `riel-fijo` es
 * físicamente real y se conecta (a un terminal de potencia de la placa o con
 * `Conectar`); lo que no tiene es un GPIO lógico propio. Físicamente conectable ≠
 * lógicamente asignable (D-05).
 */
export interface Terminal extends TerminalDatos {
  readonly asignable: boolean
}

/** La regla única de D-04. Sólo la usa `construirCatalogo`. */
function derivarAsignable(terminal: TerminalDatos): boolean {
  return terminal.electrica !== "riel-fijo"
}

/**
 * CK-CG1: CÓMO obtiene físicamente la pieza una capacidad. Dato declarativo de Component
 * Knowledge: dice QUÉ mecanismo/protocolo habla la pieza y sus restricciones objetivas de uso,
 * nunca cómo se implementa (sin librerías, clases, llamadas ni código). El mecanismo entrega la
 * capacidad en su `unidad` declarada (la canónica de la fachada). Ausente = la capacidad se lee
 * por el nivel de su terminal (derivación por topología, Codegen S1).
 *
 * Contrato semántico para un consumidor (Codegen S2, D3 = A): una lectura puede ser VÁLIDA (y
 * la condición se evalúa verdadera o falsa) o INVÁLIDA, que no es «falso»: no satisface la
 * condición, invalida la lectura anterior y lleva al actuador de esa regla a su reposo.
 */
export type LecturaDeCapacidad = LecturaPorProtocolo | LecturaAnalogica

/** Lectura por un protocolo de `PROTOCOLOS_DE_LECTURA` (un DHT, el ultrasónico). */
export interface LecturaPorProtocolo {
  /** Terminal asignable por el que llega la capacidad. */
  readonly terminal: string
  /**
   * CK-HCSR04: terminal asignable de SALIDA por el que el microcontrolador inicia la medición,
   * cuando el protocolo usa uno distinto del terminal por el que llega la respuesta (familia
   * `pulso-eco`). Ausente = el protocolo inicia y lee por el mismo `terminal`.
   */
  readonly terminalDeDisparo?: string
  readonly mecanismo: Extract<(typeof MECANISMOS_DE_LECTURA)[number], "protocolo">
  readonly protocolo: keyof typeof PROTOCOLOS_DE_LECTURA
  /** Intervalo mínimo entre lecturas (magnitud `tiempo`). */
  readonly periodoMinimo?: Cantidad
  /** Espera mínima después del encendido antes de la primera instrucción (magnitud `tiempo`). */
  readonly esperaTrasEncendido?: Cantidad
}

/**
 * Lectura analógica (tanda 3, forma B del diseño del 2026-12-04): la pieza entrega una tensión en
 * `terminal` y declara qué significa con una curva (`CURVAS_ANALOGICAS`). Cómo la convierte en un
 * número cada placa NO va acá: es del generador (un conversor por placa). Sin tiempos: una lectura
 * analógica no tiene trama ni espera de protocolo.
 */
export interface LecturaAnalogica {
  /** Terminal asignable, analógico y de entrada, por el que llega la tensión. */
  readonly terminal: string
  readonly mecanismo: Extract<(typeof MECANISMOS_DE_LECTURA)[number], "analogica">
  readonly curva: CurvaAnalogica
}

export type CurvaAnalogica = CurvaProporcional | CurvaLinealEnTension

/**
 * Un punto de una curva sobre la escala del conversor: en la escala `escala` (fracción del tope,
 * de 0 a 1) la capacidad vale `valor` (en la magnitud y la unidad de la capacidad).
 */
export interface PuntoDeCurva {
  readonly escala: number
  readonly valor: Cantidad
}

/**
 * `proporcional` (`CURVAS_ANALOGICAS`): la capacidad es lineal en la escala, por los dos puntos.
 * Fuera del tramo entre los dos, la recta sigue (la escala no se recorta acá).
 */
export interface CurvaProporcional {
  readonly forma: Extract<keyof typeof CURVAS_ANALOGICAS, "proporcional">
  readonly puntos: readonly [PuntoDeCurva, PuntoDeCurva]
}

/**
 * Un punto de una curva sobre la tensión absoluta: con `tension` (magnitud `tension`) en el terminal,
 * la capacidad vale `valor` (en la magnitud y la unidad de la capacidad).
 */
export interface PuntoEnTension {
  readonly tension: Cantidad
  readonly valor: Cantidad
}

/**
 * `lineal-en-tension` (`CURVAS_ANALOGICAS`, LM35, 2026-12-05): la capacidad es lineal en la tensión
 * absoluta del terminal, por los dos puntos. Mismo criterio que `proporcional`: fuera del tramo, la
 * recta sigue. La placa tiene que medir volts, no una escala: sin un conversor que entregue
 * tensión, el generador falla cerrado.
 */
export interface CurvaLinealEnTension {
  readonly forma: Extract<keyof typeof CURVAS_ANALOGICAS, "lineal-en-tension">
  readonly puntos: readonly [PuntoEnTension, PuntoEnTension]
}

export interface Capacidad {
  readonly id: string
  readonly magnitud?: Magnitud
  readonly unidad?: Unidad
  readonly rango?: Rango
  readonly resolucion?: Cantidad
  /** CK-CG1: ver `LecturaDeCapacidad`. Entra al hash con la capacidad. */
  readonly lectura?: LecturaDeCapacidad
}

/**
 * Relación determinista declarada por un componente (D-12/§4 del modelo normativo).
 * `spec.valor`, cuando existe, es una `Cantidad` (p. ej. 220 ohm), nunca un número
 * suelto. Un tipo de requisito sin evaluador en `evaluarRequisito` queda como
 * "no verificado por el motor" en la admisión (nunca se finge que se valida).
 */
export interface Requisito {
  readonly tipo: "resistencia-serie" | "adaptacion-nivel" | "capacidad-pin" | "resistencia-pull" | "componente-auxiliar"
  readonly enTerminal?: string
  /** `serie`/`aMasa` (CK-HCSR04, requisito `adaptacion-nivel`): los dos valores del divisor, la
   * pieza entre el terminal y el pin y la pieza entre el pin y masa.
   * `hacia` (requisito `resistencia-pull`): a qué riel va la otra pata de la pieza pedida
   * (`RIELES_DE_PULL`). Es lo que el requisito SIGNIFICA: la IR no tiene nodos de riel, así que el
   * motor no lo puede ver montado (ver `evaluarRequisito`). */
  readonly spec: Readonly<Record<string, unknown>> & { readonly tipoComponente?: string; readonly valor?: Cantidad; readonly serie?: Cantidad; readonly aMasa?: Cantidad; readonly hacia?: string }
}

/**
 * Componente tal como lo declaran los datos. Sin nombres visibles ni textos: eso es
 * pedagogía y vive en el anexo `conocimiento/anexos/pedagogia-es-AR.ts` (D-10). Sin
 * datos de renderer: anexo de representación (D-09).
 */
export interface ComponenteDatos {
  readonly id: string
  readonly clase: (typeof CLASES)[number]
  readonly terminales: readonly TerminalDatos[]
  readonly capacidades: readonly Capacidad[]
  readonly requisitos: readonly Requisito[]
  /** D-11: acciones que ESTE actuador ofrece (ids de `DEFINICIONES_ACCION`). */
  readonly acciones?: readonly string[]
  /** CK-SERVO: ver `PropiedadDeclarada`. Entra al hash. */
  readonly propiedades?: readonly PropiedadDeclarada[]
  /** Codegen servo: ver `EscrituraDeAccion`. Entra al hash. */
  readonly escritura?: EscrituraDeAccion
  /**
   * CK-SERVO: cuántas piezas de este tipo admite UN proyecto. Es un límite declarado, no un
   * cálculo: el servo se autoriza de a uno porque su consumo no está demostrado contra el riel de
   * la placa (revisión eléctrica del 2026-12-03, deuda SERVO-CORRIENTE-01). Ausente = sin límite.
   * Entra al hash. Lo consume `validarTecnico` (`LIMITE_DE_PIEZAS_EXCEDIDO`).
   */
  readonly maximoPorProyecto?: number
  /** CK-SERVO: avisos que la pieza declara sobre sí misma (`AVISOS_DE_COMPONENTE`). Entra al hash. */
  readonly avisos?: readonly (typeof AVISOS_DE_COMPONENTE)[number][]
  readonly compatibilidades?: { readonly placas?: readonly string[] }
}

/**
 * CK-SERVO: una propiedad que cada pieza de este tipo TIENE que traer en `Componente.propiedades`
 * (la IR la guarda como un número, en la `unidad` que se declara acá). Toda propiedad declarada
 * es obligatoria: nadie inventa un valor por defecto.
 *
 * `estadoDe` dice a qué acción del tipo le da su valor: la posición de trabajo es la de `mover`,
 * la de reposo es la de `volver`. Es lo que une «el actuador está en ese estado» con un número.
 *
 * Hasta este corte `Componente.propiedades` era una bolsa que nadie validaba (`ir.ts` prometía
 * que lo hacía el catálogo y no había nada). Lo que una pieza NO declara sigue sin mirarse.
 */
export interface PropiedadDeclarada {
  readonly id: string
  readonly magnitud: Magnitud
  readonly unidad: Unidad
  readonly rango: Rango
  readonly estadoDe?: string
}

/**
 * Codegen servo: CÓMO recibe físicamente la pieza el estado que le pide una acción. Espejo de
 * `LecturaDeCapacidad`: dice qué protocolo entiende la pieza y sus números, nunca cómo se
 * implementa. Ausente = el actuador se escribe por el nivel de su terminal (la derivación por
 * topología de Codegen S1: un LED).
 *
 * Dos mecanismos (`MECANISMOS_DE_ESCRITURA`), y el campo `mecanismo` dice cuál:
 * - `protocolo` (`EscrituraPorProtocolo`): la pieza entiende una señal con forma (un servo).
 * - `nivel` (`EscrituraPorNivel`, N1): la pieza mira el nivel del terminal y declara cuál es el
 *   de cada acción. Es para las piezas en las que la forma no alcanza para saber la polaridad.
 */
export type EscrituraDeAccion = EscrituraPorProtocolo | EscrituraPorNivel

/** Un nivel lógico de un terminal digital, como lo declara una pieza (`NIVELES_LOGICOS`). */
export type NivelLogico = (typeof NIVELES_LOGICOS)[number]

/**
 * Escritura por nivel (N1): el nivel del terminal ES el estado de la pieza, y la pieza dice qué
 * nivel corresponde a cada una de sus acciones. Una pieza «activa en bajo» declara
 * `{ encender: "bajo", apagar: "alto" }`.
 *
 * La polaridad es un dato y no se deduce: hay módulos que se activan en alto y otros en bajo, y
 * ni el nombre ni la forma de los terminales lo dicen. Por eso `nivelDe` nombra TODAS las
 * acciones de la pieza, y una acción y su complemento llevan niveles opuestos (lo exige la
 * admisión). El reposo de una regla es el complemento de su acción: sale solo de este dato.
 */
export interface EscrituraPorNivel {
  /** Terminal asignable, digital y de SALIDA, cuyo nivel maneja la placa. */
  readonly terminal: string
  readonly mecanismo: "nivel"
  /** Acción de la pieza → nivel del terminal mientras la pieza está en ese estado. */
  readonly nivelDe: Readonly<Record<string, NivelLogico>>
}

/**
 * Con `pulso-de-posicion`: el valor de cada acción es el de la propiedad que la nombra
 * (`PropiedadDeclarada.estadoDe`). El ancho del pulso es LINEAL entre `pulsoEnMinimo` (para el
 * mínimo del rango de esa propiedad) y `pulsoEnMaximo` (para el máximo).
 */
export interface EscrituraPorProtocolo {
  /** Terminal asignable de SALIDA por el que la placa manda la señal. */
  readonly terminal: string
  readonly mecanismo: "protocolo"
  readonly protocolo: keyof typeof PROTOCOLOS_DE_ESCRITURA
  /** Cada cuánto se repite el pulso (magnitud `tiempo`). */
  readonly periodo: Cantidad
  /** Ancho del pulso para el mínimo y para el máximo del rango de la propiedad (magnitud `tiempo`). */
  readonly pulsoEnMinimo: Cantidad
  readonly pulsoEnMaximo: Cantidad
}

export type DefectoDePropiedad =
  | { readonly causa: "faltante"; readonly propiedad: string }
  | { readonly causa: "no-numerica"; readonly propiedad: string }
  | { readonly causa: "fuera-de-rango"; readonly propiedad: string; readonly valor: number }

/**
 * CK-SERVO: qué le falta o le sobra a las propiedades de UNA pieza contra lo que su tipo declara.
 * Regla pura (no camina la IR). Un valor que no es un número finito no se compara con el rango:
 * `"90"`, `NaN` e `Infinity` son «no numérica», nunca se convierten.
 */
export function evaluarPropiedades(componente: Pick<ComponenteCatalogo, "propiedades">, propiedades: Readonly<Record<string, unknown>>): readonly DefectoDePropiedad[] {
  const defectos: DefectoDePropiedad[] = []
  for (const declarada of componente.propiedades ?? []) {
    if (!Object.hasOwn(propiedades, declarada.id) || propiedades[declarada.id] === undefined || propiedades[declarada.id] === null) {
      defectos.push({ causa: "faltante", propiedad: declarada.id })
      continue
    }
    const valor = propiedades[declarada.id]
    if (typeof valor !== "number" || !Number.isFinite(valor)) defectos.push({ causa: "no-numerica", propiedad: declarada.id })
    else if (estaFueraDeRango(valor, declarada.rango)) defectos.push({ causa: "fuera-de-rango", propiedad: declarada.id, valor })
  }
  return defectos
}

/** Componente tal como lo expone un catálogo construido (terminales con `asignable`). */
export interface ComponenteCatalogo extends Omit<ComponenteDatos, "terminales"> {
  readonly terminales: readonly Terminal[]
}

/**
 * D-11: registro global de DEFINICIONES de acción. Cada actuador declara cuáles ofrece
 * (`ComponenteDatos.acciones`); una acción es aplicable a un componente si y sólo si su
 * tipo la declara. Sin parámetros todavía (ON-04 sigue pendiente). CK-SERVO no lo resuelve: el
 * servo guarda sus dos posiciones como propiedades de la pieza (`PropiedadDeclarada`), porque un
 * actuador admite una sola regla y entonces tiene exactamente dos estados (decisión del dueño,
 * 2026-12-03).
 *
 * En una regla de NIVEL, el id guardado en `entonces.accion` es un ESTADO OBJETIVO
 * sostenido ("encender" = el actuador está encendido mientras la condición es verdadera),
 * no una acción puntual (Semantic Vertical #3, ver `ir.ts::EntoncesComportamiento`).
 */
export interface DefinicionAccion {
  readonly id: string
  /**
   * Semantic Vertical #3 (OPEN-2): el estado objetivo COMPLEMENTARIO declarado. Es lo
   * único que permite derivar el estado de REPOSO de una regla de nivel (reposo =
   * complemento del objetivo) y normalizar "salvo cuando". Es semántica del catálogo:
   * entra al hash. Ausente = no hay complemento: nadie lo calcula ni lo inventa.
   */
  readonly complementaria?: string
}

export const DEFINICIONES_ACCION: readonly DefinicionAccion[] = [
  { id: "encender", complementaria: "apagar" },
  { id: "apagar", complementaria: "encender" },
  // CK-SERVO: un actuador de posición. El reposo de «mover» es «volver», y al revés.
  { id: "mover", complementaria: "volver" },
  { id: "volver", complementaria: "mover" },
]

/**
 * Semantic Vertical #3: el complemento DECLARADO de `accion` para un tipo de actuador, o
 * `undefined`. Hay complemento sólo si (1) el registro lo declara, (2) la relación es
 * simétrica en el registro y (3) el tipo ofrece las DOS acciones. Nunca una negación
 * genérica ni una rama por componente. `registro` es inyectable para fixtures de test.
 */
export function complementoDeAccion(componente: Pick<ComponenteCatalogo, "acciones">, accion: string, registro: readonly DefinicionAccion[] = DEFINICIONES_ACCION): string | undefined {
  const declaradas = componente.acciones ?? []
  if (!declaradas.includes(accion)) return undefined
  const complemento = registro.find((d) => d.id === accion)?.complementaria
  if (complemento === undefined || !declaradas.includes(complemento)) return undefined
  return registro.find((d) => d.id === complemento)?.complementaria === accion ? complemento : undefined
}

export interface ConversionUnidad {
  readonly de: Unidad
  readonly a: Unidad
  readonly magnitud: Magnitud
  /** factor multiplicativo + offset: destino = valor*factor + offset (°F = °C*1.8+32). */
  readonly factor: number
  readonly offset: number
}

export interface Catalogo {
  readonly version: string
  readonly hash: string
  readonly componentes: readonly ComponenteCatalogo[]
  readonly placas: readonly Placa[]
  readonly unidades?: { readonly conversiones: readonly ConversionUnidad[] }
  obtenerComponente(tipo: string): ComponenteCatalogo | undefined
  tienePlaca(id: string): boolean
  pinesDePlaca(id: string): readonly RegistroPin[] | undefined
}

// ════════════════════════════════════════════════════════════════════════════════════
// Construcción — datos declarativos + hasher inyectado → Catalogo con métodos
// ════════════════════════════════════════════════════════════════════════════════════

export interface DatosCatalogo {
  readonly version: string
  readonly componentes: readonly ComponenteDatos[]
  readonly placas: readonly Placa[]
  readonly unidades?: { readonly conversiones: readonly ConversionUnidad[] }
}

// ════════════════════════════════════════════════════════════════════════════════════
// Identidad semántica del catálogo (D-03 del Decision Freeze)
// ════════════════════════════════════════════════════════════════════════════════════
//
// `catalogoHash` representa lo que un proyecto SIGNIFICA, no cómo se muestra. Se
// calcula sobre una proyección con LISTA BLANCA explícita: un campo nuevo que alguien
// agregue a los datos NO entra al hash hasta que se lo agregue acá a propósito. Así un
// dato de presentación no puede colarse por accidente.
//
// ENTRA: ids de tipo, clase, terminales (rol, eléctrica, dirección, requisitos de pin,
// destinoFijo, nivelDeSalida) con su `asignable` derivado, capacidades con magnitud/unidad/rango,
// requisitos con su `Cantidad`, acciones declaradas, propiedades declaradas, máximo por proyecto,
// avisos, compatibilidades, placas (pines
// con capacidades/restricciones/pool, terminales de potencia, destinos de riel, i2c,
// tensión lógica, tope ADC, schemaVersion), conversiones de unidad y definiciones de
// acción.
//
// NO ENTRA: nombres visibles y textos (anexo de pedagogía), alias de entrada,
// etiquetas serigrafiadas de pin, datos de renderer (anexo de representación),
// backend de compilación (PlatformIO: toolchain, no significado), procedencia,
// madurez, y la etiqueta `version` (legible; la identidad es el hash).

function sinIndefinidos<T extends Record<string, unknown>>(objeto: T): Partial<T> {
  const salida: Record<string, unknown> = {}
  for (const [clave, valor] of Object.entries(objeto)) if (valor !== undefined) salida[clave] = valor
  return salida as Partial<T>
}

function proyeccionSemanticaTerminal(terminal: TerminalDatos): unknown {
  return sinIndefinidos({
    id: terminal.id,
    rol: terminal.rol,
    electrica: terminal.electrica,
    direccion: terminal.direccion,
    requierePwm: terminal.requierePwm,
    requierePullUpInterno: terminal.requierePullUpInterno,
    pullUpExterno: terminal.pullUpExterno,
    requierePinSinSalida: terminal.requierePinSinSalida,
    nivelDeSalida: terminal.nivelDeSalida,
    destinoFijo: terminal.destinoFijo,
    asignable: derivarAsignable(terminal),
  })
}

function proyeccionSemanticaPlaca(placa: Placa): unknown {
  return {
    id: placa.id,
    schemaVersion: placa.schemaVersion,
    voltaje: placa.voltaje,
    adcMax: placa.adcMax,
    i2c: placa.i2c,
    pines: placa.pines.map((pin) => ({ id: pin.id, banco: pin.banco, numero: pin.numero, capacidades: pin.capacidades, restricciones: pin.restricciones, enPoolAutomatico: pin.enPoolAutomatico })),
    // `?? []`: fixtures de test viejos (placas sintéticas) pueden no declararlos.
    terminalesDePotencia: (placa.terminalesDePotencia ?? []).map((t) => sinIndefinidos({ id: t.id, rol: t.rol, tension: t.tension })),
    destinosDeRiel: placa.destinosDeRiel,
  }
}

/** La proyección exacta que identifica al catálogo semántico (exportada para tests). */
export function proyeccionSemanticaCatalogo(datos: DatosCatalogo): unknown {
  return {
    componentes: datos.componentes.map((c) =>
      sinIndefinidos({
        id: c.id,
        clase: c.clase,
        terminales: c.terminales.map(proyeccionSemanticaTerminal),
        capacidades: c.capacidades,
        requisitos: c.requisitos,
        acciones: c.acciones,
        propiedades: c.propiedades,
        escritura: c.escritura,
        maximoPorProyecto: c.maximoPorProyecto,
        avisos: c.avisos,
        compatibilidades: c.compatibilidades,
      }),
    ),
    placas: datos.placas.map(proyeccionSemanticaPlaca),
    unidades: datos.unidades,
    acciones: DEFINICIONES_ACCION,
    // CK-CG1: lo que significa cada protocolo de `Capacidad.lectura` es semántica del catálogo.
    protocolosDeLectura: PROTOCOLOS_DE_LECTURA,
    // Codegen servo: ídem para lo que significa cada protocolo de `ComponenteDatos.escritura`.
    protocolosDeEscritura: PROTOCOLOS_DE_ESCRITURA,
    // Lectura analógica (tanda 3): ídem para lo que significa cada forma de curva de una lectura
    // `analogica`.
    curvasAnalogicas: CURVAS_ANALOGICAS,
  }
}

/** JSON canónico de la identidad SEMÁNTICA del catálogo (R4: sin el campo `hash`). */
export function canonicalizarCatalogo(datos: DatosCatalogo): string {
  return canonicalizar(proyeccionSemanticaCatalogo(datos))
}

export function construirCatalogo(datos: DatosCatalogo, hasher: (texto: string) => string): Catalogo {
  const hash = hasher(canonicalizarCatalogo(datos))

  // Phase 1.1 (hallazgo externo E3-03, MAJOR, evidencia/e3/scripts/e1_motor_flujo.mjs
  // TEST 2): antes, `componentes`/`placas` (y sus objetos anidados — `Terminal`,
  // `Capacidad`, `Requisito`, `RegistroPin`, ...) se exponían por REFERENCIA directa a
  // `datos`, sin congelar ni clonar. `catalogo-datos.ts` exporta constantes de módulo
  // (`LED`, `DHT22`, ...) que MUCHOS catálogos distintos importan y comparten — nada
  // impedía que un llamador retuviera esa referencia (la propia `datos`, o el objeto
  // que `obtenerComponente()` devuelve) y mutara un componente YA usado por un motor
  // en ejecución (`obtenerComponente('led').terminales.push(...)`): el motor lo veía
  // de inmediato en el próximo `validarProyecto`/`aplicarOperacion`, porque
  // `catalogo.obtenerComponente()` devolvía la MISMA referencia mutable — el catálogo
  // sólo era inmutable por convención documental, nunca de hecho.
  //
  // Fix: clon defensivo (`clonarProfundo`, `canonico.ts`) + `congelarProfundo` sobre
  // el CLON — mismo patrón que `motor.ts` usa para aislar su `canonico` de
  // `proyectoInicial` — nunca sobre `datos` en sí: el llamador conserva su propio
  // objeto intacto y mutable (los fixtures de test que reusan `LED`/`DHT22` para
  // construir VARIOS catálogos distintos siguen funcionando igual), pero el catálogo
  // construido queda TOTALMENTE aislado de cualquier mutación posterior, sea sobre
  // `datos` o sobre el objeto que devuelve `obtenerComponente()`/`pinesDePlaca()`. La
  // extensibilidad puramente declarativa (agregar un componente nuevo como DATO en
  // `datos.componentes` antes de llamar acá) sigue intacta: el freeze corre DESPUÉS,
  // sobre la copia completa, nunca antes.
  // D-04: `asignable` se deriva ACÁ, una sola vez, sobre la copia aislada — antes del
  // freeze. Es la única derivación autorizada del repo.
  const componentesConAsignable: readonly ComponenteCatalogo[] = clonarProfundo(datos.componentes).map((c) => ({
    ...c,
    terminales: c.terminales.map((t) => ({ ...t, asignable: derivarAsignable(t) })),
  }))
  const componentesAislados = congelarProfundo(componentesConAsignable)
  const placasAisladas = congelarProfundo(clonarProfundo(datos.placas))
  const unidadesAisladas = datos.unidades ? congelarProfundo(clonarProfundo(datos.unidades)) : undefined
  const porTipo = new Map(componentesAislados.map((c) => [c.id, c]))
  const porPlaca = new Map(placasAisladas.map((p) => [p.id, p]))
  // Component System Foundation #1 (guardia A): el objeto catálogo TAMBIÉN se congela —
  // antes sólo lo estaban sus colecciones, y `catalogo.hash` (la identidad semántica)
  // se podía reasignar en runtime.
  const catalogo: Catalogo = {
    version: datos.version,
    hash,
    componentes: componentesAislados,
    placas: placasAisladas,
    unidades: unidadesAisladas,
    obtenerComponente: (tipo) => porTipo.get(tipo),
    tienePlaca: (id) => porPlaca.has(id),
    pinesDePlaca: (id) => porPlaca.get(id)?.pines,
  }
  return Object.freeze(catalogo)
}

// ════════════════════════════════════════════════════════════════════════════════════
// evaluarRequisito — switch por Requisito.tipo, nunca por id de componente
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * `conectadosPorTerminal` es lo que el llamador (validar-tecnico.ts, Gate 4) ya
 * resolvió de la IR: para cada terminal del componente, la lista de TIPOS de
 * catálogo de los componentes conectados a ese terminal. Esta función no camina la
 * IR — es una regla pura, testeable sin proyecto real.
 */
/** Tipos de requisito con evaluador REAL en `evaluarRequisito` (abajo). La admisión de
 * componentes (`conocimiento/admision.ts`) no da por verificado un requisito cuyo tipo
 * no esté acá: nunca se finge una validación que el motor no hace. */
export const TIPOS_DE_REQUISITO_CON_EVALUADOR: ReadonlySet<Requisito["tipo"]> = new Set(["resistencia-serie", "adaptacion-nivel", "resistencia-pull"])

/** Qué tipo de pieza pide un requisito «resistencia-serie» (y «resistencia-pull», que se arma con
 * una pieza igual). Una sola definición: la usan `evaluarRequisito` (¿hay alguna?) y
 * `validar-tecnico.ts` (¿es propia de este componente?), y si cada una tuviera su propio valor por
 * defecto podrían no coincidir. */
export function tipoDePiezaEnSerie(req: Requisito): string {
  return typeof req.spec.tipoComponente === "string" ? req.spec.tipoComponente : "resistencia"
}

/**
 * Requisito `resistencia-pull` (LDR suelta, tanda 3; addendum «sueltas primero» §2-§3, opción (b)):
 * a qué riel puede ir la otra pata de la resistencia fija. Sólo los dos de la lógica: GND (la fija
 * abajo) o VLOGICA (la fija arriba). Otro riel (5 V en una placa de 3,3 V) no arma un divisor que
 * la placa pueda leer sin riesgo, y no se admite.
 */
export const RIELES_DE_PULL = Object.freeze(["GND", "VLOGICA"] as const)

/** Los requisitos que piden una pieza PROPIA colgada de un terminal: la del LED en serie y la fija
 * de un divisor `resistencia-pull`. Una pieza que cumple uno de éstos no puede cumplir otro. */
export function pideUnaPiezaPropia(req: Requisito): boolean {
  return req.tipo === "resistencia-serie" || req.tipo === "resistencia-pull"
}

/**
 * CK-HCSR04: lo que `evaluarRequisito` necesita saber del proyecto además de los tipos
 * conectados. Lo arma el llamador (`validar-tecnico.ts`); esta regla sigue sin caminar la IR.
 */
export interface ContextoDeRequisito {
  /** Placa del proyecto, si ya está elegida y el catálogo la conoce. */
  readonly placa?: Pick<Placa, "id" | "terminalesDePotencia" | "destinosDeRiel">
  /**
   * Para cada terminal del componente, los TIPOS de catálogo de las piezas encadenadas EN SERIE
   * a partir de él: la que está conectada al terminal, después la conectada a la otra pata de
   * ésa, y así. La cadena se corta en la primera pieza que no es un puente de dos patas o que no
   * sigue de forma única.
   */
  readonly cadenaPorTerminal?: Readonly<Record<string, readonly string[]>>
}

type RielDePlaca = keyof Placa["destinosDeRiel"]

/** Tensión nominal (volts) del terminal de potencia al que resuelve `riel` en esta placa, o
 * `undefined` si la placa no la declara (nunca se inventa un número). */
function tensionDeRiel(placa: Pick<Placa, "terminalesDePotencia" | "destinosDeRiel">, riel: RielDePlaca): number | undefined {
  const idPotencia = placa.destinosDeRiel?.[riel]
  return (placa.terminalesDePotencia ?? []).find((t) => t.id === idPotencia)?.tension?.valor
}

function esRielDePlaca(destino: DestinoFijo | undefined): destino is RielDePlaca {
  return destino === "GND" || destino === "V3" || destino === "V5" || destino === "VLOGICA"
}

/**
 * CK-HCSR04: tensión (volts) que `terminal` entrega en alto en ESTA placa, siguiendo su
 * `nivelDeSalida` → el terminal de alimentación de la pieza → su `destinoFijo` → el terminal
 * de potencia de la placa. `undefined` si el terminal no declara `nivelDeSalida` o si algún
 * eslabón no se puede resolver. Puro, por dato: no nombra piezas ni placas.
 */
export function tensionEntregada(componente: Pick<ComponenteCatalogo, "terminales">, terminalId: string, placa: Pick<Placa, "terminalesDePotencia" | "destinosDeRiel">): number | undefined {
  const terminal = componente.terminales.find((t) => t.id === terminalId)
  if (terminal?.nivelDeSalida === undefined) return undefined
  const alimentacion = componente.terminales.find((t) => t.id === terminal.nivelDeSalida)
  if (!alimentacion || !esRielDePlaca(alimentacion.destinoFijo)) return undefined
  return tensionDeRiel(placa, alimentacion.destinoFijo)
}

/**
 * CK-HCSR04: ¿hace falta adaptar el nivel de `terminalId` en esta placa? Sí cuando lo que la
 * pieza entrega supera la tensión con la que trabaja la lógica de la placa (`VLOGICA`). Si la
 * pieza declara `nivelDeSalida` pero alguna de las dos tensiones no se puede resolver, también
 * es sí: sin el dato no se puede afirmar que el cableado directo sea seguro (un OK falso sería
 * peor). Un terminal sin `nivelDeSalida` no impone nada: no.
 */
export function requiereAdaptacionDeNivel(componente: Pick<ComponenteCatalogo, "terminales">, terminalId: string, placa: Pick<Placa, "terminalesDePotencia" | "destinosDeRiel">): { readonly requiere: boolean; readonly entregada?: number; readonly logica?: number } {
  const terminal = componente.terminales.find((t) => t.id === terminalId)
  if (terminal?.nivelDeSalida === undefined) return { requiere: false }
  const entregada = tensionEntregada(componente, terminalId, placa)
  const logica = tensionDeRiel(placa, "VLOGICA")
  if (entregada === undefined || logica === undefined) return { requiere: true, entregada, logica }
  return { requiere: entregada > logica, entregada, logica }
}

export function evaluarRequisito(
  catalogoComponente: ComponenteCatalogo,
  conectadosPorTerminal: Readonly<Record<string, readonly string[]>>,
  contexto: ContextoDeRequisito = {},
): readonly Motivo[] {
  const motivos: Motivo[] = []
  for (const req of catalogoComponente.requisitos) {
    switch (req.tipo) {
      case "resistencia-serie": {
        const tipoEsperado = tipoDePiezaEnSerie(req)
        const conectados = (req.enTerminal ? conectadosPorTerminal[req.enTerminal] : undefined) ?? []
        if (!conectados.includes(tipoEsperado)) {
          motivos.push({
            codigo: "REQUISITO_INSATISFECHO",
            categoria: "componente",
            severidad: "blocking",
            clasificacion: "representable",
            datos: { componente: catalogoComponente.id, requisito: req.tipo, terminal: req.enTerminal, esperado: tipoEsperado },
          })
        }
        break
      }
      // CK-HCSR04: el terminal entrega más tensión de la que tolera la lógica de la placa, así
      // que no puede ir directo a un pin: va por un divisor de DOS piezas en serie (la primera
      // entre el terminal y el pin, la segunda entre el pin y masa). Depende de la PLACA, no de
      // la pieza: en una placa cuya lógica trabaja a esa misma tensión el requisito no aplica.
      // Sin placa elegida no hay pin posible ni tensión que comparar: no se emite nada todavía.
      case "adaptacion-nivel": {
        if (req.enTerminal === undefined || contexto.placa === undefined) break
        const nivel = requiereAdaptacionDeNivel(catalogoComponente, req.enTerminal, contexto.placa)
        if (!nivel.requiere) break
        if (typeof req.spec.tipoComponente !== "string") break // sin tipo declarado no hay qué buscar (la admisión lo marca)
        const tipoEsperado = req.spec.tipoComponente
        const cadena = contexto.cadenaPorTerminal?.[req.enTerminal] ?? []
        if (cadena[0] !== tipoEsperado || cadena[1] !== tipoEsperado) {
          motivos.push({
            codigo: "REQUISITO_INSATISFECHO",
            categoria: "componente",
            severidad: "blocking",
            clasificacion: "representable",
            datos: {
              componente: catalogoComponente.id,
              requisito: req.tipo,
              terminal: req.enTerminal,
              esperado: tipoEsperado,
              cantidad: 2,
              encontradas: cadena[0] === tipoEsperado ? 1 : 0,
              placa: contexto.placa.id,
              tensionEntregada: nivel.entregada,
              tensionLogica: nivel.logica,
              serie: req.spec.serie,
              aMasa: req.spec.aMasa,
            },
          })
        }
        break
      }
      // LDR suelta (tanda 3; addendum «sueltas primero», opción (b) del 2026-12-04): la pieza es la
      // mitad de un divisor de tensión y la otra mitad es una resistencia fija PROPIA entre el
      // terminal y el riel `spec.hacia`. Acá sólo se mira que haya una pieza del tipo pedido en el
      // terminal, igual que «resistencia-serie»; que sea propia (no compartida, no puenteada, una
      // sola, con la otra pata libre para ir al riel) lo mira `validar-tecnico.ts`, que camina la IR.
      // No depende de la placa: sin la fija el pin lee siempre un riel, en cualquier placa.
      // LO QUE NO SE VERIFICA (deuda LDR-PULL-01): el VALOR de la resistencia (la pieza no tiene
      // valor en el catálogo) ni que su otra pata vaya de verdad al riel (la IR no tiene nodos de
      // riel). El valor y el riel viajan en el motivo para que la vista los diga.
      case "resistencia-pull": {
        const tipoEsperado = tipoDePiezaEnSerie(req)
        const conectados = (req.enTerminal ? conectadosPorTerminal[req.enTerminal] : undefined) ?? []
        if (!conectados.includes(tipoEsperado)) {
          motivos.push({
            codigo: "REQUISITO_INSATISFECHO",
            categoria: "componente",
            severidad: "blocking",
            clasificacion: "representable",
            datos: { componente: catalogoComponente.id, requisito: req.tipo, terminal: req.enTerminal, esperado: tipoEsperado, valor: req.spec.valor, hacia: req.spec.hacia },
          })
        }
        break
      }
      // "capacidad-pin"/"componente-auxiliar": sin evidencia real
      // hoy en el set mínimo de Fase 1 (ningún componente shippeado los declara) — el
      // caso queda en el vocabulario del tipo para no reinventarlo en Gate 4+, pero no
      // se implementa una rama sin un requisito real que la ejercite (mismo criterio
      // YAGNI que usa placas.ts para `aliases[]` como índice separado).
      default:
        break
    }
  }
  return motivos
}

// ════════════════════════════════════════════════════════════════════════════════════
// asignarPin — compatibilidad terminal↔pin, switch por rol/electrica genérico
// ════════════════════════════════════════════════════════════════════════════════════

export function asignarPin(terminal: Terminal, pin: RegistroPin): Motivo | null {
  if (terminal.electrica === "digital") {
    const puedeDigital =
      terminal.direccion === "salida"
        ? pin.capacidades.salidaDigital
        : terminal.direccion === "entrada"
          ? pin.capacidades.entradaDigital
          : // `bidireccional` (CK-CG1, R3): el pin tiene que poder hacer LAS DOS cosas.
            pin.capacidades.entradaDigital && pin.capacidades.salidaDigital
    if (!puedeDigital || (terminal.requierePwm && !pin.capacidades.pwm)) {
      return {
        codigo: "CAPACIDAD_PIN_INCOMPATIBLE",
        categoria: "tecnica",
        severidad: "blocking",
        clasificacion: "representable",
        datos: { terminal: terminal.id, pin: pin.id, requierePwm: terminal.requierePwm ?? false },
      }
    }
  }
  if (terminal.electrica === "analogica" && !pin.capacidades.adc) {
    return {
      codigo: "CAPACIDAD_PIN_INCOMPATIBLE",
      categoria: "tecnica",
      severidad: "blocking",
      clasificacion: "representable",
      datos: { terminal: terminal.id, pin: pin.id },
    }
  }
  return null
}

// ════════════════════════════════════════════════════════════════════════════════════
// evaluarRestriccionesPin — D1/D2/D3/D5/D7 (PHASE_2_SLICE_1_HARDENING_DESIGN.md §1-2)
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * Severidad por CLASE de `RegistroPin.restricciones` (`placas.ts`) — tabla
 * declarativa del NÚCLEO, separada de `Restriccion` (que sigue siendo sólo la clase
 * técnica, enum cerrado, sin agregados). Decisiones del HUMAN PRODUCT OWNER del gate
 * final de hardening, normativas (`PHASE_2_SLICE_1_HARDENING_DESIGN.md` D1/D2/D7):
 * - `flashReservado` → `blocking` (D1, H-1=B): GPIO6-11 van a la flash SPI, usarlos
 *   "cuelga/rompe la placa" (`circuito.ts:335`) — compromete hardware real.
 * - `strapping` → `info` por DEFAULT (D2/D3, H-2=B/H-2b=A); GPIO12 es la ÚNICA
 *   excepción por pin (`severidadStrapping`, abajo).
 * - `uartUsb` → `warning` (D7, H-6=B): interfiere con la carga del programa y el
 *   Monitor Serie (`circuito.ts:348-351`), nunca impide seguir editando.
 * - `ledDePlaca` → `warning` (U-1, igual que `uartUsb`): el LED que la placa trae en ese pin
 *   puede hacer que una entrada lea mal; nunca impide seguir editando. Sólo se emite para un
 *   terminal que NO es una salida (ver `evaluarRestriccionesPin`).
 *
 * `soloEntrada` NO tiene entrada acá: a diferencia de las otras tres, nunca dispara
 * un motivo por sí sola (un pin solo-entrada es perfecto para una analógica, ej. el
 * `ntc`) — sólo en combinación con `Terminal.requierePullUpInterno`, más abajo.
 */
const SEVERIDAD_POR_RESTRICCION: Readonly<Record<"flashReservado" | "strapping" | "uartUsb" | "ledDePlaca", "info" | "warning" | "blocking">> = {
  flashReservado: "blocking",
  strapping: "info",
  uartUsb: "warning",
  ledDePlaca: "warning",
}

/**
 * Excepción por pin de D2 (H-2=B): dentro de la clase `strapping`, GPIO12 (MTDI) es
 * el único que en HIGH al encender fija la flash a 1,8V y "la placa no bootea, sin
 * aviso" (`skills/checklist-seguridad/SKILL.md:58`) — el resto de la clase (GPIO0,
 * GPIO2, GPIO15) se queda en la severidad `info` de la tabla de arriba (D3, H-2b=A:
 * GPIO2 sigue en el pool automático y se sigue ofreciendo).
 */
function severidadStrapping(pin: RegistroPin): "info" | "warning" {
  return pin.numero === 12 ? "warning" : "info"
}

/**
 * Motivos de restricción de UN pin, para UN terminal — se llama desde el mismo bucle
 * que hoy llama `asignarPin` (`validar-tecnico.ts`), NUNCA reemplaza esa función: la
 * operación sigue sin rechazarse por restricciones (D1/D11 — `clasificacion:
 * "representable"` siempre, nunca `"rechazo"`; `motor.ts:358-360` rechazaría el
 * ESTADO INICIAL completo si esto fuera `"rechazo"`, rompiendo PERSISTIBLE ⇒
 * RECARGABLE para los proyectos que ya existen con estos pines).
 *
 * Terminal-aware por construcción, nunca por `if GPIO<n>`:
 * - `ledDePlaca` (U-1) SÍ depende del terminal: sólo avisa si el terminal no es una salida.
 * - `flashReservado`/`strapping`/`uartUsb` sólo miran `pin.restricciones` — aplican
 *   igual a cualquier terminal (LED, pulsador), porque `RegistroPin.capacidades`
 *   (`entradaDigital`) ya es `true` en esos pines (`placas.ts::crearPinEsp32`): el
 *   riesgo es del PIN, no del sentido del terminal.
 * - `PIN_SIN_PULLUP_INTERNO` (D5, H-4=A) SÍ depende del terminal: sólo dispara si
 *   `terminal.requierePullUpInterno` es `true` (hoy, únicamamente `pulsador.senal`)
 *   Y el pin tiene `soloEntrada`. Una terminal `analogica` (el `ntc`) nunca declara
 *   ese dato, así que GPIO34 sigue sin motivo para un sensor analógico — mismo
 *   fixture de Phase 1 (`nucleo-ir-cargador.test.mjs:706`).
 * - `PIN_ARRANQUE_CON_CONTACTO` (CK-FAMILIA-A) SÍ depende del terminal: sólo dispara si
 *   `terminal.requierePullUpInterno` es `true` Y el pin tiene `arranqueEnBajoSinPrograma`
 *   (hoy, sólo GPIO0 del ESP32, `placas.ts`). Bloquea; el `PIN_STRAPPING` informativo sigue.
 * - Nunca duplica `CAPACIDAD_PIN_INCOMPATIBLE`: un LED (salida) en GPIO34 ya lo
 *   recibe de `asignarPin`, y como su terminal no declara `requierePullUpInterno`,
 *   esta función no agrega nada más para ese caso.
 */
export function evaluarRestriccionesPin(terminal: Terminal, pin: RegistroPin): readonly Motivo[] {
  const motivos: Motivo[] = []

  if (pin.restricciones.includes("flashReservado")) {
    motivos.push({
      codigo: "PIN_FLASH_RESERVADO",
      categoria: "tecnica",
      severidad: SEVERIDAD_POR_RESTRICCION.flashReservado,
      clasificacion: "representable",
      datos: { pin: pin.id, terminal: terminal.id, restriccion: "flashReservado" satisfies Restriccion },
    })
  }

  if (pin.restricciones.includes("strapping")) {
    motivos.push({
      codigo: "PIN_STRAPPING",
      categoria: "tecnica",
      severidad: severidadStrapping(pin),
      clasificacion: "representable",
      datos: { pin: pin.id, terminal: terminal.id, restriccion: "strapping" satisfies Restriccion },
    })
  }

  if (pin.restricciones.includes("uartUsb")) {
    motivos.push({
      codigo: "PIN_UART_USB",
      categoria: "tecnica",
      severidad: SEVERIDAD_POR_RESTRICCION.uartUsb,
      clasificacion: "representable",
      // `datos` se limita a la evidencia de `circuito.ts:348-351`: la carga del
      // programa y el Monitor Serie, nunca más de lo que el repo respalda.
      datos: { pin: pin.id, terminal: terminal.id, restriccion: "uartUsb" satisfies Restriccion, impacto: "carga del programa y Monitor Serie" },
    })
  }

  // U-1: el LED que la placa trae en el pin carga la línea. A una SALIDA no le cambia nada (el
  // LED de la placa prende a la par); a un terminal que lee (entrada o bidireccional) le puede
  // falsear el nivel. Terminal-aware por dato: `direccion` del terminal × restricción del pin.
  if (terminal.direccion !== "salida" && pin.restricciones.includes("ledDePlaca")) {
    motivos.push({
      codigo: "PIN_LED_DE_PLACA",
      categoria: "tecnica",
      severidad: SEVERIDAD_POR_RESTRICCION.ledDePlaca,
      clasificacion: "representable",
      datos: { pin: pin.id, terminal: terminal.id, restriccion: "ledDePlaca" satisfies Restriccion },
    })
  }

  // CK-CG1 (R4): un terminal que queda en alto por un pull-up externo mantiene ese nivel durante
  // el reset; en un pin cuyo nivel al reset elige la tensión de la flash (`strappingVddSdio`)
  // eso puede impedir el arranque. Genérico: dato del terminal × dato del pin, sin nombres.
  if (terminal.pullUpExterno && pin.restricciones.includes("strappingVddSdio")) {
    motivos.push({
      codigo: "PIN_STRAPPING_PULLUP_EXTERNO",
      categoria: "tecnica",
      severidad: "blocking",
      clasificacion: "representable",
      datos: { pin: pin.id, terminal: terminal.id, restriccion: "strappingVddSdio" satisfies Restriccion },
    })
  }

  // Lectura analógica (decisión del dueño, 2026-12-05): un terminal que pide un pin sin salida
  // (el cursor de un potenciómetro) no va a un pin que el programa pueda manejar como salida.
  // Dato del terminal × capacidad del pin, nunca un número de pin. `representable`, como todos. Sólo
  // en un pin que el terminal acepta: en uno que no, ya está `CAPACIDAD_PIN_INCOMPATIBLE` y esto
  // sería un segundo motivo para lo mismo (la regla de arriba: nunca duplicarlo).
  if (terminal.requierePinSinSalida && pin.capacidades.salidaDigital && asignarPin(terminal, pin) === null) {
    motivos.push({
      codigo: "PIN_CON_SALIDA",
      categoria: "tecnica",
      severidad: "blocking",
      clasificacion: "representable",
      datos: { pin: pin.id, terminal: terminal.id },
    })
  }

  if (terminal.requierePullUpInterno && pin.restricciones.includes("soloEntrada")) {
    motivos.push({
      codigo: "PIN_SIN_PULLUP_INTERNO",
      categoria: "tecnica",
      severidad: "blocking",
      clasificacion: "representable",
      datos: { pin: pin.id, terminal: terminal.id, restriccion: "soloEntrada" satisfies Restriccion },
    })
  }

  // CK-FAMILIA-A (recomendación 2, firmada por el dueño el 2026-12-04): un terminal que pide
  // pull-up interno es un contacto a GND; si está cerrado al arrancar, deja el pin en BAJO, y en un
  // pin `arranqueEnBajoSinPrograma` la placa entra en modo de descarga en vez de correr el programa
  // (ESP32 Series Datasheet v5.3, Tablas 3-1 y 3-3). Bloquea por dato del terminal × dato del pin,
  // nunca por número de pin. Una SALIDA en ese pin (un LED) no lo dispara: no declara el dato.
  // `representable`, nunca `rechazo` (ver arriba: un proyecto viejo con un pulsador ahí recarga,
  // pero no queda listo). El `PIN_STRAPPING` informativo de ese pin se sigue emitiendo aparte.
  if (terminal.requierePullUpInterno && pin.restricciones.includes("arranqueEnBajoSinPrograma")) {
    motivos.push({
      codigo: "PIN_ARRANQUE_CON_CONTACTO",
      categoria: "tecnica",
      severidad: "blocking",
      clasificacion: "representable",
      datos: { pin: pin.id, terminal: terminal.id, restriccion: "arranqueEnBajoSinPrograma" satisfies Restriccion },
    })
  }

  return motivos
}

// ════════════════════════════════════════════════════════════════════════════════════
// estaFueraDeRango — límite compartido de `Capacidad.rango`, SIEMPRE inclusivo
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * Phase 1.2 (hallazgo externo REA-02, MAYOR — re-auditoría externa AUD-C-02):
 * antes de este fix, esta comparación vivía DUPLICADA (como closure local `fueraDeRango`)
 * únicamente dentro de `reemplazarSensor`, más abajo — la remediación mínima sugerida
 * por el hallazgo (`PHASE_1_1_EXTERNAL_FINDINGS.md`, REA-02) es exactamente extraerla acá
 * para que `validar-tecnico.ts` (Gate 4, validación CONTINUA de
 * `proyecto.comportamientos`, ver `IR-SPEC.md` §6.2) la reuse también — mismo criterio
 * que ya usa `propagarMagnitud` como oráculo COMPARTIDO de compatibilidad
 * magnitud/unidad, nunca una segunda regla divergente.
 *
 * `rango === undefined` (capacidad sin rango declarado en el catálogo, ej. una
 * capacidad booleana pura) nunca es "fuera de rango" por ausencia de dato — no hay
 * nada contra qué comparar. Límite SIEMPRE inclusivo: `valor === rango.min.valor` o
 * `valor === rango.max.valor` NO es fuera de rango, sólo estrictamente afuera lo es
 * (semántica ya fijada por el `reemplazarSensor` original, nunca redefinida acá).
 */
export function estaFueraDeRango(valor: number, rango: Rango | undefined): boolean {
  return rango !== undefined && (valor < rango.min.valor || valor > rango.max.valor)
}

// ════════════════════════════════════════════════════════════════════════════════════
// propagarMagnitud — conversión de unidad EXPLÍCITA, nunca silenciosa (§8.1)
// ════════════════════════════════════════════════════════════════════════════════════

export type ResultadoPropagacion = { readonly ok: true; readonly valor: Cantidad; readonly motivo?: Motivo } | { readonly ok: false; readonly motivo: Motivo }

export function propagarMagnitud(origen: Cantidad, magnitudDestino: Magnitud, unidadDestino: Unidad, catalogo: Pick<Catalogo, "unidades">): ResultadoPropagacion {
  if (origen.magnitud !== magnitudDestino) {
    return {
      ok: false,
      motivo: {
        codigo: "MAGNITUD_INCOMPATIBLE",
        categoria: "semantica",
        severidad: "blocking",
        clasificacion: "representable",
        datos: { origen: origen.magnitud, destino: magnitudDestino },
      },
    }
  }
  if (origen.unidad === unidadDestino) {
    return { ok: true, valor: origen }
  }
  const conversion = catalogo.unidades?.conversiones.find((c) => c.de === origen.unidad && c.a === unidadDestino && c.magnitud === origen.magnitud)
  if (!conversion) {
    return {
      ok: false,
      motivo: {
        codigo: "MAGNITUD_INCOMPATIBLE",
        categoria: "semantica",
        severidad: "blocking",
        clasificacion: "representable",
        datos: { origen: origen.unidad, destino: unidadDestino, razon: "sin conversión declarada" },
      },
    }
  }
  const valorConvertido = origen.valor * conversion.factor + conversion.offset
  return {
    ok: true,
    valor: { valor: valorConvertido, unidad: unidadDestino, magnitud: origen.magnitud },
    motivo: {
      codigo: "UNIDAD_CONVERTIDA",
      categoria: "semantica",
      severidad: "info",
      datos: { de: origen.unidad, a: unidadDestino, factor: conversion.factor, offset: conversion.offset, valorOriginal: origen.valor, valorConvertido },
    },
  }
}

// ════════════════════════════════════════════════════════════════════════════════════
// validarConexion — compatibilidad eléctrica mínima entre dos terminales
// ════════════════════════════════════════════════════════════════════════════════════

export function validarConexion(desde: Terminal, hasta: Terminal): Motivo | null {
  // Regla mínima con evidencia hoy: un terminal con `destinoFijo` (riel: GND/V5/etc.)
  // sólo se conecta a otro terminal de rol compatible (tierra↔tierra,
  // alimentacion↔alimentacion) o a un terminal de señal (que es como circuito.ts
  // arma hoy los cables: rol distinto, mismo riel). Sin evidencia real todavía de un
  // caso que ESTE core deba rechazar por incompatibilidad eléctrica más fina
  // (§9 de T_diseno_consolidado.md deja auto-conexión/duplicado para Gate 4/5, no
  // acá) — esta función queda deliberadamente mínima: hoy nunca rechaza, es la
  // costura donde Gate 4+ agrega reglas cuando aparezca evidencia real.
  void desde
  void hasta
  return null
}

// ════════════════════════════════════════════════════════════════════════════════════
// reemplazarSensor — las 4 ramas de §8.1 (R1 lo integra a ComportamientoRegla real)
// ════════════════════════════════════════════════════════════════════════════════════

export interface ResultadoReemplazoSensor {
  readonly comportamiento: ComportamientoRegla
  readonly motivo: Motivo | null
}

/**
 * Reemplaza el sensor de UN `ComportamientoRegla` (su `cuando`) por el nuevo
 * catálogo. Nunca rechaza la operación (eso lo decide `CambiarComponente`, Gate 5) —
 * siempre devuelve un comportamiento (mutado o igual) + el motivo de la rama que
 * corresponda. El umbral NUNCA se recorta (rama C, a diferencia de `armarPuente:1903`
 * en `circuito.ts`, que sí recorta — divergencia intencional, T_diseno_consolidado.md §10.7).
 */
export function reemplazarSensor(comportamiento: ComportamientoRegla, catalogoNuevo: ComponenteCatalogo, catalogo: Pick<Catalogo, "unidades">): ResultadoReemplazoSensor {
  // Phase 3 (B2): sin `cuando`, o sin la triada capacidad/umbral (regla parcial), no hay
  // capacidad ni umbral que reevaluar contra el sensor nuevo: se devuelve la MISMA
  // referencia, sin motivo (la completitud es un diagnóstico semántico aparte).
  const cuando = comportamiento.cuando
  if (!cuando || cuando.capacidad === undefined || cuando.umbral === undefined) return { comportamiento, motivo: null }
  const capacidadNueva = catalogoNuevo.capacidades.find((c) => c.id === cuando.capacidad)

  // Rama D: el nuevo sensor no declara esa capacidad en absoluto (o con otra magnitud).
  if (!capacidadNueva || capacidadNueva.magnitud !== cuando.umbral.magnitud) {
    return {
      comportamiento,
      motivo: {
        codigo: "CAPACIDAD_INCOMPATIBLE_AL_REEMPLAZAR",
        categoria: "semantica",
        severidad: "blocking",
        clasificacion: "representable",
        entidad: { tipo: "comportamiento", id: comportamiento.id },
        datos: { capacidad: cuando.capacidad, nuevoTipo: catalogoNuevo.id },
      },
    }
  }

  const unidadNueva = capacidadNueva.unidad ?? cuando.umbral.unidad
  // Phase 1.2 (REA-02): reusa `estaFueraDeRango` (arriba) — ya NO una closure local
  // duplicada acá. Mismo comportamiento exacto, ninguna regla nueva.
  const fueraDeRango = (valor: number): boolean => estaFueraDeRango(valor, capacidadNueva.rango)

  // Rama A/C comparten unidad — la diferencia es si el umbral cae dentro del rango
  // del sensor nuevo. Ojo con el orden: chequear el rango ANTES de "misma unidad
  // => éxito" es lo que distingue rama A de rama C (dos sensores en la misma unidad
  // pero con rangos distintos, ej. dht22 0-60°C reemplazado por un sensor 0-25°C).
  if (unidadNueva === cuando.umbral.unidad) {
    if (fueraDeRango(cuando.umbral.valor)) {
      return {
        comportamiento,
        motivo: {
          codigo: "RANGO_INCOMPATIBLE_AL_REEMPLAZAR",
          categoria: "semantica",
          severidad: "warning",
          clasificacion: "representable",
          entidad: { tipo: "comportamiento", id: comportamiento.id },
          datos: { umbral: cuando.umbral.valor, rango: capacidadNueva.rango },
        },
      }
    }
    // Rama A: misma unidad, dentro de rango — se preserva el umbral tal cual, sin
    // motivo (éxito silencioso no es "silencioso": no hay nada que avisar porque no
    // cambió nada).
    return { comportamiento, motivo: null }
  }

  // Rama B: unidad distinta con conversión EXPLÍCITA declarada en el catálogo.
  //
  // Cast documentado: `ComportamientoRegla.cuando.umbral` (ir.ts) declara
  // `unidad`/`magnitud` como `string` a propósito — ir.ts es una hoja del árbol de
  // dependencias (T_diseno_consolidado.md §1) y no conoce los enums cerrados de
  // catalogo.ts (evitaría exactamente la dirección de dependencia que el diseño fija:
  // catalogo.ts depende de ir.ts, nunca al revés). Que esos strings sean valores
  // REALES de `Magnitud`/`Unidad` ya fue confirmado por `validar-tecnico.ts` (Gate 4)
  // antes de que cualquier código de Gate 3 corra sobre un proyecto real — acá sólo
  // hace falta el cast para que TypeScript lo sepa en este límite de módulo.
  const propagacion = propagarMagnitud(cuando.umbral as Cantidad, capacidadNueva.magnitud ?? (cuando.umbral.magnitud as Magnitud), unidadNueva as Unidad, catalogo)
  if (propagacion.ok) {
    const comportamientoConvertido: ComportamientoRegla = {
      ...comportamiento,
      cuando: { ...cuando, umbral: propagacion.valor },
    }
    return { comportamiento: comportamientoConvertido, motivo: propagacion.motivo ?? null }
  }

  // Unidad distinta SIN conversión declarada: caso borde sin evidencia real en el
  // set mínimo de Fase 1 (sólo °C↔°F está declarado, y esas dos siempre tienen
  // conversión). Se preserva sin recortar, igual criterio que rama C, para no
  // rechazar la operación completa (R1: "D incompatible → representable blocking,
  // nunca la operación entera se rechaza por esto").
  if (fueraDeRango(cuando.umbral.valor)) {
    return {
      comportamiento,
      motivo: {
        codigo: "RANGO_INCOMPATIBLE_AL_REEMPLAZAR",
        categoria: "semantica",
        severidad: "warning",
        clasificacion: "representable",
        entidad: { tipo: "comportamiento", id: comportamiento.id },
        datos: { umbral: cuando.umbral.valor, rango: capacidadNueva.rango },
      },
    }
  }
  return { comportamiento, motivo: null }
}
