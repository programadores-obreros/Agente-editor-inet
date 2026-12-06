// Familia A del catálogo de 30 piezas (tanda 1, aprobada por el dueño el 2026-12-04): cuatro
// contactos secos que se leen con el pull-up interno del pin, igual que el `interruptor`.
//   sensor-inclinacion (SW-520D) · final-de-carrera · reed · boya
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa:
//   CAT  cada pieza tiene EXACTAMENTE la forma del interruptor (pull-up interno en la señal, GND
//        fijo, capacidad booleana, sin requisitos): si alguien le saca el pull-up o la capacidad,
//        el generador dejaría de leerla o la leería sin pull-up.
//   ID   versión 2.10.0 con el hash fijado; sin la restricción de GPIO0 da EXACTO la 2.9.0, y sin
//        eso ni las cuatro da EXACTO la 2.8.0 (prueba de que cada corte no tocó nada más).
//   PIN  se arma en ESP32 con un pin con pull-up; en GPIO34-39 el motor dice PIN_SIN_PULLUP_INTERNO
//        por esa pieza, igual que con el interruptor; en el UNO entra en D2.
//   VIS  se dibuja con su pieza PROPIA (nunca el módulo de inclinación ni el pulsador prestados),
//        con un ancla verificada por terminal (sin ancla la admisión no la da por buena), tantas
//        patas dibujadas como terminales declara el catálogo, y el nombre de cada pata escrito
//        debajo de su punta; el pinInfo leído en Chromium queda fijado.
//   REG  «mientras <pieza> esté <estado>, el LED está encendido» es una regla válida, con la frase
//        y los rótulos PROPUESTOS fijados.
//   GEN  con el anexo REAL hay programa en ESP32, y es el del interruptor letra por letra salvo el
//        nombre de la pieza en un comentario; en el UNO no hay programa y el motivo nombra la
//        pieza. Sin la revisión de ESE par, el mismo proyecto en ESP32 vuelve a no tener programa.
//
// REESCRITO A PROPÓSITO en CK-FAMILIA-A (2026-12-04). GEN-1 decía «con el anexo REAL ninguna
// tiene revisión eléctrica: no hay programa», y GEN-2 probaba el programa con una revisión
// INYECTADA en el test. El dueño firmó las cuatro revisiones en ESP32 DevKit V1 («sí, firmo las
// cuatro con las cuatro recomendaciones»), así que GEN-1 se puso rojo, como este encabezado decía
// que iba a pasar. Ahora GEN-1 afirma lo contrario con el anexo real (en ESP32 SÍ hay programa; en
// el UNO sigue sin haberlo) y GEN-2 dejó de inyectar: una revisión de prueba encima del anexo real
// ya no probaba nada (seguiría verde aunque alguien borrara la firma); ahora SACA el par del anexo
// real y comprueba que el programa se cae. Los textos firmados se protegen en
// `familia-a-revision.test.mjs`.
//
// REESCRITO A PROPÓSITO el 2026-12-06: VIS-1 fijaba los dibujos PRESTADOS (el módulo
// `wokwi-tilt-switch` de tres patas para el SW-520D, con VCC dibujado sin cable, y el pulsador de
// cuatro para las otras tres). Ese test era verde con un dibujo que le mostraba al alumno una pata
// de más. Regla del dueño (sesión de placa del 2026-12-06): «o el dibujo muestra el orden real con
// el nombre de cada pata, o […] espera». Ahora exige las piezas propias, y VIS-1b mide en el SVG
// que no quede ninguna pata sin conectar ni sin nombre.
//
// LO QUE NO PRUEBA: nada se probó en una placa, ni en el navegador, ni con el agente en
// conversación. Qué posición del SW-520D cierra el contacto no tiene fuente (SW520D-POSICION-01).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import vm from "node:vm"
import { readFileSync } from "node:fs"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { canonicalizarCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const FAMILIA = ["sensor-inclinacion", "final-de-carrera", "reed", "boya"]

/** Textos PROPUESTOS (pendientes del dueño): nombre, rótulo de verdadero y de falso. */
const TEXTOS = {
  "sensor-inclinacion": ["Sensor de inclinación", "derecho", "inclinado"],
  "final-de-carrera": ["Final de carrera", "apretado", "suelto"],
  reed: ["Interruptor reed", "con un imán cerca", "sin un imán cerca"],
  boya: ["Flotante de nivel", "arriba", "abajo"],
}
/** El dibujo PROPIO de cada una y la pata de la pieza por terminal. */
const DIBUJO = {
  "sensor-inclinacion": ["pb-sw520d", { senal: "señal", gnd: "GND" }],
  "final-de-carrera": ["pb-final-de-carrera", { senal: "señal", gnd: "GND" }],
  reed: ["pb-reed", { senal: "señal", gnd: "GND" }],
  boya: ["pb-boya", { senal: "señal", gnd: "GND" }],
}
/** Los dibujos prestados que ya no tienen que volver. */
const PRESTADOS = ["wokwi-tilt-switch", "wokwi-pushbutton"]

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops) {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-familia-a", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const condicion = (tipo, valor = "verdadero") => K.estadosDeEntrada(tipo).find((e) => e.valor === valor).condicion
/** Placa + la pieza (cmp-0) en `pin` + LED (cmp-1) con su resistencia (cmp-2) + «mientras esté <verdadero>, encender». */
const conRegla = (tipo, placa = ESP32, pin = "GPIO23", pinLed = "GPIO4") =>
  proyecto([
    ["SetPlaca", { placa }],
    ["AgregarComponente", { tipo }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: pinLed }],
    ["Conectar", { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...condicion(tipo) }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ])
const motivos = (p) => validarProyecto(p, K.catalogo)
const bloqueantes = (p) => motivos(p).filter((m) => m.severidad === "blocking")
const listo = (p) => derivarReadiness(p, motivos(p)).listo
/** El anexo real SIN la revisión del par (tipo, placa). */
const anexoSinElPar = (tipo, placa = ESP32) => ({
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: REVISIONES_DEL_ANEXO.componentes.filter((r) => !(r.tipo === tipo && r.placa === placa)),
})
const sinIdentidad = (forma) => JSON.parse(JSON.stringify({ ...forma, id: undefined }))

// ════════════════════════════════════════════════════════════════════════════════════
// Catálogo e identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("CAT-1 las cuatro piezas están en el catálogo con la forma EXACTA del interruptor: señal con pull-up interno, GND fijo, una capacidad booleana y nada más", () => {
  const molde = sinIdentidad(K.tipoComponente("interruptor"))
  // Control: el molde es lo que se cree (si no, la igualdad de abajo no diría nada).
  assert.deepEqual(K.tipoComponente("interruptor").terminales.map((t) => [t.id, t.electrica, t.direccion ?? null, t.requierePullUpInterno ?? false, t.destinoFijo ?? null]), [
    ["senal", "digital", "entrada", true, null],
    ["gnd", "riel-fijo", null, false, "GND"],
  ])
  for (const tipo of FAMILIA) {
    const c = K.tipoComponente(tipo)
    assert.ok(c, `${tipo} no está en el catálogo`)
    assert.equal(c.id, tipo)
    assert.deepEqual(sinIdentidad(c), molde, tipo)
    assert.deepEqual(c.capacidades.map((x) => [x.id, x.magnitud, x.unidad, x.lectura ?? null]), [["estadoBooleano", "estadoBooleano", "ninguna", null]], `${tipo}: sin lectura declarada se lee por el nivel del pin`)
    assert.equal(c.terminales.find((t) => t.id === "senal").requierePullUpInterno, true, tipo)
  }
})

