/** @jsxImportSource @opentui/solid */
// ============================================================================
// Tecnia Bot — plugin de TUI que reemplaza el logo del splash de OpenCode
// por la identidad de marca (el robot del ícono + wordmark "TECNIA BOT"), y pone
// en castellano los ejemplos del cuadro de texto.
//
// Se declara en ~/.config/opencode/tui.json ("plugin": ["./plugins/tecnia-logo.tsx"]).
// Bun transpila este .tsx en runtime: NO hay que compilar ni empaquetar nada.
// Los `import type` se borran al transpilar; los tipos los resuelve el
// @opencode-ai/plugin que OpenCode auto-instala a la version del binario, asi
// que matchean la version que corre el docente.
//
// Defensivo: los colores se leen del theme activo (api.theme.current) con
// fallback al violeta de marca, para no romper si un campo cambia entre versiones.
// ============================================================================
import type { TuiPlugin, TuiPluginApi } from "@opencode-ai/plugin/tui"
import { RGBA, TextAttributes } from "@opentui/core"
import { homedir } from "node:os"
import { join } from "node:path"
import { existsSync, readFileSync } from "node:fs"
import { createHash } from "node:crypto"

// ----------------------------------------------------------------------------
// EL LOGO SE DIBUJA CON PÍXELES, Y SÓLO CON CARACTERES QUE CUALQUIER CONSOLA TIENE
//
// Por qué: en una notebook real con Windows 10 el robot anterior salía hecho de
// signos de pregunta. Estaba dibujado con box-drawing de trazo grueso (┏━┓┃┗┛┻╻)
// y la viñeta del tip era ●. Ninguno de esos existe en las tablas OEM de Windows
// (CP437/CP850), y esa consola mostraba «?» por cada uno. El wordmark, hecho con
// █, salía perfecto: █ sí está en las dos tablas. El comentario viejo afirmaba que
// los caracteres estaban en Consolas; nadie lo había mirado en la consola real.
//
// La regla ahora: fuera de los comentarios, este archivo sólo usa caracteres que
// están en CP437 Y en CP850. La lista y el guardián viven en
// tests/estetica-tui.test.mjs.
//
// NO VERIFICADO: por qué esa consola convierte a la tabla OEM (la hipótesis es una
// fuente de mapa de bits). El dibujo nuevo no depende de la respuesta: con estos
// caracteres sale bien en los dos casos.
//
// Cada celda de la terminal son dos píxeles, uno arriba del otro: ▀ pinta el de
// arriba, ▄ el de abajo, █ los dos. Con color de frente y de fondo, una celda
// puede llevar dos colores. Así el logo es el ícono del escritorio (la baldosa
// violeta con su degradé, el robot blanco, la antena dorada) y no un dibujo de
// palitos.
// ----------------------------------------------------------------------------

// Tintas: V baldosa · H cabeza · E ojos · M boca · G antena · T «TECNIA» · B «BOT»
// · . vacío. Es el ícono del escritorio (installer/branding/icono.svg) llevado a
// 14x14 píxeles: la baldosa violeta redondeada con el robot adentro.
const ROBOT_PX = [
  "..VVVVVVVVVV..",
  ".VVVVVGGVVVVV.",
  "VVVVVVGGVVVVVV",
  "VVVVVVHHVVVVVV",
  "VVVHHHHHHHHVVV",
  "VVHHHHHHHHHHVV",
  "VVHHEEHHEEHHVV",
  "VVHHEEHHEEHHVV",
  "VVHHHHHHHHHHVV",
  "VVHHHMMMMHHHVV",
  "VVVHHHHHHHHVVV",
  "VVVVVVVVVVVVVV",
  ".VVVVVVVVVVVV.",
  "..VVVVVVVVVV..",
]

// Letras de 6 píxeles de alto (3 renglones), de trazo grueso: los palos miden dos
// columnas. Con palos de una sola columna el wordmark quedaba flaco al lado del
// robot.
const LETRAS: Record<string, string[]> = {
  T: ["######", "..##..", "..##..", "..##..", "..##..", "..##.."],
  E: ["######", "##....", "#####.", "##....", "##....", "######"],
  C: [".#####", "##....", "##....", "##....", "##....", ".#####"],
  N: ["##...##", "###..##", "####.##", "##.####", "##..###", "##...##"],
  I: ["##", "##", "##", "##", "##", "##"],
  A: [".####.", "##..##", "##..##", "######", "##..##", "##..##"],
  B: ["#####.", "##..##", "#####.", "##..##", "##..##", "#####."],
  O: [".####.", "##..##", "##..##", "##..##", "##..##", ".####."],
}

