// Corte U-5 — el micro servo SG90 queda revisado en el Arduino UNO, y con eso llega a programa.
//
// QUÉ ESTABA MAL. El corte anterior (U-5a) le dio al UNO el backend del servo: el temporizador de
// 16 bits a mano, sin librería, sólo por D9 y D10. Pero el par (servo-sg90, arduino-uno) no tenía
// revisión eléctrica humana, así que con el anexo real un servo en UNO seguía sin programa
// (`CODEGEN_NO_ADMITIDO`, por la pieza). Faltaba que una persona firmara los hechos eléctricos.
//
// QUÉ CAMBIÓ. El dueño firmó la revisión el 2026-12-04 y aprobó, el mismo día, el texto que lee
// el alumno cuando el servo está en un pin que no sirve. `conocimiento/anexos/revision-electrica.ts`
// gana UN par. Es dato de madurez: el hash del catálogo NO cambia (sigue en 2.8.0).
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa (cada una se mutó después del commit):
//   1. el par existe, es uno solo, lo firma una persona                 → sacarlo, vaciar `revisadoPor`, poner `auto`
//   2. el texto es el que el dueño firmó, sin cambiar una palabra        → cambiar cada fragmento clave
//   3. lo que el texto dice que HACE el sistema es lo que el sistema hace → cambiar el texto o el sistema
//   4. pulsador + servo en D9 y en D10 genera con el anexo REAL          → sacar el par, vaciar, `auto`
//   5. en D3 se rechaza por el pin, con el texto aprobado                → sacar el par
//   6. `generabilidad` lista al UNO para el servo                        → sacar el par, vaciar, `auto`
//   7. ultrasónico y DHT en UNO SIGUEN sin programa                      → revisar de más
//
// SOBRE EL PUNTO 3. Antes de escribir el par se contrastó cada frase del texto firmado que habla
// del sistema contra el código, y el test 3 deja ese contraste atado:
//   - «UN solo servo»: el límite es del catálogo (`maximoPorProyecto: 1`), no de una placa, así que
//     vale también en el UNO; el segundo servo bloquea el proyecto.
//   - «va al pin 5V»: el terminal de alimentación del servo va al riel `V5`, y en el UNO ese riel
//     es el terminal de potencia `5V` (en el ESP32 es `VIN`). La ventana dibuja ese cable.
//   - «si la placa se reinicia o se comporta raro al moverlo, hace falta una fuente de 5 V aparte
//     con el GND unido»: el aviso que el alumno ve es el mismo que en el ESP32. No nombra `VIN` ni
//     ninguna placa, así que en el UNO no dice nada falso. Dice «se reinicia», no «se comporta
//     raro»: avisa menos que el texto firmado, no lo contradice.
//   - «sin librería» y «sólo en D9 o D10»: el programa generado no incluye ninguna librería ni usa
//     `analogWrite`, y las salidas del temporizador que declara la placa son D9 y D10.
// Un texto firmado que promete algo que el sistema no hace es un OK falso por escrito.
//
// LO QUE ESTE ARCHIVO NO PRUEBA. No se movió un servo ni se probó en una placa. La señal no se
// midió (UNO-SERVO-SENAL-01), ni la corriente contra el fusible de 0,5 A (SERVO-CORRIENTE-01), ni
// el recorrido (SERVO-RECORRIDO-01). Un servo en otro pin con PWM (D3, D5, D6, D11) se arma sin
// queja, y el vocabulario del agente los ofrece: se rechaza recién al pedir el programa (que se
// sepa al armar es el corte U-5b). El driver, sus números y el rechazo, en detalle, están en
// `codegen-servo-uno.test.mjs`; la compilación real, en `codegen-uno-compilacion.test.mjs` (opt-in).

