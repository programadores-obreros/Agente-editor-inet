// SetPropiedades: las propiedades de una pieza se pueden corregir después de agregarla.
//
// Por qué existe este archivo (sesión de placa del 2026-12-06, hallazgo H4): el agente agregó el
// servo con `AgregarComponente` sin `propiedades`. Quedaron dos `PROPIEDAD_INVALIDA` bloqueantes y
// no había operación para corregirlas: la bolsa sólo se escribía al agregar. El modelo dio vueltas
// y el alumno quedó trabado. `ck-servo.test.mjs` probaba que el motivo SALTA (`SIN_BOLSA`), pero
// ningún test probaba que se pudiera SALIR de él: ese hueco es lo que este archivo cierra.
//
// Lo que protege, cada cosa con su test:
// - el camino completo que faltaba: servo sin posiciones → motivo → SetPropiedades 90/0 → listo →
//   genera programa (núcleo) y lo mismo por la tool, que es por donde entra el agente;
// - que la operación REEMPLAZA (no mezcla) y que no juzga el valor: fuera de rango o no numérico
//   commitea y el motivo sigue, porque lo decide `validar-tecnico.ts`, no la operación;
// - que una pieza inexistente o un payload mal formado se rechazan sin tocar nada;
// - que `leer` muestra la bolsa de cada pieza y que el ejemplo de `AgregarComponente` trae las
//   propiedades (antes era `{tipo: "led"}`: copiarlo para el servo era exactamente el error de H4).
//
// Mutaciones: ver el mensaje del commit que trajo este archivo (qué línea se rompió y qué test la vio).

