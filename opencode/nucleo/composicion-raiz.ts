// Raíz de composición — Phase 2, Slice 1. Cierra E3-04b (condición de entrada de
// Phase 2, `DECISIONS.md` "Almacen es un puerto interno del composition root",
// `motor.ts`/`almacen.ts` ya avisan sobre esta frontera en su propio JSDoc).
//
// Ver docs/programacion-intencion/PHASE_2_SLICE_1_DESIGN.md §2.1/§2.2 y el informe
// ARCH-A (composition root, in-process, singleton por proyecto).
//
// ÚNICO módulo de producción, además de `almacen.ts` mismo, autorizado a importar
// `crearAlmacen` — verificado por `scripts/guardia-composicion-raiz.mjs` (guardia
// estructural (c) de E3-04b, `tests/phase2-composicion-raiz.test.mjs`). Sin DI, sin
// proxies, sin frameworks de inyección (ya descartado en Phase 1.1,
// `DECISIONS.md:354-357`): el cierre es un único call site de producción más un
// test que lo hace verificable — nunca un wrapper con permisos.
//
// Qué expone: `obtenerServicioDeProyecto(...)` construye el catálogo real (el MISMO
// que usa Phase 1 en producción, `adaptadores/hash-catalogo.node.ts`), crea el
// `Almacen` internamente (nunca lo devuelve), carga el proyecto si ya existe en
// disco o lo crea con `crearProyecto`, arma el `MotorDeProyecto` (`motor.ts`, la
// ÚNICA autoridad de mutación) y devuelve un `ServicioDeProyecto` angosto:
// `snapshot()`, `aplicar()`/`aplicarTransaccion()`/`proponer()` (delegan íntegro en
// el motor), `suscribir()` (cambios de revisión) y `cerrar()`. Nunca expone
// `guardar`/`cargar`/`existe` ni una referencia al `Almacen` o al motor crudo.
//
// Singleton por (directorio, idProyecto), memoizado en un `Map` a nivel de módulo —
// no es DI, es memoización simple (mismo criterio que ARCH-A §4.1 y el precedente ya
// real de estado de módulo en este mismo repo, `opencode/tool/platformio.ts:20`,
// `pioPathCache`). Garantiza que la tool de OpenCode y el servidor HTTP del
// navegador (writers siguientes) comparten el MISMO `MotorDeProyecto` en memoria —
// nunca dos motores compitiendo por el mismo `Almacen` (REA-N5,
// `DECISIONS.md:706-724`, `INVARIANTES-ENTRYPOINTS.md:742`): el CAS de `almacen.ts`
// (E3-07) sigue siendo la defensa de último recurso, no el diseño deseado.
// `cerrar()` saca la entrada del `Map` — la siguiente llamada con el mismo
// (directorio, idProyecto) construye una raíz nueva, releyendo disco (Phase 2,
// tests/phase2-reload.test.mjs).

import type { Proyecto } from "./ir.ts"
import type { Catalogo } from "./catalogo.ts"
import type { Motivo } from "./motivos.ts"
import type { Readiness } from "./validar.ts"
import type { ResultadoTransaccion } from "./motor.ts"
import type { SobreOperacion } from "./operaciones.ts"
import { crearMotorDeProyecto } from "./motor.ts"
import { crearAlmacen } from "./almacen.ts"
import { crearProyecto } from "./cargador.ts"
import { validarProyecto, derivarReadiness } from "./validar.ts"
import { canonicalizar } from "./canonico.ts"
import { CATALOGO_ACTIVO } from "./catalogo-activo.ts"
import { avisoDeCambioDeCatalogo } from "./identidad-catalogo.ts"

/**
 * DTO plano del proyecto — lo que la vista (writer siguiente) y cualquier otro
 * consumidor necesitan, en datos serializables sin referencias compartidas con el
 * canónico en memoria del motor (Phase 2, PHASE_2_SLICE_1_DESIGN.md §2.5).
 *
 * `vista` (el modelo de vista física, §2.6 del diseño) TODAVÍA NO EXISTE en este
 * slice — lo agrega el writer de la vista física. Esta raíz deja el hook mínimo para
 * eso (`OpcionesServicioDeProyecto.calcularVista`, más abajo): si nadie lo inyecta,
 * `snapshot()` simplemente NO incluye la clave `vista` — nunca se inventa su forma
 * acá.
 */
