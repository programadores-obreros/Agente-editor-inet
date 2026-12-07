// H10 — el resultado de la tool `proyecto-fisico` le dice al modelo QUÉ cable arreglar en la llave.
//
// QUÉ ESTABA MAL: el motivo de la llave ya traía `falta`/`sobra`/`sobraUnoDe` en `datos` (commit
// 915371d), pero `proyectarMotivoParaAgente` le pasa al agente sólo código, severidad, entidad y la
// explicación: el cable nunca llegaba al modelo. En la notebook (2026-12-06, buzzer de 5 V, revisiones
// 66→76 del WAL) el modelo vació el proyecto tres veces porque «falta o sobra una conexión» y no sabía
// cuál. La trampa más probable (sin verificar contra el WAL completo): unir la otra punta de la
// resistencia de base a la pata de control de la carga; esa punta es el pin y no se une a nada.
//
// QUÉ CAMBIÓ: la proyección suma `arreglo`, por lista blanca (sólo esas tres claves, cada punta con
// componente/tipo/terminal/rol). Sin cables que decir, el motivo queda igual que antes.
//
// Mutación verificada: no pasar `arreglo` (devolver siempre la proyección vieja) → ARR-1 en rojo.
// LO QUE NO PRUEBA: que el modelo real lo use (no se probó con el modelo ni en placa).

import { test } from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO, nuevoDir, nuevoIdProyecto } from "./phase2-helpers.mjs"

const proyectoFisico = (await import(join(REPO, "opencode/tool/proyecto-fisico.ts"))).default
const llamar = async (args, dir) => JSON.parse(await proyectoFisico.execute(args, { directory: dir }))

const conectar = (a, ta, b, tb) => ({ tipo: "Conectar", payload: { desde: { componente: a, terminal: ta }, hasta: { componente: b, terminal: tb } } })

/** Buzzer con su llave, la resistencia al revés (b en la base) y, si `trampa`, su punta a unida a la pata del buzzer. */
async function buzzerConLlave({ trampa }) {
  const c = { dir: nuevoDir("arreglo"), idProyecto: nuevoIdProyecto("arreglo") }
  let r = await llamar(
    {
      accion: "aplicar",
      idProyecto: c.idProyecto,
      baseRevision: 0,
      operaciones: [{ tipo: "SetPlaca", payload: { placa: "esp32-devkit-v1" } }, ...["buzzer-activo-5v", "transistor-pn2222a", "resistencia", "diodo-1n4007"].map((tipo) => ({ tipo: "AgregarComponente", payload: { tipo } }))],
    },
    c.dir,
  )
  assert.equal(r.ok, true, JSON.stringify(r))
  const lectura = await llamar({ accion: "leer", idProyecto: c.idProyecto }, c.dir)
  const id = (tipo) => lectura.componentes.find((x) => x.tipo === tipo).id
  const [buzzer, transistor, resistencia, diodo] = ["buzzer-activo-5v", "transistor-pn2222a", "resistencia", "diodo-1n4007"].map(id)
  const operaciones = [
    { tipo: "AsignarPin", payload: { componente: buzzer, terminal: "llave", pin: "GPIO25" } },
    conectar(buzzer, "llave", transistor, "colector"),
    conectar(resistencia, "b", transistor, "base"),
    conectar(buzzer, "llave", diodo, "anodo"),
    ...(trampa ? [conectar(resistencia, "a", buzzer, "llave")] : []),
  ]
  const simulado = await llamar({ accion: "simular", idProyecto: c.idProyecto, baseRevision: lectura.revision, operaciones }, c.dir)
  r = await llamar({ accion: "aplicar", idProyecto: c.idProyecto, baseRevision: lectura.revision, operaciones }, c.dir)
  const leido = await llamar({ accion: "leer", idProyecto: c.idProyecto }, c.dir)
  return { simulado, aplicado: r, leido, ids: { buzzer, transistor, resistencia, diodo } }
}

test("ARR-1 la otra punta de la resistencia unida a la pata del buzzer: simular, aplicar y leer le muestran al modelo que SOBRA ese cable", async () => {
  const { simulado, aplicado, leido, ids } = await buzzerConLlave({ trampa: true })
  const esperado = { sobra: [{ desde: { componente: ids.buzzer, tipo: "buzzer-activo-5v", terminal: "llave" }, hasta: { componente: ids.resistencia, tipo: "resistencia", terminal: "a", rol: "senal" } }] }
  for (const [paso, r] of Object.entries({ simulado, aplicado, leido })) {
    const m = r.motivos.find((x) => x.codigo === "REQUISITO_INSATISFECHO" && x.entidad?.id === ids.buzzer)
    assert.ok(m, `${paso}: no está el motivo de la llave: ${JSON.stringify(r.motivos)}`)
    assert.deepEqual(m.arreglo, esperado, paso)
    // La lista blanca: `datos` crudo sigue sin salir.
    assert.equal(m.datos, undefined, paso)
    assert.equal(m.arreglo.falta, undefined, `${paso}: una lista vacía no se manda`)
  }
})

test("ARR-2 un motivo sin cables que decir queda igual que antes: sin `arreglo`, las mismas cinco claves", async () => {
  // Control: con la llave sana no hay motivos de la llave; el de la regla que falta no trae cables.
  const { leido } = await buzzerConLlave({ trampa: false })
  assert.ok(leido.motivos.length > 0, `control: hace falta algún motivo para mirar: ${JSON.stringify(leido)}`)
  for (const m of leido.motivos) assert.deepEqual(Object.keys(m).sort(), ["clasificacion", "codigo", "entidad", "explicacion", "severidad"], JSON.stringify(m))
})
