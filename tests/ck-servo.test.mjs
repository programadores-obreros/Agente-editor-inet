// CK-SERVO, corte V-1: el micro servo SG90 entra al catálogo. Visible y armable en ESP32 DevKit V1.
// En V-1 todavía NO llegaba a programa; el corte V-2 (`codegen-servo.test.mjs`) le dio escritura,
// y GEN-1 de acá abajo pasó de afirmar «no es generable» a afirmar dónde sí y dónde no.
//
// Qué trae de nuevo, y por lo tanto qué protege este archivo:
// - un actuador que no se prende ni se apaga: dos estados objetivo complementarios, `mover` y
//   `volver`, cada uno con su ángulo guardado en la pieza (`PropiedadDeclarada.estadoDe`);
// - la PRIMERA validación de `Componente.propiedades`: hasta este corte era una bolsa que nadie
//   miraba (`ir.ts` decía que la validaba el catálogo y no había nada);
// - un límite declarado de piezas por proyecto y un aviso que no bloquea, los dos por dato;
// - la revisión eléctrica humana del par (servo-sg90, esp32-devkit-v1), del 2026-12-03.
//
// Decisiones del dueño y evidencia: ~/tecnia-bot-docs/servo-design-gate/.
//
// Mutaciones: ver el mensaje del commit de este corte (qué línea se rompió y qué test la vio).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente, oficialmenteSoportados, REVISIONES_DEL_ANEXO } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { vocabularioDesdeCatalogo } = await import(join(REPO, "opencode/conocimiento/vocabulario.ts"))
const { REVISIONES_DE_COMPONENTE } = await import(join(REPO, "opencode/conocimiento/anexos/revision-electrica.ts"))
const { PINES_VERIFICADOS_WOKWI } = await import(join(REPO, "opencode/conocimiento/anexos/golden-wokwi.ts"))
const { MAGNITUDES, UNIDADES, AVISOS_DE_COMPONENTE } = await import(join(REPO, "opencode/nucleo/registros/vocabulario.ts"))
const { ACCIONES } = await import(join(REPO, "opencode/nucleo/ir.ts"))
const { construirCatalogo, canonicalizarCatalogo, proyeccionSemanticaCatalogo, complementoDeAccion, evaluarPropiedades } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { canonicalizar } = await import(join(REPO, "opencode/nucleo/canonico.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO, SERVO_SG90 } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { crearProyecto, cargarProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { generabilidad } = await import(join(REPO, "opencode/codegen/generabilidad.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const SERVO = "servo-sg90"
const AVISO = "El Servo SG90 puede pedir más corriente de la que entrega la placa. Si la placa se reinicia cuando se mueve, necesita una fuente de 5 V aparte, con su GND unido al GND de la placa."

/** Proyecto real por las operaciones del Engine (ids y fecha fijos: determinismo). */
function proyecto(ops, catalogo = K.catalogo) {
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-ck-servo", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const POSICIONES = { posicionDeTrabajo: 90, posicionDeReposo: 0 }
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion
const reglaCon = (accion, actuador = "cmp-1") => ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador, accion } } }]
/**
 * Placa + pulsador (cmp-0) + servo (cmp-1), con sus pines, y lo que se le agregue. `SIN_BOLSA`
 * agrega el servo sin `propiedades` (lo que haría un agente que no leyó el vocabulario). No se usa
 * `undefined` para eso: dispara el valor por defecto del parámetro, y la primera versión de
 * VAL-2 y VIS-3 creía estar probando un servo sin posiciones cuando en realidad las tenía.
 */
const SIN_BOLSA = null
const base = (propiedades = POSICIONES, extra = [], pinDelServo = "GPIO18") => [
  ["SetPlaca", { placa: ESP32 }],
  ["AgregarComponente", { tipo: "pulsador" }],
  ["AgregarComponente", { tipo: SERVO, ...(propiedades === SIN_BOLSA ? {} : { propiedades }) }],
  ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }],
  ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: pinDelServo }],
  ...extra,
]
const motivosDe = (p, catalogo = K.catalogo) => validarProyecto(p, catalogo)
const readinessDe = (p) => derivarReadiness(p, motivosDe(p))
const bloqueantes = (p) => motivosDe(p).filter((m) => m.severidad === "blocking")
const datosDelCatalogo = (componentes = COMPONENTES_CATALOGO_MINIMO) => ({ version: VERSION_CATALOGO_MINIMO, componentes, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } })
const conServo = (transformar) => COMPONENTES_CATALOGO_MINIMO.map((c) => (c.id === SERVO ? transformar(c) : c))

// ════════════════════════════════════════════════════════════════════════════════════
// Catálogo
// ════════════════════════════════════════════════════════════════════════════════════

