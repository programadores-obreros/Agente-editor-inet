// `platformio` `flash`/`both` NO cargan si el espacio de trabajo tiene un proyecto físico.
//
// POR QUÉ EXISTE ESTE ARCHIVO. Sesión de placa del 2026-12-06, en el 0.7.0.1 (evidencia de
// sólo lectura en `~/tecnia-bot-docs/catalogo-30/evidencia-sesion-1/`). El espacio tenía un
// proyecto físico — `.tecnia-vista-fisica/activo.json`, revisión 57, pulsador + servo — y el
// modelo NO usó `programa` con `accion: "cargar"`. Leyó el `platformio.ini` y el `src/main.cpp`
// de la RAÍZ del espacio, del 24/11:
//
//   opencode.log:6395  2026-12-06T19:31:14.529Z ... permission=read pattern="...\Tecnia Bot\platformio.ini"
//   opencode.log:6396  2026-12-06T19:31:14.531Z ... permission=read pattern="...\Tecnia Bot\src\main.cpp"
//
// y los cargó con la tool vieja; el cartel de la tool `platformio` (el patrón «cambio …»)
// aparece un minuto después:
//
//   opencode.log:6414  2026-12-06T19:32:18.976Z ... permission="¿Revisaste el circuito? ..." pattern="cambio d195e0"
//
// El prompt (`opencode/agent/tecnia-bot.md`, regla 7) dice «nunca `platformio` `flash`/`both`»
// y el modelo lo desobedeció: la tool no lo impedía. Quedó un «cargado» sin revisión: no se
// sabe qué programa hay en la placa, el banco (`.banco.json`) siguió diciendo revisión 51, y la
// prueba no validó el código generado. Un OK falso.
//
// Lo que se mide acá es el mundo, no el texto: que no se lance NINGÚN proceso (ni la carga ni la
// compilación de `both`), y que el banco quede idéntico byte a byte. El texto del rechazo se
// mira aparte.
//
// Mutaciones verificadas en la primera versión (todas rojas): sacar la guarda; mirar otra ruta
// (otro nombre de archivo); aplicar la guarda sólo a `flash`.
//
// LA PRIMERA VERSIÓN DE LA GUARDA ERA UNA REGRESIÓN (auditoría de la sesión par, 2026-12-06).
// Miraba también la carpeta de la SESIÓN, que en el Tecnia Bot instalado es siempre
// `Documents\Tecnia Bot`. El prompt sigue mandando los proyectos INET, las láminas y los
// sketches a `platformio` `flash` con `project_path` a su subcarpeta: con usar `proyecto-fisico`
// una vez (aunque después se vaciara), el docente no podía cargar NUNCA MÁS un proyecto INET, y
// el texto le decía «abrí Tecnia Bot en otra carpeta», cosa que el acceso directo no permite. Y
// un test de esa versión («subcarpeta con project_path y proyecto en la sesión: se niega») fijaba
// justo esa regresión como si fuera lo correcto. Ahora:
//   - frena sólo si la carpeta que se CARGA tiene un `activo.json` con piezas (o ilegible);
//   - vacío o sin piezas no frena;
//   - si se carga de verdad y hay un `.banco.json` con `ultimaCarga` en la carpeta de la sesión
//     o en la que se carga, esa anotación se borra: la placa ya tiene otra cosa. También si la
//     carga falló, porque pudo dejar la placa a medio grabar. Y lo que dice la carga no cambia.
//
// Mutaciones de esta versión (todas tienen que dar rojo): volver a mirar `ctx.directory` en la
// guarda; frenar con `activo.json` vacío o sin piezas; no invalidar el banco.

import { test, before, after, beforeEach } from "node:test"
import assert from "node:assert/strict"
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import os from "node:os"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const OUT = join(os.tmpdir(), "tecniabot-platformio-proyecto-fisico-test")
const HOME_FALSO = join(OUT, "home")
const HOME_ORIGINAL = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME }

