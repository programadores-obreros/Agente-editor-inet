// Corte U-5a: backend del servo para el temporizador de 16 bits del Arduino UNO, y rechazo del pin.
//
// Decisión del dueño (2026-12-04): en el UNO el servo se maneja SIN librería, con el temporizador
// de 16 bits por registros. Ese temporizador sale sólo por dos pines (D9 y D10), y por eso el
// servo sólo puede ir ahí.
//
// Qué protege este archivo:
// - el dato nuevo de la placa (`backends.platformio.temporizadores` y `salidasDeTemporizador`),
//   que no entra al hash del catálogo;
// - el driver, línea por línea, y la cuenta de sus números (tope 39 999; comparación 1999, 2999,
//   3999);
// - que el backend se elige por el temporizador que declara la placa, nunca por su id;
// - el rechazo: el terminal del servo pide PWM, y en el UNO eso deja pasar D3, D5, D6 y D11. Con
//   este driver un servo ahí COMPILA y no se mueve: sería un OK falso. El generador lo frena con
//   `CODEGEN_PIN_SIN_TEMPORIZADOR` y dice qué pines sirven;
// - fallar cerrado si la placa declara el temporizador y no sus salidas;
// - que lo que habilita el programa es el par (servo, UNO) del anexo de revisión, y nada más:
//   sin ese par, no hay programa en ningún pin (ANX-1).
//
// YA NO SE INYECTA UNA REVISIÓN (corte U-5, 2026-12-04). Hasta ese día el par (servo, UNO) no
// estaba en `conocimiento/anexos/revision-electrica.ts` (faltaba la firma del dueño), el generador
// cortaba antes con `CODEGEN_NO_ADMITIDO`, y para llegar al backend cada test le pasaba al
// generador una revisión de prueba (`CON_EL_PAR`). El dueño firmó el par ese día: los tests usan
// ahora el anexo REAL, así que un verde acá ya habla de lo que el bot hace. Si alguien saca el par,
// se ponen rojos GEN-U1, RCH-1 a RCH-5 y ALU-U1 además de ANX-1. El texto firmado y lo que promete
// se protegen en `uno-servo-revision.test.mjs`.
//
// Lo que este archivo NO prueba: que un servo se mueva, ni que la señal mida 50 Hz y el ancho que
// dice (deuda UNO-SERVO-SENAL-01). El programa sólo se compiló (`-Wall -Wextra`, sin advertencias
// en el programa) y se miraron los valores de los registros en el binario, 2026-12-04; la
// compilación opt-in está en `codegen-uno-compilacion.test.mjs`.
//
// Mutaciones: ver el mensaje del commit de este corte (qué línea se rompió y qué test la vio).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirPlaca, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { construirCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { generarPrograma, resolverEscritura } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { BACKENDS_DE_ESCRITURA, backendDeEscritura } = await import(join(REPO, "opencode/codegen/escrituras.ts"))
const { porQueNoHayPrograma } = await import(join(REPO, "opencode/codegen/por-que-no-hay-programa.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const SERVO = "servo-sg90"
const PROTOCOLO = "pulso-de-posicion"
const LEDC = "ledc-arduino-2"
const TEMPORIZADOR = "timer1-icr-16mhz"
const BACKEND_LEDC = BACKENDS_DE_ESCRITURA[PROTOCOLO].find((b) => b.temporizador === LEDC)
const BACKEND = BACKENDS_DE_ESCRITURA[PROTOCOLO].find((b) => b.temporizador === TEMPORIZADOR)

/** El anexo real SIN el par (servo, UNO): el estado anterior al corte U-5. Lo usa ANX-1. */
const SIN_EL_PAR = {
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === SERVO && r.placa === UNO)),
}

function proyecto(ops, catalogo = K.catalogo) {
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-codegen-servo-uno", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
/** Placa + pulsador (cmp-0) + servo (cmp-1) + la regla «mientras esté presionado, mover». */
const pulsadorYServo = (placa, pinDelPulsador, pinDelServo) => [
  ["SetPlaca", { placa }],
  ["AgregarComponente", { tipo: "pulsador" }],
  ["AgregarComponente", { tipo: SERVO, propiedades: { posicionDeTrabajo: 90, posicionDeReposo: 0 } }],
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: pinDelPulsador }],
  ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: pinDelServo }],
  ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "mover" } } }],
]
const enUno = (pinDelServo, catalogo) => proyecto(pulsadorYServo(UNO, "D2", pinDelServo), catalogo)
const enEsp32 = (pinDelServo, catalogo) => proyecto(pulsadorYServo(ESP32, "GPIO4", pinDelServo), catalogo)
const servoDelCatalogo = K.catalogo.obtenerComponente(SERVO)

