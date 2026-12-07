// Llave con transistor — corte L3: los requisitos `llave-transistor` y `diodo-de-rueda-libre`, con su
// evaluador, y las reglas de admisión que los acompañan.
//
// QUÉ ESTABA MAL: con el transistor y el diodo en el catálogo (L2), nada decía que una carga los
// necesita ni comprobaba cómo están unidos. Un proyecto con el buzzer directo al pin, sin resistencia
// de base o con el diodo al revés hubiera quedado «listo»: un OK falso, que es peor que un error.
//
// QUÉ CAMBIÓ (DISENO-LLAVE-TRANSISTOR.md §1.4 y §2.2, decisiones del dueño del 2026-12-05):
// - Dos tipos de requisito con evaluador. `resolverLlavePorTerminal` (validar-tecnico.ts) junta quién
//   toca cada pata alrededor de la pata de control de la carga, sin decidir; `evaluarRequisito`
//   (catalogo.ts) decide la causa, puro. Las patas se buscan por ROL, nunca por id de pieza.
// - Alcanza con UNA llave sana y con UN diodo sano (mismo criterio que `resistencia-serie`).
//   CAMBIADO por el fix de la topología estricta (revisión del 2026-12-05): ya no alcanza, la llave
//   tiene que ser EXACTA (un transistor, un diodo, una resistencia, nada más). Ver REQ-7, DIO-1 y
//   `llave-topologia-estricta.test.mjs`.
// - Todo motivo es REQUISITO_INSATISFECHO, bloqueante y representable, con `requisito` + `causa`.
// - Textos PROPUESTOS para el alumno, sin aprobar.
// - Admisión: reglas 1 (transistor de tres patas por rol con emisor a GND, pieza y valor de base en
//   ohm), 2 (diodo con ánodo y cátodo; cátodo fijo al riel de la alimentación de la carga) y 3
//   (`nivelActivo` ⇔ llave con escritura por nivel que enciende en alto).
//
// La carga es de PRUEBA (`carga-con-llave`, en un catálogo armado acá): ninguna pieza real del
// catálogo pide llave todavía (eso es L5, el buzzer). El hash del catálogo no cambia en este corte.
//
// Mutaciones que este archivo atrapa (31, cada una rota y restaurada; la lista está en el commit del
// corte): cada rama de causa, el orden de los chequeos, «alcanza con una sana» (transistor, resistencia
// y diodo), el contexto ausente, el contador de transistores, el segundo salto del vecindario, el
// `pide` de las patas vecinas, las tres reglas de admisión y los textos. Una quedó verde la primera
// vez (n10: «devolver la primera resistencia mala») y se agregó el caso que la ve, en REQ-7.
//
// LO QUE NO PRUEBA: el valor de la resistencia (330 Ω viaja para el texto, el motor no lo comprueba,
// igual que los 220 Ω del LED: deuda LLAVE-RBASE-VALOR-01); cómo está pinchado en la mesa; el dibujo
// (L4); un programa (L5).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { construirCatalogo, evaluarRequisito, TIPOS_DE_REQUISITO_CON_EVALUADOR } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { crearProyecto, cargarProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { explicacionDeMotivo } = await import(join(REPO, "opencode/vista-fisica/explicaciones-motivos.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const CARGA = "carga-con-llave"
const OHM_330 = { valor: 330, unidad: "ohm", magnitud: "resistencia" }
const LLAVE = { tipo: "llave-transistor", enTerminal: "llave", spec: { tipoComponente: "transistor-pn2222a", resistenciaDeBase: { tipoComponente: "resistencia", valor: OHM_330 } } }
const DIODO = { tipo: "diodo-de-rueda-libre", enTerminal: "llave", spec: { tipoComponente: "diodo-1n4007" } }

/** Carga de prueba: 5 V en `positivo`, se prende con `llave` en ALTO a través de una llave NPN. */
const cargaDePrueba = (cambios = {}) => ({
  id: CARGA,
  clase: "actuador",
  terminales: [
    { id: "positivo", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5" },
    { id: "llave", rol: "senal", electrica: "digital", direccion: "salida", nivelActivo: "alto" },
  ],
  capacidades: [],
  requisitos: [LLAVE, DIODO],
  acciones: ["encender", "apagar"],
  escritura: { terminal: "llave", mecanismo: "nivel", nivelDe: { encender: "alto", apagar: "bajo" } },
  compatibilidades: { placas: [ESP32] },
  ...cambios,
})
const catalogoCon = (...piezas) =>
  construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: [...COMPONENTES_CATALOGO_MINIMO, ...piezas], placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex)