test("CAT-1 servo-sg90 existe: actuador de tres cables; la señal la maneja la placa (salida con PWM) y el servo no le devuelve tensión", () => {
  const c = K.tipoComponente(SERVO)
  assert.ok(c, "servo-sg90 no está en el catálogo")
  assert.equal(c.clase, "actuador")
  assert.deepEqual(c.terminales.map((t) => [t.id, t.rol, t.electrica, t.direccion ?? null, t.asignable]), [
    ["vcc", "alimentacion", "riel-fijo", null, false],
    ["senal", "senal", "digital", "salida", true],
    ["gnd", "tierra", "riel-fijo", null, false],
  ])
  const senal = c.terminales.find((t) => t.id === "senal")
  assert.equal(senal.requierePwm, true)
  assert.equal(senal.nivelDeSalida, undefined, "la señal va de la placa al servo: no hay nada que adaptar")
  assert.deepEqual(c.requisitos, [], "no lleva divisor ni resistencia")
  assert.deepEqual(c.capacidades, [], "no mide nada")
})

test("CAT-2 la alimentación va al riel de 5 V de CADA placa: VIN en el ESP32, 5V en el UNO; nunca a 3,3 V", () => {
  const vcc = K.tipoComponente(SERVO).terminales.find((t) => t.id === "vcc")
  assert.equal(vcc.destinoFijo, "V5")
  assert.deepEqual(K.resolverDestino(ESP32, vcc), { kind: "potencia", id: "VIN" })
  assert.deepEqual(K.resolverDestino(UNO, vcc), { kind: "potencia", id: "5V" })
})

test("CAT-3 dos estados complementarios (mover ↔ volver), cada uno con su posición de 0 a 180 grados; un servo por proyecto y un aviso de alimentación", () => {
  const c = K.tipoComponente(SERVO)
  assert.deepEqual(c.acciones, ["mover", "volver"])
  assert.equal(complementoDeAccion(c, "mover"), "volver")
  assert.equal(complementoDeAccion(c, "volver"), "mover")
  assert.equal(complementoDeAccion(c, "encender"), undefined, "un servo no se prende")
  assert.equal(complementoDeAccion(K.tipoComponente("led"), "mover"), undefined, "un LED no se mueve")
  assert.ok(ACCIONES.includes("mover") && ACCIONES.includes("volver"), "el dominio de la IR tiene que admitirlas o la regla no se puede guardar")
  const grados = (valor) => ({ valor, unidad: "grado", magnitud: "angulo" })
  assert.deepEqual(JSON.parse(JSON.stringify(c.propiedades)), [
    { id: "posicionDeTrabajo", magnitud: "angulo", unidad: "grado", rango: { min: grados(0), max: grados(180) }, estadoDe: "mover" },
    { id: "posicionDeReposo", magnitud: "angulo", unidad: "grado", rango: { min: grados(0), max: grados(180) }, estadoDe: "volver" },
  ])
  assert.equal(c.maximoPorProyecto, 1)
  assert.deepEqual([...c.avisos], ["alimentacion-no-garantizada"])
  assert.ok(AVISOS_DE_COMPONENTE.includes("alimentacion-no-garantizada"))
  assert.deepEqual([...MAGNITUDES.angulo.unidades], ["grado"])
  assert.deepEqual({ ...UNIDADES.grado }, { ucum: "deg", simbolo: "°" })
})

test("CAT-4 identidad: el catálogo activo es el fijado; las acciones nuevas y los tres campos nuevos de la pieza son semántica (cambiarlos cambia el hash)", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  const hashDe = (componentes) => sha256Hex(canonicalizarCatalogo(datosDelCatalogo(componentes)))
  assert.equal(hashDe(COMPONENTES_CATALOGO_MINIMO), K.catalogo.hash, "control: sin tocar nada da el hash activo")
  assert.notEqual(hashDe(COMPONENTES_CATALOGO_MINIMO.filter((c) => c.id !== SERVO)), K.catalogo.hash, "sumar el servo cambia el significado")
  assert.notEqual(hashDe(conServo(({ propiedades, ...c }) => c)), K.catalogo.hash, "propiedades entra al hash")
  assert.notEqual(hashDe(conServo((c) => ({ ...c, propiedades: c.propiedades.map((p) => (p.id === "posicionDeTrabajo" ? { ...p, estadoDe: "volver" } : p)) }))), K.catalogo.hash, "estadoDe entra al hash")
  assert.notEqual(hashDe(conServo(({ maximoPorProyecto, ...c }) => c)), K.catalogo.hash, "maximoPorProyecto entra al hash")
  assert.notEqual(hashDe(conServo(({ avisos, ...c }) => c)), K.catalogo.hash, "avisos entra al hash")
  const proyeccion = proyeccionSemanticaCatalogo(datosDelCatalogo())
  assert.equal(sha256Hex(canonicalizar(proyeccion)), K.catalogo.hash)
  const sinElPar = { ...proyeccion, acciones: proyeccion.acciones.filter((a) => a.id !== "mover" && a.id !== "volver") }
  assert.notEqual(sha256Hex(canonicalizar(sinElPar)), K.catalogo.hash, "el par mover ↔ volver entra al hash")
})