export interface Snapshot {
  readonly idProyecto: string
  readonly revision: number
  /** createdWith (D-03): el catálogo semántico con el que se creó el proyecto.
   * Inmutable: nunca se reescribe al recargar ni al commitear. */
  readonly catalogoVersion: string
  readonly catalogoHash: string
  /** validatedWith en runtime (D-03, I-7): el catálogo activo contra el que se valida
   * ESTE snapshot. No se persiste. Si difiere de createdWith (con la tabla de
   * identidades heredadas), `validacion.motivos` trae `CATALOGO_CAMBIO_DETECTADO`. */
  readonly catalogoActivo: { readonly version: string; readonly hash: string }
  readonly proyecto: Proyecto
  readonly validacion: {
    readonly motivos: readonly Motivo[]
    readonly readiness: Readiness
  }
}

/**
 * Superficie pública angosta — a propósito la MISMA forma de operaciones que
 * `MotorDeProyecto` (`getProyecto`→`snapshot`, `proponer`/`aplicar`/
 * `aplicarTransaccion` delegan íntegro), más `suscribir`/`cerrar` (ciclo de vida de
 * la raíz). NUNCA `guardar`/`cargar`/`existe`/`obtenerBufferUndo`/el `Almacen`/el
 * `MotorDeProyecto` crudo — ver tests/phase2-composicion-raiz.test.mjs, guardia (b).
 */
export interface ServicioDeProyecto {
  snapshot(): Snapshot
  aplicar(sobre: SobreOperacion): ResultadoTransaccion
  aplicarTransaccion(sobres: readonly SobreOperacion[]): ResultadoTransaccion
  /** Dry-run: nunca persiste, nunca sube revisión, nunca notifica `suscribir`. */
  proponer(sobres: readonly SobreOperacion[]): ResultadoTransaccion
  /**
   * Reemplaza el proyecto ENTERO por otro (un proyecto traído de la cuenta del
   * docente). Delegado íntegro en `MotorDeProyecto.reemplazar`: misma validación,
   * misma exigencia de `baseRevision`, persiste primero. Si entra, notifica a
   * `suscribir` como cualquier commit: la ventana abierta se entera sola.
   */
  reemplazar(importado: unknown, baseRevision: unknown): ResultadoTransaccion
  /** `listener` se llama con `{revision}` sólo cuando una operación commitea
   * (`ok:true`) Y la revisión efectivamente cambió — nunca en un rechazo ni en un
   * dry-run (un lote vacío es `ok:true` pero no sube revisión: tampoco notifica).
   * Devuelve la función de desuscripción. */
  suscribir(listener: (evento: { readonly revision: number }) => void): () => void
  /** Saca esta entrada del singleton del módulo. La próxima llamada con el mismo
   * (directorio, idProyecto) arma una raíz nueva, releyendo disco. */
  cerrar(): void
}

export interface OpcionesServicioDeProyecto {
  readonly directorio: string
  readonly idProyecto: string
  /** Default `true`: si el proyecto no existe todavía en `directorio`, se crea
   * vacío (`crearProyecto`). Con `false`, ausencia en disco es un error — para un
   * consumidor que quiere distinguir "abrir uno existente" de "crear uno nuevo". */
  readonly crearSiNoExiste?: boolean
  /** Hook interno para el writer de la vista física (siguiente tarea): función PURA
   * `(proyecto plano, catálogo) => vista` que, si se inyecta, agrega la clave
   * `vista` al `Snapshot`. Deliberadamente sin tipo de retorno propio todavía — esta
   * raíz no inventa la forma de la vista. Se fija en el momento de construcción del
   * servicio (primera llamada para ese (directorio, idProyecto)); llamadas
   * posteriores que reusan el singleton la ignoran. */
  readonly calcularVista?: (proyecto: Proyecto, catalogo: Catalogo) => unknown
}

// El catálogo real de producción: la ÚNICA instancia del runtime (`catalogo-activo.ts`,
// Component System Foundation #1, F1). La raíz no la construye ni agrega reglas de
// dominio propias: todo pasa por el motor con este catálogo, y la vista lo recibe
// inyectado por `calcularVista`.
const CATALOGO_REAL: Catalogo = CATALOGO_ACTIVO

const registro = new Map<string, ServicioDeProyecto>()

