// Llave con transistor — la topología exacta, y nada más.
//
// QUÉ DEJABA PASAR: el evaluador de la llave (`evaluarLlave` en nucleo/catalogo.ts) miraba las patas del
// transistor y del diodo, nunca la de la carga, y daba por sana la llave con que hubiera «al menos UNA
// pieza sana» (el criterio de la resistencia del LED). Con la llave bien armada, una pieza DE MÁS en la
// pata − del buzzer no cambiaba nada y el proyecto quedaba LISTO, con programa:
// - un segundo 1N4007 con el cátodo en la pata − (el cátodo va fijo a 5 V): la pata − queda a 5 V y,
//   cuando el transistor conduce, hay un corto de 5 V a GND a través de él;
// - la carga unida consigo misma (su pata + con su pata −): el mismo corto. `vecinos()` sólo junta patas
//   de OTRAS piezas, así que esa conexión no la veía nadie;
// - la señal de otro pin en la pata − (GPIO18 recibe 5 V a través del buzzer), la base de otro
//   transistor, una resistencia entre base y colector;
// - dos transistores en la carga o dos resistencias en la base: el núcleo daba listo, pero la vista (que
//   con lo ambiguo no fusiona) no dibujaba ningún cable del GPIO. Núcleo y vista en desacuerdo, y el que
//   decía «listo» era el que estaba mal.
//
// CÓMO SE ENCONTRÓ: una revisión independiente del rango 159c06a..0bad37c, el 2026-12-05, armó esos
// circuitos con las operaciones de verdad y los vio quedar listos.
//
// QUÉ CAMBIÓ: la topología es ESTRICTA. La pata − toca EXACTAMENTE el colector de UN transistor y el
// ánodo de UN diodo, y nada más, ni la carga unida consigo misma; la base va a EXACTAMENTE una
// resistencia, cuya otra pata va sólo al pin. Cualquier otra cosa es un REQUISITO_INSATISFECHO
// bloqueante. Es lo que ya prometía el texto firmado (FIRMA-FAMILIA-C-ESP32-BUZZER.md §1, «Armado en
// Tecnia Bot»): ahora es cierto. Una causa nueva, con texto PROPUESTO: `pata-de-control-con-otra-conexion`.
//
// VENTILADOR (L6, 2026-12-05): cada armado se repite con el ventilador de 5 V en el lugar del buzzer
// (mismos requisitos, misma llave), y además se exige que el «sin programa» sea por el proyecto
// (CODEGEN_PROYECTO_NO_LISTO), no por una firma que falte.
//
// POR QUÉ ESTOS TESTS NO SON HUECOS:
// - cada caso arma el circuito con `ejecutarOperacion`, como el agente, y mira el mundo (readiness,
//   `generarPrograma` con el anexo REAL firmado, cables de la vista), no un reporte intermedio;
// - cada caso dice QUÉ causa y en QUÉ requisito: un caso que quedara bloqueado por otra razón
//   cualquiera no lo daría por bueno;
// - el control de la llave sana: lista, con el mismo programa que en 9287c09 BYTE A BYTE (sha256 de cada
//   archivo, sacado de 9287c09 antes del arreglo), y con el cable del pin en la vista. Sin ese control,
//   un evaluador que bloqueara todo pondría verdes a todos los casos;
// - las mutaciones de cada condición nueva («exactamente uno», «nada más en el nodo», «la carga consigo
//   misma», «una sola resistencia en la base», «un solo diodo») se corrieron después del commit y cada
//   una pone rojo al menos un caso de acá: ver el commit.
//
// LO QUE NO PRUEBA: nada en una placa ni en un navegador; el agente armándolo en una conversación; los
// textos (PROPUESTOS). Conexiones repetidas entre las mismas dos patas: `Conectar` ya las rechaza
// (CONEXION_DUPLICADA), así que no se llega por operaciones.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { createHash } from "node:crypto"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { explicacionDeMotivo } = await import(join(REPO, "opencode/vista-fisica/explicaciones-motivos.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const BUZZER = "buzzer-activo-5v"
const L = "llave-transistor"
const D = "diodo-de-rueda-libre"

function proyecto(opsEnOrdenDeLectura) {
  // Todas las piezas antes de unir: los ids salen de un contador que también avanza con las conexiones.
  const esPieza = (op) => op[0] === "SetPlaca" || op[0] === "AgregarComponente"
  const ops = [...opsEnOrdenDeLectura.filter(esPieza), ...opsEnOrdenDeLectura.filter((op) => !esPieza(op))]
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-llave-estricta", ahora: () => "2026-12-05T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const unir = (a, ta, b, tb) => ["Conectar", { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } }]
const agregar = (tipo) => ["AgregarComponente", { tipo }]
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion

// Ventilador (L6, 2026-12-05): la segunda carga por llave, con los mismos requisitos. Cada caso de abajo
// se arma también con el ventilador en el lugar del buzzer: la topología estricta es de la llave, no
// de una pieza, y tiene que valer igual para las dos.
const VENTILADOR = "ventilador-5v"
const CARGAS = [BUZZER, VENTILADOR]

// cmp-0 pulsador (GPIO18), cmp-1 la carga (GPIO25), cmp-2 transistor, cmp-3 resistencia, cmp-4 diodo;
// cmp-5 en adelante, lo que sobra.
const baseDe = (carga) => [
  ["SetPlaca", { placa: ESP32 }],
  agregar("pulsador"),
  agregar(carga),
  agregar("transistor-pn2222a"),
  agregar("resistencia"),
  agregar("diodo-1n4007"),
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }],
  ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin: "GPIO25" }],
]
// La regla va DESPUÉS de unir: los ids de regla y de conexión salen del mismo contador, y la huella del
// programa de 9287c09 se sacó con este orden.
const REGLA = ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "encender" } } }]
const LLAVE = [unir("cmp-1", "llave", "cmp-2", "colector"), unir("cmp-2", "base", "cmp-3", "a"), unir("cmp-1", "llave", "cmp-4", "anodo")]
const sanaDe = (carga) => [...baseDe(carga), ...LLAVE, REGLA]
const SANA = sanaDe(BUZZER)

/** El programa de la llave sana en 9287c09 (antes del arreglo), archivo por archivo: sha256 y largo. */
const PROGRAMA_EN_9287C09 = {
  "platformio.ini": ["b4ea2df4fc2401ec488b0254ff714176119e561447817a99631de64da7321fde", 197],
  "src/main.cpp": ["3eca449d6b04fed2ca118f862da351b4328d3b4164834d5081afa35130bf8b87", 1186],
}

const bloqueantes = (p) => validarProyecto(p, K.catalogo).filter((m) => m.severidad === "blocking")
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo
const cablesDelPinDeLaCarga = (p) => proyectarVista(p, K.catalogo).cables.filter((c) => c.desde.tipo === "pinPlaca" && c.desde.pinSemantico === "GPIO25").map((c) => `${c.hasta.componente}.${c.hasta.terminal}`)

test("SANA la llave exacta sigue lista, con el cable del pin en la vista y el MISMO programa que en 9287c09, byte a byte", () => {
  const p = proyecto(SANA)
  assert.deepEqual(bloqueantes(p), [])
  assert.equal(listo(p), true)
  assert.deepEqual(cablesDelPinDeLaCarga(p), ["cmp-3.b"])
  const g = generarPrograma(p, K)
  assert.equal(g.ok, true, JSON.stringify(g))
  // REESCRITO a propósito (ventilador, L6, catálogo 2.12.0, 2026-12-05): comparaba el programa crudo.
  // El programa lleva en un comentario el hash del catálogo activo, y la 2.12.0 (que sólo SUMA el
  // ventilador) lo cambia. Ahora se vuelve a poner el hash de la 2.11.0 en su lugar y se exige el
  // mismo programa byte a byte: si el ventilador hubiera cambiado otra cosa del programa del buzzer,
  // la huella ya no coincide. Y se cuenta que el hash aparece exactamente una vez, en el encabezado.
  const HASH_2110 = "48f2cca3500b19de22c22cb6cf5b57973ce37dd91a868cdc01564d7be047aa03"
  assert.equal(g.archivos["src/main.cpp"].split(K.catalogo.hash).length - 1, 1, "el hash del catálogo aparece una sola vez")
  assert.ok(!g.archivos["platformio.ini"].includes(K.catalogo.hash))
  const comoEn2110 = (c) => c.replaceAll(K.catalogo.hash, HASH_2110)
  const huella = Object.fromEntries(Object.entries(g.archivos).sort().map(([n, c]) => [n, [createHash("sha256").update(comoEn2110(c)).digest("hex"), comoEn2110(c).length]]))
  assert.deepEqual(huella, PROGRAMA_EN_9287C09)
  // La huella también depende del catálogo: es el fijado.
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
})

