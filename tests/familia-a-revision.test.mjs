// CK-FAMILIA-A — las cuatro piezas de contacto seco quedan revisadas en ESP32 DevKit V1.
//   sensor-inclinacion (SW-520D) · final-de-carrera · reed · boya
//
// QUÉ CAMBIÓ. El 2026-12-04 el dueño (Alejandro Palestrini) escribió «sí, firmo las cuatro con las
// cuatro recomendaciones» sobre REVISION-FAMILIA-A-ESP32.md (~/tecnia-bot-docs/catalogo-30/revisiones,
// sha256 7fb422cc352c56677c1be77f2f4fa5c6cc9d401bd5ede126e8e903b9d5646e5b): el texto base de §2 y la
// fila de cada pieza de §3, literales. `opencode/conocimiento/anexos/revision-electrica.ts` gana
// cuatro pares (pieza, esp32-devkit-v1). Es dato de madurez: el hash del catálogo no cambia por
// ellas (cambió después, a 2.10.0, por la restricción de GPIO0: ver `familia-a-gpio0.test.mjs`).
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa (cada una se mutó después del commit):
//   1. cada par existe, es uno solo y lo firma una persona          → sacar el par, vaciar `revisadoPor`, poner `auto`
//   2. el texto de cada par es EXACTAMENTE el firmado (sha256)       → tocar una letra del texto
//   3. el texto conserva sus fragmentos clave (base y fila)          → cambiar un fragmento de cada pieza
//   4. lo que el texto base dice que HACE Tecnia Bot es lo que hace  → cambiar el texto o el motor
//   5. `generabilidad` las lista en ESP32 y no en el UNO              → sacar un par, o revisar de más
//
// SOBRE EL PUNTO 2. El sha256 está calculado sobre el texto del anexo, que se comparó una vez contra
// el documento firmado (el documento vive fuera del repo; este test no lo lee): base de §2 con sus
// renglones unidos por un espacio, y la fila de §3 en prosa, «<columna>: <celda>.», sin las marcas
// de Markdown. Si alguien cambia el texto, aunque sea para mejorarlo, se pone rojo: un texto firmado
// no se mejora, se vuelve a firmar.
//
// SOBRE EL PUNTO 4. El texto base dice cosas de Tecnia Bot, no sólo de la pieza: qué bloquea, qué
// avisa, que el programa no filtra rebotes. Cada una se ata acá al motor real.
//
// REESCRITO A PROPÓSITO en el commit que bloquea GPIO0 (catálogo 2.10.0, mismo día). La base decía
// «Tecnia Bot hoy sólo lo informa como pin de strapping, no lo bloquea (deuda FAMA-GPIO0-01)» y 4b
// la ataba al motor (GPIO0 daba sólo PIN_STRAPPING info). Al bloquear GPIO0 para un contacto
// (recomendación 2), 4b se puso rojo, como estaba previsto, y la frase se llevó al dueño en vez de
// corregirla en silencio. Firmó la corrección («a: firmo la frase corregida»,
// DECISIONES-HUMANAS-2026-12-04.md): «Tecnia Bot lo bloquea para cualquier terminal que pida pull-up
// interno (PIN_ARRANQUE_CON_CONTACTO), lo que cierra la deuda FAMA-GPIO0-01.» Cambiaron los cuatro
// sha256 y el de la base (comparados otra vez contra el documento, con sólo esa oración
// reemplazada), el fragmento de 3 y 4b, que ahora ata la frase nueva al motor: con cada pieza en
// GPIO0 el motor da PIN_ARRANQUE_CON_CONTACTO, que bloquea, por ESE código.
//
// LO QUE ESTE ARCHIVO NO PRUEBA. Nada se probó en una placa: la prueba de la familia es el SW-520D en
// GPIO18 con el LED en GPIO4 (§5 del documento). Los rótulos de las piezas siguen PROPUESTOS.

