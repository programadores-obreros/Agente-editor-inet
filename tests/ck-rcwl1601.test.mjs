// Familia E, fila E1 — el ultrasónico RCWL-1601 (3,3 V) entra a Component Knowledge como pieza
// propia, con otro id que el HC-SR04 clásico. Decisión del dueño del 2026-12-06, literal: «sí a las
// cuatro de los ultrasónicos» (REVISION-FAMILIA-E-ESP32.md §6: RCWL-1601 como modelo de 3,3 V,
// comprar dos o tres para la prueba, el JSN-SR04T afuera, el disparo sigue en 15 µs).
//
// Lo que estos tests fijan:
// - la pieza: VCC fijo a 3V3, Echo declara que entrega la tensión de su VCC, y la lectura y el
//   requisito del divisor son el MISMO dato que el del clásico (no una copia);
// - el divisor NO hace falta, y no por el id: sale de que 3,3 V no supera la lógica de 3,3 V. Si
//   alguien lo pone igual, nada se rompe (el proyecto sigue listo y la vista lo dibuja);
// - `ALIMENTACION_FUERA_DE_RIEL`: VCC unido a algo que va a otro riel (VIN, 5 V, GND) bloquea, por
//   dato del riel de la placa y no por nombre;
// - sin la revisión eléctrica firmada, con el anexo REAL no hay programa; con una revisión inyectada
//   de prueba, el programa sale por el MISMO backend `pulso-eco` (el driver es el mismo texto);
// - el HC-SR04 genera lo mismo byte a byte que en c30d705 (la punta de la que sale esta rama),
//   salvo el hash del catálogo;
// - el dibujo es PROPIO (`pb-rcwl1601`): dice RCWL-1601 y tiene las patas VCC, TRIG, ECHO, GND de
//   izquierda a derecha, como la foto 4007-07 de Adafruit, cada una con su nombre debajo;
// - con el divisor puesto de más (Echo a 3,3 V en una lógica de 3,3 V) hay un AVISO que no bloquea;
// - Echo en GPIO0 del ESP32 BLOQUEA (`PIN_ARRANQUE_EN_BAJO`), por el dato `bajoEnReposo` del Echo,
//   igual que el clásico (ARR-1 a ARR-3).
//
// Lo que NO prueba: nada de esto se midió en una pieza real (E1-ECHO-01, FAME-DISPARO-01,
// FAME-ECO-AUSENTE-01). Tampoco ve un cable que alguien ponga a mano en la protoboard.

import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import vm from "node:vm"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, oficialmenteSoportados } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE, REVISIONES_DE_PLACA } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { ELEMENTO_WOKWI_POR_TIPO, TERMINAL_WOKWI_POR_TIPO } = await import(join(REPO, "opencode/conocimiento/anexos/representacion.ts"))
const { construirCatalogo, canonicalizarCatalogo, requiereAdaptacionDeNivel } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO, HCSR04, RCWL1601 } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))
const { hashDeLaPunta } = await import(join(REPO, "tests/fixtures/puntas-de-cadena.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const sha = (s) => createHash("sha256").update(s).digest("hex")
const placa = (id) => K.catalogo.placas.find((p) => p.id === id)

function proyecto(ops, catalogo = K.catalogo) {
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-ultrasonico", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const conectar = (desde, hasta) => ["Conectar", { desde: { componente: desde[0], terminal: desde[1] }, hasta: { componente: hasta[0], terminal: hasta[1] } }]
const regla = ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "distancia", comparador: "<", umbral: { valor: 20, unidad: "cm", magnitud: "distancia" } }, entonces: { actuador: "cmp-1", accion: "encender" } } }]

/**
 * «RCWL-1601 en GPIO5 (Trig) / GPIO18 (Echo) + LED en GPIO4, distancia < 20 cm»: el sensor (cmp-0),
 * el LED (cmp-1) con su resistencia (cmp-2), `extras` piezas más (cmp-3, …) y `fin` al final.
 * Todas las piezas se agregan antes de conectar: el contador de ids es uno solo.
 */
const armado = ({ tipo = "rcwl1601", idPlaca = ESP32, pines = { trig: "GPIO5", echo: "GPIO18", led: "GPIO4" }, extras = [], fin = [] } = {}) => [
  ["SetPlaca", { placa: idPlaca }],
  ["AgregarComponente", { tipo }],
  ["AgregarComponente", { tipo: "led" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ...extras.map((t) => ["AgregarComponente", { tipo: t }]),
  ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: pines.trig }],
  ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: pines.echo }],
  ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: pines.led }],
  conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
  ...fin,
]
const bloqueantes = (p) => validarProyecto(p, K.catalogo).filter((m) => m.severidad === "blocking")
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo
const fueraDeRiel = (p) => validarProyecto(p, K.catalogo).filter((m) => m.codigo === "ALIMENTACION_FUERA_DE_RIEL")

/** Las revisiones del anexo REAL más una de PRUEBA para el par (rcwl1601, ESP32). Nunca la firma. */
const REVISION_DE_PRUEBA = {
  placas: REVISIONES_DE_PLACA,
  componentes: [...REVISIONES_DE_COMPONENTE, { tipo: "rcwl1601", placa: ESP32, revisadoPor: "revisión de PRUEBA de los tests (no es la firma)", evidencia: "tests/ck-rcwl1601.test.mjs" }],
}

// ════════════════════════════════════════════════════════════════════════════════════
// Catálogo
// ════════════════════════════════════════════════════════════════════════════════════