import test from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { readFileSync } from "node:fs"
import { REPO, nuevoDir, nuevoIdProyecto } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { vocabularioDesdeCatalogo } = await import(join(REPO, "opencode/conocimiento/vocabulario.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const proyectoFisico = (await import(join(REPO, "opencode/tool/proyecto-fisico.ts"))).default

const ESP32 = "esp32-devkit-v1"
const SERVO = "servo-sg90"
const POSICIONES = { posicionDeTrabajo: 90, posicionDeReposo: 0 }
const presionado = K.estadosDeEntrada("pulsador").find((e) => e.valor === "verdadero").condicion

const op = (p, tipo, payload, i = 0) => ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)

/** Placa + pulsador (cmp-0) + servo (cmp-1) SIN propiedades + pines + regla «mover». */
function servoSinPosiciones() {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-propiedades", ahora: () => "2026-01-01T00:00:00.000Z" })
  const ops = [
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo: "pulsador" }],
    ["AgregarComponente", { tipo: SERVO }],
    ["AsignarPin", { componente: "cmp-0", terminal: "senal", pin: "GPIO4" }],
    ["AsignarPin", { componente: "cmp-1", terminal: "senal", pin: "GPIO18" }],
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", ...presionado }, entonces: { actuador: "cmp-1", accion: "mover" } } }],
  ]
  ops.forEach(([tipo, payload], i) => {
    const r = op(p, tipo, payload, i)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const defectos = (p) => validarProyecto(p, K.catalogo).filter((m) => m.codigo === "PROPIEDAD_INVALIDA").map((m) => [m.datos.causa, m.datos.propiedad])
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo

// ════════════════════════════════════════════════════════════════════════════════════
// Núcleo
// ════════════════════════════════════════════════════════════════════════════════════

test("H4 el servo sin posiciones se corrige SIN quitarlo: motivo → SetPropiedades 90/0 → listo → genera programa", () => {
  const trabado = servoSinPosiciones()
  assert.deepEqual(defectos(trabado), [["faltante", "posicionDeTrabajo"], ["faltante", "posicionDeReposo"]])
  assert.equal(listo(trabado), false)
  assert.equal(generarPrograma(trabado, K).ok, false, "control: trabado no genera")

  const r = op(trabado, "SetPropiedades", { componente: "cmp-1", propiedades: POSICIONES })
  assert.equal(r.ok, true, JSON.stringify(r.motivos))
  assert.deepEqual(r.proyecto.componentes.find((c) => c.id === "cmp-1").propiedades, POSICIONES)
  // La decisión de reemplazar queda dicha, con lo que había (para un undo futuro). No bloquea.
  const info = r.motivos.find((m) => m.codigo === "PROPIEDADES_REEMPLAZADAS")
  assert.deepEqual(info, { codigo: "PROPIEDADES_REEMPLAZADAS", categoria: "operacion", severidad: "info", datos: { componente: "cmp-1", anteriores: {} } })

  assert.deepEqual(defectos(r.proyecto), [])
  assert.equal(listo(r.proyecto), true)
  const programa = generarPrograma(r.proyecto, K)
  assert.equal(programa.ok, true, JSON.stringify(programa.error ?? null))
})

test("H4 REEMPLAZA la bolsa entera, no mezcla: mandar sólo una posición deja la otra faltante (y lo dice el motivo, no se pierde callada)", () => {
  const sano = op(servoSinPosiciones(), "SetPropiedades", { componente: "cmp-1", propiedades: POSICIONES }).proyecto
  const r = op(sano, "SetPropiedades", { componente: "cmp-1", propiedades: { posicionDeTrabajo: 45 } })
  assert.equal(r.ok, true)
  assert.deepEqual(r.proyecto.componentes.find((c) => c.id === "cmp-1").propiedades, { posicionDeTrabajo: 45 })
  assert.deepEqual(r.motivos.find((m) => m.codigo === "PROPIEDADES_REEMPLAZADAS").datos.anteriores, POSICIONES)
  assert.deepEqual(defectos(r.proyecto), [["faltante", "posicionDeReposo"]])
  assert.equal(listo(r.proyecto), false)
})

test("H4 la operación no juzga el valor: fuera de rango o no numérico COMMITEA y el motivo sigue (lo decide la validación, Camino A)", () => {
  const p = servoSinPosiciones()
  const fuera = op(p, "SetPropiedades", { componente: "cmp-1", propiedades: { posicionDeTrabajo: 200, posicionDeReposo: -5 } })
  assert.equal(fuera.ok, true, "representable: la bolsa mala se guarda igual")
  assert.deepEqual(defectos(fuera.proyecto), [["fuera-de-rango", "posicionDeTrabajo"], ["fuera-de-rango", "posicionDeReposo"]])
  assert.equal(listo(fuera.proyecto), false)
  assert.equal(generarPrograma(fuera.proyecto, K).ok, false)

  const texto = op(p, "SetPropiedades", { componente: "cmp-1", propiedades: { posicionDeTrabajo: "90", posicionDeReposo: 0 } })
  assert.equal(texto.ok, true)
  assert.deepEqual(defectos(texto.proyecto), [["no-numerica", "posicionDeTrabajo"]])
  // Control: los bordes valen.
  assert.deepEqual(defectos(op(p, "SetPropiedades", { componente: "cmp-1", propiedades: { posicionDeTrabajo: 180, posicionDeReposo: 0 } }).proyecto), [])
})

test("H4 pieza inexistente: rechazo REFERENCIA_INEXISTENTE y el proyecto devuelto es la MISMA referencia", () => {
  const p = servoSinPosiciones()
  const r = op(p, "SetPropiedades", { componente: "cmp-99", propiedades: POSICIONES })
  assert.equal(r.ok, false)
  assert.deepEqual(r.motivos.map((m) => [m.codigo, m.clasificacion, m.datos]), [["REFERENCIA_INEXISTENTE", "rechazo", { componente: "cmp-99" }]])
  assert.equal(r.proyecto, p)
})

test("H4 payload mal formado: PAYLOAD_OPERACION_INVALIDO, claves exactas (una de más no se ignora callada)", () => {
  const p = servoSinPosiciones()
  for (const [caso, payload] of [
    ["sin propiedades", { componente: "cmp-1" }],
    ["propiedades no es objeto", { componente: "cmp-1", propiedades: 90 }],
    ["propiedades es un array", { componente: "cmp-1", propiedades: [90, 0] }],
    ["sin componente", { propiedades: POSICIONES }],
    ["clave de más", { componente: "cmp-1", propiedades: POSICIONES, tipo: SERVO }],
  ]) {
    const r = op(p, "SetPropiedades", payload)
    assert.equal(r.ok, false, caso)
    assert.equal(r.motivos[0].codigo, "PAYLOAD_OPERACION_INVALIDO", caso)
    assert.equal(r.proyecto, p, caso)
  }
})

test("H4 invariante de vista: sólo cambia la pieza destino; las demás piezas, cables y reglas son la MISMA referencia", () => {
  const p = servoSinPosiciones()
  const r = op(p, "SetPropiedades", { componente: "cmp-1", propiedades: POSICIONES })
  assert.equal(r.proyecto.componentes[0], p.componentes[0])
  assert.equal(r.proyecto.comportamientos, p.comportamientos)
  assert.equal(r.proyecto.conexiones, p.conexiones)
  assert.equal(r.proyecto.siguienteIdLocal, p.siguienteIdLocal, "no genera ids")
})

test("H4 sin `if` por tipo: la operación no mira el catálogo ni el tipo de la pieza (sirve para cualquiera; la que no declara propiedades no gana motivo)", () => {
  const fuente = readFileSync(join(REPO, "opencode/nucleo/operaciones.ts"), "utf8")
  const cuerpo = fuente.slice(fuente.indexOf("function aplicarSetPropiedades"), fuente.indexOf("// ═", fuente.indexOf("function aplicarSetPropiedades")))
  assert.ok(cuerpo.length > 100, "control: encontró la función")
  assert.doesNotMatch(cuerpo, /catalogo|\.tipo\b|servo/i)
  const conLed = op(servoSinPosiciones(), "SetPropiedades", { componente: "cmp-0", propiedades: { cualquiera: "cosa" } })
  assert.equal(conLed.ok, true)
  assert.deepEqual(defectos(conLed.proyecto), [["faltante", "posicionDeTrabajo"], ["faltante", "posicionDeReposo"]], "sólo los del servo, que sigue sin bolsa")
})

// ════════════════════════════════════════════════════════════════════════════════════
// Vocabulario y tool (lo que ve el agente)
// ════════════════════════════════════════════════════════════════════════════════════

const TIPOS = ["SetPlaca", "AgregarComponente", "QuitarComponente", "AsignarPin", "Conectar", "Desconectar", "SetComportamiento", "QuitarComportamiento", "SetPropiedades"]

test("H4 el ejemplo de AgregarComponente trae la bolsa (antes era {tipo:'led'}) y hay ejemplo de SetPropiedades con la bolsa COMPLETA", () => {
  const { componentes, operaciones } = vocabularioDesdeCatalogo(K.catalogo, TIPOS, K)
  const conPropiedades = componentes.find((c) => c.propiedadesRequeridas)
  assert.ok(conPropiedades, "control: el catálogo tiene una pieza con propiedades")
  assert.deepEqual(operaciones.AgregarComponente, { tipo: SERVO, propiedades: POSICIONES })
  assert.deepEqual(operaciones.SetPropiedades, { componente: "<id de un componente ya agregado — lo devuelve 'leer'>", propiedades: POSICIONES })
  // Derivado del dato, no escrito: cada valor del ejemplo cae dentro del rango que declara la pieza.
  for (const p of conPropiedades.propiedadesRequeridas) {
    const v = operaciones.AgregarComponente.propiedades[p.id]
    assert.ok(v >= p.minimo && v <= p.maximo, `${p.id}=${v} fuera de [${p.minimo}, ${p.maximo}]`)
  }
  // Y copiar el ejemplo tal cual no deja motivo de propiedad.
  let pr = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "x", ahora: () => "2026-01-01T00:00:00.000Z" })
  pr = op(pr, "AgregarComponente", operaciones.AgregarComponente).proyecto
  assert.deepEqual(defectos(pr), [])
})