// ════════════════════════════════════════════════════════════════════════════════════
// Propiedades declaradas (la regla pura)
// ════════════════════════════════════════════════════════════════════════════════════

test("PROP-1 evaluarPropiedades: completas y en rango no dicen nada; los bordes 0 y 180 valen", () => {
  const c = K.tipoComponente(SERVO)
  assert.deepEqual(evaluarPropiedades(c, POSICIONES), [])
  assert.deepEqual(evaluarPropiedades(c, { posicionDeTrabajo: 180, posicionDeReposo: 0 }), [])
  assert.deepEqual(evaluarPropiedades(c, { posicionDeTrabajo: 0, posicionDeReposo: 180 }), [])
  assert.deepEqual(evaluarPropiedades(c, { posicionDeTrabajo: 45.5, posicionDeReposo: 0, color: "azul" }), [], "lo que la pieza no declara no se mira")
})

test("PROP-2 evaluarPropiedades: cada defecto con su causa, uno por propiedad, sin convertir nada", () => {
  const c = K.tipoComponente(SERVO)
  const de = (propiedades) => evaluarPropiedades(c, propiedades)
  assert.deepEqual(de({}), [{ causa: "faltante", propiedad: "posicionDeTrabajo" }, { causa: "faltante", propiedad: "posicionDeReposo" }])
  assert.deepEqual(de({ posicionDeTrabajo: 90 }), [{ causa: "faltante", propiedad: "posicionDeReposo" }])
  assert.deepEqual(de({ posicionDeTrabajo: null, posicionDeReposo: 0 }), [{ causa: "faltante", propiedad: "posicionDeTrabajo" }])
  // Cada valor que NO es un número finito, por separado: un solo caso no aislaba las condiciones.
  for (const valor of ["90", NaN, Infinity, -Infinity, true, [90], { valor: 90 }]) {
    assert.deepEqual(de({ posicionDeTrabajo: valor, posicionDeReposo: 0 }), [{ causa: "no-numerica", propiedad: "posicionDeTrabajo" }], `valor ${String(valor)}`)
  }
  assert.deepEqual(de({ posicionDeTrabajo: 181, posicionDeReposo: 0 }), [{ causa: "fuera-de-rango", propiedad: "posicionDeTrabajo", valor: 181 }])
  assert.deepEqual(de({ posicionDeTrabajo: 90, posicionDeReposo: -1 }), [{ causa: "fuera-de-rango", propiedad: "posicionDeReposo", valor: -1 }])
  assert.deepEqual(de({ posicionDeTrabajo: 180.5, posicionDeReposo: -0.5 }).map((d) => d.causa), ["fuera-de-rango", "fuera-de-rango"])
})

test("PROP-3 una pieza que no declara propiedades no gana ningún motivo, traiga lo que traiga su bolsa", () => {
  assert.deepEqual(evaluarPropiedades(K.tipoComponente("led"), { posicionDeTrabajo: 999, cualquiera: "cosa" }), [])
  const p = proyecto([["SetPlaca", { placa: ESP32 }], ["AgregarComponente", { tipo: "led", propiedades: { posicionDeTrabajo: 999 } }]])
  assert.deepEqual(motivosDe(p).filter((m) => ["PROPIEDAD_INVALIDA", "LIMITE_DE_PIEZAS_EXCEDIDO", "AVISO_DE_COMPONENTE"].includes(m.codigo)), [])
})

// ════════════════════════════════════════════════════════════════════════════════════
// Validación (Engine + readiness)
// ════════════════════════════════════════════════════════════════════════════════════

test("VAL-1 un servo con sus dos posiciones, su pin y su regla queda LISTO; lo único que dice el motor es el aviso de alimentación, que no bloquea", () => {
  const p = proyecto(base(POSICIONES, [reglaCon("mover")]))
  assert.deepEqual(readinessDe(p), { incompleto: false, invalido: false, listo: true })
  assert.deepEqual(motivosDe(p), [
    { codigo: "AVISO_DE_COMPONENTE", categoria: "componente", severidad: "warning", clasificacion: "representable", entidad: { tipo: "componente", id: "cmp-1" }, datos: { componente: SERVO, aviso: "alimentacion-no-garantizada" } },
  ])
  // La regla al revés también vale: «mientras esté presionado, el servo está en reposo».
  assert.equal(readinessDe(proyecto(base(POSICIONES, [reglaCon("volver")]))).listo, true)
})

