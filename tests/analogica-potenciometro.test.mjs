// Lectura analógica, corte 1 (tanda 3 de la meta de 30 piezas): el mecanismo `analogica` como DATO
// y el potenciómetro suelto. Diseño: catalogo-30/analogica/DISENO-LECTURA-ANALOGICA.md (forma B) y
// su addendum «sueltas primero»; decisiones del dueño del 2026-12-04: D2 (piezas sueltas primero)
// y D3 (porcentaje de la escala, con un id de capacidad propio).
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa:
//   DAT  la pieza tiene EXACTAMENTE su forma: tres patas (extremos a VLOGICA y GND, cursor a una
//        entrada analógica) y la capacidad `posicion` en porcentaje, leída por `analogica` con la
//        curva proporcional {escala 0 → 0 %, escala 1 → 100 %}. Ninguna otra pieza declara una
//        lectura analógica (el NTC sigue sin lectura: es otro corte).
//   ID   versión 2.11.0 con el hash fijado; sin el potenciómetro y sin el registro de curvas da
//        EXACTO la 2.10.0. La curva y el registro son semántica (cambiarlos cambia el hash).
//   ADM  la admisión rechaza una lectura analógica rota, de a una cosa por caso.
//   PIN  en el ESP32 el cursor sólo va a los pines del ADC1 que no pueden ser salida (GPIO34, 35,
//        36 y 39; decisión del dueño del 2026-12-05): GPIO32 y 33 dan PIN_CON_SALIDA, uno sin
//        conversor CAPACIDAD_PIN_INCOMPATIBLE, y ninguno del ADC2 (que el Wi-Fi comparte) tiene
//        `adc`. En el UNO entra en A0.
//   VIS  se dibuja con `wokwi-potentiometer`, un ancla verificada por pata.
//   REG  «mientras la lectura de posición del Potenciómetro sea mayor a 50 %…» es una regla válida.
//   GEN  con el anexo REAL el par (pote, ESP32) está firmado (CK-FAMILIA-D, 2026-12-05): es oficial
//        y en el ESP32 hay programa (el programa lo fija `codegen-analogica.test.mjs`). Sacando ESE
//        par del anexo real, no hay programa. Antes de la firma decía lo contrario (ver GEN-1).
//
// LO QUE NO PRUEBA: nada en una placa, ni en el navegador, ni con el agente en conversación. Los
// textos para el alumno son PROPUESTOS.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { CURVAS_ANALOGICAS, MECANISMOS_DE_LECTURA } = await import(join(REPO, "opencode/nucleo/registros/vocabulario.ts"))
const { construirCatalogo, canonicalizarCatalogo, proyeccionSemanticaCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { canonicalizar } = await import(join(REPO, "opencode/nucleo/canonico.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { proyectarVista, explicarMotivos } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const POTE = "potenciometro"
const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })
const IDENTIDAD_2100 = Object.freeze({ version: "2.10.0", hash: "982fa0cdd71604d4e6852111c5a383fad4a0719cec1f05e9072d58b31d9f7b80" })

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops, catalogo = K.catalogo) {
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-analogica", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
/** Placa + pote (cmp-0) con el cursor en `pin` + LED (cmp-1) con su resistencia (cmp-2) + «mientras la posición sea <comparador> <valor> %, encender». */
const poteYLed = ({ placa = ESP32, pin = "GPIO34", pinLed = "GPIO4", comparador = ">", valor = 50 } = {}) =>
  proyecto([
    ["SetPlaca", { placa }],
    ["AgregarComponente", { tipo: POTE }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: pinLed }],
    ["Conectar", { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "posicion", comparador, umbral: PCT(valor) }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ])
const motivos = (p) => validarProyecto(p, K.catalogo)
const listo = (p) => derivarReadiness(p, motivos(p)).listo
const datosDelCatalogo = (componentes) => ({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } })
const conPote = (transformar) => COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === POTE ? transformar(c) : c))
const conocimientoCon = (transformar) => crearConocimiento(construirCatalogo(datosDelCatalogo(conPote(transformar)), sha256Hex))
/** El pote con la lectura de su capacidad cambiada por `transformar(lectura)`. */
const conLectura = (transformar) => (c) => ({ ...c, capacidades: c.capacidades.map((k) => ({ ...k, lectura: transformar(k.lectura) })) })
const conCurva = (transformar) => conLectura((l) => ({ ...l, curva: transformar(l.curva) }))
// REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05): acá había `conRevisionDePrueba`,
// una revisión inyectada encima del anexo real. Con el par firmado en el anexo, inyectar otro igual
// ya no probaba nada (seguía verde aunque se borrara la firma). Ahora el contraste es al revés: el
// anexo real, menos el par del pote en el ESP32.
const sinElParDelPote = {
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === POTE && r.placa === ESP32)),
}

