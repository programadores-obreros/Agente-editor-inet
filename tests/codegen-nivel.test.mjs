// Escritura por nivel, corte N1: la polaridad es un dato de la pieza y el arranque no la activa.
//
// Qué trae de nuevo, y por lo tanto qué protege este archivo:
// - una pieza puede DECLARAR que se le escribe por nivel y qué nivel es cada acción
//   (`ComponenteDatos.escritura` con `mecanismo: "nivel"` y `nivelDe`). Hasta acá el único nivel
//   que el generador sabía escribir salía de la forma ánodo–cátodo, y era siempre «encender» = ALTO;
// - cuando una pieza que declara sus niveles tiene el reposo en ALTO, `setup` escribe el reposo
//   ANTES de `pinMode(…, OUTPUT)`: con el orden de siempre el pin es salida un instante con el
//   nivel que traía (bajo al arrancar), y una pieza que se activa en bajo quedaría activada;
// - todo programa que ya se generaba es byte a byte el de antes. Eso incluye al LED con la regla
//   «apagar», cuyo reposo también es ALTO: su nivel sale de la forma, no de una declaración, y su
//   programa está fijado por otros dos archivos (`codegen-h02-inyeccion` D1, `codegen-pulso-eco`
//   REG-1). La primera versión de este corte decidía sólo por el nivel y esos dos tests la frenaron.
//
// Ninguna pieza real del catálogo declara todavía esta escritura (el relé va en otro corte). Por eso
// las piezas de acá son de PRUEBA: el tipo `led` del catálogo real con otros datos (así conserva
// nombre, dibujo y revisión eléctrica, que no son de este corte). En la mayoría el terminal deja de
// tener rol de ánodo: sin la declaración, esa pieza NO tiene escritura (test 4 de `codegen-s1`), así
// que todo nivel que aparezca en el programa salió del dato.
//
// Lo que este archivo NO prueba: qué hace un pin de verdad. La placa de N1-ARR-1 es un modelo:
// supone que escribir un nivel antes de configurar la salida deja ese nivel puesto, que es lo que se
// leyó en el core de Espressif instalado, no lo que se midió con un instrumento.
//
// Mutaciones: ver el mensaje del commit de este corte (qué línea se rompió y qué test la vio).

import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"
import { CATALOGO_FIJADO } from "./fixtures/catalogo-fijado.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { MECANISMOS_DE_ESCRITURA, NIVELES_LOGICOS } = await import(join(REPO, "opencode/nucleo/registros/vocabulario.ts"))
const { construirCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { generarPrograma, resolverEscritura } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const PIEZA = "led"
const LED = COMPONENTES_CATALOGO_MINIMO.find((c) => c.id === PIEZA)

// ════════════════════════════════════════════════════════════════════════════════════
// Piezas de prueba
// ════════════════════════════════════════════════════════════════════════════════════

const ACTIVA_EN_BAJO = { encender: "bajo", apagar: "alto" }
const ACTIVA_EN_ALTO = { encender: "alto", apagar: "bajo" }
const porNivel = (nivelDe, terminal = "anodo") => ({ terminal, mecanismo: "nivel", nivelDe })
/** El terminal de señal deja de ser un ánodo: la forma ya no dice nada sobre el nivel. */
const sinRolDeAnodo = (c) => ({ ...c, terminales: c.terminales.map((t) => (t.id === "anodo" ? { ...t, rol: "senal" } : t)) })
/** Una pieza cuya ÚNICA fuente de nivel es lo que declara. */
const piezaPorNivel = (nivelDe) => ({ ...sinRolDeAnodo(LED), escritura: porNivel(nivelDe) })

const datosDelCatalogo = (componentes) => ({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } })
const catalogoCon = (pieza) => construirCatalogo(datosDelCatalogo(COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === PIEZA ? pieza : c))), sha256Hex)
/** Un Component Knowledge igual al activo salvo por la pieza de prueba. */
const conocimientoCon = (pieza) => crearConocimiento(catalogoCon(pieza))
const K_BAJO = conocimientoCon(piezaPorNivel(ACTIVA_EN_BAJO))
const K_ALTO = conocimientoCon(piezaPorNivel(ACTIVA_EN_ALTO))
const enCatalogo = (pieza) => catalogoCon(pieza).obtenerComponente(PIEZA)

