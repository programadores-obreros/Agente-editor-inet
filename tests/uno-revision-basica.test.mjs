// Corte U-2 — el Arduino UNO queda revisado como placa, con cuatro piezas simples: LED,
// resistencia, pulsador e interruptor.
//
// QUÉ ESTABA MAL. El UNO estaba en el catálogo, se dibujaba y se cableaba, pero no tenía revisión
// eléctrica humana: `generarPrograma` rechazaba cualquier proyecto en esa placa con
// `CODEGEN_NO_ADMITIDO` y la ventana decía «esta versión todavía no programa la placa «Arduino
// UNO»». El generador ya sabía hacer el programa (lo probaban tests con revisiones de prueba); lo
// que faltaba era que una persona firmara los hechos eléctricos.
//
// QUÉ CAMBIÓ. `opencode/conocimiento/anexos/revision-electrica.ts` gana una entrada de placa y
// cuatro pares, con los textos que el dueño firmó el 2026-12-04 (Design Gate UNO, §3.1 y §3.2).
// Es dato de madurez: el hash del catálogo NO cambia (sigue en 2.8.0).
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa (cada una se mutó después del commit):
//   1. la entrada de la placa existe, es una sola, la firma una persona  → sacarla, vaciar `revisadoPor`, poner `auto`
//   2. cada par existe, es uno solo, lo firma una persona                 → sacar cada par, vaciar, `auto`
//   3. los textos conservan lo que el dueño firmó (fragmentos clave)       → cambiar un fragmento de cada texto
//   4. lo que los textos dicen que HACE Tecnia Bot es lo que hace el motor → cambiar el texto o el motor
//   5. pulsador + LED con su resistencia en UNO genera con el anexo REAL   → sacar la placa o un par
//   6. `generabilidad` lista al UNO para las cuatro y para ninguna otra    → sacar un par, o revisar de más
//   7. ultrasónico y DHT en UNO siguen SIN programa, y el motivo
//      nombra la pieza, no la placa                                        → revisar de más, o sacar la placa
//
// CORTE U-5 (2026-12-04, el mismo día). Los puntos 6 y 7 decían «ultrasónico, DHT y servo»: el
// servo estaba en la lista de lo que NO entró. El dueño firmó después el par (servo-sg90,
// arduino-uno), así que el servo salió de `SIN_REVISAR_EN_UNO` y pasó a `REVISADA_EN_U5`. Se
// reescribió a propósito: el test 6 ahora afirma que el UNO tiene revisadas las cuatro de U-2 MÁS
// el servo (y ninguna otra), y el caso del servo del test 7 se fue; lo que el servo hace en UNO con
// el anexo real se prueba en `uno-servo-revision.test.mjs`.
//
// SOBRE EL PUNTO 4. La oración de D0, D1 y D13 del texto de la placa se corrigió ANTES de entrar.
// La del diseño decía «Tecnia Bot no los ofrece en el reparto automático y avisa si se eligen a
// mano», y con una SALIDA en D13 (un LED) el motor no avisa nada: es a propósito (corte U-1, el
// LED de la placa no le cambia nada a una salida). Un texto firmado que promete un aviso que no
// sale es un OK falso por escrito. El dueño aprobó la redacción nueva el mismo día. El test 4
// ata esa oración, y las de los pares, a `pinesPermitidos` del conocimiento real: si mañana el
// motor cambia cuándo avisa, o alguien retoca el texto, se pone rojo.
//
// LO QUE ESTE ARCHIVO NO PRUEBA. Nada de esto se probó en una placa (deudas UNO-PLACA-01,
// UNO-RIEL-01, UNO-LED-SUMA-01). La compilación real para el UNO está en
// `codegen-uno-compilacion.test.mjs` (opt-in, como las del ESP32). La revisión vale para el R3
// original; el alias `arduino uno clon` apunta a la misma placa y es una decisión abierta.