// ════════════════════════════════════════════════════════════════════════════════════
// El dato
// ════════════════════════════════════════════════════════════════════════════════════

test("DAT-1 el potenciómetro es suelto, de tres patas, con la posición en porcentaje de la escala leída por la curva proporcional; ninguna otra pieza declara una lectura analógica", () => {
  const c = K.tipoComponente(POTE)
  assert.ok(c, "el potenciómetro no está en el catálogo")
  assert.equal(c.clase, "entrada")
  assert.deepEqual(c.terminales.map((t) => [t.id, t.rol, t.electrica, t.direccion ?? null, t.destinoFijo ?? null, t.asignable]), [
    ["vcc", "alimentacion", "riel-fijo", null, "VLOGICA", false],
    ["senal", "senal", "analogica", "entrada", null, true],
    ["gnd", "tierra", "riel-fijo", null, "GND", false],
  ])
  assert.deepEqual(c.terminales.map((t) => [t.id, t.requierePinSinSalida ?? false]), [["vcc", false], ["senal", true], ["gnd", false]], "sólo el cursor pide un pin sin salida")
  // REESCRITO A PROPÓSITO en el corte 2 (LDR suelta, 2026-12-05): decía «sólo el potenciómetro». La
  // LDR declara lo mismo por la misma razón (decisión del dueño del 2026-12-05); lo que se fija sigue
  // siendo que ninguna pieza ANTERIOR a la lectura analógica lo declara. Con el LM35 (2026-12-05) pasa
  // lo mismo: su salida también va a un pin de sólo entrada.
  assert.deepEqual(K.catalogo.componentes.filter((x) => x.terminales.some((t) => t.requierePinSinSalida)).map((x) => x.id), [POTE, "ldr", "lm35"], "ninguna pieza anterior lo declara")
  assert.deepEqual(c.requisitos, [], "es su propio divisor: no pide ninguna pieza más")
  assert.deepEqual(c.capacidades, [
    {
      id: "posicion",
      magnitud: "porcentaje",
      unidad: "porcentaje",
      rango: { min: PCT(0), max: PCT(100) },
      lectura: { terminal: "senal", mecanismo: "analogica", curva: { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(100) }] } },
    },
  ])
  assert.deepEqual(K.lecturaDeCapacidad(POTE, "posicion"), c.capacidades[0].lectura)
  assert.deepEqual([...MECANISMOS_DE_LECTURA], ["protocolo", "analogica"])
  // REESCRITO A PROPÓSITO con el LM35 (2026-12-05): decía sólo `proporcional` y sólo el pote y la LDR.
  // El LM35 trae la forma `lineal-en-tension` y su temperatura; el pote sigue con la proporcional.
  assert.deepEqual(Object.keys(CURVAS_ANALOGICAS), ["proporcional", "lineal-en-tension"])
  const analogicas = K.catalogo.componentes.flatMap((x) => x.capacidades.filter((k) => k.lectura?.mecanismo === "analogica").map((k) => [x.id, k.id]))
  assert.deepEqual(analogicas, [[POTE, "posicion"], ["ldr", "luz"], ["lm35", "temperatura"]]) // el corte 2 suma la LDR (ver arriba)
  assert.equal(K.lecturaDeCapacidad("ntc", "temperatura"), undefined, "el NTC sigue sin lectura declarada (es otro corte)")
})