/**
 * Fix de ronda única red-team, Hallazgo H1 (CRITICAL, P2-RED-A/INFORME.md, ataque
 * 1): `normalizarDirectorio()` sólo recortaba UNA barra final — no resolvía
 * relativo/absoluto, symlinks ni mayúsculas/minúsculas, así que "dir"/"dir//", una
 * ruta relativa a la misma carpeta real, o un symlink al mismo directorio, daban
 * CUATRO servicios/motores DISTINTOS sobre el mismo `<id>.json`.
 *
 * Esta raíz (núcleo, SIN `node:` por la guardia 29b de
 * `tests/nucleo-adversarial.test.mjs` — no puede usar `path.resolve`/
 * `fs.realpathSync`) no intenta arreglar la equivalencia de rutas por su cuenta:
 * en cambio, RECHAZA con un error explícito cualquier `directorio` que no sea ya
 * una ruta absoluta. La canonicalización real (`fs.mkdirSync` + `fs.realpathSync`)
 * la hace el ÚNICO call site de producción autorizado a llamar acá
 * (`opencode/servidor/servicio-con-vista.ts`, que SÍ puede usar `node:fs`/
 * `node:path` porque vive fuera de `opencode/nucleo/**`) ANTES de invocar
 * `obtenerServicioDeProyecto` — así "dir", "dir//", una ruta relativa y un symlink al
 * mismo directorio real resuelven a la MISMA clave (`tests/phase2-directorio-canonico.test.mjs`).
 *
 * **Contrato para cualquier llamador de esta raíz** (documentado, no sólo aplicado):
 * `directorio` tiene que ser una ruta absoluta y canónica — nunca una relativa, y
 * nunca dos representaciones distintas del mismo directorio real (barra final,
 * symlink) si se espera compartir el mismo motor. Los tests de Phase 2 que llaman
 * `obtenerServicioDeProyecto` directo (`phase2-helpers.mjs::nuevoDir`) ya pasan rutas
 * absolutas reales (`os.tmpdir()` + `join`) — este rechazo no les afecta.
 *
 * Detección de "es absoluta", deliberadamente simple (sin resolver contra
 * `process.cwd()`, sin normalizar `.`/`..`): POSIX empieza con `/`; Windows con una
 * letra de unidad (`X:\` o `X:/`) o UNC (`\\`). La política de mayúsculas/minúsculas
 * para filesystems case-insensitive (Windows/macOS) queda **documentada, no
 * cerrada**: esta raíz compara la clave como STRING exacto — dos rutas que sólo
 * difieren en mayúsculas seguirían dando servicios distintos aunque el FS real las
 * resuelva al mismo archivo. Estado igual que el resto del slice: `WINDOWS_UNVERIFIED`
 * (`PHASE_2_SLICE_1_DESIGN.md` §2.9) — no se cierra en esta ronda de fixes.
 */
const PATRON_RUTA_ABSOLUTA_WINDOWS = /^(?:[A-Za-z]:[\\/]|\\\\)/

function esRutaAbsoluta(directorio: string): boolean {
  if (directorio.startsWith("/")) return true // POSIX
  return PATRON_RUTA_ABSOLUTA_WINDOWS.test(directorio) // Windows: "X:\", "X:/", "\\\\" (UNC)
}

function asegurarRutaAbsoluta(directorio: string): void {
  if (!esRutaAbsoluta(directorio)) {
    throw new Error(
      `composicion-raiz: "directorio" tiene que ser una ruta absoluta canónica (recibido: ${JSON.stringify(directorio)}) — el llamador (servicio-con-vista.ts, o cualquier otro call site) tiene que resolverla y canonicalizarla ANTES de llamar acá; esta raíz nunca resuelve contra process.cwd().`,
    )
  }
}

/**
 * Recorta sólo una barra final, para que "dir" y "dir/" no colisionen por
 * accidente DESPUÉS de que el llamador ya garantizó que `directorio` es una ruta
 * absoluta — sigue sin resolver symlinks ni `.`/`..`: eso es responsabilidad del
 * llamador (ver arriba).
 */
function normalizarDirectorio(directorio: string): string {
  return directorio.endsWith("/") ? directorio.slice(0, -1) : directorio
}

function claveDelServicio(directorio: string, idProyecto: string): string {
  return `${normalizarDirectorio(directorio)}::${idProyecto}`
}

/**
 * DR-03 (Engineering Baseline 2026) / D-03 del Decision Freeze: antes esta función
 * devolvía `cargado.proyecto` y DESCARTABA `cargado.diagnostico`, así que el aviso
 * `CATALOGO_CAMBIO_DETECTADO` que el almacén sí detectaba se perdía antes de llegar al
 * snapshot. Ahora el diagnóstico de carga viaja con el proyecto y el snapshot lo expone.
 * El proyecto NO se muta ni se migra: createdWith queda como estaba.
 */