const KC = crearConocimiento(catalogoCon(cargaDePrueba()))

function proyecto(opsEnOrdenDeLectura) {
  // Los ids de pieza salen de un contador que también avanza con cada conexión: para que cmp-4 sea la
  // primera pieza agregada después de las cuatro de base, todas las piezas se agregan antes de unir.
  const esPieza = (op) => op[0] === "SetPlaca" || op[0] === "AgregarComponente"
  const ops = [...opsEnOrdenDeLectura.filter(esPieza), ...opsEnOrdenDeLectura.filter((op) => !esPieza(op))]
  let p = crearProyecto({ catalogoVersion: KC.catalogo.version, catalogoHash: KC.catalogo.hash, generadorId: () => "proyecto-llave-requisito", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, KC.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const unir = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]

// cmp-0 carga, cmp-1 transistor, cmp-2 resistencia de base, cmp-3 diodo. Lo que se agregue va de cmp-4 en adelante.
const PIEZAS = [
  ["SetPlaca", { placa: ESP32 }],
  ["AgregarComponente", { tipo: CARGA }],
  ["AgregarComponente", { tipo: "transistor-pn2222a" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ["AgregarComponente", { tipo: "diodo-1n4007" }],
  ["AsignarPin", { componente: "cmp-0", terminal: "llave", pin: "GPIO25" }],
]
const COLECTOR = unir("cmp-0", "llave", "cmp-1", "colector")
const BASE = unir("cmp-1", "base", "cmp-2", "a")
const ANODO = unir("cmp-0", "llave", "cmp-3", "anodo")
const SANA = [...PIEZAS, COLECTOR, BASE, ANODO]
const agregar = (tipo) => ["AgregarComponente", { tipo }]

const motivos = (p) => validarProyecto(p, KC.catalogo)
/** Los REQUISITO_INSATISFECHO de la carga cmp-0, como [requisito, datos sin lo fijo]. */
const delRequisito = (p, entidad = "cmp-0") =>
  motivos(p)
    .filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.entidad?.id === entidad)
    .map((m) => {
      assert.equal(m.severidad, "blocking")
      assert.equal(m.clasificacion, "representable")
      assert.equal(m.categoria, "componente")
      // H10 (2026-12-06): `falta`/`sobra`/`sobraUnoDe` (qué cable arreglar) se sacan acá: este archivo
      // mira la CAUSA; el cable de cada causa lo mira `llave-resistencia-simetrica.test.mjs`.
      const { componente, requisito, terminal, esperado, resistenciaDeBase, valor, falta, sobra, sobraUnoDe, ...resto } = m.datos
      for (const lista of [falta, sobra, sobraUnoDe]) assert.ok(Array.isArray(lista), "falta/sobra/sobraUnoDe van siempre, aunque vacías")
      assert.equal(componente, CARGA)
      assert.equal(terminal, "llave")
      assert.equal(esperado, requisito === "llave-transistor" ? "transistor-pn2222a" : "diodo-1n4007")
      if (requisito === "llave-transistor") assert.deepEqual([resistenciaDeBase, valor], ["resistencia", OHM_330])
      return [requisito, resto]
    })

// ════════════════════════════════════════════════════════════════════════════════════
// La llave sana
// ════════════════════════════════════════════════════════════════════════════════════

test("REQ-0 la llave armada como en el diseño (carga→colector, base→resistencia con la otra pata libre, ánodo en la carga) no da ningún motivo bloqueante, y persistible ⇒ recargable", () => {
  const p = proyecto(SANA)
  assert.deepEqual(delRequisito(p), [])
  assert.deepEqual(motivos(p).filter((m) => m.severidad === "blocking"), [])
  // Control: los dos tipos de requisito tienen evaluador (la admisión no los da por «sin evaluador»).
  assert.ok(TIPOS_DE_REQUISITO_CON_EVALUADOR.has("llave-transistor"))
  assert.ok(TIPOS_DE_REQUISITO_CON_EVALUADOR.has("diodo-de-rueda-libre"))
  const r = cargarProyecto(JSON.parse(JSON.stringify(p)))
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.deepEqual(JSON.parse(JSON.stringify(r.proyecto)), JSON.parse(JSON.stringify(p)))
})

test("REQ-1 sin-llave: la carga directo al pin, sin transistor; con un transistor suelto en el proyecto, el motivo lo cuenta", () => {
  // Sin transistor ni resistencia: el diodo pasa a ser cmp-1.
  const directo = proyecto([["SetPlaca", { placa: ESP32 }], agregar(CARGA), agregar("diodo-1n4007"), ["AsignarPin", { componente: "cmp-0", terminal: "llave", pin: "GPIO25" }], unir("cmp-0", "llave", "cmp-1", "anodo")])
  assert.deepEqual(delRequisito(directo), [["llave-transistor", { causa: "sin-llave", transistoresEnProyecto: 0 }]])
  assert.equal(derivarReadiness(directo, motivos(directo)).listo, false)
  const suelto = proyecto([...PIEZAS, BASE, ANODO])
  assert.deepEqual(delRequisito(suelto), [["llave-transistor", { causa: "sin-llave", transistoresEnProyecto: 1 }]])
})

test("REQ-2 pata-equivocada: la carga en la base o en el emisor del transistor", () => {
  for (const rol of ["base", "emisor"]) {
    const p = proyecto([...PIEZAS, unir("cmp-0", "llave", "cmp-1", rol), ...(rol === "base" ? [] : [BASE]), ANODO])
    assert.deepEqual(delRequisito(p), [["llave-transistor", { causa: "pata-equivocada", pieza: "cmp-1", rol }]], rol)
  }
  // También si llega por el colector Y por otra pata: el colector solo no alcanza.
  const doble = proyecto([...SANA, unir("cmp-0", "llave", "cmp-1", "emisor")])
  assert.deepEqual(delRequisito(doble), [["llave-transistor", { causa: "pata-equivocada", pieza: "cmp-1", rol: "emisor" }]])
})

test("REQ-3 compartida / colector-con-otra-conexion: el colector va sólo a ESTA carga", () => {
  const dosCargas = proyecto([...SANA, agregar(CARGA), unir("cmp-4", "llave", "cmp-1", "colector")])
  assert.deepEqual(delRequisito(dosCargas), [["llave-transistor", { causa: "compartida", pieza: "cmp-1", compartidaCon: "cmp-4" }]])
  // La otra carga ve lo mismo desde su lado (más su diodo, que no tiene).
  assert.deepEqual(delRequisito(dosCargas, "cmp-4"), [
    ["llave-transistor", { causa: "compartida", pieza: "cmp-1", compartidaCon: "cmp-0" }],
    ["diodo-de-rueda-libre", { causa: "sin-diodo" }],
  ])
  const otraCosa = proyecto([...SANA, agregar("resistencia"), unir("cmp-1", "colector", "cmp-4", "a")])
  assert.deepEqual(delRequisito(otraCosa), [["llave-transistor", { causa: "colector-con-otra-conexion", pieza: "cmp-1" }]])
})

test("REQ-4 emisor-con-otra-conexion: el emisor ya va a GND por dato; cualquier conexión más lo saca de la llave", () => {
  const p = proyecto([...SANA, agregar("resistencia"), unir("cmp-1", "emisor", "cmp-4", "a")])
  assert.deepEqual(delRequisito(p), [["llave-transistor", { causa: "emisor-con-otra-conexion", pieza: "cmp-1" }]])
})

test("REQ-5 sin-resistencia-de-base y base-con-otra-conexion", () => {
  const sinR = proyecto([...PIEZAS, COLECTOR, ANODO])
  assert.deepEqual(delRequisito(sinR), [["llave-transistor", { causa: "sin-resistencia-de-base", pieza: "cmp-1" }]])
  // La base a otra cosa que no es una resistencia (un diodo): sigue sin resistencia de base.
  const aOtra = proyecto([...PIEZAS, COLECTOR, ANODO, agregar("diodo-1n4007"), unir("cmp-1", "base", "cmp-4", "anodo")])
  assert.deepEqual(delRequisito(aOtra), [["llave-transistor", { causa: "sin-resistencia-de-base", pieza: "cmp-1" }]])
  // La resistencia está, y además la base toca otra cosa.
  const ademas = proyecto([...SANA, agregar("diodo-1n4007"), unir("cmp-1", "base", "cmp-4", "anodo")])
  assert.deepEqual(delRequisito(ademas), [["llave-transistor", { causa: "base-con-otra-conexion", pieza: "cmp-1" }]])
  // La pata de la resistencia que está en la base toca otra cosa: es el mismo punto que la base.
  const porLaPata = proyecto([...SANA, agregar("diodo-1n4007"), unir("cmp-2", "a", "cmp-4", "anodo")])
  assert.deepEqual(delRequisito(porLaPata), [["llave-transistor", { causa: "base-con-otra-conexion", pieza: "cmp-1" }]])
})

test("REQ-6 resistencia de base puenteada, con la otra pata ocupada, o compartida con otro transistor", () => {
  const puenteada = proyecto([...SANA, unir("cmp-1", "base", "cmp-2", "b")])
  assert.deepEqual(delRequisito(puenteada), [["llave-transistor", { causa: "resistencia-de-base-puenteada", pieza: "cmp-1", resistencia: "cmp-2" }]])
  const consigoMisma = proyecto([...SANA, unir("cmp-2", "a", "cmp-2", "b")])
  assert.deepEqual(delRequisito(consigoMisma), [["llave-transistor", { causa: "resistencia-de-base-puenteada", pieza: "cmp-1", resistencia: "cmp-2" }]])
  const ocupada = proyecto([...SANA, agregar("diodo-1n4007"), unir("cmp-2", "b", "cmp-4", "anodo")])
  assert.deepEqual(delRequisito(ocupada), [["llave-transistor", { causa: "resistencia-de-base-sin-pata-libre", pieza: "cmp-1", resistencia: "cmp-2" }]])
  const otroTransistor = proyecto([...SANA, agregar("transistor-pn2222a"), unir("cmp-2", "b", "cmp-4", "base")])
  assert.deepEqual(delRequisito(otroTransistor), [["llave-transistor", { causa: "resistencia-de-base-compartida", pieza: "cmp-1", resistencia: "cmp-2" }]])
  const mismaPata = proyecto([...SANA, agregar("transistor-pn2222a"), unir("cmp-2", "a", "cmp-4", "base")])
  assert.deepEqual(delRequisito(mismaPata), [["llave-transistor", { causa: "resistencia-de-base-compartida", pieza: "cmp-1", resistencia: "cmp-2" }]])
})

// REESCRITO a propósito (fix de la topología estricta, revisión del 2026-12-05). Decía «alcanza con UNA
// llave sana» y daba por buenos, LISTOS, dos transistores en la carga y dos resistencias en la base. Era
// el defecto: la pieza de más no se mira y puede ir a cualquier lado (otro pin, 5 V), y la vista, que no
// sabe cuál dibujar, no ponía el cable del pin. Los mismos armados, con el orden de unión invertido
// (lo que agregó la mutación n10 del corte L3), ahora tienen que quedar marcados.
test("REQ-7 la llave es EXACTA: un transistor de más en la carga o una resistencia de más en la base la marcan, se una primero o después", () => {
  // cmp-4: un segundo transistor en la carga, sin resistencia de base. El primero (cmp-1) está sano.
  const PATA = [["llave-transistor", { causa: "pata-de-control-con-otra-conexion" }]]
  const unaSana = proyecto([...PIEZAS, unir("cmp-0", "llave", "cmp-1", "colector"), BASE, ANODO, agregar("transistor-pn2222a"), unir("cmp-0", "llave", "cmp-4", "colector")])
  assert.deepEqual(delRequisito(unaSana), PATA)
  const despues = proyecto([...PIEZAS, agregar("transistor-pn2222a"), unir("cmp-0", "llave", "cmp-4", "colector"), COLECTOR, BASE, ANODO])
  assert.deepEqual(delRequisito(despues), PATA)
  // Un transistor por el colector y otro por la base: la pata equivocada, que es más clara que «sobra algo».
  const otroPorLaBase = proyecto([...PIEZAS, COLECTOR, ANODO, agregar("transistor-pn2222a"), unir("cmp-0", "llave", "cmp-4", "base")])
  assert.deepEqual(delRequisito(otroPorLaBase), [["llave-transistor", { causa: "pata-equivocada", pieza: "cmp-4", rol: "base" }]])
  // Dos resistencias en la base, aunque una tenga la otra pata libre.
  const BASE_DE_MAS = [["llave-transistor", { causa: "base-con-otra-conexion", pieza: "cmp-1" }]]
  const dosR = proyecto([...SANA, agregar("resistencia"), agregar("diodo-1n4007"), unir("cmp-1", "base", "cmp-4", "a"), unir("cmp-4", "b", "cmp-5", "anodo")])
  assert.deepEqual(delRequisito(dosR), BASE_DE_MAS)
  const malaPrimero = proyecto([...PIEZAS, agregar("resistencia"), agregar("diodo-1n4007"), unir("cmp-1", "base", "cmp-4", "a"), unir("cmp-4", "b", "cmp-5", "anodo"), COLECTOR, BASE, ANODO])
  assert.deepEqual(delRequisito(malaPrimero), BASE_DE_MAS)
})

test("REQ-8 el orden de las causas es el de arreglarlo: con todo mal, primero la pata equivocada", () => {
  const p = proyecto([...PIEZAS, unir("cmp-0", "llave", "cmp-1", "base"), agregar("resistencia"), unir("cmp-1", "emisor", "cmp-4", "a"), ANODO])
  assert.deepEqual(delRequisito(p), [["llave-transistor", { causa: "pata-equivocada", pieza: "cmp-1", rol: "base" }]])
  const sinPata = proyecto([...PIEZAS, COLECTOR, agregar("resistencia"), unir("cmp-1", "emisor", "cmp-4", "a"), ANODO])
  assert.deepEqual(delRequisito(sinPata), [["llave-transistor", { causa: "emisor-con-otra-conexion", pieza: "cmp-1" }]], "el emisor va antes que la base")
})

// ════════════════════════════════════════════════════════════════════════════════════
// El diodo
// ════════════════════════════════════════════════════════════════════════════════════

test("DIO-1 sin-diodo, al-reves (llega a la carga por el cátodo), diodo-con-otra-conexion y compartido", () => {
  const sinDiodo = proyecto([...PIEZAS, COLECTOR, BASE])
  assert.deepEqual(delRequisito(sinDiodo), [["diodo-de-rueda-libre", { causa: "sin-diodo" }]])
  const alReves = proyecto([...PIEZAS, COLECTOR, BASE, unir("cmp-0", "llave", "cmp-3", "catodo")])
  assert.deepEqual(delRequisito(alReves), [["diodo-de-rueda-libre", { causa: "al-reves", pieza: "cmp-3" }]])
  const porLasDos = proyecto([...SANA, unir("cmp-0", "llave", "cmp-3", "catodo")])
  assert.deepEqual(delRequisito(porLasDos), [["diodo-de-rueda-libre", { causa: "al-reves", pieza: "cmp-3" }]])
  const catodoOcupado = proyecto([...SANA, agregar("resistencia"), unir("cmp-3", "catodo", "cmp-4", "a")])
  assert.deepEqual(delRequisito(catodoOcupado), [["diodo-de-rueda-libre", { causa: "diodo-con-otra-conexion", pieza: "cmp-3" }]])
  const anodoAOtra = proyecto([...SANA, agregar("resistencia"), unir("cmp-3", "anodo", "cmp-4", "a")])
  assert.deepEqual(delRequisito(anodoAOtra), [["diodo-de-rueda-libre", { causa: "diodo-con-otra-conexion", pieza: "cmp-3" }]])
  const compartido = proyecto([...SANA, agregar(CARGA), unir("cmp-4", "llave", "cmp-3", "anodo")])
  assert.deepEqual(delRequisito(compartido).filter(([r]) => r === "diodo-de-rueda-libre"), [["diodo-de-rueda-libre", { causa: "compartida", pieza: "cmp-3", compartidaCon: "cmp-4" }]])
  // REESCRITO a propósito (fix de la topología estricta, revisión del 2026-12-05): decía «alcanza con un
  // diodo sano». Un segundo diodo en la carga ya no es la llave del texto firmado (UN diodo, con el
  // ánodo en la pata −): se marca, se haya unido primero o después del sano.
  const PATA = [["diodo-de-rueda-libre", { causa: "pata-de-control-con-otra-conexion" }]]
  const dos = proyecto([...SANA, agregar("diodo-1n4007"), agregar("resistencia"), unir("cmp-0", "llave", "cmp-4", "anodo"), unir("cmp-4", "catodo", "cmp-5", "a")])
  assert.deepEqual(delRequisito(dos), PATA)
  const maloPrimero = proyecto([...PIEZAS, agregar("diodo-1n4007"), agregar("resistencia"), unir("cmp-0", "llave", "cmp-4", "anodo"), unir("cmp-4", "catodo", "cmp-5", "a"), COLECTOR, BASE, ANODO])
  assert.deepEqual(delRequisito(maloPrimero), PATA)
  // Y el corto: el sano está, y otro llega a la carga por el cátodo (fijo a 5 V).
  const otroAlReves = proyecto([...SANA, agregar("diodo-1n4007"), unir("cmp-0", "llave", "cmp-4", "catodo")])
  assert.deepEqual(delRequisito(otroAlReves), [["diodo-de-rueda-libre", { causa: "al-reves", pieza: "cmp-4" }]])
})

// ════════════════════════════════════════════════════════════════════════════════════
// La regla pura y el contexto
// ════════════════════════════════════════════════════════════════════════════════════

test("PURO-1 sin el vecindario en el contexto, el evaluador no da por sana ninguna llave (nunca un OK falso por omisión)", () => {
  const carga = KC.catalogo.obtenerComponente(CARGA)
  assert.deepEqual(
    evaluarRequisito(carga, {}, {}).map((m) => [m.datos.requisito, m.datos.causa]),
    [["llave-transistor", "sin-llave"], ["diodo-de-rueda-libre", "sin-diodo"]],
  )
  // Una pieza sin estos requisitos no recibe nada nuevo.
  assert.deepEqual(evaluarRequisito(KC.catalogo.obtenerComponente("pulsador"), {}, {}), [])
})

// REESCRITO a propósito (L5, 2026-12-05): decía «ninguna pieza real pide llave todavía». Desde L5 la
// pide el buzzer activo, con los mismos dos requisitos que la carga de prueba de este archivo.
// REESCRITO OTRA VEZ (ventilador, L6, 2026-12-05): decía «la única pieza real que pide llave es el
// buzzer». Desde L6 la pide también el ventilador, con los mismos dos requisitos. Se fija la lista exacta.
test("PURO-2 el catálogo real es el fijado, y las piezas reales que piden llave son el buzzer activo y el ventilador, cada una con los mismos requisitos que la carga de prueba", () => {
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  const conLlave = K.catalogo.componentes.filter((c) => c.requisitos.some((r) => r.tipo === "llave-transistor" || r.tipo === "diodo-de-rueda-libre"))
  assert.deepEqual(conLlave.map((c) => c.id), ["buzzer-activo-5v", "ventilador-5v"])
  for (const c of conLlave) assert.deepEqual(JSON.parse(JSON.stringify(c.requisitos)), JSON.parse(JSON.stringify([LLAVE, DIODO])), c.id)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Textos para el alumno (PROPUESTOS)
// ════════════════════════════════════════════════════════════════════════════════════

test("TXT-1 cada causa tiene su texto PROPUESTO, armado sólo con los datos del motivo; una causa desconocida no inventa nada", () => {
  const nombres = (id) => ({ [CARGA]: "Buzzer", "cmp-4": "Ventilador" })[id] ?? id
  const texto = (requisito, resto) => explicacionDeMotivo("REQUISITO_INSATISFECHO", { componente: CARGA, requisito, terminal: "llave", esperado: "x", valor: OHM_330, ...resto }, nombres)
  const L = "llave-transistor"
  const D = "diodo-de-rueda-libre"
  const esperado = [
    [L, { causa: "sin-llave", transistoresEnProyecto: 0 }, "El Buzzer no puede ir directo al pin: pide más corriente de la que da la placa. Va con una llave de transistor: la pata − del Buzzer al colector, el emisor a GND, y el pin a la base a través de una resistencia de 330 Ω."],
    [L, { causa: "sin-llave", transistoresEnProyecto: 1 }, "Hay un transistor en el proyecto, pero la pata − del Buzzer no está unida a su colector."],
    [L, { causa: "pata-equivocada", rol: "base" }, "La pata − del Buzzer está unida a la base del transistor. Tiene que ir al colector."],
    [L, { causa: "pata-equivocada", rol: "emisor" }, "La pata − del Buzzer está unida al emisor del transistor. Tiene que ir al colector."],
    [L, { causa: "compartida", compartidaCon: "cmp-4" }, "El Buzzer comparte el transistor con Ventilador. Cada carga lleva su propia llave."],
    [L, { causa: "colector-con-otra-conexion" }, "El colector del transistor del Buzzer va sólo a la pata − del Buzzer, y a nada más."],
    [L, { causa: "sin-resistencia-de-base" }, "Falta la resistencia entre el pin y la base del transistor. Sin ella el pin entrega más corriente de la que aguanta y se puede dañar. Poné una de 330 Ω."],
    [L, { causa: "base-con-otra-conexion" }, "La base del transistor del Buzzer está unida a algo más que su resistencia. La base va sólo a la resistencia, y la resistencia al pin."],
    [L, { causa: "resistencia-de-base-compartida" }, "La resistencia de la base del Buzzer la comparte con otra pieza. Una pata va a la base y la otra al pin, y a nada más."],
    [L, { causa: "resistencia-de-base-puenteada" }, "La resistencia de la base del Buzzer tiene las dos patas en el mismo lugar. Una pata va a la base y la otra al pin, y a nada más."],
    [L, { causa: "resistencia-de-base-sin-pata-libre" }, "La resistencia de la base del Buzzer tiene la otra pata ocupada. Una pata va a la base y la otra al pin, y a nada más."],
    [L, { causa: "emisor-con-otra-conexion" }, "El emisor del transistor va sólo a GND. Así como está, la corriente del Buzzer no pasa por la llave."],
    [D, { causa: "sin-diodo" }, "Al Buzzer le falta el diodo entre sus dos patas. Cada vez que se apaga, su bobina devuelve un golpe de tensión, y sin el diodo ese golpe puede quemar el transistor. Poné el diodo con la raya del lado de los 5 V."],
    [D, { causa: "al-reves" }, "El diodo del Buzzer está al revés. La raya tiene que quedar del lado de los 5 V. Así como está, cuando se prende, la corriente pasa por el diodo y puede quemar el transistor."],
    [D, { causa: "diodo-con-otra-conexion" }, "El diodo del Buzzer va con el ánodo a la pata − del Buzzer y con la raya a 5 V, y a nada más."],
    [D, { causa: "compartida", compartidaCon: "cmp-4" }, "El Buzzer comparte el diodo con Ventilador. Cada carga lleva el suyo."],
  ]
  for (const [requisito, resto, frase] of esperado) assert.equal(texto(requisito, resto), frase, `${requisito}/${resto.causa}`)
  // Sin el valor, no se inventa uno.
  assert.equal(
    explicacionDeMotivo("REQUISITO_INSATISFECHO", { componente: CARGA, requisito: L, causa: "sin-resistencia-de-base" }, nombres),
    "Falta la resistencia entre el pin y la base del transistor. Sin ella el pin entrega más corriente de la que aguanta y se puede dañar.",
  )
  assert.equal(texto(L, { causa: "inventada" }), null)
  assert.equal(texto(L, { causa: "pata-equivocada" }), null, "sin el rol no hay frase")
  // La «compartida» de la resistencia en serie del LED (NUC-03) no cambió.
  assert.equal(
    explicacionDeMotivo("REQUISITO_INSATISFECHO", { componente: "led", requisito: "resistencia-serie", terminal: "anodo", esperado: "resistencia", causa: "compartida", compartidaCon: "cmp-4" }, (x) => ({ led: "LED", "cmp-4": "LED 2" })[x] ?? x),
    "Al LED le falta su propia resistencia: la que tiene conectada la comparte con otra pieza (LED 2). Cada una lleva la suya.",
  )
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión
// ════════════════════════════════════════════════════════════════════════════════════

const electricos = (pieza) => admitirComponente(crearConocimiento(catalogoCon(pieza)), CARGA).problemas.filter((x) => x.startsWith("electrico:") && !x.includes("revisión eléctrica humana"))

test("ADM-0 la carga de prueba bien declarada no tiene problemas eléctricos propios (sólo le falta la revisión humana)", () => {
  assert.deepEqual(electricos(cargaDePrueba()), [])
  // Lo demás que le falta es de una pieza de prueba (dibujo y nombres), no de la llave.
  const informe = admitirComponente(KC, CARGA)
  assert.deepEqual(informe.problemas.filter((x) => x.startsWith("electrico:")), ["electrico: sin revisión eléctrica humana"])
  assert.equal(informe.flags.semantico, true)
})

test("ADM-1 regla 1: la llave pide un transistor de tres patas por rol con el emisor a GND, y una pieza de base con valor en ohm", () => {
  const conLlave = (spec) => cargaDePrueba({ requisitos: [{ ...LLAVE, spec }, DIODO] })
  assert.deepEqual(electricos(conLlave({ ...LLAVE.spec, tipoComponente: "diodo-1n4007" })), [
    'electrico: el requisito "llave-transistor" pide una pieza sin exactamente una pata con rol "base"',
    'electrico: el requisito "llave-transistor" pide una pieza sin exactamente una pata con rol "colector"',
    'electrico: el requisito "llave-transistor" pide una pieza sin exactamente una pata con rol "emisor"',
  ])
  assert.deepEqual(electricos(conLlave({ ...LLAVE.spec, tipoComponente: "no-existe" })), ['electrico: el requisito "llave-transistor" no dice con qué pieza del catálogo se arma (tipoComponente)'])
  assert.deepEqual(electricos(conLlave({ tipoComponente: "transistor-pn2222a" })), [
    'electrico: el requisito "llave-transistor" no dice con qué pieza del catálogo va la base al pin',
    'electrico: el requisito "llave-transistor" no trae un valor en ohm válido para la pieza de la base',
  ])
  assert.deepEqual(electricos(conLlave({ ...LLAVE.spec, resistenciaDeBase: { tipoComponente: "resistencia", valor: { valor: 5, unidad: "volt", magnitud: "tension" } } })), [
    'electrico: el requisito "llave-transistor" no trae un valor en ohm válido para la pieza de la base',
  ])
  // Un transistor cuyo emisor no va a GND por dato no sirve para la llave.
  const sinGnd = { ...K.tipoComponente("transistor-pn2222a"), id: "transistor-sin-gnd", terminales: K.tipoComponente("transistor-pn2222a").terminales.map((t) => (t.rol === "emisor" ? { ...t, destinoFijo: undefined } : t)) }
  const informe = admitirComponente(crearConocimiento(catalogoCon(conLlave({ ...LLAVE.spec, tipoComponente: "transistor-sin-gnd" }), sinGnd)), CARGA)
  assert.ok(informe.problemas.includes('electrico: el requisito "llave-transistor" pide una pieza cuyo emisor no va fijo a GND'), JSON.stringify(informe.problemas))
})

test("ADM-2 regla 2: el diodo pide ánodo y cátodo, y su cátodo fijo tiene que ir al riel de la alimentación de la carga", () => {
  const conDiodo = (spec, cambios = {}) => cargaDePrueba({ requisitos: [LLAVE, { ...DIODO, spec }], ...cambios })
  assert.deepEqual(electricos(conDiodo({ tipoComponente: "transistor-pn2222a" })), ['electrico: el requisito "diodo-de-rueda-libre" pide una pieza sin exactamente un ánodo y un cátodo'])
  assert.deepEqual(electricos(conDiodo({})), ['electrico: el requisito "diodo-de-rueda-libre" no dice con qué pieza del catálogo se arma (tipoComponente)'])
  // La carga alimentada de 3,3 V con el diodo a 5 V: el diodo no cerraría sobre la carga.
  const a3v3 = conDiodo(DIODO.spec, { terminales: cargaDePrueba().terminales.map((t) => (t.id === "positivo" ? { ...t, destinoFijo: "V3" } : t)) })
  assert.deepEqual(electricos(a3v3), ['electrico: el requisito "diodo-de-rueda-libre" pide un diodo con el cátodo fijo a un riel que no es el de la alimentación de la carga'])
})

test("ADM-3 regla 3: nivelActivo sin llave, llave sin nivelActivo alto, o llave que enciende en bajo: la polaridad no puede contradecir a la llave", () => {
  const sinLlave = cargaDePrueba({ requisitos: [DIODO] })
  assert.deepEqual(electricos(sinLlave), ['electrico: el terminal "llave" declara nivelActivo y ningún requisito "llave-transistor" lo protege'])
  const REGLA = 'electrico: el terminal "llave" pide "llave-transistor" y no declara nivelActivo "alto" con escritura por nivel que encienda en alto'
  const sinNivel = cargaDePrueba({ terminales: cargaDePrueba().terminales.map((t) => (t.id === "llave" ? { ...t, nivelActivo: undefined } : t)) })
  assert.deepEqual(electricos(sinNivel), [REGLA])
  const alReves = cargaDePrueba({ escritura: { terminal: "llave", mecanismo: "nivel", nivelDe: { encender: "bajo", apagar: "alto" } } })
  assert.deepEqual(electricos(alReves), [REGLA])
  const sinEscritura = cargaDePrueba({ escritura: undefined })
  assert.deepEqual(electricos(sinEscritura), [REGLA])
})