// Arma el mapa de píxeles de «TECNIA BOT»: cada palabra con su tinta.
function wordmarkPx(): string[] {
  const filas = ["", "", "", "", "", ""]
  const palabras: Array<[string, string]> = [
    ["TECNIA", "T"],
    ["BOT", "B"],
  ]
  palabras.forEach(([palabra, tinta], p) => {
    if (p > 0) for (let f = 0; f < 6; f++) filas[f] += "...."
    palabra.split("").forEach((letra, i) => {
      const forma = LETRAS[letra] ?? []
      for (let f = 0; f < 6; f++) {
        filas[f] += (i > 0 ? ".." : "") + (forma[f] ?? "").replace(/#/g, tinta)
      }
    })
  })
  return filas
}

type Tramo = { texto: string; fg?: RGBA; bg?: RGBA }

// Convierte un mapa de píxeles en renglones de tramos del mismo color. Dos filas
// de píxeles hacen un renglón de terminal.
function pintar(mapa: string[], tinta: (c: string, fila: number) => RGBA | undefined): Tramo[][] {
  const renglones: Tramo[][] = []
  for (let f = 0; f < mapa.length; f += 2) {
    const arriba = mapa[f] ?? ""
    const abajo = mapa[f + 1] ?? ""
    const tramos: Tramo[] = []
    const ancho = Math.max(arriba.length, abajo.length)
    for (let x = 0; x < ancho; x++) {
      const a = arriba[x] ?? "."
      const b = abajo[x] ?? "."
      let celda: Tramo
      if (a === "." && b === ".") celda = { texto: " " }
      else if (b === ".") celda = { texto: "▀", fg: tinta(a, f) }
      else if (a === ".") celda = { texto: "▄", fg: tinta(b, f + 1) }
      else if (tinta(a, f) === tinta(b, f + 1)) celda = { texto: "█", fg: tinta(a, f) }
      else celda = { texto: "▀", fg: tinta(a, f), bg: tinta(b, f + 1) }
      const ultimo = tramos[tramos.length - 1]
      if (ultimo && ultimo.fg === celda.fg && ultimo.bg === celda.bg) ultimo.texto += celda.texto
      else tramos.push(celda)
    }
    renglones.push(tramos)
  }
  return renglones
}

const FALLBACK_VIOLET = RGBA.fromInts(167, 139, 250) // #a78bfa
const FALLBACK_VIOLET_DEEP = RGBA.fromInts(139, 92, 246) // #8b5cf6
const FALLBACK_GOLD = RGBA.fromInts(255, 194, 36) // #ffc224
const FALLBACK_CLARO = RGBA.fromInts(236, 231, 245) // #ece7f5

// Ejemplos que rotan en el cuadro de texto vacío. Cosas que el bot sabe hacer hoy.
const EJEMPLOS = [
  "¿Cómo prendo un LED con Arduino?",
  "Armame el circuito de un semáforo",
  "¿Para qué sirve una resistencia?",
  "Quiero medir la temperatura con un DHT11",
]

// Los colores del ícono no salen del theme: son la marca, y tienen que ser los
// mismos con tema oscuro o claro (igual que el .ico del escritorio).
const MARCA_BLANCO = RGBA.fromInts(255, 255, 255)
const MARCA_VIOLETA_ARRIBA = [139, 92, 246] // #8b5cf6
const MARCA_VIOLETA_ABAJO_RGB = [109, 40, 217] // #6d28d9
const MARCA_VIOLETA_ABAJO = RGBA.fromInts(109, 40, 217)
const MARCA_BOCA = RGBA.fromInts(139, 92, 246) // #8b5cf6
const FILAS_ROBOT = ROBOT_PX.length
const DEGRADE: RGBA[] = Array.from({ length: FILAS_ROBOT }, (_, i) => {
  const k = i / (FILAS_ROBOT - 1)
  const mezcla = (j: number) =>
    Math.round((MARCA_VIOLETA_ARRIBA[j] ?? 0) + ((MARCA_VIOLETA_ABAJO_RGB[j] ?? 0) - (MARCA_VIOLETA_ARRIBA[j] ?? 0)) * k)
  return RGBA.fromInts(mezcla(0), mezcla(1), mezcla(2))
})

const LEMA = "Arduino y ESP32 para la escuela técnica"

// Tips propios de Tecnia Bot: en español, pensados para un docente que recién
// arranca. Reemplazan al tip por defecto de OpenCode ("Run /connect...") que
// confunde: aparece SIEMPRE porque el modelo gratis de OpenCode Zen cuenta como
// "sin proveedor", y le pide al docente conectar algo que ya viene listo.
const TIPS: string[] = [
  'Escribí "hola" y dejate guiar paso a paso',
  'Probá: "¿cómo prendo un LED con Arduino?"',
  'Pedí "armame el circuito de riego" y te lo dibuja',
  'Escribí "mostrame cómo funciona el protoboard"',
  'Escribí /ayuda para abrir el manual con ejemplos',
  'Escribí /diagnostico para revisar que todo esté listo',
  'Escribí /actualizar para traer la última versión',
]

// La key compartida que traian install.ps1/install.sh hasta la v0.3.75 (ver
// CHANGELOG [0.3.36] por la decision original) se elimino del codigo y se roto:
// en las maquinas que la tienen guardada es una credencial MUERTA. Se la reconoce
// por su SHA-256 -- el literal no vuelve a este repo, y un test lo verifica.
const HASH_KEY_VIEJA = "121163b85b0396edcfcc4840981d823c4f1e9c23aadc72b39c9723fef70cf3b4"

type EstadoKey = "sin-key" | "fallback" | "propia"

// Lee ~/.local/share/opencode/auth.json (respeta XDG_DATA_HOME, igual que
// install.sh) para saber si hay una key de Google propia, la compartida vieja
// (muerta), o ninguna. Sincrono y defensivo: si algo falla, se asume "sin-key",
// que es el estado que no rompe nada (el agente corre en Big Pickle).
function estadoDeLaKey(): EstadoKey {
  try {
    const dataDir = process.env.XDG_DATA_HOME || join(homedir(), ".local", "share")
    const authFile = join(dataDir, "opencode", "auth.json")
    if (!existsSync(authFile)) return "sin-key"
    const data = JSON.parse(readFileSync(authFile, "utf8")) as { google?: { key?: string } }
    const key = data?.google?.key
    if (!key) return "sin-key"
    const hash = createHash("sha256").update(String(key), "utf8").digest("hex")
    return hash === HASH_KEY_VIEJA ? "fallback" : "propia"
  } catch {
    return "sin-key"
  }
}

function pick(api: TuiPluginApi, key: string, fallback: RGBA): RGBA {
  // TuiThemeCurrent trae campos no-RGBA (p. ej. thinkingOpacity: number), por eso
  // el cast pasa primero por unknown: es un lookup defensivo por clave, no una
  // promesa de que TODO el theme sea RGBA.
  const c = api.theme?.current as unknown as Record<string, RGBA> | undefined
  return (c && c[key]) || fallback
}

const REPO = "programadores-obreros/Agente-editor-inet"

// Versión instalada, leída del manifest que dejó el instalador.
function versionInstalada(): string | null {
  try {
    const cfg = process.env.XDG_CONFIG_HOME || join(homedir(), ".config")
    const m = join(cfg, "opencode", "tecnia-bot.manifest")
    if (!existsSync(m)) return null
    return readFileSync(m, "utf8").match(/^version=(.*)$/m)?.[1]?.trim() ?? null
  } catch {
    return null
  }
}

// true si `b` es más nueva que `a` (compara X.Y.Z numéricamente).
function esMasNueva(a: string, b: string): boolean {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0)
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0
    const y = pb[i] ?? 0
    if (y > x) return true
    if (y < x) return false
  }
  return false
}

