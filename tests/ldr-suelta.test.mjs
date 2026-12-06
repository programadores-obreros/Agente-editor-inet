// La fotorresistencia (LDR) SUELTA con su resistencia fija: lectura analógica, corte 2 de la tanda 3.
//
// POR QUÉ EXISTE ESTE ARCHIVO. La LDR suelta es la mitad de un divisor de tensión: entre 3V3 y el pin
// va la LDR, y entre el pin y GND una resistencia fija. Sin la fija el pin queda tirado a 3V3 y la
// lectura es siempre «mucha luz». Decisiones del dueño:
//   - 2026-12-04: opción (b) del addendum «sueltas primero» (catalogo-30/analogica/
//     DISENO-ADDENDUM-SUELTAS-PRIMERO.md §2.3-§3): el requisito declara el valor y a qué riel va la
//     fija (`hacia`), el motor verifica que esté y sea de ESA LDR, la admisión rechaza una curva que
//     contradiga `hacia` y el dibujo sale del mismo dato.
//   - 2026-12-05: fija de 4,7 kΩ (no 10 kΩ), sólo GPIO34/35/36/39, una LDR sin marca es una GL5528,
//     capacidad `luz` en porcentaje.
// El evaluador del requisito lo fija `requisito-resistencia-pull.test.mjs` con una pieza de prueba;
// acá va la pieza REAL, de punta a punta.
//
// QUÉ PROTEGE, y con qué se rompe cada cosa:
//   DAT  el dato: dos patas, la curva que SUBE (más luz, más cuentas), la fija a GND de 4,7 kΩ, el
//        aviso de autocontrol; y la identidad: sin la LDR el catálogo da EXACTO la 2.11.0
//   PIN  sólo GPIO34/35/36/39 en el ESP32; GPIO32/33 bloquean; sin conversor no entra
//   MON  el montaje correcto queda listo; cada error del montaje da su propio motivo con su texto
//   ADM  la curva que contradice `hacia` no se admite y con eso no hay programa, ni con revisión
//   VIS  el dibujo: la pieza propia `pb-ldr` (dos patas, cada una con el nombre de su terminal, nunca
//        el módulo prestado), la fija colgada de la señal con su valor y su otra pata a GND
//   GEN  con el anexo REAL (par firmado el 2026-12-05, CK-FAMILIA-D) hay programa: «luz < 20 %» es
//        «suma <= 52415», el monitor dice «LDR: luz 19,9 %» con el LED prendido y «20,0 %» apagado;
//        sin el par de la LDR, o sin el de la resistencia, no hay
//   COH  para CADA suma posible, el número del monitor y el LED dicen lo mismo (patrón MON-2)
//   INV  la regla nunca se da vuelta: más luz nunca prende un «luz < X» que estaba apagado
//   REG  el potenciómetro, la familia A y el servo generan byte a byte lo de antes (ab776fd)
//
// LO QUE NO PRUEBA: nada en una placa. Ni el valor real de la fija, ni que su otra pata llegue a
// GND (la IR no tiene nodos de riel: deuda LDR-PULL-01), ni la LDR montada al revés (D2-MONTAJE-01:
// sólo la prueba en placa y el texto de autocontrol lo ven). Los textos son PROPUESTOS; no se vieron
// en el navegador ni con el agente en conversación. La revisión eléctrica de la LDR en ESP32 se
// firmó el 2026-12-05 (la fija `familia-d-revision.test.mjs`); en el UNO no hay.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import vm from "node:vm"
import { readFileSync } from "node:fs"
import { REPO } from "./phase2-helpers.mjs"
import { ejecutar } from "./fixtures/placa-analogica.mjs"
import { huellasDeLaLecturaAnalogica } from "./fixtures/programas-de-regresion.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { construirCatalogo, proyeccionSemanticaCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { canonicalizar } = await import(join(REPO, "opencode/nucleo/canonico.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { BACKENDS_DE_CONVERSOR } = await import(join(REPO, "opencode/codegen/conversores.ts"))
const { proyectarVista, explicarMotivos } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const LDR = "ldr"
const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })
const IDENTIDAD_2110 = Object.freeze({ version: "2.11.0", hash: "134aa46f400eb61c67a8046a74b753a6e935e45e2d8c7b83dec3676c234980e0" })

/** Revisiones de PRUEBA para la LDR en `placas`, encima del anexo real. No las firmó nadie. Desde la
 * firma del par en ESP32 (CK-FAMILIA-D, 2026-12-05) sólo tiene sentido para el UNO. */
const conRevisionDePrueba = (...placas) => ({
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: [...REVISIONES_DEL_ANEXO.componentes, ...placas.map((placa) => ({ tipo: LDR, placa, revisadoPor: "revisión de prueba del test ldr-suelta", evidencia: "inyectada en el test, no firmada" }))],
})
// REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05): era `conRevisionDePrueba(ESP32)`,
// una revisión inyectada. Con el par firmado en el anexo, inyectar otro igual ya no probaba nada
// (los programas de abajo seguían verdes aunque se borrara la firma). Ahora es el anexo REAL.
const REVISIONES = REVISIONES_DEL_ANEXO
const sinElParDeLaLdr = { placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === LDR && r.placa === ESP32)) }

