// Programas de regresión de la lectura analógica, corte 2 (2026-12-05).
//
// El corte 2 tocó el render de `programa.ts` (una rama analógica, el `millis()` compartido con la
// impresión por el puerto serie, el `.ini` con `monitor_speed`). Lo que NO podía cambiar es ningún
// programa que no tiene una lectura analógica. Este archivo arma esos programas por las operaciones
// del Engine, con ids y fecha fijos, y los genera con el código del repo que se le pase.
//
// Por qué recibe la carpeta del repo: las huellas de `codegen-analogica.test.mjs` (REG-1) se
// calcularon corriendo ESTE MISMO archivo contra una copia del commit anterior al corte 2
// (62a46e7, sacada con `git archive`), y el test lo corre contra el árbol actual. Una sola
// definición de los proyectos para los dos lados: si fueran dos copias, la comparación podría
// estar midiendo proyectos distintos.

import { join } from "node:path"
import { createHash } from "node:crypto"

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const conectar = (desde, hasta) => ["Conectar", { desde: { componente: desde[0], terminal: desde[1] }, hasta: { componente: hasta[0], terminal: hasta[1] } }]
const regla = (sensor, cuando, actuador, accion) => ["SetComportamiento", { comportamiento: { cuando: { sensor, ...cuando }, entonces: { actuador, accion } } }]
const SERVO = { tipo: "servo-sg90", propiedades: { posicionDeTrabajo: 90, posicionDeReposo: 0 } }

/** Sensor (cmp-0) en `pin` + LED (cmp-1, `pinLed`) con su resistencia (cmp-2), y la regla. */
const sensorYLed = (placa, tipo, pin, pinLed, cuando) => [
  ["SetPlaca", { placa }],
  ["AgregarComponente", { tipo }],
  ["AgregarComponente", { tipo: "led" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin }],
  ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: pinLed }],
  conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
  regla("cmp-0", cuando, "cmp-1", "encender"),
]

/** Los proyectos, por nombre. `verdadero(tipo)` es la condición «está activo» de una entrada de contacto. */
function proyectos(verdadero) {
  const TEMPERATURA = { capacidad: "temperatura", comparador: ">", umbral: { valor: 35, unidad: "celsius", magnitud: "temperatura" } }
  const CERCA = { capacidad: "distancia", comparador: "<", umbral: { valor: 20, unidad: "cm", magnitud: "distancia" } }
  return {
    ...Object.fromEntries(["pulsador", "sensor-inclinacion", "final-de-carrera", "reed", "boya"].map((tipo) => [`${tipo}-led`, sensorYLed(ESP32, tipo, "GPIO4", "GPIO18", verdadero(tipo))])),
    "dht22-led": sensorYLed(ESP32, "dht22", "GPIO13", "GPIO18", TEMPERATURA),
    "dht11-led": sensorYLed(ESP32, "dht11", "GPIO13", "GPIO18", TEMPERATURA),
    "hcsr04-led": [
      ["SetPlaca", { placa: ESP32 }],
      ["AgregarComponente", { tipo: "hcsr04" }],
      ["AgregarComponente", { tipo: "led" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: "GPIO5" }],
      ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: "GPIO18" }],
      ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO19" }],
      conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
      conectar(["cmp-0", "echo"], ["cmp-3", "a"]),
      conectar(["cmp-3", "b"], ["cmp-4", "a"]),
      regla("cmp-0", CERCA, "cmp-1", "encender"),
    ],
    "pulsador-servo-esp32": [
      ["SetPlaca", { placa: ESP32 }],
      ["AgregarComponente", { tipo: "pulsador" }],
      ["AgregarComponente", SERVO],
      ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }],
      ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: "GPIO18" }],
      regla("cmp-0", verdadero("pulsador"), "cmp-1", "mover"),
    ],
    "pulsador-servo-uno": [
      ["SetPlaca", { placa: UNO }],
      ["AgregarComponente", { tipo: "pulsador" }],
      ["AgregarComponente", SERVO],
      ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "D2" }],
      ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: "D9" }],
      regla("cmp-0", verdadero("pulsador"), "cmp-1", "mover"),
    ],
    "hcsr04-servo": [
      ["SetPlaca", { placa: ESP32 }],
      ["AgregarComponente", { tipo: "hcsr04" }],
      ["AgregarComponente", SERVO],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: "GPIO5" }],
      ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: "GPIO18" }],
      ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: "GPIO19" }],
      conectar(["cmp-0", "echo"], ["cmp-2", "a"]),
      conectar(["cmp-2", "b"], ["cmp-3", "a"]),
      regla("cmp-0", CERCA, "cmp-1", "mover"),
    ],
  }
}

