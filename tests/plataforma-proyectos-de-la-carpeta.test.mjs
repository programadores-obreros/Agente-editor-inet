// La puerta por la que el chat va a pedir los proyectos guardados
// (`opencode/plataforma/proyectos-de-la-carpeta.ts`).
// Corre con: node --test tests/plataforma-proyectos-de-la-carpeta.test.mjs
//
// QUÉ PRUEBA. Dos cosas que no prueba nadie más:
//   1. Lo que se rechaza ANTES de llegar al gestor: una acción que no existe, y las
//      llaves `pisar`, `confirmar` y `comoNuevo` cuando no son un booleano de verdad.
//      El que manda esos argumentos es un modelo: `"true"` como texto es esperable.
//   2. El cableado: que el gestor quede armado con el circuito REAL de la carpeta,
//      que las copias vayan a `respaldos/`, y que la instancia recuerde el aviso
//      que mostró (sin eso `confirmar` y `pisar` no valen nunca).
//
// QUÉ ES DE VERDAD Y QUÉ NO. El servicio del proyecto, el motor y los archivos son
// los reales (carpetas temporales). La plataforma es un mapa en memoria. Cada
// pedido que sale queda anotado: «no mandó nada» se comprueba mirando esa lista,
// no confiando en el mensaje.
//
// VERIFICADA POR MUTACIÓN el 3/12/2026: 28 mutaciones, las 28 rojas. No a la primera:
//   - La prueba de «apagado» corría con la dirección buena: el valor por defecto del
//     parámetro pisaba el `undefined` (está anotado en `compu`).
//   - Sobrevivió «abrir siempre confirma»: nadie pedía abrir dos veces sin confirmar.
//   - Sobrevivieron «renombrar ignora el id» y «papelera ignora el id»: ninguna
//     prueba mandaba un id. Ahora hay una desde una carpeta sin atar.
//   - Sobrevivió «las copias van a otra carpeta»: la prueba usaba la misma función
//     que estaba comprobando.
//   - Y dos mutantes mostraron un chequeo repetido en el código (`=== true` después
//     de haber validado que era booleano). Se sacó: cada argumento se lee una vez.
//
// QUÉ NO PRUEBA. La herramienta de OpenCode (no existe todavía), la plataforma de
// verdad, Windows.

import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, readdirSync, existsSync } from "node:fs"
import { join } from "node:path"
import { REPO, nuevoDir, op, canonicalizar } from "./phase2-helpers.mjs"

const { crearProyectosDeLaCarpeta, carpetaDeRespaldos, decirFecha, NO_DISPONIBLE, ACCIONES } = await import(join(REPO, "opencode/plataforma/proyectos-de-la-carpeta.ts"))
const { guardarSesionLocal } = await import(join(REPO, "opencode/plataforma/sesion-local.ts"))
const { leerAnotado } = await import(join(REPO, "opencode/plataforma/proyecto-en-cuenta.ts"))
const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))

const API = "http://127.0.0.1:18001/demo/region/botApi"
const AHORA = 1_764_600_000_000

