// Aviso temprano al empezar (opencode/plugins/aviso/aviso-temprano.ts y
// opencode/plugins/tecnia-aviso-temprano.ts). Obligación 17 del contrato del gestor (D-25).
// Corre con: node --test tests/aviso-temprano-plugin.test.mjs
//
// Lo que se prueba: cuándo se consulta, cuándo se le pasa el aviso al modelo y cuándo se
// calla. La consulta en sí (`avisoTemprano` del gestor) tiene sus pruebas en
// `plataforma-gestor-proyectos.test.mjs`. Que el modelo obedezca el texto agregado se
// midió una vez a mano en OpenCode 1.18.18 (4/12/2026, ver el encabezado del módulo).

import { test } from "node:test"
import assert from "node:assert/strict"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const { crearAvisoAlEmpezar, paraElModelo, AGENTE } = await import(join(REPO, "opencode/plugins/aviso/aviso-temprano.ts"))
const plugin = await import(join(REPO, "opencode/plugins/tecnia-aviso-temprano.ts"))

const AVISO = "En la cuenta de Tecnia Lab hay una versión de «Semáforo» MÁS NUEVA que la de esta carpeta."

/** Un aviso de mentira que cuenta cuántas veces se consultó. */
function con(respuesta, extra = {}) {
  const veces = { n: 0 }
  const aviso = crearAvisoAlEmpezar({
    obtenerAviso: () => {
      veces.n++
      return typeof respuesta === "function" ? respuesta() : Promise.resolve(respuesta)
    },
    ...extra,
  })
  return { aviso, veces }
}

test("primer mensaje del agente tecnia-bot: consulta UNA vez y agrega el aviso en cada paso del turno", async () => {
  const { aviso, veces } = con(AVISO)
  aviso.alMensaje("s1", AGENTE)
  const paso1 = ["prompt"]
  const paso2 = ["prompt"]
  await aviso.alArmarSistema("s1", paso1)
  await aviso.alArmarSistema("s1", paso2)
  assert.equal(veces.n, 1, "una sola consulta por charla")
  assert.deepEqual(paso1, ["prompt", paraElModelo(AVISO)])
  assert.deepEqual(paso2, ["prompt", paraElModelo(AVISO)])
})

test("desde el segundo mensaje ya no va, y no se vuelve a consultar", async () => {
  const { aviso, veces } = con(AVISO)
  aviso.alMensaje("s1", AGENTE)
  await aviso.alArmarSistema("s1", [])
  aviso.alMensaje("s1", AGENTE)
  const sistema = []
  await aviso.alArmarSistema("s1", sistema)
  assert.deepEqual(sistema, [])
  assert.equal(veces.n, 1)
})

test("sin mensaje antes, con otro agente o con aviso vacío: no se agrega nada", async () => {
  const sinMensaje = con(AVISO)
  const s1 = []
  await sinMensaje.aviso.alArmarSistema("s1", s1)
  assert.deepEqual(s1, [])
  assert.equal(sinMensaje.veces.n, 0, "sin saber de qué agente es, ni se consulta")

  for (const agente of ["build", "plan", undefined]) {
    const otro = con(AVISO)
    otro.aviso.alMensaje("s1", agente)
    const s = []
    await otro.aviso.alArmarSistema("s1", s)
    assert.deepEqual(s, [], String(agente))
    assert.equal(otro.veces.n, 0, `con ${agente} no se toca la red`)
  }

  const vacio = con("")
  vacio.aviso.alMensaje("s1", AGENTE)
  const s2 = []
  await vacio.aviso.alArmarSistema("s1", s2)
  assert.deepEqual(s2, [])
})

test("cada charla tiene lo suyo", async () => {
  const { aviso, veces } = con(AVISO)
  aviso.alMensaje("s1", AGENTE)
  aviso.alMensaje("s2", AGENTE)
  aviso.alMensaje("s2", AGENTE)
  const s1 = []
  const s2 = []
  await aviso.alArmarSistema("s1", s1)
  await aviso.alArmarSistema("s2", s2)
  assert.equal(s1.length, 1)
  assert.deepEqual(s2, [], "la s2 ya va por el segundo mensaje")
  assert.equal(veces.n, 1)
})

test("si la consulta falla, tira o devuelve otra cosa, se calla sin romper el turno", async () => {
  for (const respuesta of [() => Promise.reject(new Error("sin red")), () => { throw new Error("explotó") }, () => Promise.resolve(undefined), () => Promise.resolve(42)]) {
    const { aviso } = con(respuesta)
    aviso.alMensaje("s1", AGENTE)
    const s = []
    await aviso.alArmarSistema("s1", s)
    assert.deepEqual(s, [])
  }
})

test("si la plataforma tarda más que el tope, se calla y el turno sigue", async () => {
  let pedidoElTope = null
  const { aviso } = con(() => new Promise(() => {}), {
    topeMs: 1234,
    esperar: (ms) => {
      pedidoElTope = ms
      return Promise.resolve()
    },
  })
  aviso.alMensaje("s1", AGENTE)
  const s = []
  await aviso.alArmarSistema("s1", s)
  assert.deepEqual(s, [])
  assert.equal(pedidoElTope, 1234)
})

test("el texto para el modelo lleva el aviso y dice que no traiga ni guarde nada solo", () => {
  const t = paraElModelo(AVISO)
  assert.ok(t.includes(AVISO))
  assert.match(t, /PRIMERA respuesta/)
  assert.match(t, /una sola vez/)
  assert.match(t, /No traigas ni guardes nada por tu cuenta/)
  // La primera versión pedía decirlo «con estas mismas palabras», y el aviso del gestor
  // trae instrucciones para el modelo («usá la acción 'abrir'»). En el OpenCode real, el
  // 5/12/2026, el modelo se las leyó al docente tal cual. Por eso: con sus palabras y sin
  // nombrar acciones.
  assert.match(t, /con tus palabras/)
  assert.doesNotMatch(t, /mismas palabras/)
  assert.match(t, /No le nombres acciones ni herramientas/)
})

test("el plugin exporta SÓLO default { id, server } y engancha los dos hooks", async () => {
  assert.deepEqual(Object.keys(plugin), ["default"])
  assert.equal(plugin.default.id, "tecnia-aviso-temprano")
  const h = await plugin.default.server({ directory: "/tmp/no-existe", client: {}, worktree: "/" })
  assert.deepEqual(Object.keys(h).sort(), ["chat.message", "experimental.chat.system.transform"])
  // Sin mensaje antes no consulta nada, así que esto no toca la red ni el disco.
  const s = []
  await h["experimental.chat.system.transform"]({ sessionID: "x" }, { system: s })
  assert.deepEqual(s, [])
})
