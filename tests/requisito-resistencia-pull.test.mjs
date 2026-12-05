// El requisito `resistencia-pull`: la resistencia fija de un divisor de tensión (LDR suelta, tanda 3).
//
// POR QUÉ EXISTE ESTE ARCHIVO. Hasta este corte `resistencia-pull` era sólo un nombre de tipo: no
// tenía evaluador y la admisión lo marcaba «no verificado». La LDR suelta lo necesita: sola, entre
// 3V3 y el pin, deja el pin tirado a 3V3 y la lectura queda siempre arriba; la mitad que falta es una
// resistencia fija entre el pin y GND. El dueño eligió el 2026-12-04 la opción (b) del addendum
// «sueltas primero» (catalogo-30/analogica/DISENO-ADDENDUM-SUELTAS-PRIMERO.md §2.3-§3): el requisito
// declara el valor y a qué riel va la fija (`hacia`); el motor verifica que la fija esté y sea de esa
// pieza, NO su valor ni que la otra pata llegue de verdad al riel (la IR no tiene nodos de riel:
// deuda LDR-PULL-01).
//
// Todo con una pieza de PRUEBA (`divisor-de-prueba`, la forma de la LDR suelta) en un catálogo de
// prueba: este corte no agrega ninguna pieza al catálogo real. La LDR es el corte siguiente.
//
// QUÉ PROTEGE, y con qué se rompe cada cosa:
//   EVA  sin la fija hay un motivo bloqueante con el valor y el riel; con la fija, ninguno. No
//        depende de la placa. La admisión ya no la marca «sin evaluador» (el guard se prueba solo).
//   FIJ  la fija tiene que ser UNA, propia y con la otra pata libre: varias, puenteada, compartida
//        (con un LED o con otra pieza que la pide) y con la otra pata en otra cosa, cada una con su
//        causa. Y el LED que comparte su resistencia con la fija también se entera.
//   ADM  la admisión rechaza un requisito a medio declarar y un montaje que contradice la curva:
//        la fija a GND con una curva que baja, la otra pata al mismo riel, una pata de más.
//   TXT  los textos para el alumno de cada causa (PROPUESTOS).
//
// LO QUE NO PRUEBA, a propósito: el valor de la resistencia montada, que la otra pata vaya a GND en
// la protoboard, ni que la LDR esté montada al revés. Nada de eso lo ve el software.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { construirCatalogo, evaluarRequisito, TIPOS_DE_REQUISITO_CON_EVALUADOR } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { explicarMotivos } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))

const ESP32 = "esp32-devkit-v1"
const PIEZA = "divisor-de-prueba"
const PCT = (valor) => ({ valor, unidad: "porcentaje", magnitud: "porcentaje" })
const OHM = (valor) => ({ valor, unidad: "ohm", magnitud: "resistencia" })

/** La forma de la LDR suelta: una pata a VLOGICA, la otra a una entrada analógica, la fija a GND. */
const DIVISOR = Object.freeze({
  id: PIEZA,
  clase: "entrada",
  terminales: [
    { id: "alimentacion", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "VLOGICA" },
    { id: "senal", rol: "senal", electrica: "analogica", direccion: "entrada", requierePinSinSalida: true },
  ],
  capacidades: [
    {
      id: "luz",
      magnitud: "porcentaje",
      unidad: "porcentaje",
      rango: { min: PCT(0), max: PCT(100) },
      lectura: { terminal: "senal", mecanismo: "analogica", curva: { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(0) }, { escala: 1, valor: PCT(100) }] } },
    },
  ],
  requisitos: [{ tipo: "resistencia-pull", enTerminal: "senal", spec: { tipoComponente: "resistencia", valor: OHM(4700), hacia: "GND" } }],
  compatibilidades: { placas: [ESP32, "arduino-uno"] },
})

const conocimientoCon = (pieza = DIVISOR) =>
  crearConocimiento(construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: [...COMPONENTES_CATALOGO_MINIMO, pieza], placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex))
const K = conocimientoCon()