/** La plataforma: un mapa en memoria que respeta lo que dice el contrato para estas rutas. */
function plataforma() {
  const docs = new Map()
  const pedidos = []
  const dar = (status, c) => ({ status, text: async () => JSON.stringify(c) })
  const fetch = async (url, init) => {
    const ruta = url.slice(API.length)
    const cuerpo = init.body ? JSON.parse(init.body) : undefined
    pedidos.push(`${init.method} ${ruta}`)
    if (init.method === "GET" && ruta === "/proyectos") {
      const proyectos = [...docs].filter(([, d]) => !d.enPapelera).map(([id, d]) => ({ id, nombre: d.nombre, version: d.version, actualizado: AHORA, etiquetaCompu: "OTRA", irEsquema: "1.0.0", tieneImagen: false }))
      return dar(200, { proyectos, tope: 30 })
    }
    // Historial (agregado 7): las anteriores, la más nueva primero, sin la actual.
    const h = /^\/proyectos\/([A-Za-z0-9_-]{22})\/versiones(?:\/([1-9][0-9]{0,8}))?$/.exec(ruta)
    if (h && init.method === "GET") {
      const d = docs.get(h[1])
      if (!d) return dar(404, { error: "sin-proyecto" })
      if (d.enPapelera) return dar(410, { error: "en-papelera", recuperable: true })
      const historial = d.historial ?? []
      if (!h[2]) return dar(200, { versiones: [...historial].reverse().map((v) => ({ version: v.version, actualizado: AHORA - 1000, etiquetaCompu: "OTRA", resumen: v.resumen })), tope: 10 })
      const v = historial.find((x) => x.version === Number(h[2]))
      if (!v) return dar(404, { error: "sin-version" })
      return dar(200, { esquema: 1, id: h[1], version: v.version, irJson: v.irJson, irEsquema: "1.0.0", resumen: v.resumen, actualizado: AHORA - 1000, etiquetaCompu: "OTRA" })
    }
    const m = /^\/proyectos\/([A-Za-z0-9_-]{22})(\/nombre)?$/.exec(ruta)
    if (!m) throw new Error(`ruta inesperada ${init.method} ${ruta}`)
    const id = m[1]
    const d = docs.get(id)
    if (m[2]) {
      if (!d) return dar(404, { error: "sin-proyecto" })
      d.nombre = cuerpo.nombre
      return dar(200, { nombre: d.nombre })
    }
    if (init.method === "DELETE") {
      if (!d) return dar(404, { error: "sin-proyecto" })
      d.enPapelera = true
      return dar(200, { enPapelera: true, purgarEn: AHORA + 30 * 86_400_000 })
    }
    if (d?.enPapelera) return dar(410, { error: "en-papelera", recuperable: true })
    if (init.method === "GET") return d ? dar(200, { esquema: 1, id, nombre: d.nombre, irJson: d.irJson, resumen: d.resumen, version: d.version, actualizado: AHORA, etiquetaCompu: "OTRA" }) : dar(404, { error: "sin-proyecto" })
    if (init.method === "PUT") {
      const conflicto = () => dar(409, { error: "conflicto", version: d.version, actualizado: AHORA, etiquetaCompu: "OTRA" })
      if (cuerpo.versionAnterior === 0) {
        if (d) return conflicto()
        docs.set(id, { nombre: cuerpo.nombre, irJson: cuerpo.irJson, resumen: cuerpo.resumen, version: 1 })
        return dar(200, { version: 1 })
      }
      if (!d) return dar(404, { error: "sin-proyecto" })
      if (d.version !== cuerpo.versionAnterior) return conflicto()
      // La versión que se pisa pasa al historial, y quedan las últimas 10 (agregado 7 §2).
      d.historial = [...(d.historial ?? []), { version: d.version, irJson: d.irJson, resumen: d.resumen }].slice(-10)
      Object.assign(d, { irJson: cuerpo.irJson, resumen: cuerpo.resumen, version: d.version + 1 })
      return dar(200, { version: d.version })
    }
    throw new Error("método inesperado")
  }
  return { docs, pedidos, fetch }
}

/** Una «compu» con su carpeta, su sesión y el servicio real. `puerta()` arma una instancia nueva, como al reabrir Tecnia Bot. */
function compu(t, nube, nombre, opciones = {}) {
  // No va como valor por defecto del parámetro: `{ api = API }` pisa un `undefined`
  // explícito, y la prueba de «apagado» terminaba corriendo con la dirección buena.
  const api = "api" in opciones ? opciones.api : API
  const raiz = nuevoDir(`puerta-${nombre}`)
  const carpeta = join(raiz, "config")
  const directorioDatos = join(raiz, "proyecto", ".tecnia-vista-fisica")
  mkdirSync(carpeta, { recursive: true })
  mkdirSync(directorioDatos, { recursive: true })
  assert.equal(guardarSesionLocal({ token: "tok", cuenta: { nombre: "D", email: "d@example.com" }, base: API }, carpeta).estado, "guardada")
  const servicio = obtenerServicioDeProyectoConVista({ directorio: directorioDatos, idProyecto: "activo" })
  t.after(() => servicio.cerrar())
  const pedidosAlServicio = { n: 0 }
  const puerta = () =>
    crearProyectosDeLaCarpeta({
      fetch: nube.fetch,
      api,
      carpeta,
      directorioDatos,
      obtenerServicio: () => {
        pedidosAlServicio.n++
        return servicio
      },
      canonicalizar,
      ahora: () => AHORA,
    })
  const aplicar = (tipo, payload) => {
    const r = servicio.aplicar(op(tipo, payload, servicio.snapshot().revision))
    assert.equal(r.ok, true, JSON.stringify(r.motivos))
  }
  return { proyectos: puerta(), puerta, aplicar, directorioDatos, pedidosAlServicio, disco: () => readFileSync(join(directorioDatos, "activo.json"), "utf8") }
}