/**
 * Un Component Knowledge igual al activo salvo por el `backends.platformio` de UNA placa. Sirve
 * para probar qué hace el generador con un dato de placa distinto. `backends` no entra al hash,
 * así que un proyecto armado con este catálogo lleva el mismo hash que uno armado con el activo.
 */
const conocimientoCon = (idPlaca, transformar) =>
  crearConocimiento(
    construirCatalogo(
      {
        version: VERSION_CATALOGO_MINIMO,
        componentes: COMPONENTES_CATALOGO_MINIMO,
        placas: PLACAS_CATALOGO_MINIMO.map((p) => (p.id === idPlaca ? { ...p, backends: { ...p.backends, platformio: transformar(p.backends.platformio) } } : p)),
        unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS },
      },
      sha256Hex,
    ),
  )
const sinSalidas = ({ salidasDeTemporizador: _, ...platformio }) => platformio
const conSalidas = (salidasDeTemporizador) => (platformio) => ({ ...platformio, salidasDeTemporizador })
const generarEn = (conocimiento, armar, opciones = {}) => generarPrograma(armar(conocimiento.catalogo), conocimiento, opciones)

// ════════════════════════════════════════════════════════════════════════════════════
// El dato de la placa
// ════════════════════════════════════════════════════════════════════════════════════

test("DAT-U1 el UNO declara su temporizador y por qué pines sale: D9 y D10, que existen, son salida y tienen PWM", () => {
  const { platformio } = K.placa(UNO).backends
  assert.deepEqual(platformio.temporizadores, [TEMPORIZADOR])
  assert.deepEqual(platformio.salidasDeTemporizador, { [TEMPORIZADOR]: ["D9", "D10"] })
  for (const id of platformio.salidasDeTemporizador[TEMPORIZADOR]) {
    const pin = K.placa(UNO).pines.find((p) => p.id === id)
    assert.ok(pin, `${id} no es un pin de la placa`)
    assert.equal(pin.capacidades.salidaDigital, true, id)
    assert.equal(pin.capacidades.pwm, true, id)
  }
  // El id del temporizador ata el supuesto de reloj y no nombra placa ni plataforma (test 27 de codegen-s1).
  assert.match(TEMPORIZADOR, /16mhz$/)
  assert.equal(admitirPlaca(K, UNO).officiallySupported, true)
})

// REESCRITO A PROPÓSITO en el corte de la familia A: la primera línea decía `version === "2.8.0"`.
// El catálogo subió a 2.9.0 por las cuatro piezas nuevas, no por este dato. Lo que el test protege
// (que el dato del temporizador no entra al hash) lo dicen las dos últimas líneas, que no cambiaron;
// la versión se compara contra la fijada, que es la fuente única.
test("DAT-U2 el dato va en `backends`: no cambia la versión ni el hash del catálogo, y otro dato ahí tampoco lo cambia", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.equal(conocimientoCon(UNO, sinSalidas).catalogo.hash, K.catalogo.hash)
  assert.equal(conocimientoCon(UNO, conSalidas({ [TEMPORIZADOR]: ["D3"] })).catalogo.hash, K.catalogo.hash)
})

