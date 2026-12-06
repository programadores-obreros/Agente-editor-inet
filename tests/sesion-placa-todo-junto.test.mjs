// Sesión de prueba en placa (rama de integración, 2026-12-05): TODAS las piezas de la sesión en UN
// solo proyecto de ESP32, con una regla por actuador.
//   LDR en GPIO35 con su fija de 4,7 kΩ · buzzer por llave en GPIO25 · ventilador por llave en GPIO26
//   pote en GPIO34 · SW-520D en GPIO18 · LED en GPIO4 con su resistencia
//   reglas: SW-520D derecho → buzzer; pote > 50 % → ventilador; luz < 20 % → LED
// Integración del LM35 (2026-12-06, segunda sesión): se suma el LM35 en GPIO36 con sus 2 kΩ entre
// VOUT y el pin, y un segundo LED en GPIO27 con su resistencia; regla: más de 28 °C → ese LED. Los
// pines de sólo entrada del ESP32 que lee una pieza analógica son cuatro (GPIO34, 35, 36 y 39): con
// pote, LDR y LM35 alcanzan y queda libre el 39.
//
// POR QUÉ EXISTE. Cada cadena probó sus piezas por separado. Juntas aparecen cosas que ningún test
// de una cadena podía ver: cuatro resistencias en el mismo proyecto (la fija de la LDR, dos de base,
// la del LED) que la vista tiene que fundir cada una con SU dueña; y la lista de piezas auxiliares
// de la vista, que junta familias de las dos cadenas en un orden que alguien eligió.
//
// QUÉ PROTEGE, y con qué se rompe:
//   TODO  el proyecto queda listo (sólo los avisos de pieza, que no bloquean), genera programa con
//         el anexo REAL y cada pin del programa es el de la IR.
//   VIS   cada pieza auxiliar va agrupada con su dueña; la fija de la LDR cuelga del punto medio y
//         va a GND, nunca a una base; las de base nunca van a GND; ningún GPIO va directo al
//         terminal de una carga ni a una pieza que no sea la de su dueña. Lo mismo con las piezas
//         agregadas en el orden inverso (otros ids): no es suerte de numeración.
//   ORD   las 24 permutaciones del orden de las familias de piezas auxiliares dan la MISMA vista,
//         byte a byte. Un orden inválido se rechaza (no se dibuja con una familia de menos).
//   ORD-2 `piezasAuxiliares` respeta de verdad el orden pedido. HUECO ENCONTRADO POR MUTACIÓN
//         (2026-12-05): con ORD-1 solo, una `piezasAuxiliares` que ignorara `orden` y usara siempre
//         el de por defecto seguía en verde, porque la vista no cambia con el orden: «las 24
//         permutaciones dan lo mismo» se cumplía sin haber probado ninguna. ORD-2 mira la lista
//         misma, con fusiones de juguete. No lo saques por redundante.
//   PIO   (opt-in, TECNIA_CODEGEN_PIO=1) compila con PlatformIO, -Wall -Wextra, sin advertencias.
//
// LA LDR Y EL GPIO, a propósito: el cable de GPIO35 va al terminal `senal` de la LDR. No es un GPIO
// «directo a la LDR» sin nada: ese terminal ES el punto medio del divisor, y la fija cuelga del
// mismo punto hacia GND (así lo diseñó y lo firmó la familia D). Lo que el test exige es que la fija
// esté ahí, colgada de ESE punto y yendo a GND.
//
// LO QUE NO PRUEBA: nada en una placa, en un navegador ni con el agente en una conversación. Que
// el ESP32 aguante todo junto desde el USB (buzzer y ventilador a la vez en VIN) no lo mide nadie
// acá: es de la prueba en placa.

import test from "node:test"
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { proyectarVista, piezasAuxiliares, FAMILIAS_DE_AUXILIARES } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))

const ESP32 = "esp32-devkit-v1"
const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })
const verdadero = (tipo) => K.estadosDeEntrada(tipo).find((e) => e.valor === "verdadero").condicion

/**
 * Cada grupo: sus piezas (nombre local → tipo), y lo que se hace con ellas por nombre local. Los
 * ids reales salen de un contador que también avanza con conexiones y reglas: por eso todas las
 * piezas se agregan primero, en el orden de los grupos, y recién después lo demás.
 */
