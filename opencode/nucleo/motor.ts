// MotorDeProyecto — Gate 6. ÚNICA autoridad de mutación del `Proyecto` canónico.
//
// Ningún otro módulo del núcleo sostiene una referencia mutable al proyecto en
// memoria (core = `ir.ts`…`operaciones.ts`, funciones puras `(Proyecto, Operacion,
// Catalogo) → (borrador, motivos[])`, sin I/O). Este archivo coordina esas funciones
// puras con el `Almacen` (interfaz definida ACÁ — Gate 7 la implementa contra disco,
// en ese orden porque motor.ts va antes que almacen.ts en el plan de gates).
//
// Pipeline de `aplicarTransaccion` (T_diseno_consolidado.md §9.3, con la corrección de
// la revisión adversarial de Gate 8 — ver DECISIONS.md "hallazgo adversarial Gate 8"):
// baseRevision stale corta ANTES de clonar → clon del canónico → aplicadores puros
// mutan el borrador y acumulan motivos → si aparece un motivo `clasificacion:"rechazo"`
// (el de una operación individual, `motivosPropios`) se corta el LOTE ENTERO (el
// canónico nunca se tocó) → si el lote es representable a nivel de operación,
// `validarProyecto(borrador, catalogo)` UNA vez → **CUALQUIER motivo
// `clasificacion:"rechazo"` que ESTA validación post-lote produzca TAMBIÉN corta el
// lote entero**, exactamente igual que un rechazo por operación (defensa en
// profundidad: `validar-estructural.ts` puede emitir `REFERENCIA_INEXISTENTE` con
// `clasificacion:"rechazo"`, y antes de este fix el motor lo ignoraba) → recién si
// NINGÚN motivo final es rechazo: dry-run descarta el borrador; commit persiste-primero
// (orden fijo: `almacen.guardar(borrador)` ANTES de reemplazar la referencia canónica
// en memoria — si falla la escritura, la memoria nunca cambia). `revision` sube una vez
// por transacción, nunca por operación.
//
// El motor TAMBIÉN se niega a CONSTRUIRSE sobre un `proyectoInicial` que ya trae un
// motivo `clasificacion:"rechazo"` (misma validación, corrida una vez al armar el
// factory) — lanza `ErrorEstadoInicialInvalido`. Sin este chequeo, un consumidor que
// bypasee `cargarProyecto()` (que sí rechazaría un documento así con
// `REFERENCIA_ROTA_AL_CARGAR`) y empuje un `Proyecto` ya roto directo a
// `crearMotorDeProyecto` obtenía un motor "operable" que terminaba commiteando esa
// rotura en la primera transacción trivial — ver OPERATIONS.md §8.
//
// Revisión de arquitectura Gate 8 (§77) cerró dos backdoors potenciales en
// `DependenciasMotor`: `validacionAdicionalSoloTests` (antes `validarProyecto`) ya
// NO reemplaza la validación real — sólo puede AGREGARLE motivos (unión); y `clonar`
// inyectado se valida con un centinela al construir (`ErrorClonadoInvalido` si no
// aísla referencias). Ninguno de los dos es explotable en producción hoy porque
// nada los inyecta fuera de los tests, pero antes de que exista un consumidor de
// Fase 2 era el momento de cerrarlos.
//
// Phase 1.1 (hallazgo externo E3-01, CRÍTICO, PHASE_1_EXTERNAL_FINDINGS.md):
// `operaciones[0]?.baseRevision ?? canonico.revision` trataba "no hay primera
// operación" (lote vacío) y "la primera operación trae `baseRevision:null`/ausente/de
// otro tipo" exactamente IGUAL — en ambos casos el `??` sustituía por la revisión
// ACTUAL, así que el chequeo de stale write (`baseRevision !== canonico.revision`) se
// auto-satisfacía SIEMPRE. Un cliente con una vista vieja que mandara
// `baseRevision:null` (campo perdido en un serializador, o un cliente malicioso que
// "siempre gana") pasaba como si hubiera confirmado conocer la revisión vigente —
// lost update silencioso, exactamente lo que brief §9.3/§33 prohíben. `ejecutarLote`
// ahora separa los dos casos: lote vacío es un no-op explícito ANTES de mirar
// `baseRevision` (hallazgo E3-01, MENOR, comparte la misma raíz — ver más abajo), y
// recién con al menos una operación se exige que su `baseRevision` sea un ENTERO NO
// NEGATIVO de verdad (`esEnteroNoNegativo`, mismo criterio que ya usa `cargador.ts`
// para `revision`/`siguienteIdLocal`) — `null`/ausente/string/NaN/±Infinity/negativo/
// no entero rechazan con `BASE_REVISION_INVALIDA` (nuevo, categoría `motor`), un
// código DISTINTO de `BASE_REVISION_DESACTUALIZADA`: el primero es "el sobre no trae
// un dato válido", el segundo es "el dato es válido pero ya no coincide con lo
// vigente" — nunca deben confundirse ni fusionarse en el mismo código.
//
// Phase 1.1 (hallazgo externo E3-05, MENOR, misma raíz que E3-01): un lote vacío
// (`aplicarTransaccion([])`) commiteaba igual — `ok:true`, revisión sube, se persiste
// una copia idéntica del proyecto sin cambio semántico alguno (ruido de historial/
// undo/disco). El contrato (OPERATIONS.md/IR-SPEC.md) no determina si "cero
// operaciones" debe ser rechazo o no-op — ambas opciones son defendibles y ninguna
// arriesga datos — así que Phase 1.1 elige la que NUNCA compromete nada: un no-op
// explícito (`ok:true`, sin subir revisión, sin llamar a `almacen.guardar`, sin
// agregar al buffer de undo), documentado y testeado (ver OPERATIONS.md §9 y
// `tests/nucleo-motor.test.mjs`).

import type { Proyecto } from "./ir.ts"
import type { Catalogo } from "./catalogo.ts"
import type { Motivo } from "./motivos.ts"
import { clonarProfundo, congelarProfundo } from "./canonico.ts"
import { validarProyecto as validarProyectoReal } from "./validar.ts"
import { validarIdsYContador } from "./id.ts"
import { validarFormaProyecto, esEnteroNoNegativo } from "./cargador.ts"
import { aplicarOperacion, esObjetoPlano, type ResultadoOperacion, type SobreOperacion } from "./operaciones.ts"
import { materializarDatosPlanos, motivoEntradaNoPlano } from "./datos-planos.ts"