import { test } from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirPlaca, admitirComponente, compatibilidadRevisada, esRevisorHumano, oficialmenteSoportados, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE, REVISIONES_DE_PLACA } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { porQueNoHayPrograma } = await import(join(REPO, "opencode/codegen/por-que-no-hay-programa.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const UNO = "arduino-uno"
const ESP32 = "esp32-devkit-v1"
const REVISADAS = ["led", "resistencia", "pulsador", "interruptor"]
/** Revisada en el UNO por un corte posterior (U-5): no es de este archivo, pero el test 6 la cuenta. */
const REVISADA_EN_U5 = ["servo-sg90"]
const SIN_REVISAR_EN_UNO = ["dht22", "dht11", "hcsr04"]
/** CK-FAMILIA-A: revisadas en ESP32 DevKit V1 y en ninguna otra placa. */
const FAMILIA_A_SOLO_ESP32 = ["sensor-inclinacion", "final-de-carrera", "reed", "boya"]
/** CK-FAMILIA-C: la llave con transistor (buzzer, transistor y diodo), revisada sólo en ESP32 DevKit V1.
 *  REESCRITO a propósito (fila C7, 2026-12-05): suma el ventilador, firmado también sólo en ESP32;
 *  cae del mismo lado en el UNO (no generable). */
const LLAVE_SOLO_ESP32 = ["buzzer-activo-5v", "transistor-pn2222a", "diodo-1n4007", "ventilador-5v"]
/** CK-FAMILIA-D: el potenciómetro y la LDR sueltos, revisados en ESP32 DevKit V1 y en ninguna otra placa. */
const FAMILIA_D_SOLO_ESP32 = ["potenciometro", "ldr"]
/** CK-LM35 (corte L4, 2026-12-06): el LM35 suelto, revisado en ESP32 DevKit V1 y en ninguna otra placa. */
const LM35_SOLO_ESP32 = ["lm35"]

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops) {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-uno-u2", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo
const conectar = (desde, hasta) => ["Conectar", { desde: { componente: desde[0], terminal: desde[1] }, hasta: { componente: hasta[0], terminal: hasta[1] } }]
const cerrado = (tipo) => K.estadosDeEntrada(tipo).find((e) => e.valor === "verdadero").condicion

/** UNO + entrada de contacto (cmp-0) + LED (cmp-1) con su resistencia (cmp-2): «mientras esté apretado, el LED prende». */
const entradaPrendeLed = (tipoEntrada, pinEntrada = "D2", pinLed = "D7") =>
  proyecto([
    ["SetPlaca", { placa: UNO }],
    ["AgregarComponente", { tipo: tipoEntrada }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: pinEntrada }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: pinLed }],
    conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...cerrado(tipoEntrada) }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ])

/** El anexo real sin las revisiones que cumplan `sacar`. */
const anexoSin = (sacar) => ({ placas: REVISIONES_DEL_ANEXO.placas.filter((r) => !sacar(r)), componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !sacar(r)) })
const esLaPlaca = (r) => r.tipo === undefined && r.placa === UNO
const esElPar = (tipo) => (r) => r.tipo === tipo && r.placa === UNO

// ════════════════════════════════════════════════════════════════════════════════════
// 1-3. El anexo: quién firmó y qué firmó
// ════════════════════════════════════════════════════════════════════════════════════

test("1. la placa tiene UNA revisión eléctrica, firmada por una persona, para el R3 original y con la fecha del corte", () => {
  const revisiones = REVISIONES_DE_PLACA.filter((r) => r.placa === UNO)
  assert.equal(revisiones.length, 1)
  const [r] = revisiones
  assert.equal(r.revisadoPor, "revisión humana de Alejandro Palestrini (U-2, Arduino UNO R3 original, 2026-12-04)")
  assert.equal(esRevisorHumano(r.revisadoPor), true)
  const informe = admitirPlaca(K, UNO)
  assert.deepEqual(informe.problemas, [])
  assert.equal(informe.flags.electrico, true)
  assert.equal(informe.officiallySupported, true)
  assert.ok(oficialmenteSoportados(K).includes(UNO))
  // Y es ESA entrada la que lo sostiene: con un revisor vacío o automático, o sin ella, se cae.
  for (const malo of ["", "auto"]) {
    const conMalo = { componentes: REVISIONES_DEL_ANEXO.componentes, placas: REVISIONES_DEL_ANEXO.placas.map((x) => (x.placa === UNO ? { ...x, revisadoPor: malo } : x)) }
    assert.equal(admitirPlaca(K, UNO, conMalo).officiallySupported, false, `revisadoPor = "${malo}"`)
  }
  assert.deepEqual(admitirPlaca(K, UNO, anexoSin(esLaPlaca)).problemas, ["electrico: sin revisión eléctrica humana"])
})

