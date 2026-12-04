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
//
// Corte U-5a — el segundo test compila «pulsador + servo» para el UNO. NO sigue el camino de
// arriba, y es a propósito: por la tool `programa` se usa el anexo real, y el par (servo, UNO)
// todavía no tiene revisión eléctrica firmada, así que ahí no hay programa que compilar
// (`codegen-servo-uno.test.mjs`, ANX-1). Lo que se compila es lo que sale de `generarPrograma`
// con una revisión de prueba inyectada, escrito a una carpeta y pasado a `pio run` directamente.
// Prueba el driver, no el camino del agente. Además de compilar, mira en el binario los valores
// que el driver carga en los registros del temporizador (con el `avr-objdump` de la plataforma).

import { test } from "node:test"
import assert from "node:assert/strict"
import { spawn, spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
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

test(
  "U-5a compilación real del driver del servo para arduino-uno (revisión de prueba inyectada): compila sin advertencias en el programa y el binario carga en el temporizador los valores de la cuenta",
  { skip: ACTIVO ? false : "opt-in: TECNIA_CODEGEN_PIO=1 (necesita PlatformIO y atmelavr@5.2.0 instalados)", timeout: 15 * 60 * 1000 },
  async () => {
    {
      const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
      const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
      const { REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
      const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
      const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))

      const revisiones = {
        placas: REVISIONES_DEL_ANEXO.placas,
        componentes: [...REVISIONES_DEL_ANEXO.componentes, { tipo: "servo-sg90", placa: "arduino-uno", revisadoPor: "revisión humana de prueba (fixture de test)", evidencia: "test" }],
      }
      const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
      const objdump = join(homedir(), ".platformio", "packages", "toolchain-atmelavr", "bin", "avr-objdump")
      assert.ok(existsSync(objdump), `no está avr-objdump en ${objdump}`)

      // Los dos pines que la placa declara como salidas del temporizador: cada uno usa una salida
      // distinta (OCR1A y OCR1B), y el driver lo decide al correr, preguntándole al core.
      for (const pinDelServo of K.placa("arduino-uno").backends.platformio.salidasDeTemporizador["timer1-icr-16mhz"]) {
        let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-uno-servo-pio", ahora: () => "2026-01-01T00:00:00.000Z" })
        const ops = [
          ["SetPlaca", { placa: "arduino-uno" }],
          ["AgregarComponente", { tipo: "pulsador" }],
          ["AgregarComponente", { tipo: "servo-sg90", propiedades: { posicionDeTrabajo: 90, posicionDeReposo: 0 } }],
          ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "D2" }],
          ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: pinDelServo }],
          ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "mover" } } }],
        ]
        ops.forEach(([tipo, payload], i) => {
          const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
          if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
          p = r.proyecto
        })
        const generado = generarPrograma(p, K, { revisiones })
        assert.equal(generado.ok, true, JSON.stringify(generado.error ?? null))

        const dir = nuevoDir("codegen-uno-servo-pio")
        try {
          for (const [ruta, contenido] of Object.entries(generado.archivos)) {
            mkdirSync(dirname(join(dir, ruta)), { recursive: true })
            writeFileSync(join(dir, ruta), contenido)
          }
          // Las advertencias van activadas por variable de entorno: el `platformio.ini` que se
          // compila es el generado, sin tocar.
          const pio = spawnSync("pio", ["run", "-d", dir, "-e", generado.environment], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PLATFORMIO_SETTING_ENABLE_TELEMETRY: "no", PLATFORMIO_BUILD_FLAGS: "-Wall -Wextra" } })
          const salida = `${pio.stdout ?? ""}\n${pio.stderr ?? ""}`
          assert.equal(pio.status, 0, `${pinDelServo}: pio run falló\n${salida}`)
          // El assert mira el disco, no sólo el exit code.
          const build = join(dir, ".pio", "build", generado.environment)
          assert.ok(existsSync(join(build, "firmware.hex")) && statSync(join(build, "firmware.hex")).size > 0, "no se produjo firmware.hex")
          // Control del instrumento: el compilador corrió con las advertencias activadas (el core
          // trae las suyas en `new.cpp`). Sin esto, «ninguna advertencia» podría ser «no las pedí».
          assert.match(salida, /warning: unused parameter/, "las advertencias no estaban activadas")
          assert.doesNotMatch(salida, /src[\\/]main\.cpp[^\n]*(warning|error)/, `${pinDelServo}: el programa generado compiló con advertencias`)

          const dis = spawnSync(objdump, ["-d", join(build, "firmware.elf")], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 })
          assert.equal(dis.status, 0, dis.stderr)
          const asm = dis.stdout
          // ICR1 (0x86/0x87) = 0x9C3F = 39 999: 40 000 cuentas de 0,5 µs = 20 ms.
          assert.match(asm, /ldi\tr24, 0x3F[^\n]*\n[^\n]*ldi\tr25, 0x9C[^\n]*\n[^\n]*sts\t0x0087, r25[^\n]*\n[^\n]*sts\t0x0086, r24/, `${pinDelServo}: ICR1 no se carga con 39999`)
          // TCCR1B (0x81) = 0x1A = WGM13 | WGM12 | CS11: modo 14 con prescaler 8.
          assert.match(asm, /ldi\tr24, 0x1A[^\n]*\n[^\n]*sts\t0x0081, r24/, `${pinDelServo}: TCCR1B no se carga con 0x1A`)
          // TCCR1A (0x80): conserva sólo COM1A1 y COM1B1 (0xA0) y prende WGM11 (0x02).
          assert.match(asm, /andi\tr24, 0xA0[^\n]*\n[^\n]*ori\tr24, 0x02[^\n]*\n[^\n]*sts\t0x0080, r24/, `${pinDelServo}: TCCR1A`)
          // La comparación es pulso × 2 − 1, y va a OCR1A (0x88/0x89) o a OCR1B (0x8A/0x8B).
          assert.match(asm, /add\tr24, r24[^\n]*\n[^\n]*adc\tr25, r25[^\n]*\n[^\n]*sbiw\tr24, 0x01/, `${pinDelServo}: la comparación no es pulso × 2 − 1`)
          assert.match(asm, /sts\t0x0089, r25[^\n]*\n[^\n]*sts\t0x0088, r24/, "OCR1A")
          assert.match(asm, /sts\t0x008B, r25[^\n]*\n[^\n]*sts\t0x008A, r24/, "OCR1B")
          // El reposo (1000 µs = 0x03E8) es lo que `setup` le pasa al driver.
          assert.match(asm, /ldi\tr24, 0xE8[^\n]*\n[^\n]*ldi\tr25, 0x03[^\n]*\n[^\n]*call[^\n]*posicion_escribir/, `${pinDelServo}: el arranque en reposo`)
        } finally {
          rmSync(dir, { recursive: true, force: true })
        }
      }
    }
  },
)
