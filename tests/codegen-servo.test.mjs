// Codegen servo, corte V-2: el servo SG90 llega a programa en ESP32 DevKit V1.
//
// Qué trae de nuevo, y por lo tanto qué protege este archivo:
// - la PRIMERA escritura que no es un nivel: una posición por ancho de pulso, declarada como dato
//   de la pieza (`ComponenteDatos.escritura`, protocolo `pulso-de-posicion`) y generada con el
//   temporizador de la placa, sin librería;
// - la primera escritura que depende de la placa: el backend dice qué temporizador necesita y la
//   placa dice cuáles ofrece (`placas.ts::backends.platformio.temporizadores`). El generador no
//   nombra placas ni plataformas (lo vigila el test 27 de `codegen-s1`, que frenó el primer
//   intento de este corte: el backend traía escrito el nombre de la plataforma);
// - fallar cerrado en cada punto donde el dato y el backend pueden no estar de acuerdo.
//
// Lo que este archivo NO prueba: que un servo real se mueva, ni que la señal mida lo que dice.
// Sólo se compiló el programa (PlatformIO, `-Wall -Wextra`, sin advertencias, 2026-12-03).
//
// Mutaciones: ver el mensaje del commit de este corte (qué línea se rompió y qué test la vio).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { PROTOCOLOS_DE_ESCRITURA } = await import(join(REPO, "opencode/nucleo/registros/vocabulario.ts"))
const { construirCatalogo, proyeccionSemanticaCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { canonicalizar } = await import(join(REPO, "opencode/nucleo/canonico.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { generarPrograma, resolverEscritura, pulsoDePosicion } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { BACKENDS_DE_ESCRITURA, backendDeEscritura } = await import(join(REPO, "opencode/codegen/escrituras.ts"))
const { porQueNoHayPrograma } = await import(join(REPO, "opencode/codegen/por-que-no-hay-programa.ts"))
const { estructuraParaVista } = await import(join(REPO, "opencode/vista-fisica/programa-para-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const SERVO = "servo-sg90"
const PROTOCOLO = "pulso-de-posicion"
const BACKEND = BACKENDS_DE_ESCRITURA[PROTOCOLO][0]

function proyecto(ops, catalogo = K.catalogo) {
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-codegen-servo", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
/** Placa + pulsador (cmp-0, GPIO4) + servo (cmp-1, GPIO18) + la regla «mientras esté presionado, <accion>». */
const pulsadorYServo = (accion = "mover", propiedades = { posicionDeTrabajo: 90, posicionDeReposo: 0 }) => [
  ["SetPlaca", { placa: ESP32 }],
  ["AgregarComponente", { tipo: "pulsador" }],
  ["AgregarComponente", { tipo: SERVO, propiedades }],
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }],
  ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: "GPIO18" }],
  ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion } } }],
]
const generarOk = (p, opciones) => {
  const r = generarPrograma(p, K, opciones)
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  return r
}
const lineasDe = (r) => r.archivos["src/main.cpp"].split("\n")
const servoDelCatalogo = K.catalogo.obtenerComponente(SERVO)
const contexto = (placa = ESP32, escrituras) => ({ conocimiento: K, placa: K.placa(placa), ...(escrituras ? { escrituras } : {}) })
const datosDelCatalogo = (componentes) => ({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } })
const conServo = (transformar) => COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === SERVO ? transformar(c) : c))
/** Un Component Knowledge igual al activo salvo por el servo (para probar la admisión de un dato roto). */
const conocimientoCon = (transformar) => crearConocimiento(construirCatalogo(datosDelCatalogo(conServo(transformar)), sha256Hex))
const SEG = (valor) => ({ valor, unidad: "segundo", magnitud: "tiempo" })

// ════════════════════════════════════════════════════════════════════════════════════
// El dato: qué declara la pieza y quién lo vigila
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO a propósito (llave con transistor L5, 2026-12-05): decía «ninguna otra pieza declara
// escritura». El buzzer activo declara la suya por NIVEL (#114). Lo que este test protege sigue igual:
// el servo es la única pieza que se escribe por PROTOCOLO, con sus números.
test("DAT-1 el servo declara cómo se le escribe, con los números de la revisión eléctrica aprobada; es la única pieza que se escribe por protocolo", () => {
  assert.deepEqual(servoDelCatalogo.escritura, { terminal: "senal", mecanismo: "protocolo", protocolo: PROTOCOLO, periodo: SEG(0.02), pulsoEnMinimo: SEG(0.001), pulsoEnMaximo: SEG(0.002) })
  assert.deepEqual(K.catalogo.componentes.filter((c) => c.escritura?.mecanismo === "protocolo").map((c) => c.id), [SERVO])
  // REESCRITO (ventilador, L6, 2026-12-05): el ventilador también se escribe por nivel; se suma a la lista exacta.
  assert.deepEqual(K.catalogo.componentes.filter((c) => c.escritura !== undefined && c.escritura.mecanismo !== "protocolo").map((c) => [c.id, c.escritura.mecanismo]), [["buzzer-activo-5v", "nivel"], ["ventilador-5v", "nivel"]])
  assert.deepEqual(Object.keys(PROTOCOLOS_DE_ESCRITURA), [PROTOCOLO])
})