// Chequeo suave de versión, hecho UNA vez al cargar el plugin (la función `tui`
// es async, se espera al iniciar). Sin reactividad de solid-js: se calcula acá
// y se pasa como prop simple. (Sobre solid-js en un plugin externo, lo medido
// está en ./logo/senal.ts: el import estático resuelve, el dinámico no.)
// Timeout de 1.5s para no colgar el arranque si no hay internet.
async function hayVersionNueva(): Promise<string | null> {
  try {
    const inst = versionInstalada()
    if (!inst) return null
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 1500)
    const res = await fetch(`https://raw.githubusercontent.com/${REPO}/main/VERSION`, { signal: ctrl.signal })
    clearTimeout(timer)
    if (!res.ok) return null
    const ult = (await res.text()).trim()
    return /^[0-9]+\.[0-9]+\.[0-9]+$/.test(ult) && esMasNueva(inst, ult) ? ult : null
  } catch {
    return null // sin internet / timeout: no avisamos nada
  }
}

function Pixeles(props: { renglones: Tramo[][] }) {
  return (
    <box flexDirection="column" flexShrink={0}>
      {props.renglones.map((tramos) => (
        <box flexDirection="row" flexShrink={0}>
          {tramos.map((t) => (
            <text fg={t.fg} bg={t.bg} selectable={false}>
              {t.texto}
            </text>
          ))}
        </box>
      ))}
    </box>
  )
}

function Art(props: { api: TuiPluginApi; nueva: string | null; version: string | null }) {
  const api = props.api
  const cabeza = pick(api, "text", FALLBACK_CLARO)
  const violeta = pick(api, "primary", FALLBACK_VIOLET)
  const colores: Record<string, RGBA> = {
    H: MARCA_BLANCO,
    E: MARCA_VIOLETA_ABAJO,
    M: MARCA_BOCA,
    G: FALLBACK_GOLD,
    T: cabeza,
    B: violeta,
  }
  // La baldosa lleva el degradé del ícono: un violeta por fila de píxeles.
  const tinta = (c: string, fila: number) => (c === "V" ? DEGRADE[fila] : colores[c])
  const apagado = pick(api, "textMuted", FALLBACK_VIOLET)
  // La versión va SIEMPRE presente bajo la marca: ayuda al docente y al soporte
  // ("¿qué versión tenés?" se ve de una). Fallback a la firma sola si no se pudo leer.
  const firma = props.version
    ? `un proyecto de Tecnia Lab · tecnialab.net.ar · v${props.version}`
    : "un proyecto de Tecnia Lab · tecnialab.net.ar"
  // Ícono y wordmark van lado a lado, como un logo horizontal: ocupan 7 renglones
  // en vez de los 11 del logo anterior, y eso es lo que le deja lugar al aviso de
  // abajo (en una ventana de 26 renglones el aviso de la key salía cortado).
  // Lado a lado mide 87 columnas: en una ventana más angosta que eso se apilan.
  // El ancho se mira una sola vez, al cargar (acá no hay reactividad de solid-js).
  let ancho = 120
  try {
    ancho = api.renderer?.width ?? 120
  } catch {
    // sin drama: se asume una ventana normal
  }
  const apilado = ancho < 94
  return (
    <box flexDirection="column" alignItems="center">
      <box flexDirection={apilado ? "column" : "row"} alignItems={apilado ? "center" : "flex-start"} flexShrink={0}>
        <Pixeles renglones={pintar(ROBOT_PX, tinta)} />
        <box width={4} flexShrink={0} />
        <box flexDirection="column" alignItems={apilado ? "center" : "flex-start"} flexShrink={0}>
          <box height={1} />
          <Pixeles renglones={pintar(wordmarkPx(), tinta)} />
          <box height={1} />
          <text fg={apagado} selectable={false}>
            {LEMA}
          </text>
        </box>
      </box>
      <box height={1} />
      <text fg={apagado} selectable={false}>
        {firma}
      </text>
      {props.nueva ? (
        <text fg={pick(api, "warning", FALLBACK_GOLD)} attributes={TextAttributes.BOLD} selectable={false}>
          {`Hay una versión nueva (v${props.nueva}) · escribí /actualizar`}
        </text>
      ) : null}
    </box>
  )
}

