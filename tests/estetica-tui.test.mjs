// ============================================================================
// La estética del TUI: lo que se dibuja tiene que EXISTIR en la consola del aula.
//
// De dónde sale este archivo. En una notebook real con Windows 10 el logo del
// splash salía hecho de signos de pregunta: el robot estaba dibujado con
// box-drawing de trazo grueso (┏ ━ ┓ ┃ ┗ ┛ ┻ ╻) y la viñeta del tip era ●. La
// captura mostraba un patrón exacto: se veía bien todo lo que está en las tablas
// OEM de Windows (CP437 y CP850: █ y · salían perfectos) y salía «?» todo lo
// que no. El comentario del plugin decía que esos caracteres "están en Consolas";
// nadie lo había mirado en una consola de verdad.
//
// Qué custodia:
//   1. que el plugin del logo, fuera de los comentarios, sólo use caracteres que
//      están en CP437 Y en CP850 (la consola argentina usa CP850);
//   2. que los mapas de píxeles del robot y de las letras estén bien formados
//      (si una fila queda más corta, el dibujo se corre y nadie se entera);
//   3. que el tema no referencie un color que no existe;
//   4. el aviso de las teclas de Windows y la conexión del semáforo de la cuenta
//      (tests 11 a 13; la lógica del semáforo está en semaforo-cuenta.test.mjs).
//
// El guardián se prueba a sí mismo (test 2): un chequeo que no puede fallar da
// falsa tranquilidad. Verificado además por mutación: devolviendo la viñeta ● al
// plugin, el test 1 se pone rojo.
//
// Lo que este archivo NO prueba: cómo se ve. Eso se miró corriendo OpenCode
// 1.18.18 con el plugin puesto, en Linux. En Windows no se probó.
// ============================================================================
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..")
const plugin = readFileSync(join(raiz, "opencode", "plugins", "tecnia-logo.tsx"), "utf8")
const tema = JSON.parse(readFileSync(join(raiz, "opencode", "themes", "tecnia-violet.json"), "utf8"))

// Caracteres no ASCII que están en CP437 Y en CP850 y que tiene sentido usar acá.
// La lista se calculó codificando cada uno en las dos tablas (Python,
// `ch.encode("cp437")` y `ch.encode("cp850")`); Node no trae esas tablas, por eso
// va escrita. Ojo con ▌ ▐: están en CP437 pero NO en CP850, por eso no figuran.
const SEGUROS = new Set([
  ..."áéíóúñÑüÜ¿¡",
  ..."·«»",
  ..."█▀▄░▒▓■",
  ..."─│┌┐└┘├┤┬┴┼",
  ..."═║╔╗╚╝╠╣╦╩╬",
])

// Saca los comentarios, que es donde se cuenta la historia con los caracteres
// viejos. Los `//` de una URL (https://...) no son comentario: el que abre un
// comentario no viene después de «:».
function sinComentarios(codigo) {
  return codigo.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")
}

function caracteresQueNoSalen(codigo) {
  const malos = new Set()
  for (const ch of sinComentarios(codigo)) {
    if (ch.codePointAt(0) > 0x7e && !SEGUROS.has(ch)) malos.add(ch)
  }
  return [...malos]
}

function describir(lista) {
  return lista.map((c) => `${c} (U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")})`).join(", ")
}

test("1. el plugin del logo sólo dibuja con caracteres que están en CP437 y CP850", () => {
  const malos = caracteresQueNoSalen(plugin)
  assert.deepEqual(malos, [], `en la consola de Windows estos salen como «?»: ${describir(malos)}`)
  // Lo mismo para lo que el plugin carga de su subcarpeta (el semáforo de la cuenta).
  for (const archivo of ["cuenta-semaforo.ts", "senal.ts"]) {
    const malosAca = caracteresQueNoSalen(readFileSync(join(raiz, "opencode", "plugins", "logo", archivo), "utf8"))
    assert.deepEqual(malosAca, [], `${archivo}: en la consola de Windows estos salen como «?»: ${describir(malosAca)}`)
  }
})