const GRUPOS = [
  { piezas: { ldr: "ldr", fija: "resistencia" }, pines: [["ldr", "senal", "GPIO35"]], uniones: [["fija", "a", "ldr", "senal"]] },
  { piezas: { buzzer: "buzzer-activo-5v", tBuzzer: "transistor-pn2222a", rBuzzer: "resistencia", dBuzzer: "diodo-1n4007" }, pines: [["buzzer", "llave", "GPIO25"]], uniones: [["buzzer", "llave", "tBuzzer", "colector"], ["tBuzzer", "base", "rBuzzer", "a"], ["buzzer", "llave", "dBuzzer", "anodo"]] },
  { piezas: { ventilador: "ventilador-5v", tVentilador: "transistor-pn2222a", rVentilador: "resistencia", dVentilador: "diodo-1n4007" }, pines: [["ventilador", "llave", "GPIO26"]], uniones: [["ventilador", "llave", "tVentilador", "colector"], ["tVentilador", "base", "rVentilador", "a"], ["ventilador", "llave", "dVentilador", "anodo"]] },
  { piezas: { pote: "potenciometro" }, pines: [["pote", "senal", "GPIO34"]], uniones: [] },
  { piezas: { inclinacion: "sensor-inclinacion" }, pines: [["inclinacion", "senal", "GPIO18"]], uniones: [] },
  { piezas: { led: "led", rLed: "resistencia" }, pines: [["led", "anodo", "GPIO4"]], uniones: [["rLed", "a", "led", "anodo"]] },
  // Integración del LM35 (2026-12-06): el LM35 en GPIO36 con sus 2 kΩ entre VOUT y el pin, y un LED
  // propio en GPIO27 para su regla (cada actuador, una regla).
  { piezas: { lm35: "lm35", rLm35: "resistencia", ledCalor: "led", rLedCalor: "resistencia" }, pines: [["lm35", "senal", "GPIO36"], ["ledCalor", "anodo", "GPIO27"]], uniones: [["rLm35", "a", "lm35", "senal"], ["rLedCalor", "a", "ledCalor", "anodo"]] },
]
/** Quién es dueño de cada pieza auxiliar, por nombre local. */
const DUENA = { fija: "ldr", tBuzzer: "buzzer", rBuzzer: "buzzer", dBuzzer: "buzzer", tVentilador: "ventilador", rVentilador: "ventilador", dVentilador: "ventilador", rLed: "led", rLm35: "lm35", rLedCalor: "ledCalor" }

/** Arma el proyecto con los grupos en ese orden. Devuelve el proyecto y `id`: nombre local → id real. */
function armar(grupos) {
  const id = {}
  const piezas = grupos.flatMap((g) => Object.entries(g.piezas))
  piezas.forEach(([nombre], i) => (id[nombre] = `cmp-${i}`))
  const reglas = [
    { sensor: "inclinacion", cuando: verdadero("sensor-inclinacion"), actuador: "buzzer" },
    { sensor: "pote", cuando: { capacidad: "posicion", comparador: ">", umbral: PCT(50) }, actuador: "ventilador" },
    { sensor: "ldr", cuando: { capacidad: "luz", comparador: "<", umbral: PCT(20) }, actuador: "led" },
    { sensor: "lm35", cuando: { capacidad: "temperatura", comparador: ">", umbral: { valor: 28, unidad: "celsius", magnitud: "temperatura" } }, actuador: "ledCalor" },
  ]
  const ops = [
    ["SetPlaca", { placa: ESP32 }],
    ...piezas.map(([, tipo]) => ["AgregarComponente", { tipo }]),
    ...grupos.flatMap((g) => g.pines.map(([n, terminal, pin]) => ["AsignarPin", { componente: id[n], terminal, pin }])),
    ...grupos.flatMap((g) => g.uniones.map(([a, ta, b, tb]) => ["Conectar", { desde: { componente: id[a], terminal: ta }, hasta: { componente: id[b], terminal: tb } }])),
    ...reglas.map((r) => ["SetComportamiento", { comportamiento: { cuando: { sensor: id[r.sensor], ...r.cuando }, entonces: { actuador: id[r.actuador], accion: "encender" } } }]),
  ]
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-sesion-todo-junto", ahora: () => "2026-12-05T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return { p, id }
}

const DIRECTO = armar(GRUPOS)
const INVERSO = armar([...GRUPOS].reverse())

