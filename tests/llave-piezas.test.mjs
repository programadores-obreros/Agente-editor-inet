// Llave con transistor — corte L2: el transistor y el diodo, como piezas del catálogo.
//
// QUÉ ESTABA MAL: una carga que la placa no puede manejar directo (un buzzer magnético, un
// ventilador, un relé) necesita una llave: un transistor NPN entre la carga y GND, con su base al pin
// por una resistencia, y un diodo de rueda libre sobre la bobina. El catálogo no tenía ni el transistor
// ni el diodo: no había con qué armar la llave.
//
// QUÉ CAMBIÓ (decisiones del dueño del 2026-12-05):
// - Decisión 1 (opción A): transistor y diodo son piezas SUELTAS del catálogo, que el alumno ve,
//   pincha y conecta. No se esconden adentro de la carga.
// - Decisión 2: el cátodo del diodo va FIJO a 5 V por dato. El ánodo es lo único que se une.
// - El emisor del transistor va FIJO a GND por dato: un emisor que no va a masa no se puede armar.
// - Ninguna pata de las dos piezas acepta un pin de la placa (todas son `riel-fijo`): la base llega
//   al pin por la resistencia, como el LED.
// - Sin revisión eléctrica humana firmada no son oficiales: no llegan a programa.
//
// Mutaciones que este archivo atrapa (cada una se probó rota y restaurada; ver el commit del corte):
// - sacarle al emisor su destino GND, o mandar el cátodo a GND → CAT-1
// - sacarle al transistor el aviso `patas-segun-modelo` → CAT-1 / VIS-1
// - darle el rol `senal` a la base → CAT-1
// - cambiar las anclas de base y colector en `representacion.ts` → VIS-1
// - correr un píxel la coordenada de la base sin volver a leerla en Chromium → VIS-2
// - borrar el texto del aviso → VIS-1
// - sumarle el UNO a las placas del transistor → CAT-1
// - volver asignable el ánodo del diodo (digital, salida) → CAT-1
// No se mutó: darle una revisión eléctrica en el anexo (ADM-1 lo afirma; la firma es del dueño).
// CK-FAMILIA-C (2026-12-05): el dueño la firmó; CAT-2 y ADM-1 se reescribieron (ver su comentario).
//
// LO QUE NO PRUEBA: que un PN2222A o un 1N4007 reales sean los de la hoja (nada se probó en una
// placa); que la docente lea bien el dibujo (el dueño todavía no lo vio en un navegador); la llave
// en sí (es L3: el evaluador que pide transistor, resistencia de base y diodo en su lugar).

import test from "node:test"
import assert from "node:assert/strict"
import vm from "node:vm"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { ROLES_DE_TERMINAL, AVISOS_DE_COMPONENTE } = await import(join(REPO, "opencode/nucleo/registros/vocabulario.ts"))
const { canonicalizarCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { crearProyecto, cargarProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))
const { hashDeLaPunta } = await import(join(REPO, "tests/fixtures/puntas-de-cadena.mjs"))

const ESP32 = "esp32-devkit-v1"
const TRANSISTOR = "transistor-pn2222a"
const DIODO = "diodo-1n4007"
const PIEZAS = [TRANSISTOR, DIODO]
// La identidad de L1 (2.11.0 antes de sumar las dos piezas): la que tiene que volver a dar el
// catálogo sin ellas.
const HASH_L1 = "6044d02b1ca191057d2bf15fb38d55a308eb87abb14c20cb1bbc675fd78b9d16"

const AVISO_TRANSISTOR =
  "El Transistor NPN PN2222A tiene tres patas y el orden cambia según el modelo. El PN2222A, mirando la cara plana, es emisor, base y colector. Antes de pincharlo, leé lo que dice impreso."

function proyecto(ops) {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-llave-piezas", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const intentar = (p, tipo, payload) => ejecutarOperacion(p, { idOperacion: "op-x", actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)

/** Placa + transistor (cmp-0) + diodo (cmp-1), con el ánodo del diodo al colector. */
const conLasDos = () =>
  proyecto([
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo: TRANSISTOR }],
    ["AgregarComponente", { tipo: DIODO }],
    ["Conectar", { desde: { componente: "cmp-1", terminal: "anodo" }, hasta: { componente: "cmp-0", terminal: "colector" } }],
  ])