const FIRMA_DE_CADA_PAR = {
  led: "revisión humana de Alejandro Palestrini (U-2, LED con resistencia en Arduino UNO R3, 2026-12-04)",
  resistencia: "revisión humana de Alejandro Palestrini (U-2, 2026-12-04)",
  pulsador: "revisión humana de Alejandro Palestrini (U-2, pulsador en Arduino UNO R3, 2026-12-04)",
  interruptor: "revisión humana de Alejandro Palestrini (U-2, interruptor en Arduino UNO R3, 2026-12-04)",
}

for (const tipo of REVISADAS) {
  test(`2. (${tipo}, arduino-uno) tiene UNA revisión, firmada por una persona, y el par queda revisado por ella`, () => {
    const revisiones = REVISIONES_DE_COMPONENTE.filter(esElPar(tipo))
    assert.equal(revisiones.length, 1)
    assert.equal(revisiones[0].revisadoPor, FIRMA_DE_CADA_PAR[tipo])
    assert.equal(esRevisorHumano(revisiones[0].revisadoPor), true)
    assert.equal(compatibilidadRevisada(tipo, UNO), true)
    assert.equal(admitirComponente(K, tipo).officiallySupported, true)
    // Es ESE par: la revisión del mismo tipo en el ESP32 no lo cubre.
    assert.equal(compatibilidadRevisada(tipo, UNO, anexoSin(esElPar(tipo))), false)
    assert.equal(compatibilidadRevisada(tipo, ESP32, anexoSin(esElPar(tipo))), true)
    for (const malo of ["", "auto"]) {
      const conMalo = { placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.map((x) => (esElPar(tipo)(x) ? { ...x, revisadoPor: malo } : x)) }
      assert.equal(compatibilidadRevisada(tipo, UNO, conMalo), false, `revisadoPor = "${malo}"`)
    }
  })
}

// Los fragmentos son lo que la revisión NO puede perder: los números que se aprobaron, los
// límites que se declararon y lo que se dijo que NO se sabe o NO se hace. Mismo enfoque que el
// ADM-2 del ultrasónico (`ck-hcsr04.test.mjs`) y del servo.
const FRAGMENTOS = {
  placa: [
    "nucleo/placas.ts::PLACA_ARDUINO_UNO",
    "Vale para el Arduino UNO R3 original (SKU A000066",
    "R3 original",
    "un clon puede diferir",
    "no queda cubierto sin mirarlo",
    "lee alto desde 3,0 V y bajo hasta 1,5 V",
    "20 mA garantizados, 40 mA de máximo absoluto",
    "no más de 150 mA entre D0–D4 y A0–A5, no más de 150 mA entre D5–D13",
    "200 mA de máximo absoluto para todo el chip",
    "0,5 A a 23 °C",
    "7 a 12 V recomendados, 20 V de máximo absoluto",
    "El pin 3V3 entrega 50 mA como máximo",
    "Tecnia Bot no los ofrece en el reparto automático.",
    "Si se eligen a mano, avisa siempre en D0 y D1",
    "en D13 sólo cuando lo que se conecta es una entrada",
    "como salida D13 funciona igual",
    "no sirve como señal de servo",
    "Pull-up interno de 20 a 50 kΩ",
    "32 256 bytes de programa y 2 048 de RAM",
    "UNO-RIEL-01",
    "No se probó en una placa real",
    "UNO-PLACA-01",
  ],
  led: [
    "nucleo/catalogo-datos.ts::LED",
    "220 Ω",
    "unos 14 mA con un LED rojo",
    "el LED del kit no está identificado",
    "no se conecta nunca un LED directo",
    "no más de 8 LED",
    "unos 113 mA con LED rojos, calculado",
    "Tecnia Bot no cuenta los LED ni lo impide",
    "UNO-LED-SUMA-01",
    "UNO-SHIELD-01",
  ],
  resistencia: ["nucleo/catalogo-datos.ts::RESISTENCIA", "unos 44 mW", "220 Ω a 14 mA", "la potencia nominal de las resistencias del kit no tiene fuente"],
  pulsador: [
    "nucleo/catalogo-datos.ts::PULSADOR",
    "contacto seco",
    "pull-up interno",
    "sin resistencia externa",
    "Suelto → el pin queda en alto; apretado → en bajo",
    "0,10 a 0,25 mA",
    "en placas sin seguidor el pull-up no alcanza a levantar el pin",
    "quedan fuera del reparto automático; si se eligen a mano, Tecnia Bot avisa y no lo impide",
    "No cubre un módulo pulsador de tres patas",
  ],
  interruptor: [
    "nucleo/catalogo-datos.ts::INTERRUPTOR",
    "interruptor mecánico pasivo de estado mantenido, contacto seco",
    "abierto → pin en ALTO, cerrado → pin a GND",
    "estadoBooleano verdadero = contacto cerrado",
    "0,10 a 0,25 mA",
    "D0, D1 y D13 quedan fuera del reparto automático; si se eligen a mano, Tecnia Bot avisa y no lo impide",
    "No vale para un módulo con alimentación propia o salida activa",
  ],
}
const evidenciaDe = (que) => (que === "placa" ? REVISIONES_DE_PLACA.find((r) => r.placa === UNO) : REVISIONES_DE_COMPONENTE.find(esElPar(que)))?.evidencia