// Un solo tip propio (elegido al azar al cargar, o el aviso de la key si
// corresponde). La viñeta es ■ y no ●: ● no está en las tablas OEM de Windows
// y en la consola de una notebook real salía «?».
function TipLine(props: { api: TuiPluginApi; tip: string; label?: string; pegado?: boolean }) {
  const api = props.api
  return (
    <box width="100%" maxWidth={75} paddingTop={props.pegado ? 0 : 1} flexShrink={0}>
      <text wrapMode="word" fg={pick(api, "textMuted", FALLBACK_VIOLET)} selectable={false}>
        <span style={{ fg: pick(api, "warning", FALLBACK_GOLD), bold: true }}>{`■ ${props.label ?? "Tip"}  `}</span>
        {props.tip}
      </text>
    </box>
  )
}

// ----------------------------------------------------------------------------
// LIMITACIÓN CONOCIDA: no se puede traducir el diálogo de permisos ni /help.
//
// LA SALIDA QUE SÍ HAY (0.4.8): el tool platformio usa ese mismo diálogo como el
// cartel del checklist de seguridad. La PREGUNTA sí es nuestra (va en español,
// empieza con PREGUNTA_CHECKLIST); los botones siguen en inglés. Para que el
// docente sepa qué apretar, la leyenda de abajo se muestra en el slot
// `app_bottom` —que queda justo debajo del cartel; probado en la VM con 1.18.18—
// solo mientras haya un permiso pendiente que empiece con esa pregunta.
//
// El truco de más abajo (`plugins.deactivate("internal:home-tips")` + slots
// `home_logo`/`home_bottom`) funciona porque OpenCode expone esos dos ganchos
// A PROPÓSITO para branding de la pantalla de inicio. NO generaliza: la lista
// completa de slots (`TuiHostSlotMap`) no incluye nada para el diálogo de
// permisos ("Allow once / Allow always / Reject") ni para la salida de /help,
// que están hardcodeados en el core/binario y se renderizan con el subsistema
// nativo de diálogos (`ui.dialog` / `AlertConfirm`), sin extension points.
//
// El único hook relacionado con permisos es `permission.ask`, y solo permite
// cambiar la decisión (`ask`/`deny`/`allow`), no el texto mostrado.
//
// Ya se investigó y quedó en claro que no hay approach vía plugin API: hay un
// patrón consistente de rechazo upstream a i18n nativo (3 issues cerrados
// `not_planned`: opencode#32514, #21084, #15800). Ver el hallazgo completo en
// programadores-obreros/Agente-editor-inet#1. Antes de reintentar esto, leer
// ese hilo para no reinvestigar lo mismo.
// ----------------------------------------------------------------------------

// El mismo prefijo que `PREGUNTA_CHECKLIST` de opencode/tool/platformio.ts (los
// plugins y las tools no se importan entre sí: un test compara los dos textos).
const PREGUNTA_CHECKLIST = "¿Revisaste el circuito?"
// Igual que `MARCA_SIEMPRE_PREGUNTA` del tool: la pregunta termina asi cuando
// "Allow always" no se puede guardar (analisis incompleto, placa sin identificar).
const MARCA_SIEMPRE_PREGUNTA = " · se pregunta cada vez"
const LEYENDA_CHECKLIST =
  "Checklist: Allow once = Sí, lo revisé, cargá · Reject = Todavía no, no cargues · Allow always = no volver a preguntar por este cambio en esta placa"
const LEYENDA_SIEMPRE =
  "Checklist: Allow once = Sí, lo revisé, cargá · Reject = Todavía no, no cargues · Allow always = igual vuelve a preguntar la próxima vez"

// ¿Hay un cartel del checklist abierto en la sesión que se está viendo? Devuelve
// la leyenda que corresponde, o null. Defensivo: cualquier cambio de API entre
// versiones da "no hay", nunca un error.
function leyendaDelCartel(api: TuiPluginApi): string | null {
  try {
    const ruta = (api as unknown as { route?: { current?: { name?: string; params?: { sessionID?: string } } } }).route?.current
    if (ruta?.name !== "session" || !ruta.params?.sessionID) return null
    const estado = (api as unknown as { state?: { session?: { permission?: (id: string) => Array<{ permission?: string }> } } }).state
    const pendientes = estado?.session?.permission?.(ruta.params.sessionID) ?? []
    const cartel = pendientes.find((p) => typeof p?.permission === "string" && p.permission.startsWith(PREGUNTA_CHECKLIST))
    if (!cartel?.permission) return null
    return cartel.permission.endsWith(MARCA_SIEMPRE_PREGUNTA) ? LEYENDA_SIEMPRE : LEYENDA_CHECKLIST
  } catch {
    return null
  }
}

