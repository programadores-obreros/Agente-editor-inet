// CK-FAMILIA-C — la llave con transistor y el buzzer quedan revisados en ESP32 DevKit V1.
//   buzzer-activo-5v (fila C3) · transistor-pn2222a (fila C5) · diodo-1n4007 (fila C6)
//
// QUÉ CAMBIÓ. El 2026-12-05 el dueño (Alejandro Palestrini) escribió «sí, firmo la base de la llave y
// las tres filas: buzzer, transistor y diodo» sobre FIRMA-FAMILIA-C-ESP32-BUZZER.md
// (~/tecnia-bot-docs/catalogo-30/revisiones, sha256
// 7ca989c49df5634d93d61562a14986a534e234f6a86d0073c25f3e42e137206e): el texto base de §1 y las filas
// C3, C5 y C6 de §2, literales. `opencode/conocimiento/anexos/revision-electrica.ts` gana tres pares
// (pieza, esp32-devkit-v1). Es dato de madurez: el hash del catálogo NO cambia (2.11.0). La
// resistencia de 330 Ω de la base usa el par `resistencia`/ESP32 que ya existía: no lleva fila.
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe cada cosa (cada una se mutó después del commit):
//   1. cada par existe, es uno solo y lo firma una persona          → sacar el par, vaciar `revisadoPor`, poner `auto`
//   2. el texto de cada par es EXACTAMENTE el firmado (sha256)       → tocar una letra (una coma de la base)
//   3. el texto conserva sus fragmentos clave (base y fila)          → cambiar un fragmento de la base o de cada fila
//   4. lo que el texto base dice que HACE Tecnia Bot es lo que hace  → cambiar el texto o el motor
//   5. con el ANEXO REAL, «pulsador en GPIO18 + buzzer por llave en GPIO25» genera programa, con el
//      BAJO escrito antes de `pinMode`; sin el par del transistor, o sin el del diodo, no genera
//                                                                    → sacar un par, o cambiar el orden del setup
//   6. `generabilidad` las lista en ESP32 y no en el UNO              → sacar un par, o revisar de más
//
// SOBRE EL PUNTO 2. El sha256 está calculado sobre el texto del anexo, que se comparó una vez con un
// script contra el documento firmado (el documento vive fuera del repo; este test no lo lee): los
// renglones del bloque de §1 unidos por un espacio, seguidos del bloque de la fila de §2 tal cual (ya
// venía en prosa, empezando por un espacio). Los bloques firmados no traían marcas de Markdown: no se
// sacó nada. Si alguien cambia el texto, aunque sea para mejorarlo, se pone rojo: un texto firmado no
// se mejora, se vuelve a firmar.
//
// SOBRE EL PUNTO 4. El texto base dice cosas de Tecnia Bot, no sólo de las piezas: que la pieza no
// va al pin, que el emisor y el cátodo van fijos, qué falta de la llave deja el proyecto sin programa,
// que no comprueba el valor de la resistencia, qué pines bloquea (y con qué nombre), que el programa
// escribe el BAJO antes de hacer salida el pin, que no suma corrientes. Cada una se ata acá al motor
// real (la tabla §3 del documento dice en qué línea vive cada una). Dos nombres del código están en el
// texto firmado (PIN_ACTIVA_CARGA_AL_ARRANCAR y LLAVE-RBASE-VALOR-01): si cambian, vuelve a firma.
//
// LO QUE ESTE ARCHIVO NO PRUEBA. Nada se probó en una placa: la prueba es el buzzer en GPIO25 sobre
// el montaje de la familia A, con las tres condiciones de la firma (buzzer del aula de 5 V y ≤ 30 mA;
// transistor identificado antes de armar; VIN ≥ 4,3 V medido). Los textos del alumno (aviso
// `patas-segun-modelo`, motivos de la llave, nombres de las piezas) siguen PROPUESTOS.
//
// FILA C7, EL VENTILADOR (2026-12-05). El dueño escribió «sí al merge del LED con CI verde, sí al
// texto, y firmo la analógica y el ventilador» sobre FIRMA-FAMILIA-C-ESP32-VENTILADOR.md (misma
// carpeta, sha256 193a14dc4c859e95b51d168f72653f9b35b8670c06a3a08fa452cd0afbf2e734): la fila de §a,
// literal, sobre la MISMA base ya firmada. El par (ventilador-5v, esp32-devkit-v1) entra a FAMILIA y
// pasa por 1, 1b, 2, 3, 3b y 6 igual que los otros tres. REESCRITO a propósito: 1b ahora espera cuatro
// pares con «CK-FAMILIA-C» (eran tres); 5b deja de recorrer FAMILIA y recorre la llave del BUZZER
// (su ejemplo no tiene ventilador: sacar ese par no cambiaría nada y el test lo daría por bueno sin
// medirlo); 4e mira los niveles y el límite de las DOS cargas. El ventilador tiene sus propios 5c y 5d
// en GPIO26. La prueba en placa del ventilador (GPIO26, VIN ≥ 4,3 V y colector-emisor ≤ 0,8 V girando,
// que la placa no se reinicie, rotor trabado ≤ 5 s) no se hizo.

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
const { hashDeLaPunta } = await import(join(REPO, "tests/fixtures/puntas-de-cadena.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const BUZZER = "buzzer-activo-5v"
const TRANSISTOR = "transistor-pn2222a"
const DIODO = "diodo-1n4007"
const VENTILADOR = "ventilador-5v"
const FAMILIA = [BUZZER, TRANSISTOR, DIODO, VENTILADOR]
/** Las piezas del ejemplo del buzzer (5, 5b): el ventilador no está en él. */
const LLAVE_DEL_BUZZER = [BUZZER, TRANSISTOR, DIODO]
const sha256 = (s) => createHash("sha256").update(s, "utf8").digest("hex")

const FIRMA = {
  [BUZZER]: "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Buzzer activo suelto en ESP32 DevKit V1, 2026-12-05)",
  [TRANSISTOR]: "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Transistor NPN PN2222A en ESP32 DevKit V1, 2026-12-05)",
  [DIODO]: "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Diodo 1N4007 en ESP32 DevKit V1, 2026-12-05)",
  [VENTILADOR]: "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Ventilador de 5 V en ESP32 DevKit V1, 2026-12-05)",
}
/** sha256 del texto de cada par, tal como se comparó contra el documento firmado. */
const SHA256_DEL_TEXTO = {
  [BUZZER]: "b792afef81bb0288a7bfac5fe09bd3f42b0bf73caf7cd495c083c1bd580f6c9b",
  [TRANSISTOR]: "0ed85904764c29ff8e258d6d65f9b0baad24501266a0206aa3900d7f9c830f87",
  [DIODO]: "7b9306275fc97ac551c69ce6729db388383e8bfb643857709411c60a9398e903",
  // Comparado con un script contra FIRMA-FAMILIA-C-ESP32-VENTILADOR.md (§a, bloque tal cual) más la base
  // de FIRMA-FAMILIA-C-ESP32-BUZZER.md (§1, renglones unidos por un espacio): idéntico, 9535 caracteres.
  [VENTILADOR]: "6e83bdf8ca2a9b4015c8a12a06e5a7fe390b00cb1b68b971d236cad53521c300",
}
/** sha256 del texto base (§1), el mismo en las cuatro. */
const SHA256_DE_LA_BASE = "f17f86ab3d9c61bb11032342bd72f48276ef80d91015de0685dc9344dd3db35e"

const esElPar = (tipo, placa = ESP32) => (r) => r.tipo === tipo && r.placa === placa
const revisionDe = (tipo) => REVISIONES_DE_COMPONENTE.find(esElPar(tipo))
const anexoCon = (cambiar) => ({ placas: REVISIONES_DEL_ANEXO.placas, componentes: cambiar(REVISIONES_DEL_ANEXO.componentes) })
const sinElPar = (tipo) => anexoCon((cs) => cs.filter((r) => !esElPar(tipo)(r)))
/** La base es todo lo que va antes de « Fila C<n>, ». */
const baseDe = (evidencia) => evidencia.slice(0, evidencia.search(/ Fila C\d, /))

/** Proyecto real por las operaciones del Engine (piezas primero: los ids salen de un contador común). */
function proyecto(opsEnOrdenDeLectura) {
  const esPieza = (op) => op[0] === "SetPlaca" || op[0] === "AgregarComponente"
  const ops = [...opsEnOrdenDeLectura.filter(esPieza), ...opsEnOrdenDeLectura.filter((op) => !esPieza(op))]
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-familia-c-revision", ahora: () => "2026-12-05T00:00:00.000Z" })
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
const REGLA = ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "encender" } } }]