test("VAL-2 sin sus posiciones el servo ENTRA al proyecto (representable) pero no queda listo: un motivo bloqueante por cada posición que falta, con el rango", () => {
  const p = proyecto(base(SIN_BOLSA, [reglaCon("mover")]))
  assert.deepEqual(readinessDe(p), { incompleto: false, invalido: true, listo: false })
  assert.deepEqual(bloqueantes(p), ["posicionDeTrabajo", "posicionDeReposo"].map((propiedad) => ({
    codigo: "PROPIEDAD_INVALIDA",
    categoria: "componente",
    severidad: "blocking",
    clasificacion: "representable",
    entidad: { tipo: "componente", id: "cmp-1" },
    datos: { componente: SERVO, causa: "faltante", propiedad, minimo: 0, maximo: 180, unidad: "grado" },
  })))
  // Con una sola, falta la otra y nada más.
  assert.deepEqual(bloqueantes(proyecto(base({ posicionDeTrabajo: 90 }))).map((m) => [m.datos.causa, m.datos.propiedad]), [["faltante", "posicionDeReposo"]])
})

test("VAL-3 una posición fuera de 0–180 o que no es un número bloquea, y el motivo dice cuál y por qué", () => {
  const fuera = bloqueantes(proyecto(base({ posicionDeTrabajo: 200, posicionDeReposo: 0 })))
  assert.deepEqual(fuera.map((m) => [m.codigo, m.datos.causa, m.datos.propiedad, m.datos.valor]), [["PROPIEDAD_INVALIDA", "fuera-de-rango", "posicionDeTrabajo", 200]])
  const texto = bloqueantes(proyecto(base({ posicionDeTrabajo: 90, posicionDeReposo: "0" })))
  assert.deepEqual(texto.map((m) => [m.codigo, m.datos.causa, m.datos.propiedad]), [["PROPIEDAD_INVALIDA", "no-numerica", "posicionDeReposo"]])
  assert.equal("valor" in texto[0].datos, false, "un valor que no es número no se repite en el motivo")
  // Control: los bordes no bloquean.
  assert.deepEqual(bloqueantes(proyecto(base({ posicionDeTrabajo: 180, posicionDeReposo: 0 }))), [])
})

test("VAL-4 un solo servo por proyecto: el segundo bloquea y es el único marcado; el primero sigue sano", () => {
  const dos = proyecto(base(POSICIONES, [["AgregarComponente", { tipo: SERVO, propiedades: POSICIONES }]]))
  assert.deepEqual(bloqueantes(dos), [
    { codigo: "LIMITE_DE_PIEZAS_EXCEDIDO", categoria: "componente", severidad: "blocking", clasificacion: "representable", entidad: { tipo: "componente", id: "cmp-2" }, datos: { componente: SERVO, maximo: 1 } },
  ])
  assert.equal(readinessDe(dos).listo, false)
  // Control: con uno solo no aparece, y dos LEDs (que no declaran límite) tampoco lo disparan.
  assert.deepEqual(bloqueantes(proyecto(base())), [])
  const dosLeds = proyecto([["SetPlaca", { placa: ESP32 }], ["AgregarComponente", { tipo: "led" }], ["AgregarComponente", { tipo: "led" }]])
  assert.equal(motivosDe(dosLeds).some((m) => m.codigo === "LIMITE_DE_PIEZAS_EXCEDIDO"), false)
  // El límite sale del dato: con `maximoPorProyecto: 2` en un catálogo de prueba, dos entran y el tercero no.
  const k2 = crearConocimiento(construirCatalogo({ ...datosDelCatalogo(conServo((c) => ({ ...c, maximoPorProyecto: 2 }))), version: "0.0.0-fixture" }, sha256Hex))
  const tres = proyecto(base(POSICIONES, [["AgregarComponente", { tipo: SERVO, propiedades: POSICIONES }], ["AgregarComponente", { tipo: SERVO, propiedades: POSICIONES }]]), k2.catalogo)
  assert.deepEqual(motivosDe(tres, k2.catalogo).filter((m) => m.codigo === "LIMITE_DE_PIEZAS_EXCEDIDO").map((m) => [m.entidad.id, m.datos.maximo]), [["cmp-3", 2]])
})

test("VAL-5 el aviso de alimentación sale del dato de la pieza: uno por servo, warning; una pieza sin avisos no lo trae", () => {
  const avisos = (p, catalogo) => motivosDe(p, catalogo).filter((m) => m.codigo === "AVISO_DE_COMPONENTE")
  assert.deepEqual(avisos(proyecto(base())).map((m) => [m.entidad.id, m.severidad, m.datos.aviso]), [["cmp-1", "warning", "alimentacion-no-garantizada"]])
  const sinAvisos = crearConocimiento(construirCatalogo({ ...datosDelCatalogo(conServo(({ avisos: _, ...c }) => c)), version: "0.0.0-fixture" }, sha256Hex))
  assert.deepEqual(avisos(proyecto(base(), sinAvisos.catalogo), sinAvisos.catalogo), [])
})