import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { admitirComponente, compatibilidadRevisada, esRevisorHumano, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const FAMILIA = ["sensor-inclinacion", "final-de-carrera", "reed", "boya"]
const sha256 = (s) => createHash("sha256").update(s, "utf8").digest("hex")

const FIRMA = {
  "sensor-inclinacion": "revisión humana de Alejandro Palestrini (CK-FAMILIA-A, Inclinación SW-520D en ESP32 DevKit V1, 2026-12-04)",
  "final-de-carrera": "revisión humana de Alejandro Palestrini (CK-FAMILIA-A, Final de carrera en ESP32 DevKit V1, 2026-12-04)",
  reed: "revisión humana de Alejandro Palestrini (CK-FAMILIA-A, Reed switch en ESP32 DevKit V1, 2026-12-04)",
  boya: "revisión humana de Alejandro Palestrini (CK-FAMILIA-A, Boya (interruptor de nivel) en ESP32 DevKit V1, 2026-12-04)",
}
/** sha256 del texto de cada par, tal como se comparó contra el documento firmado. */
const SHA256_DEL_TEXTO = {
  "sensor-inclinacion": "202b984b398a746f4bd3535c244a61cf1b4638a3517d1ee13181dc28444e3662",
  "final-de-carrera": "c1cb1d8225511a4e21524aca2804cf5fb0c2792f9461ebe1c4ab86f09aa3b863",
  reed: "b27cd3213dbc8c18c4968ca4435d319917432e890131aa5dd710db28c7a815f1",
  boya: "8f140ef2f5401a393b5a44e0034f158e5b04bb6d005c61196ea6cb2b57972d55",
}
/** sha256 del texto base (§2 con la oración de GPIO0 corregida y firmada), el mismo en las cuatro. */
const SHA256_DE_LA_BASE = "4923f4bb59b2b34585205ae5196e3b5524786b985f8b4c747bd050ad5f39399f"

const esElPar = (tipo, placa = ESP32) => (r) => r.tipo === tipo && r.placa === placa
const revisionDe = (tipo) => REVISIONES_DE_COMPONENTE.find(esElPar(tipo))
const anexoCon = (cambiar) => ({ placas: REVISIONES_DEL_ANEXO.placas, componentes: cambiar(REVISIONES_DEL_ANEXO.componentes) })
/** La base es todo lo que va antes de « Fila A<n>, ». */
const baseDe = (evidencia) => evidencia.slice(0, evidencia.search(/ Fila A\d, /))

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops) {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-familia-a-revision", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const cerrado = (tipo) => K.estadosDeEntrada(tipo).find((e) => e.valor === "verdadero").condicion
/** ESP32 + la pieza (cmp-0) en `pin` + LED (cmp-1, GPIO4) con su resistencia (cmp-2) + «mientras esté cerrado, encender». */
const conRegla = (tipo, pin) =>
  proyecto([
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: "GPIO4" }],
    ["Conectar", { desde: { componente: "cmp-2", terminal: "a" }, hasta: { componente: "cmp-1", terminal: "anodo" } }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...cerrado(tipo) }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ])
/** Los motivos que el motor da por el pin de la señal de la pieza. */
const motivosDelPin = (tipo, pin) => validarProyecto(conRegla(tipo, pin), K.catalogo).filter((m) => m.datos?.pin === pin && m.datos?.terminal === "senal")
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo

// ════════════════════════════════════════════════════════════════════════════════════
// 1-3. El anexo: quién firmó y qué firmó
// ════════════════════════════════════════════════════════════════════════════════════

for (const tipo of FAMILIA) {
  test(`1. (${tipo}, esp32) tiene UNA revisión, firmada por una persona, y el par queda revisado por ella`, () => {
    const revisiones = REVISIONES_DE_COMPONENTE.filter(esElPar(tipo))
    assert.equal(revisiones.length, 1)
    assert.equal(revisiones[0].revisadoPor, FIRMA[tipo])
    assert.equal(esRevisorHumano(revisiones[0].revisadoPor), true)
    assert.equal(compatibilidadRevisada(tipo, ESP32), true)
    assert.equal(admitirComponente(K, tipo).officiallySupported, true)
    // Es ESE par el que lo sostiene: sin él, o con un revisor vacío o automático, se cae.
    assert.equal(compatibilidadRevisada(tipo, ESP32, anexoCon((cs) => cs.filter((r) => !esElPar(tipo)(r)))), false)
    for (const malo of ["", "auto"]) {
      assert.equal(compatibilidadRevisada(tipo, ESP32, anexoCon((cs) => cs.map((r) => (esElPar(tipo)(r) ? { ...r, revisadoPor: malo } : r)))), false, `revisadoPor = "${malo}"`)
    }
    // Y en el UNO no hay ninguna: la firma es sólo para ESP32 DevKit V1.
    assert.deepEqual(REVISIONES_DE_COMPONENTE.filter(esElPar(tipo, UNO)), [])
    assert.equal(compatibilidadRevisada(tipo, UNO), false)
  })
}