function conCircuito(c, placa = "esp32-devkit-v1", leds = 1) {
  c.aplicar("SetPlaca", { placa })
  for (let i = 0; i < leds; i++) c.aplicar("AgregarComponente", { tipo: "led" })
  return c
}

test("sin una dirección segura está apagado: no toca la red ni el proyecto, y el aviso temprano calla", async (t) => {
  for (const api of [undefined, "", "http://plataforma.example/botApi", "no es una url"]) {
    const nube = plataforma()
    const c = conCircuito(compu(t, nube, "apagada", { api }))
    for (const accion of ACCIONES) assert.equal(await c.proyectos.ejecutar(accion, { nombre: "Semáforo" }), NO_DISPONIBLE, `${api} ${accion}`)
    assert.equal(await c.proyectos.avisoTemprano(), "")
    assert.deepEqual(nube.pedidos, [], String(api))
    assert.equal(c.pedidosAlServicio.n, 0, "ni siquiera lee el circuito")
  }
})

test("una acción que no existe se rechaza diciendo cuáles hay, sin mandar nada", async (t) => {
  const nube = plataforma()
  const c = conCircuito(compu(t, nube, "accion"))
  for (const accion of ["borrar", "Guardar", "", null, 3, ["guardar"]]) {
    const texto = await c.proyectos.ejecutar(accion, { nombre: "Semáforo" })
    assert.match(texto, /^No hice nada: no conozco esa acción\. Las que hay son: listar, guardar, abrir, renombrar, papelera, versiones, volver\.$/, String(accion))
  }
  // Sin el campo (el modelo mandó `action`, en el OpenCode real, 5/12/2026): se le dice el
  // NOMBRE del campo, no que el valor está mal.
  assert.equal(
    await c.proyectos.ejecutar(undefined, { nombre: "Semáforo" }),
    "No hice nada: falta el campo 'accion' (se escribe así, en castellano y sin tilde; no 'action'). Los valores posibles son: listar, guardar, abrir, renombrar, papelera, versiones, volver.",
  )
  assert.deepEqual(nube.pedidos, [])
})

test("las llaves sólo valen con un booleano de verdad, y los textos tienen que ser textos", async (t) => {
  const nube = plataforma()
  const c = conCircuito(compu(t, nube, "llaves"))
  const malos = [
    ["guardar", { nombre: "Semáforo", pisar: "true" }, /'pisar' tiene que ser true o false/],
    ["guardar", { nombre: "Semáforo", comoNuevo: 1 }, /'comoNuevo' tiene que ser true o false/],
    ["guardar", { nombre: "Semáforo", pisar: null }, /'pisar' tiene que ser true o false/],
    ["abrir", { confirmar: "si" }, /'confirmar' tiene que ser true o false/],
    ["guardar", { nombre: 5 }, /'nombre' tiene que ser un texto/],
    ["abrir", { id: { id: "x" } }, /'id' tiene que ser un texto/],
    // Una llave mala se rechaza aunque la acción no la use: es señal de un pedido mal armado.
    ["listar", { pisar: "true" }, /'pisar' tiene que ser true o false/],
  ]
  for (const [accion, argumentos, dice] of malos) {
    const texto = await c.proyectos.ejecutar(accion, argumentos)
    assert.match(texto, dice, JSON.stringify(argumentos))
    assert.match(texto, /^No hice nada/)
  }
  assert.deepEqual(nube.pedidos, [], "ninguno llegó a la plataforma")
  assert.equal(nube.docs.size, 0)
})