test("DAT-U3 la admisión de la placa rechaza unas salidas de temporizador incoherentes, y acepta las reales", () => {
  const informe = (transformar) => admitirPlaca(conocimientoCon(UNO, transformar), UNO)
  assert.deepEqual(informe((x) => x).problemas, [], "control: sin tocar nada, admite")
  assert.equal(informe((x) => x).officiallySupported, true)
  const rotas = [
    ["temporizador que la placa no ofrece", conSalidas({ [TEMPORIZADOR]: ["D9", "D10"], "otro-temporizador": ["D9"] }), 'salidasDeTemporizador nombra "otro-temporizador", que la placa no declara en temporizadores'],
    ["salidas sin el temporizador declarado", ({ temporizadores: _, ...x }) => x, `salidasDeTemporizador nombra "${TEMPORIZADOR}", que la placa no declara en temporizadores`],
    ["lista vacía", conSalidas({ [TEMPORIZADOR]: [] }), `salidasDeTemporizador de "${TEMPORIZADOR}" no tiene ningún pin`],
    ["pin que no existe", conSalidas({ [TEMPORIZADOR]: ["D9", "D99"] }), `salida "D99" del temporizador "${TEMPORIZADOR}" no es un pin de la placa`],
    // A0 existe, pero en este modelo no es una salida digital.
    ["pin que no es salida digital", conSalidas({ [TEMPORIZADOR]: ["D9", "A0"] }), `salida "A0" del temporizador "${TEMPORIZADOR}" no es una salida digital`],
  ]
  for (const [nombre, romper, problema] of rotas) {
    const r = informe(romper)
    assert.deepEqual(r.problemas, [`semantico: ${problema}`], nombre)
    assert.equal(r.flags.semantico, false, nombre)
    assert.equal(r.officiallySupported, false, nombre)
  }
})