/**
 * LDR suelta (corte 2 de la tanda 3, 2026-12-05): las mismas huellas para los programas CON lectura
 * analógica que ya generaban antes de la LDR (el potenciómetro, que necesita una revisión INYECTADA
 * porque la real no está firmada). La revisión inyectada se arma con el `REVISIONES_DEL_ANEXO` de
 * `repo`, así que el mismo código sirve contra la copia del commit anterior (ab776fd, `git archive`).
 */
export async function huellasDeLaLecturaAnalogica(repo) {
  const { CONOCIMIENTO_ACTIVO: K } = await import(join(repo, "opencode/conocimiento/conocimiento-activo.ts"))
  const { REVISIONES_DEL_ANEXO } = await import(join(repo, "opencode/conocimiento/admision.ts"))
  const { crearProyecto } = await import(join(repo, "opencode/nucleo/cargador.ts"))
  const { ejecutarOperacion } = await import(join(repo, "opencode/nucleo/operaciones.ts"))
  const { generarPrograma } = await import(join(repo, "opencode/codegen/programa.ts"))
  const revisiones = { placas: REVISIONES_DEL_ANEXO.placas, componentes: [...REVISIONES_DEL_ANEXO.componentes, { tipo: "potenciometro", placa: ESP32, revisadoPor: "revisión de prueba de regresión", evidencia: "inyectada, no firmada" }] }
  const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })
  const casos = Object.fromEntries(
    [
      [">", 50, "GPIO34"],
      ["<", 20, "GPIO35"],
      [">=", 12.25, "GPIO36"],
      ["<=", 0.3, "GPIO39"],
    ].map(([comparador, valor, pin]) => [`potenciometro-${comparador}-${valor}`, sensorYLed(ESP32, "potenciometro", pin, "GPIO4", { capacidad: "posicion", comparador, umbral: PCT(valor) })]),
  )
  const huellas = {}
  for (const [nombre, ops] of Object.entries(casos)) {
    let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => `regresion-${nombre}`, ahora: () => "2026-01-01T00:00:00.000Z" })
    for (const [i, [tipo, payload]] of ops.entries()) {
      const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
      if (!r.ok) throw new Error(`${nombre}, ${tipo}: ${JSON.stringify(r.motivos)}`)
      p = r.proyecto
    }
    const g = generarPrograma(p, K, { revisiones })
    huellas[nombre] = g.ok
      ? createHash("sha256").update(`${g.archivos["src/main.cpp"]}\u0000${g.archivos["platformio.ini"]}`.replaceAll(K.catalogo.hash, "<catalogo>")).digest("hex")
      : `error: ${g.error.codigo}`
  }
  return huellas
}

/**
 * LM35 (2026-12-05): las huellas de los programas de la LDR (con el anexo REAL de `repo`, donde su par
 * con el ESP32 está firmado desde CK-FAMILIA-D) y de un programa con el potenciómetro y la LDR
 * juntos (dos lecturas por el mismo conversor; el potenciómetro con la revisión inyectada de arriba,
 * por si el anexo de `repo` no la tiene). Se calcularon contra una copia de 36c2e50 (`git archive`),
 * el commit anterior al LM35, y el test las compara con el árbol actual: el LM35 tocó el render de
 * las lecturas analógicas y no podía mover ni un byte de éstas.
 */
