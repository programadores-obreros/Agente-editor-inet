// CK-HCSR04 — el ultrasónico HC-SR04 clásico (5 V, cuatro patas) entra a Component Knowledge
// JUNTO con la regla que lo protege.
//
// Por qué van juntos (y no "primero la pieza, después la regla", que fue la primera propuesta):
// la admisión de una pieza la consulta sólo el generador de código. El Engine y la vista no la
// miran: una pieza que está en el catálogo se agrega, se cablea y se dibuja. Si el HC-SR04
// entraba sin la regla, el alumno veía Echo (5 V) directo a un GPIO del ESP32 (que tolera 3,6 V)
// sin ningún aviso. Design Gate: ~/tecnia-bot-docs/hcsr04-design-gate/HCSR04-IMPLEMENTATION-PLAN.md §0.
//
// Lo que estos tests fijan:
// - la pieza y su lectura de dos terminales (se dispara por Trig, se lee por Echo);
// - la regla de nivel es POR DATO: sale de la tensión de los rieles que declara cada placa, no de
//   una tabla "esp32 sí, uno no" ni del id `hcsr04`;
// - en ESP32, Echo sin divisor deja el proyecto NO LISTO; con las dos resistencias en serie, listo;
// - en UNO el mismo cableado directo no levanta el motivo (5 V sobre 5 V);
// - el dibujo saca el pin del punto medio del divisor y manda la segunda resistencia a GND;
// - la pieza queda admitida en ESP32; sin el backend de su protocolo NO es generable (el backend
//   llegó en el corte de código: `codegen-pulso-eco.test.mjs`).
//
// Cada guard se verificó por mutación antes del commit (el detalle está en el mensaje del commit):
// un test que sigue verde con la línea rota es un adorno.

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente, compatibilidadRevisada, oficialmenteSoportados } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { ELEMENTO_WOKWI_POR_TIPO, TERMINAL_WOKWI_POR_TIPO } = await import(join(REPO, "opencode/conocimiento/anexos/representacion.ts"))
const { explicacionDeRequisito } = await import(join(REPO, "opencode/conocimiento/anexos/pedagogia-es-AR.ts"))
const { PROTOCOLOS_DE_LECTURA } = await import(join(REPO, "opencode/nucleo/registros/vocabulario.ts"))
const { construirCatalogo, canonicalizarCatalogo, evaluarRequisito, requiereAdaptacionDeNivel, tensionEntregada, TIPOS_DE_REQUISITO_CON_EVALUADOR } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO, HCSR04 } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { resolverCadenaPorTerminal } = await import(join(REPO, "opencode/nucleo/validar-tecnico.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { BACKENDS_DE_PROTOCOLO } = await import(join(REPO, "opencode/codegen/protocolos.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { planDePintado } = await import(join(REPO, "opencode/vista-fisica/web/plan-de-pintado.js"))
const { pintar } = await import(join(REPO, "opencode/vista-fisica/web/pintar.js"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const placa = (id) => K.catalogo.placas.find((p) => p.id === id)
const valor = (r) => {
  assert.equal(r.ok, true, JSON.stringify(r))
  return r.valor
}

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops, catalogo = K.catalogo) {
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-ck-hcsr04", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const conectar = (desde, hasta) => ["Conectar", { desde: { componente: desde[0], terminal: desde[1] }, hasta: { componente: hasta[0], terminal: hasta[1] } }]
const regla = ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "distancia", comparador: "<", umbral: { valor: 20, unidad: "cm", magnitud: "distancia" } }, entonces: { actuador: "cmp-1", accion: "encender" } } }]

/**
 * Placa + HC-SR04 (cmp-0) + LED (cmp-1) con su resistencia (cmp-2) + `resistencias` más (cmp-3,
 * cmp-4). Los componentes se agregan TODOS primero: el contador de ids es uno solo para piezas,
 * conexiones y reglas, así que agregar una pieza después de un `Conectar` le cambia el número.
 * `extra` son operaciones que van al final (las conexiones del divisor, la regla).
 */