// cmp-0 pulsador (GPIO18), cmp-1 buzzer (pin de la llave), cmp-2 transistor, cmp-3 resistencia, cmp-4 diodo.
const PIEZAS = (pin) => [
  ["SetPlaca", { placa: ESP32 }],
  agregar("pulsador"),
  agregar(BUZZER),
  agregar(TRANSISTOR),
  agregar("resistencia"),
  agregar(DIODO),
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO18" }],
  ["AsignarPin", { componente: "cmp-1", terminal: "llave", pin }],
]
const COLECTOR = unir("cmp-1", "llave", "cmp-2", "colector")
const BASE = unir("cmp-2", "base", "cmp-3", "a")
const ANODO = unir("cmp-1", "llave", "cmp-4", "anodo")
/** «Mientras el pulsador esté presionado, el buzzer suena», con la llave bien armada. */
const ejemplo = (pin = "GPIO25") => proyecto([...PIEZAS(pin), COLECTOR, BASE, ANODO, REGLA])
/** Lo mismo con el ventilador en el lugar del buzzer (cmp-1), en GPIO26: «mientras esté presionado, gira». */
const conVentilador = (ops) => ops.map((op) => (op[0] === "AgregarComponente" && op[1].tipo === BUZZER ? agregar(VENTILADOR) : op))
const ejemploVentilador = (pin = "GPIO26") => proyecto(conVentilador([...PIEZAS(pin), COLECTOR, BASE, ANODO, REGLA]))
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo
const bloqueantes = (p) => validarProyecto(p, K.catalogo).filter((m) => m.severidad === "blocking")
const lineasDe = (r) => r.archivos["src/main.cpp"].split("\n")
const bloque = (r, cabeza) => {
  const l = lineasDe(r)
  const desde = l.indexOf(cabeza)
  return l.slice(desde, l.indexOf("}", desde) + 1)
}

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
    assert.ok(CATALOGO_FIJADO.oficiales.includes(tipo), `${tipo} entra a oficiales como resultado derivado`)
    // Es ESE par el que lo sostiene: sin él, o con un revisor vacío o automático, se cae.
    assert.equal(compatibilidadRevisada(tipo, ESP32, sinElPar(tipo)), false)
    for (const malo of ["", "auto"]) {
      assert.equal(compatibilidadRevisada(tipo, ESP32, anexoCon((cs) => cs.map((r) => (esElPar(tipo)(r) ? { ...r, revisadoPor: malo } : r)))), false, `revisadoPor = "${malo}"`)
    }
    // Y en el UNO no hay ninguna: la firma es sólo para ESP32 DevKit V1.
    assert.deepEqual(REVISIONES_DE_COMPONENTE.filter(esElPar(tipo, UNO)), [])
    assert.equal(compatibilidadRevisada(tipo, UNO), false)
  })
}