test("VAL-6 la señal del servo no va a un pin de sólo entrada, y las acciones no se cruzan: un servo no se «enciende» y un LED no se «mueve»", () => {
  const enSoloEntrada = proyecto(base(POSICIONES, [], "GPIO34"))
  assert.equal(readinessDe(enSoloEntrada).listo, false)
  assert.ok(bloqueantes(enSoloEntrada).some((m) => m.entidad?.id === "cmp-1" && m.datos?.pin === "GPIO34"), JSON.stringify(bloqueantes(enSoloEntrada)))
  const servoEncendido = motivosDe(proyecto(base(POSICIONES, [reglaCon("encender")])))
  assert.deepEqual(servoEncendido.filter((m) => m.codigo === "ACCION_NO_SOPORTADA").map((m) => [m.datos.componente, m.datos.accion, m.datos.soportadas]), [["cmp-1", "encender", ["mover", "volver"]]])
  const ledMovido = motivosDe(proyecto(base(POSICIONES, [["AgregarComponente", { tipo: "led" }], reglaCon("mover", "cmp-2")])))
  assert.deepEqual(ledMovido.filter((m) => m.codigo === "ACCION_NO_SOPORTADA").map((m) => [m.datos.componente, m.datos.accion]), [["cmp-2", "mover"]])
})