const base = (idPlaca, { trig, echo, led }, resistencias = 0, extra = []) => [
  ["SetPlaca", { placa: idPlaca }],
  ["AgregarComponente", { tipo: "hcsr04" }],
  ["AgregarComponente", { tipo: "led" }],
  ["AgregarComponente", { tipo: "resistencia" }],
  ...Array.from({ length: resistencias }, () => ["AgregarComponente", { tipo: "resistencia" }]),
  ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: trig }],
  ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: echo }],
  ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: led }],
  conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
  ...extra,
]
const PINES_ESP32 = { trig: "GPIO5", echo: "GPIO18", led: "GPIO19" }
/** El divisor en la IR: Echo — cmp-3 (serie) — cmp-4 (a masa). */
const DIVISOR = [conectar(["cmp-0", "echo"], ["cmp-3", "a"]), conectar(["cmp-3", "b"], ["cmp-4", "a"])]
/** ESP32 con el divisor completo, más lo que se le agregue. */
const conDivisor = (pines = PINES_ESP32, ...extra) => base(ESP32, pines, 2, [...DIVISOR, ...extra])
const motivosDe = (p, catalogo = K.catalogo) => validarProyecto(p, catalogo)
const readinessDe = (p) => derivarReadiness(p, motivosDe(p))
const delDivisor = (motivos) => motivos.filter((m) => m.codigo === "REQUISITO_INSATISFECHO" && m.datos?.requisito === "adaptacion-nivel")

// ════════════════════════════════════════════════════════════════════════════════════
// Catálogo
// ════════════════════════════════════════════════════════════════════════════════════

test("CAT-1 hcsr04 existe: sensor de cuatro patas; Trig lo maneja la placa (salida), Echo lo lee (entrada) y declara lo que entrega", () => {
  const c = K.tipoComponente("hcsr04")
  assert.ok(c, "hcsr04 no está en el catálogo")
  assert.equal(c.clase, "sensor")
  assert.deepEqual(c.terminales.map((t) => [t.id, t.rol, t.electrica, t.direccion ?? null, t.asignable]), [
    ["vcc", "alimentacion", "riel-fijo", null, false],
    ["trig", "senal", "digital", "salida", true],
    ["echo", "senal", "digital", "entrada", true],
    ["gnd", "tierra", "riel-fijo", null, false],
  ])
  assert.equal(c.terminales.find((t) => t.id === "echo").nivelDeSalida, "vcc")
  assert.equal(c.terminales.find((t) => t.id === "trig").nivelDeSalida, undefined, "Trig no le devuelve tensión a la placa")
})

test("CAT-2 la alimentación va al riel de 5 V de CADA placa: VIN en el ESP32, 5V en el UNO; nunca a 3,3 V", () => {
  const vcc = K.tipoComponente("hcsr04").terminales.find((t) => t.id === "vcc")
  assert.equal(vcc.destinoFijo, "V5")
  assert.deepEqual(K.resolverDestino(ESP32, vcc), { kind: "potencia", id: "VIN" })
  assert.deepEqual(K.resolverDestino(UNO, vcc), { kind: "potencia", id: "5V" })
})

test("CAT-3 distancia en cm, 2 a 400, resolución 0,3; se dispara por Trig y se lee por Echo con el protocolo pulso-eco", () => {
  const [d, ...resto] = valor(K.capacidadesCuantitativas("hcsr04"))
  assert.deepEqual(resto, [])
  assert.equal(d.capacidad, "distancia")
  assert.equal(d.unidadCanonica, "cm")
  assert.deepEqual([d.rango.min.valor, d.rango.max.valor], [2, 400])
  assert.equal(d.resolucion.valor, 0.3)
  assert.equal(d.disponibilidadSemantica.disponible, true)
  assert.equal(d.etiqueta, "distancia")
  assert.deepEqual(K.lecturaDeCapacidad("hcsr04", "distancia"), {
    terminal: "echo",
    terminalDeDisparo: "trig",
    mecanismo: "protocolo",
    protocolo: "pulso-eco",
    periodoMinimo: { valor: 0.1, unidad: "segundo", magnitud: "tiempo" },
  })
  assert.deepEqual(PROTOCOLOS_DE_LECTURA["pulso-eco"], { familia: "pulso-eco" })
})