test("1b. la resistencia de la base no lleva fila nueva: usa el par `resistencia`/ESP32 que ya existía", () => {
  const deLaResistencia = REVISIONES_DE_COMPONENTE.filter(esElPar("resistencia"))
  assert.equal(deLaResistencia.length, 1)
  assert.ok(!deLaResistencia[0].revisadoPor.includes("CK-FAMILIA-C"))
  // Ninguna otra pieza del anexo cita la familia C: sólo los pares firmados (tres el 2026-12-05 con
  // el buzzer, y el ventilador por la fila C7). REESCRITO a propósito: decía «los tres pares».
  assert.deepEqual(REVISIONES_DE_COMPONENTE.filter((r) => r.revisadoPor.includes("CK-FAMILIA-C")).map((r) => r.tipo).sort(), [...FAMILIA].sort())
})

test("2. el texto de cada par es EXACTAMENTE el que se comparó contra el documento firmado (sha256), y empieza por la MISMA base", () => {
  for (const tipo of FAMILIA) {
    const { evidencia } = revisionDe(tipo)
    assert.equal(sha256(evidencia), SHA256_DEL_TEXTO[tipo], `${tipo}: el texto firmado cambió`)
    assert.equal(sha256(baseDe(evidencia)), SHA256_DE_LA_BASE, `${tipo}: la base cambió`)
  }
  // Control del instrumento: una letra de más cambia el sha256 (si no, el test de arriba no diría nada).
  assert.notEqual(sha256(revisionDe(DIODO).evidencia + " "), SHA256_DEL_TEXTO[DIODO])
  assert.notEqual(sha256(baseDe(revisionDe(DIODO).evidencia) + " "), SHA256_DE_LA_BASE)
})