test("DAT-2 la escritura y el registro de protocolos de escritura son semántica: cambiarlos cambia el hash", () => {
  const proyeccion = proyeccionSemanticaCatalogo(datosDelCatalogo(COMPONENTES_CATALOGO_MINIMO))
  assert.equal(sha256Hex(canonicalizar(proyeccion)), K.catalogo.hash)
  assert.deepEqual(proyeccion.protocolosDeEscritura, PROTOCOLOS_DE_ESCRITURA)
  assert.notEqual(sha256Hex(canonicalizar({ ...proyeccion, protocolosDeEscritura: {} })), K.catalogo.hash, "el registro entra al hash")
  const otroPulso = construirCatalogo(datosDelCatalogo(conServo((c) => ({ ...c, escritura: { ...c.escritura, pulsoEnMaximo: SEG(0.0024) } }))), sha256Hex)
  assert.notEqual(otroPulso.hash, K.catalogo.hash, "el ancho de pulso entra al hash")
  const sinEscritura = construirCatalogo(datosDelCatalogo(conServo(({ escritura: _, ...c }) => c)), sha256Hex)
  assert.notEqual(sinEscritura.hash, K.catalogo.hash, "quitar la escritura cambia el hash")
})

test("DAT-3 la admisión rechaza una escritura incoherente con la pieza, y acepta la real", () => {
  const semantico = (transformar) => admitirComponente(conocimientoCon(transformar), SERVO)
  assert.equal(semantico((c) => c).flags.semantico, true, "control: sin tocar nada, admite")
  const rotas = {
    "terminal que no existe": (e) => ({ ...e, terminal: "pwm" }),
    "terminal que no es una salida asignable": (e) => ({ ...e, terminal: "vcc" }),
    "protocolo sin registrar": (e) => ({ ...e, protocolo: "pulso-raro" }),
    "mecanismo desconocido": (e) => ({ ...e, mecanismo: "magia" }),
    "pulsos al revés": (e) => ({ ...e, pulsoEnMinimo: SEG(0.002), pulsoEnMaximo: SEG(0.001) }),
    "pulsos iguales": (e) => ({ ...e, pulsoEnMinimo: SEG(0.002) }),
    "pulso más largo que el período": (e) => ({ ...e, pulsoEnMaximo: SEG(0.03) }),
    "pulso igual al período": (e) => ({ ...e, pulsoEnMaximo: SEG(0.02) }),
    "tiempo que no es un tiempo": (e) => ({ ...e, periodo: { valor: 0.02, unidad: "grado", magnitud: "angulo" } }),
    // Los tres en grados: cantidades válidas, misma unidad y en orden. Lo único que los frena es
    // que no son tiempos (sin este caso, quitar esa condición dejaba todo verde).
    "tres ángulos en lugar de tres tiempos": (e) => ({ ...e, periodo: { valor: 20, unidad: "grado", magnitud: "angulo" }, pulsoEnMinimo: { valor: 1, unidad: "grado", magnitud: "angulo" }, pulsoEnMaximo: { valor: 2, unidad: "grado", magnitud: "angulo" } }),
    "tiempo en cero": (e) => ({ ...e, pulsoEnMinimo: SEG(0) }),
  }
  for (const [nombre, romper] of Object.entries(rotas)) {
    const informe = semantico((c) => ({ ...c, escritura: romper(c.escritura) }))
    assert.equal(informe.flags.semantico, false, nombre)
    assert.ok(informe.problemas.some((p) => p.includes("escritura:")), `${nombre}: ${informe.problemas}`)
    assert.equal(informe.officiallySupported, false, nombre)
  }
  // La forma del terminal tiene varias condiciones y cada una lleva su caso aislado: se cambia UNA
  // sola cosa del terminal de señal (el caso de `vcc` de arriba falla por todas a la vez y no
  // distingue cuál se rompió; es la lección de la mutación P16 del ultrasónico).
  const conSenal = (cambiar) => semantico((c) => ({ ...c, terminales: c.terminales.map((t) => (t.id === "senal" ? cambiar(t) : t)) }))
  const formas = {
    // Sin `requierePwm` la validación de pines no exigiría un pin que pueda generar la señal.
    "sin PWM": ({ requierePwm: _, ...t }) => t,
    "de entrada": (t) => ({ ...t, direccion: "entrada" }),
    "analógico": (t) => ({ ...t, electrica: "analogica" }),
  }
  for (const [nombre, cambiar] of Object.entries(formas)) {
    const informe = conSenal(cambiar)
    assert.ok(informe.problemas.some((p) => p.includes("escritura: el terminal")), `${nombre}: ${informe.problemas}`)
  }
  // Cada acción necesita su valor, y todos sobre el mismo rango (el pulso es lineal sobre UNO).
  const sinValor = semantico((c) => ({ ...c, propiedades: c.propiedades.map((p) => (p.estadoDe === "volver" ? { ...p, estadoDe: undefined } : p)) }))
  assert.ok(sinValor.problemas.some((p) => p.includes('la acción "volver" no tiene una propiedad')), `${sinValor.problemas}`)
  const otroRango = semantico((c) => ({ ...c, propiedades: c.propiedades.map((p) => (p.estadoDe === "volver" ? { ...p, rango: { ...p.rango, max: { ...p.rango.max, valor: 90 } } } : p)) }))
  assert.ok(otroRango.problemas.some((p) => p.includes("no comparten magnitud, unidad y rango")), `${otroRango.problemas}`)
  const otroMinimo = semantico((c) => ({ ...c, propiedades: c.propiedades.map((p) => (p.estadoDe === "volver" ? { ...p, rango: { ...p.rango, min: { ...p.rango.min, valor: 10 } } } : p)) }))
  assert.ok(otroMinimo.problemas.some((p) => p.includes("no comparten magnitud, unidad y rango")), `${otroMinimo.problemas}`)
  const sinAncho = semantico((c) => ({ ...c, propiedades: c.propiedades.map((p) => ({ ...p, rango: { min: p.rango.max, max: p.rango.max } })) }))
  assert.ok(sinAncho.problemas.some((p) => p.includes("no tiene ancho")), `${sinAncho.problemas}`)
})