const terminalesDe = (tipo) => K.tipoComponente(tipo).terminales.map((t) => [t.id, t.rol, t.electrica, t.destinoFijo ?? null, t.direccion ?? null])

// ════════════════════════════════════════════════════════════════════════════════════
// Catálogo e identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("CAT-1 las dos piezas están con la forma exacta: pasivas, sólo ESP32, ninguna pata acepta un pin; emisor a GND y cátodo a 5 V por dato", () => {
  const t = K.tipoComponente(TRANSISTOR)
  assert.equal(t.clase, "pasivo")
  assert.deepEqual(terminalesDe(TRANSISTOR), [
    ["base", "base", "riel-fijo", null, null],
    ["colector", "colector", "riel-fijo", null, null],
    ["emisor", "emisor", "riel-fijo", "GND", null],
  ])
  assert.deepEqual([...t.avisos], ["patas-segun-modelo"])
  assert.deepEqual([...t.compatibilidades.placas], [ESP32])
  assert.deepEqual([...t.capacidades], [])
  assert.deepEqual([...t.requisitos], [])

  const d = K.tipoComponente(DIODO)
  assert.equal(d.clase, "pasivo")
  assert.deepEqual(terminalesDe(DIODO), [
    ["anodo", "anodo", "riel-fijo", null, null],
    ["catodo", "catodo", "riel-fijo", "V5", null],
  ])
  assert.equal(d.avisos ?? undefined, undefined, "el diodo no avisa nada de sí mismo")
  assert.deepEqual([...d.compatibilidades.placas], [ESP32])

  // Los roles y el aviso nuevos están registrados, y NINGUNA pieza de antes los usa.
  for (const rol of ["base", "colector", "emisor"]) assert.ok(ROLES_DE_TERMINAL.includes(rol), rol)
  assert.ok(AVISOS_DE_COMPONENTE.includes("patas-segun-modelo"))
  for (const c of K.catalogo.componentes.filter((c) => !PIEZAS.includes(c.id))) {
    for (const term of c.terminales) assert.ok(!["base", "colector", "emisor"].includes(term.rol), `${c.id}.${term.id} usa un rol de la llave`)
    assert.ok(!(c.avisos ?? []).includes("patas-segun-modelo"), `${c.id} usa el aviso del transistor`)
  }

  // Ninguna pata acepta un pin: la base llega al pin por la resistencia, como el LED.
  const p = conLasDos()
  for (const [componente, terminal] of [["cmp-0", "base"], ["cmp-0", "colector"], ["cmp-0", "emisor"], ["cmp-1", "anodo"], ["cmp-1", "catodo"]]) {
    assert.equal(intentar(p, "AsignarPin", { componente, terminal, pin: "GPIO25" }).ok, false, `${componente}.${terminal} aceptó un pin`)
  }
})

// REESCRITO a propósito (L5, 2026-12-05): decía «sin las dos piezas da exacto el hash de L1». Desde L5
// el catálogo suma también el buzzer (que pide a las dos); la identidad de L1 sale quitando las tres.
// Lo que protege sigue igual: las dos piezas son exactamente lo que L2 sumó.
//
// REESCRITO OTRA VEZ (ventilador, L6, catálogo 2.12.0, 2026-12-05): decía que las dos piezas estaban
// en `sumaSobreAnterior`. Con la 2.12.0 `anterior` es la 2.11.0, que ya las trae; y el catálogo suma
// el ventilador, que también las pide. La identidad de L1 sale quitando las cuatro.
//
// REESCRITO OTRA VEZ en la rama de integración (catálogo 2.13.0, 2026-12-05): `sumaSobreAnterior` ya
// no existe y el activo suma la cadena analógica. Las dos piezas son de la punta de esta cadena (no
// están en lo que la 2.13.0 le suma a esa punta), y la identidad de L1 sale quitando primero lo
// analógico y después las cuatro.
test("CAT-2 identidad: el catálogo es el fijado, y sin lo analógico ni las dos piezas (y las cargas que las piden: el buzzer de L5 y el ventilador de L6) da exacto el hash de L1", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  for (const id of PIEZAS) {
    assert.ok(CATALOGO_FIJADO.componentesShippeados.includes(id), id)
    assert.ok(!CATALOGO_FIJADO.puntasDeCadena.llave.quitar.componentes.includes(id), `${id} ya está en la punta de la llave (2.12.0)`)
    // REESCRITO a propósito (CK-FAMILIA-C, 2026-12-05): decía «no puede ser oficial sin revisión
    // eléctrica». El dueño firmó la de las dos en ESP32 y entraron a `oficiales` como resultado
    // derivado; que lo sean SÓLO por esa firma lo prueba ADM-1 (sin el par, se caen).
    assert.ok(CATALOGO_FIJADO.oficiales.includes(id), `${id}: con la revisión firmada es oficial`)
  }
  const lasCuatro = [...PIEZAS, "buzzer-activo-5v", "ventilador-5v"]
  assert.equal(COMPONENTES_CATALOGO_MINIMO.filter((c) => lasCuatro.includes(c.id)).length, 4)
  assert.equal(hashDeLaPunta("llave", { componentes: lasCuatro }), HASH_L1)
  // Control: el mismo cálculo con todo da el hash fijado (si no, la igualdad de arriba no diría nada).
  assert.equal(sha256Hex(canonicalizarCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: COMPONENTES_CATALOGO_MINIMO, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } })), CATALOGO_FIJADO.hash)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión
// ════════════════════════════════════════════════════════════════════════════════════

// REESCRITO a propósito (CK-FAMILIA-C, 2026-12-05): afirmaba que el anexo REAL no traía revisión de
// ninguna de las dos y que por eso no eran oficiales. El dueño firmó las dos en ESP32 («sí, firmo la
// base de la llave y las tres filas: buzzer, transistor y diodo»), así que esa afirmación pasó a ser
// falsa. Lo que el test protegía sigue en pie, dicho al revés: lo ÚNICO que les faltaba era lo
// eléctrico. Con el anexo real son oficiales; sacándoles su par vuelven exactamente a «admitidas en
// todo salvo lo eléctrico», con un solo problema, y el proyecto que las usa no genera programa.
// La firma en sí (texto, sha256, quién) la protege `familia-c-revision.test.mjs`.
test("ADM-1 lo único que les faltaba era lo eléctrico: con la revisión firmada son oficiales, y sin su par vuelven a no serlo y el proyecto no genera programa", () => {
  const sinElPar = (id) => ({ placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === id && r.placa === ESP32)) })
  for (const id of PIEZAS) {
    assert.equal(admitirComponente(K, id).officiallySupported, true, `${id}: con el anexo real`)
    const informe = admitirComponente(K, id, sinElPar(id))
    assert.deepEqual(
      { ...informe.flags, representacion: { ...informe.flags.representacion } },
      { semantico: true, electrico: false, representacion: { wokwi: true }, pedagogia: true, procedencia: true, acciones: null },
      id,
    )
    assert.equal(informe.officiallySupported, false, id)
    assert.deepEqual(informe.problemas, ["electrico: sin revisión eléctrica humana"], id)
    const r = generarPrograma(conLasDos(), K, { revisiones: sinElPar(id) })
    assert.equal(r.ok, false, id)
    assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO", id)
    assert.deepEqual(r.error.datos.noAdmitidos.map((n) => n.id), [id])
  }
})

test("ADM-2 persistible ⇒ recargable: el proyecto con las dos piezas unidas vuelve del disco igual", () => {
  const p = conLasDos()
  const r = cargarProyecto(JSON.parse(JSON.stringify(p)))
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.deepEqual(JSON.parse(JSON.stringify(r.proyecto)), JSON.parse(JSON.stringify(p)))
})

// ════════════════════════════════════════════════════════════════════════════════════
// Vista física
// ════════════════════════════════════════════════════════════════════════════════════