// Lo que la base no puede perder: los números, lo que dice que Tecnia Bot hace o no hace, las
// deudas, los nombres del código y lo que no cubre.
const FRAGMENTOS_DE_LA_BASE = [
  "texto base; vale junto con la fila de cada pieza en la tabla de diferencias, nunca solo",
  "no se conecta al pin. Se conecta entre el riel de 5 V (VIN) y el colector de un transistor NPN, cuyo emisor va a GND",
  "el ánodo a la pata de la pieza que va al colector y el cátodo (la raya) a 5 V (VIN)",
  "No cubre el Arduino UNO.",
  "corriente de colector 1,0 A máx., 40 V entre colector y emisor",
  "resistencia de base de 330 Ω",
  "diodo 1N4007 (onsemi; 1000 V, 1 A)",
  "el PN2222A de onsemi es E-B-C y el BC547 de onsemi es C-B-E (mirando la cara plana)",
  "en el proyecto, el emisor va fijo a GND y el cátodo del diodo fijo a 5 V",
  "Tecnia Bot no deja el proyecto listo y no genera programa",
  "Pide la resistencia de 330 Ω pero no comprueba su valor (deuda LLAVE-RBASE-VALOR-01)",
  "no ve cómo están pinchadas las piezas en la protoboard",
  "nunca de 3V3 ni del pin",
  "Tecnia Bot no suma corrientes entre piezas (no hay presupuesto de corriente)",
  "(3,3 V − 0,8 V) / 330 Ω ≈ 7,6 mA nominales",
  "≈ 4,4 mA",
  "≈20 mA, Espressif, ESP32 Series Datasheet v5.3, nota 8 de la tabla IO_MUX",
  "Activo en alto: encender = ALTO, apagar = BAJO; el programa deja escrito el BAJO antes de hacer salida el pin, así la pieza arranca apagada.",
  "GPIO34–39 (no son salida), GPIO6–11 (flash; bloqueados)",
  "La base no va a GPIO0, GPIO1, GPIO3, GPIO5, GPIO14 ni GPIO15",
  "Tecnia Bot los bloquea para un terminal que enciende su pieza en alto (PIN_ACTIVA_CARGA_AL_ARRANCAR); GPIO1 y GPIO3 conservan además su advertencia.",
  "piezas que pidan más de 1,0 A",
  "FAMC-VIN-01",
  "FAMC-SATURACION-01",
  "FAMC-ARRANQUE-01",
  "No se probó en una placa real.",
  "a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf",
  "f1eda8482f5f227f5c80c8ba750ae28ff2159139e268158bd656bc8f0db0a6d2",
  "3c9cb390e5daadfaca42bf6fb73a30e2b7ee94f68ed70444f19bc029e4ce0eb7",
  "403a8acc154cb3da70fcfd9724e918ab99ecc6f635cdb03560391b505711d141",
]
const FRAGMENTOS_DE_LA_FILA = {
  [BUZZER]: [
    "Fila C3, Buzzer activo suelto.",
    "Same Sky CMI-1295IC-0585T",
    "No cubre el buzzer pasivo (sin oscilador: es la familia F3), el de 3 V, ni el módulo KY-012",
    "30 mA máx. a 5 V — EXTRAÍDO (Same Sky)",
    "funciona de 4 a 7 V — EXTRAÍDO",
    "le quedan ≥ 4,7 V — CALCULADO",
    "Si VIN real baja de ~4,3 V",
    "Límite por proyecto: uno (INFERIDO: no hay presupuesto de corriente en VIN)",
    "Diodo: obligatorio, por decisión del dueño",
    "85 dB a 10 cm (EXTRAÍDO)",
    "C3-FABRICANTE-01",
    "C3-DIODO-01",
    "298d5cc0f6436efa742d690007a681ab209457ffd50fe41cae8a7bc7d276910f",
    "Veredicto de la fila: FIRMABLE CON CONDICIÓN: que el buzzer del aula sea de 5 V con consumo ≤ 30 mA (rótulo o medición) y que la prueba en placa mida VIN ≥ 4,3 V. Directo al pin: NO FIRMABLE.",
  ],
  [TRANSISTOR]: [
    "Fila C5, Transistor NPN PN2222A (pieza de la llave).",
    "patas E-B-C mirando la cara plana — EXTRAÍDO (onsemi, «TO-92 EBC»)",
    "No cubre el BC547 (100 mA máx., patas C-B-E — EXTRAÍDO, onsemi)",
    "contra 1,0 A máx. de colector — EXTRAÍDO (onsemi): el 3 % — CALCULADO",
    "≤ 0,3 V entre colector y emisor a 150 mA — EXTRAÍDO",
    "ganancia mínima de 35 a 0,1 mA — EXTRAÍDO",
    "cada pieza lleva su propio transistor",
    "C5-PATAS-01",
    "LLAVE-MESA-01",
    "Veredicto de la fila: FIRMABLE CON CONDICIÓN: que el transistor del aula sea un PN2222A, o que se confirme su orden de patas antes de armar (C5-PATAS-01).",
  ],
  [DIODO]: [
    "Fila C6, Diodo 1N4007 (pieza de la llave).",
    "la raya marca el cátodo",
    "No cubre otros diodos (1N4148, Schottky, zener), ni LEDs",
    "1000 V en inverso — EXTRAÍDO (onsemi; EF-relé §6.4)",
    "cada pieza lleva su propio diodo",
    "cuánta corriente pasa: NO ENCONTRADO",
    "C6-DIODO-MESA-01",
    "403a8acc154cb3da70fcfd9724e918ab99ecc6f635cdb03560391b505711d141",
    "Veredicto de la fila: FIRMABLE. La hoja es del fabricante.",
  ],
  [VENTILADOR]: [
    "Fila C7, Ventilador de 5 V suelto.",
    "Same Sky CFM-4010V-058-206, versión sin señales",
    "la hoja prohíbe variar la velocidad cortando la alimentación o la masa con PWM — EXTRAÍDO",
    "No cubre ventiladores que tomen más de 110 mA en marcha",
    "109 mA máx. en marcha",
    "con la caída medida ≤ 0,8 V alcanza VIN ≥ 4,3 V",
    "Nivel activo: encender = ALTO (gira); apagar = BAJO (se detiene).",
    "Límite por proyecto: uno (INFERIDO: no hay presupuesto de corriente en VIN)",
    "Diodo: obligatorio, por decisión del dueño (tanda 2, 2026-12-04: «el ventilador, obligatorio»)",
    "la hélice gira a 5800 RPM (EXTRAÍDO)",
    "C7-FABRICANTE-01",
    "C7-ARRANQUE-01",
    "C7-SATURACION-01",
    "C7-DIODO-01",
    "C7-POLARIDAD-MESA-01",
    "d100b1a1f0529d2ba9135418d2e61cadab8aadca74d977f0e263030d1adb4dee",
    "Veredicto de la fila: FIRMABLE CON CONDICIÓN: que el ventilador del aula sea de 5 V, de dos cables y tome ≤ 110 mA en marcha (rótulo o medición), y que la prueba en placa mida, con el ventilador girando, VIN ≥ 4,3 V y colector-emisor ≤ 0,8 V, y que arranque sin reiniciar la placa. Directo al pin: NO FIRMABLE.",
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

test("3b. la frase vieja de los pines de arranque («hoy no los bloquea») no vuelve a ningún texto: prometía algo que el motor ya no hace", () => {
  for (const tipo of FAMILIA) assert.ok(!revisionDe(tipo).evidencia.includes("no los bloquea"), tipo)
})

// ════════════════════════════════════════════════════════════════════════════════════
// 4. Lo que el texto base dice que Tecnia Bot HACE, contra el motor
// ════════════════════════════════════════════════════════════════════════════════════

test("4a. «no se conecta al pin. Se conecta entre el riel de 5 V (VIN) y el colector …» y «el emisor va fijo a GND y el cátodo del diodo fijo a 5 V»: por dato", () => {
  const terminal = (tipo, id) => K.terminales(tipo).find((t) => t.id === id)
  assert.equal(terminal(BUZZER, "positivo").destinoFijo, "V5")
  assert.deepEqual(K.resolverDestino(ESP32, terminal(BUZZER, "positivo")), { kind: "potencia", id: "VIN" })
  assert.equal(terminal(TRANSISTOR, "emisor").destinoFijo, "GND")
  assert.equal(terminal(DIODO, "catodo").destinoFijo, "V5")
  assert.deepEqual(K.resolverDestino(ESP32, terminal(DIODO, "catodo")), { kind: "potencia", id: "VIN" })
  // La pata del buzzer que va al pin está protegida por la llave y el diodo: directo al pin no queda listo.
  assert.deepEqual(K.tipoComponente(BUZZER).requisitos.map((r) => [r.tipo, r.enTerminal, r.spec.tipoComponente]), [["llave-transistor", "llave", TRANSISTOR], ["diodo-de-rueda-libre", "llave", DIODO]])
  const directo = proyecto([...PIEZAS("GPIO25"), REGLA])
  assert.equal(listo(directo), false)
  assert.deepEqual(bloqueantes(directo).map((m) => [m.codigo, m.datos.causa]), [["REQUISITO_INSATISFECHO", "sin-llave"], ["REQUISITO_INSATISFECHO", "sin-diodo"]])
})

test("4b. «Si falta el transistor, la resistencia de base o el diodo, o si alguno está unido de otra forma, Tecnia Bot no deja el proyecto listo y no genera programa»", () => {
  assert.equal(listo(ejemplo()), true, "control: la llave sana queda lista")
  const casos = {
    "falta el transistor": [[...PIEZAS("GPIO25"), ANODO, REGLA], "sin-llave"],
    "falta la resistencia de base": [[...PIEZAS("GPIO25"), COLECTOR, ANODO, REGLA], "sin-resistencia-de-base"],
    "falta el diodo": [[...PIEZAS("GPIO25"), COLECTOR, BASE, REGLA], "sin-diodo"],
    "la pieza en otra pata del transistor": [[...PIEZAS("GPIO25"), unir("cmp-1", "llave", "cmp-2", "base"), ANODO, REGLA], "pata-equivocada"],
    "el diodo unido a la pieza por el cátodo": [[...PIEZAS("GPIO25"), COLECTOR, BASE, unir("cmp-1", "llave", "cmp-4", "catodo"), REGLA], "al-reves"],
  }
  for (const [caso, [ops, causa]] of Object.entries(casos)) {
    const p = proyecto(ops)
    assert.equal(listo(p), false, caso)
    assert.ok(bloqueantes(p).some((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos.causa === causa), `${caso}: ${JSON.stringify(bloqueantes(p).map((m) => m.datos.causa))}`)
    const r = generarPrograma(p, K)
    assert.equal(r.ok, false, caso)
    assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO", caso)
  }
})

test("4c. «Pide la resistencia de 330 Ω pero no comprueba su valor (deuda LLAVE-RBASE-VALOR-01)»: los 330 Ω son dato del requisito, y la resistencia del catálogo no tiene valor que comprobar", () => {
  const [llave] = K.tipoComponente(BUZZER).requisitos
  assert.deepEqual(JSON.parse(JSON.stringify(llave.spec.resistenciaDeBase)), { tipoComponente: "resistencia", valor: { valor: 330, unidad: "ohm", magnitud: "resistencia" } })
  // Sin resistencia, el motivo la pide con su valor …
  const sinResistencia = proyecto([...PIEZAS("GPIO25"), COLECTOR, ANODO, REGLA])
  const motivo = bloqueantes(sinResistencia).find((m) => m.datos.causa === "sin-resistencia-de-base")
  assert.deepEqual(JSON.parse(JSON.stringify(motivo.datos.valor)), { valor: 330, unidad: "ohm", magnitud: "resistencia" })
  // … pero la pieza `resistencia` no declara ningún valor: cualquier resistencia en la base deja la llave sana.
  assert.ok(!JSON.stringify(K.tipoComponente("resistencia")).includes("valor"), "si la resistencia gana un valor, la frase de la deuda vuelve a firma")
  assert.deepEqual(JSON.parse(JSON.stringify(ejemplo().componentes.find((c) => c.id === "cmp-3").propiedades)), {})
  assert.equal(listo(ejemplo()), true)
})

test("4d. «GPIO34–39 (no son salida), GPIO6–11 (flash; bloqueados)» y «la base no va a GPIO0, 1, 3, 5, 14 ni 15 … Tecnia Bot los bloquea (PIN_ACTIVA_CARGA_AL_ARRANCAR); GPIO1 y GPIO3 conservan además su advertencia»", () => {
  const ofrecidos = K.pinesPermitidos(ESP32, BUZZER, "llave").map((p) => p.id)
  for (const pin of ["GPIO34", "GPIO35", "GPIO36", "GPIO39", "GPIO6", "GPIO11", "GPIO0", "GPIO1", "GPIO3", "GPIO5", "GPIO14", "GPIO15"]) assert.ok(!ofrecidos.includes(pin), `${pin} se ofrece`)
  assert.ok(ofrecidos.includes("GPIO25"), "control: GPIO25 sí se ofrece")
  const motivosDelPin = (pin) => validarProyecto(ejemplo(pin), K.catalogo).filter((m) => m.datos?.pin === pin)
  for (const pin of ["GPIO34", "GPIO39"]) {
    assert.ok(motivosDelPin(pin).some((m) => m.codigo === "CAPACIDAD_PIN_INCOMPATIBLE" && m.severidad === "blocking"), pin)
    assert.equal(listo(ejemplo(pin)), false, pin)
  }
  for (const pin of ["GPIO6", "GPIO11"]) {
    assert.ok(motivosDelPin(pin).some((m) => m.codigo === "PIN_FLASH_RESERVADO" && m.severidad === "blocking"), pin)
    assert.equal(listo(ejemplo(pin)), false, pin)
  }
  for (const pin of ["GPIO0", "GPIO1", "GPIO3", "GPIO5", "GPIO14", "GPIO15"]) {
    assert.deepEqual(motivosDelPin(pin).filter((m) => m.severidad === "blocking").map((m) => [m.codigo, m.datos.terminal]), [["PIN_ACTIVA_CARGA_AL_ARRANCAR", "llave"]], pin)
    assert.equal(listo(ejemplo(pin)), false, pin)
  }
  for (const pin of ["GPIO1", "GPIO3"]) assert.ok(motivosDelPin(pin).some((m) => m.codigo === "PIN_UART_USB" && m.severidad === "warning"), pin)
  // Control: en GPIO25 no hay ningún motivo del pin que bloquee.
  assert.deepEqual(motivosDelPin("GPIO25").filter((m) => m.severidad === "blocking"), [])
})

test("4e. «Activo en alto: encender = ALTO, apagar = BAJO» y «Tecnia Bot no suma corrientes entre piezas»: el único límite es uno por proyecto", () => {
  // REESCRITO a propósito (fila C7): mira las dos cargas de la llave, buzzer y ventilador.
  for (const carga of [BUZZER, VENTILADOR]) {
    const b = K.tipoComponente(carga)
    assert.equal(b.terminales.find((t) => t.id === "llave").nivelActivo, "alto", carga)
    assert.deepEqual(JSON.parse(JSON.stringify(b.escritura.nivelDe)), { encender: "alto", apagar: "bajo" }, carga)
    assert.equal(b.maximoPorProyecto, 1, carga)
  }
  // Ninguna pieza del catálogo declara una corriente: no hay con qué sumar.
  for (const c of K.catalogo.componentes) assert.ok(!/corriente|consumo|"mA"|miliampere/i.test(JSON.stringify(c)), `${c.id} declara una corriente`)
  const dos = proyecto([...PIEZAS("GPIO25"), COLECTOR, BASE, ANODO, agregar(BUZZER)])
  assert.deepEqual(validarProyecto(dos, K.catalogo).filter((m) => m.codigo === "LIMITE_DE_PIEZAS_EXCEDIDO").map((m) => m.entidad.id), ["cmp-5"])
})

// ════════════════════════════════════════════════════════════════════════════════════
// 5. Con el ANEXO REAL: el ejemplo genera programa, y sin un par no
// ════════════════════════════════════════════════════════════════════════════════════

test("5. con el anexo REAL «pulsador en GPIO18 + buzzer por llave en GPIO25» genera programa, y el setup escribe BAJO antes de pinMode", () => {
  const r = generarPrograma(ejemplo(), K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.equal(r.environment, ESP32)
  const l = lineasDe(r)
  assert.ok(l.includes("static const uint8_t PIN_CMP_0_SENAL = 18;  // cmp-0 (pulsador).senal -> GPIO18"), l.join("\n"))
  assert.ok(l.includes("static const uint8_t PIN_CMP_1_LLAVE = 25;  // cmp-1 (buzzer-activo-5v).llave -> GPIO25"), l.join("\n"))
  const setup = bloque(r, "void setup() {")
  const escribeBajo = setup.indexOf("  digitalWrite(PIN_CMP_1_LLAVE, LOW);  // cmp-1 arranca en reposo (apagar)")
  const haceSalida = setup.findIndex((x) => x.startsWith("  pinMode(PIN_CMP_1_LLAVE, OUTPUT);"))
  assert.ok(escribeBajo > 0 && haceSalida > escribeBajo, setup.join("\n"))
})

test("5b. sin el par del transistor, o sin el del diodo (o sin el del buzzer), el mismo ejemplo NO genera: CODEGEN_NO_ADMITIDO por esa pieza", () => {
  const p = ejemplo()
  assert.equal(listo(p), true, "control: el proyecto está listo; lo único que cambia es la firma")
  for (const tipo of LLAVE_DEL_BUZZER) {
    const r = generarPrograma(p, K, { revisiones: sinElPar(tipo) })
    assert.equal(r.ok, false, tipo)
    assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO", tipo)
    assert.deepEqual(r.error.datos.noAdmitidos.map((n) => n.id), [tipo])
  }
  // Y el par del ventilador no sostiene este ejemplo: sin él, el buzzer genera igual.
  assert.equal(generarPrograma(p, K, { revisiones: sinElPar(VENTILADOR) }).ok, true)
})

test("5c. con el anexo REAL «pulsador en GPIO18 + ventilador por llave en GPIO26» genera programa, el setup escribe BAJO antes de pinMode, y nunca PWM", () => {
  const p = ejemploVentilador()
  assert.equal(listo(p), true, JSON.stringify(bloqueantes(p)))
  const r = generarPrograma(p, K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  assert.equal(r.environment, ESP32)
  const l = lineasDe(r)
  assert.ok(l.includes("static const uint8_t PIN_CMP_0_SENAL = 18;  // cmp-0 (pulsador).senal -> GPIO18"), l.join("\n"))
  assert.ok(l.includes("static const uint8_t PIN_CMP_1_LLAVE = 26;  // cmp-1 (ventilador-5v).llave -> GPIO26"), l.join("\n"))
  const setup = bloque(r, "void setup() {")
  const escribeBajo = setup.indexOf("  digitalWrite(PIN_CMP_1_LLAVE, LOW);  // cmp-1 arranca en reposo (apagar)")
  const haceSalida = setup.findIndex((x) => x.startsWith("  pinMode(PIN_CMP_1_LLAVE, OUTPUT);"))
  assert.ok(escribeBajo > 0 && haceSalida > escribeBajo, setup.join("\n"))
  assert.ok(bloque(r, "void loop() {").some((x) => /digitalWrite\(PIN_CMP_1_LLAVE, .* \? HIGH : LOW\);/.test(x)), "el loop escribe ALTO o BAJO en la llave")
  // La fila C7: la hoja prohíbe variar la velocidad con PWM; con la llave sólo se escribe ALTO o BAJO.
  assert.ok(!/ledc|analogWrite/.test(r.archivos["src/main.cpp"]))
})

test("5d. sin el par del ventilador (o sin el del transistor, o sin el del diodo) el ejemplo del ventilador NO genera: CODEGEN_NO_ADMITIDO por esa pieza", () => {
  const p = ejemploVentilador()
  assert.equal(listo(p), true, "control: el proyecto está listo; lo único que cambia es la firma")
  for (const tipo of [VENTILADOR, TRANSISTOR, DIODO]) {
    const r = generarPrograma(p, K, { revisiones: sinElPar(tipo) })
    assert.equal(r.ok, false, tipo)
    assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO", tipo)
    assert.deepEqual(r.error.datos.noAdmitidos.map((n) => n.id), [tipo])
  }
  // Y el del buzzer no sostiene este ejemplo.
  assert.equal(generarPrograma(p, K, { revisiones: sinElPar(BUZZER) }).ok, true)
})

// ════════════════════════════════════════════════════════════════════════════════════
// 6. Generabilidad e identidad
// ════════════════════════════════════════════════════════════════════════════════════

test("6. `generabilidad` las lista en ESP32 y no en el UNO, y el motivo del UNO es la revisión del par", () => {
  const g = generabilidad(K)
  for (const tipo of FAMILIA) {
    const de = g.componentes.find((c) => c.tipo === tipo)
    assert.deepEqual(de.generableEn, [ESP32], tipo)
    assert.deepEqual(de.porPlaca.find((a) => a.placa === ESP32), { placa: ESP32, admitido: true, problemas: [] }, tipo)
    assert.deepEqual(de.porPlaca.find((a) => a.placa === UNO), { placa: UNO, admitido: false, problemas: [`electrico: sin revisión eléctrica humana para la placa "${UNO}"`] }, tipo)
  }
  assert.deepEqual(g.componentes.find((c) => c.tipo === BUZZER).acciones.map((a) => [a.accion, a.generableEn]), [["encender", [ESP32]], ["apagar", [ESP32]]])
})

// REESCRITO a propósito (ventilador, L6, catálogo 2.12.0, 2026-12-05): fijaba el hash activo en el de
// L5 (2.11.0). El catálogo subió a 2.12.0 porque se sumó una PIEZA (el ventilador), no por las firmas.
// Lo que protege sigue igual: las revisiones no son identidad. El catálogo activo es el fijado, y sin
// el ventilador da exacto el hash de L5, el mismo con el que se firmaron estos tres pares.
// REESCRITO OTRA VEZ en la rama de integración (catálogo 2.13.0, 2026-12-05): el activo suma también
// la cadena analógica, así que «sin el ventilador» ya no da la 2.11.0 de L5. Se baja en dos pasos:
// sin lo analógico es la punta de la llave (2.12.0), y desde ahí, sin el ventilador, el hash de L5.
test("6b. las revisiones no tocan la identidad del catálogo: es la fijada, y sin lo analógico ni el ventilador (L6) es exacto el hash de L5 (2.11.0)", async () => {
  const { canonicalizarCatalogo } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
  const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  const hashDe = (componentes) => createHash("sha256").update(canonicalizarCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }), "utf8").digest("hex")
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO), K.catalogo.hash, "control: sin quitar nada da el hash activo")
  assert.equal(hashDeLaPunta("llave"), "15967e9e4f8b7c2979ef8f2e6e0bf6b1cc8dfb906cd9e52007129b1a741887ef")
  assert.equal(hashDeLaPunta("llave", { componentes: ["ventilador-5v"] }), "48f2cca3500b19de22c22cb6cf5b57973ce37dd91a868cdc01564d7be047aa03")
})