test("CAT-4 identidad: el catálogo activo es el fijado; los dos campos nuevos son semántica (cambiarlos cambia el hash)", () => {
  // Este test afirmaba los literales "2.5.0" y la identidad anterior "2.4.0": dejaron de ser
  // ciertos cuando CK-SERVO subió el catálogo a 2.6.0 (lo mismo que ya le había pasado al test
  // del DHT11 con este corte). Ahora lee la fixture, que es la única fuente de la identidad
  // vigente; lo que sigue protegiendo es lo suyo: que `nivelDeSalida` y `terminalDeDisparo`
  // entran al hash.
  assert.equal(VERSION_CATALOGO_MINIMO, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  assert.notEqual(CATALOGO_FIJADO.anterior.hash, CATALOGO_FIJADO.hash)
  const hashCon = (transformar) => sha256Hex(canonicalizarCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === "hcsr04" ? transformar(c) : c)), placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }))
  assert.equal(hashCon((c) => c), K.catalogo.hash)
  const sinNivel = hashCon((c) => ({ ...c, terminales: c.terminales.map(({ nivelDeSalida, ...t }) => t) }))
  assert.notEqual(sinNivel, K.catalogo.hash, "nivelDeSalida entra al hash: si no, quitarlo dejaría el mismo catálogo")
  const sinDisparo = hashCon((c) => ({ ...c, capacidades: c.capacidades.map((x) => ({ ...x, lectura: { ...x.lectura, terminalDeDisparo: undefined } })) }))
  assert.notEqual(sinDisparo, K.catalogo.hash, "terminalDeDisparo entra al hash")
})

// ════════════════════════════════════════════════════════════════════════════════════
// La regla de nivel: por dato, no por placa ni por pieza
// ════════════════════════════════════════════════════════════════════════════════════

test("NIV-0 la tensión sale de los rieles que declara la placa: Echo entrega 5 V en las dos; la lógica es 3,3 V en el ESP32 y 5 V en el UNO", () => {
  const c = K.tipoComponente("hcsr04")
  assert.equal(tensionEntregada(c, "echo", placa(ESP32)), 5)
  assert.equal(tensionEntregada(c, "echo", placa(UNO)), 5)
  assert.deepEqual(requiereAdaptacionDeNivel(c, "echo", placa(ESP32)), { requiere: true, entregada: 5, logica: 3.3 })
  assert.deepEqual(requiereAdaptacionDeNivel(c, "echo", placa(UNO)), { requiere: false, entregada: 5, logica: 5 })
  assert.deepEqual(requiereAdaptacionDeNivel(c, "trig", placa(ESP32)), { requiere: false }, "un terminal sin nivelDeSalida no impone nada")
})

test("NIV-0b fail-closed: si la placa no declara alguna de las dos tensiones, hace falta adaptar (sin el dato no se afirma que el cableado directo sea seguro)", () => {
  const c = K.tipoComponente("hcsr04")
  const sinTensiones = { ...placa(ESP32), terminalesDePotencia: placa(ESP32).terminalesDePotencia.map(({ tension, ...t }) => t) }
  assert.equal(requiereAdaptacionDeNivel(c, "echo", sinTensiones).requiere, true)
})

test("NIV-1 ESP32: Echo asignado a un GPIO SIN divisor deja el proyecto NO LISTO, con un motivo bloqueante que dice qué pasa y qué hace falta", () => {
  const p = proyecto(base(ESP32, PINES_ESP32, 0, [regla]))
  const [m, ...otros] = delDivisor(motivosDe(p))
  assert.deepEqual(otros, [])
  assert.equal(m.severidad, "blocking")
  assert.equal(m.clasificacion, "representable", "bloquea el listo, no rechaza la operación: el proyecto sigue editable")
  assert.deepEqual(m.entidad, { tipo: "componente", id: "cmp-0" })
  assert.deepEqual(m.datos, {
    componente: "hcsr04",
    requisito: "adaptacion-nivel",
    terminal: "echo",
    esperado: "resistencia",
    cantidad: 2,
    encontradas: 0,
    placa: ESP32,
    tensionEntregada: 5,
    tensionLogica: 3.3,
    serie: { valor: 1000, unidad: "ohm", magnitud: "resistencia" },
    aMasa: { valor: 2000, unidad: "ohm", magnitud: "resistencia" },
  })
  assert.equal(readinessDe(p).listo, false)
  assert.equal(generarPrograma(p, K).error?.codigo, "CODEGEN_PROYECTO_NO_LISTO", "sin divisor no se llega ni a mirar el backend")
})

test("NIV-1b una sola resistencia NO alcanza: en serie sola no baja la tensión de una entrada; el motivo sigue y dice que encontró una", () => {
  const p = proyecto(base(ESP32, PINES_ESP32, 1, [conectar(["cmp-0", "echo"], ["cmp-3", "a"])]))
  const [m] = delDivisor(motivosDe(p))
  assert.ok(m, "con una sola resistencia el requisito no puede darse por cumplido")
  assert.equal(m.datos.encontradas, 1)
  assert.equal(readinessDe(p).listo, false)
})