test("TODO-1 todo junto en ESP32: listo, sin nada que bloquee (sólo los avisos de pieza), y con programa del anexo real con cada pin de la IR", () => {
  for (const { p, id } of [DIRECTO, INVERSO]) {
    const motivos = validarProyecto(p, K.catalogo)
    assert.deepEqual(motivos.filter((m) => m.severidad === "blocking"), [])
    // Con el LM35 (2026-12-06) se suma su aviso de pieza, `exactitud-limitada`: tampoco bloquea.
    assert.deepEqual(motivos.map((m) => [m.codigo, m.datos?.aviso]).sort(), [["AVISO_DE_COMPONENTE", "exactitud-limitada"], ["AVISO_DE_COMPONENTE", "montaje-invertido-no-detectable"], ["AVISO_DE_COMPONENTE", "patas-segun-modelo"], ["AVISO_DE_COMPONENTE", "patas-segun-modelo"]])
    assert.equal(derivarReadiness(p, motivos).listo, true)
    const g = generarPrograma(p, K)
    assert.equal(g.ok, true, JSON.stringify(g.error ?? null))
    const main = g.archivos["src/main.cpp"]
    for (const [nombre, terminal, numero] of [["ldr", "senal", 35], ["buzzer", "llave", 25], ["ventilador", "llave", 26], ["pote", "senal", 34], ["inclinacion", "senal", 18], ["led", "anodo", 4], ["lm35", "senal", 36], ["ledCalor", "anodo", 27]]) {
      const constante = `PIN_${id[nombre].toUpperCase().replace("-", "_")}_${terminal.toUpperCase()}`
      assert.match(main, new RegExp(`static const uint8_t ${constante} = ${numero};`), `${nombre}: ${constante}`)
      assert.match(main, new RegExp(`digitalWrite\\(${constante}|conversor_sumar\\(${constante}|conversor_mv_sumar\\(${constante}|digitalRead\\(${constante}`), `${nombre}: el programa usa su pin`)
    }
    // El LM35 se lee en milivoltios con 2,5 dB en SU pin, y sólo él.
    const pinLm35 = `PIN_${id.lm35.toUpperCase().replace("-", "_")}_SENAL`
    assert.match(main, new RegExp(`conversor_mv_preparar\\(${pinLm35}, ADC_2_5db\\);`))
    assert.equal(main.match(/conversor_mv_preparar\([A-Z]/g)?.length, 1, "una sola llamada: sólo el LM35")
    // Cuatro reglas, cuatro salidas: cada actuador se escribe en el loop.
    assert.equal(main.match(/digitalWrite\(PIN_[A-Z0-9_]+, beh_\d+ \? HIGH : LOW\);/g)?.length, 4)
  }
})

/** Los cables de la vista, en `componente.terminal`, `pin:GPIOxx` o `riel:XX`. */
const extremo = (e) => (e.tipo === "pinPlaca" ? `pin:${e.pinSemantico}` : e.tipo === "rielFijo" ? `riel:${e.destino}` : `${e.componente}.${e.terminal}`)
const cablesDe = (v) => v.cables.map((c) => [extremo(c.desde), extremo(c.hasta)])

test("VIS-1 cada pieza auxiliar va agrupada con SU dueña, y cada pin llega a donde debe: a la pata libre de su resistencia, o al punto medio de la LDR", () => {
  for (const { p, id } of [DIRECTO, INVERSO]) {
    const v = proyectarVista(p, K.catalogo)
    const agrupado = Object.fromEntries(v.componentes.map((c) => [c.id, c.agrupadoCon ?? null]))
    for (const [aux, duena] of Object.entries(DUENA)) assert.equal(agrupado[id[aux]], id[duena], `${aux} agrupada con ${duena}`)
    for (const n of ["ldr", "buzzer", "ventilador", "pote", "inclinacion", "led", "lm35", "ledCalor"]) assert.equal(agrupado[id[n]], null, `${n} no es auxiliar de nadie`)
    // Cada auxiliar queda justo antes de su dueña o de otra auxiliar de la misma dueña (adyacencia).
    const orden = v.componentes.map((c) => c.id)
    for (const [aux, duena] of Object.entries(DUENA)) {
      const siguientes = orden.slice(orden.indexOf(id[aux]) + 1)
      const hastaLaDuena = siguientes.slice(0, siguientes.indexOf(id[duena]))
      assert.ok(siguientes.includes(id[duena]), `${aux} va antes de ${duena}`)
      for (const entre of hastaLaDuena) assert.equal(agrupado[entre], id[duena], `${aux}: entre ella y ${duena} sólo hay piezas de ${duena}`)
    }
    const cables = cablesDe(v)
    const delPin = (gpio) => cables.filter(([a, b]) => a === `pin:${gpio}` || b === `pin:${gpio}`).map(([a, b]) => (a === `pin:${gpio}` ? b : a))
    assert.deepEqual(delPin("GPIO25"), [`${id.rBuzzer}.b`], "buzzer: el pin va a la pata libre de SU resistencia de base")
    assert.deepEqual(delPin("GPIO26"), [`${id.rVentilador}.b`], "ventilador: el pin va a la pata libre de SU resistencia de base")
    assert.deepEqual(delPin("GPIO4"), [`${id.rLed}.b`], "LED: el pin va a la pata libre de SU resistencia")
    assert.deepEqual(delPin("GPIO35"), [`${id.ldr}.senal`], "LDR: el pin va al punto medio del divisor")
    assert.deepEqual(delPin("GPIO34"), [`${id.pote}.senal`])
    assert.deepEqual(delPin("GPIO18"), [`${id.inclinacion}.senal`])
    assert.deepEqual(delPin("GPIO36"), [`${id.rLm35}.b`], "LM35: el pin va a la pata libre de SUS 2 kΩ, no a VOUT")
    assert.deepEqual(delPin("GPIO27"), [`${id.rLedCalor}.b`], "LED del LM35: el pin va a la pata libre de SU resistencia")
    // Ningún pin a un terminal de carga, a VOUT, ni a la pata de una resistencia que no es libre.
    const tieneCable = (x, y) => cables.some(([a, b]) => (a === x && b === y) || (a === y && b === x))
    for (const gpio of ["GPIO4", "GPIO18", "GPIO25", "GPIO26", "GPIO27", "GPIO34", "GPIO35", "GPIO36"]) {
      for (const destino of delPin(gpio)) assert.ok(![`${id.buzzer}.llave`, `${id.ventilador}.llave`, `${id.led}.anodo`, `${id.ledCalor}.anodo`, `${id.lm35}.senal`].includes(destino), `${gpio} directo a una carga o a VOUT: ${destino}`)
    }
    // Los 2 kΩ del LM35: una pata en VOUT, la otra al pin; nunca a GND.
    assert.ok(tieneCable(`${id.rLm35}.a`, `${id.lm35}.senal`))
    for (const pata of ["a", "b"]) assert.ok(!tieneCable(`${id.rLm35}.${pata}`, "riel:GND"), `${id.rLm35}.${pata} no va a GND`)
    // La fija de la LDR: una pata en el punto medio, la otra a GND; nunca a una base.
    assert.ok(tieneCable(`${id.fija}.a`, `${id.ldr}.senal`))
    assert.ok(tieneCable(`${id.fija}.b`, "riel:GND"))
    for (const t of [id.tBuzzer, id.tVentilador]) for (const pata of ["a", "b"]) assert.ok(!tieneCable(`${id.fija}.${pata}`, `${t}.base`), "la fija de la LDR no es resistencia de base")
    // Las de base: una pata en SU base, la otra al pin; nunca a GND ni al punto medio de la LDR.
    for (const [r, t] of [[id.rBuzzer, id.tBuzzer], [id.rVentilador, id.tVentilador]]) {
      assert.ok(tieneCable(`${r}.a`, `${t}.base`))
      for (const pata of ["a", "b"]) {
        assert.ok(!tieneCable(`${r}.${pata}`, "riel:GND"), `${r}.${pata} no va a GND`)
        assert.ok(!tieneCable(`${r}.${pata}`, `${id.ldr}.senal`), `${r}.${pata} no va a la LDR`)
      }
    }
    assert.ok(!cables.some(([a, b]) => [a, b].includes(`${id.rBuzzer}.a`) && [a, b].includes(`${id.tVentilador}.base`)), "la base de un transistor no se cruza con la del otro")
    // El valor de cada resistencia, el de SU requisito.
    const valor = Object.fromEntries(v.componentes.map((c) => [c.id, c.atributos?.value ?? null]))
    assert.equal(valor[id.fija], "4700")
    assert.equal(valor[id.rBuzzer], "330")
    assert.equal(valor[id.rVentilador], "330")
    assert.equal(valor[id.rLm35], "2000")
  }
})

/** Todas las permutaciones de una lista. */
const permutaciones = (xs) => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => permutaciones([...xs.slice(0, i), ...xs.slice(i + 1)]).map((resto) => [x, ...resto])))