// Hasta el corte U-5a este test afirmaba que el UNO NO declaraba temporizadores
// (`temporizadores === undefined`): era cierto entonces, y era la razón por la que un servo en UNO
// no tenía backend. Con U-5a el UNO declara el suyo (y por qué pines sale), así que la afirmación
// se reescribió a propósito. Lo que sigue protegiendo: cada placa declara SU temporizador y el
// backend del ESP32 es el del ESP32. El detalle del UNO está en `codegen-servo-uno.test.mjs`.
test("DAT-4 el temporizador es un dato de la placa: cada placa declara el suyo, y el backend del ESP32 usa el que declara el ESP32", () => {
  assert.deepEqual(K.placa(ESP32).backends.platformio.temporizadores, ["ledc-arduino-2"])
  assert.equal(K.placa(ESP32).backends.platformio.salidasDeTemporizador, undefined, "el LEDC sale por cualquier pin: el ESP32 no declara salidas")
  assert.deepEqual(K.placa(UNO).backends.platformio.temporizadores, ["timer1-icr-16mhz"])
  assert.equal(BACKEND.temporizador, "ledc-arduino-2")
  assert.equal(BACKEND.salidas, "cualquiera")
  assert.equal(backendDeEscritura(BACKENDS_DE_ESCRITURA, PROTOCOLO, ["ledc-arduino-2"]), BACKEND)
  assert.equal(backendDeEscritura(BACKENDS_DE_ESCRITURA, PROTOCOLO, []), undefined)
  assert.equal(backendDeEscritura(BACKENDS_DE_ESCRITURA, PROTOCOLO, ["otro-temporizador"]), undefined)
  assert.equal(backendDeEscritura(BACKENDS_DE_ESCRITURA, "toString", ["ledc-arduino-2"]), undefined, "una clave heredada no es un protocolo")
})