test("CAT-1 rcwl1601 es otra pieza: VCC fijo a 3V3 (en las dos placas), Trig salida, Echo entrada que entrega la tensión de su VCC", () => {
  const c = K.tipoComponente("rcwl1601")
  assert.notEqual(c.id, "hcsr04")
  assert.equal(c.clase, "sensor")
  assert.deepEqual(c.terminales.map((t) => t.id), ["vcc", "trig", "echo", "gnd"], "el orden de la serigrafía: Vcc, Trig, Echo, Gnd")
  const t = Object.fromEntries(c.terminales.map((x) => [x.id, x]))
  assert.equal(t.vcc.destinoFijo, "V3", "V3 y no VLOGICA: en el UNO VLOGICA es 5 V")
  for (const id of [ESP32, UNO]) assert.equal(placa(id).destinosDeRiel.V3, "3V3", id)
  assert.equal(t.trig.direccion, "salida")
  assert.equal(t.echo.direccion, "entrada")
  assert.equal(t.echo.nivelDeSalida, "vcc")
  assert.equal(t.gnd.destinoFijo, "GND")
})

test("CAT-2 la lectura y el requisito del divisor son el MISMO dato que los del HC-SR04 (no una copia); rango 2-400 cm, sin resolución inventada", () => {
  assert.equal(RCWL1601.capacidades[0].lectura, HCSR04.capacidades[0].lectura, "la misma constante: no puede desviarse")
  assert.equal(RCWL1601.requisitos[0], HCSR04.requisitos[0])
  assert.deepEqual(RCWL1601.requisitos, HCSR04.requisitos)
  const d = K.tipoComponente("rcwl1601").capacidades[0]
  assert.equal(d.id, "distancia")
  assert.equal(d.lectura.protocolo, "pulso-eco")
  assert.equal(d.lectura.terminal, "echo")
  assert.equal(d.lectura.terminalDeDisparo, "trig")
  assert.deepEqual(d.lectura.periodoMinimo, { valor: 0.1, unidad: "segundo", magnitud: "tiempo" })
  assert.deepEqual([d.rango.min.valor, d.rango.max.valor], [2, 400])
  assert.equal(d.resolucion, undefined, "ninguna fuente da la resolución con un número claro")
})

// CAT-3 se reescribió a propósito al rehacer la pieza sobre c30d705: antes fijaba «2.14.0 sobre
// 2.5.0», que era cierto sólo con la rama cortada desde main (b891b05). Sobre la 2.16.0 protege lo
// mismo: sin la pieza nueva, el hash es exactamente el de la versión anterior.
// Reescrito a propósito el 2026-12-06. Antes decía «sin la pieza nueva el hash vuelve a ser el de la
// versión anterior». Desde que las placas declaran `umbralAltoDeEntrada` (campo OPCIONAL que entra al
// hash, para que el aviso del divisor de más sólo salte cuando es cierto), eso ya no alcanza: hay que
// sacar la pieza Y el campo. Que sin los dos dé exactamente 2.16.0 prueba que nada más cambió de
// significado; que con el campo dé OTRO hash prueba que el campo sí es semántico.
// Reescrito a propósito OTRA VEZ en la integración del RCWL-1601 (catálogo 2.18.0, rama de la sesión
// de prueba 2, 2026-12-06): el activo es la 2.18.0 y `anterior` la 2.5.0 de main, así que «2.17.0
// sobre 2.16.0» ya no se lee del catálogo activo. Se lee desde la punta de esta cadena
// (`CATALOGO_FIJADO.puntasDeCadena.rcwl`, la 2.17.0): quitándole al activo lo de las otras cadenas da
// exactamente esa punta, y desde ahí, sin la pieza Y sin el campo, exactamente la 2.16.0 (literal).
const IDENTIDAD_2160 = Object.freeze({ version: "2.16.0", hash: "7522400acaf4bd1ebc4a33c777d05f21666affe97c19257ea699a0323be6b832" })
test("CAT-3 identidad: la punta del RCWL-1601 es la 2.17.0 sobre 2.16.0; sin la pieza nueva Y sin el umbral de alto de las placas, el hash vuelve a ser exactamente el de 2.16.0", () => {
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  const punta = CATALOGO_FIJADO.puntasDeCadena.rcwl
  assert.deepEqual([punta.version, punta.hash], ["2.17.0", "841bd1c2d0951f67e1c1cd4b560c3fbfd3d56ce35f06cf81a7566736f5fde011"])
  assert.equal(hashDeLaPunta("rcwl"), punta.hash)
  assert.equal(hashDeLaPunta("rcwl", { componentes: ["rcwl1601"], camposDePlaca: ["umbralAltoDeEntrada"] }), IDENTIDAD_2160.hash)
  assert.notEqual(hashDeLaPunta("rcwl", { componentes: ["rcwl1601"] }), IDENTIDAD_2160.hash, "el umbral de alto es semántico: entra al hash")
  assert.notEqual(hashDeLaPunta("rcwl", { camposDePlaca: ["umbralAltoDeEntrada"] }), IDENTIDAD_2160.hash, "la pieza nueva es semántica")
  const sinPieza = COMPONENTES_CATALOGO_MINIMO.filter((c) => c.id !== "rcwl1601")
  const hash = (placas) => sha256Hex(canonicalizarCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: sinPieza, placas, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }))
  // La cita no es semántica: cambiarla no cambia el hash.
  const otraCita = PLACAS_CATALOGO_MINIMO.map((p) => ({ ...p, umbralAltoDeEntrada: { ...p.umbralAltoDeEntrada, fuente: "otra" } }))
  assert.equal(hash(otraCita), hash(PLACAS_CATALOGO_MINIMO))
})