test("VAL-7 persistible ⇒ recargable: un proyecto con servo, sus posiciones y la regla «mover» vuelve del disco igual", () => {
  const p = proyecto(base(POSICIONES, [reglaCon("mover")]))
  const r = cargarProyecto(JSON.parse(JSON.stringify(p)))
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.deepEqual(JSON.parse(JSON.stringify(r.proyecto)), JSON.parse(JSON.stringify(p)))
  // Una acción inventada sigue sin entrar: el dominio se amplió, no se abrió.
  const inventada = JSON.parse(JSON.stringify(p))
  inventada.comportamientos[0].entonces.accion = "girar"
  assert.equal(cargarProyecto(inventada).ok, false)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Admisión
// ════════════════════════════════════════════════════════════════════════════════════

test("ADM-1 servo-sg90 entra a oficiales como resultado DERIVADO de la admisión, con todos los flags verdaderos y sin problemas", () => {
  const informe = admitirComponente(K, SERVO)
  assert.deepEqual(informe.flags, { semantico: true, electrico: true, representacion: { wokwi: true }, acciones: true, pedagogia: true, procedencia: true })
  assert.deepEqual(informe.problemas, [])
  assert.equal(informe.officiallySupported, true)
  assert.deepEqual(oficialmenteSoportados(K), CATALOGO_FIJADO.oficiales)
})

// REESCRITO A PROPÓSITO en el corte U-5 (2026-12-04). Decía «el UNO no está revisado», contaba
// UNA sola revisión del servo (`length === 1`) y afirmaba que la generabilidad no admitía al UNO:
// era cierto hasta que el dueño firmó el par (servo, arduino-uno) ese día. Ahora hay una revisión
// por placa. Lo que este test sigue protegiendo es la del ESP32, con su texto; la del UNO tiene
// su propio archivo (`uno-servo-revision.test.mjs`). Que cada placa se sostiene con SU par, y no
// con el de la otra, se prueba sacando uno por vez.
test("ADM-2 la revisión eléctrica del ESP32 es humana, nombra ESTE par y dice lo que NO se sabe (corriente y recorrido en conflicto, sin medir); el UNO tiene la suya aparte", () => {
  const revisiones = REVISIONES_DE_COMPONENTE.filter((r) => r.tipo === SERVO)
  assert.deepEqual(revisiones.map((x) => x.placa), [ESP32, UNO], "una revisión por placa")
  const r = revisiones.find((x) => x.placa === ESP32)
  assert.match(r.revisadoPor, /revisión humana de Alejandro Palestrini .*2026-12-03/)
  for (const fragmento of ["UN solo servo desde VIN como límite declarado, no como garantía", "«0,5 A a 2 A»", "menos de 600 mA", "No se midió", "no lleva adaptación de nivel", "que obedezca a 3,3 V", "de 0 a 150°", "No cubre el Arduino UNO ni otros servos", "la pieza del aula puede serlo"]) {
    assert.ok(r.evidencia.includes(fragmento), `la revisión perdió: ${fragmento}`)
  }
  const g = generabilidad(K).componentes.find((c) => c.tipo === SERVO)
  assert.deepEqual(g.porPlaca.find((p) => p.placa === ESP32), { placa: ESP32, admitido: true, problemas: [] })
  assert.deepEqual(g.porPlaca.find((p) => p.placa === UNO), { placa: UNO, admitido: true, problemas: [] })
  // Cada placa con SU par: sacando uno, esa placa deja de estar admitida y la otra no se entera.
  for (const [sacada, laOtra] of [[UNO, ESP32], [ESP32, UNO]]) {
    const sin = { placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.filter((x) => !(x.tipo === SERVO && x.placa === sacada)) }
    const porPlaca = generabilidad(K, { revisiones: sin }).componentes.find((c) => c.tipo === SERVO).porPlaca
    assert.equal(porPlaca.find((p) => p.placa === sacada).admitido, false, `sin el par de ${sacada}`)
    assert.ok(porPlaca.find((p) => p.placa === sacada).problemas.some((p) => p.includes("sin revisión eléctrica humana para la placa")), sacada)
    assert.equal(porPlaca.find((p) => p.placa === laOtra).admitido, true, `${laOtra} no depende del par de ${sacada}`)
  }
})

test("ADM-3 la admisión no da por bueno un conocimiento a medias: cada defecto de las propiedades, del límite o de los avisos, con su caso", () => {
  const informeDe = (pieza) => admitirComponente(crearConocimiento(construirCatalogo({ ...datosDelCatalogo([...COMPONENTES_CATALOGO_MINIMO.filter((c) => c.id !== SERVO), pieza]), version: "0.0.0-fixture" }, sha256Hex)), SERVO)
  // Control: la pieza tal cual pasa en el catálogo de prueba. Sin esto los casos de abajo podrían fallar por otra cosa.
  assert.equal(informeDe(SERVO_SG90).officiallySupported, true)
  const conPropiedad = (cambio) => ({ ...SERVO_SG90, propiedades: SERVO_SG90.propiedades.map((p) => (p.id === "posicionDeTrabajo" ? { ...p, ...cambio } : p)) })
  const grados = (valor) => ({ valor, unidad: "grado", magnitud: "angulo" })
  const casos = [
    ["estadoDe de una acción que la pieza no ofrece", conPropiedad({ estadoDe: "encender" }), "semantico", "estadoDe nombra una acción que la pieza no ofrece"],
    ["dos propiedades para la misma acción", conPropiedad({ estadoDe: "volver" }), "semantico", 'la acción "volver" ya tiene otra propiedad'],
    ["unidad que no es de la magnitud", conPropiedad({ unidad: "cm" }), "semantico", "con unidad incoherente"],
    ["rango invertido", conPropiedad({ rango: { min: grados(180), max: grados(0) } }), "semantico", "con rango inválido"],
    ["rango en otra unidad", conPropiedad({ rango: { min: { valor: 0, unidad: "cm", magnitud: "distancia" }, max: grados(180) } }), "semantico", "con rango inválido"],
    ["sin rango", conPropiedad({ rango: undefined }), "semantico", "con rango inválido"],
    ["propiedad duplicada", { ...SERVO_SG90, propiedades: [...SERVO_SG90.propiedades, { ...SERVO_SG90.propiedades[0], estadoDe: undefined }] }, "semantico", "duplicada"],
    ["máximo cero", { ...SERVO_SG90, maximoPorProyecto: 0 }, "semantico", "maximoPorProyecto no es un entero positivo"],
    ["máximo con decimales", { ...SERVO_SG90, maximoPorProyecto: 1.5 }, "semantico", "maximoPorProyecto no es un entero positivo"],
    ["aviso que no está en el registro", { ...SERVO_SG90, avisos: ["inventado"] }, "semantico", 'aviso desconocido "inventado"'],
    ["propiedad sin texto para el alumno", { ...SERVO_SG90, propiedades: [...SERVO_SG90.propiedades, { ...SERVO_SG90.propiedades[0], id: "sinTexto", estadoDe: undefined }] }, "pedagogia", 'propiedad "sinTexto" caería al id crudo'],
  ]
  for (const [nombre, pieza, flag, fragmento] of casos) {
    const informe = informeDe(pieza)
    assert.equal(informe.flags[flag], false, `${nombre}: el flag ${flag} tenía que caer`)
    assert.equal(informe.officiallySupported, false, nombre)
    assert.ok(informe.problemas.some((p) => p.includes(fragmento)), `${nombre}: ${JSON.stringify(informe.problemas)}`)
  }
})

// ════════════════════════════════════════════════════════════════════════════════════
// Vista y palabras del alumno
// ════════════════════════════════════════════════════════════════════════════════════

test("VIS-1 se dibuja con la pieza del servo y sus tres patas reales; cada cable se nombra por su color", () => {
  assert.deepEqual(PINES_VERIFICADOS_WOKWI["wokwi-servo"], ["GND", "V+", "PWM"])
  const pieza = proyectarVista(proyecto(base()), K.catalogo).componentes.find((c) => c.id === "cmp-1")
  assert.equal(pieza.nombre, "Servo SG90")
  assert.equal(pieza.elementoWokwi, "wokwi-servo")
  assert.equal(pieza.zona, "salida")
  assert.deepEqual(Object.fromEntries(Object.entries(pieza.terminales).map(([id, t]) => [id, [t.nombreWokwiPieza, t.etiqueta]])), {
    vcc: ["V+", "cable rojo (5 V)"],
    senal: ["PWM", "cable naranja (señal)"],
    gnd: ["GND", "cable marrón (GND)"],
  })
  assert.equal(pieza.terminales.vcc.destino, "V5")
  assert.equal(pieza.terminales.senal.pinSemantico, "GPIO18")
})

test("VIS-2 la oración de la regla dice la posición CON su ángulo, y el reposo con el suyo; el selector sigue usando el rótulo sin número", () => {
  const vista = proyectarVista(proyecto(base({ posicionDeTrabajo: 90, posicionDeReposo: 12.5 }, [reglaCon("mover")])), K.catalogo)
  const [r] = vista.reglas
  assert.equal(r.texto, "Mientras el Pulsador esté presionado, el Servo SG90 está en su posición de trabajo (90°).")
  assert.deepEqual(r.traza.ramas, [
    "Si el Pulsador está presionado → la condición es verdadera → el Servo SG90 está en su posición de trabajo (90°).",
    "Si el Pulsador no está presionado → la condición es falsa → el Servo SG90 está en su posición de reposo (12,5°) (reposo).",
  ])
  assert.deepEqual(r.frase.salida, { clave: "en su posición de trabajo", etiqueta: "en su posición de trabajo" })
  // Al revés: el objetivo es el reposo y el complemento es el trabajo.
  const alReves = proyectarVista(proyecto(base({ posicionDeTrabajo: 90, posicionDeReposo: 12.5 }, [reglaCon("volver")])), K.catalogo).reglas[0]
  assert.equal(alReves.texto, "Mientras el Pulsador esté presionado, el Servo SG90 está en su posición de reposo (12,5°).")
  assert.match(alReves.traza.ramas[1], /está en su posición de trabajo \(90°\) \(reposo\)\.$/)
  // Sin el número no se inventa uno: queda el rótulo solo.
  const sinNumero = proyectarVista(proyecto(base({ posicionDeTrabajo: "90", posicionDeReposo: 0 }, [reglaCon("mover")])), K.catalogo).reglas[0]
  assert.equal(sinNumero.texto, "Mientras el Pulsador esté presionado, el Servo SG90 está en su posición de trabajo.")
  // Un LED no gana ningún paréntesis.
  const led = proyectarVista(proyecto([["SetPlaca", { placa: ESP32 }], ["AgregarComponente", { tipo: "pulsador" }], ["AgregarComponente", { tipo: "led" }], reglaCon("encender")]), K.catalogo).reglas[0]
  assert.equal(led.frase.salida.etiqueta, "encendido")
})

test("VIS-3 cada motivo nuevo llega a la ventana con su explicación en castellano, armada sólo con los datos del motivo", () => {
  const explicaciones = (p) => proyectarVista(p, K.catalogo).motivos.map((m) => [m.codigo, m.entidad?.id, m.explicacion])
  assert.deepEqual(explicaciones(proyecto(base())), [["AVISO_DE_COMPONENTE", "cmp-1", AVISO]])
  assert.deepEqual(explicaciones(proyecto(base(SIN_BOLSA))).filter(([codigo]) => codigo === "PROPIEDAD_INVALIDA"), [
    ["PROPIEDAD_INVALIDA", "cmp-1", "Al Servo SG90 le falta su posición de trabajo: un número entre 0 y 180."],
    ["PROPIEDAD_INVALIDA", "cmp-1", "Al Servo SG90 le falta su posición de reposo: un número entre 0 y 180."],
  ])
  const mal = proyecto(base({ posicionDeTrabajo: 190, posicionDeReposo: "0" }, [["AgregarComponente", { tipo: SERVO, propiedades: POSICIONES }]]))
  assert.deepEqual(explicaciones(mal).filter(([codigo]) => codigo !== "AVISO_DE_COMPONENTE"), [
    ["PROPIEDAD_INVALIDA", "cmp-1", "La posición de trabajo del Servo SG90 es 190 y tiene que estar entre 0 y 180."],
    ["PROPIEDAD_INVALIDA", "cmp-1", "La posición de reposo del Servo SG90 tiene que ser un número entre 0 y 180."],
    ["LIMITE_DE_PIEZAS_EXCEDIDO", "cmp-2", "Este proyecto admite un solo Servo SG90. Quitá el que sobra."],
  ])
})

test("VOC-1 el agente recibe lo que tiene que mandar: las dos posiciones requeridas con su rango y su acción, el máximo por proyecto y los dos estados con su complemento", () => {
  const voc = vocabularioDesdeCatalogo(K.catalogo, ["AgregarComponente"], K).componentes
  const servo = voc.find((c) => c.tipo === SERVO)
  assert.deepEqual(servo.propiedadesRequeridas, [
    { id: "posicionDeTrabajo", nombre: "posición de trabajo", unidad: "grado", minimo: 0, maximo: 180, estadoDe: "mover" },
    { id: "posicionDeReposo", nombre: "posición de reposo", unidad: "grado", minimo: 0, maximo: 180, estadoDe: "volver" },
  ])
  assert.equal(servo.maximoPorProyecto, 1)
  assert.deepEqual(servo.estadosDeSalida, [
    { estado: "en su posición de trabajo", accion: "mover", complemento: { estado: "en su posición de reposo", accion: "volver" } },
    { estado: "en su posición de reposo", accion: "volver", complemento: { estado: "en su posición de trabajo", accion: "mover" } },
  ])
  assert.ok(servo.terminales.find((t) => t.id === "senal").pinesPermitidos[ESP32].includes("GPIO18"))
  assert.equal(servo.terminales.find((t) => t.id === "senal").pinesPermitidos[ESP32].includes("GPIO34"), false, "un pin de sólo entrada no se ofrece")
  // Las piezas que no declaran nada no ganan claves nuevas en el vocabulario.
  const led = voc.find((c) => c.tipo === "led")
  assert.equal("propiedadesRequeridas" in led, false)
  assert.equal("maximoPorProyecto" in led, false)
})

// ════════════════════════════════════════════════════════════════════════════════════
// Generación: todavía no
// ════════════════════════════════════════════════════════════════════════════════════

// Hasta el corte V-2 este test afirmaba lo contrario (`generableEn: []`, `CODEGEN_SIN_ESCRITURA`):
// era cierto entonces. Se reescribió a propósito, no se «arregló»: el detalle del programa está
// en `codegen-servo.test.mjs`; acá queda la frontera, que es lo que V-1 protegía.
//
// Corte U-5a: el título decía «SÓLO en la placa revisada que tiene el temporizador; en el UNO no».
// Desde U-5a el UNO también tiene temporizador y backend, y el servo de este test está en D9, que
// es una de sus salidas: lo ÚNICO que sigue frenando al UNO es que el par (servo, UNO) no tiene
// revisión eléctrica firmada. El test afirmaba `ok === false` sin mirar el motivo, así que habría
// seguido verde aunque el motivo cambiara; ahora lo fija (`CODEGEN_NO_ADMITIDO`, por la pieza).
// Si alguien suma el par al anexo, este test se pone rojo: es a propósito, hay que reescribirlo.
//
// Corte U-5 (2026-12-04): pasó eso. El dueño firmó el par (servo, arduino-uno) y el título, que
// decía «en el UNO hay backend pero no revisión, y ahí generarPrograma falla cerrado», dejó de ser
// cierto: con el anexo real el servo en D9 del UNO genera. Se reescribió a propósito. La frontera
// que V-1 protegía sigue acá, movida a donde está hoy: el servo es generable en las placas con
// revisión firmada, y SIN el par de una placa ahí falla cerrado, sin archivos, por la pieza.
test("GEN-1 el servo es generable SÓLO donde su revisión eléctrica está firmada: hoy en las dos placas; sin el par del UNO, ahí generarPrograma falla cerrado y sin archivos", () => {
  const g = generabilidad(K).componentes.find((c) => c.tipo === SERVO)
  assert.deepEqual(g.generableEn, [ESP32, UNO])
  assert.deepEqual(g.acciones.map((a) => [a.accion, a.escritura.soportada, a.escritura.codigo, a.generableEn]), [
    ["mover", true, null, [ESP32, UNO]],
    ["volver", true, null, [ESP32, UNO]],
  ])
  assert.equal(g.porPlaca.find((a) => a.placa === UNO).admitido, true)
  const enUno = proyecto(base(POSICIONES, [reglaCon("mover")], "D9").map(([tipo, payload]) => (tipo === "SetPlaca" ? [tipo, { placa: UNO }] : tipo === "AsignarPin" && payload.componente === "cmp-0" ? [tipo, { ...payload, pin: "D2" }] : [tipo, payload])))
  const conElAnexo = generarPrograma(enUno, K)
  assert.equal(conElAnexo.ok, true, JSON.stringify(conElAnexo.error ?? null))
  assert.equal(conElAnexo.environment, UNO)
  const sinElPar = { placas: REVISIONES_DEL_ANEXO.placas, componentes: REVISIONES_DEL_ANEXO.componentes.filter((x) => !(x.tipo === SERVO && x.placa === UNO)) }
  assert.deepEqual(generabilidad(K, { revisiones: sinElPar }).componentes.find((c) => c.tipo === SERVO).generableEn, [ESP32])
  const r = generarPrograma(enUno, K, { revisiones: sinElPar })
  assert.equal(r.ok, false)
  assert.equal("archivos" in r, false)
  assert.equal(r.error.codigo, "CODEGEN_NO_ADMITIDO")
  assert.deepEqual(r.error.datos.noAdmitidos.map((x) => [x.kind, x.id]), [["componente", SERVO]])
})