/** Un catálogo con la LDR cambiada por `transformar` (misma versión: sólo cambia el hash). */
const conocimientoCon = (transformar) =>
  crearConocimiento(construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === LDR ? transformar(c) : c)), placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex))
const conCurva = (desde, hasta) => (c) => ({ ...c, capacidades: c.capacidades.map((k) => ({ ...k, lectura: { ...k.lectura, curva: { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(desde) }, { escala: 1, valor: PCT(hasta) }] } } })) })

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops, conocimiento = K) {
  let p = crearProyecto({ catalogoVersion: conocimiento.catalogo.version, catalogoHash: conocimiento.catalogo.hash, generadorId: () => "proyecto-ldr", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, conocimiento.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const pin = (componente, terminal, gpio) => ["AsignarPin", { componente, terminal, pin: gpio }]
const conectar = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]

/**
 * El ejemplo del dueño: LDR (cmp-0) en `pinLdr` con su fija (cmp-1) en la señal, LED (cmp-2) en
 * `pinLed` con su resistencia (cmp-3), y «mientras la luz sea <comparador> <valor> %, encender» (beh-6).
 */
const ejemplo = ({ placa = ESP32, pinLdr = "GPIO35", pinLed = "GPIO4", comparador = "<", valor = 20 } = {}) => [
  ["SetPlaca", { placa }],
  agregar(LDR),
  agregar("resistencia"),
  agregar("led"),
  agregar("resistencia"),
  pin("cmp-0", "senal", pinLdr),
  conectar("cmp-1", "a", "cmp-0", "senal"),
  pin("cmp-2", "anodo", pinLed),
  conectar("cmp-3", "a", "cmp-2", "anodo"),
  ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "luz", comparador, umbral: PCT(valor) }, entonces: { actuador: "cmp-2", accion: "encender" } } }],
]
/** Placa + LDR (cmp-0) en GPIO35 + lo que siga (sin la fija). */
const soloLdr = (...resto) => [["SetPlaca", { placa: ESP32 }], agregar(LDR), pin("cmp-0", "senal", "GPIO35"), ...resto]

const motivos = (p) => validarProyecto(p, K.catalogo)
const bloqueantes = (p) => motivos(p).filter((m) => m.severidad === "blocking")
const listo = (p) => derivarReadiness(p, motivos(p)).listo
const delPull = (p) => motivos(p).filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos?.requisito === "resistencia-pull")
const textosDelPull = (p) => explicarMotivos(delPull(p), p, K.catalogo).map((m) => m.explicacion)
const generar = (opciones = {}, conocimiento = K, generacion = { revisiones: REVISIONES }) => generarPrograma(proyecto(ejemplo(opciones), conocimiento), conocimiento, generacion)
const mainDe = (opciones, conocimiento, generacion) => {
  const r = generar(opciones, conocimiento, generacion)
  if (!r.ok) assert.fail(JSON.stringify(r.error))
  return r.archivos["src/main.cpp"]
}
/** Una placa que entrega una suma dada (mismo reparto que codegen-analogica). */
const conSuma = (s, muestras = 64) => (_pin, i) => Math.floor(s / muestras) + (i % muestras < s % muestras ? 1 : 0)
/** Una vuelta del loop con la suma `s`, un segundo después de la anterior: lo impreso y el LED (GPIO4). */
function medir(prog, s, muestras = 64) {
  prog.placa.conversion = conSuma(s, muestras)
  prog.placa.ahora += 1000
  prog.loop()
  return [prog.placa.renglones.at(-1), prog.placa.salidas.get(4)]
}
const CUMPLE = { ">": (a, b) => a > b, ">=": (a, b) => a >= b, "<": (a, b) => a < b, "<=": (a, b) => a <= b }

// ════════════════════════════════════════════════════════════════════════════════════
// El dato y la identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("DAT-1 la LDR es suelta, de dos patas: una a la lógica y la otra a una entrada analógica sin salida; la luz en porcentaje por una curva que SUBE", () => {
  const c = K.tipoComponente(LDR)
  assert.ok(c, "la LDR no está en el catálogo")
  assert.equal(c.clase, "entrada")
  assert.deepEqual(c.terminales.map((t) => [t.id, t.rol, t.electrica, t.direccion ?? null, t.destinoFijo ?? null, t.asignable, t.requierePinSinSalida ?? false]), [
    ["alimentacion", "alimentacion", "riel-fijo", null, "VLOGICA", false, false],
    ["senal", "senal", "analogica", "entrada", null, true, true],
  ])
  assert.deepEqual(c.capacidades, [
    {
      id: "luz",
      magnitud: "porcentaje",
      unidad: "porcentaje",
      rango: { min: PCT(0), max: PCT(100) },
      lectura: { terminal: "senal", mecanismo: "analogica", curva: { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(100) }] } },
    },
  ])
  // Más luz → menos resistencia de la LDR → más tensión en el punto medio → más cuentas: sube.
  const [a, b] = c.capacidades[0].lectura.curva.puntos
  assert.ok(b.valor.valor > a.valor.valor && b.escala > a.escala, "la curva sube")
})

