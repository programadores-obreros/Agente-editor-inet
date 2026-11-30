// ============================================================================
// El semáforo de la cuenta de Tecnia Lab — la DECISIÓN, sin pantalla y sin red.
//
// Qué resuelve. El docente puede vincular el bot con su cuenta de la plataforma
// (tool `cuenta`), pero sólo se enteraba de cómo estaba preguntándole al bot. El
// plugin del logo (`../tecnia-logo.tsx`) dibuja un cuadradito al lado del cuadro
// de escritura; acá se decide de qué color y con qué texto.
//
//   gris      «sin cuenta»            no hay sesión guardada en esta compu
//   amarillo  «cuenta sin comprobar»  hay algo guardado y la plataforma no lo
//                                     confirmó (sin internet, error, todavía no
//                                     se preguntó, la confirmación es vieja)
//   verde     «Tecnia Lab: <nombre>»  la plataforma contestó recién que vale
//
// LAS REGLAS, que son las de `plataforma/cuenta.ts` llevadas a un dibujo:
//
// 1. VERDE SÓLO CON UNA RESPUESTA DE LA PLATAFORMA, Y RECIENTE. Un archivo en
//    disco no prueba nada: verde por archivo sería un OK falso. Y una respuesta
//    vieja tampoco: pasada `VIGENCIA_MS` vuelve a amarillo aunque nadie haya
//    dicho que dejó de valer.
//
// 2. EL CORREO NO SE MUESTRA NUNCA, ni entero ni en parte. El nombre sale de lo
//    que contestó la plataforma, no del archivo, y si parece un correo no se usa.
//
// 3. EN MODO AULA NO SE MUESTRA EL NOMBRE. La pantalla del aula la ven los
//    chicos. Si el perfil no se pudo leer, tampoco: ante la duda, sin nombre.
//
// 4. EL TOKEN SÓLO VIAJA A LA DIRECCIÓN CONFIGURADA. Una sesión guardada contra
//    otra dirección no se consulta (la tool tampoco la usa): queda en amarillo.
//
// Este archivo no importa nada: ni OpenCode, ni la carpeta plataforma, ni node.
// Así se prueba entero bajo Node (tests/semaforo-cuenta.test.mjs), con reloj y
// plataforma de mentira. Vive en una subcarpeta porque OpenCode levanta como
// plugin de servidor cada .ts suelto de `plugins/`, y no baja a subcarpetas.
// ============================================================================

export type Color = "gris" | "amarillo" | "verde"

export interface Semaforo {
  color: Color
  texto: string
}

/** Lo que se sabe de la plataforma: qué contestó y cuándo (reloj de esta compu, en ms). */
export interface Confirmacion {
  /** Lo que devolvió `leerSesion` de `plataforma/vinculo.ts`, sin tocar. */
  respuesta: unknown
  cuando: number
}

export interface Entrada {
  /** `true` si en disco hay un archivo de sesión, aunque no se entienda. */
  haySesion: boolean
  confirmacion: Confirmacion | null
  ahora: number
  /** `true` también cuando no se pudo saber: ante la duda, sin nombre. */
  modoAula: boolean
}

/** Cada cuánto se vuelve a preguntar mientras la respuesta fue buena. */
export const REPREGUNTA_MS = 5 * 60_000
/** Cada cuánto se reintenta cuando no se pudo confirmar (sin red, error). */
export const REINTENTO_MS = 60_000
/**
 * Hasta cuándo una confirmación cuenta como «de recién». Dos repreguntas y un
 * margen: si se perdieron dos seguidas, ya no se sabe, y el verde se apaga.
 */
export const VIGENCIA_MS = 2 * REPREGUNTA_MS + 2 * 60_000
/**
 * El nombre va al lado del cuadro de escritura, en el mismo renglón que «Tecnia-Bot
 * · <modelo>». En la pantalla de inicio ese cuadro mide unas 70 columnas y el
 * modelo se lleva hasta 41: probado en OpenCode 1.18.18, un texto de 30 letras
 * ya no entra, se parte en dos renglones y empuja todo. Con este tope el
 * cuadradito más largo mide 26.
 */
export const MAX_NOMBRE = 12