import { test } from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, compatibilidadRevisada, esRevisorHumano, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { porQueNoHayPrograma } = await import(join(REPO, "opencode/codegen/por-que-no-hay-programa.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const UNO = "arduino-uno"
const ESP32 = "esp32-devkit-v1"
const SERVO = "servo-sg90"
const FIRMA = "revisión humana de Alejandro Palestrini (U-5, micro servo SG90 en Arduino UNO R3, 2026-12-04)"
/** sha256 del texto firmado, tomado del texto que el dueño aprobó el 2026-12-04 (1435 caracteres). */
const SHA256_DEL_TEXTO_FIRMADO = "197dae0f685e154c70cb90b7c66d804f2aaf135e825c0292d06ffbdc4b24524c"

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops) {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-uno-u5", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const motivosDe = (p) => validarProyecto(p, K.catalogo)
const listo = (p) => derivarReadiness(p, motivosDe(p)).listo
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
const POSICIONES = { posicionDeTrabajo: 90, posicionDeReposo: 0 }
/** UNO + pulsador (cmp-0, D2) + servo (cmp-1) + «mientras esté presionado, mover», y lo que se agregue. */
const pulsadorYServo = (pinDelServo, extra = []) =>
  proyecto([
    ["SetPlaca", { placa: UNO }],
    ["AgregarComponente", { tipo: "pulsador" }],
    ["AgregarComponente", { tipo: SERVO, propiedades: POSICIONES }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "D2" }],
    ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: pinDelServo }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "mover" } } }],
    ...extra,
  ])
const esElPar = (r) => r.tipo === SERVO && r.placa === UNO
const elPar = () => REVISIONES_DE_COMPONENTE.find(esElPar)
const anexoCon = (transformar) => ({ placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.flatMap((r) => (esElPar(r) ? transformar(r) : [r])) })
const SIN_EL_PAR = anexoCon(() => [])

// ════════════════════════════════════════════════════════════════════════════════════
// 1. El par
// ════════════════════════════════════════════════════════════════════════════════════

