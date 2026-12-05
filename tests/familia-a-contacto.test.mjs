// Familia A del catálogo de 30 piezas (tanda 1, aprobada por el dueño el 2026-12-04): cuatro
// contactos secos que se leen con el pull-up interno del pin, igual que el `interruptor`.
//   sensor-inclinacion (SW-520D) · final-de-carrera · reed · boya
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa:
//   CAT  cada pieza tiene EXACTAMENTE la forma del interruptor (pull-up interno en la señal, GND
//        fijo, capacidad booleana, sin requisitos): si alguien le saca el pull-up o la capacidad,
//        el generador dejaría de leerla o la leería sin pull-up.
//   ID   versión 2.9.0 con el hash fijado; sacar las cuatro devuelve EXACTO el hash de la 2.8.0
//        (prueba de que el corte no tocó el significado de nada más).
//   PIN  se arma en ESP32 con un pin con pull-up; en GPIO34-39 el motor dice PIN_SIN_PULLUP_INTERNO
//        por esa pieza, igual que con el interruptor; en el UNO entra en D2.
//   VIS  se dibuja, con un ancla verificada por terminal (sin ancla la admisión no la da por buena).
//   REG  «mientras <pieza> esté <estado>, el LED está encendido» es una regla válida, con la frase
//        y los rótulos PROPUESTOS fijados.
//   GEN  con el anexo REAL no hay programa y el motivo nombra la pieza (no hay revisión eléctrica
//        firmada: la escribe otro corte y la firma el dueño). Con una revisión INYECTADA para el
//        par (pieza, esp32) sí hay programa, y es el del interruptor letra por letra salvo el
//        nombre de la pieza en un comentario.
//
// Cuando el dueño firme la revisión de un par, GEN-1 se pone rojo para esa pieza: es a propósito,
// hay que reescribirlo (como pasó con el servo en el UNO, `ck-servo.test.mjs` GEN-1).
//
// LO QUE NO PRUEBA: nada se probó en una placa, ni en el navegador, ni con el agente en
// conversación. Qué posición del SW-520D cierra el contacto no tiene fuente (SW520D-POSICION-01).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { canonicalizarCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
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
/** El dibujo de cada una y el pin de la pieza Wokwi por terminal. */
const DIBUJO = {
  "sensor-inclinacion": ["wokwi-tilt-switch", { senal: "OUT", gnd: "GND" }],
  "final-de-carrera": ["wokwi-pushbutton", { senal: "1.l", gnd: "2.l" }],
  reed: ["wokwi-pushbutton", { senal: "1.l", gnd: "2.l" }],
  boya: ["wokwi-pushbutton", { senal: "1.l", gnd: "2.l" }],
}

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
/** El anexo real más una revisión de PRUEBA para el par (tipo, placa). No es una firma: es para ver qué haría el generador. */
const conRevisionDePrueba = (tipo, placa = ESP32) => ({
  placas: REVISIONES_DEL_ANEXO.placas,
  componentes: [...REVISIONES_DEL_ANEXO.componentes, { tipo, placa, revisadoPor: "revisión de prueba del test familia-a-contacto", evidencia: "inyectada en el test, no firmada" }],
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

test("ID-1 el catálogo activo es la 2.9.0 fijada; sacar las cuatro devuelve EXACTO el hash de la 2.8.0", () => {
  assert.equal(VERSION_CATALOGO_MINIMO, "2.9.0")
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.deepEqual(CATALOGO_FIJADO.anterior, { version: "2.8.0", hash: "1e6c6925e95870bd14121e6a9c7d550018660a30852f813225d4a2bc62b23130" })
  const hashDe = (componentes) => sha256Hex(canonicalizarCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }))
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO), K.catalogo.hash, "control: sin tocar nada da el hash activo")
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO.filter((c) => !FAMILIA.includes(c.id))), CATALOGO_FIJADO.anterior.hash, "el corte sólo sumó las cuatro")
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

test("VIS-1 cada pieza se dibuja, con un ancla VERIFICADA por terminal y su nombre propuesto", () => {
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["wokwi-tilt-switch"], ["GND", "VCC", "OUT"])
  for (const tipo of FAMILIA) {
    const [elemento, anclas] = DIBUJO[tipo]
    const r = K.representacionWokwi("componente", tipo)
    assert.equal(r.elemento, elemento, tipo)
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

test("GEN-1 con el anexo REAL ninguna tiene revisión eléctrica: no son oficiales, no hay programa y el motivo nombra la pieza", () => {
  assert.deepEqual(REVISIONES_DE_COMPONENTE.filter((r) => FAMILIA.includes(r.tipo)), [], "este corte no agrega revisiones")
  const g = generabilidad(K)
  for (const tipo of FAMILIA) {
    const informe = admitirComponente(K, tipo)
    assert.equal(informe.officiallySupported, false, tipo)
    assert.deepEqual(informe.problemas, ["electrico: sin revisión eléctrica humana"], `${tipo}: lo ÚNICO que le falta es la revisión`)
    assert.deepEqual(g.componentes.find((c) => c.tipo === tipo).generableEn, [], tipo)
    for (const [placa, pin, pinLed] of [[ESP32, "GPIO23", "GPIO4"], [UNO, "D2", "D7"]]) {
      const r = generarPrograma(conRegla(tipo, placa, pin, pinLed), K)
      assert.equal(r.ok, false, `${tipo} en ${placa}`)
      assert.equal("archivos" in r, false)
      assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
      assert.deepEqual(r.error.datos.noAdmitidos.map((x) => [x.kind, x.id]), [["componente", tipo]], `${tipo} en ${placa}`)
    }
  }
})

test("GEN-2 con una revisión INYECTADA para (pieza, esp32) hay programa, y es el del interruptor: INPUT_PULLUP y verdadero = LOW", () => {
  const delInterruptor = generarPrograma(conRegla("interruptor"), K)
  assert.equal(delInterruptor.ok, true, JSON.stringify(delInterruptor.error ?? null))
  for (const tipo of FAMILIA) {
    const revisiones = conRevisionDePrueba(tipo)
    assert.equal(admitirComponente(K, tipo, revisiones).officiallySupported, true, `${tipo}: con la revisión no le falta nada más`)
    const r = generarPrograma(conRegla(tipo), K, { revisiones })
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.error ?? null)}`)
    const cpp = r.archivos["src/main.cpp"]
    assert.match(cpp, /pinMode\(PIN_CMP_0_SENAL, INPUT_PULLUP\);/)
    assert.match(cpp, /return digitalRead\(PIN_CMP_0_SENAL\) == LOW \? 1\.0f : 0\.0f;/)
    // Lo único que cambia es el nombre de la pieza en el comentario del pin.
    assert.ok(cpp.includes(`// cmp-0 (${tipo}).senal -> GPIO23`), tipo)
    assert.equal(cpp.replace(`(${tipo}).senal`, "(interruptor).senal"), delInterruptor.archivos["src/main.cpp"], tipo)
    assert.equal(r.archivos["platformio.ini"], delInterruptor.archivos["platformio.ini"], tipo)
    // La revisión es por par: la del ESP32 no le abre el UNO.
    const enUno = generarPrograma(conRegla(tipo, UNO, "D2", "D7"), K, { revisiones })
    assert.deepEqual(enUno.error?.datos.noAdmitidos.map((x) => [x.kind, x.id]), [["componente", tipo]], `${tipo} en el UNO`)
  }
})