// ════════════════════════════════════════════════════════════════════════════════════
// Sin divisor, por dato
// ════════════════════════════════════════════════════════════════════════════════════

test("NIV-1 Echo entrega 3,3 V y la lógica es 3,3 V: no hace falta adaptar, en ESP32 ni en UNO; el HC-SR04 en ESP32 sigue pidiéndolo", () => {
  const c = K.tipoComponente("rcwl1601")
  assert.deepEqual(requiereAdaptacionDeNivel(c, "echo", placa(ESP32)), { requiere: false, entregada: 3.3, logica: 3.3 })
  assert.deepEqual(requiereAdaptacionDeNivel(c, "echo", placa(UNO)), { requiere: false, entregada: 3.3, logica: 5 })
  assert.equal(requiereAdaptacionDeNivel(K.tipoComponente("hcsr04"), "echo", placa(ESP32)).requiere, true)
})

test("NIV-2 ESP32: Echo directo al GPIO deja el proyecto LISTO, sin ningún bloqueante; la vista dibuja Echo al pin y VCC a 3V3", () => {
  const p = proyecto(armado({ fin: [regla] }))
  assert.deepEqual(bloqueantes(p), [])
  assert.equal(listo(p), true)
  const vista = proyectarVista(p, K.catalogo)
  const echo = vista.cables.find((c) => c.id === "cable-pin-cmp-0-echo")
  assert.deepEqual([echo.desde.pinSemantico, echo.hasta.componente, echo.hasta.terminal], ["GPIO18", "cmp-0", "echo"])
  const vcc = vista.cables.find((c) => c.id === "cable-riel-cmp-0-vcc")
  assert.equal(vcc.hasta.potencia.id, "3V3")
})

test("NIV-3 si alguien le pone el divisor igual, no se bloquea: sigue listo, la vista lo proyecta y (con revisión de prueba) genera", () => {
  const p = proyecto(armado({ extras: ["resistencia", "resistencia"], fin: [conectar(["cmp-0", "echo"], ["cmp-3", "a"]), conectar(["cmp-3", "b"], ["cmp-4", "a"]), regla] }))
  assert.deepEqual(bloqueantes(p), [])
  assert.equal(listo(p), true)
  assert.ok(proyectarVista(p, K.catalogo).componentes.some((c) => c.id === "cmp-4"))
  assert.equal(generarPrograma(p, K, { revisiones: REVISION_DE_PRUEBA }).ok, true)
})

// ════════════════════════════════════════════════════════════════════════════════════
// El divisor de más: aviso que no bloquea
// ════════════════════════════════════════════════════════════════════════════════════

// Decisión del dueño del 2026-12-06, literal: «sí a la 2, que avise sin bloquear, pero que el aviso
// diga claro que con el divisor puede no medir nada, no sólo medir mal». El número: Echo a 3,3 V
// por el divisor 1 kΩ / 2 kΩ queda en 2,2 V; el ESP32 lee alto desde 0,75 × VDD = 2,475 V (ESP32
// Series Datasheet v5.3, Tabla 5-3). El motor hace esa cuenta con el umbral que declara la placa.
//
// Por qué ya no alcanza con «el divisor sobra» (versión de 742f3ce): con un HC-SR04 y su divisor en
// el UNO, el divisor también sobra (Echo a 5 V, lógica de 5 V), y el aviso decía «puede quedar tan
// baja que la placa no la vea, y el sensor no mida nada». Era un aviso FALSO: el divisor deja ≈3,33 V
// y el UNO lee alto seguro desde 0,6 × 5 = 3,0 V (Microchip DS40002061B, Tabla 30-1, p. 322). Un
// hallazgo falso es peor que no avisar: ahora sólo avisa si la cuenta da debajo del umbral.
const conDivisor = (opciones = {}) =>
  armado({ ...opciones, extras: ["resistencia", "resistencia", ...(opciones.extras ?? [])], fin: [conectar(["cmp-0", "echo"], ["cmp-3", "a"]), conectar(["cmp-3", "b"], ["cmp-4", "a"]), regla] })
const divisorDeMas = (p) => validarProyecto(p, K.catalogo).filter((m) => m.codigo === "ADAPTACION_DE_NIVEL_DE_MAS")

test("AVI-1 RCWL-1601 con el divisor en Echo, en el ESP32: UN aviso (warning, no blocking) con las dos tensiones; el proyecto sigue listo", () => {
  const p = proyecto(conDivisor())
  const avisos = divisorDeMas(p)
  assert.equal(avisos.length, 1)
  const [m] = avisos
  assert.equal(m.severidad, "warning", "avisa sin bloquear (decisión 2 del dueño)")
  assert.equal(m.clasificacion, "representable")
  assert.equal(m.categoria, "componente")
  assert.equal(m.entidad.id, "cmp-0")
  assert.deepEqual(m.datos, { componente: "rcwl1601", requisito: "adaptacion-nivel", terminal: "echo", esperado: "resistencia", cantidad: 2, placa: ESP32, tensionEntregada: 3.3, tensionLogica: 3.3, tensionConDivisor: 2.2, umbralAlto: 2.475 })
  assert.equal(listo(p), true)
})