// REESCRITO A PROPÓSITO en el corte 2 (LDR suelta, catálogo 2.12.0, 2026-12-05): decía «el activo es
// la 2.11.0» y comparaba `anterior` con la 2.10.0. Ahora la cadena tiene un eslabón más: sin la LDR
// da EXACTO la 2.11.0, y sin la LDR, el potenciómetro y el registro, la 2.10.0 (la LDR también lee
// por la curva, así que sale antes de sacar el registro).
const IDENTIDAD_2110 = Object.freeze({ version: "2.11.0", hash: "134aa46f400eb61c67a8046a74b753a6e935e45e2d8c7b83dec3676c234980e0" })
// REESCRITO A PROPÓSITO con el LM35 (catálogo 2.13.0, 2026-12-05): fijaba que el activo ERA la 2.12.0
// y que sacando la LDR daba la 2.11.0. La 2.13.0 sumó el LM35 Y una forma al registro de curvas, que
// entra al hash: sacar sólo una pieza ya no reconstruye ninguna versión anterior. La cadena se
// reconstruye ahora sin el LM35 y sin esa forma; lo que fija sigue siendo lo mismo (cada versión sumó
// sólo lo que dice), y la 2.13.0 la fija `lm35-esp32.test.mjs`.
const IDENTIDAD_2120 = Object.freeze({ version: "2.12.0", hash: "2bf7d17ace9b16c525a89c0633668d0413d0484660179553eea7808d439ae39f" })
/** La proyección del catálogo activo sin el LM35, sin `quitar` y sin la forma de curva que trajo el LM35. */
const proyeccionAntesDelLm35 = (...quitar) => {
  const p = proyeccionSemanticaCatalogo(datosDelCatalogo(COMPONENTES_CATALOGO_MINIMO.filter((c) => c.id !== "lm35" && !quitar.includes(c.id))))
  const { "lineal-en-tension": _forma, ...curvas } = p.curvasAnalogicas
  return { ...p, curvasAnalogicas: curvas }
}

