// El tool `proyectos-guardados`: el envoltorio de `opencode/plataforma/proyectos-de-la-carpeta.ts`.
//
// La lógica se prueba en `plataforma-proyectos-de-la-carpeta.test.mjs` y en los del
// gestor. Acá se prueba sólo lo que agrega el envoltorio:
//   - que usa las mismas direcciones que `cuenta` (las dos variables o ninguna);
//   - que el circuito que manda es el de la carpeta de ESTA sesión (`ctx.directory`);
//   - que la instancia vive entre una llamada y la siguiente: sin eso `confirmar`
//     no vale nunca, porque el aviso lo recuerda el gestor;
//   - y que el prompt y el permiso del agente lo nombran.
//
// NINGÚN CASO PUEDE SALIR A LA RED. Las direcciones de producción vienen por
// defecto: los casos que llaman al tool sin variables lo hacen con el `fetch`
// global reemplazado por uno que anota y falla.
//
// QUÉ NO PRUEBA. Que OpenCode registre el tool y le pase `ctx.directory` así (acá se
// lo pasa la prueba), ni la plataforma de verdad, ni Windows.

import { test, before, after } from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { op } from "./phase2-helpers.mjs"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const tool = (await import("../opencode/tool/proyectos-guardados.ts")).default
const { obtenerProyectos } = await import("../opencode/tool/proyectos-guardados.ts")
const { guardarSesionLocal } = await import("../opencode/plataforma/sesion-local.ts")
const { directorioDeDatos } = await import("../opencode/vista-fisica/ubicacion-proyecto.ts")
const { obtenerServicioDeProyectoConVista } = await import("../opencode/servidor/servicio-con-vista.ts")

const RAIZ = mkdtempSync(join(tmpdir(), "tecnia-tool-proyectos-"))
const VARIABLES = ["TECNIA_PLATAFORMA_API", "TECNIA_PLATAFORMA_WEB", "XDG_CONFIG_HOME"]
const previo = {}
const servicios = []
let servidor
let api
let web
/** Lo que llegó al servidor de prueba: método, ruta y cuerpo. */
let pedidos = []
const docs = new Map()

before(async () => {
  for (const v of VARIABLES) previo[v] = process.env[v]
  process.env.XDG_CONFIG_HOME = join(RAIZ, "xdg")
  // Una plataforma mínima: crear, leer y volver a guardar con `versionAnterior`.
  servidor = createServer(async (req, res) => {
    let texto = ""
    for await (const parte of req) texto += parte
    const cuerpo = texto ? JSON.parse(texto) : undefined
    pedidos.push({ metodo: req.method, ruta: req.url, cuerpo })
    const dar = (status, json) => {
      res.writeHead(status, { "content-type": "application/json" })
      res.end(JSON.stringify(json))
    }
    const id = /^\/proyectos\/([A-Za-z0-9_-]{22})$/.exec(req.url)?.[1]
    if (!id) return dar(404, { error: "ruta-desconocida" })
    const d = docs.get(id)
    if (req.method === "GET") return d ? dar(200, { esquema: 1, id, ...d, actualizado: 1_764_600_000_000, etiquetaCompu: "OTRA" }) : dar(404, { error: "sin-proyecto" })
    if (req.method === "PUT" && cuerpo.versionAnterior === 0 && !d) {
      docs.set(id, { nombre: cuerpo.nombre, irJson: cuerpo.irJson, resumen: cuerpo.resumen, version: 1 })
      return dar(200, { version: 1 })
    }
    dar(500, { error: "interno" })
  })
  await new Promise((r) => servidor.listen(0, "127.0.0.1", r))
  api = `http://127.0.0.1:${servidor.address().port}`
  web = `http://localhost:${servidor.address().port}`
})

after(async () => {
  for (const s of servicios) s.cerrar()
  await new Promise((r) => servidor.close(r))
  for (const [v, valor] of Object.entries(previo)) {
    if (valor === undefined) delete process.env[v]
    else process.env[v] = valor
  }
  rmSync(RAIZ, { recursive: true, force: true })
})

/** Reemplaza el `fetch` global por uno que anota a dónde se quiso ir y falla. */
async function sinRed(cuerpo) {
  const original = globalThis.fetch
  const llamadas = []
  globalThis.fetch = async (url, init) => {
    llamadas.push(`${init?.method ?? "GET"} ${url}`)
    throw new TypeError("sin red en las pruebas")
  }
  try {
    await cuerpo(llamadas)
  } finally {
    globalThis.fetch = original
  }
}