test("2. el texto de cada par es EXACTAMENTE el que se comparó contra el documento firmado (sha256), y empieza por la MISMA base", () => {
  for (const tipo of FAMILIA) {
    const { evidencia } = revisionDe(tipo)
    assert.equal(sha256(evidencia), SHA256_DEL_TEXTO[tipo], `${tipo}: el texto firmado cambió`)
    assert.equal(sha256(baseDe(evidencia)), SHA256_DE_LA_BASE, `${tipo}: la base cambió`)
  }
  // Control del instrumento: una letra de más cambia el sha256 (si no, el test de arriba no diría nada).
  assert.notEqual(sha256(revisionDe("reed").evidencia + " "), SHA256_DEL_TEXTO.reed)
})

// Lo que la base no puede perder: los números, lo que dice que Tecnia Bot hace o no hace, las
// deudas y lo que no cubre. Mismo enfoque que `uno-revision-basica.test.mjs` (punto 3).
const FRAGMENTOS_DE_LA_BASE = [
  "texto base; vale junto con la fila de cada pieza en la tabla de diferencias, nunca solo",
  "sin alimentación, sin LED y sin electrónica propia",
  "No cubre el Arduino UNO ni módulos con plaquita",
  "La pieza no se conecta a 3V3, a VIN ni a ningún riel; sólo a un GPIO y a GND.",
  "≈45 kΩ típ., Espressif, ESP32 Series Datasheet v5.3, Tabla 5-3",
  "estadoBooleano verdadero = contacto cerrado",
  "≈3,3 V / 45 kΩ ≈ 73 µA",
  "Tecnia Bot los bloquea con PIN_SIN_PULLUP_INTERNO",
  "GPIO6–11 (flash; bloqueados)",
  "GPIO0 no se usa para un contacto",
  "el ESP32 entra en modo de descarga en vez de correr el programa",
  "Tecnia Bot lo bloquea para cualquier terminal que pida pull-up interno (PIN_ARRANQUE_CON_CONTACTO), lo que cierra la deuda FAMA-GPIO0-01.",
  "GPIO1 y GPIO3 conservan su advertencia",
  "el programa no filtra rebotes",
  "nunca va en serie con un motor, una lámpara ni nada alimentado",
  "FAMA-CARGA-MINIMA-01",
  "FAMA-REBOTE-01",
  "No se probó en una placa real.",
  "a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf",
]
const FRAGMENTOS_DE_LA_FILA = {
  "sensor-inclinacion": [
    "Fila A1, Inclinación SW-520D.",
    "XKB SW-520DS-AB12G",
    "No cubre el módulo KY-020/Educabot con plaquita ni el SW-420 de vibración",
    "< 12 V, < 20 mA — EXTRAÍDO (XKB)",
    "más de 10° por debajo de la horizontal",
    "el contacto abre y cierra varias veces — INFERIDO",
    "A1-ORIENTACION-01",
    "A1-FABRICANTE-01",
    "46a64c1b458ecb427a41ad9fd0ed54ef6539a4e0f2fba8a4e1c529e8b902101d",
    "Veredicto de la fila: FIRMABLE.",
  ],
  "final-de-carrera": [
    "Fila A2, Final de carrera.",
    "normalmente abierto (Adafruit 818)",
    "sólo cableando C y NO; la NC queda libre",
    "250 V AC / 6 A",
    "la lógica queda al revés (verdadero = suelto); no daña nada — INFERIDO",
    "Rebote: NO ENCONTRADO",
    "A2-NO-NC-01",
    "A2-CARGA-MINIMA-01",
    "0e80c3e6a2e227efc2ba48ba899d63afb202f35e711365eface3ff28210dfda1",
    "la de tres, con la condición C + NO",
  ],
  reed: [
    "Fila A3, Reed switch.",
    "Hamlin MDSR-4",
    "ni reeds normalmente cerrados o inversores",
    "conmuta hasta 200 V DC y 0,5 A",
    "Cierra en 0,6 ms máx., abre en 0,2 ms máx.",
    "A qué distancia del imán cierra: NO ENCONTRADO",
    "vidrio frágil",
    "A3-DISTANCIA-01",
    "918efe373847df8967cd18f01ded9471973e754708cde1cabd0b6c25bba7a6ae",
    "Veredicto de la fila: FIRMABLE.",
  ],
  boya: [
    "Fila A4, Boya (interruptor de nivel).",
    "Seeed Studio 311120001 «Water level switch»",
    "ni boyas que manejan una bomba directo",
    "conmuta hasta 100 V DC y 0,5 A",
    "EXTRAÍDO (Seeed, ficha publicada por Core)",
    "Qué nivel de agua es «cerrado» según cómo se monte: NO ENCONTRADO",
    "el ESP32, la protoboard y los empalmes no — INFERIDO",
    "A4-FUENTE-01",
    "A4-MONTAJE-01",
    "4ef48463901e5543e82bf841e9affb7d619808ac61f92315a7a2921f2bdf0078",
    "FIRMABLE CON CONDICIÓN",
  ],
}

