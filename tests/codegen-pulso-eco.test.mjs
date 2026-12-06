// Codegen pulso-eco — backend `pulso-eco`: «mientras haya algo a menos de 20 cm, el LED está
// encendido» llega a C++ canónico con el ultrasónico HC-SR04, por el mismo camino que los DHT.
//
// Qué protege este archivo (Design Gate HC-SR04, corte U2):
// - selección por PROTOCOLO desde el registro canónico (sin rama por componente);
// - lo nuevo del contrato: un protocolo que se dispara por UN terminal y se lee por OTRO. El
//   backend lo pide (`disparo`) y Component Knowledge lo declara (`terminalDeDisparo`): si uno
//   de los dos falta, no se genera;
// - el driver: disparo de más de 10 µs, ancho del pulso de respuesta ÷ 58 = cm, topes de tiempo;
// - el pin de la respuesta queda en INPUT, sin pull-up interno (pasa por un divisor resistivo);
// - política ante fallas: inválida ≠ falso, el actuador vuelve a su reposo; no se vuelve a
//   disparar mientras la respuesta siga en alto;
// - tiempos de Component Knowledge: período 0,1 s; sin espera tras el encendido SÓLO porque el
//   backend lo permite (un bus de un cable sin esa espera sigue fallando cerrado);
// - sin divisor en ESP32 no hay programa (la regla es del Engine, el codegen no la repite);
// - regresión: los programas COMPLETOS de DHT22 y DHT11 son byte a byte los del baseline 22cba64.
//
// El simulador es el de `codegen-s2b-dht11.test.mjs` con otro sensor: traduce el subconjunto de
// C++ que emite el backend a JS y lo corre con reloj simulado. El módulo simulado es ESTRICTO con
// lo que dicen los manuales (exige MÁS de 10 µs de disparo) y tiene los modos de falla que los
// manuales no describen (`muerto`, `sin-eco`, `colgado`): el driver no puede depender de ninguno.
//
// Lo que este archivo NO prueba: la rama `CODEGEN_PIN_NO_DERIVABLE` del pin de disparo. Un
// proyecto listo siempre tiene sus pines asignados y derivables, así que no se llega desde las
// operaciones del Engine (lo mismo pasa con la rama gemela del pin de lectura, que tampoco tiene
// test). Es una defensa: la mutación P18 la deja verde y queda declarado acá, no escondido.
// Tampoco prueba un módulo real. El C++ generado se compiló a mano con
// PlatformIO (ESP32 y UNO) el 2026-12-02; eso no corre en la suite.

import { test } from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { generarPrograma, resolverLectura } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { BACKENDS_DE_PROTOCOLO, prefijoDeProtocolo } = await import(join(REPO, "opencode/codegen/protocolos.ts"))
const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { construirCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))

const sha = (s) => createHash("sha256").update(s).digest("hex")
const ESP32 = "esp32-devkit-v1"
const PIN = { trig: 5, echo: 18, led: 19 }

// ════════════════════════════════════════════════════════════════════════════════════
// Fixtures
// ════════════════════════════════════════════════════════════════════════════════════

function construir(conocimiento, ops, id = "proyecto-pulso-eco") {
  let p = crearProyecto({ catalogoVersion: conocimiento.catalogo.version, catalogoHash: conocimiento.catalogo.hash, generadorId: () => id, ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, conocimiento.catalogo)
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const conectar = (desde, hasta) => ["Conectar", { desde: { componente: desde[0], terminal: desde[1] }, hasta: { componente: hasta[0], terminal: hasta[1] } }]
const CM = (valor) => ({ valor, unidad: "cm", magnitud: "distancia" })
const regla = (comparador, umbral, accion = "encender") => ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "distancia", comparador, umbral }, entonces: { actuador: "cmp-1", accion } } }]
const MENOS_DE_20 = regla("<", CM(20))

/**
 * ESP32 + ultrasónico (cmp-0: Trig GPIO5, Echo GPIO18) + LED (cmp-1, GPIO19) con su resistencia
 * (cmp-2) + el divisor de Echo (cmp-3 en serie, cmp-4 a masa). Todas las piezas se agregan antes
 * de conectar: el contador de ids es uno solo para piezas, conexiones y reglas.
 */
const opsUltrasonico = ({ divisor = true } = {}, ...reglas) => [
  ["SetPlaca", { placa: ESP32 }],
  ["AgregarComponente", { tipo: "hcsr04" }],
  ["AgregarComponente", { tipo: "led" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: `GPIO${PIN.trig}` }],
  ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: `GPIO${PIN.echo}` }],
  ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: `GPIO${PIN.led}` }],
  conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
  ...(divisor ? [conectar(["cmp-0", "echo"], ["cmp-3", "a"]), conectar(["cmp-3", "b"], ["cmp-4", "a"])] : []),
  ...reglas,
]
const generarOk = (proyecto, conocimiento = K, opciones) => {
  const r = generarPrograma(proyecto, conocimiento, opciones)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  return r
}
const mainDe = (reglas, conocimiento = K, opciones) => generarOk(construir(conocimiento, opsUltrasonico({}, ...reglas)), conocimiento, opciones).archivos["src/main.cpp"]