function proyecto(ops, conocimiento = K) {
  const { catalogo } = conocimiento
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-nivel", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
const regla = (sensor, cuando, actuador, accion) => ["SetComportamiento", { comportamiento: { cuando: { sensor, ...cuando }, entonces: { actuador, accion } } }]
const TEMPERATURA = { capacidad: "temperatura", comparador: ">", umbral: { valor: 35, unidad: "celsius", magnitud: "temperatura" } }
const DISTANCIA = { capacidad: "distancia", comparador: "<", umbral: { valor: 20, unidad: "cm", magnitud: "distancia" } }
const POSICIONES = { posicionDeTrabajo: 90, posicionDeReposo: 0 }
/** Los ids los reparte el proyecto en orden, y las conexiones gastan uno: por eso van escritos. */
const ledEn = (led, resistencia, pin) => [
  ["AgregarComponente", { tipo: "led" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AsignarPin", { componente: led, terminal: "anodo", pin }],
  ["Conectar", { desde: { componente: resistencia, terminal: "a" }, hasta: { componente: led, terminal: "anodo" } }],
]
const ultrasonico = [
  ["AgregarComponente", { tipo: "hcsr04" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: "GPIO5" }],
  ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: "GPIO18" }],
  ["Conectar", { desde: { componente: "cmp-0", terminal: "echo" }, hasta: { componente: "cmp-1", terminal: "a" } }],
  ["Conectar", { desde: { componente: "cmp-1", terminal: "b" }, hasta: { componente: "cmp-2", terminal: "a" } }],
]
const pulsador = [["AgregarComponente", { tipo: "pulsador" }], ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }]]
const sensorDeBus = (tipo) => [["AgregarComponente", { tipo }], ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO13" }]]
const servoEn = (id, pin) => [["AgregarComponente", { tipo: "servo-sg90", propiedades: POSICIONES }], ["AsignarPin", { componente: id, terminal: "senal", pin }]]
/** Placa + pulsador (cmp-0, GPIO4) + la pieza (cmp-1, GPIO18) con su resistencia (cmp-2) + la regla «mientras esté presionado, <accion>» (beh-4). */
const pulsadorYPieza = (accion = "encender") => [["SetPlaca", { placa: ESP32 }], ...pulsador, ...ledEn("cmp-1", "cmp-2", "GPIO18"), regla("cmp-0", presionado, "cmp-1", accion)]

const generarOk = (p, conocimiento = K) => {
  const r = generarPrograma(p, conocimiento)
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  return r
}
const programaDe = (conocimiento, accion) => generarOk(proyecto(pulsadorYPieza(accion), conocimiento), conocimiento)
const lineasDe = (r) => r.archivos["src/main.cpp"].split("\n")
const setupDe = (r) => {
  const l = lineasDe(r)
  return l.slice(l.indexOf("void setup() {"), l.indexOf("void loop() {") - 1)
}
/** El programa sin el hash del catálogo que lleva en el encabezado (para comparar entre catálogos). */
const sinHashDeCatalogo = (r, conocimiento) => `${r.archivos["src/main.cpp"]}\u0000${r.archivos["platformio.ini"]}`.replaceAll(conocimiento.catalogo.hash, "<catalogo>")

// ════════════════════════════════════════════════════════════════════════════════════
// Una placa de mentira que anota CADA cosa que el programa le hace a un pin, en orden
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * Traduce a JS el subconjunto de C++ que genera el backend (el mismo arnés de `codegen-s1`) y lo
 * corre contra una placa que guarda la HISTORIA del pin, no sólo cómo quedó.
 *
 * El modelo del pin es el peor caso para una pieza activa en bajo: arranca como entrada y con el
 * registro de salida en BAJO. `digitalWrite` cambia el registro aunque el pin no sea salida, y
 * `pinMode` no lo toca (es lo leído en el core de Espressif; no está medido en una placa).
 * Después de cada llamada se anota qué está MANEJANDO el pin: nada, si no es salida; si no, el nivel.
 */
function ejecutar(mainCpp) {
  const js = mainCpp
    .split("\n")
    .filter((linea) => !linea.trimStart().startsWith("//") && !linea.startsWith("#include"))
    .map((linea) => linea.replace(/\s*\/\/.*$/, ""))
    .join("\n")
    .replace(/static const uint8_t /g, "const ")
    .replace(/static float (\w+)\(\)/g, "function $1()")
    .replace(/void (setup|loop)\(\)/g, "function $1()")
    .replace(/const (float|bool) /g, "const ")
    .replace(/(\d)f\b/g, "$1")
  const placa = { modos: new Map(), registro: new Map(), entradas: new Map(), historia: [] }
  const anotar = (pin, llamada) => placa.historia.push({ pin, llamada, maneja: placa.modos.get(pin) === "OUTPUT" ? (placa.registro.get(pin) ?? 0) : null })
  const hw = {
    HIGH: 1,
    LOW: 0,
    INPUT_PULLUP: "INPUT_PULLUP",
    OUTPUT: "OUTPUT",
    pinMode: (pin, modo) => {
      placa.modos.set(pin, modo)
      anotar(pin, "pinMode")
    },
    digitalRead: (pin) => placa.entradas.get(pin) ?? hw.HIGH,
    digitalWrite: (pin, nivel) => {
      placa.registro.set(pin, nivel)
      anotar(pin, "digitalWrite")
    },
  }
  const programa = new Function("hw", `const { HIGH, LOW, INPUT_PULLUP, OUTPUT, pinMode, digitalRead, digitalWrite } = hw;\n${js}\nreturn { setup, loop };`)(hw)
  return { ...programa, placa, hw }
}
const PIN_DE_LA_PIEZA = 18
const PIN_DEL_PULSADOR = 4
/** Lo que el pin de la pieza manejó, llamada por llamada. */
const manejadoPor = (corrida) => corrida.placa.historia.filter((h) => h.pin === PIN_DE_LA_PIEZA).map((h) => h.maneja)

// ════════════════════════════════════════════════════════════════════════════════════
// El dato
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO a propósito (llave con transistor L5, 2026-12-05): decía «ninguna pieza real declara
// todavía una escritura por nivel». El buzzer activo es la primera, con «encender» en alto (lo exige
// la regla 3 de la admisión para una carga por llave NPN). Se fija la lista exacta, con su polaridad.
//
// REESCRITO OTRA VEZ (ventilador, L6, 2026-12-05): decía «la única … es el buzzer activo». El
// ventilador de 5 V es la segunda, con la misma polaridad (también va por llave NPN). Lista exacta.
test("N1-DAT-1 las piezas reales con escritura por nivel son el buzzer activo y el ventilador, que encienden en alto; y el catálogo sigue siendo el fijado", () => {
  assert.deepEqual(K.catalogo.componentes.filter((c) => c.escritura?.mecanismo === "nivel").map((c) => [c.id, c.escritura.terminal, { ...c.escritura.nivelDe }]), [
    ["buzzer-activo-5v", "llave", { encender: "alto", apagar: "bajo" }],
    ["ventilador-5v", "llave", { encender: "alto", apagar: "bajo" }],
  ])
  // El corte agrega una forma al tipo, no un dato: la identidad del catálogo no se mueve.
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.deepEqual([...MECANISMOS_DE_ESCRITURA], ["protocolo", "nivel"])
  assert.deepEqual([...NIVELES_LOGICOS], ["alto", "bajo"])
})

test("N1-DAT-2 el nivel de cada acción es significado: dos catálogos que sólo difieren en la polaridad tienen hashes distintos", () => {
  const bajo = catalogoCon(piezaPorNivel(ACTIVA_EN_BAJO))
  const alto = catalogoCon(piezaPorNivel(ACTIVA_EN_ALTO))
  const sinDeclarar = catalogoCon(sinRolDeAnodo(LED))
  assert.equal(new Set([bajo.hash, alto.hash, sinDeclarar.hash, K.catalogo.hash]).size, 4)
  assert.equal(catalogoCon(piezaPorNivel({ apagar: "alto", encender: "bajo" })).hash, bajo.hash, "el orden en que se escriben las acciones no es significado")
})

test("N1-ADM-1 la admisión acepta una escritura por nivel coherente, en las dos polaridades, y no pide PWM", () => {
  for (const nivelDe of [ACTIVA_EN_BAJO, ACTIVA_EN_ALTO]) {
    const informe = admitirComponente(conocimientoCon(piezaPorNivel(nivelDe)), PIEZA)
    assert.deepEqual(informe.problemas, [], JSON.stringify(nivelDe))
    assert.equal(informe.flags.semantico, true)
    assert.equal(informe.officiallySupported, true)
  }
  assert.equal(LED.terminales.find((t) => t.id === "anodo").requierePwm, undefined, "precondición: el terminal de prueba no declara PWM")
})

test("N1-ADM-2 la admisión falla cerrado ante una escritura por nivel a medias, y cada defecto dice lo suyo", () => {
  const informeDe = (pieza) => admitirComponente(conocimientoCon(pieza), PIEZA)
  const conEscritura = (cambiar) => ({ ...sinRolDeAnodo(LED), escritura: cambiar(porNivel(ACTIVA_EN_BAJO)) })
  const conTerminal = (cambiar) => ({ ...LED, terminales: LED.terminales.map((t) => (t.id === "anodo" ? cambiar({ ...t, rol: "senal" }) : t)), escritura: porNivel(ACTIVA_EN_BAJO) })
  // Cada caso rompe UNA sola cosa y tiene que dar SU problema: un caso que falla por todo a la vez
  // no distingue qué chequeo se rompió (la lección de la mutación P16 del ultrasónico).
  const casos = [
    ["mecanismo que no está en el registro", conEscritura((e) => ({ ...e, mecanismo: "magia" })), 'mecanismo desconocido "magia"'],
    ["terminal que no existe", conEscritura((e) => ({ ...e, terminal: "senal" })), 'el terminal "senal" no existe o no es una salida digital asignable'],
    ["terminal que va a un riel", conEscritura((e) => ({ ...e, terminal: "catodo" })), 'el terminal "catodo" no existe o no es una salida digital asignable'],
    ["terminal de entrada", conTerminal((t) => ({ ...t, direccion: "entrada" })), 'el terminal "anodo" no existe o no es una salida digital asignable'],
    ["terminal bidireccional", conTerminal((t) => ({ ...t, direccion: "bidireccional" })), 'el terminal "anodo" no existe o no es una salida digital asignable'],
    ["terminal analógico", conTerminal((t) => ({ ...t, electrica: "analogica" })), 'el terminal "anodo" no existe o no es una salida digital asignable'],
    ["sin nivelDe", conEscritura(({ nivelDe: _, ...e }) => e), "nivelDe no dice el nivel de cada acción"],
    ["nivelDe que es una lista", conEscritura((e) => ({ ...e, nivelDe: ["bajo", "alto"] })), "nivelDe no dice el nivel de cada acción"],
    ["nivelDe nulo", conEscritura((e) => ({ ...e, nivelDe: null })), "nivelDe no dice el nivel de cada acción"],
    ["falta una acción", conEscritura((e) => ({ ...e, nivelDe: { encender: "bajo" } })), 'la acción "apagar" no tiene un nivel declarado'],
    ["sobra una acción", conEscritura((e) => ({ ...e, nivelDe: { ...ACTIVA_EN_BAJO, mover: "alto" } })), 'nivelDe nombra una acción que la pieza no ofrece ("mover")'],
    ["nivel que no es un nivel", conEscritura((e) => ({ ...e, nivelDe: { encender: "LOW", apagar: "alto" } })), 'la acción "encender" tiene un nivel desconocido "LOW"'],
    ["nivel que es el nombre de algo heredado", conEscritura((e) => ({ ...e, nivelDe: { encender: "bajo", apagar: "toString" } })), 'la acción "apagar" tiene un nivel desconocido "toString"'],
    ["las dos acciones en bajo", conEscritura((e) => ({ ...e, nivelDe: { encender: "bajo", apagar: "bajo" } })), 'la acción "encender" y su complemento "apagar" no tienen niveles opuestos'],
    ["las dos acciones en alto", conEscritura((e) => ({ ...e, nivelDe: { encender: "alto", apagar: "alto" } })), 'la acción "apagar" y su complemento "encender" no tienen niveles opuestos'],
    ["una acción sin su complemento", { ...sinRolDeAnodo(LED), acciones: ["encender"], escritura: porNivel({ encender: "bajo" }) }, 'la acción "encender" no tiene complemento entre las de la pieza'],
    ["una pieza sin acciones", { ...sinRolDeAnodo(LED), acciones: [], escritura: porNivel({}) }, "la pieza no ofrece ninguna acción a la que darle un nivel"],
  ]
  for (const [nombre, pieza, problema] of casos) {
    const informe = informeDe(pieza)
    assert.equal(informe.flags.semantico, false, nombre)
    assert.equal(informe.officiallySupported, false, nombre)
    assert.ok(informe.problemas.some((p) => p.startsWith("semantico: escritura: ") && p.includes(problema)), `${nombre}: ${JSON.stringify(informe.problemas)}`)
  }
  // Los casos de un solo defecto dan un solo problema de escritura: nadie más lo está tapando.
  for (const nombre of ["terminal de entrada", "terminal analógico", "falta una acción", "las dos acciones en bajo", "nivel que no es un nivel"]) {
    const [, pieza] = casos.find(([n]) => n === nombre)
    assert.equal(informeDe(pieza).problemas.filter((p) => p.includes("escritura:")).length, nombre === "las dos acciones en bajo" ? 2 : 1, nombre)
  }
})

test("N1-ADM-3 una pieza mal declarada no llega a programa: el generador la frena en la admisión", () => {
  const k = conocimientoCon(piezaPorNivel({ encender: "bajo", apagar: "bajo" }))
  const r = generarPrograma(proyecto(pulsadorYPieza(), k), k)
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(r.error.datos.noAdmitidos.map((x) => x.id), [PIEZA])
  assert.equal("archivos" in r, false)
})

// ════════════════════════════════════════════════════════════════════════════════════
// El nivel sale del dato
// ════════════════════════════════════════════════════════════════════════════════════

test("N1-RES-1 el nivel de la acción y el del reposo salen de lo que declara la pieza, en las dos polaridades", () => {
  const nivelesDe = (pieza, accion) => {
    const r = resolverEscritura(enCatalogo(pieza), accion)
    assert.equal(r.ok, true, JSON.stringify(r))
    return r
  }
  assert.deepEqual(nivelesDe(piezaPorNivel(ACTIVA_EN_BAJO), "encender"), { ok: true, kind: "nivel", terminal: "anodo", reposo: "apagar", nivelObjetivo: "LOW", nivelReposo: "HIGH", declarada: true })
  assert.deepEqual(nivelesDe(piezaPorNivel(ACTIVA_EN_BAJO), "apagar"), { ok: true, kind: "nivel", terminal: "anodo", reposo: "encender", nivelObjetivo: "HIGH", nivelReposo: "LOW", declarada: true })
  assert.deepEqual(nivelesDe(piezaPorNivel(ACTIVA_EN_ALTO), "encender"), { ok: true, kind: "nivel", terminal: "anodo", reposo: "apagar", nivelObjetivo: "HIGH", nivelReposo: "LOW", declarada: true })
  assert.deepEqual(nivelesDe(piezaPorNivel(ACTIVA_EN_ALTO), "apagar"), { ok: true, kind: "nivel", terminal: "anodo", reposo: "encender", nivelObjetivo: "LOW", nivelReposo: "HIGH", declarada: true })
  // Sin la declaración, esta pieza no tiene escritura: lo de arriba no salió de su forma.
  const sinDeclarar = resolverEscritura(enCatalogo(sinRolDeAnodo(LED)), "encender")
  assert.equal(sinDeclarar.falla?.codigo, "CODEGEN_SIN_ESCRITURA")
  // Y si la forma dice una cosa y el dato otra, manda el dato: un ánodo con cátodo a masa que
  // declara que se enciende en bajo se escribe en bajo.
  assert.deepEqual(nivelesDe({ ...LED, escritura: porNivel(ACTIVA_EN_BAJO) }, "encender"), { ok: true, kind: "nivel", terminal: "anodo", reposo: "apagar", nivelObjetivo: "LOW", nivelReposo: "HIGH", declarada: true })
  // El LED real sigue por la forma, como siempre, y no dice que declara nada.
  assert.deepEqual(resolverEscritura(K.catalogo.obtenerComponente(PIEZA), "encender"), { ok: true, kind: "nivel", terminal: "anodo", reposo: "apagar", nivelObjetivo: "HIGH", nivelReposo: "LOW" })
})

test("N1-RES-2 escribir un nivel no pide temporizador ni placa: resuelve sin contexto y en una placa que no declara temporizadores", () => {
  const pieza = enCatalogo(piezaPorNivel(ACTIVA_EN_BAJO))
  const sinPlaca = resolverEscritura(pieza, "encender")
  assert.equal(sinPlaca.ok, true)
  // En la rama de #114 «la placa sin temporizadores» era el UNO real. Desde U-5a (a9c2206, servo en
  // el UNO) el UNO declara `timer1-icr-16mhz`, y la precondición se puso roja al traer #114 a la
  // punta de la cadena. Mismo arreglo que `codegen-servo` FAL-1: se le saca el dato a la placa (el
  // caso es el mismo, la placa de ejemplo ya no existe). Y se suma el UNO real, que ahora SÍ declara
  // uno: un nivel tiene que resolver igual con temporizador y sin él.
  const { temporizadores: _t, salidasDeTemporizador: _s, ...sinTemporizadores } = K.placa(UNO).backends.platformio
  const placaSinTemporizador = { ...K.placa(UNO), backends: { platformio: sinTemporizadores } }
  assert.equal(placaSinTemporizador.backends.platformio.temporizadores, undefined, "precondición: esa placa no declara temporizadores")
  assert.deepEqual(K.placa(UNO).backends.platformio.temporizadores, ["timer1-icr-16mhz"], "precondición: el UNO real declara uno")
  const sinTemporizador = resolverEscritura(pieza, "encender", { conocimiento: K_BAJO, placa: placaSinTemporizador })
  assert.deepEqual(sinTemporizador, sinPlaca)
  assert.deepEqual(resolverEscritura(pieza, "encender", { conocimiento: K_BAJO, placa: K.placa(UNO) }), sinPlaca)
  // Con el registro de backends de protocolo vacío tampoco cambia nada: no es un protocolo.
  assert.deepEqual(resolverEscritura(pieza, "encender", { conocimiento: K_BAJO, placa: K.placa(ESP32), escrituras: {} }), sinPlaca)
  // En la rama de #114 esto decía `[ESP32]`: el LED todavía no estaba revisado en el UNO. Desde
  // a322909 lo está, y la pieza de prueba es el tipo `led` (hereda esa revisión), así que es
  // generable en las dos placas aun sin ningún backend de protocolo.
  const g = generabilidad(K_BAJO, { escrituras: {} }).componentes.find((c) => c.tipo === PIEZA)
  assert.deepEqual(g.acciones.map((a) => [a.accion, a.escritura.soportada, a.generableEn]), [["encender", true, [ESP32, UNO]], ["apagar", true, [ESP32, UNO]]])
})

test("N1-RES-3 si el dato no alcanza para saber el nivel, no hay escritura: nunca un nivel por defecto", () => {
  const con = (pieza, accion = "encender") => resolverEscritura(enCatalogo(pieza), accion)
  const conEscritura = (cambiar) => ({ ...sinRolDeAnodo(LED), escritura: cambiar(porNivel(ACTIVA_EN_BAJO)) })
  const conTerminal = (cambiar) => ({ ...LED, terminales: LED.terminales.map((t) => (t.id === "anodo" ? cambiar({ ...t, rol: "senal" }) : t)), escritura: porNivel(ACTIVA_EN_BAJO) })
  assert.equal(con(conEscritura((e) => e)).ok, true, "control: sin tocar nada, resuelve")
  const casos = [
    ["terminal", con(conEscritura((e) => ({ ...e, terminal: "no-existe" })))],
    ["terminal", con(conEscritura((e) => ({ ...e, terminal: "catodo" })))],
    ["terminal", con(conTerminal((t) => ({ ...t, direccion: "entrada" })))],
    ["terminal", con(conTerminal((t) => ({ ...t, electrica: "analogica" })))],
    ["nivel", con(conEscritura(({ nivelDe: _, ...e }) => e))],
    ["nivel", con(conEscritura((e) => ({ ...e, nivelDe: null })))],
    ["nivel", con(conEscritura((e) => ({ ...e, nivelDe: { apagar: "alto" } })))],
    ["nivel", con(conEscritura((e) => ({ ...e, nivelDe: { encender: "bajo" } })))],
    ["nivel", con(conEscritura((e) => ({ ...e, nivelDe: { encender: "bajo", apagar: "bajo" } })))],
    ["nivel", con(conEscritura((e) => ({ ...e, nivelDe: { encender: "alto", apagar: "alto" } })))],
    ["nivel", con(conEscritura((e) => ({ ...e, nivelDe: { encender: "LOW", apagar: "alto" } })))],
    // `toString` existe en todo objeto: si la tabla de niveles se leyera sin mirar que la clave es
    // propia, esto se traduciría a «algo» en vez de a nada.
    ["nivel", con(conEscritura((e) => ({ ...e, nivelDe: { encender: "toString", apagar: "alto" } })))],
    // Una lista de un elemento se convierte sola en su texto al usarla de clave: no es un nivel.
    ["nivel", con(conEscritura((e) => ({ ...e, nivelDe: { encender: ["bajo"], apagar: "alto" } })))],
  ]
  casos.forEach(([causa, r], i) => {
    assert.equal(r.ok, false, `caso ${i}`)
    assert.deepEqual(r.falla, { codigo: "CODEGEN_ESCRITURA_INCOHERENTE", datos: { tipo: PIEZA, mecanismo: "nivel", causa } }, `caso ${i}`)
  })
  // Un mecanismo que el generador no conoce no se trata como un protocolo ni como un nivel.
  const raro = con(conEscritura((e) => ({ ...e, mecanismo: "magia" })))
  assert.deepEqual(raro.falla, { codigo: "CODEGEN_SIN_ESCRITURA", datos: { tipo: PIEZA, acciones: ["encender", "apagar"], mecanismo: "magia" } })
  // Sin complemento no hay reposo: sigue siendo su propio error, antes de mirar el mecanismo.
  assert.equal(con({ ...piezaPorNivel(ACTIVA_EN_BAJO), acciones: ["encender"] }).falla.codigo, "CODEGEN_REPOSO_NO_DECLARADO")
})

// ════════════════════════════════════════════════════════════════════════════════════
// El programa
// ════════════════════════════════════════════════════════════════════════════════════

test("N1-GEN-1 pieza activa en bajo, regla «encender»: el reposo es ALTO, se escribe antes de pinMode, y el loop escribe LOW para encender", () => {
  const r = programaDe(K_BAJO, "encender")
  assert.deepEqual(setupDe(r), [
    "void setup() {",
    "  pinMode(PIN_CMP_0_SENAL, INPUT_PULLUP);",
    "  digitalWrite(PIN_CMP_1_ANODO, HIGH);  // cmp-1 arranca en reposo (apagar)",
    "  pinMode(PIN_CMP_1_ANODO, OUTPUT);  // el reposo ya esta escrito: asi el pin no arranca como salida en bajo",
    "}",
  ])
  const l = lineasDe(r)
  assert.ok(l.includes("  digitalWrite(PIN_CMP_1_ANODO, beh_4 ? LOW : HIGH);"), l.join("\n"))
  assert.ok(l.includes("//   beh-4: cmp-0.estadoBooleano >= 1 ninguna -> cmp-1 encender (reposo: apagar)"))
  // Una sola configuración y una sola escritura de reposo: el orden nuevo no duplica nada.
  assert.equal(l.filter((x) => x.startsWith("  pinMode(PIN_CMP_1_ANODO")).length, 1)
  assert.equal(l.filter((x) => x.startsWith("  digitalWrite(PIN_CMP_1_ANODO")).length, 2)
})

// REESCRITO a propósito (llave con transistor L5, decisión 4 del dueño del 2026-12-05): decía que con
// el reposo en BAJO «el setup vuelve al orden de siempre». Ahora toda pieza que DECLARA sus niveles
// escribe el reposo antes de `pinMode`, sea cual sea el nivel; el comentario del `pinMode` cambia
// porque acá el pin no arrancaría en bajo por error: el reposo ES bajo.
test("N1-GEN-2 la misma pieza con la regla «apagar»: el reposo es encendida, o sea BAJO, y también se escribe antes de pinMode (decisión 4)", () => {
  const r = programaDe(K_BAJO, "apagar")
  assert.deepEqual(setupDe(r), [
    "void setup() {",
    "  pinMode(PIN_CMP_0_SENAL, INPUT_PULLUP);",
    "  digitalWrite(PIN_CMP_1_ANODO, LOW);  // cmp-1 arranca en reposo (encender)",
    "  pinMode(PIN_CMP_1_ANODO, OUTPUT);  // el reposo ya esta escrito antes de hacer el pin salida",
    "}",
  ])
  assert.ok(lineasDe(r).includes("  digitalWrite(PIN_CMP_1_ANODO, beh_4 ? HIGH : LOW);"))
})

// REESCRITO a propósito (llave con transistor L5, decisión 4 del dueño del 2026-12-05): decía que con
// el reposo en BAJO «declarar no agrega ni cambia nada» y que el programa era el del LED byte a byte.
// Ahora la pieza que declara sus niveles escribe el reposo antes de `pinMode` con CUALQUIER nivel, así
// que con «encender» también cambia el orden del arranque. Lo que este test sigue protegiendo: el LED
// (que saca el nivel de su forma) no cambia, y fuera de esas dos líneas los programas son el mismo.
test("N1-GEN-3 una pieza que declara «encender» en alto genera el programa del LED salvo el arranque, que escribe el reposo antes de pinMode con las dos reglas", () => {
  const declarada = conocimientoCon({ ...LED, escritura: porNivel(ACTIVA_EN_ALTO) })
  assert.notEqual(declarada.catalogo.hash, K.catalogo.hash, "precondición: son dos catálogos distintos")
  const ARRANQUE = {
    encender: [
      "  digitalWrite(PIN_CMP_1_ANODO, LOW);  // cmp-1 arranca en reposo (apagar)",
      "  pinMode(PIN_CMP_1_ANODO, OUTPUT);  // el reposo ya esta escrito antes de hacer el pin salida",
    ],
    apagar: [
      "  digitalWrite(PIN_CMP_1_ANODO, HIGH);  // cmp-1 arranca en reposo (encender)",
      "  pinMode(PIN_CMP_1_ANODO, OUTPUT);  // el reposo ya esta escrito: asi el pin no arranca como salida en bajo",
    ],
  }
  for (const accion of ["encender", "apagar"]) {
    const conDato = programaDe(declarada, accion)
    const conForma = programaDe(K, accion)
    // La que DECLARA arranca escribiendo; el LED, que saca el nivel de su forma, configura primero.
    assert.deepEqual(setupDe(conDato).slice(2, 4), ARRANQUE[accion], accion)
    assert.deepEqual(setupDe(conForma).slice(2, 4), ["  pinMode(PIN_CMP_1_ANODO, OUTPUT);", ARRANQUE[accion][0]], accion)
    // Fuera de esas dos líneas, los dos programas son el mismo.
    const sinArranque = (r, k) => sinHashDeCatalogo(r, k).replace(setupDe(r).slice(2, 4).join("\n"), "<arranque>")
    assert.equal(sinArranque(conDato, declarada), sinArranque(conForma, K), accion)
    assert.match(sinArranque(conForma, K), /<arranque>/, accion)
  }
})

test("N1-GEN-4 el mapa del programa señala las dos líneas del arranque también cuando van en el otro orden", () => {
  const r = programaDe(K_BAJO, "encender")
  const l = lineasDe(r)
  const { pasos, lineas } = r.mapa.alIniciar
  const paso = pasos.find((p) => p.componente === "cmp-1")
  assert.deepEqual({ papel: paso.papel, pin: paso.pin, reposo: paso.reposo }, { papel: "salida", pin: "GPIO18", reposo: "apagar" })
  assert.match(l[paso.lineas.desde - 1], /^  digitalWrite\(PIN_CMP_1_ANODO, HIGH\);/)
  assert.match(l[paso.lineas.hasta - 1], /^  pinMode\(PIN_CMP_1_ANODO, OUTPUT\);/)
  assert.equal(paso.lineas.hasta, paso.lineas.desde + 1)
  // Los pasos siguen cubriendo el interior de `setup` sin huecos ni líneas repetidas.
  const cubiertas = pasos.flatMap((p) => Array.from({ length: p.lineas.hasta - p.lineas.desde + 1 }, (_, i) => p.lineas.desde + i))
  assert.deepEqual(cubiertas, Array.from({ length: lineas.hasta - lineas.desde - 1 }, (_, i) => lineas.desde + 1 + i))
})

// ════════════════════════════════════════════════════════════════════════════════════
// El arranque
// ════════════════════════════════════════════════════════════════════════════════════

test("N1-ARR-1 la pieza activa en bajo nunca queda activada antes de que se cumpla la condición: el pin no es salida en bajo ni un instante", () => {
  const texto = programaDe(K_BAJO, "encender").archivos["src/main.cpp"]
  const corrida = ejecutar(texto)
  corrida.setup()
  // En `setup`: primero el nivel (el pin todavía no es salida: no maneja nada) y después la salida, ya en alto.
  assert.deepEqual(manejadoPor(corrida), [null, 1])
  // Pulsador suelto: vuelta tras vuelta, la pieza sigue en reposo.
  corrida.placa.entradas.set(PIN_DEL_PULSADOR, corrida.hw.HIGH)
  corrida.loop()
  corrida.loop()
  assert.deepEqual(manejadoPor(corrida), [null, 1, 1, 1])
  assert.equal(manejadoPor(corrida).includes(0), false, "el pin no puede haber manejado BAJO sin que se cumpla la condición")
  // Control: la historia SÍ ve el bajo cuando corresponde (si no, lo de arriba no probaría nada).
  corrida.placa.entradas.set(PIN_DEL_PULSADOR, corrida.hw.LOW)
  corrida.loop()
  assert.deepEqual(manejadoPor(corrida), [null, 1, 1, 1, 0])
  corrida.placa.entradas.set(PIN_DEL_PULSADOR, corrida.hw.HIGH)
  corrida.loop()
  assert.deepEqual(manejadoPor(corrida).at(-1), 1, "al soltar vuelve al reposo")
})

test("N1-ARR-2 la placa de mentira se prueba a sí misma: con el orden de antes VE el instante en bajo", () => {
  // El mismo programa, con las dos líneas del arranque en el orden que tenían antes de este corte.
  const l = programaDe(K_BAJO, "encender").archivos["src/main.cpp"].split("\n")
  const escribir = l.findIndex((x) => x.startsWith("  digitalWrite(PIN_CMP_1_ANODO, HIGH);"))
  assert.match(l[escribir + 1], /^  pinMode\(PIN_CMP_1_ANODO, OUTPUT\);/)
  ;[l[escribir], l[escribir + 1]] = [l[escribir + 1], l[escribir]]
  const corrida = ejecutar(l.join("\n"))
  corrida.setup()
  assert.deepEqual(manejadoPor(corrida), [0, 1], "configurar antes de escribir deja el pin como salida en bajo un instante")
  // Y una pieza activa en ALTO nunca pasa por alto: su reposo es bajo desde el principio.
  // REESCRITO a propósito (llave con transistor L5, decisión 4 del dueño del 2026-12-05): esperaba
  // [0, 0] porque esta pieza configuraba primero. Ahora escribe el reposo antes de `pinMode` (el pin
  // todavía no maneja nada: null) y después es salida en bajo. Lo que protege sigue igual: ningún 1.
  const enAlto = ejecutar(programaDe(K_ALTO, "encender").archivos["src/main.cpp"])
  enAlto.setup()
  assert.deepEqual(manejadoPor(enAlto), [null, 0])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Lo que ya se generaba no cambió
// ════════════════════════════════════════════════════════════════════════════════════

/**
 * Los programas de las piezas reales, con el sha256 que tenían ANTES de este corte (calculado en el
 * commit 8f9eaeb, sobre `src/main.cpp` + `platformio.ini` con el hash del catálogo reemplazado por
 * una marca, para que un cambio de versión del catálogo no los mueva).
 *
 * No es un snapshot para leer: es la prueba de que el corte no tocó ni un carácter de lo que ya
 * salía. Si uno de estos cambia A PROPÓSITO en un corte futuro, se recalcula y se dice por qué.
 */
const PROGRAMAS_DE_ANTES = [
  ["pulsador enciende un LED", pulsadorYPieza("encender"), "c8d6ff1a340cf5715e2df7455a7375c06ee346bd054f6c8b6b9982602e990aeb"],
  // El único con reposo en ALTO: el LED arranca encendido. Es el que cambiaría si el orden nuevo se decidiera sólo por el nivel.
  ["pulsador apaga un LED", pulsadorYPieza("apagar"), "2772056f25c81995ec5c7c1d13c44a2c0042bd567829f6b6748b59ba79a29cae"],
  ["pulsador mueve un servo", [["SetPlaca", { placa: ESP32 }], ...pulsador, ...servoEn("cmp-1", "GPIO18"), regla("cmp-0", presionado, "cmp-1", "mover")], "675b14a70e95e8d9cbca257136d0cf25c6542a1832bbf7d700d936a0cc0eb880"],
  ["pulsador vuelve un servo", [["SetPlaca", { placa: ESP32 }], ...pulsador, ...servoEn("cmp-1", "GPIO18"), regla("cmp-0", presionado, "cmp-1", "volver")], "a9dbc89e36b9fd24d773653d65e87ebb67516afeb739eb855c6d938ccc75b65e"],
  ["DHT22 enciende un LED", [["SetPlaca", { placa: ESP32 }], ...sensorDeBus("dht22"), ...ledEn("cmp-1", "cmp-2", "GPIO18"), regla("cmp-0", TEMPERATURA, "cmp-1", "encender")], "d24682b7dbb72d41b47076aae2856f759774bfb1ab4f3d4fb1c82790307462da"],
  ["DHT11 enciende un LED", [["SetPlaca", { placa: ESP32 }], ...sensorDeBus("dht11"), ...ledEn("cmp-1", "cmp-2", "GPIO18"), regla("cmp-0", TEMPERATURA, "cmp-1", "encender")], "ab5b838fa27b63366d0af7dd660b1fe638e31ef2e909d7bab3c64c946337341e"],
  ["ultrasónico enciende un LED", [["SetPlaca", { placa: ESP32 }], ...ultrasonico, ...ledEn("cmp-5", "cmp-6", "GPIO19"), regla("cmp-0", DISTANCIA, "cmp-5", "encender")], "f4450270d13173de07e335a21ee0e60d010921edd49ee9e49e3ef8597c1ee70b"],
  ["ultrasónico mueve un servo", [["SetPlaca", { placa: ESP32 }], ...ultrasonico, ...servoEn("cmp-5", "GPIO19"), regla("cmp-0", DISTANCIA, "cmp-5", "mover")], "20185c027d5e0305e12c31f978b10533ac671b806860a04e52c70ab18d79e8df"],
]

test("N1-REG-1 los programas de las piezas reales (LED, servo, DHT22, DHT11, ultrasónico) son byte a byte los de antes del corte", () => {
  for (const [nombre, ops, sha256] of PROGRAMAS_DE_ANTES) {
    const r = generarOk(proyecto(ops))
    assert.equal(createHash("sha256").update(sinHashDeCatalogo(r, K)).digest("hex"), sha256, nombre)
  }
})

test("N1-REG-2 en ningún programa de piezas reales aparece el orden nuevo, tampoco en el del LED que arranca encendido", () => {
  let escriturasDeNivel = 0
  for (const [nombre, ops] of PROGRAMAS_DE_ANTES) {
    const setup = setupDe(generarOk(proyecto(ops)))
    setup.forEach((linea, i) => {
      const pin = /^  digitalWrite\((\w+), /.exec(linea)?.[1]
      if (!pin) return
      escriturasDeNivel++
      assert.equal(setup[i - 1], `  pinMode(${pin}, OUTPUT);`, `${nombre}: ${linea}`)
    })
  }
  assert.equal(escriturasDeNivel, 7, "precondición: los casos traen las escrituras de arranque que se quieren mirar (5 LEDs y 2 disparos)")
  // El caso que importa, a la vista: reposo en ALTO sin declaración sigue configurando primero.
  assert.deepEqual(setupDe(generarOk(proyecto(pulsadorYPieza("apagar")))), [
    "void setup() {",
    "  pinMode(PIN_CMP_0_SENAL, INPUT_PULLUP);",
    "  pinMode(PIN_CMP_1_ANODO, OUTPUT);",
    "  digitalWrite(PIN_CMP_1_ANODO, HIGH);  // cmp-1 arranca en reposo (encender)",
    "}",
  ])
})