function conEmulador() {
  process.env.TECNIA_PLATAFORMA_API = api
  process.env.TECNIA_PLATAFORMA_WEB = web
}
function sinVariables() {
  delete process.env.TECNIA_PLATAFORMA_API
  delete process.env.TECNIA_PLATAFORMA_WEB
}
function vincular(base) {
  const carpeta = join(process.env.XDG_CONFIG_HOME, "opencode")
  assert.equal(guardarSesionLocal({ token: "T".repeat(43), cuenta: { nombre: "Ana Docente", email: "ana@escuela.test" }, base }, carpeta).estado, "guardada")
}

/** Una carpeta de trabajo con un circuito armado por el servicio real: el mismo que va a usar el tool. */
function carpetaDeTrabajo(nombre, placa, leds) {
  const directory = join(RAIZ, nombre)
  mkdirSync(directory, { recursive: true })
  const datos = directorioDeDatos(directory)
  mkdirSync(datos, { recursive: true })
  const servicio = obtenerServicioDeProyectoConVista({ directorio: datos, idProyecto: "activo" })
  servicios.push(servicio)
  const aplicar = (tipo, payload) => assert.equal(servicio.aplicar(op(tipo, payload, servicio.snapshot().revision)).ok, true)
  aplicar("SetPlaca", { placa })
  for (let i = 0; i < leds; i++) aplicar("AgregarComponente", { tipo: "led" })
  return { directory, datos, disco: () => readFileSync(join(datos, "activo.json"), "utf8") }
}

test("con una sola variable: dice cuál falta, en todas las acciones, y no sale a la red", async () => {
  await sinRed(async (llamadas) => {
    sinVariables()
    process.env.TECNIA_PLATAFORMA_API = api
    pedidos = []
    try {
      for (const accion of ["listar", "guardar", "abrir", "renombrar", "papelera"]) {
        const r = await tool.execute({ accion, nombre: "Semáforo" }, { directory: join(RAIZ, "a-medias") })
        assert.match(r, /mal configurado/, accion)
        assert.match(r, /falta TECNIA_PLATAFORMA_WEB/, accion)
      }
    } finally {
      sinVariables()
    }
    assert.deepEqual(llamadas, [])
    assert.deepEqual(pedidos, [])
  })
})

test("sin variables habla con PRODUCCIÓN: sin cuenta vinculada lo dice, y no sale a la red", async () => {
  await sinRed(async (llamadas) => {
    sinVariables()
    const c = carpetaDeTrabajo("sin-cuenta", "esp32-devkit-v1", 1)
    const r = await tool.execute({ accion: "guardar", nombre: "Semáforo" }, { directory: c.directory })
    assert.match(r, /No hay ninguna cuenta de Tecnia Lab vinculada en esta compu/)
    assert.deepEqual(llamadas, [])
  })
})

test("guardar manda el circuito de la carpeta de ESTA sesión, y abrir recuerda el aviso entre dos llamadas", async () => {
  conEmulador()
  vincular(api)
  pedidos = []
  try {
    const a = carpetaDeTrabajo("compu-a", "esp32-devkit-v1", 1)
    const b = carpetaDeTrabajo("compu-b", "arduino-uno", 2)

    assert.match(await tool.execute({ accion: "guardar", nombre: "Semáforo" }, { directory: a.directory }), /^Guardé el proyecto «Semáforo» en la cuenta\. La plataforma lo confirmó\./)
    const creado = pedidos.find((p) => p.metodo === "PUT")
    assert.equal(creado.cuerpo.irJson, a.disco(), "viajó el circuito de la carpeta A, no el de otra")
    assert.notEqual(creado.cuerpo.irJson, b.disco())
    const id = [...docs.keys()].at(-1)

    // Dos llamadas separadas al tool, sobre la carpeta B: la segunda sólo abre si la
    // instancia de la primera sigue viva y recuerda haber avisado.
    const deB = b.disco()
    assert.match(await tool.execute({ accion: "abrir", id }, { directory: b.directory }), /^NO abrí nada: el circuito que hay ahora en esta carpeta NO está guardado/)
    assert.equal(b.disco(), deB)
    // Pedirlo de nuevo sin `confirmar` vuelve a avisar. (Sin esta línea sobrevivía la
    // mutación «el envoltorio manda confirmar siempre en true».)
    assert.match(await tool.execute({ accion: "abrir", id }, { directory: b.directory }), /^NO abrí nada/)
    assert.equal(b.disco(), deB)
    assert.match(await tool.execute({ accion: "abrir", id, confirmar: true }, { directory: b.directory }), /^Abrí «Semáforo» en esta carpeta/)
    assert.equal(JSON.parse(b.disco()).placa, "esp32-devkit-v1")
    const copias = readdirSync(join(b.datos, "respaldos"))
    assert.equal(copias.length, 1)
    assert.equal(readFileSync(join(b.datos, "respaldos", copias[0]), "utf8"), deB, "la copia quedó en la carpeta de datos de B")
    assert.equal(JSON.parse(a.disco()).componentes.length, 1, "la carpeta A no se tocó")
  } finally {
    sinVariables()
  }
})