test("H4 sin ninguna pieza con propiedades en el catálogo, el ejemplo sigue siendo el de antes y no se inventa uno de SetPropiedades", () => {
  const sinPropiedades = { ...K.catalogo, componentes: K.catalogo.componentes.filter((c) => !c.propiedades) }
  const { operaciones } = vocabularioDesdeCatalogo(sinPropiedades, TIPOS, K)
  assert.deepEqual(operaciones.AgregarComponente, { tipo: sinPropiedades.componentes[0].id })
  assert.equal("SetPropiedades" in operaciones, false)
})

test("H4 por la tool, como lo hace el agente: servo sin bolsa → leer muestra la bolsa vacía y el motivo → SetPropiedades → leer sin motivo y con 90/0", async () => {
  const dir = nuevoDir("propiedades-editables")
  const idProyecto = nuevoIdProyecto("prop")
  const llamar = async (args) => JSON.parse(await proyectoFisico.execute({ idProyecto, ...args }, { directory: dir }))
  let l = await llamar({ accion: "leer" })
  const a = await llamar({ accion: "aplicar", baseRevision: l.revision, operaciones: [{ tipo: "SetPlaca", payload: { placa: ESP32 } }, { tipo: "AgregarComponente", payload: { tipo: SERVO } }] })
  assert.equal(a.ok, true, a.resultado)
  l = await llamar({ accion: "leer" })
  const servo = l.componentes.find((c) => c.tipo === SERVO)
  assert.deepEqual(servo.propiedades, {})
  assert.equal(l.motivos.filter((m) => m.codigo === "PROPIEDAD_INVALIDA").length, 2)
  assert.match(proyectoFisico.description, /SetPropiedades/)

  const b = await llamar({ accion: "aplicar", baseRevision: l.revision, operaciones: [{ tipo: "SetPropiedades", payload: { componente: servo.id, propiedades: POSICIONES } }] })
  assert.equal(b.ok, true, b.resultado)
  assert.match(b.resultado, /^APLICADO/)
  l = await llamar({ accion: "leer" })
  assert.deepEqual(l.componentes.find((c) => c.id === servo.id).propiedades, POSICIONES)
  assert.deepEqual(l.motivos.filter((m) => m.codigo === "PROPIEDAD_INVALIDA"), [])

  // Pieza inexistente por la tool: no se aplica nada y la revisión no cambia.
  const c = await llamar({ accion: "aplicar", baseRevision: l.revision, operaciones: [{ tipo: "SetPropiedades", payload: { componente: "cmp-99", propiedades: POSICIONES } }] })
  assert.equal(c.ok, false)
  assert.match(c.resultado, /^NO SE APLICÓ NADA/)
  assert.equal((await llamar({ accion: "leer" })).revision, l.revision)
})