test("AVI-2 sin aviso cuando el divisor no está entero o no sobra: RCWL-1601 directo, RCWL-1601 con una sola resistencia, HC-SR04 con su divisor en el ESP32", () => {
  assert.deepEqual(divisorDeMas(proyecto(armado({ fin: [regla] }))), [], "Echo directo: nada que avisar")
  const una = proyecto(armado({ extras: ["resistencia"], fin: [conectar(["cmp-0", "echo"], ["cmp-3", "a"]), regla] }))
  assert.deepEqual(divisorDeMas(una), [], "una resistencia sola no es el divisor")
  const hc = proyecto(conDivisor({ tipo: "hcsr04" }))
  assert.deepEqual(divisorDeMas(hc), [], "en el clásico el divisor hace falta: no sobra")
  assert.deepEqual(bloqueantes(hc), [])
})

const PINES_UNO = { trig: "D7", echo: "D8", led: "D9" }

test("AVI-5 HC-SR04 con su divisor en el UNO: SIN aviso (≈3,33 V queda arriba de los 3,0 V que el UNO lee alto); el RCWL-1601 con divisor en el UNO, CON aviso (2,2 V debajo de 3,0 V)", () => {
  // El caso que en 742f3ce daba un aviso FALSO (ver el comentario de arriba).
  assert.equal(placa(UNO).umbralAltoDeEntrada.fraccionDeLogica, 0.6)
  assert.deepEqual(divisorDeMas(proyecto(conDivisor({ tipo: "hcsr04", idPlaca: UNO, pines: PINES_UNO }))), [])
  const [m] = divisorDeMas(proyecto(conDivisor({ idPlaca: UNO, pines: PINES_UNO })))
  assert.ok(m, "RCWL-1601 con divisor en el UNO: 2,2 V no llega a 3,0 V")
  assert.deepEqual([m.datos.tensionEntregada, m.datos.tensionLogica, m.datos.tensionConDivisor, m.datos.umbralAlto], [3.3, 5, 2.2, 3])
})