test("la instancia es una por carpeta y por dirección", async () => {
  const uno = join(RAIZ, "inst-1", ".tecnia-vista-fisica")
  const dos = join(RAIZ, "inst-2", ".tecnia-vista-fisica")
  assert.equal(await obtenerProyectos(api, uno), await obtenerProyectos(api, uno))
  assert.notEqual(await obtenerProyectos(api, uno), await obtenerProyectos(api, dos), "otra carpeta, otro gestor: el aviso de una no vale para la otra")
  assert.notEqual(await obtenerProyectos(api, uno), await obtenerProyectos("https://otra.example/botApi", uno))
})

test("un argumento mal armado se rechaza con mensaje, sin tirar", async () => {
  conEmulador()
  vincular(api)
  pedidos = []
  try {
    const c = carpetaDeTrabajo("mal-armado", "esp32-devkit-v1", 1)
    const r = await tool.execute({ accion: "guardar", nombre: "Semáforo", pisar: "true" }, { directory: c.directory })
    assert.match(r, /^No hice nada: 'pisar' tiene que ser true o false/)
    // 'version' llega a la puerta: de texto se rechaza, y un número de verdad pasa el
    // control de «hace falta su número». Sin esto vivía la mutación «el envoltorio no
    // pasa 'version'», y 'volver' no habría andado nunca desde el chat.
    assert.match(await tool.execute({ accion: "volver", version: "1" }, { directory: c.directory }), /'version' tiene que ser un número entero/)
    assert.doesNotMatch(await tool.execute({ accion: "volver", version: 1 }, { directory: c.directory }), /hace falta su número/)
    assert.deepEqual(pedidos, [])
  } finally {
    sinVariables()
  }
})

test("el agente tiene permiso para el tool, y el prompt dice cuándo usarlo y sus tres llaves", () => {
  const prompt = readFileSync(join(REPO, "opencode/agent/tecnia-bot.md"), "utf8")
  assert.match(prompt, /^  proyectos-guardados: "allow"$/m, "sin el permiso, el `\"*\": \"deny\"` del agente lo bloquea")
  const desde = prompt.indexOf("## Proyectos guardados en la cuenta")
  assert.ok(desde > 0, "falta la sección del prompt")
  const seccion = prompt.slice(desde, prompt.indexOf("\n## ", desde + 5))
  for (const pieza of ["`proyectos-guardados`", "No lo ofrezcas", "`confirmar`", "`pisar`", "`comoNuevo`", 'Nunca digas "lo borré"', "Nunca mandes `confirmar` en la primera llamada", "Nunca mandes `pisar` en la primera llamada"]) {
    assert.ok(seccion.includes(pieza), `la sección no dice: ${pieza}`)
  }
  // RESTAURAR NO ES DEL BOT, Y NO SE ADIVINA. El 4/12/2026, en la notebook real con la 0.6.0: el
  // docente mandó un proyecto a la papelera desde el chat, lo restauró desde la web y pidió la
  // lista. El tool contestó bien (el proyecto estaba de nuevo). El modelo, que no sabía de la
  // restauración, inventó dos causas («puede que la lista no excluya lo que está en la papelera,
  // o que tarde en refrescarse») y ofreció «sacarlo de la papelera», acción que el tool no tiene.
  for (const pieza of ["lo restauró desde la plataforma", "No supongas otra causa", "Restaurar no se hace desde Tecnia Bot"]) {
    assert.ok(seccion.includes(pieza), `la sección no dice: ${pieza}`)
  }
  // HISTORIAL (agregado 7, 4/12/2026): volver es a pedido, la versión la elige el docente,
  // y «esa versión no está» no se presenta como un error.
  for (const pieza of ["Primero `versiones`", "No elijas vos una versión", "Volver no borra nada", "no es un error tuyo ni de Tecnia Bot"]) {
    assert.ok(seccion.includes(pieza), `la sección no dice: ${pieza}`)
  }
  // Las acciones del prompt son las del tool: si se agrega una, que alguien decida qué decirle al modelo.
  const fuente = readFileSync(join(REPO, "opencode/tool/proyectos-guardados.ts"), "utf8")
  assert.match(fuente, /\.enum\(\["listar", "guardar", "abrir", "renombrar", "papelera", "versiones", "volver"\]\)/)
})