// Phase 1.1 (RX2, hallazgo externo RX2-01, CRÍTICO — revisión adversarial
// independiente #2): la función puntual `leerSeguro` (RX-02, `try/catch` alrededor
// de UNA lectura) que vivía acá se ELIMINÓ — `ejecutarLote` (más abajo) ahora
// materializa el LOTE COMPLETO de `SobreOperacion[]` en datos planos, una sola vez,
// ANTES de leer siquiera `baseRevision` de la primera operación. Sobre esa copia ya
// materializada, CUALQUIER lectura (`operacion.idOperacion`/`.idTransaccion`/
// `.baseRevision` para el eco de `ResultadoOperacion`, o `.baseRevision` para el
// chequeo de revisión stale) es una lectura de datos planos, garantizada segura —
// no puede lanzar, así que no hay nada que "leer con seguridad": envolver una
// lectura que ya no puede fallar en un `try/catch` sería un segundo mecanismo que
// compite sin aportar nada. Ver `opencode/nucleo/datos-planos.ts` para el detalle
// completo de por qué esto cierra la clase entera (no sólo la instancia que RX-02
// había parchado) del defecto que RX2-01 reabrió: `aplicarOperacion`
// (`operaciones.ts`) leía `operacion.payload` DOS veces — una protegida (la
// validación de forma), otra sin proteger (el switch de despacho) — un getter
// válido-en-la-1ª-lectura-y-que-explota-en-la-2ª atravesaba igual. Con el sobre ya
// materializado ANTES de llegar a `aplicarOperacion`, no existe una "segunda
// lectura": todo el pipeline (acá y en `operaciones.ts`) trabaja sobre la MISMA
// copia plana.

// ════════════════════════════════════════════════════════════════════════════════════
// Interfaz de almacén — implementada en Gate 7 (almacen.ts, contra disco)
// ════════════════════════════════════════════════════════════════════════════════════

export type ResultadoGuardar = { readonly ok: true } | { readonly ok: false; readonly motivo: Motivo }
export type ResultadoCargaAlmacen =
  | { readonly ok: true; readonly proyecto: Proyecto; readonly diagnostico?: readonly Motivo[] }
  | { readonly ok: false; readonly motivos: readonly Motivo[] }

/**
 * Puerto de persistencia (Gate 7, `almacen.ts`, contra disco) — es un puerto INTERNO
 * del composition root, NUNCA una segunda autoridad de escritura (Phase 1.1,
 * hallazgo externo E3-04b, MAJOR — `DECISIONS.md`, entrada "Almacen es un puerto
 * interno del composition root"). El `MotorDeProyecto` es "la única autoridad de
 * mutación" (brief §9.4/§10): quien construye un `Almacen` (`crearAlmacen()`) lo
 * inyecta UNA vez en `crearMotorDeProyecto({ almacen })` y DEJA de tocarlo — retener
 * esa misma referencia para llamar `guardar()`/`cargar()` por fuera del motor es un
 * uso NO CONTRACTUAL: nada valida `baseRevision`, nada corre `validarProyecto`, no se
 * genera ningún `ResultadoTransaccion`, y el motor en memoria queda desincronizado de
 * lo persistido sin ningún aviso (evidencia/e3/scripts/e1_motor_flujo.mjs TEST 5).
 * TypeScript no impide este uso (es un contrato de USO, no de tipos) — documentado
 * acá, en el mismo lugar donde un consumidor futuro lee esta interfaz, a propósito.
 */
export interface Almacen {
  guardar(proyecto: Proyecto): ResultadoGuardar
  cargar(id: string): ResultadoCargaAlmacen
  existe(id: string): boolean
}

// ════════════════════════════════════════════════════════════════════════════════════
// Resultado de transacción (envuelve N `ResultadoOperacion`, Gate 5)
// ════════════════════════════════════════════════════════════════════════════════════

export interface ResultadoTransaccion {
  readonly ok: boolean
  readonly baseRevision: number
  readonly revisionActual: number
  readonly motivos: readonly Motivo[]
  readonly resultadosOperaciones: readonly ResultadoOperacion[]
}

const TOPE_BUFFER_UNDO = 50

/**
 * El `proyectoInicial` (al construir) o el borrador (al commitear) trae un motivo
 * `clasificacion:"rechazo"` — nunca una excepción cruda sin estructura: `motivos`
 * lleva los mismos objetos `Motivo` que cualquier otro rechazo del núcleo, para que
 * quien la capture pueda tratarla igual que un `ResultadoTransaccion.ok:false`.
 */
export class ErrorEstadoInicialInvalido extends Error {
  readonly motivos: readonly Motivo[]
  constructor(motivos: readonly Motivo[]) {
    super(`No se puede construir el motor: el estado inicial trae ${motivos.length} motivo(s) clasificacion:"rechazo" (${motivos.map((m) => m.codigo).join(", ")})`)
    this.name = "ErrorEstadoInicialInvalido"
    this.motivos = motivos
  }
}

/**
 * El `clonar` inyectado devolvió la MISMA referencia que recibió (nivel superior), o
 * una referencia NUEVA en el nivel superior que igual comparte por referencia un
 * objeto ANIDADO — significa que NO aísla de verdad (una función identidad, o una
 * copia SUPERFICIAL tipo `(v) => ({...v})`, Phase 1.1, hallazgo externo E3-02).
 * Aceptarlo compartiría objetos en memoria entre el borrador y el canónico, rompiendo
 * el invariante central del motor (revisión de arquitectura Gate 8, §77).
 */
export class ErrorClonadoInvalido extends Error {
  constructor(nivel: "superior" | "anidado") {
    super(
      nivel === "superior"
        ? 'El "clonar" inyectado no aísla referencias: clonar(x) === x para un valor de prueba. Compartiría el mismo objeto entre el borrador y el canónico.'
        : 'El "clonar" inyectado hace una copia SUPERFICIAL: el nivel superior es una referencia nueva, pero un objeto anidado dentro sigue siendo la MISMA referencia que en el original. Compartiría ese objeto anidado entre el borrador y el canónico.',
    )
    this.name = "ErrorClonadoInvalido"
  }
}

export interface DependenciasMotor {
  readonly proyectoInicial: Proyecto
  readonly catalogo: Catalogo
  readonly almacen: Almacen
  /** Inyectable para poder espiar en tests que "baseRevision obsoleta corta ANTES de
   * clonar" (T_diseno_consolidado.md §7, G6) — default: `clonarProfundo` real. El
   * motor valida, al construirse, que `clonar(x) !== x` para un centinela de prueba
   * (revisión de arquitectura Gate 8, §77): un `clonar` que no aísla referencias
   * (ej. una función identidad) tira `ErrorClonadoInvalido` en vez de aceptarse en
   * silencio — cerraría el aislamiento borrador/canónico que este archivo existe
   * para sostener. */
  readonly clonar?: <T>(valor: T) => T
  /**
   * SOLO para tests (revisión de arquitectura Gate 8, §77 — antes se llamaba
   * `validarProyecto` y RESEMPLAZABA la validación real, lo cual era un backdoor
   * potencial: un consumidor podía inyectar `() => []` y obtener un motor que
   * "aprueba todo"). La validación REAL (`validar.ts`) SIEMPRE corre, tanto al
   * construirse como en cada commit — esta función, si se inyecta, sólo puede
   * AGREGAR motivos al resultado real (unión, nunca reemplazo): sirve para simular,
   * sin fabricar un escenario explotable de verdad con las 8 operaciones públicas,
   * que una validación futura o distinta encuentre un motivo `clasificacion:"rechazo"`
   * post-lote. Nunca se inyecta en producción — el nombre lo dice.
   */
  readonly validacionAdicionalSoloTests?: (proyecto: Proyecto, catalogo: Catalogo) => readonly Motivo[]
}