for (const [que, fragmentos] of Object.entries(FRAGMENTOS)) {
  test(`3. el texto firmado de «${que}» conserva sus fragmentos clave`, () => {
    const evidencia = evidenciaDe(que)
    assert.equal(typeof evidencia, "string", `no hay revisión de «${que}» para el UNO`)
    for (const fragmento of fragmentos) assert.ok(evidencia.includes(fragmento), `la revisión de «${que}» perdió: ${fragmento}`)
  })
}

test("3b. la oración vieja de D13 («avisa si se eligen a mano», sin distinguir la salida) no vuelve al texto de la placa", () => {
  assert.ok(!evidenciaDe("placa").includes("y avisa si se eligen a mano"), "esa oración prometía un aviso que el motor no da con una salida en D13")
})

// ════════════════════════════════════════════════════════════════════════════════════
// 4. Lo que los textos dicen que Tecnia Bot HACE, contra el motor
// ════════════════════════════════════════════════════════════════════════════════════

const TERMINAL = { led: "anodo", pulsador: "senal", interruptor: "senal" }
const ofertaDe = (tipo, pin) => K.pinesPermitidos(UNO, tipo, TERMINAL[tipo]).find((p) => p.id === pin)

test("4. D0, D1 y D13: fuera del reparto automático; a mano, avisa siempre en D0 y D1, y en D13 sólo con una entrada", () => {
  for (const tipo of Object.keys(TERMINAL)) {
    for (const pin of ["D0", "D1", "D13"]) {
      const oferta = ofertaDe(tipo, pin)
      // «Si se eligen a mano» y «no lo impide»: el pin se sigue ofreciendo (un bloqueo lo sacaría
      // de la lista), pero nunca como recomendado.
      assert.ok(oferta, `${tipo}: ${pin} se puede elegir a mano`)
      assert.equal(oferta.recomendado, false, `${tipo}: ${pin} no entra al reparto automático`)
    }
    // «avisa siempre en D0 y D1»
    for (const pin of ["D0", "D1"]) assert.deepEqual(ofertaDe(tipo, pin).avisos, ["PIN_UART_USB"], `${tipo} en ${pin}`)
    // Los otros once digitales no avisan nada: el aviso es de esos tres pines.
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) assert.deepEqual(ofertaDe(tipo, `D${n}`).avisos, [], `${tipo} en D${n}`)
  }
  // «en D13 sólo cuando lo que se conecta es una entrada; como salida D13 funciona igual»
  assert.deepEqual(ofertaDe("led", "D13").avisos, [], "un LED (salida) en D13 no da ningún aviso")
  assert.deepEqual(ofertaDe("pulsador", "D13").avisos, ["PIN_LED_DE_PLACA"])
  assert.deepEqual(ofertaDe("interruptor", "D13").avisos, ["PIN_LED_DE_PLACA"])
  // El dato del que sale esa diferencia: la dirección del terminal, no el nombre de la pieza.
  assert.equal(K.terminales("led").find((t) => t.id === "anodo").direccion, "salida")
  for (const tipo of ["pulsador", "interruptor"]) assert.equal(K.terminales(tipo).find((t) => t.id === "senal").direccion, "entrada")
})