// REESCRITO A PROPÓSITO en CK-FAMILIA-A (catálogo 2.10.0, 2026-12-04): decía «el activo es la 2.9.0
// y sacar las cuatro da la 2.8.0», con `anterior` como la 2.8.0. El catálogo subió a 2.10.0 por la
// restricción nueva de GPIO0 (recomendación 2), y `anterior` pasó a ser la 2.9.0. Las identidades
// viejas quedan literales, para que el test siga probando lo mismo: sin la restricción de GPIO0 da
// EXACTO la 2.9.0, y sin eso ni las cuatro piezas da EXACTO la 2.8.0.
const IDENTIDAD_290 = Object.freeze({ version: "2.9.0", hash: "adc0b20e718de2814add798a60b3418040f3e613aa7f49219c0f76a7508ff411" })
const IDENTIDAD_280 = Object.freeze({ version: "2.8.0", hash: "1e6c6925e95870bd14121e6a9c7d550018660a30852f813225d4a2bc62b23130" })
test("ID-1 el catálogo activo es la 2.10.0 fijada; sin la restricción de GPIO0 da EXACTO la 2.9.0, y sin eso ni las cuatro da EXACTO la 2.8.0", () => {
  assert.equal(VERSION_CATALOGO_MINIMO, "2.10.0")
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.deepEqual(CATALOGO_FIJADO.anterior, IDENTIDAD_290)
  const sinRestriccionNueva = PLACAS_CATALOGO_MINIMO.map((p) => ({ ...p, pines: p.pines.map((pin) => ({ ...pin, restricciones: pin.restricciones.filter((r) => r !== "arranqueEnBajoSinPrograma") })) }))
  const hashDe = (componentes, placas = PLACAS_CATALOGO_MINIMO) => sha256Hex(canonicalizarCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes, placas, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }))
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO), K.catalogo.hash, "control: sin tocar nada da el hash activo")
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO, sinRestriccionNueva), IDENTIDAD_290.hash, "la 2.10.0 sólo sumó la restricción de GPIO0")
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO.filter((c) => !FAMILIA.includes(c.id)), sinRestriccionNueva), IDENTIDAD_280.hash, "la 2.9.0 sólo sumó las cuatro")
  for (const tipo of FAMILIA) assert.notEqual(hashDe(COMPONENTES_CATALOGO_MINIMO.filter((c) => c.id !== tipo)), K.catalogo.hash, `${tipo} es semántica`)
  assert.deepEqual(CATALOGO_FIJADO.componentesShippeados, [...K.catalogo.componentes.map((c) => c.id)].sort())
})