/** [escenario, ops de más sobre la llave sana (o la llave entera si no la usa), requisito, causa esperada], con `carga` en cmp-1. */
const casosDe = (carga) => {
  const BASE = baseDe(carga)
  const SANA = sanaDe(carga)
  return [
  // Punto 1 (GRAVE): el corto por un segundo diodo al revés, aunque el bueno esté.
  ["segundo 1N4007 con el cátodo en la pata −", [...SANA, agregar("diodo-1n4007"), unir("cmp-1", "llave", "cmp-5", "catodo")], D, "al-reves"],
  ["segundo 1N4007 entre la pata + y la pata −, con el cátodo en la −", [...SANA, agregar("diodo-1n4007"), unir("cmp-5", "anodo", "cmp-1", "positivo"), unir("cmp-5", "catodo", "cmp-1", "llave")], D, "al-reves"],
  ["segundo 1N4007 con el ánodo en la pata −", [...SANA, agregar("diodo-1n4007"), unir("cmp-1", "llave", "cmp-5", "anodo")], D, "pata-de-control-con-otra-conexion"],
  // Punto 2 (GRAVE): la carga consigo misma.
  ["la carga unida consigo misma (pata + con pata −)", [...SANA, unir("cmp-1", "positivo", "cmp-1", "llave")], L, "pata-de-control-con-otra-conexion"],
  ["la carga unida consigo misma, al revés (pata − con pata +)", [...SANA, unir("cmp-1", "llave", "cmp-1", "positivo")], L, "pata-de-control-con-otra-conexion"],
  // Punto 3 (MEDIO): cualquier conexión de más en la pata −.
  ["la señal de otro pin (el pulsador en GPIO18) en la pata −", [...SANA, unir("cmp-1", "llave", "cmp-0", "senal")], L, "pata-de-control-con-otra-conexion"],
  ["la base de otro transistor en la pata −", [...SANA, agregar("transistor-pn2222a"), unir("cmp-1", "llave", "cmp-5", "base")], L, "pata-equivocada"],
  ["una resistencia entre la base y el colector", [...SANA, agregar("resistencia"), unir("cmp-5", "a", "cmp-2", "base"), unir("cmp-5", "b", "cmp-1", "llave")], L, "pata-de-control-con-otra-conexion"],
  ["una resistencia suelta con una pata en la pata −", [...SANA, agregar("resistencia"), unir("cmp-1", "llave", "cmp-5", "a")], L, "pata-de-control-con-otra-conexion"],
  ["una resistencia entre la pata + y la pata −", [...SANA, agregar("resistencia"), unir("cmp-1", "positivo", "cmp-5", "a"), unir("cmp-5", "b", "cmp-1", "llave")], L, "pata-de-control-con-otra-conexion"],
  ["un LED con su resistencia colgado de la pata −", [...SANA, agregar("led"), agregar("resistencia"), unir("cmp-1", "llave", "cmp-6", "a"), unir("cmp-6", "b", "cmp-5", "anodo")], L, "pata-de-control-con-otra-conexion"],
  // Punto 4 (MEDIO): lo que la vista no fusiona.
  ["el colector de otro transistor en la pata −", [...SANA, agregar("transistor-pn2222a"), unir("cmp-1", "llave", "cmp-5", "colector")], L, "pata-de-control-con-otra-conexion"],
  ["otro transistor en la pata −, con la base en la pata libre de la resistencia", [...SANA, agregar("transistor-pn2222a"), unir("cmp-1", "llave", "cmp-5", "colector"), unir("cmp-3", "b", "cmp-5", "base")], L, "pata-de-control-con-otra-conexion"],
  ["dos resistencias en la base", [...SANA, agregar("resistencia"), unir("cmp-5", "a", "cmp-2", "base")], L, "base-con-otra-conexion"],
  ["dos resistencias en la base, la segunda también al pin (en paralelo)", [...SANA, agregar("resistencia"), unir("cmp-5", "a", "cmp-2", "base"), unir("cmp-5", "b", "cmp-3", "b")], L, "base-con-otra-conexion"],
  // Del mismo tipo.
  ["un diodo con el ánodo en la base", [...SANA, agregar("diodo-1n4007"), unir("cmp-2", "base", "cmp-5", "anodo")], L, "base-con-otra-conexion"],
  ["un diodo con el cátodo (5 V) en la base", [...SANA, agregar("diodo-1n4007"), unir("cmp-2", "base", "cmp-5", "catodo")], L, "base-con-otra-conexion"],
  ["un diodo entre la base y el emisor (GND)", [...SANA, agregar("diodo-1n4007"), unir("cmp-2", "base", "cmp-5", "anodo"), unir("cmp-5", "catodo", "cmp-2", "emisor")], L, "emisor-con-otra-conexion"],
  ["el diodo bueno, y otro con el cátodo en la pata − sin el bueno", [...BASE, unir("cmp-1", "llave", "cmp-2", "colector"), unir("cmp-2", "base", "cmp-3", "a"), unir("cmp-1", "llave", "cmp-4", "catodo"), REGLA], D, "al-reves"],
  ]
}