export async function huellasDeLaLdr(repo) {
  const { CONOCIMIENTO_ACTIVO: K } = await import(join(repo, "opencode/conocimiento/conocimiento-activo.ts"))
  const { REVISIONES_DEL_ANEXO } = await import(join(repo, "opencode/conocimiento/admision.ts"))
  const { crearProyecto } = await import(join(repo, "opencode/nucleo/cargador.ts"))
  const { ejecutarOperacion } = await import(join(repo, "opencode/nucleo/operaciones.ts"))
  const { generarPrograma } = await import(join(repo, "opencode/codegen/programa.ts"))
  const revisiones = { placas: REVISIONES_DEL_ANEXO.placas, componentes: [...REVISIONES_DEL_ANEXO.componentes, { tipo: "potenciometro", placa: ESP32, revisadoPor: "revisión de prueba de regresión", evidencia: "inyectada, no firmada" }] }
  const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })
  /** LDR (cmp-0) en `pin` con su fija (cmp-1), LED (cmp-2) en GPIO4 con su resistencia (cmp-3). */
  const ldrYLed = (pin, comparador, valor) => [
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo: "ldr" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin }],
    conectar(["cmp-1", "a"], ["cmp-0", "senal"]),
    ["AsignarPin", { componente: "cmp-2", terminal: "anodo", pin: "GPIO4" }],
    conectar(["cmp-3", "a"], ["cmp-2", "anodo"]),
    regla("cmp-0", { capacidad: "luz", comparador, umbral: PCT(valor) }, "cmp-2", "encender"),
  ]
  const casos = {
    ...Object.fromEntries(
      [
        ["<", 20, "GPIO35"],
        [">", 62.5, "GPIO34"],
        [">=", 12.25, "GPIO36"],
        ["<=", 0.3, "GPIO39"],
      ].map(([comparador, valor, pin]) => [`ldr-${comparador}-${valor}`, ldrYLed(pin, comparador, valor)]),
    ),
    // Las dos lecturas en escala en el mismo programa: un solo conversor, dos pines.
    // Las piezas se agregan primero, así los ids son cmp-0..cmp-6 en el orden de abajo.
    "potenciometro-y-ldr": [
      ...ldrYLed("GPIO35", "<", 20).slice(0, 5),
      ["AgregarComponente", { tipo: "potenciometro" }],
      ["AgregarComponente", { tipo: "led" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ...ldrYLed("GPIO35", "<", 20).slice(5),
      ["AsignarPin", { componente: "cmp-4", terminal: "senal", pin: "GPIO34" }],
      ["AsignarPin", { componente: "cmp-5", terminal: "anodo", pin: "GPIO5" }],
      conectar(["cmp-6", "a"], ["cmp-5", "anodo"]),
      regla("cmp-4", { capacidad: "posicion", comparador: ">", umbral: PCT(50) }, "cmp-5", "encender"),
    ],
  }
  const huellas = {}
  for (const [nombre, ops] of Object.entries(casos)) {
    let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => `regresion-${nombre}`, ahora: () => "2026-01-01T00:00:00.000Z" })
    for (const [i, [tipo, payload]] of ops.entries()) {
      const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
      if (!r.ok) throw new Error(`${nombre}, ${tipo}: ${JSON.stringify(r.motivos)}`)
      p = r.proyecto
    }
    const g = generarPrograma(p, K, { revisiones })
    huellas[nombre] = g.ok
      ? createHash("sha256").update(`${g.archivos["src/main.cpp"]}\u0000${g.archivos["platformio.ini"]}`.replaceAll(K.catalogo.hash, "<catalogo>")).digest("hex")
      : `error: ${g.error.codigo}`
  }
  return huellas
}

/**
 * `{ nombre: sha256(main.cpp + "\0" + platformio.ini) }` de cada proyecto, generado con el código y
 * el anexo REAL de `repo`. Las huellas no llevan el hash del catálogo: el corte 1 lo cambió a
 * propósito y el encabezado del programa lo nombra. Un proyecto que no genera deja su error.
 */
export async function huellasDeRegresion(repo) {
  const { CONOCIMIENTO_ACTIVO: K } = await import(join(repo, "opencode/conocimiento/conocimiento-activo.ts"))
  const { crearProyecto } = await import(join(repo, "opencode/nucleo/cargador.ts"))
  const { ejecutarOperacion } = await import(join(repo, "opencode/nucleo/operaciones.ts"))
  const { generarPrograma } = await import(join(repo, "opencode/codegen/programa.ts"))
  const verdadero = (tipo) => K.estadosDeEntrada(tipo).find((e) => e.valor === "verdadero").condicion
  const huellas = {}
  for (const [nombre, ops] of Object.entries(proyectos(verdadero))) {
    let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => `regresion-${nombre}`, ahora: () => "2026-01-01T00:00:00.000Z" })
    for (const [i, [tipo, payload]] of ops.entries()) {
      const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
      if (!r.ok) throw new Error(`${nombre}, ${tipo}: ${JSON.stringify(r.motivos)}`)
      p = r.proyecto
    }
    const g = generarPrograma(p, K)
    huellas[nombre] = g.ok
      ? createHash("sha256").update(`${g.archivos["src/main.cpp"]}\u0000${g.archivos["platformio.ini"]}`.replaceAll(K.catalogo.hash, "<catalogo>")).digest("hex")
      : `error: ${g.error.codigo}`
  }
  return huellas
}