test("NIV-1c dos resistencias sueltas en el proyecto, sin conectar a Echo, no cumplen nada (la del LED tampoco cuenta)", () => {
  const p = proyecto(base(ESP32, PINES_ESP32, 2))
  assert.equal(delDivisor(motivosDe(p)).length, 1)
})

test("NIV-2 ESP32: con las dos resistencias en serie desde Echo el motivo desaparece y el proyecto queda LISTO", () => {
  const p = proyecto(conDivisor(PINES_ESP32, regla))
  assert.deepEqual(delDivisor(motivosDe(p)), [])
  assert.deepEqual(motivosDe(p).filter((m) => m.severidad === "blocking"), [])
  assert.deepEqual(readinessDe(p), { incompleto: false, invalido: false, listo: true })
  const hc = p.componentes.find((c) => c.id === "cmp-0")
  assert.deepEqual(resolverCadenaPorTerminal(p, hc, K.tipoComponente("hcsr04"), K.catalogo), { echo: ["resistencia", "resistencia"] })
})

test("NIV-3 UNO: el MISMO cableado directo no levanta el motivo (Echo entrega 5 V y la placa trabaja a 5 V)", () => {
  const p = proyecto(base(UNO, { trig: "D7", echo: "D8", led: "D9" }, 0, [regla]))
  assert.deepEqual(delDivisor(motivosDe(p)), [])
  assert.deepEqual(motivosDe(p).filter((m) => m.severidad === "blocking"), [], JSON.stringify(motivosDe(p)))
})

test("NIV-4 sin placa elegida todavía no se emite nada: no hay pin posible ni tensión que comparar", () => {
  const p = proyecto([["AgregarComponente", { tipo: "hcsr04" }]])
  assert.deepEqual(delDivisor(motivosDe(p)), [])
})

test("NIV-5 la regla no nombra al hcsr04: una pieza de mentira que entrega la tensión de la LÓGICA no pide divisor en ninguna placa; una que entrega 5 V lo pide en el ESP32", () => {
  const sintetico = (id, destinoFijo) => ({
    id,
    clase: "sensor",
    terminales: [
      { id: "mas", rol: "alimentacion", electrica: "riel-fijo", destinoFijo, asignable: false },
      { id: "salida", rol: "senal", electrica: "digital", direccion: "entrada", nivelDeSalida: "mas", asignable: true },
    ],
    capacidades: [],
    requisitos: [{ tipo: "adaptacion-nivel", enTerminal: "salida", spec: { tipoComponente: "resistencia" } }],
  })
  for (const idPlaca of [ESP32, UNO]) {
    assert.deepEqual(evaluarRequisito(sintetico("a-logica-fixture", "VLOGICA"), {}, { placa: placa(idPlaca) }), [], idPlaca)
  }
  const cincoVolts = sintetico("a-cinco-fixture", "V5")
  assert.equal(evaluarRequisito(cincoVolts, {}, { placa: placa(ESP32) }).length, 1)
  assert.deepEqual(evaluarRequisito(cincoVolts, {}, { placa: placa(ESP32), cadenaPorTerminal: { salida: ["resistencia", "resistencia"] } }), [])
  assert.deepEqual(evaluarRequisito(cincoVolts, {}, { placa: placa(UNO) }), [])
})