test("ORD-1 el orden de las familias de piezas auxiliares no cambia la vista: las 24 permutaciones dan lo mismo, byte a byte; un orden incompleto se rechaza", () => {
  assert.deepEqual([...FAMILIAS_DE_AUXILIARES], ["serie", "divisor", "llave", "pull"])
  const todas = permutaciones([...FAMILIAS_DE_AUXILIARES])
  assert.equal(todas.length, 24)
  for (const { p } of [DIRECTO, INVERSO]) {
    const base = JSON.stringify(proyectarVista(p, K.catalogo))
    assert.equal(JSON.stringify(proyectarVista(p, K.catalogo, undefined, [...FAMILIAS_DE_AUXILIARES])), base, "control: el orden por defecto pasado a mano es el mismo")
    for (const orden of todas) assert.equal(JSON.stringify(proyectarVista(p, K.catalogo, undefined, orden)), base, orden.join(","))
    // El pedido del coordinador, explícito: primero la LDR, después la llave.
    assert.equal(JSON.stringify(proyectarVista(p, K.catalogo, undefined, ["pull", "llave", "divisor", "serie"])), base)
  }
  assert.throws(() => proyectarVista(DIRECTO.p, K.catalogo, undefined, ["serie", "divisor", "llave"]), /orden de familias inválido/)
  assert.throws(() => proyectarVista(DIRECTO.p, K.catalogo, undefined, ["serie", "divisor", "llave", "llave"]), /orden de familias inválido/)
})