test("DAT-5 el driver está fijado línea por línea: la cuenta del ciclo de trabajo es el corazón del corte y no se cambia sin que un test lo vea", () => {
  // GEN-1 comprueba que el programa trae las líneas de `BACKEND.driver`, pero las lee del propio
  // backend: si alguien cambia la cuenta, GEN-1 sigue verde. Por eso el texto va escrito acá.
  assert.deepEqual(BACKEND.driver, [
    "// pulso-de-posicion (temporizador LEDC): la placa repite sola un pulso cada 20 ms;",
    "// el ancho del pulso, en microsegundos, es la posicion que se le pide a la pieza. Sin libreria.",
    "static const uint32_t POSICION_PERIODO_US = 20000;",
    "static const uint8_t POSICION_BITS = 16;",
    "",
    "static void posicion_iniciar(uint8_t pin, uint8_t canal) {",
    "  ledcSetup(canal, 1000000UL / POSICION_PERIODO_US, POSICION_BITS);",
    "  ledcAttachPin(pin, canal);",
    "}",
    "",
    "static void posicion_escribir(uint8_t canal, uint16_t pulso_us) {",
    "  ledcWrite(canal, ((uint32_t)pulso_us * ((1UL << POSICION_BITS) - 1UL)) / POSICION_PERIODO_US);",
    "}",
  ])
  assert.deepEqual({ periodoUs: BACKEND.periodoUs, canales: BACKEND.canales, iniciar: BACKEND.iniciar, escribir: BACKEND.escribir, terminal: BACKEND.terminal }, { periodoUs: 20000, canales: 16, iniciar: "posicion_iniciar", escribir: "posicion_escribir", terminal: { electrica: "digital", direccion: "salida" } })
  // La misma cuenta, hecha acá: 1,0 ms, 1,5 ms y 2,0 ms sobre 20 ms en 16 bits, y que entra en 32 bits.
  const ciclo = (us) => Math.floor((us * 65535) / 20000)
  assert.deepEqual([1000, 1500, 2000].map(ciclo), [3276, 4915, 6553])
  assert.ok(65535 * 65535 < 2 ** 32)
})

// ════════════════════════════════════════════════════════════════════════════════════
// El pulso de una posición
// ════════════════════════════════════════════════════════════════════════════════════

test("PUL-1 el pulso es lineal sobre el rango de la propiedad, al microsegundo más cercano, y fuera del rango no hay pulso", () => {
  const propiedad = servoDelCatalogo.propiedades.find((p) => p.estadoDe === "mover")
  const pulso = (valor, min = 1000, max = 2000) => pulsoDePosicion(propiedad, valor, min, max)
  for (const [grados, us] of [[0, 1000], [45, 1250], [90, 1500], [135, 1750], [180, 2000], [1, 1006], [179, 1994], [0.5, 1003]]) assert.equal(pulso(grados), us, `${grados}°`)
  // Los extremos salen del dato, no de constantes del generador.
  assert.equal(pulso(0, 544, 2400), 544)
  assert.equal(pulso(180, 544, 2400), 2400)
  assert.equal(pulso(90, 544, 2400), 1472)
  // Un rango que no arranca en cero: el pulso del mínimo es para el MÍNIMO del rango, no para el
  // cero. Con el rango del servo (0 a 180) restar el mínimo no cambia nada, y la primera versión de
  // este test dejaba verde la cuenta sin esa resta (mutación Q7).
  const corrido = { ...propiedad, rango: { min: { ...propiedad.rango.min, valor: 10 }, max: { ...propiedad.rango.max, valor: 190 } } }
  assert.deepEqual([10, 100, 190].map((v) => pulsoDePosicion(corrido, v, 1000, 2000)), [1000, 1500, 2000])
  assert.equal(pulsoDePosicion(corrido, 9, 1000, 2000), undefined)
  // No recorta ni inventa: un valor que no es un ángulo del rango no tiene pulso.
  for (const malo of [-1, 181, -0.001, 180.001, Number.NaN, Number.POSITIVE_INFINITY, "90", null, undefined, true]) assert.equal(pulso(malo), undefined, String(malo))
})

// ════════════════════════════════════════════════════════════════════════════════════
// El programa
// ════════════════════════════════════════════════════════════════════════════════════