for (const tipo of FAMILIA) {
  test(`3. el texto firmado de «${tipo}» conserva sus fragmentos clave (base y fila)`, () => {
    const { evidencia } = revisionDe(tipo)
    for (const f of FRAGMENTOS_DE_LA_BASE) assert.ok(baseDe(evidencia).includes(f), `${tipo}: la base perdió: ${f}`)
    for (const f of FRAGMENTOS_DE_LA_FILA[tipo]) assert.ok(evidencia.slice(baseDe(evidencia).length).includes(f), `${tipo}: la fila perdió: ${f}`)
    // La fila de una pieza no se cuela en otra.
    for (const otra of FAMILIA.filter((t) => t !== tipo)) assert.ok(!evidencia.includes(FRAGMENTOS_DE_LA_FILA[otra][0]), `${tipo} trae la fila de ${otra}`)
  })
}

// ════════════════════════════════════════════════════════════════════════════════════
// 4. Lo que el texto base dice que Tecnia Bot HACE, contra el motor
// ════════════════════════════════════════════════════════════════════════════════════

test("4a. «GPIO34–39 … Tecnia Bot los bloquea con PIN_SIN_PULLUP_INTERNO» y «GPIO6–11 (flash; bloqueados)»", () => {
  for (const tipo of FAMILIA) {
    for (const pin of ["GPIO34", "GPIO35", "GPIO36", "GPIO39"]) {
      assert.deepEqual(motivosDelPin(tipo, pin).filter((m) => m.severidad === "blocking").map((m) => m.codigo), ["PIN_SIN_PULLUP_INTERNO"], `${tipo} en ${pin}`)
      assert.equal(listo(conRegla(tipo, pin)), false, `${tipo} en ${pin}`)
    }
    for (const pin of ["GPIO6", "GPIO11"]) {
      assert.ok(motivosDelPin(tipo, pin).some((m) => m.codigo === "PIN_FLASH_RESERVADO" && m.severidad === "blocking"), `${tipo} en ${pin}`)
      assert.equal(listo(conRegla(tipo, pin)), false, `${tipo} en ${pin}`)
    }
  }
})

test("3b. la frase vieja de GPIO0 («no lo bloquea») no vuelve a ningún texto: prometía algo que el motor ya no hace", () => {
  for (const tipo of FAMILIA) assert.ok(!revisionDe(tipo).evidencia.includes("no lo bloquea"), tipo)
})

// REESCRITO A PROPÓSITO (ver el encabezado, punto 4): afirmaba «GPIO0 da PIN_STRAPPING info y nada
// que bloquee», atado a la frase vieja. Ahora ata la frase firmada nueva.
test("4b. «Tecnia Bot lo bloquea para cualquier terminal que pida pull-up interno (PIN_ARRANQUE_CON_CONTACTO)»: con cada pieza en GPIO0 el motor da ESE código, bloqueante, y el proyecto no queda listo", () => {
  for (const tipo of FAMILIA) {
    assert.equal(K.terminales(tipo).find((t) => t.id === "senal").requierePullUpInterno, true, `${tipo}: la frase habla de terminales que piden pull-up interno`)
    assert.deepEqual(motivosDelPin(tipo, "GPIO0").map((m) => [m.codigo, m.severidad, m.clasificacion]), [["PIN_ARRANQUE_CON_CONTACTO", "blocking", "representable"], ["PIN_STRAPPING", "info", "representable"]], tipo)
    assert.equal(listo(conRegla(tipo, "GPIO0")), false, tipo)
  }
})