test("VIS-1 cada pieza se dibuja con su dibujo propio, un ancla VERIFICADA por pata con la misma letra, su nombre y sus etiquetas; el transistor avisa el orden de las patas", () => {
  const ANCLAS = {
    [TRANSISTOR]: ["pb-transistor-npn", { emisor: "E", base: "B", colector: "C" }],
    [DIODO]: ["pb-diodo", { anodo: "A", catodo: "K" }],
  }
  const ETIQUETAS = {
    [TRANSISTOR]: { base: "base (B)", colector: "colector (C)", emisor: "emisor (E, a GND)" },
    [DIODO]: { anodo: "ánodo", catodo: "cátodo (la raya, a 5 V)" },
  }
  const NOMBRES = { [TRANSISTOR]: "Transistor NPN PN2222A", [DIODO]: "Diodo 1N4007" }
  const vista = proyectarVista(conLasDos(), K.catalogo)
  for (const [i, id] of PIEZAS.entries()) {
    const [elemento, anclas] = ANCLAS[id]
    const r = K.representacionWokwi("componente", id)
    assert.deepEqual({ elemento: r.elemento, terminales: { ...r.terminales }, assetId: r.assetId }, { elemento, terminales: anclas, assetId: "tecnia-piezas-propias" }, id)
    for (const t of K.terminales(id)) assert.ok(PINES_VERIFICADOS_WOKWI[elemento].includes(r.terminales[t.id]), `${id}.${t.id} sin ancla verificada`)
    const pieza = vista.componentes.find((c) => c.id === `cmp-${i}`)
    assert.equal(pieza.nombre, NOMBRES[id])
    assert.equal(pieza.elementoWokwi, elemento)
    assert.deepEqual(Object.fromEntries(Object.entries(pieza.terminales).map(([t, v]) => [t, [v.nombreWokwiPieza, v.etiqueta]])), Object.fromEntries(Object.entries(anclas).map(([t, a]) => [t, [a, ETIQUETAS[id][t]]])), id)
  }
  // El aviso del transistor llega a la ventana, con el nombre de la pieza; el diodo no avisa nada.
  const avisos = vista.motivos.filter((m) => m.codigo === "AVISO_DE_COMPONENTE").map((m) => [m.entidad?.id, m.severidad, m.explicacion])
  assert.deepEqual(avisos, [["cmp-0", "warning", AVISO_TRANSISTOR]])
  // Y no bloquea: es un hecho que el motor no puede comprobar.
  assert.deepEqual(validarProyecto(conLasDos(), K.catalogo).filter((m) => m.codigo === "AVISO_DE_COMPONENTE").map((m) => m.severidad), ["warning"])
})

function piezaPropia(nombre) {
  const registro = new Map()
  const contexto = { customElements: { get: (n) => registro.get(n), define: (n, c) => registro.set(n, c) }, HTMLElement: class {} }
  vm.createContext(contexto)
  vm.runInContext(readFileSync(join(REPO, "opencode/tecniabot-web/piezas-tecnia.js"), "utf8"), contexto, { filename: "piezas-tecnia.js" })
  const Pieza = registro.get(nombre)
  assert.ok(Pieza, `piezas-tecnia.js no define ${nombre}`)
  const el = new Pieza()
  el.style = {}
  el.connectedCallback()
  return el
}

test("VIS-2 el pinInfo que leyó Chromium real (2026-12-05) queda fijado acá, coincide con el archivo y con el golden, y cada pata cae en el centro de su borne dibujado", () => {
  // Leído con `chromium --headless=new --dump-dom` contra una página que carga piezas-tecnia.js y
  // vuelca `el.pinInfo`. Si el dibujo cambia, este literal se vuelve a leer en el navegador, no se
  // edita a mano.
  const leidoEnChromium = {
    "pb-transistor-npn": [
      { name: "E", x: 16, y: 84, signals: [] },
      { name: "B", x: 30, y: 84, signals: [] },
      { name: "C", x: 44, y: 84, signals: [] },
    ],
    "pb-diodo": [
      { name: "A", x: 4, y: 15, signals: [] },
      { name: "K", x: 86, y: 15, signals: [] },
    ],
  }
  for (const [nombre, pines] of Object.entries(leidoEnChromium)) {
    const el = piezaPropia(nombre)
    assert.deepEqual(JSON.parse(JSON.stringify(el.pinInfo)), pines, nombre)
    assert.deepEqual(PINES_VERIFICADOS_WOKWI[nombre], pines.map((p) => p.name), nombre)
    for (const p of pines) assert.match(el.innerHTML, new RegExp(`<circle cx="${p.x}" cy="${p.y}" r="3"`), `${nombre}: ${p.name} no es el centro de un borne`)
  }
  // El orden del dibujo es el de la hoja del PN2222A (E-B-C de izquierda a derecha), y la raya del
  // diodo está del lado del cátodo (a la derecha).
  const transistor = piezaPropia("pb-transistor-npn").innerHTML
  assert.match(transistor, /PN2222A/)
  const diodo = piezaPropia("pb-diodo").innerHTML
  assert.match(diodo, /<rect x="54" y="8" width="5" height="14" fill="#c9c9c9"\/>/, "la raya del cátodo")
})