test("2. el guardián marca lo que tiene que marcar (y no lo que está en un comentario)", () => {
  // Los ocho del robot viejo y la viñeta vieja: todos tienen que saltar.
  for (const ch of "┏━┓┃┗┛┻╻●") {
    assert.deepEqual(caracteresQueNoSalen(`const x = "${ch}"`), [ch], `no marca ${describir([ch])}`)
  }
  // ▌ está en CP437 pero no en CP850: también salta.
  assert.deepEqual(caracteresQueNoSalen('const x = "▌"'), ["▌"])
  // En un comentario no molesta: ahí se cuenta la historia.
  assert.deepEqual(caracteresQueNoSalen("// antes era ┏━┓ y ●\nconst x = 1 /* ┃ */"), [])
  // Una URL no es un comentario: lo que viene después tiene que seguir mirándose.
  assert.deepEqual(caracteresQueNoSalen('const u = "https://x.ar"; const y = "●"'), ["●"])
  // Y los seguros pasan.
  assert.deepEqual(caracteresQueNoSalen('const x = "█▀▄■ · escribí ¿cómo?"'), [])
})

// Lee del fuente un arreglo de strings: `const NOMBRE = [ "..", ".." ]`.
function arreglo(nombre) {
  const m = plugin.match(new RegExp(`const ${nombre} = \\[([\\s\\S]*?)\\n\\]`))
  assert.ok(m, `no encuentro el arreglo ${nombre} en el plugin`)
  return [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1])
}

test("3. el robot es un mapa de píxeles bien formado", () => {
  const robot = arreglo("ROBOT_PX")
  assert.ok(robot.length >= 8, "el robot quedó sin filas")
  // Dos filas de píxeles hacen un renglón: con una cantidad impar, la última
  // fila se dibuja sola y el robot queda cortado por la mitad.
  assert.equal(robot.length % 2, 0, "el robot tiene una cantidad impar de filas de píxeles")
  const anchos = new Set(robot.map((f) => f.length))
  assert.equal(anchos.size, 1, `las filas del robot no miden lo mismo: ${[...anchos].join(", ")}`)
  for (const fila of robot) assert.match(fila, /^[.VHEMG]+$/, `tinta desconocida en «${fila}»`)
  // Las cinco partes del ícono están: baldosa, cabeza, ojos, boca y antena.
  for (const tinta of "VHEMG") assert.ok(robot.some((f) => f.includes(tinta)), `al robot le falta la tinta ${tinta}`)
  // El degradé de la baldosa tiene un color por fila: si se cuenta a mano y el
  // robot cambia de alto, las filas de más quedan sin color y nadie avisa.
  assert.match(plugin, /const FILAS_ROBOT = ROBOT_PX\.length\b/, "las filas del degradé no salen del alto del robot")
  // Simétrico: el del ícono lo es, y un píxel corrido se nota enseguida.
  for (const fila of robot) assert.equal(fila, [...fila].reverse().join(""), `fila no simétrica: «${fila}»`)
})