// ════════════════════════════════════════════════════════════════════════════════════
// Pines
// ════════════════════════════════════════════════════════════════════════════════════

test("PIN-1 en ESP32, con la señal en un pin con pull-up (GPIO23), cada pieza con su regla queda LISTA y sin ningún motivo", () => {
  for (const tipo of FAMILIA) {
    const p = conRegla(tipo)
    assert.deepEqual(motivos(p), [], tipo)
    assert.equal(listo(p), true, tipo)
  }
})

test("PIN-2 en GPIO34-39 (sin pull-up interno) cada pieza da PIN_SIN_PULLUP_INTERNO bloqueante, por ella, igual que el interruptor; y el pin no se le ofrece", () => {
  const motivoDe = (tipo, pin) => bloqueantes(conRegla(tipo, ESP32, pin)).filter((m) => m.codigo === "PIN_SIN_PULLUP_INTERNO").map((m) => [m.entidad?.id, m.datos?.pin])
  for (const pin of ["GPIO34", "GPIO35", "GPIO36", "GPIO39"]) {
    const delInterruptor = motivoDe("interruptor", pin)
    assert.equal(delInterruptor.length, 1, `control con el interruptor en ${pin}`)
    for (const tipo of FAMILIA) {
      assert.deepEqual(motivoDe(tipo, pin), delInterruptor, `${tipo} en ${pin}`)
      assert.equal(listo(conRegla(tipo, ESP32, pin)), false, `${tipo} en ${pin}`)
    }
  }
  for (const tipo of FAMILIA) {
    const ofrecidos = K.pinesPermitidos(ESP32, tipo, "senal").map((p) => p.id)
    assert.ok(ofrecidos.includes("GPIO23"), tipo)
    for (const pin of ["GPIO34", "GPIO35", "GPIO36", "GPIO39"]) assert.equal(ofrecidos.includes(pin), false, `${tipo}: ${pin} no se ofrece`)
  }
})