test("DAT-2 pide UNA fija de 4,7 kΩ hacia GND (no 10 kΩ, decisión del dueño), ningún capacitor, y avisa lo que el motor no ve", () => {
  const c = K.tipoComponente(LDR)
  assert.deepEqual(c.requisitos, [{ tipo: "resistencia-pull", enTerminal: "senal", spec: { tipoComponente: "resistencia", valor: { valor: 4700, unidad: "ohm", magnitud: "resistencia" }, hacia: "GND" } }])
  assert.deepEqual(c.avisos, ["montaje-invertido-no-detectable"])
  assert.equal(c.compatibilidades.placas.includes(ESP32), true)
})

// REESCRITO A PROPÓSITO con el LM35 (catálogo 2.13.0, 2026-12-05): decía «el activo es la 2.12.0» y
// sacaba sólo la LDR. La 2.13.0 sumó el LM35 y una forma al registro de curvas (que entra al hash):
// para llegar a la 2.11.0 hay que sacar también eso. Lo que se fija de la LDR no cambia.
test("DAT-3 identidad: el activo es el fijado; sin el LM35, su curva y la LDR da EXACTO la 2.11.0; el requisito, su riel y su valor son semántica", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.equal(CATALOGO_FIJADO.anterior.version, "2.12.0")
  assert.ok(CATALOGO_FIJADO.componentesShippeados.includes(LDR))
  // REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05): decía `false`, «sin revisión
  // eléctrica no es oficial». Con el par firmado es oficial; el hash no cambió por eso.
  assert.equal(CATALOGO_FIJADO.oficiales.includes(LDR), true, "con la revisión firmada es oficial")
  const hashAntesDelLm35 = (componentes) => {
    const p = proyeccionSemanticaCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: componentes.filter((c) => c.id !== "lm35"), placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } })
    const { "lineal-en-tension": _forma, ...curvas } = p.curvasAnalogicas
    return sha256Hex(canonicalizar({ ...p, curvasAnalogicas: curvas }))
  }
  assert.equal(hashAntesDelLm35(COMPONENTES_CATALOGO_MINIMO), CATALOGO_FIJADO.anterior.hash, "control: sin el LM35 ni su curva, la 2.12.0")
  assert.equal(hashAntesDelLm35(COMPONENTES_CATALOGO_MINIMO.filter((c) => c.id !== LDR)), IDENTIDAD_2110.hash, "la 2.12.0 sólo sumó la LDR")
  const conSpec = (spec) => (c) => ({ ...c, requisitos: [{ ...c.requisitos[0], spec: { ...c.requisitos[0].spec, ...spec } }] })
  assert.notEqual(conocimientoCon(conSpec({ hacia: "VLOGICA" })).catalogo.hash, K.catalogo.hash, "el riel entra al hash")
  assert.notEqual(conocimientoCon(conSpec({ valor: { valor: 10000, unidad: "ohm", magnitud: "resistencia" } })).catalogo.hash, K.catalogo.hash, "el valor entra al hash")
  assert.notEqual(conocimientoCon((c) => ({ ...c, avisos: [] })).catalogo.hash, K.catalogo.hash, "el aviso entra al hash")
})

// ════════════════════════════════════════════════════════════════════════════════════
// Pines
// ════════════════════════════════════════════════════════════════════════════════════

test("PIN-1 en el ESP32 la señal sólo va a GPIO34, 35, 36 y 39; GPIO32 y 33 dan PIN_CON_SALIDA; GPIO23 (sin conversor) no sirve", () => {
  assert.deepEqual([...K.pinesPermitidos(ESP32, LDR, "senal").map((p) => p.id)].sort(), ["GPIO34", "GPIO35", "GPIO36", "GPIO39"])
  for (const gpio of ["GPIO34", "GPIO35", "GPIO36", "GPIO39"]) assert.deepEqual(bloqueantes(proyecto(ejemplo({ pinLdr: gpio }))), [], gpio)
  for (const gpio of ["GPIO32", "GPIO33"]) {
    assert.deepEqual(bloqueantes(proyecto(ejemplo({ pinLdr: gpio }))).map((m) => [m.codigo, m.datos?.pin]), [["PIN_CON_SALIDA", gpio]], gpio)
  }
  assert.deepEqual(bloqueantes(proyecto(ejemplo({ pinLdr: "GPIO23" }))).map((m) => [m.codigo, m.datos?.pin]), [["CAPACIDAD_PIN_INCOMPATIBLE", "GPIO23"]])
})

// ════════════════════════════════════════════════════════════════════════════════════
// El montaje
// ════════════════════════════════════════════════════════════════════════════════════