// ----------------------------------------------------------------------------
// EL VIGILANTE DE LA FUENTE (sólo Windows)
//
// Por qué existe. En Windows, OpenCode lanza PowerShell para cosas de todos los
// días: copiar al portapapeles, pegar, abrir el navegador. Ese PowerShell queda
// pegado a la consola del bot, y Windows PowerShell 5.1, cuando arranca en una
// consola que está en UTF-8, le cambia la fuente a una de mapa de bits. Con esa
// fuente la consola convierte todo a la tabla vieja: el borde del cuadro de
// texto y las marcas de las herramientas pasan a ser signos de pregunta, el
// título de la ventana queda en «Windows PowerShell» y el dibujo se achica.
//
// Sacar el `chcp 65001` del lanzador arregló el ARRANQUE (hallazgo W33), pero en
// la notebook real los «?» volvieron a mitad de sesión, después de copiar un
// texto. Reproducido en la VM win10 el 2026-11-27: alcanza con un Ctrl+V.
//
// No se puede evitar que OpenCode lance PowerShell, así que se repara después:
// este plugin corre DENTRO de OpenCode, recuerda la fuente con que arrancó la
// ventana y, si la encuentra cambiada a una de mapa de bits, la vuelve a poner.
// Llama a kernel32 directamente (bun:ffi). Lanzar PowerShell para arreglar lo
// que rompe PowerShell sería volver a romperlo.
//
// Sólo devuelve lo que había: si la ventana arrancó en mapa de bits, no toca
// nada. Y no puede romper el bot: cualquier error apaga el vigilante y listo.
// ----------------------------------------------------------------------------

// CONSOLE_FONT_INFOEX (wincon.h), 84 bytes:
//   0 cbSize u32 · 4 nFont u32 · 8 ancho i16 · 10 alto i16 · 12 FontFamily u32 ·
//   16 FontWeight u32 · 20 FaceName, 32 caracteres UTF-16.
const TAMANIO_FUENTE = 84
const DESDE_FAMILIA = 12
// TMPF_TRUETYPE: el bit de FontFamily que distingue TrueType de mapa de bits.
const BIT_TRUETYPE = 4
const CADA_MS = 300
// Si la fuente no vuelve después de pedirlo tantas veces seguidas, no se insiste.
const INTENTOS_SEGUIDOS = 5

async function vigilarLaFuente(): Promise<void> {
  if (process.platform !== "win32") return
  try {
    const { dlopen } = await import("bun:ffi")
    const { symbols: k } = dlopen("kernel32.dll", {
      GetStdHandle: { args: ["i32"], returns: "ptr" },
      GetCurrentConsoleFontEx: { args: ["ptr", "i32", "ptr"], returns: "i32" },
      SetCurrentConsoleFontEx: { args: ["ptr", "i32", "ptr"], returns: "i32" },
      SetConsoleTitleW: { args: ["ptr"], returns: "i32" },
    })
    // -11 = STD_OUTPUT_HANDLE.
    const salida = k.GetStdHandle(-11)
    if (!salida) return

    const leer = (): Uint8Array | null => {
      const b = new Uint8Array(TAMANIO_FUENTE)
      new DataView(b.buffer).setUint32(0, TAMANIO_FUENTE, true)
      return k.GetCurrentConsoleFontEx(salida, 0, b) ? b : null
    }
    const esTrueType = (b: Uint8Array) => (new DataView(b.buffer).getUint32(DESDE_FAMILIA, true) & BIT_TRUETYPE) !== 0

    const buena = leer()
    // Si no se pudo leer, o la ventana ya arrancó en mapa de bits, no hay nada
    // que devolver: esa fuente la eligió alguien.
    if (!buena || !esTrueType(buena)) return

    // "Tecnia Bot" en UTF-16 terminado en cero, que es lo que pide la API.
    const TITULO = Buffer.from("Tecnia Bot\0", "utf16le")
    let fallidos = 0
    const reloj = setInterval(() => {
      try {
        const ahora = leer()
        if (!ahora || esTrueType(ahora)) {
          fallidos = 0
          return
        }
        k.SetCurrentConsoleFontEx(salida, 0, buena.slice())
        // Que la llamada conteste «ok» no alcanza: se vuelve a leer la ventana.
        const despues = leer()
        fallidos = despues && esTrueType(despues) ? 0 : fallidos + 1
        // El mismo PowerShell deja el título en «Windows PowerShell». OpenCode lo
        // vuelve a escribir cuando cambia de pantalla; mientras tanto, que diga
        // de quién es la ventana.
        k.SetConsoleTitleW(TITULO)
        if (fallidos >= INTENTOS_SEGUIDOS) clearInterval(reloj)
      } catch {
        clearInterval(reloj)
      }
    }, CADA_MS)
    // Que el reloj no impida cerrar OpenCode.
    ;(reloj as { unref?: () => void }).unref?.()
  } catch {
    // Sin bun:ffi o sin consola: el bot anda igual, sólo que sin vigilante.
  }
}