export const TEXTO_SIN_CUENTA = "sin cuenta"
export const TEXTO_SIN_COMPROBAR = "cuenta sin comprobar"
export const TEXTO_VINCULADA = "Tecnia Lab: vinculada"
export const PREFIJO_NOMBRE = "Tecnia Lab: "

function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x)
}

// Letras con tilde que están en CP437 y en CP850 (ver tests/estetica-tui.test.mjs).
const LETRAS_SEGURAS = "áéíóúñÑüÜ"

/**
 * El nombre tal como se puede dibujar, o vacío si no hay nada que mostrar.
 *
 * - Si trae una arroba, es un correo (o lo contiene): no se muestra nada.
 * - Lo que la consola de Windows puede no tener se lleva a su letra sin tilde
 *   («MARÍA» → «MARIA»: la Í mayúscula no está en CP437) o se saca.
 * - Va en un renglón y con tope de largo: entran las palabras enteras que
 *   quepan («María Fernanda Gómez» → «María»); si ni la primera entra, se corta.
 */
export function nombreParaMostrar(crudo: unknown): string {
  // Cualquier arroba, también las que no son la del teclado (＠ de ancho completo, ﹫ chica): un
  // nombre con arroba es un correo, y el correo no se muestra nunca.
  if (typeof crudo !== "string" || /[@\uFF20\uFE6B]/.test(crudo)) return ""
  let limpio = ""
  for (const ch of crudo) {
    if (LETRAS_SEGURAS.includes(ch)) {
      limpio += ch
      continue
    }
    for (const parte of ch.normalize("NFD")) {
      const c = parte.codePointAt(0) ?? 0
      if (c >= 0x20 && c <= 0x7e) limpio += parte
      else if (parte === "\n" || parte === "\t" || parte === "\r") limpio += " "
    }
  }
  limpio = limpio.replace(/ +/g, " ").trim()
  if (limpio.length <= MAX_NOMBRE) return limpio
  let entra = ""
  for (const palabra of limpio.split(" ")) {
    const con = entra ? `${entra} ${palabra}` : palabra
    if (con.length > MAX_NOMBRE) break
    entra = con
  }
  return entra || `${limpio.slice(0, MAX_NOMBRE - 3)}...`
}

/** ¿Esta confirmación alcanza para pintar verde ahora? */
export function confirmaAhora(confirmacion: Confirmacion | null, ahora: number): boolean {
  if (!confirmacion || !esObjeto(confirmacion.respuesta)) return false
  if (confirmacion.respuesta.estado !== "ok" || !esObjeto(confirmacion.respuesta.cuenta)) return false
  if (!Number.isFinite(confirmacion.cuando) || !Number.isFinite(ahora)) return false
  const edad = ahora - confirmacion.cuando
  // Edad negativa: el reloj de la compu se movió para atrás. No se sabe de cuándo es.
  return edad >= 0 && edad <= VIGENCIA_MS
}

/** LA DECISIÓN. Pura: mismos datos, mismo cuadradito. */
export function decidirSemaforo(e: Entrada): Semaforo {
  if (!e.haySesion) return { color: "gris", texto: TEXTO_SIN_CUENTA }
  if (!confirmaAhora(e.confirmacion, e.ahora)) return { color: "amarillo", texto: TEXTO_SIN_COMPROBAR }
  const cuenta = (e.confirmacion!.respuesta as { cuenta: Record<string, unknown> }).cuenta
  const nombre = e.modoAula ? "" : nombreParaMostrar(cuenta.nombre)
  return { color: "verde", texto: nombre ? `${PREFIJO_NOMBRE}${nombre}` : TEXTO_VINCULADA }
}

// ── El modo aula ────────────────────────────────────────────────────────────

/**
 * Copia de la de opencode/tool/perfil.ts (ahí está el comentario largo): los tools,
 * la carpeta plataforma y los plugins no se importan entre sí. Que sea igual letra
 * por letra lo custodia tests/semaforo-cuenta.test.mjs.
 */
function normalizarModo(crudo: string): string {
  const limpio = crudo.trim()
  const m = limpio.toLowerCase().match(/^(aula|grupo|personal)(?![a-záéíóúñ])/)
  return m ? m[1]! : limpio
}