test("guardar, listar, renombrar y papelera llegan al gestor con el circuito real de la carpeta", async (t) => {
  const nube = plataforma()
  const c = conCircuito(compu(t, nube, "recorrido"))
  assert.match(await c.proyectos.ejecutar("guardar", { nombre: "Semáforo" }), /^Guardé el proyecto «Semáforo» en la cuenta\. La plataforma lo confirmó\./)
  const id = leerAnotado(c.directorioDatos).guardado.proyectoId
  assert.equal(nube.docs.get(id).irJson, c.disco(), "viajó el texto del archivo de verdad")
  assert.match(nube.docs.get(id).resumen, /ESP32/, "y el resumen salió del circuito de verdad")

  const lista = await c.proyectos.ejecutar("listar")
  assert.match(lista, /Semáforo — es el que está abierto en esta carpeta/)
  assert.ok(lista.includes(`Guardado el ${decirFecha(AHORA)} desde`), "la fecha se dice con el formato de esta pieza")

  assert.match(await c.proyectos.ejecutar("renombrar", {}), /^No hice nada: para cambiar el nombre hace falta el nombre nuevo/)
  assert.equal(nube.docs.get(id).nombre, "Semáforo")
  assert.match(await c.proyectos.ejecutar("renombrar", { nombre: "Semáforo de la esquina" }), /ahora se llama «Semáforo de la esquina»/)
  assert.equal(nube.docs.get(id).nombre, "Semáforo de la esquina")

  assert.match(await c.proyectos.ejecutar("papelera"), /^El proyecto quedó en la papelera de la cuenta\. NO está borrado/)
  assert.equal(nube.docs.get(id).enPapelera, true)
  assert.match(await c.proyectos.ejecutar("abrir", { id }), /está en la papelera de la cuenta\. Se recupera desde la plataforma/)
})

test("abrir: avisa, no acepta un «confirmar» de texto, abre con el de verdad y deja la copia en respaldos/", async (t) => {
  const nube = plataforma()
  const a = conCircuito(compu(t, nube, "abrir-a"))
  await a.proyectos.ejecutar("guardar", { nombre: "Semáforo" })
  const id = [...nube.docs.keys()][0]

  const b = conCircuito(compu(t, nube, "abrir-b"), "arduino-uno", 2)
  const deB = b.disco()
  assert.match(await b.proyectos.ejecutar("abrir", { id }), /^NO abrí nada: el circuito que hay ahora en esta carpeta NO está guardado en la cuenta/)
  // Pedir lo mismo otra vez SIN confirmar vuelve a avisar: haber mostrado el aviso no alcanza.
  assert.match(await b.proyectos.ejecutar("abrir", { id }), /^NO abrí nada/)
  assert.equal(b.disco(), deB)
  assert.match(await b.proyectos.ejecutar("abrir", { id, confirmar: "true" }), /'confirmar' tiene que ser true o false/)
  assert.equal(b.disco(), deB, "el texto «true» no abrió nada")
  assert.equal(existsSync(carpetaDeRespaldos(b.directorioDatos)), false)

  assert.match(await b.proyectos.ejecutar("abrir", { id, confirmar: true }), /^Abrí «Semáforo» en esta carpeta/)
  assert.equal(JSON.parse(b.disco()).placa, "esp32-devkit-v1")
  // La ruta se escribe a mano, sin `carpetaDeRespaldos`: usando la función para
  // comprobar la función, cambiarle el nombre a la carpeta no ponía rojo nada.
  assert.equal(carpetaDeRespaldos(b.directorioDatos), join(b.directorioDatos, "respaldos"))
  const copias = readdirSync(join(b.directorioDatos, "respaldos"))
  assert.equal(copias.length, 1)
  assert.equal(readFileSync(join(carpetaDeRespaldos(b.directorioDatos), copias[0]), "utf8"), deB)
})

test("abrir: una instancia nueva no hereda el aviso, así que «confirmar» de entrada no abre", async (t) => {
  // Es lo que pasa si Tecnia Bot se cierra entre el aviso y la confirmación, o si
  // quien arma la herramienta crea una instancia por llamada. El docente vuelve a ver el aviso.
  const nube = plataforma()
  const a = conCircuito(compu(t, nube, "nueva-a"))
  await a.proyectos.ejecutar("guardar", { nombre: "Semáforo" })
  const id = [...nube.docs.keys()][0]
  const b = conCircuito(compu(t, nube, "nueva-b"), "arduino-uno", 2)
  const deB = b.disco()
  assert.match(await b.proyectos.ejecutar("abrir", { id }), /^NO abrí nada/)
  const otra = b.puerta()
  assert.match(await otra.ejecutar("abrir", { id, confirmar: true }), /^NO abrí nada/)
  assert.equal(b.disco(), deB)
})