// ----------------------------------------------------------------------------
// CÓMO SE PEGA Y CÓMO SE COPIA (sólo Windows)
//
// Salió de una prueba con el dueño en su notebook (Windows 10, consola clásica):
// apretó Ctrl+V con un texto copiado, no pasó nada y pareció roto. En esa consola
// Ctrl+V pega IMÁGENES; el texto entra con Ctrl+Shift+V. Y seleccionar con el
// mouse no copia solo: hay que apretar Ctrl+C.
//
// Por qué sólo en Windows y no siempre. En el binario de Linux de OpenCode
// 1.18.18 soltar el mouse después de seleccionar copia solo: el `onMouseUp` que
// copia está puesto mientras NO valga `OPENCODE_EXPERIMENTAL_DISABLE_COPY_ON_SELECT`,
// y en ese binario viene apagado. Y pegar, fuera de Windows, depende de la
// terminal de cada uno. Decirle «para copiar apretá Ctrl+C» a alguien en Linux
// sería mentirle. Lo de Windows está visto en la notebook del dueño; lo de Linux
// está LEÍDO en el binario, no probado con el mouse.
// NO VERIFICADO: Windows Terminal (el de Windows 11). El aviso sale igual ahí.
//
// Va en un solo renglón, pegado al aviso de arriba: la pantalla de inicio tiene
// los renglones contados (ver el comentario de `Art`). Los dos renglones de la
// leyenda llevan `flexShrink={0}`: sin eso, en una ventana de 26 renglones éste
// se escribía ENCIMA del tercer renglón del aviso de la key (visto en 1.18.18,
// Linux). Con eso, lo que se achica es el aire de arriba del logo, y entran los
// dos hasta los 24 renglones.
// ----------------------------------------------------------------------------
const AVISO_PEGAR = "Pegar texto: Ctrl+Shift+V (Ctrl+V pega imágenes) · Copiar: Ctrl+C"

function avisoDePegar(plataforma: string): string | null {
  return plataforma === "win32" ? AVISO_PEGAR : null
}

// ----------------------------------------------------------------------------
// EL SEMÁFORO DE LA CUENTA DE TECNIA LAB
//
// Un cuadradito al lado del cuadro de escritura, en la pantalla de inicio y en
// la charla: gris «sin cuenta», amarillo «cuenta sin comprobar», verde «Tecnia
// Lab: <nombre>». Qué color va y cuándo se le pregunta a la plataforma se decide
// en ./logo/cuenta-semaforo.ts (ahí están las reglas y la política, y se prueban
// en tests/semaforo-cuenta.test.mjs). Acá sólo se lo conecta con el disco, con la
// red y con la pantalla.
//
// El protocolo no se reescribe: se usan `leerSesionGuardada`, `leerSesion` y
// `direccionSegura` de la carpeta plataforma, la misma que usa la tool `cuenta`.
// Instalado, este archivo queda en ~/.config/opencode/plugins/ y la carpeta en
// ~/.config/opencode/plataforma/: la ruta relativa es la misma que en el repo.
// El plugin NO escribe ni borra la sesión: eso es de la tool.
//
// CÓMO SE ACTUALIZA SOLO. Un reloj lee cada `LATIDO_MS` el archivo de sesión y el
// perfil (dos archivos chicos, sin red). Cuando la tool vincula o cierra, el
// archivo cambia y el cuadradito cambia en el latido siguiente. Para que el
// dibujo se entere hace falta una señal de solid-js, la del propio OpenCode:
// la trae ./logo/senal.ts, que cuenta por qué va en un archivo aparte.
//
// NUNCA ROMPE, igual que el vigilante de la fuente: si falta la carpeta
// plataforma, si solid-js no resuelve o si el slot no existe en esa versión, no
// hay cuadradito y el bot anda igual. Sin señal no se dibuja nada, a propósito:
// un cuadradito que no se puede actualizar quedaría mostrando un estado viejo.
// ----------------------------------------------------------------------------
const LATIDO_MS = 2_000
// Tope de espera de la consulta. Más corto que el de la tool (10 s): acá nadie
// está esperando la respuesta, y un pedido colgado no tiene que demorar el cierre.
const ESPERA_CONSULTA_MS = 5_000
const FALLBACK_VERDE = RGBA.fromInts(74, 222, 128) // #4ade80
// Con la ventana más angosta que esto queda el cuadradito solo, sin texto.
// Probado en 1.18.18 (Linux): a 76 columnas el texto más largo todavía entra al
// lado de «Tecnia-Bot · Gemini 3.5 Flash Lite Google»; a 70 ya no, parte el
// renglón del modelo en dos y lo deja ilegible. 80 deja margen para un nombre
// de modelo más largo.
const ANCHO_CON_TEXTO = 80

type Dibujo = { color: string; texto: string }
type Semaforo = { dibujo: () => Dibujo; angosto: () => boolean }