test("DAT-U4 el driver está fijado línea por línea: los números del temporizador no se cambian sin que un test lo vea", () => {
  // GEN-U1 comprueba que el programa trae las líneas de `BACKEND.driver`, pero las lee del propio
  // backend: si alguien cambia un número, GEN-U1 sigue verde. Por eso el texto va escrito acá.
  assert.deepEqual(BACKEND.driver, [
    "// pulso-de-posicion (temporizador de 16 bits, por registros): la placa repite sola un pulso",
    "// cada 20 ms; el ancho del pulso, en microsegundos, es la posicion que se le pide a la pieza.",
    "// Sin libreria. Reloj de 16 MHz con prescaler 8: 2 cuentas por microsegundo. Solo sale por las",
    "// dos salidas de ese temporizador; cual es la de cada pin lo dice el core (digitalPinToTimer).",
    "#if F_CPU != 16000000L",
    "#error pulso-de-posicion: este driver supone un reloj de 16 MHz",
    "#endif",
    "static const uint32_t POSICION_PERIODO_US = 20000;",
    "static const uint8_t POSICION_CUENTAS_POR_US = 2;",
    "static const uint8_t POSICION_CANALES = 2;",
    "static uint8_t posicion_salida[POSICION_CANALES] = {NOT_ON_TIMER, NOT_ON_TIMER};",
    "",
    "static void posicion_iniciar(uint8_t pin, uint8_t canal) {",
    "  const uint8_t salida = digitalPinToTimer(pin);",
    "  if (canal >= POSICION_CANALES || (salida != TIMER1A && salida != TIMER1B)) return;",
    "  posicion_salida[canal] = salida;",
    "  // Modo 14: cuenta de 0 a ICR1 y vuelve a 0. No se pisan los bits de la otra salida.",
    "  ICR1 = (uint16_t)(POSICION_PERIODO_US * POSICION_CUENTAS_POR_US - 1UL);",
    "  TCCR1A = (TCCR1A & (_BV(COM1A1) | _BV(COM1B1))) | _BV(WGM11);",
    "  TCCR1B = _BV(WGM13) | _BV(WGM12) | _BV(CS11);",
    "  pinMode(pin, OUTPUT);",
    "}",
    "",
    "static void posicion_escribir(uint8_t canal, uint16_t pulso_us) {",
    "  if (canal >= POSICION_CANALES) return;",
    "  // El pin esta en alto desde 0 hasta la comparacion, incluida: comparacion = cuentas - 1.",
    "  const uint16_t comparacion = (uint16_t)((uint32_t)pulso_us * POSICION_CUENTAS_POR_US - 1UL);",
    "  const uint8_t estado = SREG;",
    "  noInterrupts();",
    "  if (posicion_salida[canal] == TIMER1A) {",
    "    OCR1A = comparacion;",
    "    TCCR1A |= _BV(COM1A1);",
    "  } else if (posicion_salida[canal] == TIMER1B) {",
    "    OCR1B = comparacion;",
    "    TCCR1A |= _BV(COM1B1);",
    "  }",
    "  SREG = estado;",
    "}",
  ])
  assert.deepEqual(
    { temporizador: BACKEND.temporizador, periodoUs: BACKEND.periodoUs, canales: BACKEND.canales, salidas: BACKEND.salidas, iniciar: BACKEND.iniciar, escribir: BACKEND.escribir, terminal: BACKEND.terminal },
    { temporizador: TEMPORIZADOR, periodoUs: 20000, canales: 2, salidas: "del-temporizador", iniciar: "posicion_iniciar", escribir: "posicion_escribir", terminal: { electrica: "digital", direccion: "salida" } },
  )
  // La misma cuenta, hecha acá con los números que el driver trae escritos. Reloj de 16 MHz y
  // prescaler 8 (el bit CS11 solo): 2 cuentas por microsegundo.
  const cuentasPorUs = 16000000 / 8 / 1000000
  assert.equal(cuentasPorUs, 2)
  assert.equal(20000 * cuentasPorUs - 1, 39999, "tope: 40 000 cuentas = 20 ms = 50 Hz")
  assert.deepEqual([1000, 1500, 2000].map((us) => us * cuentasPorUs - 1), [1999, 2999, 3999])
  // El pulso más largo que deja pasar `resolverEscritura` es menor que el período: la comparación
  // siempre es menor que el tope y entra en 16 bits.
  assert.ok(20000 * cuentasPorUs - 1 <= 65535)
  // Las dos señales que promete son las dos salidas que la placa declara.
  assert.equal(BACKEND.canales, K.placa(UNO).backends.platformio.salidasDeTemporizador[TEMPORIZADOR].length)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Qué backend se elige
// ════════════════════════════════════════════════════════════════════════════════════

test("ELE-1 el backend se elige por el temporizador que declara la placa, no por la placa: cambiando sólo ese dato, cambia el driver", () => {
  assert.equal(backendDeEscritura(BACKENDS_DE_ESCRITURA, PROTOCOLO, [TEMPORIZADOR]), BACKEND)
  assert.equal(backendDeEscritura(BACKENDS_DE_ESCRITURA, PROTOCOLO, [LEDC]), BACKEND_LEDC)
  assert.notEqual(BACKEND, BACKEND_LEDC)
  const con = (placa, temporizadores) => resolverEscritura(servoDelCatalogo, "mover", { conocimiento: K, placa: { ...K.placa(placa), backends: { platformio: { ...K.placa(placa).backends.platformio, temporizadores } } } })
  // Las placas reales.
  assert.equal(con(UNO, [TEMPORIZADOR]).backend, BACKEND)
  assert.equal(con(ESP32, [LEDC]).backend, BACKEND_LEDC)
  // Las mismas placas con el temporizador de la otra: si el generador mirara el id de la placa,
  // estos dos darían el backend de siempre.
  assert.equal(con(UNO, [LEDC]).backend, BACKEND_LEDC)
  assert.equal(con(ESP32, [TEMPORIZADOR]).backend, BACKEND)
  // Y de punta a punta: un ESP32 que declarara ese temporizador y sus salidas llevaría ese driver.
  const esp32Cambiado = conocimientoCon(ESP32, (x) => ({ ...x, temporizadores: [TEMPORIZADOR], salidasDeTemporizador: { [TEMPORIZADOR]: ["GPIO18"] } }))
  const r = generarEn(esp32Cambiado, (catalogo) => enEsp32("GPIO18", catalogo), {})
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.match(r.archivos["src/main.cpp"], /^ {2}TCCR1B = /m)
  assert.doesNotMatch(r.archivos["src/main.cpp"], /ledc/)
})

// ════════════════════════════════════════════════════════════════════════════════════
// El programa (con el anexo real: ver el encabezado)
// ════════════════════════════════════════════════════════════════════════════════════

test("GEN-U1 con el anexo real, el servo en D9 y en D10 genera: el driver una vez, el pin de la placa, arranque en reposo y sin librería", () => {
  for (const [pin, numero] of [["D9", 9], ["D10", 10]]) {
    const r = generarPrograma(enUno(pin), K)
    assert.equal(r.ok, true, `${pin}: ${JSON.stringify(r.error ?? null)}`)
    assert.equal(r.environment, "arduino-uno")
    const texto = r.archivos["src/main.cpp"]
    const l = texto.split("\n")
    assert.ok(l.includes(`static const uint8_t PIN_CMP_1_SENAL = ${numero};  // cmp-1 (servo-sg90).senal -> ${pin}`), pin)
    const desde = l.indexOf("// cmp-1.senal: protocolo pulso-de-posicion. Component Knowledge: periodo 0.02 s, pulso de 0.001 s a 0.002 s.")
    assert.ok(desde > 0, "falta el comentario de la escritura")
    assert.deepEqual(l.slice(desde + 1, desde + 5), [
      "static const uint8_t CANAL_CMP_1_SENAL = 0;",
      "static const uint16_t PULSO_US_CMP_1_SENAL_MOVER = 1500;  // 90 grado",
      "static const uint16_t PULSO_US_CMP_1_SENAL_VOLVER = 1000;  // 0 grado",
      "static uint16_t pulso_actual_cmp_1_senal = PULSO_US_CMP_1_SENAL_VOLVER;",
    ])
    assert.deepEqual(l.slice(l.indexOf("void setup() {"), l.indexOf("void loop() {")).slice(0, 5), [
      "void setup() {",
      "  pinMode(PIN_CMP_0_SENAL, INPUT_PULLUP);",
      "  posicion_iniciar(PIN_CMP_1_SENAL, CANAL_CMP_1_SENAL);",
      "  posicion_escribir(CANAL_CMP_1_SENAL, PULSO_US_CMP_1_SENAL_VOLVER);  // cmp-1 arranca en reposo (volver)",
      "}",
    ])
    // El driver va entero, en orden y una sola vez; nada del driver del otro temporizador.
    const inicio = l.indexOf(BACKEND.driver[0])
    assert.ok(inicio > 0)
    assert.deepEqual(l.slice(inicio, inicio + BACKEND.driver.length), [...BACKEND.driver])
    for (const linea of ["#if F_CPU != 16000000L", "static void posicion_iniciar(uint8_t pin, uint8_t canal) {", "  TCCR1B = _BV(WGM13) | _BV(WGM12) | _BV(CS11);"]) assert.equal(texto.split(linea).length - 1, 1, linea)
    assert.doesNotMatch(texto, /ledc|POSICION_BITS/)
    // El pin del servo no se maneja a mano en ningún lado, y no hay librería.
    assert.doesNotMatch(texto, /pinMode\(PIN_CMP_1_SENAL|digitalWrite\(PIN_CMP_1_SENAL|analogWrite|Servo/)
    assert.deepEqual(texto.match(/^#include.*$/gm), ["#include <Arduino.h>"])
    assert.doesNotMatch(r.archivos["platformio.ini"], /lib_deps|build_flags|lib_/)
    assert.match(r.archivos["platformio.ini"], /^board = uno$/m)
  }
  // Determinismo.
  assert.equal(generarPrograma(enUno("D9"), K).archivos["src/main.cpp"], generarPrograma(enUno("D9"), K).archivos["src/main.cpp"])
})

// ════════════════════════════════════════════════════════════════════════════════════
// El rechazo del pin
// ════════════════════════════════════════════════════════════════════════════════════

test("RCH-1 el servo en D3, D5, D6 o D11 (que tienen PWM y se dejan armar) NO genera: el pin no es salida del temporizador, y el error dice cuáles sirven", () => {
  for (const pin of ["D3", "D5", "D6", "D11"]) {
    // Control: el proyecto se arma y el pin tiene PWM. Lo que lo frena no es el Engine: es este corte.
    assert.equal(K.placa(UNO).pines.find((p) => p.id === pin).capacidades.pwm, true, pin)
    const r = generarPrograma(enUno(pin), K)
    assert.equal(r.ok, false, pin)
    assert.equal("archivos" in r, false, pin)
    assert.equal(r.error.codigo, "CODEGEN_PIN_SIN_TEMPORIZADOR", pin)
    assert.deepEqual(r.error.datos, { comportamiento: "beh-2", componente: "cmp-1", tipo: SERVO, terminal: "senal", pin, placa: UNO, temporizador: TEMPORIZADOR, pinesValidos: ["D9", "D10"] }, pin)
  }
})

test("RCH-2 cada pin de la lista cuenta: sacando uno, ese pin deja de generar y el otro sigue", () => {
  for (const [queda, sale] of [["D9", "D10"], ["D10", "D9"]]) {
    const k = conocimientoCon(UNO, conSalidas({ [TEMPORIZADOR]: [queda] }))
    assert.equal(generarEn(k, (catalogo) => enUno(queda, catalogo)).ok, true, `${queda} sigue`)
    const r = generarEn(k, (catalogo) => enUno(sale, catalogo))
    assert.equal(r.ok, false, sale)
    assert.equal(r.error.codigo, "CODEGEN_PIN_SIN_TEMPORIZADOR")
    assert.deepEqual([r.error.datos.pin, r.error.datos.pinesValidos], [sale, [queda]])
  }
})

test("RCH-3 falla cerrado: una placa que declara el temporizador sin sus salidas no genera en NINGÚN pin, ni siquiera en D9", () => {
  const sinLista = [
    ["sin `salidasDeTemporizador`", sinSalidas],
    ["con salidas sólo de otro temporizador", conSalidas({ "otro-temporizador": ["D9", "D10"] })],
    ["con la lista vacía", conSalidas({ [TEMPORIZADOR]: [] })],
  ]
  for (const [nombre, transformar] of sinLista) {
    const k = conocimientoCon(UNO, transformar)
    for (const pin of ["D9", "D10", "D3"]) {
      // Acá sólo se afirma el resultado: no hay programa. En los dos últimos casos el que frena es
      // la admisión de la placa (DAT-U3), antes de llegar al generador; el primero es el de abajo.
      const r = generarEn(k, (catalogo) => enUno(pin, catalogo))
      assert.equal(r.ok, false, `${nombre}, ${pin}`)
      assert.equal("archivos" in r, false, `${nombre}, ${pin}`)
    }
  }
  // El caso que la admisión de la placa NO frena (no declarar las salidas es un dato válido para
  // un temporizador que sale por cualquier pin): ahí el que frena es el generador, con su código.
  const k = conocimientoCon(UNO, sinSalidas)
  assert.equal(admitirPlaca(k, UNO).officiallySupported, true, "control: sin la lista, la placa se admite")
  for (const pin of ["D9", "D10", "D3"]) {
    const r = generarEn(k, (catalogo) => enUno(pin, catalogo))
    assert.equal(r.error.codigo, "CODEGEN_PIN_SIN_TEMPORIZADOR", pin)
    assert.deepEqual(r.error.datos, { comportamiento: "beh-2", componente: "cmp-1", tipo: SERVO, terminal: "senal", pin, placa: UNO, temporizador: TEMPORIZADOR, pinesValidos: [] }, pin)
  }
})

test("RCH-4 una clave heredada no es una lista de salidas: un temporizador llamado como una propiedad de Object también falla cerrado", () => {
  // Sin `Object.hasOwn`, `salidasDeTemporizador["toString"]` es una función y el chequeo revienta
  // (o, peor, deja pasar). El dato de la placa es un objeto común: hay que mirar sólo lo propio.
  const k = conocimientoCon(UNO, (x) => ({ ...x, temporizadores: ["toString"], salidasDeTemporizador: {} }))
  const r = generarEn(k, (catalogo) => enUno("D9", catalogo), { escrituras: { [PROTOCOLO]: [{ ...BACKEND, temporizador: "toString" }] } })
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PIN_SIN_TEMPORIZADOR")
  assert.deepEqual(r.error.datos.pinesValidos, [])
})

test("RCH-5 las salidas mandan aunque el backend diga «cualquiera»: si la placa las declara para ese temporizador, el pin tiene que ser una", () => {
  const k = conocimientoCon(ESP32, conSalidas({ [LEDC]: ["GPIO19"] }))
  assert.equal(generarEn(k, (catalogo) => enEsp32("GPIO19", catalogo), {}).ok, true)
  const r = generarEn(k, (catalogo) => enEsp32("GPIO18", catalogo), {})
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PIN_SIN_TEMPORIZADOR")
  assert.deepEqual(r.error.datos, { comportamiento: "beh-2", componente: "cmp-1", tipo: SERVO, terminal: "senal", pin: "GPIO18", placa: ESP32, temporizador: LEDC, pinesValidos: ["GPIO19"] })
  // Y al revés: el backend que las necesita no acepta «cualquiera» porque la placa no las declare
  // (es RCH-3); el que no las necesita, sin declaración, sigue aceptando cualquier pin.
  assert.equal(generarPrograma(enEsp32("GPIO18"), K).ok, true)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Lo que habilita el programa es el par del anexo, y nada más
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO A PROPÓSITO en el corte U-5 (2026-12-04). Hasta U-5a este test se llamaba «con el
// anexo REAL el servo en UNO sigue SIN programa, aun en D9» y afirmaba que el anexo tenía el servo
// sólo para el ESP32: era el estado de ese día, y estaba puesto para ponerse rojo cuando alguien
// sumara el par («ese texto lo firma una persona»). El dueño lo firmó el 2026-12-04 y el par entró.
// Lo que sigue protegiendo es la misma frontera, del otro lado: con el anexo real hay programa en
// D9 y D10; SIN ese par (y sólo sin ese par) no lo hay en ningún pin, por la pieza y no por la
// placa. Si el par se va del anexo, o el generador deja de mirarlo, este test lo ve.
test("ANX-1 lo que habilita el servo en UNO es su par en el anexo REAL: con él hay programa en D9 y D10; sin él, en ningún pin", () => {
  assert.deepEqual(REVISIONES_DEL_ANEXO.componentes.filter((r) => r.tipo === SERVO).map((r) => r.placa), [ESP32, UNO], "una revisión del servo por placa, y ninguna más")
  // Con el anexo real (sin pasarle nada al generador).
  for (const pin of ["D9", "D10"]) {
    const r = generarPrograma(enUno(pin), K)
    assert.equal(r.ok, true, `${pin}: ${JSON.stringify(r.error ?? null)}`)
    assert.equal(r.environment, UNO, pin)
  }
  assert.equal(generarPrograma(enUno("D3"), K).error.codigo, "CODEGEN_PIN_SIN_TEMPORIZADOR", "en D3 frena el pin, no la revisión")
  // Sin el par: el estado anterior. No hay programa en ningún pin, ni siquiera en D9.
  for (const pin of ["D9", "D10", "D3"]) {
    const r = generarPrograma(enUno(pin), K, { revisiones: SIN_EL_PAR })
    assert.equal(r.ok, false, pin)
    assert.equal("archivos" in r, false, pin)
    assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO", pin)
    assert.deepEqual(r.error.datos.noAdmitidos.map((x) => [x.kind, x.id]), [["componente", SERVO]], pin)
    assert.ok(r.error.datos.noAdmitidos[0].problemas.some((p) => p.includes("sin revisión eléctrica humana para la placa")), pin)
  }
  // Lo que el agente lee antes de planificar dice lo mismo (la generabilidad no mira pines).
  const de = (g) => g.componentes.find((c) => c.tipo === SERVO)
  assert.deepEqual(de(generabilidad(K)).generableEn, [ESP32, UNO])
  assert.deepEqual(de(generabilidad(K)).acciones.map((a) => [a.accion, a.generableEn]), [["mover", [ESP32, UNO]], ["volver", [ESP32, UNO]]])
  assert.deepEqual(de(generabilidad(K, { revisiones: SIN_EL_PAR })).generableEn, [ESP32])
  // El par del ESP32 no cubre al UNO, ni al revés: sacando el del ESP32, el UNO sigue.
  const sinElDelEsp32 = { placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === SERVO && r.placa === ESP32)) }
  assert.deepEqual(de(generabilidad(K, { revisiones: sinElDelEsp32 })).generableEn, [UNO])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Lo que lee el alumno
// ════════════════════════════════════════════════════════════════════════════════════

// Corte U-5: el título decía «(texto PROPUESTO)». El dueño aprobó este texto el 2026-12-04, sin
// cambiarle nada: el `assert.equal` de abajo es el texto aprobado, letra por letra.
test("ALU-U1 el alumno lee en qué pines puede ir el servo y en cuál está, con el nombre de la pieza y sin ningún código interno (texto aprobado por el dueño el 2026-12-04)", () => {
  const p = enUno("D3")
  const r = generarPrograma(p, K)
  const texto = porQueNoHayPrograma(r.error, { proyecto: p, conocimiento: K })
  assert.equal(texto, "Todavía no hay programa: en esta placa el Servo SG90 sólo se puede manejar desde D9 o D10, y está conectado a D3. Pasalo a alguno de esos pines. Las demás piezas y las reglas no cambian.")
  assert.doesNotMatch(texto, /CODEGEN|cmp-|servo-sg90|arduino-uno|timer1/)
  const con = (datos) => porQueNoHayPrograma({ codigo: "CODEGEN_PIN_SIN_TEMPORIZADOR", datos: { ...r.error.datos, ...datos } }, { proyecto: p, conocimiento: K })
  // Los pines salen de `datos`, no están escritos en el generador.
  assert.equal(con({ pin: "D11", pinesValidos: ["D5"] }), "Todavía no hay programa: en esta placa el Servo SG90 sólo se puede manejar desde D5, y está conectado a D11. Pasalo a ese pin. Las demás piezas y las reglas no cambian.")
  assert.match(con({ pinesValidos: ["D5", "D9", "D10"] }), /sólo se puede manejar desde D5, D9 o D10, y está conectado a D3\. Pasalo a alguno de esos pines\./)
  // Sin pines que sirvan, o sin saber cuál es el pin, no se inventa una indicación.
  const noSabe = "Todavía no hay programa: esta versión de Tecnia Bot todavía no sabe manejar «Servo SG90» como lo pide la regla. El montaje y las reglas siguen valiendo."
  for (const datos of [{ pinesValidos: [] }, { pinesValidos: undefined }, { pinesValidos: "D9" }, { pinesValidos: ["D9", 10] }, { pinesValidos: ["D9", ""] }, { pin: undefined }, { pin: "" }, { pin: 3 }]) assert.equal(con(datos), noSabe, JSON.stringify(datos))
  // Sin saber qué pieza es, la explicación general; sin proyecto, también.
  assert.equal(con({ componente: "cmp-99" }), "Todavía no hay programa: esta versión de Tecnia Bot no sabe programar este proyecto tal como está armado. El montaje y las reglas siguen valiendo.")
  assert.equal(porQueNoHayPrograma(r.error), "Todavía no hay programa: esta versión de Tecnia Bot no sabe programar este proyecto tal como está armado. El montaje y las reglas siguen valiendo.")
})

// ════════════════════════════════════════════════════════════════════════════════════
// El ESP32 no cambió
// ════════════════════════════════════════════════════════════════════════════════════

test("ESP-1 los programas del servo en ESP32 son los mismos, byte a byte, que antes de este corte", () => {
  // Los sha256 se tomaron generando con el commit anterior a U-5a (`a322909`) y se compararon con
  // lo que genera este corte: iguales. Si cambia el programa del ESP32 a propósito, hay que volver
  // a compilarlo y actualizar estos valores; si cambia sin querer, este test es el que avisa.
  //
  // REESCRITO A PROPÓSITO en el corte de la familia A (catálogo 2.9.0). El `main.cpp` lleva en su
  // cabecera el hash del catálogo con el que se generó, y ese hash cambió porque se sumaron cuatro
  // piezas: el sha256 del archivo entero dejó de coincidir sin que cambiara una sola línea de
  // código. Para seguir midiendo lo que este test protege (el programa, byte a byte), el hash del
  // catálogo activo se reemplaza por el de la 2.8.0, con el que se tomaron los valores; se
  // comprueba antes que aparece una sola vez, para no tapar un cambio de verdad.
  const HASH_DE_LA_280 = "1e6c6925e95870bd14121e6a9c7d550018660a30852f813225d4a2bc62b23130"
  const comoEnLa280 = (cpp) => {
    assert.equal(cpp.split(`catalogo: ${K.catalogo.hash} |`).length, 2, "el hash del catálogo aparece una sola vez, en la cabecera")
    return cpp.replace(`catalogo: ${K.catalogo.hash} |`, `catalogo: ${HASH_DE_LA_280} |`)
  }
  const servo = generarPrograma(enEsp32("GPIO18"), K)
  assert.equal(servo.ok, true)
  assert.equal(sha256Hex(comoEnLa280(servo.archivos["src/main.cpp"])), "57cfe3070faa7ffb45b24c3f4bb4630dd44b8613e35dce56f3d5691bf5cd6a3b")
  assert.equal(sha256Hex(servo.archivos["platformio.ini"]), "b4ea2df4fc2401ec488b0254ff714176119e561447817a99631de64da7321fde")
  const barrera = generarPrograma(
    proyecto([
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
    ]),
    K,
  )
  assert.equal(barrera.ok, true)
  assert.equal(sha256Hex(comoEnLa280(barrera.archivos["src/main.cpp"])), "d19ca79e5c2794c8f89c901f72f1fd5fd9e6d799ee11f2f65a42c2fff45912e7")
  // Y el driver del ESP32 no trae nada del temporizador nuevo.
  assert.doesNotMatch(servo.archivos["src/main.cpp"], /TCCR1|ICR1|OCR1|F_CPU|POSICION_CANALES/)
  assert.match(servo.archivos["src/main.cpp"], /ledcAttachPin\(pin, canal\);/)
})