test("MON-1 el montaje correcto (LDR a 3V3, fija entre la señal y GND, la señal al pin) queda LISTO: ningún bloqueante, sólo el aviso de autocontrol", () => {
  const p = proyecto(ejemplo())
  assert.deepEqual(bloqueantes(p), [])
  assert.equal(listo(p), true)
  const avisos = motivos(p)
  assert.deepEqual(avisos.map((m) => [m.codigo, m.severidad, m.datos]), [["AVISO_DE_COMPONENTE", "warning", { componente: LDR, aviso: "montaje-invertido-no-detectable" }]])
  assert.deepEqual(explicarMotivos(avisos, p, K.catalogo).map((m) => m.explicacion), [
    "Tapá la LDR con la mano: el número de luz del monitor tiene que bajar. Si sube, la LDR y su resistencia están cambiadas de lugar.",
  ])
})

test("MON-2 cada error del montaje da SU motivo bloqueante, con su causa y su texto (PROPUESTOS)", () => {
  const casos = [
    ["sin la fija", soloLdr(), undefined, "LDR necesita una resistencia de 4,7 kΩ entre su señal y GND. Sin ella la lectura queda siempre arriba. Agregala y conectá una de sus patas a la señal."],
    [
      "dos fijas",
      soloLdr(agregar("resistencia"), agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-2", "a", "cmp-0", "senal")),
      "varias",
      "En la señal de LDR hay 2 resistencias. Lleva una sola de 4,7 kΩ, entre la señal y GND.",
    ],
    [
      "fija puenteada",
      soloLdr(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "senal")),
      "puenteada",
      "La resistencia de LDR tiene las dos patas en el mismo lugar: así no arma el divisor. Una pata va a la señal y la otra a GND.",
    ],
    [
      "fija compartida con un LED",
      soloLdr(agregar("led"), agregar("resistencia"), pin("cmp-1", "anodo", "GPIO4"), conectar("cmp-2", "a", "cmp-1", "anodo"), conectar("cmp-2", "b", "cmp-0", "senal")),
      "compartida",
      "La resistencia conectada a la señal de LDR también está conectada a LED, que necesita la suya. Cada pieza lleva su propia resistencia: la de LDR va sólo entre su señal y GND.",
    ],
    [
      "la otra pata a la pata de 3V3 de la misma LDR (la fija quedaría arriba)",
      soloLdr(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "alimentacion")),
      "otra-pata-conectada",
      "La otra pata de la resistencia de LDR está conectada a otra pata de LDR. Esa pata va a GND y a nada más: si no, el divisor no se arma y la lectura no sirve.",
    ],
    [
      "la otra pata a otra pieza",
      soloLdr(agregar("resistencia"), agregar("pulsador"), pin("cmp-2", "senal", "GPIO4"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-2", "senal")),
      "otra-pata-conectada",
      "La otra pata de la resistencia de LDR está conectada a Pulsador. Esa pata va a GND y a nada más: si no, el divisor no se arma y la lectura no sirve.",
    ],
  ]
  for (const [nombre, ops, causa, texto] of casos) {
    const p = proyecto(ops)
    const delLdr = delPull(p)
    assert.deepEqual(delLdr.map((m) => [m.severidad, m.entidad.id, m.datos.causa]), [["blocking", "cmp-0", causa]], nombre)
    assert.deepEqual(textosDelPull(p), [texto], nombre)
    assert.equal(listo(p), false, nombre)
  }
})

test("MON-3 dos LDR, cada una con la suya, quedan listas; una sola fija entre las dos es «compartida» para cada una", () => {
  const dos = (...resto) => [["SetPlaca", { placa: ESP32 }], agregar(LDR), agregar(LDR), pin("cmp-0", "senal", "GPIO35"), pin("cmp-1", "senal", "GPIO34"), ...resto]
  assert.deepEqual(bloqueantes(proyecto(dos(agregar("resistencia"), agregar("resistencia"), conectar("cmp-2", "a", "cmp-0", "senal"), conectar("cmp-3", "a", "cmp-1", "senal")))), [])
  const p = proyecto(dos(agregar("resistencia"), conectar("cmp-2", "a", "cmp-0", "senal"), conectar("cmp-2", "b", "cmp-1", "senal")))
  assert.deepEqual(delPull(p).map((m) => [m.entidad.id, m.datos.causa, m.datos.compartidaCon]), [["cmp-0", "compartida", "cmp-1"], ["cmp-1", "compartida", "cmp-0"]])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión: la curva contra el montaje
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05): decía «la LDR real pasa todo menos
// la revisión eléctrica» (`electrico: false`). Con el par firmado pasa todo; sin ESE par, lo único
// que le falta es la revisión. Lo de la curva al revés sigue igual: ni con la firma hay programa.
test("ADM-1 la LDR real pasa todo, con su revisión firmada; con la curva dada vuelta (contradice la fija a GND) no se admite y, ni con revisión, hay programa", () => {
  const real = admitirComponente(K, LDR)
  assert.deepEqual(real.flags, { semantico: true, electrico: true, representacion: { wokwi: true }, acciones: null, pedagogia: true, procedencia: true })
  assert.deepEqual(real.problemas, [])
  assert.equal(real.officiallySupported, true)
  assert.deepEqual(admitirComponente(K, LDR, sinElParDeLaLdr).problemas, ["electrico: sin revisión eléctrica humana"], "sin el par, lo ÚNICO que le falta es la revisión")
  const alReves = conocimientoCon(conCurva(100, 0))
  const informe = admitirComponente(alReves, LDR, REVISIONES)
  assert.equal(informe.flags.semantico, false)
  assert.deepEqual(informe.problemas, ['semantico: capacidad "luz": la curva baja y la fija va a GND: con ese montaje tiene que subir'])
  const r = generar({}, alReves)
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
  // Y con la fija declarada hacia arriba, sin tocar las patas, tampoco: la otra pata no va al riel opuesto.
  const fijaArriba = conocimientoCon((c) => ({ ...c, requisitos: [{ ...c.requisitos[0], spec: { ...c.requisitos[0].spec, hacia: "VLOGICA" } }] }))
  assert.equal(admitirComponente(fijaArriba, LDR, REVISIONES).flags.semantico, false)
})

// ════════════════════════════════════════════════════════════════════════════════════
// El dibujo
// ════════════════════════════════════════════════════════════════════════════════════

// Reescrito a propósito el 2026-12-06. Antes fijaba el módulo prestado `wokwi-photoresistor-sensor`
// (VCC, GND, DO, AO), con GND y DO dibujados sin cable: verde con un dibujo que le mostraba al alumno
// dos patas de más. Regla del dueño (sesión de placa del 2026-12-06, fijada con el LM35): «o el dibujo
// muestra el orden real con el nombre de cada pata, o […] espera». Ahora es `pb-ldr`, pieza propia.
test("VIS-1 se dibuja con `pb-ldr` (pieza propia, nunca el módulo prestado), con un ancla VERIFICADA por pata", () => {
  assert.equal(PINES_VERIFICADOS_WOKWI["wokwi-photoresistor-sensor"], undefined, "el módulo de luz ya no respalda a nadie")
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["pb-ldr"], ["alimentación", "señal"])
  const r = K.representacionWokwi("componente", LDR)
  assert.equal(r.elemento, "pb-ldr")
  assert.notEqual(r.elemento, "wokwi-photoresistor-sensor")
  assert.equal(r.assetId, "tecnia-piezas-propias")
  assert.deepEqual({ ...r.terminales }, { alimentacion: "alimentación", senal: "señal" })
  const pieza = proyectarVista(proyecto(ejemplo()), K.catalogo).componentes.find((c) => c.id === "cmp-0")
  assert.equal(pieza.nombre, "LDR")
  assert.equal(pieza.elementoWokwi, "pb-ldr")
  assert.equal(pieza.zona, "entrada")
  assert.deepEqual(Object.fromEntries(Object.entries(pieza.terminales).map(([id, t]) => [id, [t.estado, t.nombreWokwiPieza, t.etiqueta]])), {
    alimentacion: ["rielFijo", "alimentación", "pata a (+)"],
    senal: ["asignado", "señal", "pata a la señal"],
  })
})

/** Corre piezas-tecnia.js con un customElements postizo y devuelve `pb-ldr` dibujado. */
function ldrDibujada() {
  const registro = new Map()
  const contexto = { customElements: { get: (n) => registro.get(n), define: (n, c) => registro.set(n, c) }, HTMLElement: class {} }
  vm.createContext(contexto)
  vm.runInContext(readFileSync(join(REPO, "opencode/tecniabot-web/piezas-tecnia.js"), "utf8"), contexto, { filename: "piezas-tecnia.js" })
  const Pieza = registro.get("pb-ldr")
  assert.ok(Pieza, "piezas-tecnia.js no define pb-ldr")
  const el = new Pieza()
  el.style = {}
  el.connectedCallback()
  return el
}

// Lo que el dueño pidió cuidar: que el alumno no copie una pata que no existe ni una pata sin nombre.
// La firma de la familia D (fila D2: «GL5528, Ø5 mm, dos patas, sin plaquita») no distingue polaridad,
// así que cada pata se nombra con el terminal del catálogo que se le conecta (`alimentacion`,
// `senal`), escrito con su tilde. Se mide en el SVG: cada pata termina en un <circle r="3">; tiene que
// haber exactamente una por terminal, cada una con un ancla encima y su nombre escrito DEBAJO.
test("VIS-1b `pb-ldr` dibuja tantas patas como terminales declara el catálogo, cada una con su ancla y el nombre de su terminal escrito debajo", () => {
  const el = ldrDibujada()
  const pines = Array.from(el.pinInfo)
  const svg = el.innerHTML
  const terminales = K.terminales(LDR)
  assert.deepEqual(terminales.map((t) => t.id), ["alimentacion", "senal"])
  assert.equal(pines.length, terminales.length, `${pines.length} anclas para ${terminales.length} terminales`)
  assert.deepEqual(pines.map((p) => p.name), PINES_VERIFICADOS_WOKWI["pb-ldr"])
  assert.match(svg, /<svg width="100" height="112" viewBox="0 0 100 112"/, "SVG 1:1: pinInfo en píxeles desde el borde")
  const puntas = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="3"/g)].map((m) => [Number(m[1]), Number(m[2])])
  assert.equal(puntas.length, terminales.length, `hay ${puntas.length} patas dibujadas y ${terminales.length} terminales (una pata sin conectar o una de menos)`)
  const r = K.representacionWokwi("componente", LDR)
  const textos = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)]
  const sinTilde = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "")
  for (const t of terminales) {
    const p = pines.find((q) => q.name === r.terminales[t.id])
    assert.ok(p, `${t.id}: su ancla ${r.terminales[t.id]} no está en el pinInfo`)
    assert.ok(puntas.some(([x, y]) => x === p.x && y === p.y), `${t.id}: el ancla no es la punta de una pata dibujada`)
    // `.length`, no deepEqual: el array viene del contexto de vm (otro realm, otro Array.prototype).
    assert.equal(p.signals.length, 0, `${t.id}: el pinInfo no declara riel (lo dice el catálogo)`)
    const rotulo = textos.find((m) => Number(m[1]) === p.x && Number(m[2]) > p.y)
    assert.ok(rotulo, `${t.id}: la pata no tiene nada escrito debajo`)
    assert.equal(rotulo[3], p.name, `${t.id}: debajo de la pata dice «${rotulo[3]}» y el ancla se llama «${p.name}»`)
    assert.equal(sinTilde(rotulo[3]), t.id, `${t.id}: la pata no lleva el nombre de su terminal del catálogo`)
  }
  // Nada del módulo prestado: ni sus cuatro nombres de pata ni un VCC.
  assert.doesNotMatch(svg, />(VCC|GND|DO|AO)</)
  assert.match(svg, /<path d="M37 18 H63 V24 H32 V30 H70 V36 H30 V42 H68 V48 H37"/, "la serpentina de la celda")
})