test("4b. «avisa y no lo impide»: con el pulsador en D13 (o en D0) el proyecto sigue listo y se genera el programa", () => {
  for (const pin of ["D13", "D0"]) {
    const p = entradaPrendeLed("pulsador", pin)
    const motivos = validarProyecto(p, K.catalogo).filter((m) => m.datos?.pin === pin)
    assert.ok(motivos.length > 0, `${pin}: hay aviso`)
    assert.ok(motivos.every((m) => m.severidad === "warning"), `${pin}: es un aviso, no un bloqueo`)
    assert.equal(listo(p), true, pin)
    assert.equal(generarPrograma(p, K).ok, true, pin)
  }
})

test("4c. el LED: el motor exige la resistencia de 220 Ω que el texto aprueba, y NO cuenta los LED (el tope de 8 es sólo declarado)", () => {
  const led = K.tipoComponente("led")
  assert.deepEqual(led.requisitos.map((r) => [r.tipo, r.enTerminal, r.spec.valor.valor, r.spec.valor.unidad]), [["resistencia-serie", "anodo", 220, "ohm"]])
  // «no se conecta nunca un LED directo»: sin la resistencia el proyecto no está listo.
  const sinResistencia = proyecto([["SetPlaca", { placa: UNO }], ["AgregarComponente", { tipo: "led" }], ["AsignarPin", { componente: "cmp-0", terminal: "anodo", pin: "D7" }]])
  assert.ok(validarProyecto(sinResistencia, K.catalogo).some((m) => m.severidad === "blocking" && m.datos?.requisito === "resistencia-serie"))
  // «Tecnia Bot no cuenta los LED ni lo impide»: nueve LED en el UNO no levantan ningún motivo
  // por ser nueve. Si algún día el motor los cuenta, este test avisa que el texto quedó viejo.
  assert.equal(led.maximoPorProyecto, undefined)
  const pines = ["D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10"]
  const nueve = proyecto([
    ["SetPlaca", { placa: UNO }],
    ...pines.flatMap(() => [["AgregarComponente", { tipo: "led" }], ["AgregarComponente", { tipo: "resistencia" }]]),
    ...pines.flatMap((pin, i) => [["AsignarPin", { componente: `cmp-${2 * i}`, terminal: "anodo", pin }], conectar([`cmp-${2 * i + 1}`, "a"], [`cmp-${2 * i}`, "anodo"])]),
  ])
  assert.equal(nueve.componentes.filter((c) => c.tipo === "led").length, 9)
  assert.deepEqual(validarProyecto(nueve, K.catalogo).filter((m) => m.severidad === "blocking"), [])
})

// ════════════════════════════════════════════════════════════════════════════════════
// 5. Llega a programa, con el anexo real
// ════════════════════════════════════════════════════════════════════════════════════

