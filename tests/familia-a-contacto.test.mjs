// Familia A del catálogo de 30 piezas (tanda 1, aprobada por el dueño el 2026-12-04): cuatro
// contactos secos que se leen con el pull-up interno del pin, igual que el `interruptor`.
//   sensor-inclinacion (SW-520D) · final-de-carrera · reed · boya
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa:
//   CAT  cada pieza tiene EXACTAMENTE la forma del interruptor (pull-up interno en la señal, GND
//        fijo, capacidad booleana, sin requisitos): si alguien le saca el pull-up o la capacidad,
//        el generador dejaría de leerla o la leería sin pull-up.
//   ID   el hash fijado; por cada una de las dos cadenas da EXACTO la 2.10.0, sin la restricción de GPIO0
//        la 2.9.0, y sin eso ni las cuatro la 2.8.0 (prueba de que cada corte no tocó nada más).
//   PIN  se arma en ESP32 con un pin con pull-up; en GPIO34-39 el motor dice PIN_SIN_PULLUP_INTERNO
//        por esa pieza, igual que con el interruptor; en el UNO entra en D2.
//   VIS  se dibuja, con un ancla verificada por terminal (sin ancla la admisión no la da por buena).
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
// LO QUE NO PRUEBA: nada se probó en una placa, ni en el navegador, ni con el agente en
// conversación. Qué posición del SW-520D cierra el contacto no tiene fuente (SW520D-POSICION-01).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { canonicalizarCatalogo, proyeccionSemanticaCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { canonicalizar } = await import(join(REPO, "opencode/nucleo/canonico.ts"))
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
//
// REESCRITO OTRA VEZ en la llave con transistor (catálogo 2.11.0, 2026-12-05): decía «el activo es la
// 2.10.0», con `anterior` = 2.9.0. La 2.11.0 suma lo que dice `CATALOGO_FIJADO.sumaSobreAnterior`
// (la restricción `altoAlArrancar` y, en los cortes siguientes de la rama, sus piezas). El test sigue
// probando lo mismo, un escalón más abajo: quitando eso da EXACTO la 2.10.0; quitando además la
// restricción de GPIO0, la 2.9.0; y sin eso ni las cuatro, la 2.8.0. Las identidades viejas, literales.
//
// REESCRITO OTRA VEZ con el ventilador (catálogo 2.12.0, corte L6, 2026-12-05): `anterior` pasó a ser
// la 2.11.0 y `sumaSobreAnterior` quedó sólo con el ventilador. Lo que sumó la 2.11.0 (la restricción
// `altoAlArrancar` y las tres piezas de la llave) queda LITERAL acá, para seguir bajando escalón por
// escalón: sin el ventilador da EXACTO la 2.11.0; sin lo de la 2.11.0, la 2.10.0; y así hasta la 2.8.0.
//
// REESCRITO A PROPÓSITO otra vez en la lectura analógica, corte 1 (catálogo 2.11.0, 2026-12-04): el
// test afirmaba que el activo era la 2.10.0 y comparaba con `anterior`. El catálogo subió a 2.11.0
// (lectura analógica + potenciómetro) y `anterior` pasó a ser la 2.10.0, así que eso dejó de ser
// cierto. La cadena histórica sigue probándose igual, un eslabón más atrás: sin el potenciómetro ni
// el registro de curvas da EXACTO la 2.10.0, y desde ahí lo mismo que antes. Sin sacar el registro
// de curvas de la proyección, ninguna de las identidades viejas se podría reproducir.
//
// Y otra vez en el corte 2 (LDR suelta, catálogo 2.12.0, 2026-12-05): `anterior` pasó a ser la
// 2.11.0. Un eslabón más: sin la LDR da EXACTO la 2.11.0, y sin la LDR, el potenciómetro y el
// registro de curvas, la 2.10.0 (la LDR también saca su lectura analógica, así que hay que sacarla
// antes de quitar el registro).
//
// Y con el LM35 (su rama, catálogo 2.13.0, 2026-12-05): `anterior` pasó a ser la 2.12.0 analógica, y
// cada eslabón se calculaba sin el LM35 y sin la forma de curva que trajo.
//
// INTEGRACIÓN de las dos cadenas (catálogo 2.13.0, rama integracion/sesion-placa, 2026-12-05): los
// dos párrafos de arriba son de cadenas distintas que numeraron cada una su 2.11.0 y su 2.12.0. La
// 2.13.0 las une y `anterior` pasó a ser la 2.5.0 de main; `sumaSobreAnterior` ya no existe (ver
// `catalogo-fijado.mjs`). El test sigue bajando escalón por escalón, ahora por las DOS escaleras:
// quitando lo que dice `CATALOGO_FIJADO.puntasDeCadena` da EXACTO la punta de cada cadena, y desde
// ahí cada una baja con sus propios literales hasta la MISMA 2.10.0; después, la 2.9.0 y la 2.8.0.
// Con la integración del LM35 (catálogo 2.15.0, 2026-12-06) hay una tercera escalera: la punta del
// LM35 baja a la punta analógica sacando el LM35 y su forma de curva (`formasDeCurva`).
//
// La cadena del RCWL-1601 (feat/rcwl-1601-v2) reescribió este test por su lado, en la 2.16.0 (Echo en
// GPIO0: sin `bajoEnReposo` da EXACTO la 2.10.0) y en la 2.17.0 (sin el RCWL-1601 y sin el
// `umbralAltoDeEntrada` de las placas da EXACTO la 2.16.0). En la integración del RCWL-1601 (catálogo
// 2.18.0, 2026-12-06) eso es una cuarta escalera: su punta (2.17.0) baja a su 2.16.0 y de ahí a la
// MISMA 2.10.0 que las otras. Para las otras tres puntas, `quitar` saca además esos dos CAMPOS (de
// todos los terminales y de todas las placas): por eso `hashSin` suma `camposDeTerminal` y
// `camposDePlaca`, con la misma cuenta que hacía la rama del RCWL-1601 (`sinBajoEnReposo`, `sinUmbral`).
const LLAVE_2110 = Object.freeze({ version: "2.11.0", hash: "48f2cca3500b19de22c22cb6cf5b57973ce37dd91a868cdc01564d7be047aa03" })
const SUMADO_EN_LLAVE_2110 = Object.freeze({ restricciones: ["altoAlArrancar"], componentes: ["transistor-pn2222a", "diodo-1n4007", "buzzer-activo-5v"] })
const ANALOGICA_2110 = Object.freeze({ version: "2.11.0", hash: "134aa46f400eb61c67a8046a74b753a6e935e45e2d8c7b83dec3676c234980e0" })
const IDENTIDAD_2160 = Object.freeze({ version: "2.16.0", hash: "7522400acaf4bd1ebc4a33c777d05f21666affe97c19257ea699a0323be6b832" })
const IDENTIDAD_2100 = Object.freeze({ version: "2.10.0", hash: "982fa0cdd71604d4e6852111c5a383fad4a0719cec1f05e9072d58b31d9f7b80" })
const IDENTIDAD_290 = Object.freeze({ version: "2.9.0", hash: "adc0b20e718de2814add798a60b3418040f3e613aa7f49219c0f76a7508ff411" })
const IDENTIDAD_280 = Object.freeze({ version: "2.8.0", hash: "1e6c6925e95870bd14121e6a9c7d550018660a30852f813225d4a2bc62b23130" })
test("ID-1 el catálogo activo es el fijado; quitando lo de cada cadena da EXACTO la punta de la otra; cada punta baja por sus escalones hasta la misma 2.10.0 (la del RCWL-1601, por su 2.16.0); sin la restricción de GPIO0 la 2.9.0, y sin eso ni las cuatro la 2.8.0", () => {
  assert.equal(VERSION_CATALOGO_MINIMO, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  const sinRestricciones = (quitar, camposDePlaca) => PLACAS_CATALOGO_MINIMO.map((p) => ({ ...Object.fromEntries(Object.entries(p).filter(([k]) => !camposDePlaca.includes(k))), pines: p.pines.map((pin) => ({ ...pin, restricciones: pin.restricciones.filter((r) => !quitar.includes(r)) })) }))
  const datos = (componentes, placas) => ({ version: VERSION_CATALOGO_MINIMO, componentes, placas, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } })
  /** Hash de la proyección semántica sin las piezas, restricciones, registros, formas de curva y campos (de terminal y de placa) que se le digan. */
  const hashSin = ({ componentes = [], restricciones = [], registros = [], formasDeCurva = [], camposDeTerminal = [], camposDePlaca = [] } = {}) => {
    const piezas = COMPONENTES_CATALOGO_MINIMO.filter((c) => !componentes.includes(c.id)).map((c) => ({ ...c, terminales: c.terminales.map((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !camposDeTerminal.includes(k)))) }))
    const proyeccion = proyeccionSemanticaCatalogo(datos(piezas, sinRestricciones(restricciones, camposDePlaca)))
    for (const r of registros) delete proyeccion[r]
    if (proyeccion.curvasAnalogicas) proyeccion.curvasAnalogicas = Object.fromEntries(Object.entries(proyeccion.curvasAnalogicas).filter(([forma]) => !formasDeCurva.includes(forma)))
    return sha256Hex(canonicalizar(proyeccion))
  }
  const hashDe = (componentes, placas = PLACAS_CATALOGO_MINIMO) => sha256Hex(canonicalizarCatalogo(datos(componentes, placas)))
  const unir = (...quitas) => Object.fromEntries(["componentes", "restricciones", "registros", "formasDeCurva", "camposDeTerminal", "camposDePlaca"].map((k) => [k, quitas.flatMap((q) => q[k] ?? [])]))
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO), K.catalogo.hash, "control: sin tocar nada da el hash activo")
  assert.equal(hashSin(), K.catalogo.hash, "control: la proyección sin quitar nada da el hash activo")
  const { llave, analogica, lm35, rcwl } = CATALOGO_FIJADO.puntasDeCadena
  // Escalera del RCWL-1601 (integración del RCWL-1601, catálogo 2.18.0, 2026-12-06): su punta (2.17.0)
  // → sin el RCWL-1601 ni el umbral de alto, su 2.16.0 → sin `bajoEnReposo`, la 2.10.0.
  assert.equal(hashSin(rcwl.quitar), rcwl.hash, "la 2.18.0 sólo le sumó a la punta del RCWL-1601 lo de las otras cadenas")
  const rcwl2160 = unir(rcwl.quitar, { componentes: ["rcwl1601"], camposDePlaca: ["umbralAltoDeEntrada"] })
  assert.equal(hashSin(rcwl2160), IDENTIDAD_2160.hash, "la 2.17.0 sólo sumó el RCWL-1601 y el umbral de alto")
  assert.equal(hashSin(unir(rcwl2160, { camposDeTerminal: ["bajoEnReposo"] })), IDENTIDAD_2100.hash, "la 2.16.0 sólo sumó `bajoEnReposo`")
  // Escalera del LM35 (integración del LM35, catálogo 2.15.0, 2026-12-06): su punta (2.13.0) → sin el
  // LM35 ni su forma de curva, la punta analógica (2.12.0). Es la cuenta que hacía este test en la rama
  // del LM35 (`hashPrevioAlLm35`), ahora desde la punta de su cadena.
  assert.equal(hashSin(lm35.quitar), lm35.hash, "la 2.15.0 sólo le sumó a la punta del LM35 lo de la cadena de la llave")
  assert.equal(hashSin(unir(lm35.quitar, { componentes: ["lm35"], formasDeCurva: ["lineal-en-tension"] })), analogica.hash, "la 2.13.0 del LM35 sólo sumó el LM35 y su forma de curva")
  // Escalera de la llave: punta (2.12.0) → sin el ventilador, su 2.11.0 → sin lo de su 2.11.0, la 2.10.0.
  assert.equal(hashSin(llave.quitar), llave.hash, "la 2.13.0 sólo le sumó a la punta de la llave lo de la cadena analógica")
  const llave2110 = unir(llave.quitar, { componentes: ["ventilador-5v"] })
  assert.equal(hashSin(llave2110), LLAVE_2110.hash, "la 2.12.0 de la llave sólo sumó el ventilador")
  assert.equal(hashSin(unir(llave2110, SUMADO_EN_LLAVE_2110)), IDENTIDAD_2100.hash, "la 2.11.0 de la llave sólo sumó la restricción y las tres piezas")
  // Escalera analógica: punta (2.12.0) → sin la LDR, su 2.11.0 → sin el potenciómetro ni el registro de curvas, la 2.10.0.
  assert.equal(hashSin(analogica.quitar), analogica.hash, "la 2.13.0 sólo le sumó a la punta analógica lo de la cadena de la llave")
  const analogica2110 = unir(analogica.quitar, { componentes: ["ldr"] })
  assert.equal(hashSin(analogica2110), ANALOGICA_2110.hash, "la 2.12.0 analógica sólo sumó la LDR")
  const comun2100 = unir(analogica2110, { componentes: ["potenciometro"], registros: ["curvasAnalogicas"] })
  assert.equal(hashSin(comun2100), IDENTIDAD_2100.hash, "la 2.11.0 analógica sólo sumó la lectura analógica y el potenciómetro")
  // Desde la 2.10.0, lo de siempre.
  const sin290 = unir(comun2100, { restricciones: ["arranqueEnBajoSinPrograma"] })
  assert.equal(hashSin(sin290), IDENTIDAD_290.hash, "la 2.10.0 sólo sumó la restricción de GPIO0")
  assert.equal(hashSin(unir(sin290, { componentes: FAMILIA })), IDENTIDAD_280.hash, "la 2.9.0 sólo sumó las cuatro")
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