function construirProyectoInicial(almacen: ReturnType<typeof crearAlmacen>, idProyecto: string, crearSiNoExiste: boolean): { readonly proyecto: Proyecto; readonly diagnosticoDeCarga: readonly Motivo[] } {
  if (almacen.existe(idProyecto)) {
    const cargado = almacen.cargar(idProyecto)
    if (!cargado.ok) {
      throw new Error(`composicion-raiz: el proyecto "${idProyecto}" existe en disco pero no se pudo cargar: ${JSON.stringify(cargado.motivos)}`)
    }
    return { proyecto: cargado.proyecto, diagnosticoDeCarga: cargado.diagnostico ?? [] }
  }
  if (!crearSiNoExiste) {
    throw new Error(`composicion-raiz: el proyecto "${idProyecto}" no existe y crearSiNoExiste=false`)
  }
  return { proyecto: crearProyecto({ generadorId: () => idProyecto, catalogoVersion: CATALOGO_REAL.version, catalogoHash: CATALOGO_REAL.hash }), diagnosticoDeCarga: [] }
}

/**
 * Fix de ronda única red-team, Hallazgo H2 (CRITICAL, P2-RED-A/INFORME.md, ataque
 * 2): un `Error` con `.code === "SERVICIO_CERRADO"` — nunca una clase exportada del
 * módulo (rompería el guardia (a), "la superficie exportada es EXACTAMENTE
 * obtenerServicioDeProyecto", tests/phase2-composicion-raiz.test.mjs). `.code` es lo
 * que un llamador real chequea con seguridad (`error.code === "SERVICIO_CERRADO"`),
 * nunca un parseo frágil de `error.message`.
 */
function crearErrorServicioCerrado(directorio: string, idProyecto: string): Error {
  const error = new Error(
    `composicion-raiz: el servicio de "${idProyecto}" en "${directorio}" ya fue cerrado (cerrar() ya se llamó) — pedí uno nuevo con obtenerServicioDeProyecto, nunca sigas usando este handle.`,
  )
  ;(error as Error & { code?: string }).code = "SERVICIO_CERRADO"
  return error
}