test("ID-1 el catálogo activo es el fijado; sin el LM35 ni su forma de curva da EXACTO la 2.12.0; sin la LDR, la 2.11.0; sin ella, el potenciómetro y el registro de curvas, la 2.10.0; la curva y el registro son semántica", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.deepEqual(CATALOGO_FIJADO.anterior, IDENTIDAD_2120)
  assert.equal(sha256Hex(canonicalizar(proyeccionAntesDelLm35())), IDENTIDAD_2120.hash, "la 2.13.0 sólo sumó el LM35 y su forma de curva")
  assert.equal(sha256Hex(canonicalizar(proyeccionAntesDelLm35("ldr"))), IDENTIDAD_2110.hash, "la 2.12.0 sólo sumó la LDR")
  assert.ok(CATALOGO_FIJADO.componentesShippeados.includes(POTE))
  // REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05): decía `false`, «sin revisión
  // eléctrica no es oficial». Con el par firmado es oficial; la identidad (hash) no cambió por eso.
  assert.equal(CATALOGO_FIJADO.oficiales.includes(POTE), true, "con la revisión firmada es oficial")
  const proyeccion = proyeccionSemanticaCatalogo(datosDelCatalogo(COMPONENTES_CATALOGO_MINIMO))
  assert.equal(sha256Hex(canonicalizar(proyeccion)), K.catalogo.hash, "control: la proyección da el hash activo")
  assert.deepEqual(proyeccion.curvasAnalogicas, CURVAS_ANALOGICAS)
  const { curvasAnalogicas: _c, ...sinCurvas } = proyeccionAntesDelLm35(POTE, "ldr")
  assert.equal(sha256Hex(canonicalizar(sinCurvas)), IDENTIDAD_2100.hash, "la 2.11.0 sólo sumó el registro de curvas y el potenciómetro")
  assert.notEqual(sha256Hex(canonicalizar({ ...proyeccion, curvasAnalogicas: {} })), K.catalogo.hash, "el registro de curvas entra al hash")
  const hashCon = (transformar) => sha256Hex(canonicalizarCatalogo(datosDelCatalogo(conPote(transformar))))
  assert.notEqual(hashCon(conCurva((k) => ({ ...k, puntos: [k.puntos[0], { escala: 1, valor: PCT(90) }] }))), K.catalogo.hash, "un punto de la curva entra al hash")
  assert.notEqual(hashCon(conCurva((k) => ({ ...k, puntos: [{ escala: 0, valor: PCT(100) }, { escala: 1, valor: PCT(0) }] }))), K.catalogo.hash, "el sentido de la curva entra al hash")
  assert.notEqual(sha256Hex(canonicalizarCatalogo(datosDelCatalogo(COMPONENTES_CATALOGO_MINIMO.filter((c) => c.id !== POTE)))), K.catalogo.hash, "el potenciómetro es semántica")
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión
// ════════════════════════════════════════════════════════════════════════════════════

test("ADM-1 la admisión acepta la lectura real y rechaza una lectura analógica rota, de a una cosa por caso", () => {
  const informe = (transformar) => admitirComponente(conocimientoCon(transformar), POTE)
  const real = informe((c) => c)
  assert.equal(real.flags.semantico, true, `control: ${real.problemas}`)
  // REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05): decía que lo único que le
  // faltaba era la revisión eléctrica. Ya la tiene: con el dato real no le falta nada.
  assert.deepEqual(real.problemas, [], "con el dato real y la firma, no le falta nada")
  assert.equal(real.officiallySupported, true)
  const conSenal = (cambiar) => (c) => ({ ...c, terminales: c.terminales.map((t) => (t.id === "senal" ? cambiar(t) : t)) })
  const rotas = {
    "terminal digital": [conSenal((t) => ({ ...t, electrica: "digital" })), /no es una entrada analógica/],
    "terminal de salida": [conSenal((t) => ({ ...t, direccion: "salida" })), /no es una entrada analógica/],
    "terminal que no existe": [conLectura((l) => ({ ...l, terminal: "cursor" })), /terminal inexistente o no asignable/],
    "con protocolo": [conLectura((l) => ({ ...l, protocolo: "bus-unico-am2302" })), /campo de protocolo \("protocolo"\)/],
    "con disparo": [conLectura((l) => ({ ...l, terminalDeDisparo: "vcc" })), /campo de protocolo \("terminalDeDisparo"\)/],
    "con período": [conLectura((l) => ({ ...l, periodoMinimo: { valor: 1, unidad: "segundo", magnitud: "tiempo" } })), /campo de protocolo \("periodoMinimo"\)/],
    "con espera": [conLectura((l) => ({ ...l, esperaTrasEncendido: { valor: 1, unidad: "segundo", magnitud: "tiempo" } })), /campo de protocolo \("esperaTrasEncendido"\)/],
    "sin curva": [conLectura(({ curva: _, ...l }) => l), /forma desconocida "undefined"/],
    "forma sin registrar": [conCurva((k) => ({ ...k, forma: "logaritmica" })), /forma desconocida "logaritmica"/],
    "forma heredada": [conCurva((k) => ({ ...k, forma: "toString" })), /forma desconocida "toString"/],
    "un solo punto": [conCurva((k) => ({ ...k, puntos: [k.puntos[0]] })), /no trae dos puntos/],
    "tres puntos": [conCurva((k) => ({ ...k, puntos: [...k.puntos, { escala: 0.5, valor: PCT(50) }] })), /no trae dos puntos/],
    "sin puntos": [conCurva(({ puntos: _, ...k }) => k), /no trae dos puntos/],
    "escala negativa": [conCurva((k) => ({ ...k, puntos: [{ escala: -0.1, valor: PCT(0) }, k.puntos[1]] })), /no trae dos puntos/],
    "escala mayor a 1": [conCurva((k) => ({ ...k, puntos: [k.puntos[0], { escala: 1.1, valor: PCT(100) }] })), /no trae dos puntos/],
    "escala NaN": [conCurva((k) => ({ ...k, puntos: [{ escala: Number.NaN, valor: PCT(0) }, k.puntos[1]] })), /no trae dos puntos/],
    "escala que no es número": [conCurva((k) => ({ ...k, puntos: [{ escala: "0", valor: PCT(0) }, k.puntos[1]] })), /no trae dos puntos/],
    "valor en otra magnitud": [conCurva((k) => ({ ...k, puntos: [k.puntos[0], { escala: 1, valor: { valor: 100, unidad: "porcentaje", magnitud: "humedad" } }] })), /no trae dos puntos/],
    "valor en otra unidad": [conCurva((k) => ({ ...k, puntos: [k.puntos[0], { escala: 1, valor: { valor: 100, unidad: "cm", magnitud: "porcentaje" } }] })), /no trae dos puntos/],
    "valor que no es una cantidad": [conCurva((k) => ({ ...k, puntos: [k.puntos[0], { escala: 1, valor: 100 }] })), /no trae dos puntos/],
    "misma escala": [conCurva((k) => ({ ...k, puntos: [{ escala: 1, valor: PCT(0) }, k.puntos[1]] })), /no es una recta/],
    "mismo valor": [conCurva((k) => ({ ...k, puntos: [k.puntos[0], { escala: 1, valor: PCT(0) }] })), /no es una recta/],
    "mecanismo desconocido": [conLectura((l) => ({ ...l, mecanismo: "magia" })), /mecanismo de lectura desconocido "magia"/],
  }
  for (const [nombre, [romper, problema]] of Object.entries(rotas)) {
    const r = informe(romper)
    assert.equal(r.flags.semantico, false, nombre)
    assert.equal(r.officiallySupported, false, nombre)
    assert.ok(r.problemas.some((p) => problema.test(p)), `${nombre}: ${r.problemas.join(" | ")}`)
  }
  // Unidad distinta de la de la capacidad, pero de su MISMA magnitud. El caso «valor en otra unidad»
  // de arriba («cm» en porcentaje) lo frena antes `esCantidadValida`, y con la magnitud porcentaje no
  // hay otra unidad posible: la mutación que sacaba el chequeo de unidad quedó VERDE. Acá la
  // capacidad pasa a temperatura en °C y un punto viene en °F: sólo la unidad lo frena.
  const C = (valor, unidad = "celsius") => ({ valor, unidad, magnitud: "temperatura" })
  const enCelsius = (puntoFinal) => (c) => ({
    ...c,
    capacidades: c.capacidades.map((k) => ({ ...k, magnitud: "temperatura", unidad: "celsius", rango: { min: C(0), max: C(100) }, lectura: { ...k.lectura, curva: { forma: "proporcional", puntos: [{ escala: 0, valor: C(0) }, { escala: 1, valor: puntoFinal }] } } })),
  })
  assert.equal(informe(enCelsius(C(100))).flags.semantico, true, "control: todo en °C se admite")
  const enFahrenheit = informe(enCelsius(C(212, "fahrenheit")))
  assert.equal(enFahrenheit.flags.semantico, false)
  assert.ok(enFahrenheit.problemas.some((p) => /no trae dos puntos/.test(p)), `${enFahrenheit.problemas}`)
  // Una curva que BAJA es una recta válida: el sentido es dato (lo usará una pieza como el suelo).
  const queBaja = informe(conCurva((k) => ({ ...k, puntos: [{ escala: 0, valor: PCT(100) }, { escala: 1, valor: PCT(0) }] })))
  assert.equal(queBaja.flags.semantico, true, `${queBaja.problemas}`)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Pines
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO A PROPÓSITO (2026-12-05, mismo corte de la rama): decía que el cursor iba a los seis
// pines del ADC1. El dueño decidió ese día que el potenciómetro y la LDR van SÓLO a pines sin salida;
// GPIO32 y 33 tienen conversor pero pueden ser salida, así que dejan de ofrecerse.
test("PIN-1 en el ESP32 el cursor sólo va a los cuatro pines del ADC1 sin salida; con el cursor en GPIO34 y su regla el proyecto queda LISTO y sin motivos", () => {
  const ofrecidos = K.pinesPermitidos(ESP32, POTE, "senal").map((p) => p.id)
  assert.deepEqual([...ofrecidos].sort(), ["GPIO34", "GPIO35", "GPIO36", "GPIO39"])
  // Sale de la capacidad del pin, no de una lista: son justo los del conversor sin salida digital.
  const conConversorSinSalida = K.placa(ESP32).pines.filter((p) => p.capacidades.adc && !p.capacidades.salidaDigital).map((p) => p.id)
  assert.deepEqual([...ofrecidos].sort(), [...conConversorSinSalida].sort())
  // ADC2 (GPIO0, 2, 4, 12-15, 25-27): lo comparte el Wi-Fi y ninguno tiene `adc` en el núcleo.
  const placa = K.placa(ESP32)
  for (const n of [0, 2, 4, 12, 13, 14, 15, 25, 26, 27]) assert.equal(placa.pines.find((p) => p.numero === n).capacidades.adc, false, `GPIO${n} es del ADC2`)
  const p = poteYLed()
  assert.deepEqual(motivos(p), [])
  assert.equal(listo(p), true)
})

test("PIN-2 el cursor en un pin sin conversor (GPIO23) da CAPACIDAD_PIN_INCOMPATIBLE bloqueante y el proyecto no está listo", () => {
  const p = poteYLed({ pin: "GPIO23" })
  const bloqueantes = motivos(p).filter((m) => m.severidad === "blocking").map((m) => [m.codigo, m.datos?.pin, m.datos?.terminal])
  assert.deepEqual(bloqueantes, [["CAPACIDAD_PIN_INCOMPATIBLE", "GPIO23", "senal"]])
  assert.equal(listo(p), false)
})

test("PIN-4 el cursor en GPIO32 o GPIO33 (con conversor, pero pueden ser salida) da PIN_CON_SALIDA bloqueante, sin CAPACIDAD_PIN_INCOMPATIBLE, con su texto PROPUESTO", () => {
  for (const pin of ["GPIO32", "GPIO33"]) {
    const p = poteYLed({ pin })
    const bloqueantes = motivos(p).filter((m) => m.severidad === "blocking")
    assert.deepEqual(bloqueantes.map((m) => [m.codigo, m.datos?.pin, m.datos?.terminal, m.clasificacion]), [["PIN_CON_SALIDA", pin, "senal", "representable"]], pin)
    assert.equal(listo(p), false, pin)
    const [{ explicacion: texto }] = explicarMotivos(bloqueantes, p, K.catalogo)
    assert.equal(texto, `El Potenciómetro va en un pin que sólo puede leer, y ${pin} también puede ser salida: si el programa lo usara como salida con la perilla en un extremo, podría pasar corriente de más. Elegí un pin de sólo lectura.`)
  }
  // Con el par firmado tampoco hay programa: el gate de readiness lo frena antes.
  const r = generarPrograma(poteYLed({ pin: "GPIO32" }), K)
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
})

test("PIN-3 en el UNO el cursor entra en A0 y la regla queda lista (sin revisión del par no habrá programa, pero se arma)", () => {
  const ofrecidos = K.pinesPermitidos(UNO, POTE, "senal").map((p) => p.id)
  assert.deepEqual([...ofrecidos].sort(), ["A0", "A1", "A2", "A3", "A4", "A5"])
  assert.equal(listo(poteYLed({ placa: UNO, pin: "A0", pinLed: "D7" })), true)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Dibujo, regla y palabras del alumno
// ════════════════════════════════════════════════════════════════════════════════════

test("VIS-1 se dibuja con wokwi-potentiometer, con un ancla VERIFICADA por pata (el cursor es SIG) y su nombre propuesto", () => {
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["wokwi-potentiometer"], ["GND", "SIG", "VCC"])
  const r = K.representacionWokwi("componente", POTE)
  assert.equal(r.elemento, "wokwi-potentiometer")
  assert.deepEqual({ ...r.terminales }, { vcc: "VCC", senal: "SIG", gnd: "GND" })
  for (const t of K.terminales(POTE)) assert.ok(PINES_VERIFICADOS_WOKWI["wokwi-potentiometer"].includes(r.terminales[t.id]), `${t.id} sin ancla verificada`)
  assert.equal(admitirComponente(K, POTE).flags.representacion.wokwi, true)
  const pieza = proyectarVista(poteYLed(), K.catalogo).componentes.find((c) => c.id === "cmp-0")
  assert.equal(pieza.nombre, "Potenciómetro")
  assert.equal(pieza.elementoWokwi, "wokwi-potentiometer")
  assert.equal(pieza.zona, "entrada")
  assert.deepEqual(Object.fromEntries(Object.entries(pieza.terminales).map(([id, t]) => [id, [t.nombreWokwiPieza, t.etiqueta]])), {
    vcc: ["VCC", "extremo (+)"],
    senal: ["SIG", "cursor (señal)"],
    gnd: ["GND", "extremo (GND)"],
  })
})

test("REG-1 «mientras la posición sea mayor a 50 %, el LED está encendido» se lee como una oración, con la capacidad nombrada", () => {
  assert.equal(K.nombre("componente", POTE), "Potenciómetro")
  const [regla] = proyectarVista(poteYLed(), K.catalogo).reglas
  assert.equal(regla.texto, "Mientras la lectura de posición del Potenciómetro sea mayor a 50 %, el LED está encendido.")
})

// ════════════════════════════════════════════════════════════════════════════════════
// Programa
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05). Decía «con el anexo REAL el
// potenciómetro no tiene revisión eléctrica: no es oficial y no hay programa» (y fijaba que el corte
// no agregaba revisiones). El dueño firmó el par (pote, ESP32) ese día: con el anexo real ahora es
// oficial y hay programa, sin inyectar nada. La firma en sí la fija `familia-d-revision.test.mjs`.
test("GEN-1 con el anexo REAL el potenciómetro tiene su revisión firmada: es oficial y en el ESP32 hay programa; la generabilidad dice lo mismo", () => {
  assert.equal(REVISIONES_DE_COMPONENTE.filter((r) => r.tipo === POTE && r.placa === ESP32).length, 1)
  assert.equal(admitirComponente(K, POTE).officiallySupported, true)
  const r = generarPrograma(poteYLed(), K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.match(r.archivos["src/main.cpp"], /^  const bool beh_4 = cmp_0_posicion >= 131041;$/m)
  const g = generabilidad(K).componentes.find((c) => c.tipo === POTE)
  assert.deepEqual(g.generableEn, [ESP32])
  assert.deepEqual(g.capacidades.map((c) => [c.capacidad, c.lectura.soportada, c.lectura.mecanismo]), [["posicion", true, "analogica"]])
})

// REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05). Decía «con una revisión INYECTADA
// el potenciómetro pasa la admisión y hay programa». Con el par firmado en el anexo, inyectar otro
// ya no probaba nada. Lo que sigue fijo acá es que la ÚNICA diferencia entre «hay programa» y «no
// hay» es ESE par: sacándolo del anexo real, el generador falla cerrado y nombra al pote solo.
test("GEN-2 sin el par (pote, ESP32) del anexo real no es oficial, no hay programa y el motivo lo nombra a él solo", () => {
  assert.equal(admitirComponente(K, POTE, sinElParDelPote).officiallySupported, false)
  const r = generarPrograma(poteYLed(), K, { revisiones: sinElParDelPote })
  assert.equal(r.ok, false)
  assert.equal("archivos" in r, false)
  assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(r.error.datos.noAdmitidos, [{ kind: "componente", id: POTE, problemas: ["electrico: sin revisión eléctrica humana", `electrico: sin revisión eléctrica humana para la placa "${ESP32}"`] }])
  assert.deepEqual(generabilidad(K, { revisiones: sinElParDelPote }).componentes.find((c) => c.tipo === POTE).generableEn, [])
})