/**
 * ¿El perfil dice modo aula? Recibe el texto de `tecnia-perfil.md`; `null` es
 * «no hay perfil» (no es aula), y lo que no sea ni texto ni `null` es «no lo pude
 * leer» (se trata como aula: sin nombre).
 */
export function esModoAula(textoPerfil: unknown): boolean {
  if (textoPerfil === null) return false
  if (typeof textoPerfil !== "string") return true
  return normalizarModo(textoPerfil.match(/^-\s*Modo:\s*(.*)$/m)?.[1] ?? "") === "aula"
}

// ── A qué dirección se le pregunta ──────────────────────────────────────────

// Las tres están repetidas de opencode/tool/cuenta.ts (el plugin no importa
// tools). tests/semaforo-cuenta.test.mjs comprueba que `apiConfigurada` da lo
// mismo que `direccionesDe` de allá, caso por caso.
export const VARIABLE_API = "TECNIA_PLATAFORMA_API"
export const VARIABLE_WEB = "TECNIA_PLATAFORMA_WEB"
export const API_POR_DEFECTO = "https://southamerica-east1-sgi-cenet-prod.cloudfunctions.net/botApi"

/**
 * La dirección de la API con la que trabaja la tool `cuenta`, o `null` si está
 * configurada a medias (una sola de las dos variables): ahí la tool no hace
 * nada, y el semáforo tampoco pregunta.
 */
export function apiConfigurada(env: Record<string, string | undefined>): string | null {
  const api = env[VARIABLE_API]?.trim() || undefined
  const web = env[VARIABLE_WEB]?.trim() || undefined
  if (api === undefined && web === undefined) return API_POR_DEFECTO
  if (api === undefined || web === undefined) return null
  return api
}

export interface Lectura {
  haySesion: boolean
  /** Cambia cuando cambia lo guardado. No se imprime ni se guarda: lleva el token. */
  firma: string
  /** A quién preguntarle y con qué. `null`: esta sesión no se consulta. */
  consulta: { base: string; token: string } | null
}

/**
 * De lo que devolvió `leerSesionGuardada` a lo que necesita el vigía.
 *
 * `direccionSegura` es la de `plataforma/cuenta.ts` (https, o http sólo contra
 * esta compu). El token se manda únicamente si la sesión es de la dirección
 * configurada Y esa dirección es segura: lo mismo que exige la tool.
 */
export function prepararLectura(
  leido: unknown,
  api: string | null,
  direccionSegura: (direccion: string | undefined) => string | null,
): Lectura {
  if (esObjeto(leido) && leido.estado === "sin-sesion") return { haySesion: false, firma: "sin-sesion", consulta: null }
  const sesion = esObjeto(leido) && leido.estado === "ok" && esObjeto(leido.sesion) ? leido.sesion : null
  // Ilegible, o una forma que no conozco: hay ALGO guardado y no se puede confirmar.
  if (!sesion || typeof sesion.token !== "string" || !sesion.token || typeof sesion.base !== "string") {
    return { haySesion: true, firma: "ilegible", consulta: null }
  }
  const firma = `ok\n${sesion.base}\n${sesion.token}`
  let segura: string | null = null
  try {
    segura = api ? direccionSegura(api) : null
  } catch {
    segura = null
  }
  if (!segura || sesion.base !== segura) return { haySesion: true, firma, consulta: null }
  return { haySesion: true, firma, consulta: { base: sesion.base, token: sesion.token } }
}

// ── El vigía: cuándo se pregunta ────────────────────────────────────────────
//
// LA POLÍTICA. Preguntarle a la plataforma cuesta red, así que no se hace al
// dibujar. El plugin llama a `latido()` cada pocos segundos; un latido sólo lee
// dos archivos chicos de esta compu, y sale a la red en tres casos:
//
//   - la primera vez que ve una sesión (al arrancar);
//   - cuando cambió lo guardado (el docente vinculó o cerró a mitad de la charla:
//     la tool escribe o borra el archivo). Ahí además se OLVIDA la confirmación
//     anterior en el acto: era de otra sesión;
//   - cada `REPREGUNTA_MS` si la última respuesta fue buena, o cada `REINTENTO_MS`
//     si no se pudo confirmar.
//
// Sin sesión guardada no sale ningún pedido. Si una respuesta llega cuando lo
// guardado ya cambió, se descarta: contestaba por otra sesión.