// ── Bun falso: cada argv lanzado queda en `spawns` ───────────────────────────
let spawns = []
// Si es `true`, la carga (`upload`) termina con error, como un esptool que se corta a mitad.
let cargaFalla = false
const CH340 = { port: "/dev/ttyUSB0", hwid: "USB VID:PID=1A86:7523 LOCATION=1-1", description: "USB2.0-Serial" }

function guion(cmd) {
  const s = cmd.join(" ")
  if (s.includes("--version")) return { stdout: "PlatformIO Core, version 6.1.15\n" }
  if (s.includes("device list")) return { stdout: JSON.stringify([CH340]) }
  if (cargaFalla && s.includes("upload")) return { code: 1, stderr: "A fatal error occurred: Failed to write to target RAM\n" }
  return { code: 0 }
}

globalThis.Bun = {
  which: () => null,
  spawn(cmd) {
    spawns.push(cmd.join(" "))
    const r = guion(cmd)
    return { stdout: r.stdout ?? "", stderr: r.stderr ?? "", exited: Promise.resolve(r.code ?? 0), unref() {}, kill() {} }
  },
}

// El `activo.json` de la sesión (revisión 57), tal cual en lo que importa.
const ACTIVO_57 = JSON.stringify({
  catalogoVersion: "2.4.0",
  componentes: [
    { id: "cmp-91", pines: { senal: "GPIO18" }, propiedades: {}, tipo: "pulsador" },
    { id: "cmp-93", pines: { senal: "GPIO19" }, propiedades: { posicionDeReposo: 0, posicionDeTrabajo: 90 }, tipo: "servo-sg90" },
  ],
  comportamientos: [],
  conexiones: [],
  id: "activo",
  placa: "esp32-devkit-v1",
  revision: 57,
  schemaVersion: "1.0.0",
})

// Un banco que dice revisión 51, como el de la sesión.
const BANCO_51 =
  JSON.stringify(
    {
      ultimaCarga: { revision: 51, sha256Conjunto: "a".repeat(64), fechaUtc: "2026-12-05T21:10:00.000Z", origen: "programa" },
    },
    null,
    2,
  ) + "\n"

const INI = "[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\n"

let mod
let n = 0

/** Un espacio de trabajo nuevo, con el `platformio.ini` suelto en la raíz como en la sesión. */
function espacio({ activo, banco = BANCO_51 } = {}) {
  const dir = join(OUT, `espacio-${++n}`)
  mkdirSync(join(dir, "src"), { recursive: true })
  writeFileSync(join(dir, "platformio.ini"), INI)
  writeFileSync(join(dir, "src", "main.cpp"), "void setup(){}\nvoid loop(){}\n")
  if (activo !== undefined) {
    mkdirSync(join(dir, ".tecnia-vista-fisica"), { recursive: true })
    writeFileSync(join(dir, ".tecnia-vista-fisica", "activo.json"), activo)
    if (banco !== null) writeFileSync(join(dir, ".tecnia-vista-fisica", ".banco.json"), banco)
  }
  return dir
}

const ctxEn = (directory) => ({ directory, abort: new AbortController().signal, agent: "tecnia-bot" })
const bancoDe = (dir) => readFileSync(join(dir, ".tecnia-vista-fisica", ".banco.json"))

before(async () => {
  if (existsSync(OUT)) rmSync(OUT, { recursive: true })
  mkdirSync(HOME_FALSO, { recursive: true })
  process.env.HOME = HOME_FALSO
  process.env.USERPROFILE = HOME_FALSO
  process.env.XDG_CONFIG_HOME = join(HOME_FALSO, ".config")
  writeFileSync(
    join(OUT, "mock-plugin.ts"),
    "const chain=new Proxy(function(){return chain},{get:()=>chain,apply:()=>chain});export const tool=(c)=>c;tool.schema=chain;",
  )
  const src = readFileSync(join(REPO, "opencode/tool/platformio.ts"), "utf8")
    .replace('/// <reference path="../env.d.ts" />', "")
    .replace('import { tool } from "@opencode-ai/plugin"', 'import { tool } from "./mock-plugin.ts"')
    .replaceAll('from "../carga/', `from "${pathToFileURL(join(REPO, "opencode/carga")).href}/`)
  writeFileSync(join(OUT, "platformio.ts"), src)
  mod = await import(join(OUT, "platformio.ts"))
})