test("GEN-1 pulsador + servo: el programa trae el driver una vez, el canal, los dos pulsos, arranca en reposo y sólo le escribe al temporizador cuando la posición cambia", () => {
  const r = generarOk(proyecto(pulsadorYServo()))
  const l = lineasDe(r)
  const desde = l.indexOf("// cmp-1.senal: protocolo pulso-de-posicion. Component Knowledge: periodo 0.02 s, pulso de 0.001 s a 0.002 s.")
  assert.ok(desde > 0, "falta el comentario de la escritura")
  assert.deepEqual(l.slice(desde + 1, desde + 5), [
    "static const uint8_t CANAL_CMP_1_SENAL = 0;",
    "static const uint16_t PULSO_US_CMP_1_SENAL_MOVER = 1500;  // 90 grado",
    "static const uint16_t PULSO_US_CMP_1_SENAL_VOLVER = 1000;  // 0 grado",
    "static uint16_t pulso_actual_cmp_1_senal = PULSO_US_CMP_1_SENAL_VOLVER;",
  ])
  const setup = l.slice(l.indexOf("void setup() {"), l.indexOf("void loop() {"))
  assert.deepEqual(setup.slice(0, 5), [
    "void setup() {",
    "  pinMode(PIN_CMP_0_SENAL, INPUT_PULLUP);",
    "  posicion_iniciar(PIN_CMP_1_SENAL, CANAL_CMP_1_SENAL);",
    "  posicion_escribir(CANAL_CMP_1_SENAL, PULSO_US_CMP_1_SENAL_VOLVER);  // cmp-1 arranca en reposo (volver)",
    "}",
  ])
  const loop = l.slice(l.indexOf("void loop() {"))
  assert.deepEqual(loop.slice(3, 10), [
    "  // beh-2 -> cmp-1",
    "  const bool beh_2 = cmp_0_estadoBooleano >= 1.0f;",
    "  const uint16_t pulso_pedido_cmp_1_senal = beh_2 ? PULSO_US_CMP_1_SENAL_MOVER : PULSO_US_CMP_1_SENAL_VOLVER;",
    "  if (pulso_pedido_cmp_1_senal != pulso_actual_cmp_1_senal) {",
    "    pulso_actual_cmp_1_senal = pulso_pedido_cmp_1_senal;",
    "    posicion_escribir(CANAL_CMP_1_SENAL, pulso_pedido_cmp_1_senal);",
    "  }",
  ])
  // El driver va entero y una sola vez; el pin del servo no se maneja a mano en ningún lado.
  const texto = r.archivos["src/main.cpp"]
  for (const linea of BACKEND.driver) if (linea !== "" && linea !== "}") assert.equal(texto.split(linea).length - 1, 1, linea)
  assert.doesNotMatch(texto, /pinMode\(PIN_CMP_1_SENAL|digitalWrite\(PIN_CMP_1_SENAL/)
  assert.match(texto, /^static const uint8_t PIN_CMP_1_SENAL = 18;  \/\/ cmp-1 \(servo-sg90\)\.senal -> GPIO18$/m)
})

test("GEN-2 sin librería: el platformio.ini sigue trayendo sólo plataforma, placa y framework, y el programa no incluye nada más que Arduino.h", () => {
  const r = generarOk(proyecto(pulsadorYServo()))
  assert.doesNotMatch(r.archivos["platformio.ini"], /lib_deps|build_flags|lib_/)
  assert.deepEqual(r.archivos["src/main.cpp"].match(/^#include.*$/gm), ["#include <Arduino.h>"])
  assert.doesNotMatch(r.archivos["src/main.cpp"], /Servo/)
})

test("GEN-3 los pulsos salen de las posiciones guardadas en la pieza, y la regla con «volver» invierte objetivo y reposo", () => {
  const con = (accion, propiedades) => generarOk(proyecto(pulsadorYServo(accion, propiedades))).archivos["src/main.cpp"]
  const otro = con("mover", { posicionDeTrabajo: 180, posicionDeReposo: 45 })
  assert.match(otro, /PULSO_US_CMP_1_SENAL_MOVER = 2000;  \/\/ 180 grado/)
  assert.match(otro, /PULSO_US_CMP_1_SENAL_VOLVER = 1250;  \/\/ 45 grado/)
  const alReves = con("volver", { posicionDeTrabajo: 90, posicionDeReposo: 0 })
  assert.match(alReves, /cmp-1 volver \(reposo: mover\)/)
  assert.match(alReves, /pulso_actual_cmp_1_senal = PULSO_US_CMP_1_SENAL_MOVER;/)
  assert.match(alReves, /posicion_escribir\(CANAL_CMP_1_SENAL, PULSO_US_CMP_1_SENAL_MOVER\);  \/\/ cmp-1 arranca en reposo \(mover\)/)
  assert.match(alReves, /= beh_2 \? PULSO_US_CMP_1_SENAL_VOLVER : PULSO_US_CMP_1_SENAL_MOVER;/)
  assert.match(alReves, /PULSO_US_CMP_1_SENAL_VOLVER = 1000;  \/\/ 0 grado/)
})

test("GEN-4 determinismo, y un programa sin servo no trae nada del driver de posición", () => {
  const a = generarOk(proyecto(pulsadorYServo()))
  const b = generarOk(proyecto(pulsadorYServo()))
  assert.equal(a.archivos["src/main.cpp"], b.archivos["src/main.cpp"])
  const conLed = generarOk(proyecto([
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo: "pulsador" }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO18" }],
    ["Conectar", { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ]))
  assert.doesNotMatch(conLed.archivos["src/main.cpp"], /posicion_|ledc|PULSO_US|CANAL_/)
  assert.match(conLed.archivos["src/main.cpp"], /digitalWrite\(PIN_CMP_1_ANODO, beh_4 \? HIGH : LOW\);/)
})

test("GEN-5 el mapa del programa señala el arranque del servo, y la ventana lo dice con las palabras de la pieza", () => {
  const r = generarOk(proyecto(pulsadorYServo()))
  const l = lineasDe(r)
  const paso = r.mapa.alIniciar.pasos.find((p) => p.componente === "cmp-1")
  assert.deepEqual({ papel: paso.papel, pin: paso.pin, reposo: paso.reposo }, { papel: "salida", pin: "GPIO18", reposo: "volver" })
  assert.match(l[paso.lineas.desde - 1], /^  posicion_iniciar\(PIN_CMP_1_SENAL/)
  assert.match(l[paso.lineas.hasta - 1], /^  posicion_escribir\(CANAL_CMP_1_SENAL, PULSO_US_CMP_1_SENAL_VOLVER\)/)
  const [regla] = r.mapa.reglas
  // El tramo de una regla arranca en su comentario, igual que en las de nivel.
  assert.equal(l[regla.lineas.desde - 1], "  // beh-2 -> cmp-1")
  assert.equal(l[regla.lineas.hasta - 1], "  }")
  const estructura = estructuraParaVista(r.mapa, (id) => ({ "cmp-0": "Pulsador", "cmp-1": "Servo SG90" })[id], r.archivos["src/main.cpp"])
  assert.deepEqual(estructura.alIniciar.pasos.map((p) => p.texto), ["Pulsador en GPIO4: entrada, para mirar su estado", "Servo SG90 en GPIO18: salida, arranca en «en su posición de reposo»"])
})

test("GEN-6 la barrera: un ultrasónico mueve el servo; los dos drivers conviven y una lectura inválida deja al servo en reposo", () => {
  const r = generarOk(proyecto([
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo: "hcsr04" }],
    ["AgregarComponente", { tipo: SERVO, propiedades: { posicionDeTrabajo: 90, posicionDeReposo: 0 } }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: "GPIO5" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: "GPIO18" }],
    ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: "GPIO19" }],
    ["Conectar", { desde: { componente: "cmp-0", terminal: "echo" }, hasta: { componente: "cmp-2", terminal: "a" } }],
    ["Conectar", { desde: { componente: "cmp-2", terminal: "b" }, hasta: { componente: "cmp-3", terminal: "a" } }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "distancia", comparador: "<", umbral: { valor: 20, unidad: "cm", magnitud: "distancia" } }, entonces: { actuador: "cmp-1", accion: "mover" } } }],
  ]))
  const texto = r.archivos["src/main.cpp"]
  assert.match(texto, /static bool eco_leer\(/)
  assert.match(texto, /static void posicion_escribir\(/)
  // Sin lectura válida la condición no se cumple: el servo va a su reposo, igual que un LED.
  assert.match(texto, /const bool beh_6 = valida_cmp_0_distancia && cmp_0_distancia < 20\.0f;\n  const uint16_t pulso_pedido_cmp_1_senal = beh_6 \? PULSO_US_CMP_1_SENAL_MOVER : PULSO_US_CMP_1_SENAL_VOLVER;/)
  assert.deepEqual(r.mapa.alIniciar.pasos.map((p) => p.papel), ["bus", "disparo", "salida"])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Fallar cerrado
// ════════════════════════════════════════════════════════════════════════════════════

test("FAL-1 sin backend para la placa no hay programa: ni con el registro vacío, ni sin el temporizador, ni sin saber la placa", () => {
  const p = proyecto(pulsadorYServo())
  for (const escrituras of [{}, { [PROTOCOLO]: [] }, { [PROTOCOLO]: [{ ...BACKEND, temporizador: "otro-temporizador" }] }]) {
    const r = generarPrograma(p, K, { escrituras })
    assert.equal(r.ok, false)
    assert.equal(r.error.codigo, "CODEGEN_ESCRITURA_SIN_BACKEND")
    assert.deepEqual(r.error.datos, { comportamiento: "beh-2", componente: "cmp-1", tipo: SERVO, protocolo: PROTOCOLO, placa: ESP32 })
    assert.equal("archivos" in r, false)
  }
  // Una placa que no declara ningún temporizador no tiene backend aunque el registro esté entero.
  // Hasta U-5a esa placa era el UNO real (`contexto(UNO)`); desde U-5a el UNO declara el suyo y
  // ahí la escritura SÍ resuelve (ver `codegen-servo-uno.test.mjs`). Para seguir probando la
  // rama, se le saca el dato a la placa: el caso es el mismo, la placa de ejemplo ya no existe.
  const { temporizadores: _t, salidasDeTemporizador: _s, ...sinTemporizadores } = K.placa(UNO).backends.platformio
  const placaSinTemporizador = { ...K.placa(UNO), backends: { platformio: sinTemporizadores } }
  for (const placa of [placaSinTemporizador, { ...placaSinTemporizador, backends: { platformio: { ...sinTemporizadores, temporizadores: [] } } }]) {
    const sinTemporizador = resolverEscritura(servoDelCatalogo, "mover", { conocimiento: K, placa })
    assert.equal(sinTemporizador.ok, false)
    assert.deepEqual(sinTemporizador.falla, { codigo: "CODEGEN_ESCRITURA_SIN_BACKEND", datos: { tipo: SERVO, protocolo: PROTOCOLO, placa: UNO } })
    // Nunca cae a la escritura por nivel: una pieza que declara protocolo no se maneja con HIGH/LOW.
    assert.notEqual(sinTemporizador.falla.codigo, "CODEGEN_SIN_ESCRITURA")
  }
  assert.equal(resolverEscritura(servoDelCatalogo, "mover", contexto(UNO)).ok, true, "control: con su temporizador declarado, en el UNO resuelve")
  const sinPlaca = resolverEscritura(servoDelCatalogo, "mover")
  assert.deepEqual(sinPlaca.falla, { codigo: "CODEGEN_ESCRITURA_SIN_BACKEND", datos: { tipo: SERVO, protocolo: PROTOCOLO, placa: null } })
})

test("FAL-2 si el dato y el backend no están de acuerdo, no hay programa y la causa lo dice", () => {
  const con = (transformarServo, backend = BACKEND, accion = "mover") => resolverEscritura(transformarServo(servoDelCatalogo), accion, contexto(ESP32, { [PROTOCOLO]: [backend] }))
  const escrituraCon = (cambios) => (c) => ({ ...c, escritura: { ...c.escritura, ...cambios } })
  assert.equal(con((c) => c).ok, true, "control: sin tocar nada, resuelve")
  const casos = [
    ["terminal", con((c) => c, { ...BACKEND, terminal: { electrica: "digital", direccion: "entrada" } })],
    ["terminal", con((c) => c, { ...BACKEND, terminal: { electrica: "analogica", direccion: "salida" } })],
    ["terminal", con(escrituraCon({ terminal: "vcc" }))],
    ["terminal", con(escrituraCon({ terminal: "no-existe" }))],
    ["tiempos", con((c) => c, { ...BACKEND, periodoUs: 10000 })],
    ["tiempos", con(escrituraCon({ periodo: SEG(0.01) }))],
    ["tiempos", con(escrituraCon({ pulsoEnMinimo: SEG(0.002), pulsoEnMaximo: SEG(0.001) }))],
    ["tiempos", con(escrituraCon({ pulsoEnMinimo: SEG(0.002) }))],
    ["tiempos", con(escrituraCon({ pulsoEnMaximo: SEG(0.02) }))],
    ["tiempos", con(escrituraCon({ pulsoEnMinimo: SEG(0) }))],
    ["tiempos", con(escrituraCon({ periodo: { valor: 0.02, unidad: "grado", magnitud: "angulo" } }))],
    ["tiempos", con(escrituraCon({ periodo: { valor: 20, unidad: "milisegundo", magnitud: "tiempo" } }))],
    // Magnitud y unidad se miran por separado: cada caso rompe una sola.
    ["tiempos", con(escrituraCon({ periodo: { valor: 0.02, unidad: "grado", magnitud: "tiempo" } }))],
    ["tiempos", con(escrituraCon({ periodo: { valor: 0.02, unidad: "segundo", magnitud: "angulo" } }))],
    ["propiedad", con((c) => ({ ...c, propiedades: c.propiedades.filter((p) => p.estadoDe !== "volver") }))],
    ["propiedad", con((c) => ({ ...c, propiedades: c.propiedades.filter((p) => p.estadoDe !== "mover") }))],
    ["propiedad", con((c) => ({ ...c, propiedades: c.propiedades.map((p) => (p.estadoDe === "volver" ? { ...p, rango: { ...p.rango, max: { ...p.rango.max, valor: 90 } } } : p)) }))],
    ["propiedad", con((c) => ({ ...c, propiedades: c.propiedades.map((p) => ({ ...p, rango: { min: p.rango.max, max: p.rango.max } })) }))],
    ["propiedad", con((c) => ({ ...c, propiedades: c.propiedades.map((p) => (p.estadoDe === "volver" ? { ...p, rango: { ...p.rango, min: { ...p.rango.min, valor: 10 } } } : p)) }))],
    ["propiedad", con((c) => ({ ...c, propiedades: c.propiedades.map((p) => (p.estadoDe === "volver" ? { ...p, unidad: "cm" } : p)) }))],
  ]
  casos.forEach(([causa, r], i) => {
    assert.equal(r.ok, false, `caso ${i}`)
    assert.deepEqual(r.falla, { codigo: "CODEGEN_ESCRITURA_INCOHERENTE", datos: { tipo: SERVO, protocolo: PROTOCOLO, causa } }, `caso ${i}`)
  })
  // El pulso tiene que entrar en la variable del programa (16 bits): un período y un pulso enormes no pasan.
  const enorme = con(escrituraCon({ periodo: SEG(0.1), pulsoEnMaximo: SEG(0.07) }), { ...BACKEND, periodoUs: 100000 })
  assert.deepEqual(enorme.falla?.datos.causa, "tiempos")
  // Una acción sin complemento no tiene reposo: sigue siendo su propio error, antes de mirar el protocolo.
  assert.equal(con((c) => ({ ...c, acciones: ["mover"] })).falla.codigo, "CODEGEN_REPOSO_NO_DECLARADO")
})

test("FAL-3 el backend no puede dar más señales de las que tiene: sin canales libres no hay programa", () => {
  const p = proyecto(pulsadorYServo())
  const r = generarPrograma(p, K, { escrituras: { [PROTOCOLO]: [{ ...BACKEND, canales: 0 }] } })
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_ESCRITURA_INCOHERENTE")
  assert.deepEqual(r.error.datos, { comportamiento: "beh-2", componente: "cmp-1", tipo: SERVO, protocolo: PROTOCOLO, causa: "canales", canales: 0 })
  assert.equal(generarPrograma(p, K, { escrituras: { [PROTOCOLO]: [{ ...BACKEND, canales: 1 }] } }).ok, true, "con uno alcanza para un servo")
})

test("FAL-4 el código de un driver pasa por la misma aduana que el de lectura: una línea que no es ASCII o un nombre raro frenan el programa", () => {
  const p = proyecto(pulsadorYServo())
  const con = (cambios) => generarPrograma(p, K, { escrituras: { [PROTOCOLO]: [{ ...BACKEND, ...cambios }] } })
  assert.equal(con({}).ok, true, "control")
  const conAcento = con({ driver: [...BACKEND.driver, "// posición"] })
  assert.equal(conAcento.ok, false)
  assert.equal(conAcento.error.codigo, "CODEGEN_DATO_NO_EMITIBLE")
  for (const cambios of [{ iniciar: "posicion iniciar" }, { escribir: "x; system(1)" }]) {
    const r = con(cambios)
    assert.equal(r.ok, false, JSON.stringify(cambios))
    assert.equal(r.error.codigo, "CODEGEN_IDENTIFICADOR_INVALIDO")
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// Lo que ve el agente y lo que lee el alumno
// ════════════════════════════════════════════════════════════════════════════════════

// Corte U-5 (2026-12-04): las dos primeras afirmaciones decían `[ESP32]`. El UNO no figuraba
// porque el par (servo, arduino-uno) no tenía revisión eléctrica; el dueño la firmó ese día y,
// como el UNO ya declaraba su temporizador desde U-5a, ahora la generabilidad lo lista. Se cambió
// a propósito. El resto del test (sin backend, nadie genera) no cambió.
test("AGE-1 la generabilidad mira la escritura placa por placa y coincide con lo que hace generarPrograma", () => {
  const de = (g, tipo) => g.componentes.find((c) => c.tipo === tipo)
  const g = generabilidad(K)
  assert.deepEqual(de(g, SERVO).generableEn, [ESP32, UNO])
  assert.deepEqual(de(g, SERVO).acciones.map((a) => [a.accion, a.escritura.soportada, a.generableEn]), [["mover", true, [ESP32, UNO]], ["volver", true, [ESP32, UNO]]])
  assert.equal(generarPrograma(proyecto(pulsadorYServo()), K).ok, true)
  // Sin backend de escritura, el servo deja de ser generable y dice por qué; el LED ni se entera.
  const sin = generabilidad(K, { escrituras: {} })
  assert.deepEqual(de(sin, SERVO).generableEn, [])
  assert.deepEqual(de(sin, SERVO).acciones.map((a) => [a.accion, a.escritura.soportada, a.escritura.codigo, a.generableEn]), [["mover", false, "CODEGEN_ESCRITURA_SIN_BACKEND", []], ["volver", false, "CODEGEN_ESCRITURA_SIN_BACKEND", []]])
  assert.deepEqual(de(sin, "led"), de(g, "led"))
  assert.equal(generarPrograma(proyecto(pulsadorYServo()), K, { escrituras: {} }).ok, false)
})

test("ALU-1 si la escritura falla, el alumno lee que Tecnia Bot todavía no sabe manejar esa pieza, con su nombre", () => {
  const p = proyecto(pulsadorYServo())
  for (const codigo of ["CODEGEN_ESCRITURA_SIN_BACKEND", "CODEGEN_ESCRITURA_INCOHERENTE"]) {
    const texto = porQueNoHayPrograma({ codigo, datos: { componente: "cmp-1" } }, { proyecto: p, conocimiento: K })
    assert.match(texto, /todavía no sabe manejar «Servo SG90» como lo pide la regla/, codigo)
  }
})