test("NIV-6 el requisito tiene evaluador real (la admisión no lo da por verificado si no) y el LED sigue pidiendo su resistencia como antes", () => {
  assert.ok(TIPOS_DE_REQUISITO_CON_EVALUADOR.has("adaptacion-nivel"))
  const led = K.tipoComponente("led")
  assert.equal(evaluarRequisito(led, {}).length, 1)
  assert.deepEqual(evaluarRequisito(led, { anodo: ["resistencia"] }), [])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Pines
// ════════════════════════════════════════════════════════════════════════════════════

test("PIN-1 Trig en un pin sólo-entrada (GPIO34) no sirve; Echo en GPIO34 sí (la placa sólo lo lee y no necesita pull-up)", () => {
  const conTrigEn34 = proyecto(base(ESP32, { ...PINES_ESP32, trig: "GPIO34" }))
  assert.ok(motivosDe(conTrigEn34).some((m) => m.codigo === "CAPACIDAD_PIN_INCOMPATIBLE" && m.datos.terminal === "trig" && m.severidad === "blocking"))
  const conEchoEn34 = proyecto(conDivisor({ ...PINES_ESP32, echo: "GPIO34" }))
  assert.deepEqual(motivosDe(conEchoEn34).filter((m) => m.severidad === "blocking"), [], JSON.stringify(motivosDe(conEchoEn34)))
  assert.ok(K.pinesPermitidos(ESP32, "hcsr04", "echo").some((p) => p.id === "GPIO34"), "GPIO34 se ofrece para Echo")
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión: autoridad eléctrica humana, dibujo verificado, palabras para el alumno
// ════════════════════════════════════════════════════════════════════════════════════

test("ADM-1 hcsr04 entra a oficiales como resultado DERIVADO de la admisión, con todos los flags verdaderos y sin problemas", () => {
  const informe = admitirComponente(K, "hcsr04")
  assert.deepEqual(informe.flags, { semantico: true, electrico: true, representacion: { wokwi: true }, acciones: null, pedagogia: true, procedencia: true })
  assert.deepEqual(informe.problemas, [])
  assert.equal(informe.officiallySupported, true)
  assert.deepEqual(oficialmenteSoportados(K), CATALOGO_FIJADO.oficiales)
})

test("ADM-2 la revisión eléctrica es humana, nombra ESTE par y dice lo que NO se sabe (Echo inferido, sin medir); el UNO no está revisado", () => {
  const revisiones = REVISIONES_DE_COMPONENTE.filter((r) => r.tipo === "hcsr04")
  assert.equal(revisiones.length, 1)
  const [r] = revisiones
  assert.equal(r.placa, ESP32)
  assert.match(r.revisadoPor, /revisión humana de Alejandro Palestrini .*2026-12-02/)
  for (const fragmento of ["Echo NO se conecta directo", "divisor de 1 kΩ", "2 kΩ", "se asume igual a la de alimentación", "HCSR04-ECHO-01", "No cubre las variantes de 3,3 V ni el Arduino UNO", "1e6cf815d40d4fb8aa84697c5f4d2392390e2b9ec55f40d55186eea5e6c75690", "450a9f7b5cdaadfb8dce6f1f5b51ebe825c40976fb798afb85cd1d7c9019c510"]) {
    assert.ok(r.evidencia.includes(fragmento), `la revisión perdió: ${fragmento}`)
  }
  assert.equal(compatibilidadRevisada("hcsr04", ESP32), true)
  assert.equal(compatibilidadRevisada("hcsr04", UNO), false)
})

test("ADM-3 el dibujo es el del bundle y cada pata tiene su ancla verificada; hay nombre y rótulo es-AR para las cuatro", () => {
  assert.equal(ELEMENTO_WOKWI_POR_TIPO.hcsr04, "wokwi-hc-sr04")
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["wokwi-hc-sr04"], ["VCC", "TRIG", "ECHO", "GND"])
  assert.deepEqual(TERMINAL_WOKWI_POR_TIPO.hcsr04, { vcc: "VCC", trig: "TRIG", echo: "ECHO", gnd: "GND" })
  assert.equal(K.nombre("componente", "hcsr04"), "Sensor ultrasónico HC-SR04")
  for (const t of ["vcc", "trig", "echo", "gnd"]) assert.notEqual(K.etiquetaDeTerminal("hcsr04", t), t, `${t} caería al id crudo`)
  assert.match(explicacionDeRequisito("adaptacion-nivel", "Sensor ultrasónico HC-SR04"), /Baja la tensión .*HC-SR04.*divisor/)
})

test("ADM-4 la admisión no da por bueno un conocimiento a medias: nivelDeSalida sin requisito, disparo que no es salida, divisor sin valores", () => {
  const conocimientoCon = (pieza) => crearConocimiento(construirCatalogo({ version: "0.0.0-fixture", componentes: [...COMPONENTES_CATALOGO_MINIMO.filter((c) => c.id !== "hcsr04"), pieza], placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex))
  const problemasDe = (pieza) => admitirComponente(conocimientoCon(pieza), "hcsr04")
  // Control: la pieza tal cual, en el catálogo de prueba, pasa. Sin esto las tres de abajo
  // podrían fallar por otra cosa.
  assert.equal(problemasDe(HCSR04).officiallySupported, true)

  const sinRequisito = problemasDe({ ...HCSR04, requisitos: [] })
  assert.equal(sinRequisito.flags.electrico, false)
  assert.ok(sinRequisito.problemas.some((p) => p.includes("declara nivelDeSalida y ningún requisito")), JSON.stringify(sinRequisito.problemas))

  // El disparo tiene DOS condiciones y cada una necesita su caso. La primera versión de este test
  // usaba un solo caso (disparo = "echo"), que cae por "es el mismo terminal de la lectura": al
  // quitar a propósito la condición de la dirección seguía verde (mutación M12). Era un test
  // hueco para la mitad de la regla. Ahora hay un terminal de entrada DISTINTO del de la lectura.
  const conDisparo = (terminalDeDisparo, terminales = HCSR04.terminales) => problemasDe({ ...HCSR04, terminales, capacidades: HCSR04.capacidades.map((c) => ({ ...c, lectura: { ...c.lectura, terminalDeDisparo } })) })
  const otraEntrada = { id: "otra", rol: "senal", electrica: "digital", direccion: "entrada" }
  const disparoDeEntrada = conDisparo("otra", [...HCSR04.terminales, otraEntrada])
  assert.equal(disparoDeEntrada.flags.semantico, false)
  assert.ok(disparoDeEntrada.problemas.some((p) => p.includes('terminal de disparo "otra"')), JSON.stringify(disparoDeEntrada.problemas))
  // Control del caso de arriba: el mismo terminal extra, pero de SALIDA, sí vale como disparo.
  assert.equal(conDisparo("otra", [...HCSR04.terminales, { ...otraEntrada, direccion: "salida" }]).flags.semantico, true)
  // Mismo terminal para disparar y para leer. Con "echo" no se aislaba (echo además es de
  // entrada: mutación M17 verde): se arma con Trig, que es salida y va a un pin, en los dos papeles.
  const disparoPorLaLectura = problemasDe({ ...HCSR04, capacidades: HCSR04.capacidades.map((c) => ({ ...c, lectura: { ...c.lectura, terminal: "trig", terminalDeDisparo: "trig" } })) })
  assert.equal(disparoPorLaLectura.flags.semantico, false)
  assert.deepEqual(disparoPorLaLectura.problemas.filter((p) => p.startsWith("semantico")).length, 1, JSON.stringify(disparoPorLaLectura.problemas))
  assert.ok(disparoPorLaLectura.problemas.some((p) => p.includes('terminal de disparo "trig"')))
  // Un terminal que no va a un pin no puede ser el disparo, aunque el dato le ponga "salida".
  const disparoQueNoVaAUnPin = conDisparo("riel", [...HCSR04.terminales, { id: "riel", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5", direccion: "salida" }])
  assert.ok(disparoQueNoVaAUnPin.problemas.some((p) => p.includes('terminal de disparo "riel"')), JSON.stringify(disparoQueNoVaAUnPin.problemas))
  assert.equal(conDisparo("no-existe").flags.semantico, false)

  const sinValores = problemasDe({ ...HCSR04, requisitos: [{ tipo: "adaptacion-nivel", enTerminal: "echo", spec: { tipoComponente: "resistencia" } }] })
  assert.equal(sinValores.flags.electrico, false)
  assert.equal(sinValores.problemas.filter((p) => p.includes("no trae un valor en ohm")).length, 2)

  const nivelSinAlimentacion = problemasDe({ ...HCSR04, terminales: HCSR04.terminales.map((t) => (t.id === "echo" ? { ...t, nivelDeSalida: "trig" } : t)) })
  assert.equal(nivelSinAlimentacion.flags.semantico, false)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Vista física: el divisor se ve como divisor
// ════════════════════════════════════════════════════════════════════════════════════

const cable = (vista, id) => vista.cables.find((c) => c.id === id)
const extremoDe = (e) => (e.tipo === "pinPlaca" ? `pin:${e.pinSemantico}` : e.tipo === "rielFijo" ? `riel:${e.destino}:${e.potencia?.id ?? null}` : `${e.componente}.${e.terminal}`)

test("VIS-1 con divisor, el pin de la placa sale del PUNTO MEDIO, nunca de Echo; la segunda resistencia va a GND; cada una muestra su valor", () => {
  const p = proyecto(conDivisor())
  const vista = proyectarVista(p, K.catalogo)
  const pin = cable(vista, "cable-pin-cmp-0-echo")
  assert.deepEqual([extremoDe(pin.desde), extremoDe(pin.hasta)], ["pin:GPIO18", "cmp-3.b"], "el cable del pin tiene que llegar a la pata libre de la resistencia en serie")
  assert.equal(vista.cables.some((c) => c.id.startsWith("cable-pin-") && [c.desde, c.hasta].some((e) => extremoDe(e) === "cmp-0.echo")), false, "ningún cable une Echo directo con un pin")
  const masa = cable(vista, "cable-divisor-masa-cmp-4")
  assert.deepEqual([extremoDe(masa.desde), extremoDe(masa.hasta)], ["cmp-4.b", "riel:GND:GND"])
  // Las dos conexiones de la IR se dibujan una sola vez cada una.
  const deConexion = vista.cables.filter((c) => c.id.startsWith("cable-conexion-")).map((c) => [extremoDe(c.desde), extremoDe(c.hasta)].sort().join(" ~ ")).sort()
  assert.deepEqual(deConexion, ["cmp-0.echo ~ cmp-3.a", "cmp-1.anodo ~ cmp-2.a", "cmp-3.b ~ cmp-4.a"])
  assert.equal(new Set(vista.cables.map((c) => c.id)).size, vista.cables.length, "ids de cable duplicados")
  const porId = Object.fromEntries(vista.componentes.map((c) => [c.id, c]))
  assert.equal(porId["cmp-3"].atributos.value, "1000")
  assert.equal(porId["cmp-4"].atributos.value, "2000")
  assert.equal(porId["cmp-2"].atributos.value, "220", "la resistencia del LED no se confunde con las del divisor")
})

test("VIS-2 las dos resistencias del divisor quedan agrupadas con el sensor, justo antes de él, en orden serie → a masa, con la explicación del divisor", () => {
  const p = proyecto(conDivisor())
  const vista = proyectarVista(p, K.catalogo)
  const orden = vista.componentes.map((c) => c.id)
  assert.deepEqual(orden.slice(orden.indexOf("cmp-3"), orden.indexOf("cmp-0") + 1), ["cmp-3", "cmp-4", "cmp-0"])
  for (const id of ["cmp-3", "cmp-4"]) {
    const c = vista.componentes.find((x) => x.id === id)
    assert.equal(c.agrupadoCon, "cmp-0")
    assert.equal(c.zona, "entrada")
    assert.match(c.explicacion, /divisor de tensión/)
  }
  assert.equal(vista.componentes.find((x) => x.id === "cmp-2").agrupadoCon, "cmp-1", "la del LED sigue con su LED")
})

test("VIS-3 sin divisor la vista NO inventa uno: el cable va de Echo al pin (es lo que hay) y el motivo bloqueante llega con su explicación en castellano", () => {
  const p = proyecto(base(ESP32, PINES_ESP32))
  const vista = proyectarVista(p, K.catalogo)
  const pin = cable(vista, "cable-pin-cmp-0-echo")
  assert.deepEqual([extremoDe(pin.desde), extremoDe(pin.hasta)], ["pin:GPIO18", "cmp-0.echo"])
  assert.equal(vista.cables.some((c) => c.id.startsWith("cable-divisor-masa-")), false)
  assert.equal(vista.readiness.listo, false)
  const m = vista.motivos.find((x) => x.codigo === "REQUISITO_INSATISFECHO" && x.datos.requisito === "adaptacion-nivel")
  assert.ok(m)
  assert.equal(m.explicacion, "El Sensor ultrasónico HC-SR04 entrega 5 V por echo y esta placa trabaja con 3,3 V: conectado directo la puede dañar. Poné un divisor de tensión: dos resistencias en serie entre esa pata y GND, con el pin de la placa en el medio.")
})

test("VIS-4 fail-closed: una resistencia del divisor compartida con otra cosa no se funde (no se dibuja un divisor dudoso)", () => {
  const p = proyecto(conDivisor(PINES_ESP32, conectar(["cmp-4", "b"], ["cmp-1", "anodo"])))
  const vista = proyectarVista(p, K.catalogo)
  assert.equal(vista.cables.some((c) => c.id.startsWith("cable-divisor-masa-")), false)
  assert.equal(vista.componentes.find((x) => x.id === "cmp-4").agrupadoCon, null)
})

/** DOM mínimo (el mismo criterio que `vista-fisica-ux1.test.mjs`): alcanza para ver qué se pinta y dónde. */
function documentoFake() {
  const crear = (tag) => ({
    tagName: tag,
    atributos: {},
    hijos: [],
    textContent: "",
    setAttribute(k, v) {
      this.atributos[k] = String(v)
    },
    appendChild(h) {
      this.hijos.push(h)
      return h
    },
  })
  return { createElement: crear }
}
const todos = (nodo) => [nodo, ...(nodo.hijos ?? []).flatMap(todos)]

test("VIS-5 en el navegador las dos resistencias y el sensor quedan en UN solo grupo, en ese orden, con la explicación una vez (antes cada pieza abría su grupo y la segunda pisaba a la primera)", () => {
  const vista = proyectarVista(proyecto(conDivisor()), K.catalogo)
  const raiz = pintar(documentoFake(), planDePintado(vista))
  const entrada = raiz.circuito.hijos.find((z) => z.atributos["data-zona"] === "entrada")
  const grupos = todos(entrada).filter((x) => x.atributos["data-grupo-fusion"] === "true")
  assert.equal(grupos.length, 1, "un grupo para el sensor con su divisor, no uno por resistencia")
  assert.deepEqual(todos(grupos[0]).filter((x) => x.tagName.startsWith("wokwi-")).map((x) => x.tagName), ["wokwi-resistor", "wokwi-resistor", "wokwi-hc-sr04"])
  const explicaciones = todos(grupos[0]).filter((x) => /divisor de tensión/.test(x.textContent ?? ""))
  assert.equal(explicaciones.length, 1, "la misma frase no se repite por cada resistencia")
  // El LED conserva su propio grupo, con su única resistencia.
  const salida = raiz.circuito.hijos.find((z) => z.atributos["data-zona"] === "salida")
  const grupoLed = todos(salida).filter((x) => x.atributos["data-grupo-fusion"] === "true")
  assert.equal(grupoLed.length, 1)
  assert.deepEqual(todos(grupoLed[0]).filter((x) => x.tagName.startsWith("wokwi-")).map((x) => x.tagName), ["wokwi-resistor", "wokwi-led"])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Generabilidad: admitido no es generable
// ════════════════════════════════════════════════════════════════════════════════════

// GEN-1 y GEN-2 afirmaban, en el corte de conocimiento (22cba64), que la pieza NO llegaba a
// programa: el protocolo `pulso-eco` no tenía backend. El corte de código lo agregó y estos dos
// tests cambiaron A PROPÓSITO (el propio GEN-1 lo avisaba). Lo que conservan: que la falta de
// backend falla cerrado y con datos, y que el UNO sigue sin revisión. El programa en sí y el
// driver se prueban en `codegen-pulso-eco.test.mjs`.
test("GEN-1 admitido en ESP32, no en UNO (sin revisión del par); sin backend la lectura no está soportada y lo dice con datos; con backend, llega a programa en ESP32", () => {
  const g = generabilidad(K).componentes.find((c) => c.tipo === "hcsr04")
  assert.deepEqual(g.porPlaca.find((p) => p.placa === ESP32), { placa: ESP32, admitido: true, problemas: [] })
  const uno = g.porPlaca.find((p) => p.placa === UNO)
  assert.equal(uno.admitido, false)
  assert.ok(uno.problemas.some((p) => p.includes("sin revisión eléctrica humana para la placa")))
  assert.deepEqual(g.generableEn, [ESP32])
  assert.deepEqual(g.capacidades.find((c) => c.capacidad === "distancia").generableEn, [ESP32])
  const sinBackend = Object.fromEntries(Object.entries(BACKENDS_DE_PROTOCOLO).filter(([p]) => p !== "pulso-eco"))
  const sin = generabilidad(K, { protocolos: sinBackend }).componentes.find((c) => c.tipo === "hcsr04")
  const d = sin.capacidades.find((c) => c.capacidad === "distancia")
  assert.deepEqual(d.lectura, { soportada: false, codigo: "CODEGEN_PROTOCOLO_SIN_BACKEND", datos: { tipo: "hcsr04", capacidad: "distancia", protocolo: "pulso-eco" }, mecanismo: null, protocolo: null })
  assert.deepEqual(d.generableEn, [])
  assert.deepEqual(sin.generableEn, [])
})

test("GEN-2 generarPrograma de un proyecto LISTO con hcsr04: sin backend falla cerrado y sin archivos; con backend genera; sin divisor, nunca", () => {
  const p = proyecto(conDivisor(PINES_ESP32, regla))
  assert.equal(readinessDe(p).listo, true)
  const sinBackend = Object.fromEntries(Object.entries(BACKENDS_DE_PROTOCOLO).filter(([protocolo]) => protocolo !== "pulso-eco"))
  const r = generarPrograma(p, K, { protocolos: sinBackend })
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PROTOCOLO_SIN_BACKEND")
  assert.equal(r.error.datos.protocolo, "pulso-eco")
  assert.ok(!("archivos" in r))
  assert.equal(generarPrograma(p, K).ok, true)
  const directo = generarPrograma(proyecto(base(ESP32, PINES_ESP32, 0, [regla])), K)
  assert.equal(directo.ok, false)
  assert.equal(directo.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
})