test("VIS-1c el pinInfo que leyó Chromium real (2026-12-06, dx = dy = 0) queda fijado acá y coincide con el archivo", () => {
  // Leído con `chromium --headless=new --dump-dom` contra una página que carga piezas-tecnia.js (sha256
  // del archivo = el de `procedencia.ts`) y vuelca `el.pinInfo`; el <svg> arranca en el borde del
  // elemento (dx = dy = 0). Si el dibujo cambia, este literal se vuelve a leer en el navegador.
  const leidoEnChromium = [
    { name: "alimentación", x: 24, y: 92, signals: [] },
    { name: "señal", x: 76, y: 92, signals: [] },
  ]
  assert.deepEqual(JSON.parse(JSON.stringify(ldrDibujada().pinInfo)), leidoEnChromium)
})

test("VIS-2 la fija se dibuja colgada de la señal, con 4700 Ω, junto a la LDR, y su otra pata va a GND porque lo dice `hacia` (no un riel escrito en la vista)", () => {
  const vista = proyectarVista(proyecto(ejemplo()), K.catalogo)
  const fija = vista.componentes.find((c) => c.id === "cmp-1")
  assert.equal(fija.atributos.value, "4700")
  assert.equal(fija.zona, "entrada", "va con la LDR")
  assert.equal(fija.explicacion, "Es la otra mitad del divisor del LDR: va entre la señal y GND. Sin ella la lectura queda siempre arriba.")
  const ids = vista.componentes.map((c) => c.id)
  assert.equal(ids.indexOf("cmp-1") + 1, ids.indexOf("cmp-0"), "la fija va justo antes de su LDR")
  const resumen = (cable) => [cable.id, cable.desde.tipo === "terminal" ? `${cable.desde.componente}.${cable.desde.terminal}` : cable.desde.pinSemantico, cable.hasta.tipo === "terminal" ? `${cable.hasta.componente}.${cable.hasta.terminal}` : `${cable.hasta.destino}:${cable.hasta.potencia?.id ?? "?"}`]
  const delDivisor = vista.cables.filter((c) => c.camino === "cmp-0").map(resumen)
  assert.deepEqual(delDivisor, [
    ["cable-riel-cmp-0-alimentacion", "cmp-0.alimentacion", "VLOGICA:3V3"],
    ["cable-pin-cmp-0-senal", "GPIO35", "cmp-0.senal"],
    ["cable-conexion-conn-4", "cmp-1.a", "cmp-0.senal"],
    ["cable-pull-cmp-1", "cmp-1.b", "GND:GND"],
  ])
  // Con `hacia` en VLOGICA (en un catálogo de prueba que la admisión no admitiría) la pata libre va a 3V3: sale del dato.
  const arriba = conocimientoCon((c) => ({ ...c, requisitos: [{ ...c.requisitos[0], spec: { ...c.requisitos[0].spec, hacia: "VLOGICA" } }] }))
  const cable = proyectarVista(proyecto(ejemplo(), arriba), arriba.catalogo).cables.find((c) => c.id === "cable-pull-cmp-1")
  assert.equal(`${cable.hasta.destino}:${cable.hasta.potencia.id}`, "VLOGICA:3V3")
})