test("1. (servo-sg90, arduino-uno) tiene UNA revisión, firmada por una persona, y el par queda revisado por ella y no por la del ESP32", () => {
  const revisiones = REVISIONES_DE_COMPONENTE.filter(esElPar)
  assert.equal(revisiones.length, 1)
  assert.equal(revisiones[0].revisadoPor, FIRMA)
  assert.equal(esRevisorHumano(revisiones[0].revisadoPor), true)
  assert.equal(compatibilidadRevisada(SERVO, UNO), true)
  assert.equal(admitirComponente(K, SERVO).officiallySupported, true)
  // Es ESE par: la revisión del servo en el ESP32 no lo cubre.
  assert.equal(compatibilidadRevisada(SERVO, ESP32, SIN_EL_PAR), true, "control: el par del ESP32 sigue en el anexo sin el del UNO")
  assert.equal(compatibilidadRevisada(SERVO, UNO, SIN_EL_PAR), false)
  // Y lo firma una persona: sin nombre, o con una marca automática, no vale.
  for (const malo of ["", "   ", "auto", "AUTO"]) {
    assert.equal(compatibilidadRevisada(SERVO, UNO, anexoCon((r) => [{ ...r, revisadoPor: malo }])), false, `revisadoPor = "${malo}"`)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// 2. El texto firmado
// ════════════════════════════════════════════════════════════════════════════════════

// Estos cinco son los que no pueden faltar: el límite, lo que no se sabe y lo que no se probó.
// Cada uno se mutó en el anexo (después del commit) y este test lo vio.
const FRAGMENTOS_CLAVE = ["UN solo servo", "no está demostrado que alcance", "sólo en D9 o D10", "sin librería", "No se probó con un servo ni con una placa reales"]
// El resto de lo que el texto afirma con fuente o con número: si alguien lo retoca, que se note qué tocó.
const OTROS_FRAGMENTOS = [
  "nucleo/catalogo-datos.ts::SERVO_SG90",
  "sobre Arduino UNO R3",
  "La pieza del aula puede ser una copia",
  "4,8 a 6 V",
  "va al pin 5V",
  "«0,5 A a 2 A» según TowerPro; menos de 600 mA según Kjell",
  "no se midió",
  "un fusible que sostiene 0,5 A a 23 °C y 0,44 A a 40 °C",
  "uno o dos servos pueden ir al pin 5V",
  "desde el pin 5V como límite declarado, no como garantía",
  "si la placa se reinicia o se comporta raro al moverlo",
  "una fuente de 5 V aparte con el GND unido al de la placa",
  "al menos 4,2 V en alto",
  "ninguna hoja dice qué tensión acepta el servo",
  "cada 20 ms, de 1,0 ms a 2,0 ms",
  "El PWM de analogWrite (490 o 980 Hz) no sirve para generarlo",
  "con el temporizador de 16 bits de la placa",
  "SERVO-RECORRIDO-01",
]

test("2. el texto de la revisión conserva sus fragmentos clave: el límite de un servo, lo que no está demostrado, los dos pines, sin librería y lo que no se probó", () => {
  const evidencia = elPar()?.evidencia
  assert.equal(typeof evidencia, "string", "no hay revisión del servo para el UNO")
  for (const fragmento of [...FRAGMENTOS_CLAVE, ...OTROS_FRAGMENTOS]) assert.ok(evidencia.includes(fragmento), `la revisión perdió: ${fragmento}`)
  // El texto del ESP32 nombra `VIN`; el del UNO no puede: ahí `VIN` es otra cosa (la entrada del jack).
  assert.doesNotMatch(evidencia, /VIN/, "en el UNO el servo va al pin 5V, no a VIN")
})

test("2b. el texto es, letra por letra, el que el dueño firmó: cambiarle una palabra pide otra firma", () => {
  // Los fragmentos de arriba dicen QUÉ se perdió; esto dice que no se tocó nada más. Si el dueño
  // firma otro texto, se cambia el anexo y este valor juntos, y se anota la fecha de esa firma.
  assert.equal(sha256Hex(elPar().evidencia), SHA256_DEL_TEXTO_FIRMADO)
})

// ════════════════════════════════════════════════════════════════════════════════════
// 3. Lo que el texto dice del sistema, contra el sistema
// ════════════════════════════════════════════════════════════════════════════════════

test("3. lo que el texto firmado dice que hace el sistema es lo que hace: un solo servo, al pin 5V, con el aviso de alimentación, sin librería y sólo por D9 o D10", () => {
  const evidencia = elPar().evidencia
  const servo = K.tipoComponente(SERVO)

  // «se autoriza UN solo servo»: el límite es del tipo, no de una placa, y en el UNO bloquea.
  assert.ok(evidencia.includes("se autoriza UN solo servo"))
  assert.equal(servo.maximoPorProyecto, 1)
  const dos = pulsadorYServo("D9", [["AgregarComponente", { tipo: SERVO, propiedades: POSICIONES }], ["AsignarPin", { componente: "cmp-3", terminal: "senal", pin: "D10" }]])
  assert.deepEqual(dos.componentes.filter((c) => c.tipo === SERVO).map((c) => c.id), ["cmp-1", "cmp-3"], "control: el proyecto tiene dos servos")
  assert.deepEqual(motivosDe(dos).filter((m) => m.codigo === "LIMITE_DE_PIEZAS_EXCEDIDO").map((m) => [m.severidad, m.entidad.id, m.datos.maximo]), [["blocking", "cmp-3", 1]])
  assert.equal(listo(dos), false)
  assert.equal(generarPrograma(dos, K).ok, false, "con dos servos no hay programa, aunque los dos pines sirvan")

  // «va al pin 5V»: el riel de 5 V del UNO es su terminal `5V`, y la ventana dibuja ese cable.
  assert.ok(evidencia.includes("va al pin 5V"))
  assert.deepEqual(K.resolverDestino(UNO, servo.terminales.find((t) => t.id === "vcc")), { kind: "potencia", id: "5V" })
  const uno = pulsadorYServo("D9")
  const vista = proyectarVista(uno, K.catalogo)
  const cableDeAlimentacion = vista.cables.find((c) => c.id === "cable-riel-cmp-1-vcc")
  assert.equal(cableDeAlimentacion.hasta.potencia.id, "5V")
  assert.deepEqual(cableDeAlimentacion.hasta.potencia.anclasWokwi, ["5V"])
  assert.equal(vista.cables.find((c) => c.id === "cable-riel-cmp-1-gnd").hasta.potencia.id, "GND")

  // «si la placa se reinicia […] hace falta una fuente de 5 V aparte con el GND unido»: el aviso
  // sale también en el UNO, no bloquea, y no nombra un terminal que en el UNO sería otro (`VIN`).
  assert.ok(evidencia.includes("hace falta una fuente de 5 V aparte con el GND unido al de la placa"))
  const avisos = vista.motivos.filter((m) => m.codigo === "AVISO_DE_COMPONENTE")
  assert.deepEqual(avisos.map((m) => [m.severidad, m.entidad.id]), [["warning", "cmp-1"]])
  assert.match(avisos[0].explicacion, /Si la placa se reinicia cuando se mueve, necesita una fuente de 5 V aparte, con su GND unido al GND de la placa\./)
  assert.doesNotMatch(avisos[0].explicacion, /VIN|ESP32|3,3|3V3/)
  assert.equal(listo(uno), true, "el aviso no frena el proyecto")

  // «Señal: sale de un pin digital»: el terminal de señal es una salida digital.
  const senal = servo.terminales.find((t) => t.id === "senal")
  assert.deepEqual([senal.electrica, senal.direccion], ["digital", "salida"])

  // «sin librería, y por eso sólo en D9 o D10»: las salidas del temporizador que declara la placa
  // son ésas, y el programa no trae ninguna librería ni el PWM de `analogWrite`.
  assert.ok(evidencia.includes("sin librería, y por eso sólo en D9 o D10"))
  const { platformio } = K.placa(UNO).backends
  assert.deepEqual(platformio.temporizadores.map((t) => platformio.salidasDeTemporizador[t]), [["D9", "D10"]])
  const r = generarPrograma(uno, K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.deepEqual(r.archivos["src/main.cpp"].match(/^#include.*$/gm), ["#include <Arduino.h>"])
  assert.doesNotMatch(r.archivos["src/main.cpp"], /analogWrite|Servo/)
  assert.doesNotMatch(r.archivos["platformio.ini"], /lib_deps|lib_/)
  // «Pulso que se repite cada 20 ms, de 1,0 ms a 2,0 ms»: son los números del catálogo.
  assert.deepEqual([servo.escritura.periodo.valor, servo.escritura.pulsoEnMinimo.valor, servo.escritura.pulsoEnMaximo.valor], [0.02, 0.001, 0.002])
})

// ════════════════════════════════════════════════════════════════════════════════════
// 4 y 5. El programa, con el anexo REAL
// ════════════════════════════════════════════════════════════════════════════════════

test("4. pulsador + servo en D9 y en D10 del UNO genera el programa con las revisiones REALES (sin inyectar nada)", () => {
  for (const [pin, numero] of [["D9", 9], ["D10", 10]]) {
    const p = pulsadorYServo(pin)
    assert.equal(listo(p), true, pin)
    const r = generarPrograma(p, K)
    assert.equal(r.ok, true, `${pin}: ${JSON.stringify(r.error ?? null)}`)
    assert.equal(r.environment, UNO)
    assert.match(r.archivos["platformio.ini"], /^\[env:arduino-uno\]$/m)
    assert.match(r.archivos["platformio.ini"], /^board = uno$/m)
    const l = r.archivos["src/main.cpp"].split("\n")
    assert.ok(l.includes(`static const uint8_t PIN_CMP_1_SENAL = ${numero};  // cmp-1 (servo-sg90).senal -> ${pin}`), pin)
    assert.ok(l.includes("  posicion_iniciar(PIN_CMP_1_SENAL, CANAL_CMP_1_SENAL);"), pin)
    assert.ok(l.includes("  TCCR1B = _BV(WGM13) | _BV(WGM12) | _BV(CS11);"), `${pin}: el driver es el del temporizador de 16 bits`)
    // Lo que lo habilita es el par: sin él, sin una persona, o con una marca automática, no hay programa.
    for (const [nombre, anexo] of [["sin el par", SIN_EL_PAR], ["revisadoPor vacío", anexoCon((x) => [{ ...x, revisadoPor: "" }])], ["revisadoPor auto", anexoCon((x) => [{ ...x, revisadoPor: "auto" }])]]) {
      const sin = generarPrograma(p, K, { revisiones: anexo })
      assert.equal(sin.ok, false, `${pin}, ${nombre}`)
      assert.equal("archivos" in sin, false, `${pin}, ${nombre}`)
      assert.equal(sin.error.codigo, "CODEGEN_NO_ADMITIDO", `${pin}, ${nombre}`)
      assert.deepEqual(sin.error.datos.noAdmitidos, [{ kind: "componente", id: SERVO, problemas: [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`] }], `${pin}, ${nombre}`)
    }
  }
})

test("5. con el anexo REAL, el servo en D3 del UNO se rechaza por el pin (no por la revisión), y el alumno lee el texto aprobado", () => {
  const p = pulsadorYServo("D3")
  // La precondición: el proyecto se arma y queda listo. Lo frena el generador, no el Engine.
  assert.equal(listo(p), true)
  const r = generarPrograma(p, K)
  assert.equal(r.ok, false)
  assert.equal("archivos" in r, false)
  assert.equal(r.error.codigo, "CODEGEN_PIN_SIN_TEMPORIZADOR")
  assert.deepEqual([r.error.datos.pin, r.error.datos.pinesValidos], ["D3", ["D9", "D10"]])
  // Texto aprobado por el dueño el 2026-12-04 (hasta ese día figuraba como propuesto).
  const texto = porQueNoHayPrograma(r.error, { proyecto: p, conocimiento: K })
  assert.equal(texto, "Todavía no hay programa: en esta placa el Servo SG90 sólo se puede manejar desde D9 o D10, y está conectado a D3. Pasalo a alguno de esos pines. Las demás piezas y las reglas no cambian.")
  // Y dice lo mismo que la revisión firmada: los pines del texto del alumno son los del texto del par.
  assert.ok(elPar().evidencia.includes("sólo en D9 o D10"))
  assert.match(texto, /desde D9 o D10/)
})

// ════════════════════════════════════════════════════════════════════════════════════
// 6 y 7. Lo que el agente lee antes de planificar, y lo que NO entró
// ════════════════════════════════════════════════════════════════════════════════════

test("6. `generabilidad` lista al UNO para el servo, con sus dos acciones; sin el par, deja de listarlo", () => {
  const de = (g) => g.componentes.find((c) => c.tipo === SERVO)
  const g = de(generabilidad(K))
  assert.deepEqual(g.generableEn, [ESP32, UNO])
  assert.deepEqual(g.porPlaca.find((a) => a.placa === UNO), { placa: UNO, admitido: true, problemas: [] })
  assert.deepEqual(g.acciones.map((a) => [a.accion, a.escritura.soportada, a.generableEn]), [["mover", true, [ESP32, UNO]], ["volver", true, [ESP32, UNO]]])
  for (const [nombre, anexo] of [["sin el par", SIN_EL_PAR], ["revisadoPor vacío", anexoCon((x) => [{ ...x, revisadoPor: "" }])], ["revisadoPor auto", anexoCon((x) => [{ ...x, revisadoPor: "auto" }])]]) {
    const sin = de(generabilidad(K, { revisiones: anexo }))
    assert.deepEqual(sin.generableEn, [ESP32], nombre)
    assert.deepEqual(sin.porPlaca.find((a) => a.placa === UNO), { placa: UNO, admitido: false, problemas: [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`] }, nombre)
  }
})

const conectar = (desde, hasta) => ["Conectar", { desde: { componente: desde[0], terminal: desde[1] }, hasta: { componente: hasta[0], terminal: hasta[1] } }]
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
const LO_QUE_NO_ENTRO = {
  hcsr04: () => sensorPrendeLed("hcsr04", { trig: "D4", echo: "D8" }, mayorA("distancia", 20, "cm", "distancia")),
  dht22: () => sensorPrendeLed("dht22", { senal: "D2" }, mayorA("temperatura", 30, "celsius", "temperatura")),
  dht11: () => sensorPrendeLed("dht11", { senal: "D2" }, mayorA("temperatura", 30, "celsius", "temperatura")),
}

test("7. este corte habilita SÓLO el servo: ultrasónico y DHT en UNO siguen sin revisión, sin figurar en `generabilidad` y sin programa", () => {
  assert.deepEqual(REVISIONES_DE_COMPONENTE.filter((r) => r.placa === UNO).map((r) => r.tipo).sort(), ["interruptor", "led", "pulsador", "resistencia", SERVO])
  const g = generabilidad(K)
  for (const [tipo, armar] of Object.entries(LO_QUE_NO_ENTRO)) {
    assert.equal(compatibilidadRevisada(tipo, UNO), false, tipo)
    assert.equal(compatibilidadRevisada(tipo, ESP32), true, `control: ${tipo} sí está revisado en el ESP32`)
    const enG = g.componentes.find((c) => c.tipo === tipo)
    assert.deepEqual(enG.generableEn, [ESP32], tipo)
    for (const k of [...enG.capacidades, ...enG.acciones]) assert.ok(!k.generableEn.includes(UNO), `${tipo}: ${k.capacidad ?? k.accion}`)
    const p = armar()
    assert.equal(listo(p), true, `${tipo}: ${JSON.stringify(motivosDe(p).filter((m) => m.severidad === "blocking"))}`)
    const r = generarPrograma(p, K)
    assert.equal(r.ok, false, tipo)
    assert.equal("archivos" in r, false, tipo)
    assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO", tipo)
    assert.deepEqual(r.error.datos.noAdmitidos, [{ kind: "componente", id: tipo, problemas: [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`] }], tipo)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// El catálogo no cambió
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO A PROPÓSITO en el corte de la familia A: decía «sigue en 2.8.0» con el literal. El
// catálogo subió a 2.9.0 por las cuatro piezas nuevas, no por esta revisión. Lo que se protege
// (que firmar una revisión no toca la identidad) es que el activo sea el fijado, sin literal.
test("8. la revisión es dato de madurez: el catálogo es el fijado, con el mismo hash", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
})