test("PIN-3 en el UNO la señal entra en D2 y la regla queda lista (sin revisión del par no habrá programa, pero se arma)", () => {
  for (const tipo of FAMILIA) assert.equal(listo(conRegla(tipo, UNO, "D2", "D7")), true, tipo)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Dibujo
// ════════════════════════════════════════════════════════════════════════════════════

test("VIS-1 cada pieza se dibuja con su pieza PROPIA (nunca un dibujo prestado), con un ancla VERIFICADA por terminal y su nombre propuesto", () => {
  assert.equal(PINES_VERIFICADOS_WOKWI["wokwi-tilt-switch"], undefined, "el módulo de inclinación ya no respalda a nadie")
  for (const tipo of FAMILIA) {
    const [elemento, anclas] = DIBUJO[tipo]
    const r = K.representacionWokwi("componente", tipo)
    assert.equal(r.elemento, elemento, tipo)
    assert.ok(!PRESTADOS.includes(r.elemento), `${tipo} volvió a un dibujo prestado: ${r.elemento}`)
    assert.equal(r.assetId, "tecnia-piezas-propias", tipo)
    assert.deepEqual({ ...r.terminales }, anclas, tipo)
    for (const t of K.terminales(tipo)) assert.ok(PINES_VERIFICADOS_WOKWI[elemento].includes(r.terminales[t.id]), `${tipo}.${t.id} sin ancla verificada`)
    const informe = admitirComponente(K, tipo)
    assert.equal(informe.flags.representacion.wokwi, true, `${tipo}: ${JSON.stringify(informe.problemas)}`)
    const pieza = proyectarVista(conRegla(tipo), K.catalogo).componentes.find((c) => c.id === "cmp-0")
    assert.equal(pieza.nombre, TEXTOS[tipo][0])
    assert.equal(pieza.elementoWokwi, elemento)
    assert.equal(pieza.zona, "entrada")
    assert.deepEqual(Object.fromEntries(Object.entries(pieza.terminales).map(([id, t]) => [id, [t.nombreWokwiPieza, t.etiqueta]])), { senal: [anclas.senal, "señal"], gnd: [anclas.gnd, "GND"] }, tipo)
  }
})

/** Corre piezas-tecnia.js con un customElements postizo y devuelve la pieza `tag` dibujada. */
function piezaDibujada(tag) {
  const registro = new Map()
  const contexto = { customElements: { get: (n) => registro.get(n), define: (n, c) => registro.set(n, c) }, HTMLElement: class {} }
  vm.createContext(contexto)
  vm.runInContext(readFileSync(join(REPO, "opencode/tecniabot-web/piezas-tecnia.js"), "utf8"), contexto, { filename: "piezas-tecnia.js" })
  const Pieza = registro.get(tag)
  assert.ok(Pieza, `piezas-tecnia.js no define ${tag}`)
  const el = new Pieza()
  el.style = {}
  el.connectedCallback()
  return el
}

// Lo que el dueño pidió cuidar: que el alumno no copie una pata que no existe ni una pata sin
// nombre. El dibujo prestado del SW-520D tenía TRES patas (VCC sin cable) para una pieza de dos.
// Se mide en el SVG: cada pata termina en un <circle r="3">; tiene que haber exactamente una por
// terminal del catálogo, cada una con un ancla encima y su nombre escrito DEBAJO, a la misma x, y
// ese nombre es el rótulo que la vista le pone al terminal que se le conecta.
test("VIS-1b cada pieza propia dibuja tantas patas como terminales declara el catálogo, cada una con su ancla y su nombre escrito debajo", () => {
  for (const tipo of FAMILIA) {
    const [elemento] = DIBUJO[tipo]
    const el = piezaDibujada(elemento)
    const pines = Array.from(el.pinInfo)
    const svg = el.innerHTML
    const terminales = K.terminales(tipo)
    assert.equal(pines.length, terminales.length, `${tipo}: ${pines.length} anclas para ${terminales.length} terminales`)
    assert.deepEqual(pines.map((p) => p.name), PINES_VERIFICADOS_WOKWI[elemento], tipo)
    const puntas = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="3"/g)].map((m) => [Number(m[1]), Number(m[2])])
    assert.equal(puntas.length, terminales.length, `${tipo}: hay ${puntas.length} patas dibujadas y ${terminales.length} terminales (una pata sin conectar o una de menos)`)
    for (const p of pines) assert.ok(puntas.some(([x, y]) => x === p.x && y === p.y), `${tipo}: el ancla ${p.name} no es la punta de una pata dibujada`)
    // `.length`, no deepEqual: el array viene del contexto de vm (otro realm, otro Array.prototype).
    for (const p of pines) assert.equal(p.signals.length, 0, `${tipo}: ${p.name} no va a ningún riel de alimentación`)
    const pieza = proyectarVista(conRegla(tipo), K.catalogo).componentes.find((c) => c.id === "cmp-0")
    const textos = [...svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)<\/text>/g)]
    for (const [id, t] of Object.entries(pieza.terminales)) {
      const p = pines.find((q) => q.name === t.nombreWokwiPieza)
      assert.ok(p, `${tipo}.${id}: el ancla ${t.nombreWokwiPieza} no está en el pinInfo`)
      const rotulo = textos.find((m) => Number(m[1]) === p.x && Number(m[2]) > p.y)
      assert.ok(rotulo, `${tipo}.${id}: la pata ${p.name} no tiene nada escrito debajo`)
      assert.equal(rotulo[3], t.etiqueta, `${tipo}.${id}: debajo de la pata dice «${rotulo[3]}» y la vista lo llama «${t.etiqueta}»`)
    }
    // Nada del dibujo prestado: ni la pata VCC del módulo ni los nombres del pulsador.
    assert.doesNotMatch(svg, />VCC</, tipo)
    assert.doesNotMatch(svg, />(1\.l|2\.l|1\.r|2\.r|OUT)</, tipo)
  }
  // Lo propio de cada forma, para que no se intercambien los dibujos entre piezas.
  assert.match(piezaDibujada("pb-sw520d").innerHTML, />SW-520D<\/text>/)
  assert.match(piezaDibujada("pb-sw520d").innerHTML, />dorada<\/text>/, "la pata dorada (la que define hacia dónde cierra) está marcada")
  assert.match(piezaDibujada("pb-final-de-carrera").innerHTML, />final de carrera<\/text>/)
  assert.doesNotMatch(piezaDibujada("pb-final-de-carrera").innerHTML, />(NC|NO|C)</, "no se rotula C/NO/NC: su orden en el cuerpo no tiene fuente")
  assert.match(piezaDibujada("pb-reed").innerHTML, />reed<\/text>/)
  assert.match(piezaDibujada("pb-boya").innerHTML, />flotante<\/text>/)
})