test("conflicto: «pisar» de texto no pisa; con el de verdad, después del aviso, sí", async (t) => {
  const nube = plataforma()
  const a = conCircuito(compu(t, nube, "pisar-a"))
  await a.proyectos.ejecutar("guardar", { nombre: "Semáforo" })
  const id = [...nube.docs.keys()][0]
  // Desde otra compu guardaron la versión 2.
  Object.assign(nube.docs.get(id), { irJson: '{"otra":"cosa"}', version: 2 })
  a.aplicar("AgregarComponente", { tipo: "led" })

  assert.match(await a.proyectos.ejecutar("guardar"), /^NO guardé nada: en la cuenta hay una versión de «Semáforo» más nueva/)
  assert.match(await a.proyectos.ejecutar("guardar", { pisar: "true" }), /'pisar' tiene que ser true o false/)
  assert.equal(nube.docs.get(id).version, 2, "el texto «true» no pisó")
  assert.equal(nube.docs.get(id).irJson, '{"otra":"cosa"}')

  assert.match(await a.proyectos.ejecutar("guardar", { pisar: true }), /^Guardé los cambios de «Semáforo» en la cuenta/)
  assert.equal(nube.docs.get(id).version, 3)
  assert.equal(nube.docs.get(id).irJson, a.disco())
})

test("el aviso temprano pasa por la misma puerta y sólo lee", async (t) => {
  const nube = plataforma()
  const a = conCircuito(compu(t, nube, "aviso"))
  await a.proyectos.ejecutar("guardar", { nombre: "Semáforo" })
  const id = [...nube.docs.keys()][0]
  assert.equal(await a.proyectos.avisoTemprano(), "")
  nube.docs.get(id).version = 2
  nube.pedidos.length = 0
  assert.match(await a.proyectos.avisoTemprano(), /^En la cuenta de Tecnia Lab hay una versión de «Semáforo» MÁS NUEVA/)
  assert.deepEqual(nube.pedidos, [`GET /proyectos/${id}`])
})

test("la fecha se dice en la hora de esta compu, con los minutos en dos cifras", () => {
  assert.equal(decirFecha(new Date(2026, 11, 3, 14, 5).getTime()), "3/12/2026 a las 14:05")
  assert.equal(decirFecha(new Date(2027, 0, 9, 0, 0).getTime()), "9/1/2027 a las 00:00")
})

test("renombrar y papelera con un id: actúan sobre ESE proyecto, desde una carpeta que no está atada a ninguno", async (t) => {
  const nube = plataforma()
  const a = conCircuito(compu(t, nube, "id-a"))
  await a.proyectos.ejecutar("guardar", { nombre: "Semáforo" })
  const id = [...nube.docs.keys()][0]
  const b = conCircuito(compu(t, nube, "id-b"), "arduino-uno")

  // Precondición: sin id, desde B no hay sobre qué actuar.
  assert.doesNotMatch(await b.proyectos.ejecutar("renombrar", { nombre: "Otro" }), /ahora se llama/)
  assert.equal(nube.docs.get(id).nombre, "Semáforo")
  assert.doesNotMatch(await b.proyectos.ejecutar("papelera"), /quedó en la papelera/)
  assert.notEqual(nube.docs.get(id).enPapelera, true)

  assert.match(await b.proyectos.ejecutar("renombrar", { nombre: "Otro", id }), /ahora se llama «Otro»/)
  assert.equal(nube.docs.get(id).nombre, "Otro")
  assert.match(await b.proyectos.ejecutar("papelera", { id }), /^El proyecto quedó en la papelera de la cuenta/)
  assert.equal(nube.docs.get(id).enPapelera, true)
})


// ── historial (agregado 7) ──────────────────────────────────────────────────
//
// Con el motor y el disco de verdad, contra la plataforma de mentira de arriba, que
// guarda la versión pisada como dice el agregado. Lo que se prueba acá es la puerta:
// que 'version' se lea estricto y que volver deje en la carpeta y en la cuenta lo que
// dice que dejó.

test("volver: 'version' tiene que ser un entero de verdad, y sin él no se hace nada", async (t) => {
  const nube = plataforma()
  const c = conCircuito(compu(t, nube, "version"))
  for (const version of ["3", 1.5, 0, -1, true]) {
    assert.match(await c.proyectos.ejecutar("volver", { version }), /'version' tiene que ser un número entero/, String(version))
  }
  // Leído aunque la acción no lo use: es señal de un pedido que no se entendió.
  assert.match(await c.proyectos.ejecutar("listar", { version: "3" }), /'version' tiene que ser un número entero/)
  assert.match(await c.proyectos.ejecutar("volver", {}), /^No hice nada: para volver a una versión hace falta su número/)
  assert.deepEqual(nube.pedidos, [])
})