test("AVI-6 una placa que NO declara su umbral de alto: sin aviso, ni para el RCWL-1601 con divisor (sin dato no se afirma nada)", () => {
  const placasSinUmbral = PLACAS_CATALOGO_MINIMO.map(({ umbralAltoDeEntrada, ...resto }) => resto)
  const catalogo = construirCatalogo({ version: "9.9.9", componentes: COMPONENTES_CATALOGO_MINIMO, placas: placasSinUmbral, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex)
  for (const [idPlaca, pines] of [[ESP32, undefined], [UNO, PINES_UNO]]) {
    const p = proyecto(conDivisor({ idPlaca, ...(pines ? { pines } : {}) }), catalogo)
    assert.deepEqual(validarProyecto(p, catalogo).filter((m) => m.codigo === "ADAPTACION_DE_NIVEL_DE_MAS"), [], idPlaca)
  }
})

test("AVI-3 por dato, no por id: una pieza sintética con el mismo requisito y Echo al riel de 3,3 V avisa igual; con Echo al de 5 V, no (le hace falta)", () => {
  const base = { ...RCWL1601, id: "eco-sintetico" }
  const conVcc = (destino) => ({ ...base, terminales: base.terminales.map((t) => (t.id === "vcc" ? { ...t, destinoFijo: destino } : t)) })
  for (const [destino, esperado] of [["V3", 1], ["V5", 0]]) {
    const catalogo = construirCatalogo({ version: "9.9.9", componentes: [...COMPONENTES_CATALOGO_MINIMO, conVcc(destino)], placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex)
    const p = proyecto(conDivisor({ tipo: "eco-sintetico" }), catalogo)
    assert.equal(validarProyecto(p, catalogo).filter((m) => m.codigo === "ADAPTACION_DE_NIVEL_DE_MAS").length, esperado, destino)
  }
})

// AVI-4 se reescribió a propósito el 2026-12-06: fija el texto que propuso la revisión («la señal
// queda tan baja que la placa puede no verla, y el sensor no mide nada»), con la interpolación que ya
// había (el nombre de la pieza del anexo y el id del terminal, en minúscula).
test("AVI-4 el texto (PROPUESTO) dice que puede NO MEDIR NADA, no sólo medir mal, y qué hacer", () => {
  const p = proyecto(conDivisor())
  const m = proyectarVista(p, K.catalogo).motivos.find((x) => x.codigo === "ADAPTACION_DE_NIVEL_DE_MAS")
  assert.equal(
    m.explicacion,
    "El Sensor ultrasónico RCWL-1601 (3,3 V) ya trabaja a 3,3 V y no lleva divisor en echo. Con el divisor, la señal queda tan baja que la placa puede no verla, y el sensor no mide nada. Sacá las dos resistencias y uní echo directo al pin.",
  )
  assert.match(m.explicacion, /no mide nada/)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Echo en GPIO0 (catálogo 2.17.0, `bajoEnReposo`)
// ════════════════════════════════════════════════════════════════════════════════════

// El HC-SR04 bloquea Echo en GPIO0 desde la 2.16.0 (`echo-gpio0-arranque.test.mjs`). El RCWL-1601
// tiene el mismo protocolo: Echo está en bajo mientras no mide (INFERIDO, no medido), y sin divisor
// es la salida misma de Echo la que deja GPIO0 en bajo al arrancar. Antes de declarar el dato, con
// Echo en GPIO0 el proyecto quedaba LISTO con sólo el `PIN_STRAPPING` informativo.

test("ARR-1 RCWL-1601 con Echo en GPIO0 del ESP32: PIN_ARRANQUE_EN_BAJO bloqueante y representable, no queda listo y no hay programa ni con la revisión de prueba", () => {
  const p = proyecto(armado({ pines: { trig: "GPIO5", echo: "GPIO0", led: "GPIO4" }, fin: [regla] }))
  const dePin = validarProyecto(p, K.catalogo).filter((m) => m.entidad?.id === "cmp-0" && m.codigo.startsWith("PIN_"))
  assert.deepEqual(dePin.map((m) => [m.codigo, m.severidad, m.clasificacion]), [["PIN_ARRANQUE_EN_BAJO", "blocking", "representable"], ["PIN_STRAPPING", "info", "representable"]])
  assert.deepEqual(dePin[0].datos, { pin: "GPIO0", terminal: "echo", restriccion: "arranqueEnBajoSinPrograma" })
  assert.equal(listo(p), false)
  const r = generarPrograma(p, K, { revisiones: REVISION_DE_PRUEBA })
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
  assert.ok(r.error.datos.motivos.some((m) => m.codigo === "PIN_ARRANQUE_EN_BAJO"))
})

test("ARR-2 el dato está en Echo y no en Trig: Trig en GPIO0 sólo da el aviso informativo y queda listo; GPIO0 no se le ofrece a Echo", () => {
  const t = Object.fromEntries(K.tipoComponente("rcwl1601").terminales.map((x) => [x.id, x]))
  assert.equal(t.echo.bajoEnReposo, true)
  assert.equal(t.trig.bajoEnReposo, undefined)
  const p = proyecto(armado({ pines: { trig: "GPIO0", echo: "GPIO18", led: "GPIO4" }, fin: [regla] }))
  assert.deepEqual(validarProyecto(p, K.catalogo).filter((m) => m.entidad?.id === "cmp-0" && m.codigo.startsWith("PIN_")).map((m) => [m.codigo, m.datos.terminal]), [["PIN_STRAPPING", "trig"]])
  assert.equal(listo(p), true)
  assert.equal(K.pinesPermitidos(ESP32, "rcwl1601", "echo").some((x) => x.id === "GPIO0"), false)
  assert.ok(K.pinesPermitidos(ESP32, "rcwl1601", "echo").some((x) => x.id === "GPIO18"))
})

test("ARR-3 el alumno lee el mismo texto que con el HC-SR04, con el nombre del RCWL-1601", () => {
  const p = proyecto(armado({ pines: { trig: "GPIO5", echo: "GPIO0", led: "GPIO4" } }))
  const m = proyectarVista(p, K.catalogo).motivos.find((x) => x.codigo === "PIN_ARRANQUE_EN_BAJO")
  assert.equal(m.explicacion, "El Sensor ultrasónico RCWL-1601 (3,3 V) no puede ir al GPIO0: mientras no mide, deja ese pin en bajo, y si la placa arranca así entra en modo de descarga y tu programa no corre. Elegí otro pin.")
})

// ════════════════════════════════════════════════════════════════════════════════════
// ALIMENTACION_FUERA_DE_RIEL
// ════════════════════════════════════════════════════════════════════════════════════

test("RIEL-1 VCC del RCWL-1601 unido al VCC de un HC-SR04 (VIN): bloquea en las DOS piezas, con los rieles y las tensiones; no hay programa", () => {
  const p = proyecto(armado({ extras: ["hcsr04"], fin: [conectar(["cmp-0", "vcc"], ["cmp-3", "vcc"]), regla] }))
  const motivos = fueraDeRiel(p)
  assert.equal(motivos.length, 2)
  const delRcwl = motivos.find((m) => m.entidad.id === "cmp-0")
  assert.equal(delRcwl.severidad, "blocking")
  assert.equal(delRcwl.clasificacion, "representable", "bloquea el listo, no rechaza la operación: el proyecto sigue editable")
  assert.equal(delRcwl.categoria, "tecnica")
  assert.deepEqual(delRcwl.datos, { componente: "rcwl1601", terminal: "vcc", riel: "3V3", tension: 3.3, unidoA: "cmp-3", terminalUnido: "vcc", otroRiel: "VIN", otraTension: 5 })
  const delHc = motivos.find((m) => m.entidad.id === "cmp-3")
  assert.deepEqual([delHc.datos.riel, delHc.datos.otroRiel], ["VIN", "3V3"])
  assert.equal(listo(p), false)
  const r = generarPrograma(p, K, { revisiones: REVISION_DE_PRUEBA })
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
  assert.ok(r.error.datos.motivos.some((m) => m.codigo === "ALIMENTACION_FUERA_DE_RIEL"))
})

test("RIEL-2 en el UNO también: 3V3 contra 5V; y VCC unido a una masa (el cátodo de un LED) es otro riel", () => {
  const uno = proyecto(armado({ idPlaca: UNO, pines: { trig: "D7", echo: "D8", led: "D9" }, extras: ["hcsr04"], fin: [conectar(["cmp-0", "vcc"], ["cmp-3", "vcc"])] }))
  assert.deepEqual(fueraDeRiel(uno).find((m) => m.entidad.id === "cmp-0").datos.otroRiel, "5V")
  const aMasa = proyecto(armado({ fin: [conectar(["cmp-0", "vcc"], ["cmp-1", "catodo"])] }))
  assert.deepEqual(fueraDeRiel(aMasa).map((m) => [m.entidad.id, m.datos.otroRiel]), [["cmp-0", "GND"]])
})

test("RIEL-3 mismo riel no es error: dos RCWL-1601 con los VCC unidos, o un VCC de 3V3 unido a uno de VLOGICA en el ESP32 (es el mismo 3V3)", () => {
  const dos = proyecto(armado({ extras: ["rcwl1601"], fin: [conectar(["cmp-0", "vcc"], ["cmp-3", "vcc"])] }))
  assert.deepEqual(fueraDeRiel(dos), [])
  // El DHT22 va a VLOGICA: en el ESP32 es 3V3 (nada), en el UNO es 5V (bloquea). Lo decide el riel
  // de la placa, no el nombre del riel ni el id de la pieza.
  const esp = proyecto(armado({ extras: ["dht22"], fin: [conectar(["cmp-0", "vcc"], ["cmp-3", "vcc"])] }))
  assert.deepEqual(fueraDeRiel(esp), [])
  const uno = proyecto(armado({ idPlaca: UNO, pines: { trig: "D7", echo: "D8", led: "D9" }, extras: ["dht22"], fin: [conectar(["cmp-0", "vcc"], ["cmp-3", "vcc"])] }))
  assert.deepEqual(fueraDeRiel(uno).map((m) => [m.entidad.id, m.datos.riel, m.datos.otroRiel]).sort(), [["cmp-0", "3V3", "5V"], ["cmp-3", "5V", "3V3"]])
})

test("RIEL-4 sin placa no se emite nada (no se sabe a qué terminal de potencia va cada riel); unido a una pieza que no va a un riel, tampoco", () => {
  const sinPlaca = proyecto([["AgregarComponente", { tipo: "rcwl1601" }], ["AgregarComponente", { tipo: "hcsr04" }], conectar(["cmp-0", "vcc"], ["cmp-1", "vcc"])])
  assert.deepEqual(fueraDeRiel(sinPlaca), [])
  const aResistencia = proyecto(armado({ extras: ["resistencia"], fin: [conectar(["cmp-0", "vcc"], ["cmp-3", "a"])] }))
  assert.deepEqual(fueraDeRiel(aResistencia), [], "límite declarado: una pieza en el medio corta la búsqueda")
})

test("RIEL-5 la explicación (texto PROPUESTO) nombra las dos piezas y las dos tensiones", () => {
  const p = proyecto(armado({ extras: ["hcsr04"], fin: [conectar(["cmp-0", "vcc"], ["cmp-3", "vcc"])] }))
  const m = proyectarVista(p, K.catalogo).motivos.find((x) => x.codigo === "ALIMENTACION_FUERA_DE_RIEL" && x.entidad.id === "cmp-0")
  assert.equal(
    m.explicacion,
    "El Sensor ultrasónico RCWL-1601 (3,3 V) se alimenta de 3V3 (3,3 V), y su pata de alimentación (vcc) quedó unida al Sensor ultrasónico HC-SR04, que va a VIN (5 V). Así la pieza recibe otra tensión y dos alimentaciones de la placa quedan unidas. Sacá esa conexión.",
  )
})

// ════════════════════════════════════════════════════════════════════════════════════
// Sin firma no hay programa; con revisión de prueba, el MISMO backend
// ════════════════════════════════════════════════════════════════════════════════════

test("GEN-1 con el anexo REAL no hay programa: el proyecto está listo pero la pieza no está admitida (falta la revisión eléctrica humana)", () => {
  const p = proyecto(armado({ fin: [regla] }))
  assert.equal(listo(p), true, "control: lo que falta no es el armado")
  const r = generarPrograma(p, K)
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.ok(!("archivos" in r))
  const [informe] = r.error.datos.noAdmitidos
  assert.equal(informe.id, "rcwl1601")
  assert.ok(informe.problemas.includes("electrico: sin revisión eléctrica humana"), JSON.stringify(informe.problemas))
  assert.equal(REVISIONES_DE_COMPONENTE.some((x) => x.tipo === "rcwl1601"), false, "la fila entra al anexo DESPUÉS de la firma")
  assert.equal(admitirComponente(K, "rcwl1601").officiallySupported, false)
  assert.ok(!oficialmenteSoportados(K).includes("rcwl1601"))
  assert.deepEqual(generabilidad(K).componentes.find((c) => c.tipo === "rcwl1601").generableEn, [])
})

test("GEN-2 con revisión de prueba sale el programa por el MISMO backend: el driver es el mismo texto que el del HC-SR04 y lee los pines del RCWL-1601", () => {
  const rcwl = generarPrograma(proyecto(armado({ fin: [regla] })), K, { revisiones: REVISION_DE_PRUEBA })
  assert.equal(rcwl.ok, true, JSON.stringify(rcwl.error ?? null))
  const cpp = rcwl.archivos["src/main.cpp"]
  assert.match(cpp, /^static const uint8_t PIN_CMP_0_ECHO = 18;/m)
  assert.match(cpp, /^static const uint8_t PIN_CMP_0_TRIG = 5;/m)
  assert.match(cpp, /valida_cmp_0_echo = eco_leer\(PIN_CMP_0_ECHO, PIN_CMP_0_TRIG, datos_cmp_0_echo\);/)
  assert.match(cpp, /delayMicroseconds\(15\);/, "el disparo sigue en 15 µs (decisión 4 del dueño)")
  const hc = generarPrograma(proyecto(armado({ tipo: "hcsr04", extras: ["resistencia", "resistencia"], fin: [conectar(["cmp-0", "echo"], ["cmp-3", "a"]), conectar(["cmp-3", "b"], ["cmp-4", "a"]), regla] })), K)
  assert.equal(hc.ok, true)
  const driver = (texto) => texto.slice(texto.indexOf("// Driver del protocolo pulso-eco"), texto.indexOf("\n}\n", texto.indexOf("static bool eco_leer(")) + 3)
  assert.ok(driver(cpp).length > 500, "control: el recorte encontró el driver")
  assert.equal(driver(cpp), driver(hc.archivos["src/main.cpp"]))
  assert.equal(rcwl.archivos["platformio.ini"], hc.archivos["platformio.ini"])
})

test("GEN-3 codegen/ no nombra al rcwl1601 (el backend no sabe qué pieza es: guard A3)", () => {
  const dir = join(REPO, "opencode/codegen")
  for (const archivo of readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
    assert.doesNotMatch(readFileSync(join(dir, archivo), "utf8"), /rcwl/i, archivo)
  }
})

test("REG-1 el HC-SR04 genera EXACTAMENTE lo que generaba en c30d705, salvo el hash del catálogo en la cabecera", () => {
  // Huella tomada en c30d705 (catálogo 2.16.0) con este mismo proyecto: HC-SR04 con Trig GPIO5, Echo
  // GPIO18 por el divisor, LED en GPIO4 y «distancia < 20 cm». La primera versión de esta rama la
  // tomaba en b891b05 (2.5.0, 45b74f13…8709); al rehacerla sobre c30d705 se volvió a tomar ahí,
  // generando en ese árbol, porque la cabecera lleva el hash de la versión anterior.
  // En la integración del RCWL-1601 (catálogo 2.18.0, 2026-12-06) `CATALOGO_FIJADO.anterior` pasó a ser
  // la 2.5.0 de main: el hash que se pone en la cabecera es el de la 2.16.0, literal (`IDENTIDAD_2160`,
  // el de c30d705). Con el de la 2.5.0 daba exacto la huella de b891b05: el programa no cambia.
  const ANTES = { main: ["fb1aa3dcc4510d4cc87997509a510061786a28b7a3ee424614e6b167543c155d", 3695], ini: "b4ea2df4fc2401ec488b0254ff714176119e561447817a99631de64da7321fde" }
  const r = generarPrograma(proyecto(armado({ tipo: "hcsr04", extras: ["resistencia", "resistencia"], fin: [conectar(["cmp-0", "echo"], ["cmp-3", "a"]), conectar(["cmp-3", "b"], ["cmp-4", "a"]), regla] })), K)
  assert.equal(r.ok, true)
  const main = r.archivos["src/main.cpp"]
  assert.equal(main.split(K.catalogo.hash).length, 2, "el hash del catálogo está una sola vez")
  const conHashViejo = main.replace(K.catalogo.hash, IDENTIDAD_2160.hash)
  assert.deepEqual([sha(conHashViejo), conHashViejo.length], ANTES.main)
  assert.equal(sha(r.archivos["platformio.ini"]), ANTES.ini)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Dibujo y palabras
// ════════════════════════════════════════════════════════════════════════════════════

// Reescrito a propósito el 2026-12-06. Antes fijaba el dibujo prestado del HC-SR04 (`wokwi-hc-sr04`),
// que dice «HC-SR04» y tiene el cristal del clásico. Decisión del dueño, literal: «Del RCWL-1601: (a)
// en la 1, dibujo propio que diga RCWL-1601». El HC-SR04 sigue con el suyo.
test("VIS-1 se dibuja con `pb-rcwl1601` (pieza propia, ya no el dibujo del HC-SR04), con un ancla VERIFICADA por pata; el HC-SR04 sigue con `wokwi-hc-sr04`", () => {
  assert.equal(ELEMENTO_WOKWI_POR_TIPO.rcwl1601, "pb-rcwl1601")
  assert.equal(ELEMENTO_WOKWI_POR_TIPO.hcsr04, "wokwi-hc-sr04", "el clásico no cambia de dibujo")
  const anclas = K.tipoComponente("rcwl1601").terminales.map((t) => TERMINAL_WOKWI_POR_TIPO.rcwl1601[t.id])
  assert.deepEqual(anclas, PINES_VERIFICADOS_WOKWI["pb-rcwl1601"], "el orden de las patas del dibujo es el de la pieza")
  assert.deepEqual(anclas, ["VCC", "TRIG", "ECHO", "GND"])
  const r = K.representacionWokwi("componente", "rcwl1601")
  assert.equal(r.elemento, "pb-rcwl1601")
  assert.equal(r.assetId, "tecnia-piezas-propias")
  assert.equal(K.representacionWokwi("componente", "hcsr04").elemento, "wokwi-hc-sr04")
  assert.equal(K.nombre("componente", "rcwl1601"), "Sensor ultrasónico RCWL-1601 (3,3 V)")
  assert.equal(K.etiquetaDeTerminal("rcwl1601", "vcc"), "VCC (3,3 V)")
  for (const t of ["trig", "echo", "gnd"]) assert.equal(K.etiquetaDeTerminal("rcwl1601", t), K.etiquetaDeTerminal("hcsr04", t))
  const c = proyectarVista(proyecto(armado()), K.catalogo).componentes.find((x) => x.id === "cmp-0")
  assert.equal(c.nombre, "Sensor ultrasónico RCWL-1601 (3,3 V)")
  assert.equal(c.elementoWokwi, "pb-rcwl1601")
})

/** Corre piezas-tecnia.js con un customElements postizo y devuelve `pb-rcwl1601` dibujado. */
function rcwlDibujado() {
  const registro = new Map()
  const contexto = { customElements: { get: (n) => registro.get(n), define: (n, c) => registro.set(n, c) }, HTMLElement: class {} }
  vm.createContext(contexto)
  vm.runInContext(readFileSync(join(REPO, "opencode/tecniabot-web/piezas-tecnia.js"), "utf8"), contexto, { filename: "piezas-tecnia.js" })
  const Pieza = registro.get("pb-rcwl1601")
  assert.ok(Pieza, "piezas-tecnia.js no define pb-rcwl1601")
  const el = new Pieza()
  el.style = {}
  el.connectedCallback()
  return el
}

// El orden de las patas es lo que un alumno copia. Fuente: foto de Adafruit 4007-07 («Top view», la
// placa de frente con las patas abajo), serigrafía de izquierda a derecha «Vcc», «Trig», «Echo», «Gnd».
// Lo que se mide es la x de cada ancla, no el orden de la lista: una lista en orden con las x cruzadas
// dibujaría las patas cambiadas.
test("VIS-1b de izquierda a derecha, las anclas de `pb-rcwl1601` son VCC, TRIG, ECHO, GND (foto 4007-07), cada una sobre la punta de una pata y con su nombre escrito debajo; el rótulo dice RCWL-1601", () => {
  const el = rcwlDibujado()
  const pines = Array.from(el.pinInfo)
  const porX = [...pines].sort((a, b) => a.x - b.x).map((p) => p.name)
  assert.deepEqual(porX, ["VCC", "TRIG", "ECHO", "GND"], "el orden de las patas en el dibujo no es el de la placa real")
  assert.deepEqual(pines.map((p) => p.name), PINES_VERIFICADOS_WOKWI["pb-rcwl1601"])
  const svg = el.innerHTML
  assert.match(svg, /<svg width="140" height="112" viewBox="0 0 140 112"/, "SVG 1:1: pinInfo en píxeles desde el borde")
  const textos = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)]
  for (const p of pines) {
    assert.match(svg, new RegExp(`<circle cx="${p.x}" cy="${p.y}" r="3"`), `el pin ${p.name} no es la punta de una pata dibujada`)
    // La etiqueta visible: un <text> con el nombre de la pata, a la misma x y DEBAJO de la punta.
    const rotulo = textos.filter((m) => m[3] === p.name)
    assert.equal(rotulo.length, 1, `la pata ${p.name} no tiene su nombre escrito una vez en el dibujo`)
    assert.equal(Number(rotulo[0][1]), p.x, `el nombre ${p.name} no está debajo de su pata`)
    assert.ok(Number(rotulo[0][2]) > p.y, `el nombre ${p.name} no está debajo de la punta`)
  }
  // El rótulo de la pieza: una sola vez, arriba de las patas y en letra más grande que sus nombres.
  const rotuloPieza = textos.filter((m) => m[3] === "RCWL-1601")
  assert.equal(rotuloPieza.length, 1, "el dibujo no dice RCWL-1601")
  assert.ok(Number(rotuloPieza[0][2]) < Math.min(...pines.map((p) => p.y)), "el rótulo RCWL-1601 no está arriba")
  assert.match(rotuloPieza[0][0], /font-size="9" font-weight="bold"/, "el rótulo RCWL-1601 no se destaca")
  assert.doesNotMatch(svg, /HC-SR04/, "el dibujo propio no puede decir HC-SR04")
})

test("VIS-1c el pinInfo que leyó Chromium real (2026-12-06, dx = dy = 0) queda fijado acá y coincide con el archivo", () => {
  // Leído con `chromium --headless=new --dump-dom` (Chromium 153.0.8010.52) contra una página que carga
  // piezas-tecnia.js (sha256 del archivo = el de `procedencia.ts`) y vuelca `el.pinInfo`; el <svg>
  // arranca en el borde del elemento (dx = dy = 0). Si el dibujo cambia, este literal se vuelve a leer
  // en el navegador, no se edita a mano.
  const leidoEnChromium = [
    { name: "VCC", x: 31, y: 92, signals: [{ type: "power", signal: "VCC" }] },
    { name: "TRIG", x: 57, y: 92, signals: [] },
    { name: "ECHO", x: 83, y: 92, signals: [] },
    { name: "GND", x: 109, y: 92, signals: [{ type: "power", signal: "GND" }] },
  ]
  assert.deepEqual(JSON.parse(JSON.stringify(rcwlDibujado().pinInfo)), leidoEnChromium)
})

test("ADM-1 admitido en todo menos en lo eléctrico: la única falta es la revisión humana; con la de prueba, entra", () => {
  const sin = admitirComponente(K, "rcwl1601")
  assert.deepEqual(sin.flags, { semantico: true, electrico: false, representacion: { wokwi: true }, acciones: null, pedagogia: true, procedencia: true })
  assert.deepEqual(sin.problemas, ["electrico: sin revisión eléctrica humana"])
  const con = admitirComponente(K, "rcwl1601", REVISION_DE_PRUEBA)
  assert.equal(con.officiallySupported, true, JSON.stringify(con.problemas))
})

test("ADM-2 construir el catálogo con la pieza deja las dos constantes compartidas congeladas y aisladas (mutar una no toca la otra)", () => {
  const catalogo = construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: COMPONENTES_CATALOGO_MINIMO, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex)
  const lectura = catalogo.obtenerComponente("rcwl1601").capacidades[0].lectura
  assert.ok(Object.isFrozen(lectura))
  assert.throws(() => {
    "use strict"
    lectura.periodoMinimo = null
  })
  assert.deepEqual(catalogo.obtenerComponente("hcsr04").capacidades[0].lectura.periodoMinimo, { valor: 0.1, unidad: "segundo", magnitud: "tiempo" })
})