test("VIS-1c el pinInfo que leyó Chromium real (2026-12-06, dx = dy = 0) queda fijado acá y coincide con el archivo", () => {
  // Leído con `chromium --headless=new --dump-dom` contra una página que carga piezas-tecnia.js (sha256
  // del archivo = el de `procedencia.ts`) y vuelca `el.pinInfo`; el <svg> arranca en el borde del
  // elemento (dx = dy = 0) en las cuatro. Si un dibujo cambia, este literal se vuelve a leer en el navegador.
  const leidoEnChromium = {
    "pb-sw520d": [{ name: "GND", x: 18, y: 92, signals: [] }, { name: "señal", x: 50, y: 92, signals: [] }],
    "pb-final-de-carrera": [{ name: "señal", x: 25, y: 92, signals: [] }, { name: "GND", x: 55, y: 92, signals: [] }],
    "pb-reed": [{ name: "señal", x: 12, y: 92, signals: [] }, { name: "GND", x: 78, y: 92, signals: [] }],
    "pb-boya": [{ name: "señal", x: 14, y: 92, signals: [] }, { name: "GND", x: 66, y: 92, signals: [] }],
  }
  for (const [tag, pines] of Object.entries(leidoEnChromium)) assert.deepEqual(JSON.parse(JSON.stringify(piezaDibujada(tag).pinInfo)), pines, tag)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Regla y palabras del alumno
// ════════════════════════════════════════════════════════════════════════════════════

test("REG-1 cada pieza ofrece sus dos estados con rótulo, y «mientras <pieza> esté <estado>, el LED está encendido» se lee como una oración", () => {
  for (const tipo of FAMILIA) {
    const [nombre, verdadero, falso] = TEXTOS[tipo]
    assert.equal(K.nombre("componente", tipo), nombre)
    assert.deepEqual(K.estadosDeEntrada(tipo).map((e) => [e.valor, e.etiqueta]), [["verdadero", verdadero], ["falso", falso]], tipo)
    const [regla] = proyectarVista(conRegla(tipo), K.catalogo).reglas
    assert.equal(regla.texto, `Mientras el ${nombre} esté ${verdadero}, el LED está encendido.`)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// Programa
// ════════════════════════════════════════════════════════════════════════════════════

test("GEN-1 con el anexo REAL cada pieza es oficial y en ESP32 genera el programa del interruptor (INPUT_PULLUP, verdadero = LOW), salvo el nombre en un comentario; en el UNO no hay programa", () => {
  const delInterruptor = generarPrograma(conRegla("interruptor"), K)
  assert.equal(delInterruptor.ok, true, JSON.stringify(delInterruptor.error ?? null))
  for (const tipo of FAMILIA) {
    const informe = admitirComponente(K, tipo)
    assert.equal(informe.officiallySupported, true, `${tipo}: ${JSON.stringify(informe.problemas)}`)
    assert.deepEqual(informe.problemas, [], tipo)
    const r = generarPrograma(conRegla(tipo), K)
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.error ?? null)}`)
    assert.equal(r.environment, ESP32)
    const cpp = r.archivos["src/main.cpp"]
    assert.match(cpp, /pinMode\(PIN_CMP_0_SENAL, INPUT_PULLUP\);/)
    assert.match(cpp, /return digitalRead\(PIN_CMP_0_SENAL\) == LOW \? 1\.0f : 0\.0f;/)
    // Lo único que cambia es el nombre de la pieza en el comentario del pin.
    assert.ok(cpp.includes(`// cmp-0 (${tipo}).senal -> GPIO23`), tipo)
    assert.equal(cpp.replace(`(${tipo}).senal`, "(interruptor).senal"), delInterruptor.archivos["src/main.cpp"], tipo)
    assert.equal(r.archivos["platformio.ini"], delInterruptor.archivos["platformio.ini"], tipo)
    // La revisión es por par: la del ESP32 no le abre el UNO, y el motivo nombra la pieza, no la placa.
    const enUno = generarPrograma(conRegla(tipo, UNO, "D2", "D7"), K)
    assert.equal(enUno.ok, false, `${tipo} en el UNO`)
    assert.equal("archivos" in enUno, false)
    assert.equal(enUno.error.codigo, "CODEGEN_NO_ADMITIDO")
    assert.deepEqual(enUno.error.datos.noAdmitidos, [{ kind: "componente", id: tipo, problemas: [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`] }], `${tipo} en el UNO`)
  }
})

test("GEN-2 es la revisión de ESE par la que da el programa: sin ella, el mismo proyecto en ESP32 vuelve a CODEGEN_NO_ADMITIDO por la pieza", () => {
  for (const tipo of FAMILIA) {
    const revisiones = anexoSinElPar(tipo)
    assert.equal(revisiones.componentes.length, REVISIONES_DEL_ANEXO.componentes.length - 1, `${tipo}: el anexo real tiene UN par (${tipo}, esp32)`)
    const informe = admitirComponente(K, tipo, revisiones)
    assert.equal(informe.officiallySupported, false, tipo)
    assert.deepEqual(informe.problemas, ["electrico: sin revisión eléctrica humana"], `${tipo}: lo ÚNICO que le falta sin el par es la revisión`)
    const r = generarPrograma(conRegla(tipo), K, { revisiones })
    assert.equal(r.ok, false, tipo)
    assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
    assert.deepEqual(r.error.datos.noAdmitidos.map((x) => [x.kind, x.id]), [["componente", tipo]], tipo)
  }
})