// Tope para ENCENDER el semáforo. Encenderlo son imports y dos archivos de esta compu (7 ms
// medidos en Linux), pero es la primera vez que este plugin importa archivos vecinos desde el
// hilo de la pantalla, y en Windows no se pudo probar (auditoría del 2026-11-30): si ese
// import rechaza, el `try` de abajo lo atrapa; si en cambio se queda colgado, sin este tope el
// arranque de Tecnia Bot esperaría para siempre. Pasado el tope no hay cuadradito y el bot
// arranca igual.
const TOPE_ENCENDIDO_MS = 1_500

/** La promesa, o `null` si no terminó a tiempo o falló. Nunca rechaza y no deja un reloj vivo. */
function conTope<T>(promesa: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolver) => {
    const reloj = setTimeout(() => resolver(null), ms)
    ;(reloj as { unref?: () => void }).unref?.()
    promesa.then(
      (valor) => {
        clearTimeout(reloj)
        resolver(valor)
      },
      () => {
        clearTimeout(reloj)
        resolver(null)
      },
    )
  })
}

async function encenderSemaforo(api: TuiPluginApi): Promise<Semaforo | null> {
  try {
    const [senal, logica, sesionLocal, vinculo, cuenta] = await Promise.all([
      import("./logo/senal.ts"),
      import("./logo/cuenta-semaforo.ts"),
      import("../plataforma/sesion-local.ts"),
      import("../plataforma/vinculo.ts"),
      import("../plataforma/cuenta.ts"),
    ])
    const carpeta = sesionLocal.carpetaPorDefecto()
    const alCerrar = api.lifecycle?.signal
    // El mismo `fetch` que usa la tool, más el corte de OpenCode al cerrarse.
    const pedir: Parameters<typeof vinculo.leerSesion>[0]["fetch"] = (url, init) => {
      const cortes = [init.signal, alCerrar].filter((s): s is AbortSignal => Boolean(s))
      const signal = cortes.length > 1 && typeof AbortSignal.any === "function" ? AbortSignal.any(cortes) : init.signal
      // `redirect: "error"`: la plataforma no redirige. Si algo en el medio contesta con una
      // redirección, la respuesta que llegue NO es de la plataforma y no puede poner el
      // cuadradito en verde (auditoría del 2026-11-30: con un 307 a otro origen quedaba verde
      // «Tecnia Lab: Impostor»; el token no viajaba, pero el verde era falso).
      return fetch(url, { ...init, signal, redirect: "error" })
    }
    // La señal va primero: si solid-js no resuelve, no se enciende nada.
    const [dibujo, publicar] = senal.crearSenal<Dibujo>({ color: "amarillo", texto: logica.TEXTO_SIN_COMPROBAR })
    const vigia = logica.crearVigia({
      leer: () =>
        logica.prepararLectura(sesionLocal.leerSesionGuardada(carpeta), logica.apiConfigurada(process.env), cuenta.direccionSegura),
      preguntar: (consulta) =>
        vinculo.leerSesion({ fetch: pedir, base: consulta.base, token: async () => consulta.token, esperaMs: ESPERA_CONSULTA_MS }),
      modoAula: () => {
        const perfil = join(carpeta, "tecnia-perfil.md")
        // Sin perfil no es aula; si está y no se puede leer, `readFileSync` tira
        // y el vigía lo cuenta como aula (sin nombre).
        return logica.esModoAula(existsSync(perfil) ? readFileSync(perfil, "utf8") : null)
      },
      ahora: () => Date.now(),
      avisar: () => publicar(vigia.actual()),
    })

    const esAngosto = (): boolean => {
      try {
        return (api.renderer?.width ?? 120) < ANCHO_CON_TEXTO
      } catch {
        return false
      }
    }
    let ultimoAngosto = esAngosto()
    const [angosto, ponerAngosto] = senal.crearSenal<boolean>(ultimoAngosto)

    void vigia.latido()
    const reloj = setInterval(() => {
      void vigia.latido()
      // El ancho se vuelve a mirar en cada latido: si achican la ventana, el
      // texto se va en el latido siguiente.
      const ahora = esAngosto()
      if (ahora !== ultimoAngosto) {
        ultimoAngosto = ahora
        ponerAngosto(ahora)
      }
    }, LATIDO_MS)
    // Que el reloj no impida cerrar OpenCode, y que se apague con el plugin.
    ;(reloj as { unref?: () => void }).unref?.()
    try {
      api.lifecycle?.onDispose?.(() => clearInterval(reloj))
    } catch {
      // sin `lifecycle`: el reloj igual no retiene el proceso
    }
    return { dibujo, angosto }
  } catch {
    return null
  }
}

function Cuadradito(props: { api: TuiPluginApi; semaforo: Semaforo }) {
  const api = props.api
  const tinta = (color: string) =>
    color === "verde"
      ? pick(api, "success", FALLBACK_VERDE)
      : color === "amarillo"
        ? pick(api, "warning", FALLBACK_GOLD)
        : pick(api, "textMuted", FALLBACK_VIOLET)
  return (
    <text fg={pick(api, "textMuted", FALLBACK_VIOLET)} wrapMode="none" selectable={false}>
      <span style={{ fg: tinta(props.semaforo.dibujo().color) }}>{"■ "}</span>
      {props.semaforo.angosto() ? "" : props.semaforo.dibujo().texto}
    </text>
  )
}

