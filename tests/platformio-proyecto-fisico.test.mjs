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
// Mutaciones verificadas (todas rojas): sacar la guarda; mirar otra ruta (otro nombre de
// archivo, o sólo `cwd` sin la carpeta de la sesión); aplicar la guarda sólo a `flash`.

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
const CH340 = { port: "/dev/ttyUSB0", hwid: "USB VID:PID=1A86:7523 LOCATION=1-1", description: "USB2.0-Serial" }

function guion(cmd) {
  const s = cmd.join(" ")
  if (s.includes("--version")) return { stdout: "PlatformIO Core, version 6.1.15\n" }
  if (s.includes("device list")) return { stdout: JSON.stringify([CH340]) }
  return { code: 0 }
}

globalThis.Bun = {
  which: () => null,
  spawn(cmd) {
    spawns.push(cmd.join(" "))
    const r = guion(cmd)
    return { stdout: r.stdout ?? "", stderr: "", exited: Promise.resolve(r.code ?? 0), unref() {}, kill() {} }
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
})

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
  assert.match(r, /^NO SE CARGÓ — este espacio tiene un proyecto físico/)
  assert.match(r, /tool `programa` \(`accion: "cargar"`\)/)
  assert.deepEqual(spawns, [], `se lanzó algo: ${spawns.join(" | ")}`)
  assert.ok(bancoDe(dir).equals(antes), "el banco cambió")
  assert.equal(existsSync(join(dir, ".pio", "tecnia", "ultima-carga.json")), false, "quedó anotada una carga")
})

test("both con proyecto físico: lo mismo — ni compila ni carga, y el banco queda igual", async () => {
  const dir = espacio({ activo: ACTIVO_57 })
  const antes = bancoDe(dir)
  const r = await mod.default.execute({ action: "both" }, ctxEn(dir))
  assert.match(r, /^NO SE CARGÓ — este espacio tiene un proyecto físico/)
  assert.deepEqual(spawns, [], `se lanzó algo: ${spawns.join(" | ")}`)
  assert.ok(bancoDe(dir).equals(antes), "el banco cambió")
  assert.equal(existsSync(join(dir, ".pio", "tecnia", "ultima-carga.json")), false, "quedó anotada una carga")
})

test("con el platformio.ini en una subcarpeta (project_path) y el proyecto físico en la sesión: también se niega", async () => {
  const dir = espacio({ activo: ACTIVO_57 })
  const sub = join(dir, "otro")
  mkdirSync(sub)
  writeFileSync(join(sub, "platformio.ini"), INI)
  const r = await mod.default.execute({ action: "flash", project_path: "otro" }, ctxEn(dir))
  assert.match(r, /^NO SE CARGÓ/)
  assert.equal(spawns.some((s) => s.includes("--target upload")), false)
})

test("proyecto físico en la carpeta pedida (project_path) aunque la sesión esté limpia: también se niega", async () => {
  const sesion = espacio()
  const conProyecto = espacio({ activo: ACTIVO_57 })
  const r = await mod.default.execute({ action: "both", project_path: conProyecto }, ctxEn(sesion))
  assert.match(r, /^NO SE CARGÓ/)
  assert.deepEqual(spawns, [])
})

test("activo.json vacío (proyecto recién empezado, o archivo de 0 bytes): se niega igual y lo dice", async () => {
  for (const activo of ["", JSON.stringify({ id: "activo", revision: 1, componentes: [] })]) {
    spawns = []
    const dir = espacio({ activo })
    const r = await mod.default.execute({ action: "flash" }, ctxEn(dir))
    assert.match(r, /^NO SE CARGÓ/, `con ${JSON.stringify(activo)}`)
    assert.match(r, /todavía no tiene piezas/)
    assert.deepEqual(spawns, [])
  }
  // Contrapeso: con piezas no dice que está vacío.
  const lleno = await mod.default.execute({ action: "flash" }, ctxEn(espacio({ activo: ACTIVO_57 })))
  assert.doesNotMatch(lleno, /todavía no tiene piezas/)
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