test("volver con el motor de verdad: la carpeta queda con la versión vieja y la cuenta con una versión nueva que es ésa", async (t) => {
  const nube = plataforma()
  const c = conCircuito(compu(t, nube, "volver"), "esp32-devkit-v1", 1)
  assert.match(await c.proyectos.ejecutar("guardar", { nombre: "Semáforo" }), /^Guardé el proyecto «Semáforo»/)
  const [id] = [...nube.docs.keys()]
  const conUnLed = nube.docs.get(id).irJson
  c.aplicar("AgregarComponente", { tipo: "led" })
  assert.match(await c.proyectos.ejecutar("guardar"), /^Guardé los cambios de «Semáforo»/)
  assert.equal(nube.docs.get(id).version, 2)

  const lista = await c.proyectos.ejecutar("versiones")
  assert.match(lista, /- Versión 1: guardada el /)
  assert.doesNotMatch(lista, /Versión 2/, "la actual no está en la lista")

  const texto = await c.proyectos.ejecutar("volver", { version: 1 })
  assert.match(texto, /^Volví «Semáforo» a la versión 1, .*: quedó en la cuenta como la versión 3, y la plataforma lo confirmó\./s)
  const d = nube.docs.get(id)
  assert.equal(d.version, 3)
  assert.deepEqual(d.historial.map((v) => v.version), [1, 2], "la 2 pasó al historial: no se perdió")
  // La cuenta tiene lo que quedó en la carpeta, y la carpeta tiene el circuito de la versión 1.
  assert.equal(d.irJson, c.disco())
  const enCarpeta = JSON.parse(c.disco())
  const enLaUno = JSON.parse(conUnLed)
  assert.deepEqual(enCarpeta.componentes, enLaUno.componentes, "volvió el circuito de un solo LED")
  assert.equal(leerAnotado(c.directorioDatos).guardado.version, 3)
  // Y quedó copia del de dos LED.
  assert.equal(readdirSync(carpetaDeRespaldos(c.directorioDatos)).length, 1)
  // Guardar enseguida no manda nada: ya está.
  assert.match(await c.proyectos.ejecutar("guardar"), /ya está guardado en la cuenta y es igual/)
})

test("versiones y volver con un id: actúan sobre ESE proyecto desde otra carpeta, y volver pide confirmar de verdad", async (t) => {
  // Lo agregaron cuatro mutaciones que vivían: «versiones ignora el id», «volver
  // ignora el id», «volver manda confirmar siempre en true». Es la misma lección que
  // renombrar y papelera (encabezado de este archivo).
  const nube = plataforma()
  const a = conCircuito(compu(t, nube, "hist-a"))
  await a.proyectos.ejecutar("guardar", { nombre: "Semáforo" })
  const id = [...nube.docs.keys()][0]
  a.aplicar("AgregarComponente", { tipo: "led" })
  await a.proyectos.ejecutar("guardar")
  const b = conCircuito(compu(t, nube, "hist-b"), "arduino-uno")
  const deB = b.disco()

  // Precondición: sin id, desde B no hay sobre qué actuar.
  assert.match(await b.proyectos.ejecutar("versiones"), /no sé a cuál te referís/)
  assert.match(await b.proyectos.ejecutar("versiones", { id }), /- Versión 1: guardada el /)

  // B tiene un circuito sin guardar: el primer volver avisa; repetirlo SIN confirmar vuelve a avisar.
  assert.match(await b.proyectos.ejecutar("volver", { id, version: 1 }), /^NO hice nada: el circuito que hay ahora en esta carpeta NO está guardado/)
  assert.match(await b.proyectos.ejecutar("volver", { id, version: 1 }), /^NO hice nada/)
  assert.equal(b.disco(), deB)
  assert.equal(nube.docs.get(id).version, 2)
  assert.match(await b.proyectos.ejecutar("volver", { id, version: 1, confirmar: true }), /^Volví «Semáforo» a la versión 1/)
  assert.equal(nube.docs.get(id).version, 3)
  assert.equal(JSON.parse(b.disco()).placa, "esp32-devkit-v1", "B quedó con el circuito de la versión 1")
})