function conocimientoCon(cambio) {
  const componentes = COMPONENTES_CATALOGO_MINIMO.map((c) => (cambio[c.id] ? { ...c, ...cambio[c.id](c) } : c))
  return crearConocimiento(construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex))
}
/** El catálogo con la lectura del ultrasónico cambiada (`cambio` recibe la lectura declarada). */
const conLectura = (tipo, cambio) => conocimientoCon({ [tipo]: (c) => ({ capacidades: c.capacidades.map((x) => ({ ...x, lectura: cambio(x.lectura) })) }) })

// ── módulo ultrasónico simulado ───────────────────────────────────────────────────────

/**
 * Traduce el C++ generado a JS y lo corre contra una placa simulada con un módulo de pulso y eco.
 * `sensor.estado`: `{ cm }` (responde con un pulso de cm × 58 µs), `"muerto"` (nunca responde),
 * `"sin-eco"` (deja la respuesta 38 ms en alto) o `"colgado"` (la deja 200 ms en alto). El
 * módulo ignora un disparo de 10 µs o menos, y uno que llega con la respuesta todavía en alto.
 */
function ejecutar(mainCpp, { retardoUs = 450 } = {}) {
  const parametros = (lista) => lista.split(",").map((p) => p.trim().replace(/\[\]$/, "").split(/\s+/).pop()).filter(Boolean).join(", ")
  const js = mainCpp
    .split("\n")
    .filter((linea) => !linea.trimStart().startsWith("//") && !linea.startsWith("#include"))
    .map((linea) => linea.replace(/\s*\/\/.*$/, ""))
    .join("\n")
    .replace(/static const (?:uint8_t|uint32_t) /g, "const ")
    .replace(/static uint8_t (\w+)\[(\d+)\];/g, "let $1 = new Array($2).fill(0);")
    .replace(/^static (?:bool|float|uint32_t|void) (\w+)\(([^)]*)\) \{/gm, (_, nombre, lista) => `function ${nombre}(${parametros(lista)}) {`)
    .replace(/^static (?:bool|float|uint8_t|uint32_t) (\w+) =/gm, "let $1 =")
    .replace(/void (setup|loop)\(\)/g, "function $1()")
    .replace(/\bconst (?:float|bool|uint8_t|uint32_t|int) /g, "const ")
    .replace(/^(\s*)(?:bool|float|int|uint32_t) (\w+) =/gm, "$1let $2 =")
    .replace(/for \(int /g, "for (let ")
    .replace(/(\d)f\b/g, "$1")

  const placa = { t: 0, modos: new Map(), niveles: new Map(), eventos: [], interrupcionesOff: 0 }
  const sensor = { estado: { cm: 50 }, disparoDesde: null, disparos: [], ignorados: 0, eco: null }
  const ecoEnAlto = () => sensor.eco !== null && placa.t >= sensor.eco.desde && placa.t < sensor.eco.hasta
  const hw = {
    HIGH: 1,
    LOW: 0,
    INPUT: "INPUT",
    INPUT_PULLUP: "INPUT_PULLUP",
    OUTPUT: "OUTPUT",
    millis: () => Math.floor(placa.t / 1000),
    micros: () => placa.t,
    delayMicroseconds: (us) => {
      placa.t += us
    },
    noInterrupts: () => {
      placa.interrupcionesOff++
    },
    interrupts: () => {},
    pinMode: (pin, modo) => {
      placa.modos.set(pin, modo)
      placa.eventos.push(["pinMode", pin, modo])
    },
    digitalRead: (pin) => {
      placa.t += 1
      return pin === PIN.echo ? (ecoEnAlto() ? 1 : 0) : 1
    },
    digitalWrite: (pin, nivel) => {
      const antes = placa.niveles.get(pin)
      placa.niveles.set(pin, nivel)
      placa.eventos.push(["digitalWrite", pin, nivel])
      if (pin !== PIN.trig || placa.modos.get(pin) !== "OUTPUT") return
      if (nivel === 1 && antes !== 1) sensor.disparoDesde = placa.t
      if (nivel === 0 && sensor.disparoDesde !== null) {
        const ancho = placa.t - sensor.disparoDesde
        sensor.disparoDesde = null
        sensor.disparos.push({ t: placa.t / 1000, ancho })
        const e = sensor.estado
        if (ancho <= 10 || e === "muerto" || ecoEnAlto()) {
          sensor.ignorados++
          return
        }
        const dura = e === "sin-eco" ? 38_000 : e === "colgado" ? 200_000 : Math.round(e.cm * 58)
        sensor.eco = { desde: placa.t + retardoUs, hasta: placa.t + retardoUs + dura }
      }
    },
  }
  const nombres = Object.keys(hw)
  const programa = new Function("hw", `const { ${nombres.join(", ")} } = hw;\n${js}\nreturn { setup, loop, medida: () => typeof datos_cmp_0_echo === "undefined" ? null : ((datos_cmp_0_echo[0] << 8) | datos_cmp_0_echo[1]) };`)(hw)
  const correrHasta = (hastaMs, pasoMs = 5) => {
    while (placa.t < hastaMs * 1000) {
      placa.t = Math.min(hastaMs * 1000, placa.t + pasoMs * 1000)
      programa.loop()
    }
  }
  return { ...programa, placa, sensor, hw, correrHasta, led: () => placa.niveles.get(PIN.led) }
}
/** Arranca el programa y lo corre `ms` con el módulo en `estado`. */
function correr(cpp, estado, ms = 250, opciones) {
  const prog = ejecutar(cpp, opciones)
  prog.sensor.estado = estado
  prog.setup()
  prog.correrHasta(ms)
  return prog
}

// ════════════════════════════════════════════════════════════════════════════════════
// A — selección por protocolo y el contrato del disparo
// ════════════════════════════════════════════════════════════════════════════════════

test("A1 el registro canónico suma pulso-eco; el ultrasónico llega a eco_leer con SUS dos pines y el driver sale una sola vez", () => {
  assert.deepEqual(Object.keys(BACKENDS_DE_PROTOCOLO), ["bus-unico-am2302", "bus-unico-dht11", "pulso-eco"])
  const backend = BACKENDS_DE_PROTOCOLO["pulso-eco"]
  assert.equal(prefijoDeProtocolo("pulso-eco"), "eco")
  assert.equal(backend.funcion, "eco_leer")
  assert.deepEqual(backend.terminal, { electrica: "digital", direccion: "entrada" })
  assert.deepEqual(backend.disparo, { electrica: "digital", direccion: "salida" })
  const cpp = mainDe([MENOS_DE_20])
  assert.match(cpp, /valida_cmp_0_echo = eco_leer\(PIN_CMP_0_ECHO, PIN_CMP_0_TRIG, datos_cmp_0_echo\);/)
  assert.match(cpp, /^static const uint8_t PIN_CMP_0_ECHO = 18;/m)
  assert.match(cpp, /^static const uint8_t PIN_CMP_0_TRIG = 5;/m)
  assert.equal(cpp.match(/^static bool eco_leer\(/gm).length, 1)
  assert.doesNotMatch(cpp, /am2302_|dht11_/)
  // Un backend espía registrado para el MISMO protocolo es el que se usa: no hay otra ruta.
  const espia = { ...backend, funcion: "espia_leer", driver: ["static bool espia_leer(uint8_t pin, uint8_t pin_disparo, uint8_t datos[]) {", "  return false;", "}"] }
  const conEspia = mainDe([MENOS_DE_20], K, { protocolos: { ...BACKENDS_DE_PROTOCOLO, "pulso-eco": espia } })
  assert.match(conEspia, /valida_cmp_0_echo = espia_leer\(PIN_CMP_0_ECHO, PIN_CMP_0_TRIG, /)
  assert.doesNotMatch(conEspia, /eco_leer/)
})

test("A2 el disparo es un acuerdo de DOS partes: backend que lo pide sin dato que lo declare (o al revés) → CODEGEN_LECTURA_INCOHERENTE", () => {
  const hc = K.tipoComponente("hcsr04")
  const distancia = hc.capacidades[0]
  // Control: tal como está declarado, resuelve con el terminal de disparo.
  const ok = resolverLectura(K, hc, distancia)
  assert.equal(ok.ok, true)
  assert.equal(ok.valor.terminal, "echo")
  assert.equal(ok.valor.terminalDeDisparo, "trig")
  const incoherente = (r, causa) => {
    assert.equal(r.ok, false, "tenía que fallar cerrado")
    assert.equal(r.falla.codigo, "CODEGEN_LECTURA_INCOHERENTE")
    assert.equal(r.falla.datos.causa, causa, JSON.stringify(r.falla.datos))
  }
  // (a) El backend pide disparo y el dato no lo declara.
  const sinDisparo = conLectura("hcsr04", ({ terminalDeDisparo, ...l }) => l)
  incoherente(resolverLectura(sinDisparo, sinDisparo.tipoComponente("hcsr04"), sinDisparo.tipoComponente("hcsr04").capacidades[0]), "disparo")
  // (b) El dato declara disparo y el backend es de un solo pin (el de un bus de un cable).
  const { disparo, ...deUnPin } = BACKENDS_DE_PROTOCOLO["pulso-eco"]
  incoherente(resolverLectura(K, hc, distancia, { "pulso-eco": deUnPin }), "disparo")
  // (c) y (d): la forma del terminal de disparo tiene DOS condiciones y cada una lleva su caso
  // aislado. La primera versión usaba "vcc" y "echo", que fallan por las dos a la vez: al quitar
  // a propósito la condición de la dirección el test seguía verde (mutación P16). Ahora cada
  // caso cambia UNA sola cosa de Trig, y el control de arriba prueba que Trig tal cual resuelve.
  const conTrig = (cambio) => {
    const k = conocimientoCon({ hcsr04: (c) => ({ terminales: c.terminales.map(({ asignable, ...t }) => (t.id === "trig" ? { ...t, ...cambio } : t)) }) })
    return resolverLectura(k, k.tipoComponente("hcsr04"), k.tipoComponente("hcsr04").capacidades[0])
  }
  assert.equal(conTrig({}).ok, true, "control: reconstruir el catálogo sin cambiar Trig no rompe nada")
  // (c) Otra forma eléctrica: un terminal analógico de salida no es un disparo digital.
  incoherente(conTrig({ electrica: "analogica" }), "disparo")
  // (d) Otra dirección: un terminal digital de ENTRADA no puede disparar.
  incoherente(conTrig({ direccion: "entrada" }), "disparo")
  // El terminal declarado no existe en la pieza.
  const disparoFantasma = conLectura("hcsr04", (l) => ({ ...l, terminalDeDisparo: "no-existe" }))
  incoherente(resolverLectura(disparoFantasma, disparoFantasma.tipoComponente("hcsr04"), disparoFantasma.tipoComponente("hcsr04").capacidades[0]), "disparo")
  // (e) La lectura por un terminal de la forma equivocada (el backend lee una ENTRADA).
  const leePorTrig = conLectura("hcsr04", (l) => ({ ...l, terminal: "trig", terminalDeDisparo: "echo" }))
  incoherente(resolverLectura(leePorTrig, leePorTrig.tipoComponente("hcsr04"), leePorTrig.tipoComponente("hcsr04").capacidades[0]), "terminal")
})

test("A3 la espera tras el encendido falta SÓLO donde el backend lo permite: un bus de un cable sin ella sigue fallando cerrado", () => {
  assert.equal(BACKENDS_DE_PROTOCOLO["pulso-eco"].esperaTrasEncendidoOpcional, true)
  for (const protocolo of ["bus-unico-am2302", "bus-unico-dht11"]) assert.equal(BACKENDS_DE_PROTOCOLO[protocolo].esperaTrasEncendidoOpcional, undefined, protocolo)
  for (const tipo of ["dht22", "dht11"]) {
    const k = conLectura(tipo, ({ esperaTrasEncendido, ...l }) => l)
    const r = resolverLectura(k, k.tipoComponente(tipo), k.tipoComponente(tipo).capacidades[0])
    assert.equal(r.ok, false, `${tipo} sin espera tenía que fallar`)
    assert.equal(r.falla.codigo, "CODEGEN_LECTURA_INCOHERENTE")
    assert.equal(r.falla.datos.causa, "tiempos")
  }
  // El ultrasónico sin PERÍODO también falla: lo opcional es la espera, no el período.
  const sinPeriodo = conLectura("hcsr04", ({ periodoMinimo, ...l }) => l)
  const r = resolverLectura(sinPeriodo, sinPeriodo.tipoComponente("hcsr04"), sinPeriodo.tipoComponente("hcsr04").capacidades[0])
  assert.equal(r.ok, false)
  assert.equal(r.falla.datos.causa, "tiempos")
})

// ════════════════════════════════════════════════════════════════════════════════════
// B — la vertical: distancia < 20 cm → LED, ejecutada contra el módulo simulado
// ════════════════════════════════════════════════════════════════════════════════════

test("B1 vertical: algo a 10 cm enciende el LED, a 50 cm no; lo que mide el programa es la distancia del módulo (± 0,5 cm)", () => {
  const cpp = mainDe([MENOS_DE_20])
  assert.match(cpp, /const float cmp_0_distancia = \(\(datos_cmp_0_echo\[0\] << 8\) \| datos_cmp_0_echo\[1\]\) \/ 58\.0f;/)
  assert.match(cpp, /const bool beh_\d+ = valida_cmp_0_distancia && cmp_0_distancia < 20\.0f;/)
  const cerca = correr(cpp, { cm: 10 })
  assert.equal(cerca.led(), 1, "a 10 cm el LED tenía que estar encendido")
  assert.ok(Math.abs(cerca.medida() / 58 - 10) < 0.5, `midió ${cerca.medida() / 58} cm`)
  const lejos = correr(cpp, { cm: 50 })
  assert.equal(lejos.led(), 0)
  assert.ok(Math.abs(lejos.medida() / 58 - 50) < 0.5, `midió ${lejos.medida() / 58} cm`)
  // Los extremos del rango declarado (2 cm y 400 cm) son mediciones válidas.
  for (const cm of [2, 400]) assert.ok(Math.abs(correr(cpp, { cm }).medida() / 58 - cm) < 0.5, `${cm} cm`)
  // Y sigue al objeto: se acerca, enciende; se aleja, apaga.
  const prog = correr(cpp, { cm: 50 })
  prog.sensor.estado = { cm: 5 }
  prog.correrHasta(500)
  assert.equal(prog.led(), 1)
  prog.sensor.estado = { cm: 80 }
  prog.correrHasta(750)
  assert.equal(prog.led(), 0)
})

test("B2 los cuatro comparadores de la IR, a cada lado del umbral", () => {
  for (const [comparador, cerca, lejos] of [["<", 1, 0], ["<=", 1, 0], [">", 0, 1], [">=", 0, 1]]) {
    const cpp = mainDe([regla(comparador, CM(20))])
    assert.equal(correr(cpp, { cm: 15 }).led(), cerca, `${comparador} con 15 cm`)
    assert.equal(correr(cpp, { cm: 25 }).led(), lejos, `${comparador} con 25 cm`)
  }
})

test("B3 determinismo: misma IR + catálogo → mismos bytes; el programa es ASCII y no trae librerías", () => {
  const p = construir(K, opsUltrasonico({}, MENOS_DE_20))
  const a = generarOk(p)
  const b = generarOk(construir(K, opsUltrasonico({}, MENOS_DE_20)))
  assert.equal(a.archivos["src/main.cpp"], b.archivos["src/main.cpp"])
  assert.equal(a.archivos["platformio.ini"], b.archivos["platformio.ini"])
  assert.match(a.archivos["src/main.cpp"], /^[\x09\x0a\x20-\x7e]*$/, "el C++ generado es ASCII")
  assert.doesNotMatch(a.archivos["platformio.ini"], /lib_deps/)
  assert.equal(a.archivos["src/main.cpp"].match(/#include/g).length, 1)
})

// ════════════════════════════════════════════════════════════════════════════════════
// C — los pines y el disparo
// ════════════════════════════════════════════════════════════════════════════════════

test("C1 setup: la respuesta queda en INPUT (nunca INPUT_PULLUP: pasa por un divisor) y el disparo en salida y en bajo", () => {
  const prog = ejecutar(mainDe([MENOS_DE_20]))
  prog.setup()
  assert.equal(prog.placa.modos.get(PIN.echo), "INPUT")
  assert.ok(!prog.placa.eventos.some(([f, pin, modo]) => f === "pinMode" && pin === PIN.echo && modo !== "INPUT"), "la respuesta nunca pasa por otro modo")
  assert.equal(prog.placa.modos.get(PIN.trig), "OUTPUT")
  assert.equal(prog.placa.niveles.get(PIN.trig), 0)
  assert.equal(prog.sensor.disparos.length, 0, "setup no dispara")
  // El pin de la respuesta nunca se escribe.
  prog.correrHasta(300)
  assert.ok(!prog.placa.eventos.some(([f, pin]) => f === "digitalWrite" && pin === PIN.echo))
  assert.ok(!prog.placa.eventos.some(([f, pin, modo]) => f === "pinMode" && pin === PIN.echo && modo !== "INPUT"))
})

test("C2 el disparo dura MÁS de 10 µs (el módulo simulado ignora 10 o menos) y vuelve a bajo", () => {
  const prog = correr(mainDe([MENOS_DE_20]), { cm: 10 })
  assert.ok(prog.sensor.disparos.length >= 2)
  for (const d of prog.sensor.disparos) assert.ok(d.ancho > 10 && d.ancho < 100, `disparo de ${d.ancho} µs`)
  assert.equal(prog.sensor.ignorados, 0)
  assert.equal(prog.placa.niveles.get(PIN.trig), 0)
  // El instrumento se prueba a sí mismo: con un disparo de 10 µs el módulo simulado NO responde.
  const cppCorto = mainDe([MENOS_DE_20]).replace("delayMicroseconds(15)", "delayMicroseconds(10)")
  assert.match(cppCorto, /delayMicroseconds\(10\)/, "el reemplazo no encontró el pulso: este control no estaría midiendo nada")
  const corto = correr(cppCorto, { cm: 10 })
  assert.ok(corto.sensor.ignorados > 0)
  assert.equal(corto.led(), 0)
})

// ════════════════════════════════════════════════════════════════════════════════════
// D — tiempos
// ════════════════════════════════════════════════════════════════════════════════════

test("D1 el período SALE de Component Knowledge (0,1 s): un intento por período, el primero sin espera; con otro valor declarado cambia", () => {
  const cpp = mainDe([MENOS_DE_20])
  assert.match(cpp, /static const uint32_t PERIODO_MS_CMP_0_ECHO = 100;/)
  assert.match(cpp, /static const uint32_t ESPERA_MS_CMP_0_ECHO = 0;/)
  assert.match(cpp, /espera tras el encendido no declarada \(0 s\), periodo minimo 0\.1 s\./)
  const prog = correr(cpp, { cm: 10 }, 1000)
  const t = prog.sensor.disparos.map((d) => d.t)
  assert.ok(t[0] < 10, `el primer intento fue a los ${t[0]} ms`)
  assert.ok(t.length >= 9 && t.length <= 10, `${t.length} intentos en 1 s`)
  for (let i = 1; i < t.length; i++) assert.ok(t[i] - t[i - 1] >= 100, `intentos a ${t[i - 1]} y ${t[i]} ms`)
  // Otro período declarado → otro programa y otro ritmo.
  const k = conLectura("hcsr04", (l) => ({ ...l, periodoMinimo: { valor: 0.5, unidad: "segundo", magnitud: "tiempo" } }))
  const lento = mainDe([MENOS_DE_20], k)
  assert.match(lento, /PERIODO_MS_CMP_0_ECHO = 500;/)
  assert.equal(correr(lento, { cm: 10 }, 1000).sensor.disparos.length, 2)
})

// D4 — antes, con espera 0 se emitía `… : ahora >= ESPERA_MS_CMP_0_ECHO` y `ESPERA_MS_…` vale 0:
// un uint32_t comparado contra 0 siempre da verdadero, y `-Wall -Wextra` lo marca
// (-Wtype-limits) en el programa que lee el alumno. Ningún test lo veía: el simulador corre el
// programa en JS (sin tipos) y los demás asserts miraban los valores, no la guarda. MUTACIÓN QUE
// MATA: volver a emitir la comparación cuando la espera es 0 en `programa.ts` → rojo acá.
test("D4 sin espera tras el encendido no se emite la comparación trivial `ahora >= ESPERA_MS_…` (siempre verdadera con 0); con espera, sí", () => {
  const cpp = mainDe([MENOS_DE_20])
  assert.match(cpp, /static const uint32_t ESPERA_MS_CMP_0_ECHO = 0;/, "la constante sigue declarada: documenta lo que dice Component Knowledge")
  assert.doesNotMatch(cpp, /ahora >= ESPERA_MS_/, "con espera 0 la guarda es una comparación que siempre da verdadero")
  assert.doesNotMatch(cpp, /ahora >= 0\b/)
  assert.match(cpp, /^ {2}if \(!intentada_cmp_0_echo \|\| ahora - ultimo_intento_cmp_0_echo >= PERIODO_MS_CMP_0_ECHO\) \{$/m)
  // Con una espera declarada distinta de 0, la guarda sigue siendo la de siempre.
  const k = conLectura("hcsr04", (l) => ({ ...l, esperaTrasEncendido: { valor: 1, unidad: "segundo", magnitud: "tiempo" } }))
  assert.match(mainDe([MENOS_DE_20], k), /^ {2}if \(intentada_cmp_0_echo \? ahora - ultimo_intento_cmp_0_echo >= PERIODO_MS_CMP_0_ECHO : ahora >= ESPERA_MS_CMP_0_ECHO\) \{$/m)
})
// (D4 va antes de D2 a propósito: es la otra cara de D1, el caso sin espera.)

test("D2 si Component Knowledge SÍ declara una espera tras el encendido, se respeta (lo opcional no la anula)", () => {
  const k = conLectura("hcsr04", (l) => ({ ...l, esperaTrasEncendido: { valor: 1, unidad: "segundo", magnitud: "tiempo" } }))
  const cpp = mainDe([MENOS_DE_20], k)
  assert.match(cpp, /ESPERA_MS_CMP_0_ECHO = 1000;/)
  assert.match(cpp, /espera tras el encendido 1 s, periodo minimo 0\.1 s\./)
  const prog = correr(cpp, { cm: 10 }, 995)
  assert.equal(prog.sensor.disparos.length, 0)
  assert.equal(prog.led(), 0)
  prog.correrHasta(1100)
  assert.ok(prog.sensor.disparos[0].t >= 1000)
  assert.equal(prog.led(), 1)
})

test("D3 bloqueo acotado y declarado: sin delay() ni interrupciones apagadas; un loop sin lectura cuesta µs y una lectura, menos de 28 ms", () => {
  const cpp = mainDe([MENOS_DE_20])
  assert.doesNotMatch(cpp, /\bdelay\s*\(/)
  assert.doesNotMatch(cpp, /noInterrupts/)
  for (const m of cpp.matchAll(/delayMicroseconds\((\d+)\)/g)) assert.ok(Number(m[1]) < 100, `delayMicroseconds(${m[1]})`)
  for (const estado of [{ cm: 400 }, "sin-eco", "muerto", "colgado"]) {
    const prog = ejecutar(cpp)
    prog.sensor.estado = estado
    prog.setup()
    prog.placa.t = 1000
    prog.loop()
    assert.ok(prog.placa.t - 1000 < 28_000, `${JSON.stringify(estado)}: la lectura tardó ${prog.placa.t - 1000} µs`)
    const antes = prog.placa.t
    prog.loop()
    assert.ok(prog.placa.t - antes < 100, "un loop sin lectura no espera")
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// E — lectura inválida: a prueba de fallos
// ════════════════════════════════════════════════════════════════════════════════════

test("E1 módulo que nunca responde: el LED queda en su reposo con las DOS reglas («menor que» y «mayor que»): inválida no es 0 ni infinito", () => {
  for (const comparador of ["<", ">"]) {
    const prog = correr(mainDe([regla(comparador, CM(20))]), "muerto", 600)
    assert.ok(prog.sensor.disparos.length >= 5, "siguió intentando")
    assert.equal(prog.led(), 0, `${comparador}: sin lectura válida el LED tenía que quedar apagado`)
    assert.equal(prog.medida(), 0)
  }
})

test("E2 sin eco (la respuesta queda 38 ms en alto): la lectura es inválida aunque la regla sea «mayor que»; con «apagar», el reposo es encendido", () => {
  const lejos = correr(mainDe([regla(">", CM(20))]), "sin-eco", 600)
  assert.equal(lejos.led(), 0, "un pulso que pasa el tope no es «está lejos»: no hay medición")
  const apagar = correr(mainDe([regla("<", CM(20), "apagar")]), "sin-eco", 600)
  assert.equal(apagar.led(), 1, "sin lectura válida queda en SU reposo (encendido)")
  // Control: con una medición válida la misma regla apaga.
  assert.equal(correr(mainDe([regla("<", CM(20), "apagar")]), { cm: 10 }, 600).led(), 0)
})

test("E3 una lectura que deja de ser válida vuelve al reposo: no se queda con el último valor bueno", () => {
  const prog = correr(mainDe([MENOS_DE_20]), { cm: 10 })
  assert.equal(prog.led(), 1)
  prog.sensor.estado = "muerto"
  prog.correrHasta(500)
  assert.equal(prog.led(), 0)
  assert.equal(prog.medida(), 0, "los datos de una lectura fallida quedan en cero")
})

test("E4 respuesta colgada en alto 200 ms: no se vuelve a disparar encima; cuando baja, se mide de nuevo", () => {
  const prog = ejecutar(mainDe([MENOS_DE_20]))
  prog.sensor.estado = "colgado"
  prog.setup()
  prog.correrHasta(195)
  assert.equal(prog.sensor.disparos.length, 1, `disparó ${prog.sensor.disparos.length} veces con la respuesta en alto`)
  assert.equal(prog.led(), 0)
  prog.sensor.estado = { cm: 10 }
  prog.correrHasta(450)
  assert.ok(prog.sensor.disparos.length >= 2)
  assert.equal(prog.sensor.ignorados, 0)
  assert.equal(prog.led(), 1)
})

// ════════════════════════════════════════════════════════════════════════════════════
// F — lo que el codegen NO decide
// ════════════════════════════════════════════════════════════════════════════════════

test("F1 sin el divisor en ESP32 no hay programa: CODEGEN_PROYECTO_NO_LISTO con el motivo del Engine, sin archivos", () => {
  const r = generarPrograma(construir(K, opsUltrasonico({ divisor: false }, MENOS_DE_20)), K)
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
  assert.ok(r.error.datos.motivos.some((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos?.requisito === "adaptacion-nivel"), JSON.stringify(r.error.datos.motivos))
  assert.ok(!("archivos" in r))
})

test("F2 sin el backend registrado sigue fallando cerrado (CODEGEN_PROTOCOLO_SIN_BACKEND); sin Trig asignado el proyecto no está listo", () => {
  const sinBackend = Object.fromEntries(Object.entries(BACKENDS_DE_PROTOCOLO).filter(([p]) => p !== "pulso-eco"))
  const r = generarPrograma(construir(K, opsUltrasonico({}, MENOS_DE_20)), K, { protocolos: sinBackend })
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PROTOCOLO_SIN_BACKEND")
  const sinTrig = opsUltrasonico({}, MENOS_DE_20).filter(([tipo, payload]) => !(tipo === "AsignarPin" && payload.terminal === "trig"))
  const r2 = generarPrograma(construir(K, sinTrig), K)
  assert.equal(r2.ok, false)
  assert.equal(r2.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
})

// ════════════════════════════════════════════════════════════════════════════════════
// G — generabilidad: lo que ve el agente para planificar
// ════════════════════════════════════════════════════════════════════════════════════

test("G1 NO GENERABLE → GENERABLE: con el backend, el ultrasónico llega a programa sólo en ESP32; el UNO sigue sin revisión", () => {
  const g = generabilidad(K).componentes.find((c) => c.tipo === "hcsr04")
  const d = g.capacidades.find((c) => c.capacidad === "distancia")
  assert.deepEqual(d.lectura, { soportada: true, codigo: null, datos: null, mecanismo: "protocolo", protocolo: "pulso-eco" })
  assert.deepEqual(d.generableEn, [ESP32])
  assert.deepEqual(g.generableEn, [ESP32])
  const sinBackend = Object.fromEntries(Object.entries(BACKENDS_DE_PROTOCOLO).filter(([p]) => p !== "pulso-eco"))
  const sin = generabilidad(K, { protocolos: sinBackend }).componentes.find((c) => c.tipo === "hcsr04")
  assert.equal(sin.capacidades[0].lectura.codigo, "CODEGEN_PROTOCOLO_SIN_BACKEND")
  assert.deepEqual(sin.generableEn, [])
})

// ════════════════════════════════════════════════════════════════════════════════════
// REG — los buses de un cable no cambian
// ════════════════════════════════════════════════════════════════════════════════════

test("REG-1 los programas COMPLETOS de DHT22 y DHT11 son byte a byte los del baseline 22cba64 (antes de este backend)", () => {
  // Huellas calculadas sobre 22cba64, ANTES de tocar `programa.ts` y `protocolos.ts`, con este
  // mismo proyecto: dos reglas (temperatura y humedad), dos LEDs, una acción «apagar». El contrato
  // del backend creció (disparo, reposo del pin, espera opcional): estos hashes prueban que
  // ninguno de esos caminos cambió una coma de lo que ya se generaba.
  const BASELINE = {
    dht22: "3d7bd04b701690f3b9d21a2d646f788ceb648edcdb44a637a91b62539383aa48",
    dht11: "726edcae4e17371af495f127ccd05add68e46956fb4676c493077be0500617d9",
  }
  const INI = "b4ea2df4fc2401ec488b0254ff714176119e561447817a99631de64da7321fde"
  // El programa lleva el hash del catálogo en su cabecera. Las huellas de arriba se tomaron con el
  // catálogo 2.5.0; el corte CK-SERVO lo llevó a 2.6.0 (una pieza nueva), así que ese ÚNICO dato
  // cambia sin que cambie una línea de código. Se repone el hash de entonces antes de comparar
  // (mismo arreglo que `codegen-h02-inyeccion` D1). Si el catálogo vuelve a cambiar, esta
  // constante no se toca.
  const HASH_DEL_CATALOGO_EN_EL_BASELINE = "9a2746a60d1a0b74215b60b7062a2c3d92cb1004419560a650ef6ca54c3541a9"
  for (const tipo of ["dht22", "dht11"]) {
    const ops = [
      ["SetPlaca", { placa: ESP32 }],
      ["AgregarComponente", { tipo }],
      ["AgregarComponente", { tipo: "led" }],
      ["AgregarComponente", { tipo: "led" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AgregarComponente", { tipo: "resistencia" }],
      ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }],
      ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO18" }],
      ["AsignarPin", { componente: "cmp-2", terminal: "anodo", pin: "GPIO19" }],
      conectar(["cmp-3", "a"], ["cmp-1", "anodo"]),
      conectar(["cmp-4", "a"], ["cmp-2", "anodo"]),
      ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "temperatura", comparador: ">", umbral: { valor: 30, unidad: "celsius", magnitud: "temperatura" } }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
      ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "humedad", comparador: "<=", umbral: { valor: 60, unidad: "porcentaje", magnitud: "humedad" } }, entonces: { actuador: "cmp-2", accion: "apagar" } } }],
    ]
    const r = generarOk(construir(K, ops, "proyecto-regresion"))
    assert.equal(r.archivos["src/main.cpp"].split(K.catalogo.hash).length, 2, `${tipo}: el hash del catálogo tenía que estar una sola vez (en la cabecera)`)
    assert.equal(sha(r.archivos["src/main.cpp"].replace(K.catalogo.hash, HASH_DEL_CATALOGO_EN_EL_BASELINE)), BASELINE[tipo], `${tipo}: el programa cambió`)
    assert.equal(sha(r.archivos["platformio.ini"]), INI)
  }
})