// Ventilador (L6): los mismos armados, con el ventilador en el lugar del buzzer. El nombre del test
// del buzzer no cambia (para que siga siendo el mismo test); el del ventilador lleva su id adelante.
for (const carga of CARGAS) {
  for (const [escenario, ops, requisito, causa] of casosDe(carga)) {
    test(`${carga === BUZZER ? "" : `[${carga}] `}NO LISTO: ${escenario} → ${requisito}/${causa}, y sin programa`, () => {
      const p = proyecto(ops)
      const deLaCarga = bloqueantes(p).filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos.componente === carga)
      assert.ok(
        deLaCarga.some((m) => m.datos.requisito === requisito && m.datos.causa === causa),
        `se esperaba ${requisito}/${causa}; hubo ${JSON.stringify(deLaCarga.map((m) => [m.datos.requisito, m.datos.causa]))}`,
      )
      assert.equal(listo(p), false)
      const g = generarPrograma(p, K)
      assert.equal(g.ok, false, "un circuito que no está listo no lleva programa")
      // Por el PROYECTO, no por la firma: el ventilador todavía puede no estar firmado, y un «no hay
      // programa» por falta de firma no diría nada de la topología.
      assert.equal(g.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
      // Nunca un cable del GPIO directo a la carga, haya o no fusión.
      for (const c of proyectarVista(p, K.catalogo).cables) {
        const tocaPin = [c.desde, c.hasta].some((e) => e.tipo === "pinPlaca")
        const tocaCarga = [c.desde, c.hasta].some((e) => e.tipo === "terminal" && e.componente === "cmp-1")
        assert.ok(!(tocaPin && tocaCarga), `un cable va del GPIO a la carga (${c.id})`)
      }
    })
  }
}

test("[ventilador-5v] SANA la llave exacta con el ventilador queda lista, sin bloqueantes, con el cable del pin en la pata libre de la resistencia", () => {
  const p = proyecto(sanaDe(VENTILADOR))
  assert.deepEqual(bloqueantes(p), [])
  assert.equal(listo(p), true)
  assert.deepEqual(cablesDelPinDeLaCarga(p), ["cmp-3.b"])
})

test("ACUERDO núcleo-vista: en todos los armados de este archivo, si la vista no dibuja el cable del pin de la carga, el núcleo no da el proyecto por listo", () => {
  for (const carga of CARGAS) {
    const todos = [["sana", sanaDe(carga)], ...casosDe(carga).map(([e, ops]) => [e, ops])]
    let sinCable = 0
    for (const [escenario, ops] of todos) {
      const p = proyecto(ops)
      if (cablesDelPinDeLaCarga(p).length === 0) {
        sinCable++
        assert.equal(listo(p), false, `${carga}, ${escenario}: la vista no lo puede dibujar y el núcleo lo da por listo`)
      }
    }
    // Control: los casos que la vista no fusiona existen (si no, este test no miraría nada).
    assert.ok(sinCable >= 4, `${carga}: sólo ${sinCable} casos sin cable del pin`)
  }
})

test("TXT la causa nueva tiene su texto PROPUESTO, el mismo en los dos requisitos, armado sólo con los datos del motivo", () => {
  const nombres = (id) => ({ [BUZZER]: "Buzzer" })[id] ?? id
  const frase = "La pata − del Buzzer va sólo al colector de su transistor y al ánodo de su diodo, y a nada más."
  for (const requisito of [L, D]) {
    assert.equal(explicacionDeMotivo("REQUISITO_INSATISFECHO", { componente: BUZZER, requisito, terminal: "llave", esperado: "x", causa: "pata-de-control-con-otra-conexion" }, nombres), frase, requisito)
  }
  // Y el motivo real del núcleo se explica con esa frase (no queda sin texto).
  const p = proyecto([...SANA, unir("cmp-1", "positivo", "cmp-1", "llave")])
  const m = bloqueantes(p).find((x) => x.datos?.causa === "pata-de-control-con-otra-conexion")
  assert.ok(m)
  assert.equal(explicacionDeMotivo(m.codigo, m.datos, nombres), frase)
})