beforeEach(() => {
  spawns = []
  cargaFalla = false
})

/** Una subcarpeta con un proyecto INET (su platformio.ini y su main.cpp), como la arma el prompt. */
function subcarpetaInet(dir) {
  const sub = join(dir, "inet-semaforo")
  mkdirSync(join(sub, "src"), { recursive: true })
  writeFileSync(join(sub, "platformio.ini"), INI)
  writeFileSync(join(sub, "src", "main.cpp"), "void setup(){}\nvoid loop(){}\n")
  return sub
}
const bancoLeido = (dir) => JSON.parse(bancoDe(dir).toString("utf8"))
const lanzoLaCarga = () => spawns.some((s) => s.includes("upload"))

after(() => {
  process.env.HOME = HOME_ORIGINAL.HOME
  process.env.USERPROFILE = HOME_ORIGINAL.USERPROFILE
  if (HOME_ORIGINAL.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME
  else process.env.XDG_CONFIG_HOME = HOME_ORIGINAL.XDG_CONFIG_HOME
})

test("flash con proyecto físico (rev 57) y banco en 51: se niega, NO lanza nada y el banco queda igual byte a byte", async () => {
  const dir = espacio({ activo: ACTIVO_57 })
  const antes = bancoDe(dir)
  const r = await mod.default.execute({ action: "flash" }, ctxEn(dir))
  assert.match(r, /^NO SE CARGÓ — esta carpeta tiene un proyecto físico con piezas/)
  assert.match(r, /tool `programa` \(`accion: "cargar"`\)/)
  assert.match(r, /proyecto INET o un sketch suelto se carga desde su subcarpeta/)
  assert.match(r, /`project_path`/)
  assert.doesNotMatch(r, /otra carpeta/, "vuelve a mandar a abrir Tecnia Bot en otra carpeta: el acceso directo no lo permite")
  assert.deepEqual(spawns, [], `se lanzó algo: ${spawns.join(" | ")}`)
  assert.ok(bancoDe(dir).equals(antes), "el banco cambió")
  assert.equal(existsSync(join(dir, ".pio", "tecnia", "ultima-carga.json")), false, "quedó anotada una carga")
})

test("both con proyecto físico: lo mismo — ni compila ni carga, y el banco queda igual", async () => {
  const dir = espacio({ activo: ACTIVO_57 })
  const antes = bancoDe(dir)
  const r = await mod.default.execute({ action: "both" }, ctxEn(dir))
  assert.match(r, /^NO SE CARGÓ — esta carpeta tiene un proyecto físico con piezas/)
  assert.deepEqual(spawns, [], `se lanzó algo: ${spawns.join(" | ")}`)
  assert.ok(bancoDe(dir).equals(antes), "el banco cambió")
  assert.equal(existsSync(join(dir, ".pio", "tecnia", "ultima-carga.json")), false, "quedó anotada una carga")
})

// La regresión de la auditoría: la raíz de la sesión tiene un proyecto físico con piezas y el
// docente carga un proyecto INET desde su subcarpeta. Tiene que cargar.
test("proyecto INET en una subcarpeta (project_path) con el proyecto físico con piezas en la raíz: CARGA", async () => {
  const dir = espacio({ activo: ACTIVO_57 })
  subcarpetaInet(dir)
  const r = await mod.default.execute({ action: "flash", project_path: "inet-semaforo" }, ctxEn(dir))
  assert.match(r, /^Codigo cargado exitosamente en \/dev\/ttyUSB0/)
  assert.ok(lanzoLaCarga(), "no lanzó la carga")
})

test("lo mismo con both: compila y carga la subcarpeta", async () => {
  const dir = espacio({ activo: ACTIVO_57 })
  subcarpetaInet(dir)
  const r = await mod.default.execute({ action: "both", project_path: "inet-semaforo" }, ctxEn(dir))
  assert.match(r, /^Compilacion y carga exitosa en \/dev\/ttyUSB0/)
  assert.ok(lanzoLaCarga(), "no lanzó la carga")
})

test("carga por platformio con el banco de la raíz en revisión 51: el banco deja de decir qué hay en la placa", async () => {
  const dir = espacio({
    activo: ACTIVO_57,
    banco: JSON.stringify({
      placaFisica: "b".repeat(16),
      ultimaCompilacion: { revision: 51, catalogoHash: "c".repeat(16), fuentesSha256: "d".repeat(64), sha256Conjunto: "a".repeat(64), fechaUtc: "2026-12-05T21:09:00.000Z" },
      ultimaCarga: { revision: 51, sha256Conjunto: "a".repeat(64), fechaUtc: "2026-12-05T21:10:00.000Z", origen: "programa" },
    }),
  })
  subcarpetaInet(dir)
  const r = await mod.default.execute({ action: "flash", project_path: "inet-semaforo" }, ctxEn(dir))
  // Lo que dice la carga no cambia: el aviso del banco va aparte, al final.
  assert.match(r, /^Codigo cargado exitosamente en \/dev\/ttyUSB0/)
  assert.match(r, /\n\nAparte: el proyecto físico de .* esa anotación se borró/s)
  const b = bancoLeido(dir)
  assert.equal(b.ultimaCarga, undefined, "el banco sigue diciendo una revisión que ya no está en la placa")
  assert.equal(b.placaFisica, undefined)
  assert.equal(b.ultimoIntento?.codigo, "CARGA_POR_PLATFORMIO")
  assert.equal(b.ultimaCompilacion?.revision, 51, "se borró de más: lo compilado sigue siendo cierto")
})

test("carga por platformio que FALLA a mitad: el banco también se invalida, y el resultado sigue siendo de falla", async () => {
  for (const action of ["flash", "both"]) {
    spawns = []
    cargaFalla = true
    const dir = espacio({ activo: ACTIVO_57 })
    subcarpetaInet(dir)
    const r = await mod.default.execute({ action, project_path: "inet-semaforo" }, ctxEn(dir))
    assert.ok(lanzoLaCarga(), `${action}: no lanzó la carga`)
    assert.match(r, action === "flash" ? /^Error al cargar el codigo/ : /^La compilacion fue bien pero hubo un error al cargar/)
    assert.doesNotMatch(r, /exitos/, `${action}: una carga fallida no puede sonar a éxito`)
    assert.match(r, /\n\nAparte: el proyecto físico de .* esa anotación se borró/s)
    assert.equal(bancoLeido(dir).ultimaCarga, undefined, `${action}: el banco sigue diciendo la revisión 51`)
  }
})

test("carga desde la raíz vacía, con banco: carga, y el banco de la raíz también se invalida", async () => {
  const dir = espacio({ activo: "" })
  const r = await mod.default.execute({ action: "flash" }, ctxEn(dir))
  assert.match(r, /^Codigo cargado exitosamente/)
  assert.equal(bancoLeido(dir).ultimaCarga, undefined)
})

test("banco sin carga anotada: no se toca (byte a byte) y no se avisa nada", async () => {
  const sinCarga = JSON.stringify({ ultimoIntento: { fechaUtc: "2026-12-05T21:10:00.000Z", codigo: "CARGA_FALLIDA" } })
  const dir = espacio({ activo: ACTIVO_57, banco: sinCarga })
  subcarpetaInet(dir)
  const r = await mod.default.execute({ action: "flash", project_path: "inet-semaforo" }, ctxEn(dir))
  assert.match(r, /^Codigo cargado exitosamente/)
  assert.doesNotMatch(r, /Aparte:/)
  assert.equal(bancoDe(dir).toString("utf8"), sinCarga)
})

test("proyecto físico en la carpeta pedida (project_path) aunque la sesión esté limpia: también se niega", async () => {
  const sesion = espacio()
  const conProyecto = espacio({ activo: ACTIVO_57 })
  const r = await mod.default.execute({ action: "both", project_path: conProyecto }, ctxEn(sesion))
  assert.match(r, /^NO SE CARGÓ/)
  assert.deepEqual(spawns, [])
})

// Antes esto frenaba (y era parte de la regresión: un proyecto vaciado bloqueaba la raíz para
// siempre). Sin piezas no hay nada que `programa` pueda cargar.
test("activo.json vacío (0 bytes) o sin piezas en la raíz: carga", async () => {
  for (const activo of ["", JSON.stringify({ id: "activo", revision: 1, componentes: [] }), JSON.stringify({ id: "activo", revision: 1 })]) {
    spawns = []
    const dir = espacio({ activo })
    const r = await mod.default.execute({ action: "flash" }, ctxEn(dir))
    assert.match(r, /^Codigo cargado exitosamente/, `con ${JSON.stringify(activo)}: ${r.slice(0, 120)}`)
    assert.ok(lanzoLaCarga(), `con ${JSON.stringify(activo)}: no lanzó la carga`)
  }
})

// Ilegible: no se puede saber si tiene piezas, así que se falla cerrado. El camino legítimo (una
// subcarpeta con project_path) sigue abierto, así que no le cierra ninguna puerta al docente.
test("activo.json ilegible en la carpeta que se carga: se niega y dice que no se pudo leer", async () => {
  for (const activo of ["{ esto no es json", "[]", "42"]) {
    spawns = []
    const dir = espacio({ activo })
    const antes = bancoDe(dir)
    const r = await mod.default.execute({ action: "flash" }, ctxEn(dir))
    assert.match(r, /^NO SE CARGÓ — esta carpeta tiene un proyecto físico cuyo archivo no se pudo leer/, `con ${JSON.stringify(activo)}`)
    assert.deepEqual(spawns, [])
    assert.ok(bancoDe(dir).equals(antes))
  }
  // Contrapeso: con piezas no dice que no se pudo leer.
  const lleno = await mod.default.execute({ action: "flash" }, ctxEn(espacio({ activo: ACTIVO_57 })))
  assert.doesNotMatch(lleno, /no se pudo leer/)
})

test("compile con proyecto físico: sigue compilando (no toca la placa)", async () => {
  const dir = espacio({ activo: ACTIVO_57 })
  const antes = bancoDe(dir)
  const r = await mod.default.execute({ action: "compile" }, ctxEn(dir))
  assert.match(r, /Compilacion exitosa/)
  assert.ok(spawns.some((s) => s.endsWith(" run")), "no compiló")
  assert.ok(bancoDe(dir).equals(antes))
})

test("sin activo.json, flash carga como siempre (contrapeso: la guarda no frena lo que no debe)", async () => {
  const dir = espacio()
  const r = await mod.default.execute({ action: "flash" }, ctxEn(dir))
  assert.match(r, /Codigo cargado exitosamente en \/dev\/ttyUSB0/)
  assert.ok(spawns.some((s) => s.includes("--target upload")), "no lanzó la carga")
})

test("la ruta que mira la guarda es la misma que usan proyecto-fisico y programa", async () => {
  const u = await import(pathToFileURL(join(REPO, "opencode/vista-fisica/ubicacion-proyecto.ts")).href)
  assert.equal(join("X", ...mod.RUTA_PROYECTO_FISICO), join(u.directorioDeDatos("X"), `${u.ID_PROYECTO_DEFAULT}.json`))
})
