// Codegen pulso-eco — compilación REAL, con `-Wall -Wextra`, del programa del HC-SR04 (opt-in):
// «Trig en GPIO5, Echo en GPIO18 con su divisor, LED en GPIO4, distancia < 20 cm» en ESP32.
//
// Sólo corre con `TECNIA_CODEGEN_PIO=1` (necesita PlatformIO y espressif32@6.12.0 instalados;
// el driver lo emite el backend, no hace falta ninguna librería ni red).
//
// Por qué existe: el programa compilaba, pero con espera tras el encendido 0 el generador
// emitía `ahora >= ESPERA_MS_CMP_0_ECHO` (un uint32_t contra 0, siempre verdadero) y `-Wextra`
// lo marcaba con -Wtype-limits. El programa que lee el alumno tiene que compilar limpio.
//
// El instrumento se revisa dos veces: ANTES de medir, que los flags llegaron de verdad a la línea
// que compila `src/main.cpp` (`pio run -v`); ANTES de reportar, que esa línea existió (si
// PlatformIO no recompiló main.cpp, «0 advertencias» no mide nada) y que el exit code es el de
// `pio`, sin pipe.

import { test } from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join } from "node:path"
import { REPO, nuevoDir } from "./phase2-helpers.mjs"

const ACTIVO = process.env.TECNIA_CODEGEN_PIO === "1"

function pio() {
  const penv = join(homedir(), ".platformio", "penv", "bin", "pio")
  return existsSync(penv) ? penv : "pio"
}

test(
  "compilación real con -Wall -Wextra del HC-SR04 (Trig GPIO5, Echo GPIO18 con divisor, LED GPIO4, < 20 cm): 0 advertencias en esp32-devkit-v1",
  { skip: ACTIVO ? false : "opt-in: TECNIA_CODEGEN_PIO=1 (necesita PlatformIO instalado)", timeout: 15 * 60 * 1000 },
  async () => {
    const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
    const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
    const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
    const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))

    const conectar = (a, b) => ["Conectar", { desde: { componente: a[0], terminal: a[1] }, hasta: { componente: b[0], terminal: b[1] } }]
    const ops = [
      ["SetPlaca", { placa: "esp32-devkit-v1" }],
      ["AgregarComponente", { tipo: "hcsr04" }],
      ["AgregarComponente", { tipo: "led" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: "GPIO5" }],
      ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: "GPIO18" }],
      ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO4" }],
      conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
      conectar(["cmp-0", "echo"], ["cmp-3", "a"]),
      conectar(["cmp-3", "b"], ["cmp-4", "a"]),
      ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "distancia", comparador: "<", umbral: { valor: 20, unidad: "cm", magnitud: "distancia" } }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
    ]
    let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "anexo-hcsr04", ahora: () => "2026-01-01T00:00:00.000Z" })
    ops.forEach(([tipo, payload], i) => {
      const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
      assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.motivos)}`)
      p = r.proyecto
    })
    const programa = generarPrograma(p, K)
    assert.equal(programa.ok, true, JSON.stringify(programa.error ?? null))
    assert.match(programa.archivos["platformio.ini"], /^platform = espressif32@6\.12\.0$/m)

    const dir = nuevoDir("codegen-pulso-eco-pio")
    try {
      for (const [ruta, contenido] of Object.entries(programa.archivos)) {
        mkdirSync(dirname(join(dir, ruta)), { recursive: true })
        // Sólo en esta copia: el programa generado no lleva flags; acá se le piden todas las advertencias.
        writeFileSync(join(dir, ruta), ruta === "platformio.ini" ? `${contenido}build_flags = -Wall -Wextra\n` : contenido)
      }
      const r = spawnSync(pio(), ["run", "-v", "-d", dir, "-e", programa.environment], {
        encoding: "utf8",
        timeout: 14 * 60 * 1000,
        maxBuffer: 64 * 1024 * 1024,
        env: { ...process.env, PLATFORMIO_SETTING_ENABLE_TELEMETRY: "no" },
      })
      const salida = `${r.stdout ?? ""}\n${r.stderr ?? ""}`
      assert.equal(r.status, 0, `pio run falló (${r.error ?? r.status}):\n${salida.slice(-4000)}`)
      const compilaMain = salida.split("\n").filter((linea) => /-o \S*src\/main\.cpp\.o\b/.test(linea))
      assert.equal(compilaMain.length, 1, "PlatformIO no compiló src/main.cpp en esta corrida: «0 advertencias» no mediría nada")
      assert.match(compilaMain[0], /(^|\s)-Wall(\s|$)/, "-Wall no llegó a la compilación de main.cpp")
      assert.match(compilaMain[0], /(^|\s)-Wextra(\s|$)/, "-Wextra no llegó a la compilación de main.cpp")
      const advertencias = salida.split("\n").filter((linea) => /\bwarning:/.test(linea))
      assert.deepEqual(advertencias, [], "el programa del HC-SR04 compila con advertencias")
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