test("5. pulsador + LED con su resistencia en UNO genera el programa con las revisiones REALES (sin inyectar nada)", () => {
  const p = entradaPrendeLed("pulsador")
  assert.equal(listo(p), true)
  const r = generarPrograma(p, K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.equal(r.environment, UNO)
  const ini = r.archivos["platformio.ini"]
  assert.match(ini, /^\[env:arduino-uno\]$/m)
  assert.match(ini, /^board = uno$/m)
  assert.match(ini, /^platform = atmelavr@5\.2\.0$/m)
  assert.match(ini, /^framework = arduino$/m)
  const cpp = r.archivos["src/main.cpp"]
  assert.match(cpp, /PIN_CMP_0_SENAL = 2;/)
  assert.match(cpp, /PIN_CMP_1_ANODO = 7;/)
  assert.match(cpp, /pinMode\(PIN_CMP_0_SENAL, INPUT_PULLUP\)/)
  assert.match(cpp, /pinMode\(PIN_CMP_1_ANODO, OUTPUT\)/)
})

test("5b. interruptor + LED con su resistencia en UNO también genera con las revisiones reales", () => {
  const r = generarPrograma(entradaPrendeLed("interruptor"), K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.equal(r.environment, UNO)
})

test("5c. cada revisión sostiene lo suyo: sin la de la placa o sin la de un par, el mismo proyecto no genera y dice cuál falta", () => {
  const p = entradaPrendeLed("pulsador")
  const noAdmitidosSin = (sacar) => {
    const r = generarPrograma(p, K, { revisiones: anexoSin(sacar) })
    assert.equal(r.ok, false)
    assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
    assert.equal("archivos" in r, false)
    return r.error.datos.noAdmitidos.map((x) => `${x.kind}:${x.id}`)
  }
  assert.deepEqual(noAdmitidosSin(esLaPlaca), [`placa:${UNO}`])
  for (const tipo of ["led", "pulsador", "resistencia"]) assert.deepEqual(noAdmitidosSin(esElPar(tipo)), [`componente:${tipo}`])
  const conInterruptor = generarPrograma(entradaPrendeLed("interruptor"), K, { revisiones: anexoSin(esElPar("interruptor")) })
  assert.deepEqual(conInterruptor.error?.datos.noAdmitidos.map((x) => `${x.kind}:${x.id}`), ["componente:interruptor"])
})

// REESCRITO A PROPÓSITO en el corte de la familia A: decía «sigue en 2.8.0» con el literal. El
// catálogo subió a 2.9.0 por las cuatro piezas nuevas, no por estas revisiones; se compara contra
// la identidad fijada, que es la fuente única.
test("5d. estas revisiones no tocan la identidad del catálogo: es la fijada, con su hash", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
})

// ════════════════════════════════════════════════════════════════════════════════════
// 6. Generabilidad: lo que el agente lee antes de planificar
// ════════════════════════════════════════════════════════════════════════════════════

test("6. `generabilidad` lista al UNO para LED, resistencia, pulsador e interruptor (y, desde U-5, para el servo), y sigue sin listarlo para ultrasónico y DHT", () => {
  const g = generabilidad(K)
  assert.deepEqual(g.placas.find((p) => p.placa === UNO), { placa: UNO, admitida: true, problemas: [] })
  const de = (tipo) => g.componentes.find((c) => c.tipo === tipo)
  for (const tipo of REVISADAS) {
    assert.deepEqual(de(tipo).generableEn, [ESP32, UNO], tipo)
    assert.deepEqual(de(tipo).porPlaca.find((a) => a.placa === UNO), { placa: UNO, admitido: true, problemas: [] }, tipo)
  }
  assert.deepEqual(de("led").acciones.map((a) => [a.accion, a.generableEn]), [["encender", [ESP32, UNO]], ["apagar", [ESP32, UNO]]])
  for (const tipo of ["pulsador", "interruptor"]) assert.deepEqual(de(tipo).capacidades.map((c) => [c.capacidad, c.generableEn]), [["estadoBooleano", [ESP32, UNO]]], tipo)
  for (const tipo of SIN_REVISAR_EN_UNO) {
    assert.deepEqual(de(tipo).generableEn, [ESP32], tipo)
    const enUno = de(tipo).porPlaca.find((a) => a.placa === UNO)
    assert.equal(enUno.admitido, false, tipo)
    assert.deepEqual(enUno.problemas, [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`], tipo)
    for (const k of [...de(tipo).capacidades, ...de(tipo).acciones]) assert.ok(!k.generableEn.includes(UNO), `${tipo}: ${k.capacidad ?? k.accion}`)
  }
  // La lista de piezas de este test es TODO lo que el catálogo tiene con revisión en alguna placa:
  // si entra una pieza nueva, hay que decidir acá de qué lado cae en el UNO.
  // CK-FAMILIA-A: entraron las cuatro de contacto seco, revisadas SÓLO en ESP32; caen del lado de
  // las que no tienen revisión en el UNO (lo prueba `familia-a-contacto.test.mjs`, GEN-1).
  // CK-FAMILIA-D (2026-12-05): entraron el potenciómetro y la LDR sueltos, revisados SÓLO en ESP32;
  // caen del mismo lado (en el UNO, además, no hay conversor: `familia-d-revision.test.mjs`, 5).
  // CK-LM35 (corte L4, 2026-12-06): entró el LM35, revisado SÓLO en ESP32; cae del mismo lado (en el
  // UNO no hay conversor en milivoltios: `lm35-esp32.test.mjs`, GEN-1).
  const conRevision = [...new Set(REVISIONES_DE_COMPONENTE.map((r) => r.tipo))].sort()
  // CK-FAMILIA-C (2026-12-05): entraron las tres piezas de la llave, revisadas SÓLO en ESP32 (el UNO
  // no entra en esa firma); caen del mismo lado que la familia A (lo prueba `familia-c-revision.test.mjs`).
  assert.deepEqual(conRevision, [...REVISADAS, ...REVISADA_EN_U5, ...SIN_REVISAR_EN_UNO, ...FAMILIA_A_SOLO_ESP32, ...LLAVE_SOLO_ESP32, ...FAMILIA_D_SOLO_ESP32, ...LM35_SOLO_ESP32].sort())
  for (const tipo of [...FAMILIA_A_SOLO_ESP32, ...LLAVE_SOLO_ESP32, ...FAMILIA_D_SOLO_ESP32, ...LM35_SOLO_ESP32]) {
    assert.deepEqual(de(tipo).generableEn, [ESP32], tipo)
    assert.equal(de(tipo).porPlaca.find((a) => a.placa === UNO).admitido, false, tipo)
  }
  // U-5: acá decía `[...REVISADAS]` («sólo las cuatro de este corte»). Entró el servo, firmado.
  assert.deepEqual([...new Set(REVISIONES_DE_COMPONENTE.filter((r) => r.placa === UNO).map((r) => r.tipo))].sort(), [...REVISADAS, ...REVISADA_EN_U5].sort(), "en el UNO sólo están revisadas las cuatro de U-2 y el servo de U-5")
  for (const tipo of REVISADA_EN_U5) {
    assert.deepEqual(de(tipo).generableEn, [ESP32, UNO], tipo)
    assert.deepEqual(de(tipo).porPlaca.find((a) => a.placa === UNO), { placa: UNO, admitido: true, problemas: [] }, tipo)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// 7. Lo que NO entró: ultrasónico y DHT en UNO (el servo entró en U-5: ver el encabezado)
// ════════════════════════════════════════════════════════════════════════════════════

const mayorA = (capacidad, valor, unidad, magnitud) => ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad, comparador: ">", umbral: { valor, unidad, magnitud } }, entonces: { actuador: "cmp-1", accion: "encender" } } }]
/** UNO + sensor (cmp-0) + LED (cmp-1, D7) con su resistencia (cmp-2), los pines del sensor y la regla. */
const sensorPrendeLed = (tipo, pinesDelSensor, regla) =>
  proyecto([
    ["SetPlaca", { placa: UNO }],
    ["AgregarComponente", { tipo }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ...Object.entries(pinesDelSensor).map(([terminal, pin]) => ["AsignarPin", { componente: "cmp-0", terminal, pin }]),
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "D7" }],
    conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
    regla,
  ])
const PROYECTOS_QUE_NO_ENTRARON = {
  dht22: () => sensorPrendeLed("dht22", { senal: "D2" }, mayorA("temperatura", 30, "celsius", "temperatura")),
  dht11: () => sensorPrendeLed("dht11", { senal: "D2" }, mayorA("temperatura", 30, "celsius", "temperatura")),
  // En el UNO el ultrasónico va directo (5 V sobre 5 V): el proyecto queda listo sin divisor.
  hcsr04: () => sensorPrendeLed("hcsr04", { trig: "D4", echo: "D8" }, mayorA("distancia", 20, "cm", "distancia")),
}

for (const tipo of SIN_REVISAR_EN_UNO) {
  test(`7. un proyecto en UNO con ${tipo} sigue SIN programa, y el motivo nombra la pieza, no la placa`, () => {
    const p = PROYECTOS_QUE_NO_ENTRARON[tipo]()
    // La precondición: el proyecto está listo. Si no lo estuviera, el rechazo sería por otra cosa.
    assert.equal(listo(p), true, JSON.stringify(validarProyecto(p, K.catalogo).filter((m) => m.severidad === "blocking")))
    const r = generarPrograma(p, K)
    assert.equal(r.ok, false)
    assert.equal("archivos" in r, false)
    assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
    // Sólo la pieza: ni la placa ni el LED ni la resistencia ni el pulsador (que sí están revisados).
    assert.deepEqual(r.error.datos.noAdmitidos, [{ kind: "componente", id: tipo, problemas: [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`] }])
    const nombre = K.nombre("componente", tipo)
    assert.equal(typeof nombre, "string")
    const texto = porQueNoHayPrograma(r.error, { proyecto: p, conocimiento: K })
    assert.equal(texto, `Todavía no hay programa: esta versión de Tecnia Bot todavía no programa «${nombre}» con la placa «Arduino UNO». El montaje y las reglas siguen valiendo.`)
    assert.doesNotMatch(texto, /no programa la placa/, "no le echa la culpa a la placa")
    assert.doesNotMatch(texto, /CODEGEN|cmp-|arduino-uno/)
  })
}