export interface MotorDeProyecto {
  getProyecto(): Proyecto
  proponer(operaciones: readonly SobreOperacion[]): ResultadoTransaccion
  aplicar(operacion: SobreOperacion): ResultadoTransaccion
  aplicarTransaccion(operaciones: readonly SobreOperacion[]): ResultadoTransaccion
  /** Buffer en memoria, acotado, NUNCA persistido (OD-21) — sólo transacciones aceptadas. */
  obtenerBufferUndo(): readonly ResultadoTransaccion[]
  /**
   * Reemplaza el proyecto ENTERO por otro (un proyecto traído de la cuenta del
   * docente). Es la única entrada del motor que no es un lote de operaciones; ver el
   * comentario largo en la implementación. `importado` es un valor cualquiera (lo que
   * salió de un `JSON.parse`): acá se valida. Devuelve el mismo `ResultadoTransaccion`
   * que un lote, con `resultadosOperaciones` vacío.
   */
  reemplazar(importado: unknown, baseRevision: unknown): ResultadoTransaccion
}

export function crearMotorDeProyecto(deps: DependenciasMotor): MotorDeProyecto {
  const clonar = deps.clonar ?? clonarProfundo

  // Centinela: `clonar` inyectado tiene que aislar de verdad, en TODOS los niveles de
  // anidamiento — no sólo el superior. Si `clonar(x) === x` para un objeto de prueba
  // descartable, es una función identidad (u otra que no clona); si el nivel superior
  // sale como una referencia NUEVA pero `x.anidado` sigue siendo la MISMA referencia
  // que en el original, es una copia SUPERFICIAL (`(v) => ({...v})`, Phase 1.1,
  // hallazgo externo E3-02: el centinela original, plano, no detectaba este caso) —
  // ambos se rechazan en la construcción, antes de que compartan referencias entre el
  // borrador y el canónico (revisión de arquitectura Gate 8, §77).
  const centinelaClonado = { __centinelaClonar: true, anidado: { __centinelaClonar: true } }
  const centinelaClonadoResultado = clonar(centinelaClonado)
  if (centinelaClonadoResultado === centinelaClonado) {
    throw new ErrorClonadoInvalido("superior")
  }
  if (centinelaClonadoResultado.anidado === centinelaClonado.anidado) {
    throw new ErrorClonadoInvalido("anidado")
  }

  // La validación REAL siempre corre — `validacionAdicionalSoloTests` (si se
  // inyecta) sólo puede AGREGAR motivos, nunca reemplazar ni esconder el resultado
  // real (revisión de arquitectura Gate 8, §77: la versión anterior reemplazaba en
  // vez de unir, lo cual era un backdoor potencial).
  const validarProyecto = (proyecto: Proyecto, catalogo: Catalogo): readonly Motivo[] => {
    const motivosReales = validarProyectoReal(proyecto, catalogo)
    const motivosAdicionales = deps.validacionAdicionalSoloTests?.(proyecto, catalogo) ?? []
    return [...motivosReales, ...motivosAdicionales]
  }

  // El motor se NIEGA a construirse sobre un estado ya roto — misma validación que
  // corre después de cada lote (ver ejecutarLote más abajo), corrida una vez acá. Se
  // le suma `validarIdsYContador` (Phase 1.1, hallazgos externos E1-01/E1-02): la
  // MISMA regla que corre en `cargarProyecto()` (Gate 2), acá para la puerta de un
  // `Proyecto` que bypasea el loader (`proyectoInicial` armado a mano o importado de
  // otra fuente, IR-SPEC.md §6). Deliberadamente NO se agrega al pipeline continuo de
  // `validarProyecto` de abajo (que TAMBIÉN corre después de cada commit): esa
  // validación corre sobre cualquier `Proyecto`, incluidos fixtures de test armados a
  // mano que no pretenden simular el contador real (`tests/nucleo-validacion.test.mjs`)
  // — el contador, una vez consistente al construirse, se mantiene consistente por
  // inducción (los 3 aplicadores que generan un id local sólo lo INCREMENTAN, nunca lo
  // decrementan — ver M22, regresión en `tests/nucleo-operaciones.test.mjs`).
  //
  // Phase 1.1 (hallazgo externo CP-01, checkpoint de T5, tratado como CRÍTICO):
  // ninguna de las dos validaciones de arriba mira la FORMA/SCHEMA del
  // `proyectoInicial` — ambas asumen un `Proyecto` YA bien tipado y sólo leen
  // `componentes`/`conexiones`/`comportamientos`/`siguienteIdLocal`. Una clave
  // desconocida en la raíz, `revision`/`siguienteIdLocal` con tipo o valor
  // incorrecto, un `schemaVersion` no soportado, o un componente con `tipo`/`pines`
  // de tipo basura pasaban SIN diagnóstico; con `undefined`/`null`/`{}`/`[]` ninguna
  // de las dos llegaba siquiera a un `Motivo` — explotaban con un `TypeError` crudo.
  // `validarFormaProyecto` (`cargador.ts`) es la MISMA función que usa
  // `cargarProyecto()` tras `JSON.parse` — nunca una copia — y corre PRIMERO acá.
  // Si la forma ya está rota, sus motivos (todos `clasificacion:"rechazo"`) alcanzan
  // por sí solos para tirar `ErrorEstadoInicialInvalido`, nunca un `TypeError`.
  // `validarProyecto`/`validarIdsYContador` de todos modos se INTENTAN igual en ese
  // caso (protegidos con `try/catch`: si el objeto es tan ajeno a un `Proyecto` que
  // también explotan acá — ej. `{}`, sin `componentes` — la excepción se descarta sin
  // propagar, los motivos de forma ya alcanzan) para no perder, en fixtures que violan
  // un invariante de Gate 4 pero conservan la forma mínima que Gate 4 lee (self-loop,
  // umbral no finito, id duplicado, referencia colgada — los "roto" de los tests de
  // más abajo), el código de Gate 4 (`AUTOCONEXION_INVALIDA`, `UMBRAL_NO_FINITO`,
  // `REFERENCIA_INEXISTENTE`, ...) que esos tests ya prueban: `validarFormaProyecto`
  // detecta ALGUNOS de esos mismos casos también, pero con su propio código
  // "_AL_CARGAR"/de forma (mismo criterio momento-de-carga vs. Gate 4 que ya usa el
  // resto del núcleo) — nunca se pisan entre sí, sólo se UNEN.
  //
  // Phase 1.1 (RX) — hallazgo externo RX-01, CRÍTICO (revisión adversarial
  // independiente, reabre CP-01): dos defectos en esta puerta. (a) cuando
  // `resultadoForma.ok` era `true`, el código de abajo usaba `deps.proyectoInicial`
  // CRUDO (no `resultadoForma.proyecto`, la copia YA SANEADA que la misma función
  // devuelve) tanto para validar como para construir `canonico` — una propiedad
  // anidada NO declarada en un Componente/Conexion/ComportamientoRegla sobrevivía
  // intacta al canónico persistido, aunque el LOADER (`cargarProyecto`) la
  // descartara/rechazara al recargar el MISMO documento (memoria != disco entre
  // puertas — cerrado también extendiendo `cargador.ts` para rechazar claves
  // anidadas desconocidas, ver arriba en este mismo commit). (b) ninguna lectura de
  // `deps.proyectoInicial` estaba protegida: un getter que lanza en CUALQUIER campo
  // (declarado o no) propagaba un `Error` crudo en vez de `ErrorEstadoInicialInvalido`.
  //
  // Phase 1.1 (RX2, hallazgo externo M2/R06 — mutación ronda 2 sobre este mismo
  // fix): el `try/catch` EXTERIOR que envolvía este bloque (capturaba CUALQUIER
  // excepción leyendo `deps.proyectoInicial` en `EXCEPCION_INESPERADA_LEYENDO_
  // PROYECTO_INICIAL`) quedó DEMOSTRADO como una segunda autoridad que podía
  // enmascarar una regresión: si `validarFormaProyecto` (`cargador.ts`) alguna vez
  // dejara de materializar su entrada, un getter en un campo RAÍZ DECLARADO
  // (`componentes`, `revision`, `placa`, ...) seguía convirtiéndose en
  // `ErrorEstadoInicialInvalido` igual — vía ESTE catch, con OTRO código — y
  // ningún test lo notaba (mutante R06, `M2/MUTATION_RESULTS_R2.md`). Se eliminó:
  // `validarFormaProyecto` YA materializa su entrada como PRIMER paso
  // (`opencode/nucleo/datos-planos.ts`) — lee cada propiedad UNA vez, por
  // descriptor, sin invocar ningún getter, y NUNCA lanza (siempre devuelve un
  // `ResultadoCarga` estructurado). Un getter/Proxy en cualquier campo, declarado o
  // no, se detecta ahí (código `ENTRADA_NO_ES_DATO_PLANO`) y `resultadoForma.ok`
  // sale `false` con un motivo `clasificacion:"rechazo"` — el mismo camino de abajo
  // que ya tira `ErrorEstadoInicialInvalido(rechazosIniciales)`, sin necesitar un
  // segundo mecanismo que compita.
  //
  // Phase 1.1 (RX3, hallazgo externo RX3-02, MAJOR — revisión adversarial
  // independiente #3, RX3_REPORT.md): la rama `else` de abajo, ANTES de este fix,
  // corría igual `validarProyecto`/`validarIdsYContador` sobre `deps.proyectoInicial`
  // CRUDO — invocando cualquier getter/Proxy que la materialización de arriba YA
  // había detectado y rechazado, hasta 3 VECES (`validarEstructural`,
  // `validarTecnico`, `validarIdsYContador`, confirmado por stack trace,
  // `RX3/scripts/06b_regresion_getter_stack.mjs`). El resultado final seguía siendo
  // correcto (`resultadoForma.motivos` solo ya alcanza para rechazar, protegido
  // además por el `try/catch` puntual de acá abajo) — pero el getter SÍ se
  // ejecutaba, reintroduciendo exactamente el patrón de superficie que
  // `datos-planos.ts` existe para eliminar (un getter/Proxy con efectos
  // secundarios NO idempotentes — un fetch lazy, un contador que decrementa, una
  // telemetría — se dispara 3 veces por un solo intento de construcción rechazada).
  //
  // Fix: después de intentar la materialización, NUNCA se vuelve a tocar el objeto
  // CRUDO del llamador.
  // - Si la materialización falló (getter, Proxy, ciclo, `__proto__`, ...): sólo se
  //   devuelven sus motivos — CERO invocaciones adicionales sobre el original.
  // - Si tuvo éxito pero la FORMA es inválida (ids duplicados, `schemaVersion` no
  //   soportada, ...) — un caso que SÍ puede materializar sin problema, `deps.
  //   proyectoInicial` es JSON-plano, sólo viola un invariante de Gate 4 — los
  //   chequeos adicionales de Gate 4 corren sobre una materialización PROPIA e
  //   INDEPENDIENTE (nunca sobre el crudo), para no perder, en fixtures de test que
  //   rompen un invariante de Gate 4 pero conservan forma mínima (self-loop, umbral
  //   no finito, id duplicado, referencia colgada), el código de Gate 4 que esos
  //   tests ya prueban. Si ESA materialización también falla (imposible si
  //   `resultadoForma` falló por otra razón que no sea `ENTRADA_NO_ES_DATO_PLANO`,
  //   pero fail-closed de todos modos), los chequeos de Gate 4 simplemente se
  //   omiten — nunca se cae de vuelta a leer el crudo.
  let motivosIniciales: Motivo[]
  let proyectoParaConstruir: Proyecto
  const resultadoForma = validarFormaProyecto(deps.proyectoInicial as unknown)
  if (resultadoForma.ok) {
    proyectoParaConstruir = resultadoForma.proyecto
    motivosIniciales = [...validarProyecto(proyectoParaConstruir, deps.catalogo), ...validarIdsYContador(proyectoParaConstruir)]
  } else {
    proyectoParaConstruir = deps.proyectoInicial
    let motivosGate4: readonly Motivo[] = []
    const materializadoParaGate4 = materializarDatosPlanos<Proyecto>(deps.proyectoInicial, "proyecto")
    if (materializadoParaGate4.ok) {
      try {
        motivosGate4 = [...validarProyecto(materializadoParaGate4.valor, deps.catalogo), ...validarIdsYContador(materializadoParaGate4.valor)]
      } catch {
        motivosGate4 = []
      }
    }
    motivosIniciales = [...resultadoForma.motivos, ...motivosGate4]
  }
  const rechazosIniciales = motivosIniciales.filter((m) => m.clasificacion === "rechazo")
  if (rechazosIniciales.length > 0) {
    throw new ErrorEstadoInicialInvalido(rechazosIniciales)
  }

  // Backstop defensivo (no compite con lo de arriba: acá `proyectoParaConstruir`
  // YA es `resultadoForma.proyecto` — datos planos, validados, congelados una vez
  // dentro de `validarFormaProyecto` — nunca el objeto crudo del llamador, que
  // corta antes por el `throw` de arriba si trae algún rechazo). `clonarProfundo`/
  // `congelarProfundo` no deberían poder fallar sobre un valor así; se conserva el
  // `try/catch` como red de seguridad ante un fallo inesperado del propio
  // `structuredClone`, no como mecanismo de validación de entrada.
  let canonico: Proyecto
  try {
    canonico = congelarProfundo(clonarProfundo(proyectoParaConstruir))
  } catch (error) {
    throw new ErrorEstadoInicialInvalido([
      {
        codigo: "EXCEPCION_INESPERADA_LEYENDO_PROYECTO_INICIAL",
        categoria: "estructural",
        severidad: "blocking",
        clasificacion: "rechazo",
        datos: { error: error instanceof Error ? error.message : String(error) },
      },
    ])
  }
  const bufferUndo: ResultadoTransaccion[] = []

  function motivoRevisionObsoleta(baseRevision: number): Motivo {
    return {
      codigo: "BASE_REVISION_DESACTUALIZADA",
      categoria: "motor",
      severidad: "blocking",
      clasificacion: "rechazo",
      datos: { baseRevision, revisionActual: canonico.revision },
    }
  }

  /** Phase 1.1 (hallazgo externo E3-01, CRÍTICO): `baseRevision` inválido (tipo
   * incorrecto, no entero, negativo) es un motivo DISTINTO de "está desactualizado" —
   * nunca se sustituye por la revisión actual (eso era el bug: el `??` original). */
  function motivoBaseRevisionInvalida(baseRevisionRecibida: unknown): Motivo {
    return {
      codigo: "BASE_REVISION_INVALIDA",
      categoria: "motor",
      severidad: "blocking",
      clasificacion: "rechazo",
      datos: { baseRevisionRecibida },
    }
  }

  /** Phase 1.1 (RX4, hallazgo externo RX4-01, CRITICO): el LOTE recibido, ya
   * materializado en datos planos, no es en si mismo un array — más allá de lo que
   * el tipo `SobreOperacion[]` promete en compilación (TypeScript es sintaxis
   * borrable, sin protección en runtime), nada impide que un llamador en proceso
   * (o un futuro transporte HTTP, brief §37) le pase `null`/un objeto/un string
   * directo a `aplicarTransaccion`/`proponer`. Código NUEVO, distinto de
   * `SOBRE_OPERACION_INVALIDO` (ese es "un ELEMENTO del lote no es un objeto"; este
   * es "el LOTE mismo no es un array") — nunca deben confundirse. */
  function motivoLoteInvalido(razon: string): Motivo {
    return { codigo: "LOTE_OPERACIONES_INVALIDO", categoria: "motor", severidad: "blocking", clasificacion: "rechazo", datos: { razon } }
  }

  /** Phase 1.1 (RX4, hallazgo externo RX4-01, CRITICO): un ELEMENTO del lote (ya
   * materializado en datos planos) no es un objeto — `null` es el caso alcanzable
   * por JSON puro (un array denso con un elemento `null` es JSON perfectamente
   * válido), pero cualquier otro no-objeto (number/string/boolean/array) cae en el
   * mismo caso. Reusa `SOBRE_OPERACION_INVALIDO` — MISMO código que
   * `operaciones.ts::analizarSobreOperacion` emite para "el sobre de operación no
   * es un objeto" (categoria `operacion`), acá con categoria `motor` porque lo
   * detecta esta puerta, ANTES de que el elemento llegue siquiera a
   * `aplicarOperacion` — mismo criterio ya establecido por
   * `CLAVE_DESCONOCIDA`/`AUTOCONEXION_INVALIDA`/`UMBRAL_NO_FINITO`/
   * `ENTRADA_NO_ES_DATO_PLANO`: mismo código, distinta categoría según quién lo
   * emite. */
  function motivoSobreInvalidoEnLote(indice: number): Motivo {
    return { codigo: "SOBRE_OPERACION_INVALIDO", categoria: "motor", severidad: "blocking", clasificacion: "rechazo", datos: { indice, razon: "el sobre de operacion no es un objeto" } }
  }

  /** Phase 1.2 (hallazgo externo REA-01, CRÍTICO): la barrera PERSISTIBLE ⇒
   * RECARGABLE (ver comentario extenso en el punto 5c de `ejecutarLote`, más abajo).
   * `motivosLoader` conserva el/los `Motivo[]` originales que `validarFormaProyecto`
   * produjo — nunca se pierde el detalle, sólo se envuelve bajo un código único de
   * motor para que el llamador tenga un solo lugar donde mirar "¿esto es
   * irrecargable?". */
  function motivoEstadoNoRecargable(motivosLoader: readonly Motivo[]): Motivo {
    return { codigo: "ESTADO_NO_RECARGABLE", categoria: "motor", severidad: "blocking", clasificacion: "rechazo", datos: { motivosLoader } }
  }

  /** Phase 1.1 (RX4, hallazgo externo RX4-02, CRÍTICO): el commit se niega a
   * producir `canonico.revision + 1` cuando ese incremento ya no seria un entero
   * seguro (`Number.isSafeInteger`) — el único valor donde esto puede pasar es
   * `canonico.revision === Number.MAX_SAFE_INTEGER`, porque `esEnteroNoNegativo`
   * ya garantiza que `revision` nunca EXCEDE ese límite al entrar. Nunca un
   * incremento silenciosamente inexacto (RX4-02: `revision + 1 === revision` más
   * allá de esa magnitud, neutralizando el compare-and-swap optimista). */
  function motivoRevisionExcedeEnteroSeguro(): Motivo {
    return {
      codigo: "REVISION_EXCEDE_ENTERO_SEGURO",
      categoria: "motor",
      severidad: "blocking",
      clasificacion: "rechazo",
      datos: { revisionActual: canonico.revision, limite: Number.MAX_SAFE_INTEGER },
    }
  }

  function ejecutarLote(operacionesCrudas: readonly SobreOperacion[], comprometer: boolean): ResultadoTransaccion {
    // Phase 1.1 (RX2, hallazgo externo RX2-01, CRÍTICO — revisión adversarial
    // independiente #2): materializa el LOTE COMPLETO en datos planos, UNA sola
    // vez, ANTES de leer NADA — ni siquiera el `baseRevision` de la primera
    // operación, más abajo. Antes de este fix, `operaciones[0]!.baseRevision` era
    // una lectura CRUDA, sin proteger: un `SobreOperacion` cuyo propio
    // `baseRevision` fuera un getter que lanza crasheaba ACÁ, antes incluso de
    // llegar a `aplicarOperacion` (que sí se había protegido en RX-02/6822c5a, pero
    // sólo para lo que lee puertas adentro). Con el lote ya materializado, ninguna
    // lectura posterior (acá o en el bucle de abajo) puede divergir de otra — cierra
    // por construcción el mismo TOCTOU que RX2-01 encontró en la SEGUNDA lectura de
    // `payload` dentro de `aplicarOperacion` (`operaciones.ts`): ya no hay una
    // "segunda lectura", ambas leen la MISMA copia plana. Si CUALQUIER operación del
    // lote no es un dato plano, el lote ENTERO se rechaza — no hay forma segura de
    // procesar unas sí y otras no si una de ellas podría mentir en una relectura.
    const materializado = materializarDatosPlanos<unknown>(operacionesCrudas, "operaciones")
    if (!materializado.ok) {
      return congelarProfundo({
        ok: false,
        baseRevision: canonico.revision,
        revisionActual: canonico.revision,
        motivos: [motivoEntradaNoPlano("motor", materializado)],
        resultadosOperaciones: [],
      })
    }

    // Phase 1.1 (RX4, hallazgo externo RX4-01, CRITICO — cuarta revision adversarial
    // independiente, RX4_REPORT.md): `materializarDatosPlanos` acepta legítimamente
    // `null` (u otro dato plano no-objeto) tanto en la RAIZ como en cualquier
    // ELEMENTO de un array — son datos JSON perfectamente legítimos, y ESE módulo
    // nunca decide si son la FORMA correcta para el consumidor, sólo si son planos.
    // El código de acá abajo asumía sin verificar que el lote materializado es un
    // ARRAY DENSO DE OBJETOS: `operaciones[0]!.baseRevision` (más abajo, antes de
    // clonar) y `operacion.idOperacion`/`.idTransaccion`/`.baseRevision` (el eco
    // dentro del loop de aplicadores) leían el elemento CRUDO sin protección — un
    // elemento `null` (`motor.aplicar(null)`/`aplicarTransaccion([null])`/
    // `proponer([null])`) o un lote que en sí mismo no es un array (más allá de lo
    // que el tipo `SobreOperacion[]` promete en compilación — TypeScript es
    // sintaxis borrable, sin protección en runtime) hacían explotar un `TypeError`
    // CRUDO. La FORMA DEL LOTE (array denso de objetos no nulos) se valida ACÁ, una
    // sola vez, ANTES de leer ningún campo de ningún elemento. Rechazo estructurado
    // del LOTE ENTERO: canónico, revisión, disco y buffer de undo quedan intactos,
    // igual que cualquier otro rechazo de esta función — nunca "unas operaciones sí,
    // otras no".
    if (!Array.isArray(materializado.valor)) {
      return congelarProfundo({
        ok: false,
        baseRevision: canonico.revision,
        revisionActual: canonico.revision,
        motivos: [motivoLoteInvalido("el lote de operaciones no es un array")],
        resultadosOperaciones: [],
      })
    }
    const indiceInvalido = materializado.valor.findIndex((op) => !esObjetoPlano(op))
    if (indiceInvalido !== -1) {
      return congelarProfundo({
        ok: false,
        baseRevision: canonico.revision,
        revisionActual: canonico.revision,
        motivos: [motivoSobreInvalidoEnLote(indiceInvalido)],
        resultadosOperaciones: [],
      })
    }
    const operaciones = materializado.valor as readonly SobreOperacion[]

    // Phase 1.1 (hallazgo externo E3-05, MENOR): lote vacío es un no-op explícito,
    // ANTES de mirar `baseRevision` — nunca sube revisión, nunca persiste, nunca
    // agrega al buffer de undo. Separado a propósito del chequeo de abajo: "no hay
    // primera operación" y "la primera operación trae un baseRevision inválido" son
    // dos causas distintas (E3-01 exige no confundirlas — antes, el mismo `??` las
    // trataba igual).
    if (operaciones.length === 0) {
      return congelarProfundo({ ok: true, baseRevision: canonico.revision, revisionActual: canonico.revision, motivos: [], resultadosOperaciones: [] })
    }

    // Phase 1.1 (hallazgo externo E3-01, CRÍTICO): la PRIMERA operación del lote
    // tiene que traer un `baseRevision` ENTERO NO NEGATIVO de verdad — `0` es
    // perfectamente válido (no es "falsy" acá, es la revisión inicial real) y NUNCA
    // se puede confundir con "ausente". `null`/campo ausente/string/NaN/±Infinity/
    // negativo/no entero rechazan ACÁ, antes de clonar, con un motivo DISTINTO de
    // "desactualizado" (`motivoBaseRevisionInvalida`, no `motivoRevisionObsoleta`).
    // Lectura ya segura (dato plano materializado arriba).
    const baseRevisionRecibida = operaciones[0]!.baseRevision
    if (!esEnteroNoNegativo(baseRevisionRecibida)) {
      // Phase 1.1 (hallazgo externo CP-02, MENOR): el dato crudo e inválido que mandó
      // el cliente ya viaja íntegro en `motivos[0].datos.baseRevisionRecibida` — este
      // campo `baseRevision` del resultado es sólo un ECO de correlación para quien
      // lo lee, y no hay ningún `baseRevision` real que ecoar acá (el que llegó nunca
      // fue válido). Antes se fabricaba `Number.NaN`, un valor que nadie pidió y que
      // no describe nada real. Mismo criterio que el no-op de lote vacío (E3-05,
      // arriba): se ecoa la revisión CANÓNICA vigente — el mismo valor que
      // `revisionActual` — nunca un valor inventado.
      return congelarProfundo({ ok: false, baseRevision: canonico.revision, revisionActual: canonico.revision, motivos: [motivoBaseRevisionInvalida(baseRevisionRecibida)], resultadosOperaciones: [] })
    }
    const baseRevision = baseRevisionRecibida

    // 1. baseRevision stale corta ANTES de clonar.
    if (baseRevision !== canonico.revision) {
      return congelarProfundo({ ok: false, baseRevision, revisionActual: canonico.revision, motivos: [motivoRevisionObsoleta(baseRevision)], resultadosOperaciones: [] })
    }

    // 2. Clon del canónico — el borrador se muta localmente, el canónico nunca se toca.
    let borrador = clonar(canonico)
    const motivosPropios: Motivo[] = []
    const resultadosOperaciones: ResultadoOperacion[] = []
    let rechazada = false

    // 3. Aplicadores puros, uno por uno, acumulando motivos.
    for (const operacion of operaciones) {
      const { proyecto: siguiente, motivos } = aplicarOperacion(borrador, operacion, deps.catalogo)
      motivosPropios.push(...motivos)
      resultadosOperaciones.push({
        ok: !motivos.some((m) => m.clasificacion === "rechazo"),
        // Phase 1.1 (RX2): sólo el ECO del sobre — sobre una copia YA materializada
        // (dato plano, leída una sola vez arriba), esta lectura no puede lanzar —
        // ver el comentario de `ejecutarLote` más arriba.
        idOperacion: operacion.idOperacion,
        idTransaccion: operacion.idTransaccion,
        baseRevision: operacion.baseRevision,
        revisionActual: baseRevision,
        motivos,
        proyecto: siguiente,
      })
      if (motivos.some((m) => m.clasificacion === "rechazo")) {
        rechazada = true
        break // corta el lote entero — el canónico nunca se tocó
      }
      borrador = siguiente
    }

    // 4. Si el lote entero tiene un rechazo, se descarta completo — sin cambios parciales.
    if (rechazada) {
      return congelarProfundo({ ok: false, baseRevision, revisionActual: canonico.revision, motivos: motivosPropios, resultadosOperaciones })
    }

    // 5. Lote representable a nivel de operación: se valida el estado resultante UNA
    // vez (no por operación).
    const motivosValidacion = validarProyecto(borrador, deps.catalogo)

    // Phase 1.1 (hallazgo externo RX-03, MAYOR — revisión adversarial independiente):
    // `validarIdsYContador` (id.ts, hallazgos E1-01/E1-02) corría sólo en el loader y
    // en la construcción del motor (`proyectoInicial`) — nunca en el pipeline
    // CONTINUO de commit. No explotable hoy vía las 8 operaciones públicas (los 3
    // aplicadores que generan un id local sólo INCREMENTAN el contador, nunca lo
    // decrementan — M22), pero es un hueco de PROFUNDIDAD DE DEFENSA: un aplicador
    // futuro (Fase 2+) que rompiera esa disciplina dejaría ids duplicados/contador
    // inconsistente sin ningún diagnóstico hasta la próxima reconstrucción completa
    // del motor. Se corre ACÁ (defensa en profundidad exclusiva del camino de
    // commit/dry-run del motor) — deliberadamente NO se agrega a `validarProyecto`/
    // `validar-estructural.ts` (IR-SPEC.md §6.1: ahí rompería fixtures manuales de
    // `nucleo-validacion.test.mjs` que usan ids no numerados/fuera de secuencia a
    // propósito, `tests/nucleo-validacion.test.mjs`).
    const motivosIdsPostLote = validarIdsYContador(borrador)
    const motivosFinales = [...motivosPropios, ...motivosValidacion, ...motivosIdsPostLote]

    // 5b. Defensa en profundidad (hallazgo adversarial Gate 8, item 4): si la
    // validación POST-lote encuentra igual un motivo `clasificacion:"rechazo"`
    // (hoy sólo `validar-estructural.ts` puede emitir uno así, `REFERENCIA_INEXISTENTE`
    // — `validar-tecnico.ts` nunca usa esa clasificación — o `validarIdsYContador`,
    // RX-03), el lote se descarta IGUAL que un rechazo por operación: nada se
    // persiste, el canónico no cambia.
    if (motivosValidacion.some((m) => m.clasificacion === "rechazo") || motivosIdsPostLote.some((m) => m.clasificacion === "rechazo")) {
      return congelarProfundo({ ok: false, baseRevision, revisionActual: canonico.revision, motivos: motivosFinales, resultadosOperaciones })
    }

    // 5c. Phase 1.2 (barrera PERSISTIBLE ⇒ RECARGABLE, hallazgo externo REA-01,
    // CRÍTICO — re-auditoría externa, PHASE_1_1_REGAUDIT_FINDINGS.md): el `borrador`
    // que aprobó TODO lo de arriba (operación + `validarProyecto` +
    // `validarIdsYContador`) todavía puede violar un invariante de FORMA que sólo el
    // loader (`validarFormaProyecto`, Gate 2) conoce — el caso exacto de REA-01 es
    // `comparador`/`accion` fuera de su dominio normativo, ya cerrado en la
    // OPERACIÓN misma (`VALOR_ENUM_DESCONOCIDO`, `aplicarSetComportamiento`,
    // `operaciones.ts`) — pero esta barrera es la defensa GENERAL, en profundidad:
    // cualquier aplicador futuro (Fase 2+) que dejara pasar un borrador
    // estructuralmente irrecargable se detiene ACÁ, ANTES de la bifurcación
    // dry-run/commit, para que `proponer()` y `aplicar()`/`aplicarTransaccion()` se
    // comporten IGUAL — `motor.proponer()` nunca "aprueba" un lote que
    // `motor.aplicar()` con el MISMO lote rechazaría (decisión Phase 1.2 sobre el
    // dry-run: ambos corren la MISMA barrera, en el MISMO punto del pipeline, así
    // que nunca pueden divergir).
    //
    // Reutiliza `validarFormaProyecto` (`cargador.ts`) DIRECTO sobre el `borrador` en
    // memoria — nunca un mecanismo de "guardar y volver a cargar" como chequeo
    // normal (eso sería I/O innecesario y sólo simularía este mismo chequeo puro, que
    // ya es sin I/O). Esta barrera NUNCA responde readiness (`derivarReadiness` sigue
    // siendo el único dueño de esa pregunta, `validar.ts`), NUNCA convierte un
    // warning o un `blocking` REPRESENTABLE en rechazo (`validarFormaProyecto` sólo
    // mira FORMA — claves, tipos, enums cerrados, referencias sin colgar — nunca
    // hardware/catálogo/completitud), y NUNCA exige completitud: un proyecto
    // incompleto (sin placa, con un `pin` en `null`) es estructuralmente
    // REPRESENTABLE de sobra, así que `validarFormaProyecto` lo acepta igual — la
    // completitud es un predicado DISTINTO (`derivarReadiness`), nunca parte de esta
    // forma. Si falla: rechazo estructurado — canónico, revisión, disco y buffer de
    // undo quedan intactos, igual que cualquier otro rechazo de esta función; el
    // proyecto sigue operativo para el PRÓXIMO commit válido.
    const resultadoRecargable = validarFormaProyecto(borrador)
    if (!resultadoRecargable.ok) {
      return congelarProfundo({ ok: false, baseRevision, revisionActual: canonico.revision, motivos: [...motivosFinales, motivoEstadoNoRecargable(resultadoRecargable.motivos)], resultadosOperaciones })
    }

    if (!comprometer) {
      // proponer(): dry-run — se descarta el borrador, nunca se persiste, nunca sube revision.
      return congelarProfundo({ ok: true, baseRevision, revisionActual: canonico.revision, motivos: motivosFinales, resultadosOperaciones })
    }

    // Phase 1.1 (RX4, hallazgo externo RX4-02, CRÍTICO — cuarta revisión adversarial
    // independiente): `canonico.revision` es SIEMPRE un entero SEGURO acá
    // (`esEnteroNoNegativo`, ahora acotada con `Number.isSafeInteger`, se aplica en
    // toda puerta de entrada de `revision` — `cargador.ts`/la construcción de este
    // mismo motor) — el ÚNICO valor en el que `canonico.revision + 1` podría dejar
    // de ser exacto es exactamente `Number.MAX_SAFE_INTEGER` (arriba de eso, la
    // carga ya rechazó). El motor se NIEGA a producir un commit cuyo incremento de
    // revisión no sea exacto — nunca "silenciosamente se congela" (eso era
    // RX4-02: a partir de `Number.MAX_SAFE_INTEGER`, `revision + 1 === revision`
    // por colapso de precisión IEEE-754, y el compare-and-swap optimista de
    // `baseRevision` quedaba neutralizado para siempre en ese documento, brief
    // §33). Rechazo estructurado, ANTES de tocar disco o memoria — el lote se
    // descarta completo, igual que cualquier otro rechazo de esta función.
    if (!Number.isSafeInteger(canonico.revision + 1)) {
      return congelarProfundo({ ok: false, baseRevision, revisionActual: canonico.revision, motivos: [...motivosFinales, motivoRevisionExcedeEnteroSeguro()], resultadosOperaciones })
    }

    // 6. Commit: persistir PRIMERO, recién después reemplazar la referencia canónica.
    const proyectoFinal = congelarProfundo({ ...borrador, revision: canonico.revision + 1 })
    const resultadoGuardar = deps.almacen.guardar(proyectoFinal)
    if (!resultadoGuardar.ok) {
      return congelarProfundo({ ok: false, baseRevision, revisionActual: canonico.revision, motivos: [...motivosFinales, resultadoGuardar.motivo], resultadosOperaciones })
    }

    canonico = proyectoFinal // swap — recién acá cambia la memoria
    // Phase 1.1 (hallazgo externo E3-06, MENOR): antes de acá `resultado` viajaba SIN
    // congelar — el mismo objeto que se devuelve al llamador es el que queda guardado
    // en `bufferUndo` (nunca una copia defensiva, ver `obtenerBufferUndo()` más abajo:
    // sólo hace `slice()` del array CONTENEDOR, nunca clona cada entrada). Un
    // consumidor descuidado que mutara el resultado devuelto (`resultado.motivos.push`,
    // por ejemplo) corrompía en el lugar la entrada histórica del buffer, sin que nada
    // lo detectara. `congelarProfundo` (mismo patrón ya usado para `Proyecto`, sobre un
    // objeto que ya nadie más necesita mutar) cierra esto: es barato (un solo
    // recorrido más, sobre un árbol que además YA está mayormente congelado, porque
    // comparte por referencia entidades de `proyectoFinal`) y no cambia ninguna
    // semántica de aceptación/rechazo — sólo lo hace inmutable después de construido.
    const resultado: ResultadoTransaccion = congelarProfundo({ ok: true, baseRevision, revisionActual: canonico.revision, motivos: motivosFinales, resultadosOperaciones })
    bufferUndo.push(resultado)
    if (bufferUndo.length > TOPE_BUFFER_UNDO) bufferUndo.shift()
    return resultado
  }

  // ══════════════════════════════════════════════════════════════════════════════════
  // reemplazar — abrir un proyecto traído de otro lado (2026-12-01, decisión D-26)
  //
  // POR QUÉ EXISTE. El docente guarda su proyecto en su cuenta y lo abre desde otra
  // compu. Eso es cambiar el proyecto entero, y hasta acá el motor sólo sabía
  // cambiarlo con operaciones. Se estudiaron tres caminos
  // (`~/tecnia-bot-docs/gestor-proyectos/diseno-abrir-proyecto-2026-12-01.md`):
  //   A. escribir el archivo por fuera del motor: rompe «única autoridad de
  //      mutación». Con la ventana del circuito abierta, el motor sigue con el
  //      proyecto viejo en memoria y el próximo commit pisa lo recién abierto sin
  //      avisar, o da `CONFLICTO_REVISION_EN_ALMACEN`.
  //   B. vaciar y rearmar con operaciones: los ids locales sólo suben, así que lo
  //      abierto nunca es igual a lo guardado; y una pieza que el catálogo de esta
  //      compu no conoce rechaza el lote entero.
  //   C. esta entrada. La eligió el dueño.
  //
  // QUÉ GARANTIZA, igual que un lote:
  //   - valida con `validarFormaProyecto`, la MISMA función del loader, y con
  //     `validarProyecto` (Gate 4);
  //   - exige `baseRevision` vigente: quien pide reemplazar tiene que haber visto el
  //     proyecto que va a perder;
  //   - persiste PRIMERO y recién después cambia la memoria. Si el guardado falla, el
  //     canónico no se tocó;
  //   - la revisión SIEMPRE sube en 1, así que la raíz de composición notifica a la
  //     ventana abierta, y una `baseRevision` vieja del agente o del navegador se
  //     rechaza aunque el proyecto importado trajera, por azar, la misma revisión.
  //
  // DOS DECISIONES QUE CONVIENE NO «ARREGLAR»:
  //   - `revision` NO es la del proyecto importado: es la local + 1. La revisión es
  //     el reloj de ESTA carpeta (el compare-and-swap del almacén depende de eso), no
  //     un dato del proyecto. Por eso el texto que queda en disco no es idéntico al
  //     que vino, y quien compare «¿cambió desde que lo traje?» tiene que anotar la
  //     huella de lo que quedó en disco, no de lo que recibió.
  //   - `id` tampoco es el importado: es el de esta carpeta. El id es el nombre del
  //     archivo donde vive el proyecto (`almacen.ts`, `rutaFinal`), y `almacen.cargar`
  //     rechaza un documento cuyo id no es el que se pidió. El proyecto guardado en la
  //     cuenta tiene su propia identidad allá; acá ocupa el lugar del que se abre.
  // Todo lo demás (`catalogoHash`, `catalogoVersion`, `metadata.creadoEn`,
  // `siguienteIdLocal`, los ids `cmp-N`/`conn-N`/`beh-N`) se conserva tal cual vino:
  // `catalogoHash` es createdWith e inmutable (D-03), y el desfase contra el catálogo
  // activo lo avisa la raíz de composición, no se corrige acá.
  //
  // QUÉ NO HACE: no deja copia del proyecto que se pierde, no habla con ninguna
  // plataforma y no decide si corresponde reemplazar. Eso es de quien llama.
  // ══════════════════════════════════════════════════════════════════════════════════
  function reemplazar(importado: unknown, baseRevisionRecibida: unknown): ResultadoTransaccion {
    const rechazo = (baseRevision: number, motivos: readonly Motivo[]): ResultadoTransaccion =>
      congelarProfundo({ ok: false, baseRevision, revisionActual: canonico.revision, motivos, resultadosOperaciones: [] })

    if (!esEnteroNoNegativo(baseRevisionRecibida)) return rechazo(canonico.revision, [motivoBaseRevisionInvalida(baseRevisionRecibida)])
    const baseRevision = baseRevisionRecibida
    if (baseRevision !== canonico.revision) return rechazo(baseRevision, [motivoRevisionObsoleta(baseRevision)])

    // `validarFormaProyecto` materializa su entrada como primer paso y nunca lanza: un
    // getter, un Proxy, un ciclo o una clave desconocida salen como motivo.
    const forma = validarFormaProyecto(importado)
    if (!forma.ok) return rechazo(baseRevision, forma.motivos)

    if (!Number.isSafeInteger(canonico.revision + 1)) return rechazo(baseRevision, [motivoRevisionExcedeEnteroSeguro()])
    // `forma.proyecto` ya es una copia propia, plana y saneada de lo que entró: no
    // comparte nada con el objeto del llamador.
    const candidato: Proyecto = { ...forma.proyecto, id: canonico.id, revision: canonico.revision + 1 }

    // TRES CHEQUEOS QUE UN LOTE HACE Y ACÁ NO ESTÁN, A PROPÓSITO. La primera versión
    // de esta función copiaba el final de `ejecutarLote`: `validarIdsYContador`, la
    // barrera «persistible ⇒ recargable» (un segundo `validarFormaProyecto`) y un
    // `clonar` de lo importado. Al verificarla por mutación, sacar cualquiera de los
    // tres no ponía rojo ningún test, y no por falta de tests: acá no pueden fallar.
    //   - `validarFormaProyecto` YA corre `validarIdsYContador` (`cargador.ts`);
    //   - el candidato ES la salida del loader con `id` y `revision` cambiados por
    //     los del canónico, que ya son válidos: recargable por construcción;
    //   - y esa salida ya es una copia.
    // En un lote sí hacen falta, porque ahí el borrador sale de aplicar operaciones.
    // Un chequeo que no puede fallar da falsa tranquilidad: no se dejaron.
    const motivosValidacion = validarProyecto(candidato, deps.catalogo)
    if (motivosValidacion.some((m) => m.clasificacion === "rechazo")) return rechazo(baseRevision, motivosValidacion)

    const proyectoFinal = congelarProfundo(candidato)
    const resultadoGuardar = deps.almacen.guardar(proyectoFinal)
    if (!resultadoGuardar.ok) return rechazo(baseRevision, [...motivosValidacion, resultadoGuardar.motivo])

    canonico = proyectoFinal // swap — recién acá cambia la memoria
    const resultado: ResultadoTransaccion = congelarProfundo({ ok: true, baseRevision, revisionActual: canonico.revision, motivos: motivosValidacion, resultadosOperaciones: [] })
    // El buffer de undo describe cambios sobre UN proyecto. Lo anterior hablaba del
    // proyecto que ya no está: no se mezcla con lo que venga.
    bufferUndo.length = 0
    return resultado
  }

  return {
    getProyecto: () => canonico,
    reemplazar,
    proponer: (operaciones) => ejecutarLote(operaciones, false),
    aplicar: (operacion) => ejecutarLote([operacion], true),
    aplicarTransaccion: (operaciones) => ejecutarLote(operaciones, true),
    obtenerBufferUndo: () => bufferUndo.slice(),
  }
}