// La mutación «la fusión no pide pin» quedaba VERDE con sólo mirar el cable: sin pin el cable al
// riel no se emite igual (sale del bucle de los pines), pero la resistencia recibía el valor de
// 4700 de un divisor que todavía no existe. Por eso también se mira que, sin fusión, no haya valor.
test("VIS-3 sin fusión no se inventa el divisor: sin pin, con dos fijas o con la otra pata ocupada, la resistencia no va a ningún riel ni recibe un valor", () => {
  const sinFusion = (ops, nombre) => {
    const vista = proyectarVista(proyecto(ops), K.catalogo)
    assert.deepEqual(vista.cables.filter((c) => c.id.startsWith("cable-pull-")), [], nombre)
    assert.deepEqual(vista.componentes.filter((c) => c.tipo === "resistencia" && c.atributos.value !== undefined).map((c) => c.id), [], `${nombre}: sin valor inventado`)
  }
  sinFusion([["SetPlaca", { placa: ESP32 }], agregar(LDR), agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal")], "sin pin")
  sinFusion(soloLdr(agregar("resistencia"), agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-2", "a", "cmp-0", "senal")), "dos fijas")
  sinFusion(soloLdr(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "alimentacion")), "la otra pata ocupada")
  sinFusion(soloLdr(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "senal")), "puenteada")
})

test("VIS-4 la regla se lee como una oración, con la capacidad nombrada", () => {
  const [regla] = proyectarVista(proyecto(ejemplo()), K.catalogo).reglas
  assert.equal(regla.texto, "Mientras la lectura de luz del LDR sea menor a 20 %, el LED está encendido.")
})

// ════════════════════════════════════════════════════════════════════════════════════
// El programa
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO A PROPÓSITO con la firma de CK-FAMILIA-D (2026-12-05). Decía «con el anexo REAL la LDR no
// tiene revisión eléctrica: no hay programa» (y fijaba que el corte no agregaba revisiones). El dueño
// firmó el par (ldr, ESP32) ese día: con el anexo real hay programa. Lo que sigue fijo es que la
// diferencia es ESE par (sin él, el motivo nombra a la LDR sola) y que la fija necesita el suyo.
test("GEN-1 con el anexo REAL la LDR genera programa en el ESP32; sin su par, no, y el motivo la nombra a ella sola; sin el de la resistencia, tampoco", () => {
  assert.equal(REVISIONES_DE_COMPONENTE.filter((r) => r.tipo === LDR && r.placa === ESP32).length, 1)
  const conFirma = generarPrograma(proyecto(ejemplo()), K)
  assert.equal(conFirma.ok, true, JSON.stringify(conFirma.error ?? null))
  const r = generarPrograma(proyecto(ejemplo()), K, { revisiones: sinElParDeLaLdr })
  assert.equal(r.ok, false)
  assert.equal("archivos" in r, false)
  assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(r.error.datos.noAdmitidos, [{ kind: "componente", id: LDR, problemas: ["electrico: sin revisión eléctrica humana", `electrico: sin revisión eléctrica humana para la placa "${ESP32}"`] }])
  // Y sin la revisión de la resistencia (con la de la LDR firmada) tampoco: la fija es otra pieza.
  const sinLaDeLaResistencia = { placas: REVISIONES.placas, componentes: REVISIONES.componentes.filter((x) => !(x.tipo === "resistencia" && x.placa === ESP32)) }
  const sinR = generar({}, K, { revisiones: sinLaDeLaResistencia })
  assert.equal(sinR.ok, false)
  assert.deepEqual(sinR.error.datos.noAdmitidos.map((x) => x.id), ["resistencia"])
})

test("GEN-2 con el anexo REAL: «luz < 20 %» es «suma <= 52415» (64 × 819 − 1), el pin GPIO35 con 11 dB y la línea del monitor con el nombre de la vista", () => {
  const cpp = mainDe()
  assert.match(cpp, /^static const uint8_t PIN_CMP_0_SENAL = 35;  \/\/ cmp-0 \(ldr\)\.senal -> GPIO35$/m)
  assert.match(cpp, /^  conversor_preparar\(PIN_CMP_0_SENAL\);$/m)
  assert.match(cpp, /^  \/\/ beh-6: luz < 20 porcentaje -> la suma de 64 lecturas <= 52415 \(20 porcentaje cae en la lectura 819 de 4095\)$/m)
  assert.match(cpp, /^  const bool beh_6 = cmp_0_luz <= 52415;$/m)
  assert.match(cpp, /^    Serial\.print\("LDR: luz "\);$/m)
  assert.doesNotMatch(cpp, /pinMode\(PIN_CMP_0_SENAL/, "la señal de la LDR nunca es salida")
  const prog = ejecutar(cpp)
  prog.setup()
  assert.deepEqual(prog.placa.llamadas, [["Serial.begin", 9600], ["analogReadResolution", 12], ["analogSetPinAttenuation", 35, "ADC_11db"], ["pinMode", 4, "OUTPUT"]])
})

test("GEN-3 el monitor y el LED en el borde de «luz < 20 %»: 52415 dice 19,9 % con el LED prendido; 52416 dice 20,0 % y lo apaga; y «37,5 %» se lee así", () => {
  const prog = ejecutar(mainDe())
  prog.setup()
  assert.deepEqual(medir(prog, 52415), ["LDR: luz 19,9 % (lectura 818 de 4095)", 1])
  assert.deepEqual(medir(prog, 52416), ["LDR: luz 20,0 % (lectura 819 de 4095)", 0])
  // 37,5 % de 262 080 = 98 280: la línea del ejemplo del dueño.
  assert.deepEqual(medir(prog, 98280), ["LDR: luz 37,5 % (lectura 1535 de 4095)", 0])
  // A oscuras (pin en GND) prende; con mucha luz (pin cerca de 3V3) no.
  assert.deepEqual(medir(prog, 0), ["LDR: luz 0,0 % (lectura 0 de 4095)", 1])
  assert.deepEqual(medir(prog, 64 * 4095), ["LDR: luz 100,0 % (lectura 4095 de 4095)", 0])
})

test("COH-1 para CADA suma posible (1 muestra), el número del monitor comparado con el umbral dice lo mismo que el LED, en los cuatro comparadores", () => {
  const unaMuestra = { revisiones: REVISIONES, conversores: [{ ...BACKENDS_DE_CONVERSOR[0], muestras: 1 }] }
  let medidas = 0
  for (const comparador of Object.keys(CUMPLE)) {
    for (const valor of [20, 80, 37.5]) {
      const prog = ejecutar(mainDe({ comparador, valor }, K, unaMuestra))
      prog.setup()
      for (let s = 0; s <= 4095; s++) {
        const [renglon, led] = medir(prog, s, 1)
        const m = /^LDR: luz (\d+),(\d+) % \(lectura (\d+) de 4095\)$/.exec(renglon)
        assert.ok(m, `renglón inesperado ${renglon}`)
        const mostrado = Number(`${m[1]}.${m[2]}`)
        if (CUMPLE[comparador](mostrado, valor) !== (led === 1)) assert.fail(`${comparador} ${valor}: la suma ${s} muestra ${mostrado} y el LED está en ${led}`)
        medidas++
      }
    }
  }
  assert.equal(medidas, 4096 * 4 * 3)
})

test("INV-1 la regla nunca se da vuelta: con «menor a» más luz nunca prende lo que estaba apagado, con «mayor a» más luz nunca lo apaga (todas las sumas, en orden)", () => {
  const unaMuestra = { revisiones: REVISIONES, conversores: [{ ...BACKENDS_DE_CONVERSOR[0], muestras: 1 }] }
  for (const [comparador, valor, operador] of [["<", 20, "<="], ["<=", 20, "<="], [">", 80, ">="], [">=", 80, ">="]]) {
    const cpp = mainDe({ comparador, valor })
    assert.match(cpp, new RegExp(`^  const bool beh_6 = cmp_0_luz ${operador} \\d+;$`, "m"), `${comparador} ${valor}`)
    const prog = ejecutar(mainDe({ comparador, valor }, K, unaMuestra))
    prog.setup()
    const leds = []
    for (let s = 0; s <= 4095; s++) leds.push(medir(prog, s, 1)[1])
    const cambios = leds.filter((x, i) => i > 0 && x !== leds[i - 1]).length
    assert.equal(cambios, 1, `${comparador} ${valor}: un solo cruce`)
    const esperado = comparador.startsWith("<") ? [1, 0] : [0, 1]
    assert.deepEqual([leds[0], leds.at(-1)], esperado, `${comparador} ${valor}: a oscuras y con toda la luz`)
  }
})

test("GEN-4 en el UNO la LDR entra en A0 y se arma, pero aun con revisión no hay programa: el UNO no declara conversor", () => {
  assert.deepEqual([...K.pinesPermitidos(UNO, LDR, "senal").map((p) => p.id)].sort(), ["A0", "A1", "A2", "A3", "A4", "A5"])
  const r = generar({ placa: UNO, pinLdr: "A0", pinLed: "D7" }, K, { revisiones: conRevisionDePrueba(UNO) })
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_LECTURA_SIN_BACKEND")
})

// ════════════════════════════════════════════════════════════════════════════════════
// Regresión
// ════════════════════════════════════════════════════════════════════════════════════

// Huellas calculadas el 2026-12-05 corriendo `huellasDeLaLecturaAnalogica` contra una copia de
// ab776fd (catálogo 2.11.0) sacada con `git archive`; el mismo cálculo contra este árbol da lo mismo.
// La familia A y el servo los cubre `codegen-analogica` REG-1 (mismas huellas desde el corte 2).
const HUELLAS_DEL_POTENCIOMETRO_EN_AB776FD = Object.freeze({
  "potenciometro->-50": "ac9b2591e5133e5c749caa2f5d4815074c303399fba27823a11e912ed37e1f48",
  "potenciometro-<-20": "30e0b40bfd8d473b1de08b106f6816121ea813e283c26091d13b952395be1706",
  "potenciometro->=-12.25": "a0e39303ee2e579c7849e02b07e35f618154cb60336ac7fbf2b5309866063b19",
  "potenciometro-<=-0.3": "7d3f3106444069502fd86271b274182a6c869111d0fe46cde6d58e5f0f29d1ed",
})

test("REG-1 el potenciómetro (con revisión inyectada) genera byte a byte el programa y el .ini de ab776fd", async () => {
  assert.deepEqual(await huellasDeLaLecturaAnalogica(REPO), HUELLAS_DEL_POTENCIOMETRO_EN_AB776FD)
})