const tui: TuiPlugin = async (api) => {
  // No se espera: si tarda o falla, el splash se dibuja igual.
  void vigilarLaFuente()

  // Desactivamos el tip por defecto de OpenCode (`internal:home-tips`): con el
  // modelo gratis de Zen queda clavado en "Run /connect..." y confunde al docente.
  // Defensivo: si la API cambia entre versiones, no rompemos el arranque.
  try {
    await (api as { plugins?: { deactivate?: (id: string) => unknown } }).plugins?.deactivate?.("internal:home-tips")
  } catch {
    // sin drama: si no se pudo, en el peor caso convive el tip nativo
  }

  const version = versionInstalada()
  // El semáforo se prepara mientras se espera el chequeo de versión: son sólo
  // archivos de esta compu. La consulta a la plataforma NO se espera.
  const [nueva, semaforoCuenta] = await Promise.all([hayVersionNueva(), conTope(encenderSemaforo(api), TOPE_ENCENDIDO_MS)])
  const pegar = avisoDePegar(process.platform)

  // Sin key propia el agente corre en Big Pickle (gratis por tiempo limitado; las
  // conversaciones pueden usarse para mejorar el modelo): eso se dice SIEMPRE,
  // pisando el tip aleatorio, porque este producto lo usan menores. Si la key
  // guardada es la compartida vieja, esta muerta: se manda a Reparar, que la quita.
  // Con key propia ya puesta, no molestamos: tip normal, al azar.
  const estadoKey = estadoDeLaKey()
  const avisoKey =
    estadoKey === "sin-key"
      ? "Usás Big Pickle, el modelo gratuito de OpenCode (por tiempo limitado; el chat puede usarse para mejorar el modelo). Para Gemini: key gratis en aistudio.google.com/apikey y 'Reparar Tecnia Bot'"
      : estadoKey === "fallback"
        ? "La key compartida guardada ya no es válida: corré 'Reparar Tecnia Bot' (menú inicio) o /actualizar para quitarla y seguir con Big Pickle"
        : null
  // Con noUncheckedIndexedAccess, TIPS[i] es "string | undefined": el fallback
  // final es defensivo por si TIPS quedara vacío alguna vez.
  const tip =
    avisoKey ?? TIPS[Math.floor(Math.random() * TIPS.length)] ?? TIPS[0] ?? "Escribí \"hola\" y dejate guiar paso a paso"
  const label = avisoKey ? "Importante" : "Tip"

  api.slots.register({
    order: 100,
    slots: {
      home_logo() {
        return <Art api={api} nueva={nueva} version={version} />
      },
      // El cuadro de texto es EL MISMO que arma OpenCode por defecto (mismo `ref`,
      // mismo slot `home_prompt_right`): lo único que cambia son los ejemplos que
      // muestra vacío. Los de fábrica ("Fix broken tests", "What is the tech stack
      // of this project?") están en inglés y hablan de otro oficio.
      home_prompt(_ctx, props) {
        return (
          <api.ui.Prompt
            ref={props.ref}
            right={<api.ui.Slot name="home_prompt_right" />}
            placeholders={{ normal: EJEMPLOS, shell: ["dir", "pio --version", "cd .."] }}
          />
        )
      },
      home_bottom() {
        return (
          <box flexDirection="column" alignItems="center" width="100%" flexShrink={0}>
            <TipLine api={api} tip={tip} label={label} />
            {pegar ? <TipLine api={api} tip={pegar} label="Teclas" pegado /> : null}
          </box>
        )
      },
    },
  })

  // El semáforo de la cuenta, aparte: si una versión no tiene estos slots, se
  // pierde el cuadradito y no el logo.
  if (semaforoCuenta) {
    try {
      api.slots.register({
        order: 100,
        slots: {
          home_prompt_right() {
            return <Cuadradito api={api} semaforo={semaforoCuenta} />
          },
          session_prompt_right() {
            return <Cuadradito api={api} semaforo={semaforoCuenta} />
          },
        },
      } as Parameters<TuiPluginApi["slots"]["register"]>[0])
    } catch {
      // sin cuadradito: la tool `cuenta` sigue contestando cómo está el vínculo
    }
  }

  // La leyenda del cartel del checklist, aparte: si una versión no tiene el slot
  // `app_bottom`, se pierde la leyenda y no el logo.
  try {
    api.slots.register({
      order: 100,
      slots: {
        app_bottom() {
          // Una condicion en el JSX y no `<Show>`: el compilador de Solid la vuelve
          // reactiva igual, y asi el plugin no importa solid-js (ver el comentario
          // de `hayVersionNueva` sobre solid-js en un plugin externo). La prueba de
          // la VM se hizo con `<Show>`: esta forma queda por verificar ahi.
          return (
            <>
              {leyendaDelCartel(api) ? (
                <box paddingLeft={2} paddingRight={2}>
                  <text fg={pick(api, "warning", FALLBACK_GOLD)} wrapMode="word" selectable={false}>
                    {leyendaDelCartel(api)}
                  </text>
                </box>
              ) : null}
            </>
          )
        },
      },
    } as Parameters<TuiPluginApi["slots"]["register"]>[0])
  } catch {
    // sin leyenda: el cartel igual aparece, y el bot ya avisó qué botón es cuál
  }
}

export default {
  id: "tecnia.logo",
  tui,
}