test("ORD-2 piezasAuxiliares junta las familias en el orden pedido, y dentro de cada familia conserva el suyo", () => {
  const fusiones = {
    serie: new Map([["led", { componenteId: "led", resistenciaId: "rLed", requisito: "resistencia-serie", ohmios: 220 }]]),
    divisor: new Map([["eco", { componenteId: "eco", serieId: "rSerie", masaId: "rMasa", requisito: "divisor-de-tension", ohmiosSerie: 1000, ohmiosMasa: 2000 }]]),
    llave: new Map([["buzzer", { componenteId: "buzzer", resistenciaId: "rBase", transistorId: "t", diodoId: "d", ohmios: 330 }]]),
    pull: new Map([["ldr", { componenteId: "ldr", resistenciaId: "fija", requisito: "resistencia-pull", ohmios: 4700 }]]),
  }
  const piezas = (orden) => piezasAuxiliares(fusiones, orden).map((a) => a.piezaId)
  assert.deepEqual(piezas(undefined), ["rLed", "rSerie", "rMasa", "rBase", "t", "d", "fija"])
  assert.deepEqual(piezas(["pull", "llave", "divisor", "serie"]), ["fija", "rBase", "t", "d", "rSerie", "rMasa", "rLed"])
  assert.deepEqual(piezas(["llave", "serie", "pull", "divisor"]), ["rBase", "t", "d", "rLed", "fija", "rSerie", "rMasa"])
})

const ACTIVO = process.env.TECNIA_CODEGEN_PIO === "1"
test(
  "PIO-1 todo junto compila con PlatformIO (espressif32 fijado), con -Wall -Wextra y sin una sola advertencia en el programa",
  { skip: ACTIVO ? false : "opt-in: TECNIA_CODEGEN_PIO=1 (necesita PlatformIO instalado)", timeout: 15 * 60 * 1000 },
  async () => {
    const { pioCandidatos } = await import(join(REPO, "opencode/tool/platformio.ts"))
    const g = generarPrograma(DIRECTO.p, K)
    assert.equal(g.ok, true)
    const dir = mkdtempSync(join(tmpdir(), "tecnia-todo-junto-"))
    try {
      for (const [ruta, contenido] of Object.entries(g.archivos)) {
        mkdirSync(join(dir, ruta, ".."), { recursive: true })
        writeFileSync(join(dir, ruta), contenido)
      }
      const pio = process.env.TECNIA_PIO_BIN ?? pioCandidatos().find((c) => existsSync(c)) ?? "pio"
      const corrida = spawnSync(pio, ["run", "-v", "-d", dir, "-e", g.environment], { encoding: "utf8", env: { ...process.env, PLATFORMIO_SETTING_ENABLE_TELEMETRY: "no", PLATFORMIO_BUILD_FLAGS: "-Wall -Wextra" }, maxBuffer: 64 * 1024 * 1024 })
      const log = `${corrida.stdout ?? ""}${corrida.stderr ?? ""}`
      assert.equal(corrida.status, 0, log.slice(-4000))
      // El instrumento: los flags llegaron a la línea que compila main.cpp (si no, «sin advertencias» no dice nada).
      assert.ok(log.split("\n").some((l) => l.includes("src/main.cpp") && l.includes("-Wall") && l.includes("-Wextra")), "los flags no llegaron a main.cpp")
      assert.deepEqual(log.split("\n").filter((l) => /src\/main\.cpp:\d+:\d+: warning/.test(l)), [])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  },
)