test("4c. «GPIO1 y GPIO3 conservan su advertencia (carga del programa y monitor serie)»: PIN_UART_USB de severidad warning", () => {
  for (const tipo of FAMILIA) {
    for (const pin of ["GPIO1", "GPIO3"]) {
      assert.deepEqual(motivosDelPin(tipo, pin).map((m) => [m.codigo, m.severidad, m.datos.impacto]), [["PIN_UART_USB", "warning", "carga del programa y Monitor Serie"]], `${tipo} en ${pin}`)
    }
  }
})

test("4d. «el programa no filtra rebotes»: lee el nivel del pin en cada vuelta del loop, sin esperas ni tiempos", () => {
  for (const tipo of FAMILIA) {
    const r = generarPrograma(conRegla(tipo, "GPIO18"), K)
    assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r.error ?? null)}`)
    const cpp = r.archivos["src/main.cpp"]
    assert.match(cpp, /static float leer_cmp_0_estadoBooleano\(\) \{\n {2}return digitalRead\(PIN_CMP_0_SENAL\) == LOW \? 1\.0f : 0\.0f;\n\}/, tipo)
    assert.doesNotMatch(cpp, /millis|micros|delay/, `${tipo}: un filtro de rebote necesita medir tiempo`)
  }
})

test("4e. «la pieza no se conecta a 3V3, a VIN ni a ningún riel; sólo a un GPIO y a GND» y «Límite por proyecto: ninguno»", () => {
  for (const tipo of FAMILIA) {
    assert.deepEqual(K.terminales(tipo).map((t) => [t.id, t.electrica, t.destinoFijo ?? null]), [["senal", "digital", null], ["gnd", "riel-fijo", "GND"]], tipo)
    assert.equal(K.tipoComponente(tipo).maximoPorProyecto, undefined, tipo)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// 5. Generabilidad e identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("5. `generabilidad` las lista en ESP32 y no en el UNO, y el motivo del UNO es la revisión del par", () => {
  const g = generabilidad(K)
  for (const tipo of FAMILIA) {
    const de = g.componentes.find((c) => c.tipo === tipo)
    assert.deepEqual(de.generableEn, [ESP32], tipo)
    assert.deepEqual(de.porPlaca.find((a) => a.placa === ESP32), { placa: ESP32, admitido: true, problemas: [] }, tipo)
    assert.deepEqual(de.porPlaca.find((a) => a.placa === UNO), { placa: UNO, admitido: false, problemas: [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`] }, tipo)
    assert.deepEqual(de.capacidades.map((c) => [c.capacidad, c.generableEn]), [["estadoBooleano", [ESP32]]], tipo)
  }
})

// REESCRITO A PROPÓSITO: decía «sigue la 2.9.0 fijada». Las revisiones siguen sin tocar la
// identidad; el catálogo subió a 2.10.0 por la restricción de GPIO0, que es otro dato.
// REESCRITO OTRA VEZ en la llave con transistor (2.11.0): el literal «2.10.0» ataba este test a una
// versión que no es la suya. Lo que prueba es que las revisiones no mueven la identidad: el catálogo
// activo es el FIJADO, sea cual sea su número (la versión la protegen `catalogo-fijado.mjs` y sus tests).
// La cadena analógica, por su lado, movía el literal («2.11.0», después «2.12.0»). En la integración
// (2.13.0, 2026-12-05) queda la forma de la llave, sin literal: el literal de la analógica era el de
// una 2.12.0 que acá no es el catálogo activo.
// La rama del LM35 lo movió a «2.13.0» (la suya). En la integración del LM35 (2.15.0, 2026-12-06)
// sigue sin literal, por la misma razón: esa 2.13.0 tampoco es el catálogo activo.
// La rama del RCWL-1601 lo movió a «2.16.0» (por `bajoEnReposo` del Echo del HC-SR04: tampoco es una
// revisión) y a «2.17.0» (por una pieza nueva, el RCWL-1601: tampoco). En la integración del RCWL-1601
// (2.18.0, 2026-12-06) sigue sin literal, por la misma razón que la del LM35.
test("5b. las revisiones no tocan la identidad del catálogo: es la fijada (la mueven otros datos, no ellas)", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
})
