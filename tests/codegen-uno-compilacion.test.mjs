// Corte U-2 — compilación REAL para el Arduino UNO por el camino del agente (opt-in, igual que
// `codegen-s1b-compilacion.test.mjs` para el ESP32: OD-CG-3 = A).
//
// POR QUÉ EXISTE. Hasta U-2 ningún test compilaba para `arduino-uno`: los cuatro de compilación
// afirman el environment del ESP32. El UNO no podía llegar a `pio run` porque el generador lo
// rechazaba antes (sin revisión eléctrica). Con la placa revisada, el camino entero existe y hay
// que poder probarlo: que lo que sale del generador es C++ válido para AVR.
//
// Sólo corre con `TECNIA_CODEGEN_PIO=1` (necesita PlatformIO y la plataforma `atmelavr@5.2.0`
// instalados). Sin la variable se saltea: en la suite normal NO prueba nada, y no hay que leer
// un «verde» de la suite como «compila para UNO».
//
//   tool proyecto-fisico (aplicar) → IR del Engine → tool programa (compilar) →
//   generarPrograma (anexo REAL, sin revisiones de prueba) → carpeta derivada →
//   runner real de platformio.ts → `pio run -e arduino-uno` → firmware.hex
//
// `platformio.ts::run` lanza procesos con `Bun.spawn` (OpenCode corre sobre Bun). Bajo `node
// --test` no hay Bun, así que este test le da un `Bun.spawn` mínimo que lanza el proceso REAL
// con `child_process`: PlatformIO corre de verdad, con el comando que armó la tool.
//
// LO QUE NO PRUEBA. Que el programa ande en una placa: compilar no es cargar ni ver prender el
// LED (deuda UNO-PLACA-01). Tampoco mira advertencias del compilador: eso se hizo a mano con
// `-Wall -Wextra` y está en el mensaje del commit del corte.

import { test } from "node:test"
import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { existsSync, readFileSync, rmSync, statSync } from "node:fs"
import { join } from "node:path"
import { Readable } from "node:stream"
import { REPO, nuevoDir } from "./phase2-helpers.mjs"

const ACTIVO = process.env.TECNIA_CODEGEN_PIO === "1"

/** `Bun.spawn` sobre un proceso real (sólo lo que usa `platformio.ts::run`). */
function bunReal() {
  const comandos = []
  return {
    comandos,
    which: () => null,
    spawn(cmd, opciones) {
      comandos.push([...cmd])
      const hijo = spawn(cmd[0], cmd.slice(1), { cwd: opciones.cwd, signal: opciones.signal, env: { ...process.env, PLATFORMIO_SETTING_ENABLE_TELEMETRY: "no" } })
      hijo.on("error", () => {})
      return {
        stdout: Readable.toWeb(hijo.stdout),
        stderr: Readable.toWeb(hijo.stderr),
        exited: new Promise((resolve) => hijo.on("close", (codigo) => resolve(codigo ?? 1))),
        kill: () => hijo.kill(),
      }
    },
  }
}

test(
  "compilación real por la tool programa: proyecto-fisico → IR → generarPrograma → PlatformIO compila arduino-uno",
  { skip: ACTIVO ? false : "opt-in: TECNIA_CODEGEN_PIO=1 (necesita PlatformIO y atmelavr@5.2.0 instalados)", timeout: 15 * 60 * 1000 },
  async () => {
    const proyectoFisico = (await import(join(REPO, "opencode/tool/proyecto-fisico.ts"))).default
    const programa = (await import(join(REPO, "opencode/tool/programa.ts"))).default
    const { carpetaDelPrograma } = await import(join(REPO, "opencode/tool/programa.ts"))
    const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))
    const { directorioDeDatos } = await import(join(REPO, "opencode/vista-fisica/ubicacion-proyecto.ts"))
    const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
    const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))

    const dir = nuevoDir("codegen-uno-pio")
    const ctx = { directory: dir }
    try {
      // 1. «Mientras el pulsador esté presionado, el LED está encendido», en el UNO, por la tool del agente.
      const operaciones = [
        { tipo: "SetPlaca", payload: { placa: "arduino-uno" } },
        { tipo: "AgregarComponente", payload: { tipo: "pulsador" } },
        { tipo: "AgregarComponente", payload: { tipo: "led" } },
        { tipo: "AgregarComponente", payload: { tipo: "resistencia" } },
        { tipo: "AsignarPin", payload: { componente: "cmp-0", terminal: "senal", pin: "D2" } },
        { tipo: "AsignarPin", payload: { componente: "cmp-1", terminal: "anodo", pin: "D7" } },
        { tipo: "Conectar", payload: { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } } },
        {
          tipo: "SetComportamiento",
          payload: { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "estadoBooleano", comparador: ">=", umbral: { valor: 1, unidad: "ninguna", magnitud: "estadoBooleano" } }, entonces: { actuador: "cmp-1", accion: "encender" } } },
        },
      ]
      const aplicado = JSON.parse(await proyectoFisico.execute({ accion: "aplicar", baseRevision: 0, operaciones }, ctx))
      assert.equal(aplicado.ok, true, JSON.stringify(aplicado))

      // 2. Compilar por la tool programa, con PlatformIO real y el anexo de producción.
      const bun = bunReal()
      const anterior = globalThis.Bun
      globalThis.Bun = bun
      let salida
      try {
        salida = JSON.parse(await programa.execute({ accion: "compilar" }, ctx))
      } finally {
        globalThis.Bun = anterior
      }

      // 3. Lo compilado es exactamente lo que genera generarPrograma para esa revisión.
      const proyecto = obtenerServicioDeProyectoConVista({ directorio: directorioDeDatos(dir), idProyecto: "activo" }).snapshot().proyecto
      const esperado = generarPrograma(proyecto, K)
      assert.equal(esperado.ok, true, JSON.stringify(esperado.error ?? null))
      const carpeta = carpetaDelPrograma(dir, "activo")
      const compilado = Object.fromEntries(Object.keys(esperado.archivos).map((ruta) => [ruta, readFileSync(join(carpeta, ruta), "utf8")]))
      const build = join(carpeta, ".pio", "build", esperado.environment)

      assert.equal(salida.ok, true, JSON.stringify(salida))
      assert.equal(salida.etapa, "compilacion")
      assert.equal(salida.environment, "arduino-uno")
      assert.equal(salida.vigente, true)
      assert.match(salida.resultado, /^COMPILADO — revisión \d+, environment arduino-uno$/)
      assert.equal(bun.comandos.length, 1, "un solo proceso: pio run")
      assert.deepEqual(bun.comandos[0].slice(1), ["run", "-d", carpeta, "-e", "arduino-uno"])
      assert.deepEqual(compilado, esperado.archivos, "PlatformIO compiló exactamente lo que generó el codegen")
      assert.match(compilado["platformio.ini"], /^board = uno$/m)
      assert.match(compilado["platformio.ini"], /^platform = atmelavr@5\.2\.0$/m)
      // AVR deja un .hex (no un .bin): el assert mira el archivo en disco, no sólo lo que informa la tool.
      const hex = join(build, "firmware.hex")
      assert.ok(existsSync(hex) && statSync(hex).size > 0, "no se produjo firmware.hex")
      assert.equal(salida.firmware?.archivo, "firmware.hex")
      assert.ok(salida.firmware.bytes > 0)
      assert.ok(existsSync(join(build, "firmware.elf")), "no quedó el .elf")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