export interface DependenciasVigia {
  /** Lee el disco. Si tira, se toma como «hay algo y no se entiende». */
  leer: () => Lectura
  /** Pregunta a la plataforma (`leerSesion` de `plataforma/vinculo.ts`). */
  preguntar: (consulta: { base: string; token: string }) => Promise<unknown>
  /** Mismo criterio que `Entrada.modoAula`. Si tira, cuenta como aula. */
  modoAula: () => boolean
  ahora: () => number
  /** Se llama cuando cambió lo que hay que dibujar. */
  avisar: () => void
}

export interface Vigia {
  actual: () => Semaforo
  /** Un paso. No tira nunca. La promesa termina cuando terminó la consulta, si hubo. */
  latido: () => Promise<void>
}

const ILEGIBLE: Lectura = { haySesion: true, firma: "no-pude-leer", consulta: null }

export function crearVigia(deps: DependenciasVigia): Vigia {
  let lectura: Lectura = { haySesion: false, firma: "", consulta: null }
  let leyo = false
  let confirmacion: Confirmacion | null = null
  let ultimoPedido: number | null = null
  let enVuelo = false
  let aula = true
  let dibujado: Semaforo = { color: "amarillo", texto: TEXTO_SIN_COMPROBAR }

  function redibujar(): void {
    let ahora = Number.NaN
    try {
      ahora = deps.ahora()
    } catch {
      // Sin reloj no hay «de recién»: `confirmaAhora` da false con NaN.
    }
    // Antes de la primera lectura no se sabe nada: amarillo, nunca gris ni verde.
    const nuevo = leyo
      ? decidirSemaforo({ haySesion: lectura.haySesion, confirmacion, ahora, modoAula: aula })
      : { color: "amarillo" as Color, texto: TEXTO_SIN_COMPROBAR }
    if (nuevo.color === dibujado.color && nuevo.texto === dibujado.texto) return
    dibujado = nuevo
    try {
      deps.avisar()
    } catch {
      // Si el dibujo falla, el vigía sigue: el próximo cambio vuelve a avisar.
    }
  }

  function tocaPreguntar(ahora: number): boolean {
    if (!lectura.consulta || enVuelo) return false
    if (ultimoPedido === null) return true
    const espera = confirmaAhora(confirmacion, ahora) ? REPREGUNTA_MS : REINTENTO_MS
    const pasaron = ahora - ultimoPedido
    // Si el reloj se fue para atrás, se pregunta de nuevo en vez de esperar de más.
    return pasaron < 0 || pasaron >= espera
  }

  async function latido(): Promise<void> {
    try {
      let nueva: Lectura
      try {
        nueva = deps.leer()
      } catch {
        nueva = ILEGIBLE
      }
      try {
        aula = deps.modoAula() !== false
      } catch {
        aula = true
      }
      if (!leyo || nueva.firma !== lectura.firma) {
        // Lo guardado cambió: lo que se sabía era de otra sesión.
        confirmacion = null
        ultimoPedido = null
      }
      lectura = nueva
      leyo = true
      redibujar()

      const ahora = deps.ahora()
      if (!tocaPreguntar(ahora)) return
      const consulta = lectura.consulta!
      const firmaDelPedido = lectura.firma
      enVuelo = true
      ultimoPedido = ahora
      let respuesta: unknown
      try {
        respuesta = await deps.preguntar(consulta)
      } catch {
        respuesta = { estado: "no-pude-preguntar" }
      } finally {
        enVuelo = false
      }
      // Mientras se esperaba, el docente pudo cerrar sesión o vincular otra cuenta.
      if (lectura.firma !== firmaDelPedido) return
      confirmacion = { respuesta, cuando: deps.ahora() }
      redibujar()
    } catch {
      // Nada de acá puede romper el bot: en el peor caso el cuadradito queda como estaba.
    }
  }

  return { actual: () => dibujado, latido }
}