/** Proyecto real por las operaciones del Engine (ids y fecha fijos). `ops` puede no tener placa. */
function proyecto(ops, catalogo = K.catalogo) {
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-pull", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const pin = (componente, terminal, gpio) => ["AsignarPin", { componente, terminal, pin: gpio }]
const conectar = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]
/** Placa + el divisor (cmp-0) con la señal en GPIO35 + lo que siga. */
const base = (...resto) => [["SetPlaca", { placa: ESP32 }], agregar(PIEZA), pin("cmp-0", "senal", "GPIO35"), ...resto]

const motivos = (p) => validarProyecto(p, K.catalogo)
const delPull = (p) => motivos(p).filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos?.requisito === "resistencia-pull")
const listo = (p) => derivarReadiness(p, motivos(p)).listo
const textos = (p) => explicarMotivos(delPull(p), p, K.catalogo).map((m) => m.explicacion)
const DATOS_BASE = Object.freeze({ componente: PIEZA, requisito: "resistencia-pull", terminal: "senal", esperado: "resistencia", valor: OHM(4700), hacia: "GND" })

// ════════════════════════════════════════════════════════════════════════════════════
// El evaluador
// ════════════════════════════════════════════════════════════════════════════════════

test("EVA-1 sin la fija hay UN motivo bloqueante, con el valor y el riel que declara el requisito; con la fija, ninguno y el proyecto queda listo", () => {
  const sin = proyecto(base())
  const [m, ...otros] = delPull(sin)
  assert.deepEqual(otros, [])
  assert.deepEqual({ ...m }, { codigo: "REQUISITO_INSATISFECHO", categoria: "componente", severidad: "blocking", clasificacion: "representable", entidad: { tipo: "componente", id: "cmp-0" }, datos: DATOS_BASE })
  assert.equal(listo(sin), false)
  const con = proyecto(base(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal")))
  assert.deepEqual(motivos(con), [])
  assert.equal(listo(con), true)
  // La otra pata también sirve: la resistencia no tiene polaridad.
  assert.deepEqual(motivos(proyecto(base(agregar("resistencia"), conectar("cmp-0", "senal", "cmp-1", "b")))), [])
})

test("EVA-2 no depende de la placa: sin placa elegida la falta se dice igual (una resistencia de menos lee mal en cualquier placa)", () => {
  const sin = proyecto([agregar(PIEZA)])
  assert.deepEqual(delPull(sin).map((m) => m.datos), [DATOS_BASE])
  // La regla pura, sin la IR: sólo mira qué hay conectado al terminal.
  const pieza = K.tipoComponente(PIEZA)
  assert.deepEqual(evaluarRequisito(pieza, {}).map((m) => m.datos), [DATOS_BASE])
  assert.deepEqual(evaluarRequisito(pieza, { senal: ["resistencia"] }), [])
  assert.deepEqual(evaluarRequisito(pieza, { alimentacion: ["resistencia"] }).map((m) => m.datos.terminal), ["senal"], "en la otra pata no cuenta")
  assert.deepEqual(evaluarRequisito(pieza, { senal: ["led"] }).length, 1, "otra pieza no es la fija")
})

// El guard se prueba solo (CLAUDE.md): si el tipo sale del conjunto de evaluadores, la admisión
// tiene que volver a decir que nadie lo verifica.
test("EVA-3 el requisito tiene evaluador: la admisión ya no lo marca «no verificado» y el conjunto lo nombra", () => {
  assert.ok(TIPOS_DE_REQUISITO_CON_EVALUADOR.has("resistencia-pull"))
  const informe = admitirComponente(K, PIEZA)
  assert.equal(informe.flags.semantico, true, informe.problemas.join(" | "))
  assert.equal(informe.problemas.some((p) => p.includes("no tiene evaluador")), false, informe.problemas.join(" | "))
  assert.equal(informe.problemas.some((p) => p.includes("resistencia-pull")), false, informe.problemas.join(" | "))
})

// ════════════════════════════════════════════════════════════════════════════════════
// La fija tiene que ser propia
// ════════════════════════════════════════════════════════════════════════════════════

test("FIJ-1 dos resistencias en la señal: «varias», aunque las dos vayan bien (en un divisor, lo que está de más cambia lo que lee el pin)", () => {
  const p = proyecto(base(agregar("resistencia"), agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-2", "a", "cmp-0", "senal")))
  assert.deepEqual(delPull(p).map((m) => m.datos), [{ ...DATOS_BASE, causa: "varias", cantidad: 2 }])
  assert.equal(listo(p), false)
})

test("FIJ-2 la fija con las dos patas en la señal, o con las patas unidas entre sí: «puenteada»", () => {
  const dosPatas = proyecto(base(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "senal")))
  assert.deepEqual(delPull(dosPatas).map((m) => m.datos), [{ ...DATOS_BASE, causa: "puenteada", pieza: "cmp-1" }])
  const unidas = proyecto(base(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "a", "cmp-1", "b")))
  assert.deepEqual(delPull(unidas).map((m) => m.datos.causa), ["puenteada"])
  assert.equal(listo(unidas), false)
})

test("FIJ-3 una resistencia entre el ánodo de un LED y la señal del divisor no es de ninguno: «compartida» para los dos", () => {
  const p = proyecto(base(agregar("led"), agregar("resistencia"), pin("cmp-1", "anodo", "GPIO4"), conectar("cmp-2", "a", "cmp-1", "anodo"), conectar("cmp-2", "b", "cmp-0", "senal")))
  assert.deepEqual(delPull(p).map((m) => m.datos), [{ ...DATOS_BASE, causa: "compartida", pieza: "cmp-2", compartidaCon: "cmp-1" }])
  // El LED también: la «compartida» del LED ahora cuenta a quien la pide como fija.
  const delLed = motivos(p).filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos?.requisito === "resistencia-serie")
  assert.deepEqual(delLed.map((m) => [m.entidad.id, m.datos.causa, m.datos.compartidaCon]), [["cmp-1", "compartida", "cmp-0"]])
  assert.equal(listo(p), false)
})

test("FIJ-4 una resistencia entre las señales de dos divisores: «compartida» para cada uno, con el otro", () => {
  const p = proyecto(base(agregar(PIEZA), agregar("resistencia"), pin("cmp-1", "senal", "GPIO34"), conectar("cmp-2", "a", "cmp-0", "senal"), conectar("cmp-2", "b", "cmp-1", "senal")))
  assert.deepEqual(delPull(p).map((m) => [m.entidad.id, m.datos.causa, m.datos.compartidaCon]), [["cmp-0", "compartida", "cmp-1"], ["cmp-1", "compartida", "cmp-0"]])
})

test("FIJ-5 la otra pata de la fija en cualquier otra cosa: «otra-pata-conectada», también si es otra pata de la misma pieza (la fija quedaría hacia arriba)", () => {
  const conPulsador = proyecto(base(agregar("resistencia"), agregar("pulsador"), pin("cmp-2", "senal", "GPIO4"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-2", "senal")))
  assert.deepEqual(delPull(conPulsador).map((m) => m.datos), [{ ...DATOS_BASE, causa: "otra-pata-conectada", pieza: "cmp-1", conectadaA: "cmp-2", conectadaEn: "senal", enLaMismaPieza: false }])
  const aSuAlimentacion = proyecto(base(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "alimentacion")))
  assert.deepEqual(delPull(aSuAlimentacion).map((m) => [m.datos.causa, m.datos.conectadaA, m.datos.conectadaEn, m.datos.enLaMismaPieza]), [["otra-pata-conectada", "cmp-0", "alimentacion", true]])
  assert.equal(listo(aSuAlimentacion), false)
  // La MISMA pata de la fija en otra pieza más (no la otra pata): tampoco es sólo de este divisor.
  const mismaPata = proyecto(base(agregar("resistencia"), agregar("pulsador"), pin("cmp-2", "senal", "GPIO4"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "a", "cmp-2", "senal")))
  assert.deepEqual(delPull(mismaPata).map((m) => [m.datos.causa, m.datos.conectadaEn]), [["otra-pata-conectada", "senal"]])
})

test("FIJ-6 el LED de siempre no cambia: con su propia resistencia y un divisor sano al lado, ninguno de los dos tiene motivos", () => {
  const p = proyecto(base(agregar("resistencia"), agregar("led"), agregar("resistencia"), pin("cmp-2", "anodo", "GPIO4"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-3", "a", "cmp-2", "anodo")))
  assert.deepEqual(motivos(p), [])
  assert.equal(listo(p), true)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión: el requisito entero y coherente con la curva
// ════════════════════════════════════════════════════════════════════════════════════

test("ADM-1 la admisión rechaza un requisito «resistencia-pull» a medio declarar, de a una cosa por caso", () => {
  const conSpec = (spec) => ({ ...DIVISOR, requisitos: [{ ...DIVISOR.requisitos[0], spec }] })
  const { spec } = DIVISOR.requisitos[0]
  const rotos = {
    "sin tipo de pieza": [conSpec({ ...spec, tipoComponente: undefined }), /no dice con qué pieza se arma/],
    "sin valor": [conSpec({ ...spec, valor: undefined }), /no trae un valor en ohm válido/],
    "valor en otra unidad": [conSpec({ ...spec, valor: PCT(10) }), /no trae un valor en ohm válido/],
    "valor cero": [conSpec({ ...spec, valor: OHM(0) }), /no trae un valor en ohm válido/],
    "sin riel": [conSpec({ ...spec, hacia: undefined }), /no dice a qué riel va la fija \(hacia: "undefined"\)/],
    "riel de 5 V": [conSpec({ ...spec, hacia: "V5" }), /no dice a qué riel va la fija \(hacia: "V5"\)/],
  }
  for (const [nombre, [pieza, problema]] of Object.entries(rotos)) {
    const r = admitirComponente(conocimientoCon(pieza), PIEZA)
    assert.equal(r.flags.electrico, false, nombre)
    assert.ok(r.problemas.some((p) => problema.test(p)), `${nombre}: ${r.problemas.join(" | ")}`)
  }
})

test("ADM-2 el montaje se chequea contra la curva: la fija a GND con una curva que baja (o a VLOGICA con una que sube) no se admite; al revés, sí", () => {
  const informe = (pieza) => admitirComponente(conocimientoCon(pieza), PIEZA)
  const conCurva = (pieza, desde, hasta) => ({ ...pieza, capacidades: pieza.capacidades.map((k) => ({ ...k, lectura: { ...k.lectura, curva: { forma: "proporcional", puntos: [{ escala: 0, valor: PCT(desde) }, { escala: 1, valor: PCT(hasta) }] } } })) })
  const fijaArriba = (pieza) => ({
    ...pieza,
    terminales: pieza.terminales.map((t) => (t.id === "alimentacion" ? { ...t, rol: "tierra", destinoFijo: "GND" } : t)),
    requisitos: [{ ...pieza.requisitos[0], spec: { ...pieza.requisitos[0].spec, hacia: "VLOGICA" } }],
  })
  const problemas = (pieza) => informe(pieza).problemas.filter((p) => p.startsWith("semantico"))
  assert.deepEqual(problemas(DIVISOR), [], "control: fija a GND, curva que sube")
  assert.deepEqual(problemas(conCurva(DIVISOR, 100, 0)), ['semantico: capacidad "luz": la curva baja y la fija va a GND: con ese montaje tiene que subir'])
  // Los puntos al revés (escala 1 primero) siguen siendo la misma curva que sube: el sentido sale de la pendiente.
  assert.deepEqual(problemas({ ...DIVISOR, capacidades: DIVISOR.capacidades.map((k) => ({ ...k, lectura: { ...k.lectura, curva: { forma: "proporcional", puntos: [...k.lectura.curva.puntos].reverse() } } })) }), [])
  assert.deepEqual(problemas(conCurva(fijaArriba(DIVISOR), 100, 0)), [], "control: fija a VLOGICA, curva que baja")
  assert.deepEqual(problemas(fijaArriba(DIVISOR)), ['semantico: capacidad "luz": la curva sube y la fija va a VLOGICA: con ese montaje tiene que bajar'])
})

test("ADM-3 sin divisor no se admite: la otra pata al mismo riel que la fija, una pata de más, o el requisito en un terminal que no es una entrada analógica", () => {
  const problemas = (pieza) => admitirComponente(conocimientoCon(pieza), PIEZA).problemas.filter((p) => p.startsWith("semantico"))
  const mismoRiel = { ...DIVISOR, terminales: DIVISOR.terminales.map((t) => (t.id === "alimentacion" ? { ...t, rol: "tierra", destinoFijo: "GND" } : t)) }
  assert.deepEqual(problemas(mismoRiel), ['semantico: el requisito "resistencia-pull" pide la fija hacia GND y la pieza no tiene una sola pata más, al riel VLOGICA: no hay divisor'])
  const aCincoVolts = { ...DIVISOR, terminales: DIVISOR.terminales.map((t) => (t.id === "alimentacion" ? { ...t, destinoFijo: "V5" } : t)) }
  assert.match(problemas(aCincoVolts).join(" | "), /no hay divisor/)
  const tresPatas = { ...DIVISOR, terminales: [...DIVISOR.terminales, { id: "gnd", rol: "tierra", electrica: "riel-fijo", destinoFijo: "GND" }] }
  assert.match(problemas(tresPatas).join(" | "), /no hay divisor/)
  const digital = { ...DIVISOR, capacidades: [], terminales: DIVISOR.terminales.map((t) => (t.id === "senal" ? { ...t, electrica: "digital" } : t)) }
  assert.deepEqual(problemas(digital), ['semantico: el requisito "resistencia-pull" está en un terminal que no es una entrada analógica "senal"'])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Lo que lee el alumno (PROPUESTO)
// ════════════════════════════════════════════════════════════════════════════════════

test("TXT-1 cada causa tiene su texto, con el valor y el riel del requisito (PROPUESTOS, pendientes del dueño)", () => {
  // La pieza de prueba no tiene nombre en la pedagogía: se muestra su id. Con la LDR real, su nombre.
  assert.deepEqual(textos(proyecto(base())), [`${PIEZA} necesita una resistencia de 4,7 kΩ entre su señal y GND. Sin ella la lectura queda siempre arriba. Agregala y conectá una de sus patas a la señal.`])
  assert.deepEqual(textos(proyecto(base(agregar("resistencia"), agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-2", "a", "cmp-0", "senal")))), [`En la señal de ${PIEZA} hay 2 resistencias. Lleva una sola de 4,7 kΩ, entre la señal y GND.`])
  assert.deepEqual(textos(proyecto(base(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "senal")))), [`La resistencia de ${PIEZA} tiene las dos patas en el mismo lugar: así no arma el divisor. Una pata va a la señal y la otra a GND.`])
  assert.deepEqual(textos(proyecto(base(agregar("led"), agregar("resistencia"), pin("cmp-1", "anodo", "GPIO4"), conectar("cmp-2", "a", "cmp-1", "anodo"), conectar("cmp-2", "b", "cmp-0", "senal")))), [
    `La resistencia conectada a la señal de ${PIEZA} también está conectada a LED, que necesita la suya. Cada pieza lleva su propia resistencia: la de ${PIEZA} va sólo entre su señal y GND.`,
  ])
  assert.deepEqual(textos(proyecto(base(agregar("resistencia"), agregar("pulsador"), pin("cmp-2", "senal", "GPIO4"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-2", "senal")))), [
    `La otra pata de la resistencia de ${PIEZA} está conectada a Pulsador. Esa pata va a GND y a nada más: si no, el divisor no se arma y la lectura no sirve.`,
  ])
  assert.deepEqual(textos(proyecto(base(agregar("resistencia"), conectar("cmp-1", "a", "cmp-0", "senal"), conectar("cmp-1", "b", "cmp-0", "alimentacion")))), [
    `La otra pata de la resistencia de ${PIEZA} está conectada a otra pata de ${PIEZA}. Esa pata va a GND y a nada más: si no, el divisor no se arma y la lectura no sirve.`,
  ])
})