function construirServicio(clave: string, directorio: string, idProyecto: string, crearSiNoExiste: boolean, calcularVista: OpcionesServicioDeProyecto["calcularVista"]): ServicioDeProyecto {
  // El Almacen se construye ACÁ, una única vez, y se inyecta al motor — nunca se
  // retiene por fuera para llamar guardar()/cargar() directo (mismo contrato que
  // motor.ts/almacen.ts ya documentan sobre "Almacen es un puerto interno").
  const almacen = crearAlmacen({ directorio, catalogo: CATALOGO_REAL })
  const { proyecto: proyectoInicial, diagnosticoDeCarga } = construirProyectoInicial(almacen, idProyecto, crearSiNoExiste)
  // El aviso de catálogo vale mientras el proyecto sea el mismo: el createdWith de un
  // proyecto es inmutable y el catálogo activo no cambia en el runtime. Lo único que
  // lo cambia es `reemplazar`, que trae OTRO proyecto con su propio createdWith: ahí
  // se recalcula (más abajo). Antes de que existiera `reemplazar` esto era un `const`.
  let avisosDeCatalogo: readonly Motivo[] = diagnosticoDeCarga.filter((m) => m.codigo === "CATALOGO_CAMBIO_DETECTADO")
  const motor = crearMotorDeProyecto({ proyectoInicial, catalogo: CATALOGO_REAL, almacen })

  const listeners = new Set<(evento: { readonly revision: number }) => void>()

  // Fix H2 (ver arriba): tras `cerrar()`, este flag hace que TODA operación del
  // servicio (`snapshot`/`aplicar`/`aplicarTransaccion`/`proponer`/`suscribir`) lance
  // ANTES de tocar el motor/disco/listeners — nunca delega en el motor "por las
  // dudas". `cerrar()` en sí mismo sigue siendo idempotente (no lanza si ya estaba
  // cerrado): lo único que cambia es que el handle deja de ser una autoridad de
  // mutación utilizable, no que `cerrar()` se vuelva más estricto consigo mismo.
  let cerrado = false
  function asegurarAbierto(): void {
    if (cerrado) throw crearErrorServicioCerrado(directorio, idProyecto)
  }

  function notificarSiCorresponde(resultado: ResultadoTransaccion, revisionAntes: number): ResultadoTransaccion {
    if (resultado.ok && motor.getProyecto().revision !== revisionAntes) {
      const evento = { revision: motor.getProyecto().revision }
      for (const listener of listeners) listener(evento)
    }
    return resultado
  }

  function snapshot(): Snapshot {
    const proyecto = motor.getProyecto()
    // Copia PLANA e independiente del canónico: `canonicalizar` da el mismo criterio
    // de orden de claves que ya certifica `nucleo-canonico-golden.test.mjs`,
    // `JSON.parse` sobre ese string da un objeto NUEVO y mutable en cada llamada —
    // mutar lo devuelto nunca toca el canónico congelado del motor, y dos llamadas
    // sin operación en el medio dan JSON idéntico (determinismo).
    const proyectoPlano: Proyecto = JSON.parse(canonicalizar(proyecto))
    const motivosDeValidacion: readonly Motivo[] = validarProyecto(proyecto, CATALOGO_REAL)
    // D-03, I-9: el desfase de catálogo es procedencia (`info`), no veredicto — la
    // readiness se deriva sólo de la validación, igual que antes.
    const readiness = derivarReadiness(proyecto, motivosDeValidacion)
    const motivos: readonly Motivo[] = [...avisosDeCatalogo, ...motivosDeValidacion]
    const base: Snapshot = {
      idProyecto: proyectoPlano.id,
      revision: proyectoPlano.revision,
      catalogoVersion: proyectoPlano.catalogoVersion,
      catalogoHash: proyectoPlano.catalogoHash,
      catalogoActivo: { version: CATALOGO_REAL.version, hash: CATALOGO_REAL.hash },
      proyecto: proyectoPlano,
      // JSON.parse(JSON.stringify(...)) por el mismo motivo: motivos[] no sale de
      // congelarProfundo (son objetos frescos de validarProyecto), pero el
      // round-trip de snapshot() completo tiene que ser JSON-plano de punta a punta.
      validacion: { motivos: JSON.parse(JSON.stringify(motivos)), readiness },
    }
    if (!calcularVista) return base
    return { ...base, vista: calcularVista(proyectoPlano, CATALOGO_REAL) } as Snapshot
  }

  const servicio: ServicioDeProyecto = {
    snapshot() {
      asegurarAbierto()
      return snapshot()
    },
    aplicar(sobre) {
      asegurarAbierto()
      const revisionAntes = motor.getProyecto().revision
      return notificarSiCorresponde(motor.aplicar(sobre), revisionAntes)
    },
    aplicarTransaccion(sobres) {
      asegurarAbierto()
      const revisionAntes = motor.getProyecto().revision
      return notificarSiCorresponde(motor.aplicarTransaccion(sobres), revisionAntes)
    },
    proponer(sobres) {
      asegurarAbierto()
      // Dry-run: el motor nunca persiste ni sube revisión acá — nada que notificar.
      return motor.proponer(sobres)
    },
    reemplazar(importado, baseRevision) {
      asegurarAbierto()
      const revisionAntes = motor.getProyecto().revision
      const resultado = motor.reemplazar(importado, baseRevision)
      // Si entró, es otro proyecto, con su propio catálogo de creación: el aviso se
      // recalcula ANTES de notificar, para que quien pida el snapshot al recibir el
      // evento ya vea el que corresponde. Se recalcula siempre, sin mirar si entró:
      // si se rechazó, el proyecto es el mismo y el cálculo da lo mismo.
      const aviso = avisoDeCambioDeCatalogo(motor.getProyecto(), CATALOGO_REAL)
      avisosDeCatalogo = aviso ? [aviso] : []
      return notificarSiCorresponde(resultado, revisionAntes)
    },
    suscribir(listener) {
      asegurarAbierto()
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    cerrar() {
      // Idempotente: cerrar un servicio ya cerrado no lanza — sólo asegurarAbierto()
      // (las operaciones de ESCRITURA/LECTURA) chequea el flag.
      cerrado = true
      registro.delete(clave)
      listeners.clear()
    },
  }
  return servicio
}

/**
 * Factory idempotente: devuelve el MISMO `ServicioDeProyecto` para el mismo
 * (directorio, idProyecto) mientras el proceso viva — garantiza un único
 * `MotorDeProyecto` vivo por proyecto (REA-N5). `directorio` se normaliza
 * (recorte de barra final, `normalizarDirectorio` — sin `node:path`, ver esa
 * función) para que "dir" y "dir/" resuelvan a la misma entrada.
 */
export function obtenerServicioDeProyecto(opciones: OpcionesServicioDeProyecto): ServicioDeProyecto {
  asegurarRutaAbsoluta(opciones.directorio) // H1(b) — ver asegurarRutaAbsoluta arriba
  const clave = claveDelServicio(opciones.directorio, opciones.idProyecto)
  const existente = registro.get(clave)
  if (existente) return existente
  const servicio = construirServicio(clave, opciones.directorio, opciones.idProyecto, opciones.crearSiNoExiste ?? true, opciones.calcularVista)
  registro.set(clave, servicio)
  return servicio
}