test("4. están todas las letras de TECNIA BOT, de 6 píxeles de alto y sin filas cortas", () => {
  const bloque = plugin.match(/const LETRAS: Record<string, string\[\]> = \{([\s\S]*?)\n\}/)
  assert.ok(bloque, "no encuentro LETRAS en el plugin")
  const letras = {}
  for (const m of bloque[1].matchAll(/^\s*([A-Z]): \[(.*)\],?$/gm)) {
    letras[m[1]] = [...m[2].matchAll(/"([^"]*)"/g)].map((x) => x[1])
  }
  for (const letra of new Set("TECNIABOT")) {
    const forma = letras[letra]
    assert.ok(forma, `falta la letra ${letra}`)
    assert.equal(forma.length, 6, `la letra ${letra} no tiene 6 filas`)
    assert.equal(new Set(forma.map((f) => f.length)).size, 1, `la letra ${letra} tiene filas de distinto ancho`)
    for (const fila of forma) assert.match(fila, /^[.#]+$/, `la letra ${letra} tiene algo que no es píxel: «${fila}»`)
  }
})

// Toda referencia del tema es un hex o el nombre de un color definido. OpenCode
// no avisa: un nombre mal escrito deja ese color en el de fábrica y listo.
function referenciasRotas(t) {
  const rotas = []
  for (const [clave, par] of Object.entries(t.theme)) {
    for (const modo of ["dark", "light"]) {
      const v = par[modo]
      if (typeof v !== "string") rotas.push(`${clave}.${modo}: falta`)
      else if (!/^#[0-9a-f]{6}$/i.test(v) && !(v in t.defs)) rotas.push(`${clave}.${modo}: ${v}`)
    }
  }
  return rotas
}

test("5. el tema no referencia colores que no existen, en oscuro ni en claro", () => {
  assert.deepEqual(referenciasRotas(tema), [])
  for (const [nombre, hex] of Object.entries(tema.defs)) {
    assert.match(hex, /^#[0-9a-f]{6}$/i, `el color ${nombre} no es un hex: ${hex}`)
  }
  // El guardián se prueba a sí mismo.
  const roto = { defs: { a: "#000000" }, theme: { x: { dark: "a", light: "noExiste" }, y: { dark: "#12345" } } }
  assert.deepEqual(referenciasRotas(roto), ["x.light: noExiste", "y.dark: #12345", "y.light: falta"])
})

test("6. el rojo queda para los errores: una variable de código no se pinta como error", () => {
  // Antes syntaxVariable usaba el mismo rojo que `error`: en un sketch de Arduino
  // cada nombre de variable parecía un aviso de que algo estaba mal.
  assert.notEqual(tema.theme.syntaxVariable.dark, tema.theme.error.dark)
  assert.notEqual(tema.theme.syntaxVariable.light, tema.theme.error.light)
})

test("7. los ejemplos del cuadro de texto están en castellano y el aviso de la key sigue completo", () => {
  const ejemplos = arreglo("EJEMPLOS")
  assert.ok(ejemplos.length >= 3, "quedaron menos de tres ejemplos")
  for (const e of ejemplos) {
    assert.doesNotMatch(e, /\b(fix|tests?|codebase|tech stack)\b/i, `ejemplo en inglés: «${e}»`)
  }
  // El rediseño no toca lo que el aviso dice: este producto lo usan menores.
  assert.match(plugin, /por tiempo\s+limitado/, "el aviso ya no dice que Big Pickle es por tiempo limitado")
  assert.match(plugin, /puede usarse para mejorar el modelo/, "el aviso ya no dice que el chat puede usarse")
  assert.match(plugin, /aistudio\.google\.com\/apikey/, "el aviso ya no dice dónde sacar la key")
})

// ── El vigilante de la fuente ───────────────────────────────────────────────
//
// En Windows, OpenCode lanza PowerShell para copiar, pegar y abrir el navegador,
// y ese PowerShell le cambia la fuente a la consola: los «?» volvían a mitad de
// sesión. El plugin devuelve la fuente llamando a kernel32. Probado en la VM
// win10 el 2026-11-27 con el mismo archivo, apagando y encendiendo el vigilante:
// apagado, un Ctrl+V deja la ventana en mapa de bits con «?»; encendido, queda
// en Consolas. Estos tests no pueden ver eso: custodian lo que se rompe en
// silencio desde Linux.
//
// Verificado por mutación: sacar el `void vigilarLaFuente()` → 8; sacar el corte
// por plataforma → 8; devolver la fuente aunque la ventana haya arrancado en mapa
// de bits → 9; lanzar powershell desde el plugin → 10.
const codigoPlugin = sinComentarios(plugin)

test("8. el vigilante se enciende, y sólo en Windows", () => {
  assert.match(codigoPlugin, /\n\s*void vigilarLaFuente\(\)\n/, "nadie enciende el vigilante")
  const cuerpo = codigoPlugin.slice(codigoPlugin.indexOf("async function vigilarLaFuente()"))
  assert.match(cuerpo.slice(0, 200), /if \(process\.platform !== "win32"\) return/, "el vigilante no corta fuera de Windows")
  // No se espera con await: si kernel32 tarda o falla, el splash se dibuja igual.
  assert.doesNotMatch(codigoPlugin, /await vigilarLaFuente\(\)/, "el arranque del TUI quedó esperando al vigilante")
  // Todo dentro de un try, y el reloj no impide cerrar OpenCode.
  assert.match(cuerpo, /try \{\s*const \{ dlopen \} = await import\("bun:ffi"\)/, "la carga de bun:ffi está fuera de un try")
  assert.match(cuerpo, /unref\?\.\(\)/, "el reloj del vigilante puede dejar a OpenCode sin cerrar")
})

test("9. el vigilante sólo devuelve lo que había: no le impone una fuente a nadie", () => {
  const cuerpo = codigoPlugin.slice(codigoPlugin.indexOf("async function vigilarLaFuente()"), codigoPlugin.indexOf("const tui: TuiPlugin"))
  // Si la ventana arrancó en mapa de bits, o no se pudo leer, no hay vigilante.
  const guarda = cuerpo.indexOf("if (!buena || !esTrueType(buena)) return")
  const reloj = cuerpo.indexOf("setInterval(")
  assert.ok(guarda > 0 && reloj > guarda, "el vigilante arranca aunque la ventana ya estuviera en mapa de bits")
  // Lo que se vuelve a poner es la fuente recordada, no una escrita a mano.
  assert.match(cuerpo, /SetCurrentConsoleFontEx\(salida, 0, buena\.slice\(\)\)/, "ya no se devuelve la fuente con que arrancó la ventana")
  assert.equal([...cuerpo.matchAll(/k\.SetCurrentConsoleFontEx\(/g)].length, 1, "hay más de un lugar que cambia la fuente")
  // Y sólo cuando la encuentra cambiada.
  assert.match(cuerpo, /if \(!ahora \|\| esTrueType\(ahora\)\) \{\s*fallidos = 0\s*return\s*\}/, "el vigilante toca la fuente aunque esté bien")
  // El assert mide el mundo, y no se insiste para siempre.
  assert.match(cuerpo, /const despues = leer\(\)/, "después de devolver la fuente no se vuelve a leer la ventana")
  assert.match(cuerpo, /if \(fallidos >= INTENTOS_SEGUIDOS\) clearInterval\(reloj\)/, "si la fuente no vuelve, el vigilante insiste para siempre")
  // La estructura mide lo que mide en wincon.h.
  assert.match(codigoPlugin, /const TAMANIO_FUENTE = 84\b/)
  assert.match(codigoPlugin, /const DESDE_FAMILIA = 12\b/)
  assert.match(codigoPlugin, /const BIT_TRUETYPE = 4\b/)
})

test("10. el plugin no lanza PowerShell: sería volver a romper lo que arregla", () => {
  assert.doesNotMatch(codigoPlugin, /powershell|pwsh|child_process|Bun\.spawn|\bspawn\(|\bexec\(/i, "el plugin lanza un proceso")
  // El guardián se prueba a sí mismo.
  assert.match('Bun.spawn(["powershell.exe"])', /powershell|pwsh|child_process|Bun\.spawn|\bspawn\(|\bexec\(/i)
  assert.match('import { exec } from "node:child_process"', /powershell|pwsh|child_process|Bun\.spawn|\bspawn\(|\bexec\(/i)
})

// ── El aviso de las teclas (sólo Windows) ───────────────────────────────────
//
// Salió de una prueba en la notebook del dueño: apretó Ctrl+V con un texto
// copiado, no pasó nada y pareció roto. En la consola de Windows el texto entra
// con Ctrl+Shift+V (Ctrl+V pega imágenes) y para copiar hay que apretar Ctrl+C.
//
// Verificado por mutación: mostrar el aviso en todas las plataformas → 11; sacar
// «Ctrl+Shift+V» del texto → 11; alargar el texto hasta que parta el renglón → 11;
// no dibujarlo en `home_bottom` → 11; dibujarlo en lugar del aviso de la key → 11.
test("11. el aviso de cómo pegar y copiar sale sólo en Windows, en un renglón, y no tapa el de la key", () => {
  const texto = codigoPlugin.match(/const AVISO_PEGAR = "([^"]*)"/)?.[1]
  assert.ok(texto, "no encuentro AVISO_PEGAR en el plugin")
  // Dice las tres teclas, y para qué es cada una.
  assert.match(texto, /Pegar texto: Ctrl\+Shift\+V/)
  assert.match(texto, /Ctrl\+V pega imágenes/)
  assert.match(texto, /Copiar: Ctrl\+C/)
  // Un solo renglón: el cuadro mide 75 y la pantalla de inicio tiene los renglones
  // contados. Medido en 1.18.18: con 75 entra, con 80 se parte en dos.
  const renglon = `■ Teclas  ${texto}`
  assert.ok(renglon.length <= 75, `el aviso mide ${renglon.length} y se parte en dos renglones`)

  // La decisión se ejecuta de verdad: el cuerpo de la función es JS liso.
  const cuerpo = codigoPlugin.match(/function avisoDePegar\(plataforma: string\): string \| null \{\n([\s\S]*?)\n\}/)?.[1]
  assert.ok(cuerpo, "no encuentro avisoDePegar en el plugin")
  const aviso = new Function("plataforma", "AVISO_PEGAR", cuerpo)
  assert.equal(aviso("win32", texto), texto)
  for (const otra of ["linux", "darwin", "freebsd", "", "Win32", "windows"]) {
    assert.equal(aviso(otra, texto), null, `el aviso de Windows sale en «${otra}»`)
  }
  assert.match(codigoPlugin, /const pegar = avisoDePegar\(process\.platform\)/, "el aviso no se decide con la plataforma real")

  // Se dibuja en la leyenda de la pantalla de inicio, DESPUÉS del aviso de siempre.
  const leyenda = codigoPlugin.slice(codigoPlugin.indexOf("home_bottom()"), codigoPlugin.indexOf("home_bottom()") + 500)
  const elDeSiempre = leyenda.indexOf("<TipLine api={api} tip={tip} label={label} />")
  const elDeTeclas = leyenda.indexOf('{pegar ? <TipLine api={api} tip={pegar} label="Teclas" pegado /> : null}')
  assert.ok(elDeSiempre > 0, "la leyenda ya no dibuja el aviso de la key / el tip")
  assert.ok(elDeTeclas > elDeSiempre, "el aviso de las teclas no se dibuja, o quedó antes que el de la key")
  // Que no se encimen cuando falta alto: sin esto, en una ventana de 26 renglones
  // el aviso de las teclas se escribía ARRIBA del tercer renglón del de la key.
  assert.match(leyenda, /<box flexDirection="column" alignItems="center" width="100%" flexShrink=\{0\}>/, "la leyenda puede encimarse")
  assert.match(codigoPlugin, /paddingTop=\{props\.pegado \? 0 : 1\} flexShrink=\{0\}>/, "un renglón de la leyenda puede encimarse con otro")
})

// ── El semáforo de la cuenta: lo que conecta el plugin ──────────────────────
//
// La decisión y la política se prueban de verdad en tests/semaforo-cuenta.test.mjs.
// Acá se custodia lo que se rompe en silencio en el .tsx, que bajo Node no se
// puede cargar: que el semáforo no pueda tirar abajo el logo ni frenar el
// arranque, y que el plugin no toque la sesión.
//
// Verificado por mutación: import estático de solid-js en el .tsx → 12; sacar el
// `try` de `encenderSemaforo` → 12; esperar el primer latido con `await` → 12;
// sacar el `unref` → 12; registrar los slots fuera del `try` → 13; borrar la
// sesión desde el plugin → 13.
const IMPORT_ESTATICO_PELIGROSO = /^import (?!type ).*from "(solid-js|\.\.?\/)[^"]*"/m

test("12. el semáforo no puede romper el logo ni frenar el arranque", () => {
  // Un import estático que falla tira abajo el archivo entero: solid-js (que lo
  // pone OpenCode) y los archivos vecinos se cargan con import() dentro de un try.
  assert.doesNotMatch(codigoPlugin, IMPORT_ESTATICO_PELIGROSO, "el plugin del logo depende de un import que puede fallar")
  // El guardián se prueba a sí mismo.
  assert.match('import { createSignal } from "solid-js"', IMPORT_ESTATICO_PELIGROSO)
  assert.match('import { crearVigia } from "./logo/cuenta-semaforo.ts"', IMPORT_ESTATICO_PELIGROSO)
  assert.match('import * as s from "../plataforma/sesion-local.ts"', IMPORT_ESTATICO_PELIGROSO)
  assert.doesNotMatch('import type { TuiPlugin } from "@opencode-ai/plugin/tui"', IMPORT_ESTATICO_PELIGROSO)
  assert.doesNotMatch('import { join } from "node:path"', IMPORT_ESTATICO_PELIGROSO)

  const desde = codigoPlugin.indexOf("async function encenderSemaforo(")
  const cuerpo = codigoPlugin.slice(desde, codigoPlugin.indexOf("function Cuadradito("))
  assert.ok(desde > 0 && cuerpo.length > 200, "no encuentro encenderSemaforo en el plugin")
  // Todo adentro de un try que termina en «no hay semáforo».
  assert.match(cuerpo, /^async function encenderSemaforo\(api: TuiPluginApi\): Promise<Semaforo \| null> \{\n  try \{\n/, "encenderSemaforo no arranca con un try")
  assert.match(cuerpo, /\n  \} catch \{\n    return null\n  \}\n\}\s*$/, "si el semáforo falla, no devuelve «no hay»")
  // Las cuatro cargas, y la señal primero: sin señal no se enciende nada.
  for (const archivo of ["./logo/senal.ts", "./logo/cuenta-semaforo.ts", "../plataforma/sesion-local.ts", "../plataforma/vinculo.ts", "../plataforma/cuenta.ts"]) {
    assert.ok(cuerpo.includes(`import("${archivo}")`), `el semáforo ya no carga ${archivo} con import()`)
  }
  assert.ok(cuerpo.indexOf("senal.crearSenal<Dibujo>(") < cuerpo.indexOf("logica.crearVigia("), "el vigía se arma antes de tener la señal")
  // El protocolo no se reescribe acá: se usa el de la carpeta plataforma.
  assert.match(cuerpo, /sesionLocal\.leerSesionGuardada\(carpeta\)/)
  assert.match(cuerpo, /vinculo\.leerSesion\(\{/)
  assert.match(cuerpo, /cuenta\.direccionSegura\b/)
  // La consulta a la plataforma no se espera, y el reloj no retiene el proceso.
  assert.match(cuerpo, /\n    void vigia\.latido\(\)\n/, "nadie da el primer latido")
  assert.doesNotMatch(cuerpo, /await vigia\.latido\(\)/, "el arranque del TUI quedó esperando a la plataforma")
  assert.match(cuerpo, /const reloj = setInterval\(/)
  assert.match(cuerpo, /\(reloj as \{ unref\?: \(\) => void \}\)\.unref\?\.\(\)/, "el reloj del semáforo puede dejar a OpenCode sin cerrar")
  assert.match(cuerpo, /onDispose\?\.\(\(\) => clearInterval\(reloj\)\)/, "el reloj no se apaga con el plugin")
  // Tope de espera propio, y no más largo que el de la tool (10 s).
  assert.match(cuerpo, /esperaMs: ESPERA_CONSULTA_MS/)
  const espera = Number(codigoPlugin.match(/const ESPERA_CONSULTA_MS = ([0-9_]+)\n/)?.[1]?.replaceAll("_", ""))
  assert.ok(espera >= 1000 && espera <= 10_000, `tope de espera raro: ${espera}`)
  // Al disco se mira seguido (es barato), pero no tanto como para notarse.
  const latido = Number(codigoPlugin.match(/const LATIDO_MS = ([0-9_]+)\n/)?.[1]?.replaceAll("_", ""))
  assert.ok(latido >= 1000 && latido <= 5000, `latido raro: ${latido}`)

  // La señal de solid-js vive sola en su archivo, y la lógica no importa nada.
  const senal = sinComentarios(readFileSync(join(raiz, "opencode", "plugins", "logo", "senal.ts"), "utf8"))
  assert.match(senal, /^import \{ createSignal as deSolid \} from "solid-js"$/m)
  // Se mira el archivo crudo, sin sacarle los comentarios: `sinComentarios` no
  // entiende el código, y un «/*» escrito adentro de un comentario de renglón
  // (pasó: «plugins/*.ts») le hacía saltear todo hasta el próximo «*/». Con eso
  // este chequeo no veía un import puesto ahí (lo encontró la mutación).
  const PURA = /^\s*import\s|^\s*export\s.*\sfrom\s|\bimport\(|\brequire\(/m
  const logicaCruda = readFileSync(join(raiz, "opencode", "plugins", "logo", "cuenta-semaforo.ts"), "utf8")
  assert.doesNotMatch(logicaCruda, PURA, "la lógica del semáforo dejó de ser pura")
  assert.match('import { join } from "node:path"', PURA)
  assert.match('  const m = await import("../plataforma/api.ts")', PURA)
  assert.match('export { x } from "./otro.ts"', PURA)
  // Y ninguno de los archivos del plugin esconde un «/*» fuera de un comentario
  // de bloque de verdad: dejaría ciego al test 1 en ese tramo.
  const abreBloqueEscondido = (codigo) => codigo.split("\n").filter((l) => /\/\*/.test(l) && !/^\s*\/\*/.test(l))
  for (const [nombre, codigo] of [["tecnia-logo.tsx", plugin], ["cuenta-semaforo.ts", logicaCruda], ["senal.ts", readFileSync(join(raiz, "opencode", "plugins", "logo", "senal.ts"), "utf8")]]) {
    assert.deepEqual(abreBloqueEscondido(codigo), [], `${nombre}: un «/*» a mitad de renglón deja ciego al guardián de caracteres`)
  }
  assert.deepEqual(abreBloqueEscondido("// levanta `plugins/*.ts`\nconst x = 1 /* nota */\n/** doc */"), ["// levanta `plugins/*.ts`", "const x = 1 /* nota */"])
})

test("13. el semáforo se dibuja en inicio y en la charla, aparte del logo, y el plugin no toca la sesión", () => {
  const desde = codigoPlugin.indexOf("if (semaforoCuenta) {")
  assert.ok(desde > 0, "nadie dibuja el semáforo")
  const bloque = codigoPlugin.slice(desde, codigoPlugin.indexOf("app_bottom()"))
  // Registro aparte y dentro de un try: si esa versión no tiene los slots, se
  // pierde el cuadradito y no el logo.
  assert.match(bloque, /^if \(semaforoCuenta\) \{\n    try \{\n      api\.slots\.register\(\{/, "el registro del semáforo no está dentro de un try")
  assert.match(bloque, /home_prompt_right\(\) \{\s*return <Cuadradito api=\{api\} semaforo=\{semaforoCuenta\} \/>/)
  assert.match(bloque, /session_prompt_right\(\) \{\s*return <Cuadradito api=\{api\} semaforo=\{semaforoCuenta\} \/>/)
  // El cuadro de texto de inicio sigue pasando el slot de la derecha: sin eso el
  // cuadradito no tiene dónde dibujarse en la pantalla de inicio.
  assert.match(codigoPlugin, /right=\{<api\.ui\.Slot name="home_prompt_right" \/>\}/)
  // El logo se registra antes y por separado.
  assert.ok(codigoPlugin.indexOf("home_logo()") < desde, "el semáforo quedó registrado antes que el logo")

  // El cuadradito es ■ (está en CP437 y CP850), en un renglón, y el color sale
  // de lo que decidió la lógica.
  const dibujo = codigoPlugin.slice(codigoPlugin.indexOf("function Cuadradito("), codigoPlugin.indexOf("const tui: TuiPlugin"))
  assert.match(dibujo, /wrapMode="none"/)
  assert.match(dibujo, /<span style=\{\{ fg: tinta\(props\.semaforo\.dibujo\(\)\.color\) \}\}>\{"■ "\}<\/span>/)
  assert.match(dibujo, /color === "verde"\s*\? pick\(api, "success", FALLBACK_VERDE\)/)
  assert.match(dibujo, /color === "amarillo"\s*\? pick\(api, "warning", FALLBACK_GOLD\)/)
  assert.match(dibujo, /props\.semaforo\.angosto\(\) \? "" : props\.semaforo\.dibujo\(\)\.texto/)

  // Vincular y cerrar es cosa de la tool: el plugin sólo mira.
  const ESCRIBE = /guardarSesionLocal|borrarSesionGuardada|cerrarSesion|canjearVinculo|writeFileSync|unlinkSync|rmSync|renameSync/
  assert.doesNotMatch(codigoPlugin, ESCRIBE, "el plugin del logo escribe o borra algo")
  // El guardián se prueba a sí mismo.
  assert.match("sesionLocal.borrarSesionGuardada(carpeta)", ESCRIBE)
  assert.match('writeFileSync(ruta, "x")', ESCRIBE)
})

// ── Lo que encontró la auditoría independiente del 2026-11-30 ─────────────────────────────────

test("14. el pedido del semáforo a la plataforma no sigue redirecciones", () => {
  // Con un 307 a otro origen el cuadradito quedaba en verde con el nombre que mandara ESE
  // servidor. Esta prueba es de texto (el plugin no se puede importar en Node: es JSX): cuida
  // que nadie saque la opción, no que `fetch` la respete.
  const pedidos = [...codigoPlugin.matchAll(/\bfetch\(([^)]*)\)/g)].map((m) => m[1])
  // El otro `fetch` del plugin es el chequeo de versión (a GitHub, sin token): ese no cuenta.
  const delSemaforo = pedidos.filter((p) => p.startsWith("url,"))
  assert.equal(delSemaforo.length, 1, `esperaba UN pedido del semáforo, encontré: ${JSON.stringify(pedidos)}`)
  assert.match(delSemaforo[0], /redirect: "error"/)
})

test("15. encender el semáforo tiene tope: un import colgado no frena el arranque", async () => {
  // El arranque espera `encenderSemaforo`. En Windows no se pudo probar si los imports de
  // archivos vecinos resuelven desde el hilo de la pantalla: si se cuelgan, sin tope Tecnia Bot
  // no arranca. Primero, que el arranque lo use:
  assert.match(codigoPlugin, /await Promise\.all\(\[hayVersionNueva\(\), conTope\(encenderSemaforo\(api\), TOPE_ENCENDIDO_MS\)\]\)/)
  const tope = /const TOPE_ENCENDIDO_MS = ([\d_]+)\n/.exec(plugin)
  assert.ok(tope, "no encuentro TOPE_ENCENDIDO_MS")
  assert.ok(Number(tope[1].replaceAll("_", "")) <= 3000, "un tope de más de 3 s ya es un arranque lento")
  // Después, que `conTope` haga lo que dice. Se saca del plugin TAL CUAL está escrita y se
  // ejecuta: no es una copia.
  const fuente = /\nfunction conTope<T>\([\s\S]*?\n}\n/.exec(plugin)
  assert.ok(fuente, "no encuentro la función conTope en el plugin")
  const { mkdtempSync, writeFileSync } = await import("node:fs")
  const { tmpdir } = await import("node:os")
  const archivo = join(mkdtempSync(join(tmpdir(), "tecnia-tope-")), "tope.ts")
  writeFileSync(archivo, `export ${fuente[0].trimStart()}`)
  const { conTope } = await import(archivo)
  assert.equal(await conTope(Promise.resolve("listo"), 1000), "listo", "lo que termina a tiempo se devuelve")
  assert.equal(await conTope(Promise.reject(new Error("no")), 1000), null, "lo que falla da null, no rechaza")
  const antes = Date.now()
  assert.equal(await conTope(new Promise(() => {}), 60), null, "lo que no termina nunca da null al llegar el tope")
  const tardo = Date.now() - antes
  assert.ok(tardo >= 50 && tardo < 1000, `tardó ${tardo} ms`)
})
