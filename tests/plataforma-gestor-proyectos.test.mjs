// El gestor de proyectos del lado del bot (`opencode/plataforma/gestor-proyectos.ts`)
// y lo que anota en la carpeta (`opencode/plataforma/proyecto-en-cuenta.ts`).
// Corre con: node --test tests/plataforma-gestor-proyectos.test.mjs
//
// QUÉ PRUEBA Y QUÉ NO. La plataforma es un `fetch` FALSO que responde lo que dice el
// contrato del gestor de proyectos (versión 1 + agregado 1). El disco es de verdad:
// cada test trabaja en carpetas temporales propias, con una sesión guardada por el
// mismo código que usa el bot. NO prueba la plataforma, ni que un tool lo llame:
// todavía ninguno lo hace.
//
// LO QUE SE MIRA EN CADA TEST son tres cosas, no una: qué se le dice al docente, qué
// pedidos salieron hacia la plataforma y qué quedó anotado en la carpeta. Un «guardé»
// con el pedido equivocado, o con la carpeta sin anotar, es un test que pasa mirando
// sólo el texto.
//
// MUTACIONES que ponen rojo este archivo (probadas con el cambio ya commiteado):
// ver el cuerpo del commit que lo agregó.

import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, chmodSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")

const { crearGestor, VIDA_DEL_PENDIENTE_MS } = await import(join(REPO, "opencode/plataforma/gestor-proyectos.ts"))
const { leerAnotado, anotar, huellaDe, huellaDeCuenta, rutaDeLoAnotado } = await import(join(REPO, "opencode/plataforma/proyecto-en-cuenta.ts"))
const { guardarSesionLocal } = await import(join(REPO, "opencode/plataforma/sesion-local.ts"))

const API = "http://127.0.0.1:18001/demo/region/botApi"
const TOKEN = "token-secreto-de-prueba"
const ID = "AAAAAAAAAAAAAAAAAAAAAA"
const OTRO_ID = "BBBBBBBBBBBBBBBBBBBBBB"
const IR = '{ "schemaVersion":"1.0.0", "id":"activo", "placa":"esp32-devkit-v1", "revision":3 }'
const IR_CAMBIADO = '{ "schemaVersion":"1.0.0", "id":"activo", "placa":"esp32-devkit-v1", "revision":4 }'
const RESUMEN = "Placa: ESP32 DevKit.\nPiezas (1): LED."
const FECHA = 1_764_590_000_000
const AHORA = 1_764_600_000_000
const EMAIL = "docente@example.com"
const CUENTA = huellaDeCuenta(API, EMAIL)
const OTRA_CUENTA = huellaDeCuenta(API, "colega@example.com")
const decirFecha = (ms) => `<fecha ${ms}>`

function crearFetchFalso(...respuestas) {
  const pedidos = []
  const cola = [...respuestas]
  const fetchFalso = async (url, init) => {
    pedidos.push({ ruta: `${init.method} ${url.slice(API.length)}`, token: init.headers.Authorization, json: init.body ? JSON.parse(init.body) : undefined })
    const r = cola.shift()
    if (!r) throw new Error("el test no esperaba otro pedido")
    if (r.lanza) throw r.lanza
    return { status: r.status, text: async () => (typeof r.cuerpo === "string" ? r.cuerpo : JSON.stringify(r.cuerpo)) }
  }
  return { fetchFalso, pedidos }
}

/** Una compu de prueba: carpeta de configuración con sesión, y carpeta de datos del proyecto. */
function armar(t, { respuestas = [], circuito = { estado: "ok", irJson: IR, resumen: RESUMEN, vacio: false }, sesion = true, modo, api = API } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), "tecnia-gestor-"))
  t.after(() => {
    rmSync(raiz, { recursive: true, force: true })
  })
  const carpeta = join(raiz, "config")
  const dirDatos = join(raiz, "proyecto", ".tecnia-vista-fisica")
  mkdirSync(carpeta, { recursive: true })
  mkdirSync(dirDatos, { recursive: true })
  if (sesion) assert.equal(guardarSesionLocal({ token: TOKEN, cuenta: { nombre: "Docente De Prueba", email: EMAIL }, base: API }, carpeta).estado, "guardada")
  if (modo) writeFileSync(join(carpeta, "tecnia-perfil.md"), `# Perfil\n- Modo: ${modo}\n`)
  const { fetchFalso, pedidos } = crearFetchFalso(...respuestas)
  // `respaldos` y `reemplazos` anotan qué se pidió y QUÉ HABÍA ANOTADO en la carpeta en
  // ese instante: el orden entre borrar lo anotado y reemplazar es lo que se prueba.
  const estado = { circuito, ahora: AHORA, respaldos: [], reemplazos: [], respaldar: null, reemplazar: null }
  const gestor = crearGestor({
    fetch: fetchFalso,
    api,
    carpeta,
    dirDatos,
    leerCircuito: () => estado.circuito,
    respaldar: (irJson) => {
      estado.respaldos.push(irJson)
      return estado.respaldar ? estado.respaldar(irJson) : { estado: "ok", ruta: "/copias/copia-1.json" }
    },
    reemplazarCircuito: (irJson) => {
      estado.reemplazos.push({ irJson, anotadoEnEseMomento: leerAnotado(dirDatos), respaldosHastaAhi: estado.respaldos.length })
      if (estado.reemplazar) return estado.reemplazar(irJson)
      // Como el motor: lo que queda en disco es el mismo circuito con otra revisión.
      const enDisco = `${irJson} /*revision local*/`
      estado.circuito = { estado: "ok", irJson: enDisco, resumen: RESUMEN, vacio: false }
      return { estado: "ok", irJson: enDisco }
    },
    decirFecha,
    ahora: () => estado.ahora,
  })
  return { gestor, pedidos, dirDatos, carpeta, estado }
}

const guardadoEn = (dirDatos, extra = {}) => ({ base: API, cuenta: CUENTA, proyectoId: ID, version: 2, nombre: "Semáforo", huella: huellaDe(IR), ...extra })
const pendienteDe = (extra = {}) => ({ base: API, cuenta: CUENTA, proyectoId: ID, nombre: "Semáforo", huella: huellaDe(IR), creado: AHORA, ...extra })
/** Lo que devuelve la plataforma al leer el proyecto ID. */
const leido = (extra = {}) => ({ status: 200, cuerpo: { esquema: 1, id: ID, nombre: "Semáforo", irJson: IR, resumen: RESUMEN, version: 2, actualizado: FECHA, etiquetaCompu: "NOTEBOOK", ...extra } })

// ── lo anotado en la carpeta ────────────────────────────────────────────────

test("anotado: sin archivo no hay nada anotado, y eso no es un error", (t) => {
  const { dirDatos } = armar(t)
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok" })
})

test("anotado: lo que se anota se lee igual, y anotar nada borra el archivo", (t) => {
  const { dirDatos } = armar(t)
  const guardado = guardadoEn(dirDatos)
  const pendiente = pendienteDe({ proyectoId: OTRO_ID, nombre: "Alarma", huella: huellaDe(IR_CAMBIADO) })
  assert.deepEqual(anotar(dirDatos, { guardado, pendiente }), { estado: "anotado" })
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado, pendiente })
  assert.deepEqual(anotar(dirDatos, { guardado }), { estado: "anotado" })
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado })
  assert.deepEqual(anotar(dirDatos, {}), { estado: "anotado" })
  assert.equal(existsSync(rutaDeLoAnotado(dirDatos)), false)
})

test("anotado: un archivo que no se entiende es ilegible, nunca «nada anotado»", (t) => {
  const { dirDatos } = armar(t)
  const bueno = { esquema: 1, guardado: guardadoEn(dirDatos) }
  const rotos = {
    "no es JSON": "{ esto no",
    "otro esquema": JSON.stringify({ ...bueno, esquema: 2 }),
    "sin esquema": JSON.stringify({ guardado: bueno.guardado }),
    "una lista": "[]",
    "id con otra forma": JSON.stringify({ esquema: 1, guardado: { ...bueno.guardado, proyectoId: "../memoria" } }),
    "versión 0": JSON.stringify({ esquema: 1, guardado: { ...bueno.guardado, version: 0 } }),
    "sin versión": JSON.stringify({ esquema: 1, guardado: { ...bueno.guardado, version: undefined } }),
    "huella rara": JSON.stringify({ esquema: 1, guardado: { ...bueno.guardado, huella: "abc" } }),
    "sin dirección": JSON.stringify({ esquema: 1, guardado: { ...bueno.guardado, base: "" } }),
    "sin nombre": JSON.stringify({ esquema: 1, guardado: { ...bueno.guardado, nombre: "" } }),
    "pendiente roto": JSON.stringify({ esquema: 1, pendiente: { base: API } }),
    "pendiente sin fecha": JSON.stringify({ esquema: 1, pendiente: { ...pendienteDe(), creado: undefined } }),
    "sin cuenta": JSON.stringify({ esquema: 1, guardado: { ...bueno.guardado, cuenta: undefined } }),
    "cuenta que no es una huella": JSON.stringify({ esquema: 1, guardado: { ...bueno.guardado, cuenta: "docente@example.com" } }),
  }
  for (const [caso, texto] of Object.entries(rotos)) {
    writeFileSync(rutaDeLoAnotado(dirDatos), texto)
    assert.deepEqual(leerAnotado(dirDatos), { estado: "ilegible", ruta: rutaDeLoAnotado(dirDatos) }, caso)
  }
})

test("anotado: algo que después no se podría leer no se escribe", (t) => {
  const { dirDatos } = armar(t)
  const r = anotar(dirDatos, { guardado: guardadoEn(dirDatos, { version: 0 }) })
  assert.equal(r.estado, "no-pude-anotar")
  assert.equal(existsSync(rutaDeLoAnotado(dirDatos)), false)
})

test("la huella es el sha256 del texto: un espacio de más ya es otro circuito", () => {
  assert.equal(huellaDe("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
  assert.notEqual(huellaDe(IR), huellaDe(`${IR} `))
})

// ── cuándo no se hace nada ──────────────────────────────────────────────────

test("en modo aula, sin sesión o con una sesión de otra dirección no sale ningún pedido", async (t) => {
  const casos = [
    [{ modo: "aula" }, /modo aula/],
    [{ modo: "AULA (5° B)" }, /modo aula/],
    [{ sesion: false }, /No hay ninguna cuenta de Tecnia Lab vinculada/],
    [{ api: "https://otra.example/botApi" }, /no se puede usar/],
  ]
  for (const [opciones, patron] of casos) {
    const { gestor, pedidos, dirDatos } = armar(t, opciones)
    for (const texto of [await gestor.listar(), await gestor.guardar({ nombre: "Semáforo" }), await gestor.renombrar("Otro", ID), await gestor.papelera(ID)]) {
      assert.match(texto, patron)
      assert.match(texto, /No hice nada\.$/)
    }
    assert.equal(pedidos.length, 0, JSON.stringify(opciones))
    assert.equal(existsSync(rutaDeLoAnotado(dirDatos)), false)
  }
})

test("guardar: sin proyecto, con un proyecto ilegible o vacío no se manda nada", async (t) => {
  for (const [circuito, patron] of [
    [{ estado: "sin-proyecto" }, /todavía no hay ningún proyecto armado/],
    [{ estado: "ilegible" }, /No pude leer el proyecto/],
    [{ estado: "ok", irJson: IR, resumen: RESUMEN, vacio: true }, /está vacío/],
  ]) {
    const { gestor, pedidos, dirDatos } = armar(t, { circuito })
    assert.match(await gestor.guardar({ nombre: "Semáforo" }), patron)
    assert.equal(pedidos.length, 0)
    assert.equal(existsSync(rutaDeLoAnotado(dirDatos)), false)
  }
})

test("con lo anotado ilegible no se guarda ni se renombra: podría duplicar el proyecto", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t)
  writeFileSync(rutaDeLoAnotado(dirDatos), "{ roto")
  for (const texto of [await gestor.guardar({ nombre: "Semáforo" }), await gestor.listar(), await gestor.renombrar("Otro"), await gestor.papelera()]) {
    assert.match(texto, /no lo puedo leer/)
  }
  assert.equal(pedidos.length, 0)
  assert.equal(readFileSync(rutaDeLoAnotado(dirDatos), "utf8"), "{ roto", "el archivo ilegible no se pisa")
})

// ── guardar por primera vez ─────────────────────────────────────────────────

test("guardar por primera vez: sin nombre no manda nada y pide que se lo pregunten al docente", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t)
  assert.match(await gestor.guardar(), /hace falta un nombre/)
  assert.equal(pedidos.length, 0)
  assert.equal(existsSync(rutaDeLoAnotado(dirDatos)), false)
})

test("guardar por primera vez: un nombre que no cumple no sale de la compu", async (t) => {
  const { gestor, pedidos } = armar(t)
  assert.match(await gestor.guardar({ nombre: "a".repeat(81) }), /no entra el nombre/)
  assert.match(await gestor.guardar({ nombre: "   " }), /no entra el nombre/)
  assert.equal(pedidos.length, 0)
})

test("guardar por primera vez: crea el proyecto con el circuito tal cual y deja anotado id, versión y huella", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { version: 1 } }] })
  const texto = await gestor.guardar({ nombre: "  Semáforo de la esquina " })
  assert.match(texto, /^Guardé el proyecto «Semáforo de la esquina» en la cuenta\. La plataforma lo confirmó\./)
  // La web de la etapa 3 tiene notas, no archivos adjuntos (eso es una etapa posterior de
  // la plataforma). El texto prometía «notas y archivos» y el modelo se lo repetía al
  // docente: se vio en el primer recorrido real en OpenCode (3/12/2026).
  assert.match(texto, /notas/)
  assert.ok(!/archivo/i.test(texto), "no se promete adjuntar archivos: la plataforma todavía no lo tiene")
  assert.equal(pedidos.length, 1)
  const id = pedidos[0].ruta.match(/^PUT \/proyectos\/([A-Za-z0-9_-]{22})$/)?.[1]
  assert.ok(id, pedidos[0].ruta)
  assert.equal(pedidos[0].token, `Bearer ${TOKEN}`)
  assert.deepEqual(pedidos[0].json, { esquema: 1, irJson: IR, resumen: RESUMEN, versionAnterior: 0, nombre: "Semáforo de la esquina" })
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: { base: API, cuenta: CUENTA, proyectoId: id, version: 1, nombre: "Semáforo de la esquina", huella: huellaDe(IR) } })
})

test("guardar por primera vez: el id queda anotado ANTES de mandar, y un reintento usa el mismo", async (t) => {
  const corte = { lanza: Object.assign(new Error("se cortó"), { name: "TypeError" }) }
  const { gestor, pedidos, dirDatos } = armar(t, {
    respuestas: [corte, { status: 409, cuerpo: { error: "conflicto", version: 1, actualizado: FECHA, etiquetaCompu: "NOTEBOOK" } }, { status: 200, cuerpo: null }],
  })
  const primero = await gestor.guardar({ nombre: "Semáforo" })
  assert.match(primero, /^NO SÉ si el proyecto quedó guardado/)
  assert.match(primero, /No se va a duplicar\.$/)
  const anotado = leerAnotado(dirDatos)
  const id = anotado.pendiente?.proyectoId
  assert.deepEqual(anotado, { estado: "ok", pendiente: { base: API, cuenta: CUENTA, proyectoId: id, nombre: "Semáforo", huella: huellaDe(IR), creado: AHORA } })
  assert.equal(pedidos[0].ruta, `PUT /proyectos/${id}`)

  // El reintento: la plataforma dice que ya está, y al releer es este mismo circuito.
  pedidos.length = 0
  // La respuesta del GET se arma ahora, que se conoce el id.
  const cola = [{ status: 409, cuerpo: { error: "conflicto", version: 1, actualizado: FECHA, etiquetaCompu: "NOTEBOOK" } }, { status: 200, cuerpo: { esquema: 1, id, nombre: "Semáforo", irJson: IR, resumen: RESUMEN, version: 1, actualizado: FECHA, etiquetaCompu: "NOTEBOOK" } }]
  const g2 = crearGestor({
    fetch: async (url, init) => {
      pedidos.push({ ruta: `${init.method} ${url.slice(API.length)}` })
      const r = cola.shift()
      return { status: r.status, text: async () => JSON.stringify(r.cuerpo) }
    },
    api: API,
    carpeta: join(dirDatos, "..", "..", "config"),
    dirDatos,
    leerCircuito: () => ({ estado: "ok", irJson: IR, resumen: RESUMEN, vacio: false }),
    decirFecha,
    ahora: () => AHORA + 60_000,
  })
  const segundo = await g2.guardar({ nombre: "Semáforo" })
  assert.match(segundo, /^Guardé el proyecto «Semáforo» en la cuenta\. Un intento anterior ya lo había guardado/)
  assert.deepEqual(pedidos.map((p) => p.ruta), [`PUT /proyectos/${id}`, `GET /proyectos/${id}`], "el reintento va sobre el MISMO id")
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: { base: API, cuenta: CUENTA, proyectoId: id, version: 1, nombre: "Semáforo", huella: huellaDe(IR) } })
})

test("guardar por primera vez: si no se puede anotar en la carpeta, no se manda nada", async (t) => {
  if (process.platform === "win32" || process.getuid?.() === 0) return t.skip("hace falta poder quitarse el permiso de escritura")
  const { gestor, pedidos, dirDatos } = armar(t)
  chmodSync(dirDatos, 0o500)
  try {
    assert.match(await gestor.guardar({ nombre: "Semáforo" }), /^No pude anotar en esta carpeta.*No mandé nada\./)
    assert.equal(pedidos.length, 0)
  } finally {
    // Se devuelve el permiso acá y no en un `t.after`: la limpieza de `armar` corre antes.
    chmodSync(dirDatos, 0o700)
  }
})

test("guardar por primera vez: cuando se sabe que NO quedó, lo pendiente se quita", async (t) => {
  const casos = [
    [{ status: 422, cuerpo: { error: "tope", de: "proyectos", max: 30 } }, /ya tiene los 30 proyectos que entran/],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "irJson" } }, /no entra el circuito/],
    [{ status: 409, cuerpo: { error: "conflicto", version: 4, actualizado: FECHA, etiquetaCompu: "X" } }, /ya existía con otro contenido/],
  ]
  for (const [respuesta, patron] of casos) {
    const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [respuesta] })
    const texto = await gestor.guardar({ nombre: "Semáforo" })
    assert.match(texto, patron)
    assert.ok(!/^Guardé/.test(texto), texto)
    assert.equal(pedidos.length, 1)
    assert.equal(existsSync(rutaDeLoAnotado(dirDatos)), false, texto)
  }
})

test("guardar por primera vez: cuando NO se sabe cómo terminó, lo pendiente queda y no se dice «guardé»", async (t) => {
  const casos = [
    { status: 500, cuerpo: { error: "interno" } },
    { status: 401, cuerpo: { error: "sesion-invalida" } },
    { status: 200, cuerpo: { version: 7 } },
    { lanza: Object.assign(new Error("tardó"), { name: "TimeoutError" }) },
  ]
  for (const respuesta of casos) {
    const { gestor, dirDatos } = armar(t, { respuestas: [respuesta] })
    const texto = await gestor.guardar({ nombre: "Semáforo" })
    assert.match(texto, /^NO SÉ si el proyecto quedó guardado/)
    assert.ok(!texto.includes(TOKEN))
    const anotado = leerAnotado(dirDatos)
    assert.equal(anotado.pendiente?.nombre, "Semáforo")
    assert.equal(anotado.guardado, undefined)
  }
})

test("guardar por primera vez: si en la cuenta quedó con otro nombre, se dice ése y se anota ése", async (t) => {
  // Un crear perdido, y en el medio lo renombraron desde la web.
  const { dirDatos, carpeta } = armar(t)
  assert.equal(anotar(dirDatos, { pendiente: pendienteDe() }).estado, "anotado")
  const { fetchFalso, pedidos } = crearFetchFalso(
    { status: 409, cuerpo: { error: "conflicto", version: 1, actualizado: FECHA, etiquetaCompu: "NOTEBOOK" } },
    { status: 200, cuerpo: { esquema: 1, id: ID, nombre: "Semáforo (corregido)", irJson: IR, resumen: RESUMEN, version: 1, actualizado: FECHA, etiquetaCompu: "NOTEBOOK" } },
  )
  const gestor = crearGestor({ fetch: fetchFalso, api: API, carpeta, dirDatos, leerCircuito: () => ({ estado: "ok", irJson: IR, resumen: RESUMEN, vacio: false }), decirFecha, ahora: () => AHORA })
  const texto = await gestor.guardar({ nombre: "Semáforo" })
  assert.match(texto, /Guardé el proyecto «Semáforo \(corregido\)»/)
  assert.match(texto, /le cambiaron el nombre desde la web/)
  assert.equal(pedidos[0].ruta, `PUT /proyectos/${ID}`)
  assert.equal(leerAnotado(dirDatos).guardado.nombre, "Semáforo (corregido)")
})

// ── volver a guardar ────────────────────────────────────────────────────────

test("volver a guardar: lo anotado contra otra dirección no cuenta: es un proyecto nuevo", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t)
  anotar(dirDatos, { guardado: guardadoEn(dirDatos, { base: "https://otra.example/botApi" }) })
  assert.match(await gestor.guardar(), /hace falta un nombre/)
  assert.equal(pedidos.length, 0)
})

const CAMBIADO = { estado: "ok", irJson: IR_CAMBIADO, resumen: RESUMEN, vacio: false }
const HAY_OTRA = { status: 409, cuerpo: { error: "conflicto", version: 5, actualizado: FECHA, etiquetaCompu: "PC-DE-CASA" } }

test("conflicto: la primera vez no pisa nada, dice cuándo y desde dónde se guardó lo otro, y da los caminos", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [HAY_OTRA] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.guardar()
  assert.match(texto, /^NO guardé nada: en la cuenta hay una versión de «Semáforo» más nueva/)
  assert.match(texto, new RegExp(`Se guardó el <fecha ${FECHA}> desde la compu «PC-DE-CASA»\\.`))
  assert.match(texto, /pisar en true/)
  assert.match(texto, /comoNuevo en true/)
  assert.match(texto, /usá la acción 'abrir'/)
  assert.equal(pedidos.length, 1)
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos), "lo anotado no cambia")
})

test("conflicto: una compu sin nombre se dice así, no como comillas vacías", async (t) => {
  const { gestor, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [{ status: 409, cuerpo: { ...HAY_OTRA.cuerpo, etiquetaCompu: "" } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.guardar()
  assert.match(texto, /desde otra compu \(sin nombre\)\./)
  assert.ok(!texto.includes("«»"))
})

test("conflicto: con «pisar» después de haberlo mostrado, guarda sobre la versión que se mostró", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [HAY_OTRA, { status: 200, cuerpo: { version: 6 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  await gestor.guardar()
  assert.equal(await gestor.guardar({ pisar: true }), "Guardé los cambios de «Semáforo» en la cuenta; la plataforma lo confirmó.")
  assert.equal(pedidos[1].json.versionAnterior, 5, "pisa sobre la versión que se le mostró al docente, no sobre la anotada")
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos, { version: 6, huella: huellaDe(IR_CAMBIADO) }))
})

test("«pisar» sin haber mostrado un conflicto no manda nada", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  assert.match(await gestor.guardar({ pisar: true }), /^No pisé nada/)
  assert.equal(pedidos.length, 0)
})

test("«pisar» no vale si el circuito de la carpeta cambió desde que se mostró el conflicto", async (t) => {
  const { gestor, pedidos, dirDatos, estado } = armar(t, { circuito: CAMBIADO, respuestas: [HAY_OTRA] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  await gestor.guardar()
  estado.circuito = { estado: "ok", irJson: `${IR_CAMBIADO} `, resumen: RESUMEN, vacio: false }
  assert.match(await gestor.guardar({ pisar: true }), /^No pisé nada/)
  assert.equal(pedidos.length, 1)
  // Y el permiso se gastó: volver al circuito de antes tampoco deja pisar sin mostrar de nuevo.
  estado.circuito = CAMBIADO
  assert.match(await gestor.guardar({ pisar: true }), /^No pisé nada/)
  assert.equal(pedidos.length, 1)
})

test("«pisar» vale una sola vez: si mientras tanto guardaron de nuevo, vuelve a mostrar", async (t) => {
  const masNueva = { status: 409, cuerpo: { error: "conflicto", version: 9, actualizado: FECHA + 1, etiquetaCompu: "TABLET" } }
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [HAY_OTRA, masNueva, { status: 200, cuerpo: { version: 10 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  await gestor.guardar()
  const texto = await gestor.guardar({ pisar: true })
  assert.match(texto, /^NO guardé nada/)
  assert.match(texto, /la compu «TABLET»/)
  assert.equal(pedidos[1].json.versionAnterior, 5)
  assert.match(await gestor.guardar({ pisar: true }), /^Guardé los cambios/)
  assert.equal(pedidos[2].json.versionAnterior, 9)
})

test("volver a guardar: una falla no se dice como guardado y no cambia lo anotado", async (t) => {
  for (const respuesta of [{ status: 500, cuerpo: { error: "interno" } }, { status: 200, cuerpo: { version: 2 } }, { lanza: new Error("se cortó") }]) {
    const { gestor, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [respuesta] })
    anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
    const texto = await gestor.guardar()
    assert.match(texto, /^No pude guardar los cambios de «Semáforo».*No doy nada por guardado\.$/)
    assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos))
  }
})

test("volver a guardar: manda sobre la versión anotada, sin nombre, y anota la versión y la huella nuevas", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: { estado: "ok", irJson: IR_CAMBIADO, resumen: RESUMEN, vacio: false }, respuestas: [{ status: 200, cuerpo: { version: 3 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  assert.equal(await gestor.guardar(), "Guardé los cambios de «Semáforo» en la cuenta; la plataforma lo confirmó.")
  assert.deepEqual(pedidos, [{ ruta: `PUT /proyectos/${ID}`, token: `Bearer ${TOKEN}`, json: { esquema: 1, irJson: IR_CAMBIADO, resumen: RESUMEN, versionAnterior: 2 } }])
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos, { version: 3, huella: huellaDe(IR_CAMBIADO) }) })
})

test("volver a guardar: «ya no existe» olvida el proyecto; «está en la papelera» lo conserva; los dos dicen cómo seguir", async (t) => {
  const borrado = armar(t, { circuito: CAMBIADO, respuestas: [{ status: 404, cuerpo: { error: "sin-proyecto" } }] })
  anotar(borrado.dirDatos, { guardado: guardadoEn() })
  const a = await borrado.gestor.guardar()
  assert.match(a, /^No guardé nada: «Semáforo» ya no existe en la cuenta/)
  assert.match(a, /repetí 'guardar' con un nombre/)
  assert.deepEqual(leerAnotado(borrado.dirDatos), { estado: "ok" }, "obligación 14: se olvidan el id y la versión")

  const enPapelera = armar(t, { circuito: CAMBIADO, respuestas: [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }] })
  anotar(enPapelera.dirDatos, { guardado: guardadoEn() })
  const b = await enPapelera.gestor.guardar()
  assert.match(b, /^No guardé nada: «Semáforo» está en la papelera de la cuenta/)
  assert.match(b, /comoNuevo en true/)
  assert.deepEqual(leerAnotado(enPapelera.dirDatos).guardado, guardadoEn())
})

test("papelera: nunca dice «borré» y dice hasta cuándo se recupera", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { enPapelera: true, purgarEn: FECHA + 30 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.papelera()
  assert.deepEqual(pedidos.map((p) => p.ruta), [`DELETE /proyectos/${ID}`])
  assert.match(texto, /^El proyecto quedó en la papelera de la cuenta\. NO está borrado/)
  assert.match(texto, new RegExp(`hasta el <fecha ${FECHA + 30}>`))
  assert.match(texto, /El circuito de esta carpeta sigue acá, sin cambios/)
  assert.ok(!/\b(lo borré|borrado definitivamente|eliminé)\b/i.test(texto))
})

test("guardar como nuevo: crea otro proyecto con el nombre nuevo y la carpeta pasa a estar atada a ése", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { version: 1 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  assert.match(await gestor.guardar({ comoNuevo: true }), /hace falta un nombre/)
  assert.equal(pedidos.length, 0)
  assert.match(await gestor.guardar({ comoNuevo: true, nombre: "Semáforo v2" }), /^Guardé el proyecto «Semáforo v2»/)
  assert.notEqual(pedidos[0].ruta, `PUT /proyectos/${ID}`)
  assert.equal(pedidos[0].json.versionAnterior, 0)
  const anotado = leerAnotado(dirDatos)
  assert.equal(anotado.guardado.nombre, "Semáforo v2")
  assert.notEqual(anotado.guardado.proyectoId, ID)
  assert.equal(anotado.pendiente, undefined)
})

test("guardar como nuevo: si falla, la carpeta sigue atada al proyecto de antes", async (t) => {
  const { gestor, dirDatos } = armar(t, { respuestas: [{ status: 422, cuerpo: { error: "tope", de: "proyectos", max: 30 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  await gestor.guardar({ comoNuevo: true, nombre: "Semáforo v2" })
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos) })
})

// ── listar ──────────────────────────────────────────────────────────────────

const ITEM = { id: ID, nombre: "Semáforo", version: 2, actualizado: FECHA, etiquetaCompu: "NOTEBOOK", irEsquema: "1.0.0", tieneImagen: false }

test("listar: una cuenta sin proyectos lo dice con el nombre de la lista", async (t) => {
  const { gestor } = armar(t, { respuestas: [{ status: 200, cuerpo: { proyectos: [], tope: 30 } }] })
  assert.equal(await gestor.listar(), "«Mis proyectos guardados» está vacío: en la cuenta todavía no hay ningún proyecto guardado (entran hasta 30).")
})

test("listar: nombra cada proyecto con su fecha y su compu, y marca el de esta carpeta", async (t) => {
  const otro = { ...ITEM, id: OTRO_ID, nombre: "Alarma", etiquetaCompu: "", actualizado: FECHA - 5 }
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { proyectos: [ITEM, otro], tope: 30 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.listar()
  assert.deepEqual(pedidos.map((p) => p.ruta), ["GET /proyectos"])
  assert.match(texto, /^«Mis proyectos guardados» \(2 de 30\), el más nuevo primero:/)
  assert.match(texto, new RegExp(`1\\. Semáforo — es el que está abierto en esta carpeta\\n   Guardado el <fecha ${FECHA}> desde la compu «NOTEBOOK»\\. \\[id: ${ID}\\]`))
  assert.match(texto, new RegExp(`2\\. Alarma\\n   Guardado el <fecha ${FECHA - 5}> desde otra compu \\(sin nombre\\)\\. \\[id: ${OTRO_ID}\\]`))
  assert.match(texto, /NO se lo muestres al docente/)
  // La web de la etapa 3 tiene notas, no archivos adjuntos (eso es una etapa posterior de
  // la plataforma). El texto prometía «notas y archivos» y el modelo se lo repetía al
  // docente: se vio en el primer recorrido real en OpenCode (3/12/2026).
  assert.match(texto, /notas/)
  assert.ok(!/archivo/i.test(texto), "no se promete adjuntar archivos: la plataforma todavía no lo tiene")
})

test("listar: sin nada anotado en la carpeta, ninguno figura como abierto", async (t) => {
  const { gestor } = armar(t, { respuestas: [{ status: 200, cuerpo: { proyectos: [ITEM], tope: 30 } }] })
  assert.ok(!(await gestor.listar()).includes("es el que está abierto"))
})

test("listar: si no se pudo traer, no dice que la cuenta está vacía", async (t) => {
  for (const respuesta of [{ status: 500, cuerpo: {} }, { status: 200, cuerpo: { proyectos: [{ ...ITEM, id: "roto" }], tope: 30 } }, { lanza: new Error("x") }]) {
    const { gestor } = armar(t, { respuestas: [respuesta] })
    const texto = await gestor.listar()
    assert.match(texto, /^No pude traer la lista de proyectos guardados.*No sé qué hay en la cuenta\.$/)
    assert.ok(!texto.includes("vacío"))
  }
})

// ── renombrar ───────────────────────────────────────────────────────────────

test("renombrar: sin id cambia el de esta carpeta y anota el nombre nuevo", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { nombre: "Semáforo peatonal" } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  assert.equal(await gestor.renombrar(" Semáforo peatonal "), "El proyecto ahora se llama «Semáforo peatonal» en la cuenta; la plataforma lo confirmó.")
  assert.deepEqual(pedidos, [{ ruta: `PUT /proyectos/${ID}/nombre`, token: `Bearer ${TOKEN}`, json: { nombre: "Semáforo peatonal" } }])
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos, { nombre: "Semáforo peatonal" }))
})

test("renombrar: con el id de OTRO proyecto, lo anotado en esta carpeta no cambia", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { nombre: "Alarma nueva" } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  assert.match(await gestor.renombrar("Alarma nueva", OTRO_ID), /^El proyecto ahora se llama «Alarma nueva»/)
  assert.equal(pedidos[0].ruta, `PUT /proyectos/${OTRO_ID}/nombre`)
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos))
})

test("renombrar y papelera: sin id y sin proyecto guardado en la carpeta, o con un id inválido, no sale nada", async (t) => {
  const { gestor, pedidos } = armar(t)
  assert.match(await gestor.renombrar("Otro"), /no está guardado en la cuenta/)
  assert.match(await gestor.papelera(), /no está guardado en la cuenta/)
  assert.match(await gestor.renombrar("Otro", "../memoria"), /no es válido/)
  assert.match(await gestor.papelera("corto"), /no es válido/)
  assert.equal(pedidos.length, 0)
})

test("renombrar: un nombre que no cumple no sale, y cada respuesta de la plataforma se dice como es", async (t) => {
  const sinPedido = armar(t)
  assert.match(await sinPedido.gestor.renombrar("dos\nlíneas", ID), /No se puede usar ese nombre.*No cambié nada\.$/)
  assert.equal(sinPedido.pedidos.length, 0)
  for (const [respuesta, patron] of [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, /^No cambié nada: ese proyecto ya no existe/],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, /^No cambié nada: ese proyecto está en la papelera/],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "nombre" } }, /no aceptó ese nombre/],
    [{ status: 200, cuerpo: { nombre: "Otro distinto" } }, /^No pude cambiar el nombre.*No doy nada por cambiado\.$/],
    [{ status: 500, cuerpo: {} }, /^No pude cambiar el nombre/],
  ]) {
    const { gestor, dirDatos } = armar(t, { respuestas: [respuesta] })
    anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
    assert.match(await gestor.renombrar("Otro"), patron)
    assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos), "lo anotado no cambia")
  }
})

// ── papelera ────────────────────────────────────────────────────────────────

test("papelera: con el id de OTRO proyecto, la carpeta sigue atada al suyo", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { enPapelera: true, purgarEn: FECHA + 30 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.papelera(OTRO_ID)
  assert.equal(pedidos[0].ruta, `DELETE /proyectos/${OTRO_ID}`)
  assert.ok(!texto.includes("El circuito de esta carpeta"))
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos))
})

test("papelera: llena, inexistente o con falla, no se da por hecho y la carpeta no se desata", async (t) => {
  for (const [respuesta, patron] of [
    [{ status: 422, cuerpo: { error: "tope", de: "papelera", max: 30 } }, /^No lo mandé a la papelera: la papelera de la cuenta está llena \(30 proyectos\)\. El proyecto sigue activo/],
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, /^No hice nada: ese proyecto ya no existe/],
    [{ status: 200, cuerpo: { borrada: true } }, /^No pude mandarlo a la papelera.*el proyecto puede seguir activo\.$/],
    [{ status: 500, cuerpo: {} }, /^No pude mandarlo a la papelera/],
  ]) {
    const { gestor, dirDatos } = armar(t, { respuestas: [respuesta] })
    anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
    assert.match(await gestor.papelera(), patron)
    assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos))
  }
})

// ══════════════════════════════════════════════════════════════════════════════
// LOS ESCENARIOS DE LA AUDITORÍA DEL 1/12/2026
//
// Cada test de acá abajo reproduce un agujero que la primera versión de este código
// tenía con todos sus tests en verde. Llevan el número del informe
// (`auditoria-5-de-la-sincronizacion-2026-12-01.md`). Tienen dos actores a
// propósito: la carpeta de esta compu, y algo que pasó en otro lado.
// ══════════════════════════════════════════════════════════════════════════════

test("auditoría 1: «guardar como nuevo» cortado y reintentado SIN la marca no pisa el proyecto original", async (t) => {
  const corte = { lanza: Object.assign(new Error("se cortó"), { name: "TypeError" }) }
  // El crear no llegó a entrar: al averiguarlo, la plataforma dice que ese proyecto no existe.
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [corte, { status: 404, cuerpo: { error: "sin-proyecto" } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })

  const primero = await gestor.guardar({ comoNuevo: true, nombre: "Semáforo v2" })
  assert.match(primero, /^NO SÉ si el proyecto quedó guardado/)
  assert.match(primero, /con el mismo nombre \(«Semáforo v2»\) y con comoNuevo en true/, "el texto tiene que decirle al agente que repita CON la marca")
  const idNuevo = pedidos[0].ruta.slice("PUT /proyectos/".length)
  assert.notEqual(idNuevo, ID)

  // El agente repite con el nombre pero se olvida la marca.
  const segundo = await gestor.guardar({ nombre: "Semáforo v2" })
  assert.match(segundo, /^No guardé nada\. Esta carpeta ya tiene un proyecto guardado en la cuenta, «Semáforo», y llegó otro nombre/)
  assert.match(segundo, /comoNuevo en true/)
  assert.match(segundo, /'renombrar'/)
  // Lo que importa: al proyecto original no le llegó ningún pedido de escritura.
  assert.deepEqual(pedidos.map((p) => p.ruta), [`PUT /proyectos/${idNuevo}`, `GET /proyectos/${idNuevo}`])
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos) })
})

test("auditoría 1: si ese «guardar como nuevo» sí había entrado, el reintento sin la marca sigue en el proyecto NUEVO, no en el original", async (t) => {
  const corte = { lanza: Object.assign(new Error("se cortó"), { name: "TypeError" }) }
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [corte] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  await gestor.guardar({ comoNuevo: true, nombre: "Semáforo v2" })
  const idNuevo = leerAnotado(dirDatos).pendiente.proyectoId

  // Segunda compu de prueba sobre la misma carpeta, con la plataforma que ahora sí contesta.
  const { fetchFalso, pedidos: despues } = crearFetchFalso(leido({ id: idNuevo, nombre: "Semáforo v2", version: 1, irJson: IR_CAMBIADO }))
  const g2 = crearGestor({ fetch: fetchFalso, api: API, carpeta: join(dirDatos, "..", "..", "config"), dirDatos, leerCircuito: () => CAMBIADO, decirFecha, ahora: () => AHORA + 1000 })
  // El reintento sin la marca: averigua que el nuevo quedó, lo adopta, y como el circuito es el mismo confirma.
  const { fetchFalso: f3, pedidos: p3 } = crearFetchFalso(leido({ id: idNuevo, nombre: "Semáforo v2", version: 1, irJson: IR_CAMBIADO }), leido({ id: idNuevo, nombre: "Semáforo v2", version: 1, irJson: IR_CAMBIADO }))
  const g3 = crearGestor({ fetch: f3, api: API, carpeta: join(dirDatos, "..", "..", "config"), dirDatos, leerCircuito: () => CAMBIADO, decirFecha, ahora: () => AHORA + 1000 })
  assert.ok(g2 && despues)
  const texto = await g3.guardar({ nombre: "Semáforo v2" })
  assert.match(texto, /^«Semáforo v2» ya está guardado en la cuenta/)
  assert.deepEqual(p3.map((p) => p.ruta), [`GET /proyectos/${idNuevo}`, `GET /proyectos/${idNuevo}`])
  assert.deepEqual([...pedidos, ...p3].filter((p) => p.ruta.endsWith(ID)), [], "el proyecto original no recibió ningún pedido")
  assert.equal(leerAnotado(dirDatos).guardado.proyectoId, idNuevo)
})

test("auditoría 1: con el mismo nombre que ya tiene, guardar los cambios anda igual", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [{ status: 200, cuerpo: { version: 3 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  assert.match(await gestor.guardar({ nombre: " Semáforo " }), /^Guardé los cambios de «Semáforo»/)
  assert.equal(pedidos[0].ruta, `PUT /proyectos/${ID}`)
  assert.equal(pedidos[0].json.nombre, undefined)
})

test("auditoría 2 y 6: una carpeta anotada con OTRA cuenta no cuenta como guardada, y se avisa", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { version: 1 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos, { cuenta: OTRA_CUENTA }) })

  // Sin tocar el circuito: antes contestaba «no cambió, no hizo falta guardar».
  const sinNombre = await gestor.guardar()
  assert.match(sinNombre, /^Ojo: esta carpeta tiene anotado un proyecto guardado con OTRA cuenta/)
  assert.match(sinNombre, /hace falta un nombre/)
  assert.ok(!/no cambió|ya está guardado/.test(sinNombre), sinNombre)
  assert.equal(pedidos.length, 0)

  const conNombre = await gestor.guardar({ nombre: "Semáforo" })
  assert.match(conNombre, /Guardé el proyecto «Semáforo» en la cuenta/)
  assert.notEqual(pedidos[0].ruta, `PUT /proyectos/${ID}`, "no escribe sobre el id del proyecto de la otra cuenta")
  assert.equal(pedidos[0].json.versionAnterior, 0)
  assert.equal(leerAnotado(dirDatos).guardado.cuenta, CUENTA)
})

test("auditoría 2: renombrar y papelera sin id tampoco usan lo anotado con otra cuenta", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t)
  anotar(dirDatos, { guardado: guardadoEn(dirDatos, { cuenta: OTRA_CUENTA }) })
  assert.match(await gestor.renombrar("Otro"), /no está guardado en la cuenta/)
  assert.match(await gestor.papelera(), /no está guardado en la cuenta/)
  assert.equal(pedidos.length, 0)
})

test("la huella de la cuenta no depende de mayúsculas ni de espacios, y no es el email", () => {
  assert.equal(huellaDeCuenta(API, " Docente@Example.com "), CUENTA)
  assert.notEqual(huellaDeCuenta(API, "colega@example.com"), CUENTA)
  assert.notEqual(huellaDeCuenta("https://otra.example/botApi", EMAIL), CUENTA)
  assert.match(CUENTA, /^[0-9a-f]{64}$/)
})

test("auditoría 3 y 7: sin cambios, antes de decir «ya está» le pregunta a la plataforma", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [leido()] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  assert.equal(await gestor.guardar(), "«Semáforo» ya está guardado en la cuenta y es igual al circuito de esta carpeta; lo confirmé recién con la plataforma. No hizo falta guardar nada.")
  assert.deepEqual(pedidos.map((p) => p.ruta), [`GET /proyectos/${ID}`], "pregunta, y no escribe nada")
})

test("auditoría 3: sin cambios y el proyecto en la papelera o borrado, lo dice en vez de «ya está»", async (t) => {
  const enPapelera = armar(t, { respuestas: [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }] })
  anotar(enPapelera.dirDatos, { guardado: guardadoEn() })
  const a = await enPapelera.gestor.guardar()
  assert.match(a, /^«Semáforo» está en la papelera de la cuenta/)
  assert.ok(!/ya está guardado/.test(a))
  assert.deepEqual(leerAnotado(enPapelera.dirDatos).guardado, guardadoEn(), "sigue atada: si lo restauran es el mismo proyecto")

  const borrado = armar(t, { respuestas: [{ status: 404, cuerpo: { error: "sin-proyecto" } }] })
  anotar(borrado.dirDatos, { guardado: guardadoEn() })
  const b = await borrado.gestor.guardar()
  assert.match(b, /^«Semáforo» ya NO existe en la cuenta/)
  assert.match(b, /El circuito sigue acá/)
  assert.deepEqual(leerAnotado(borrado.dirDatos), { estado: "ok" }, "se olvida el id: no se vuelve a usar el de un proyecto borrado")
})

test("auditoría 7: sin cambios y con una versión más nueva en la cuenta, avisa de cuándo y de qué compu", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [leido({ version: 5, irJson: IR_CAMBIADO, actualizado: FECHA + 9, etiquetaCompu: "PC-DE-CASA" })] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.guardar()
  assert.match(texto, /^En la cuenta hay una versión de «Semáforo» MÁS NUEVA que la de esta carpeta/)
  assert.match(texto, new RegExp(`se guardó el <fecha ${FECHA + 9}> desde la compu «PC-DE-CASA»`))
  assert.match(texto, /usá la acción 'abrir'/)
  assert.equal(pedidos.length, 1)
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos), "no se adelanta la versión anotada: el circuito de acá sigue siendo el viejo")
})

test("sin cambios: si no pudo preguntar, dice que no mandó nada Y que no pudo confirmar", async (t) => {
  for (const respuesta of [{ status: 500, cuerpo: {} }, { lanza: new Error("x") }, { status: 200, cuerpo: { esquema: 1, id: OTRO_ID } }]) {
    const { gestor, dirDatos } = armar(t, { respuestas: [respuesta] })
    anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
    const texto = await gestor.guardar()
    assert.match(texto, /no mandé nada\. Pero NO pude confirmar cómo está en la cuenta/)
    assert.ok(!/ya está guardado/.test(texto))
  }
})

test("sin cambios: si la cuenta tiene la misma versión con OTRO circuito, o una versión más vieja, no dice «ya está»", async (t) => {
  for (const extra of [{ irJson: IR_CAMBIADO }, { version: 1 }]) {
    const { gestor, dirDatos } = armar(t, { respuestas: [leido(extra)] })
    anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
    const texto = await gestor.guardar()
    assert.match(texto, /no coincide con lo que hay en la cuenta\. No guardé nada/)
  }
})

test("auditoría 11: el nombre cambiado desde la web se toma al confirmar y al listar", async (t) => {
  const alConfirmar = armar(t, { respuestas: [leido({ nombre: "Semáforo peatonal" })] })
  anotar(alConfirmar.dirDatos, { guardado: guardadoEn() })
  assert.match(await alConfirmar.gestor.guardar(), /^«Semáforo peatonal» ya está guardado/)
  assert.equal(leerAnotado(alConfirmar.dirDatos).guardado.nombre, "Semáforo peatonal")

  const alListar = armar(t, { respuestas: [{ status: 200, cuerpo: { proyectos: [{ ...ITEM, nombre: "Semáforo peatonal" }], tope: 30 } }] })
  anotar(alListar.dirDatos, { guardado: guardadoEn() })
  await alListar.gestor.listar()
  assert.deepEqual(leerAnotado(alListar.dirDatos).guardado, guardadoEn(undefined, { nombre: "Semáforo peatonal" }))
})

test("auditoría 4: un guardado que entró y cuya respuesta se perdió NO se muestra como conflicto al reintentar", async (t) => {
  const corte = { lanza: Object.assign(new Error("tardó"), { name: "TimeoutError" }) }
  const yaEntro = { status: 409, cuerpo: { error: "conflicto", version: 3, actualizado: FECHA + 1, etiquetaCompu: "NOTEBOOK" } }
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [corte, yaEntro, leido({ version: 3, irJson: IR_CAMBIADO })] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })

  assert.match(await gestor.guardar(), /^No pude guardar los cambios de «Semáforo».*No doy nada por guardado\.$/)
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos))

  const segundo = await gestor.guardar()
  assert.equal(segundo, "Guardé los cambios de «Semáforo» en la cuenta; un intento anterior ya los había guardado: los volví a leer de la cuenta y son estos mismos.")
  assert.ok(!/pisar|comoNuevo|NO guardé/.test(segundo))
  assert.deepEqual(pedidos.map((p) => p.ruta), [`PUT /proyectos/${ID}`, `PUT /proyectos/${ID}`, `GET /proyectos/${ID}`])
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos, { version: 3, huella: huellaDe(IR_CAMBIADO) }))
})

test("auditoría 4: si la versión siguiente es de OTRA compu, sigue siendo un conflicto y se muestra", async (t) => {
  const otra = { status: 409, cuerpo: { error: "conflicto", version: 3, actualizado: FECHA + 1, etiquetaCompu: "PC-DE-CASA" } }
  const { gestor, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [otra, leido({ version: 3, irJson: `${IR_CAMBIADO} `, actualizado: FECHA + 1, etiquetaCompu: "PC-DE-CASA" })] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.guardar()
  assert.match(texto, /^NO guardé nada: en la cuenta hay una versión de «Semáforo» más nueva/)
  assert.match(texto, /la compu «PC-DE-CASA»/)
})

test("auditoría 4: si no se pudo releer, no dice ni «guardé» ni «conflicto»", async (t) => {
  const quizas = { status: 409, cuerpo: { error: "conflicto", version: 3, actualizado: FECHA, etiquetaCompu: "NOTEBOOK" } }
  const { gestor, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [quizas, { status: 500, cuerpo: {} }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.guardar()
  assert.match(texto, /^NO SÉ si los cambios de «Semáforo» quedaron guardados/)
  assert.ok(!/pisar/.test(texto))
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos))
})

test("obligación 11: un conflicto con una versión MENOR o igual que la anotada no es «hay una más nueva» y no deja pisar", async (t) => {
  for (const version of [1, 2]) {
    const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [{ status: 409, cuerpo: { error: "conflicto", version, actualizado: FECHA, etiquetaCompu: "X" } }] })
    anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
    const texto = await gestor.guardar()
    assert.match(texto, /^No guardé nada: lo que esta carpeta tiene anotado sobre «Semáforo» no coincide/, `versión ${version}`)
    assert.ok(!/más nueva|pisar en true/.test(texto), texto)
    assert.match(await gestor.guardar({ pisar: true }), /^No pisé nada/)
    assert.equal(pedidos.length, 1)
  }
})

test("auditoría 5: el reintento de un crear que ya está en la papelera no ofrece duplicarlo y conserva el apunte", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }] })
  anotar(dirDatos, { pendiente: pendienteDe() })
  const texto = await gestor.guardar({ nombre: "Semáforo" })
  assert.match(texto, /^Un intento anterior ya había creado «Semáforo» en la cuenta, y ahora está en la papelera/)
  assert.ok(!/proyecto distinto|otro contenido/.test(texto))
  assert.equal(pedidos[0].ruta, `PUT /proyectos/${ID}`)
  assert.deepEqual(leerAnotado(dirDatos).pendiente, pendienteDe(), "si se tira, el próximo intento crea otro y al restaurar quedan dos")
})

test("auditoría 9: mandar a la papelera NO desata la carpeta; restaurar desde la web y guardar va al mismo proyecto", async (t) => {
  const { gestor, pedidos, dirDatos, estado } = armar(t, { respuestas: [{ status: 200, cuerpo: { enPapelera: true, purgarEn: FECHA + 30 } }, { status: 200, cuerpo: { version: 3 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.papelera()
  assert.match(texto, /^El proyecto quedó en la papelera de la cuenta\. NO está borrado/)
  assert.match(texto, /esta carpeta sigue siendo ese mismo proyecto/)
  assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos))

  // El docente lo restaura desde la web, cambia algo y guarda: tiene que ir al MISMO id.
  estado.circuito = CAMBIADO
  assert.match(await gestor.guardar(), /^Guardé los cambios de «Semáforo»/)
  assert.equal(pedidos[1].ruta, `PUT /proyectos/${ID}`)
  assert.equal(pedidos[1].json.versionAnterior, 2)
})

test("auditoría 10: un crear a medias con OTRO circuito no se tira: se averigua si quedó, y si quedó se adopta", async (t) => {
  // El crear de IR entró pero la respuesta se perdió; después el docente cambió el circuito.
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [leido({ version: 1 }), { status: 200, cuerpo: { version: 2 } }] })
  anotar(dirDatos, { pendiente: pendienteDe() })
  const texto = await gestor.guardar({ nombre: "Semáforo" })
  assert.match(texto, /^Guardé los cambios de «Semáforo»/)
  assert.deepEqual(pedidos.map((p) => p.ruta), [`GET /proyectos/${ID}`, `PUT /proyectos/${ID}`], "lee el pendiente y guarda encima de ése: no crea otro")
  assert.equal(pedidos[1].json.versionAnterior, 1)
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos, { version: 2, huella: huellaDe(IR_CAMBIADO) }) })
})

test("auditoría 10: si el crear a medias no quedó en la cuenta, el apunte se tira y se crea uno nuevo", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { status: 200, cuerpo: { version: 1 } }] })
  anotar(dirDatos, { pendiente: pendienteDe() })
  assert.match(await gestor.guardar({ nombre: "Semáforo" }), /^Guardé el proyecto «Semáforo»/)
  assert.equal(pedidos[0].ruta, `GET /proyectos/${ID}`)
  assert.notEqual(pedidos[1].ruta, `PUT /proyectos/${ID}`, "el id del pendiente no se vuelve a mandar")
  assert.equal(leerAnotado(dirDatos).pendiente, undefined)
})

test("auditoría 10: si no se pudo saber cómo terminó el crear a medias, no se guarda nada y el apunte queda", async (t) => {
  for (const respuesta of [{ status: 500, cuerpo: {} }, { status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, leido({ irJson: '{"schemaVersion":"1.0.0","otro":true}' })]) {
    const { gestor, pedidos, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [respuesta] })
    anotar(dirDatos, { pendiente: pendienteDe() })
    const texto = await gestor.guardar({ nombre: "Semáforo" })
    assert.match(texto, /No guardé nada/)
    assert.equal(pedidos.length, 1)
    assert.equal(pedidos[0].ruta, `GET /proyectos/${ID}`)
    assert.deepEqual(leerAnotado(dirDatos).pendiente, pendienteDe())
  }
})

test("obligación 13: un crear pendiente VIEJO no se reintenta sobre su id, aunque sea el mismo circuito y el mismo nombre", async (t) => {
  // Justo en el límite todavía vale; un milisegundo después, no.
  const enElLimite = armar(t, { respuestas: [{ status: 200, cuerpo: { version: 1 } }] })
  anotar(enElLimite.dirDatos, { pendiente: pendienteDe({ creado: AHORA - VIDA_DEL_PENDIENTE_MS }) })
  await enElLimite.gestor.guardar({ nombre: "Semáforo" })
  assert.deepEqual(enElLimite.pedidos.map((p) => p.ruta), [`PUT /proyectos/${ID}`])

  // Viejo: el docente pudo haberlo borrado definitivamente desde la web. Sólo se lee.
  const viejo = armar(t, { respuestas: [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { status: 200, cuerpo: { version: 1 } }] })
  anotar(viejo.dirDatos, { pendiente: pendienteDe({ creado: AHORA - VIDA_DEL_PENDIENTE_MS - 1 }) })
  assert.match(await viejo.gestor.guardar({ nombre: "Semáforo" }), /^Guardé el proyecto «Semáforo»/)
  assert.equal(viejo.pedidos[0].ruta, `GET /proyectos/${ID}`)
  assert.notEqual(viejo.pedidos[1].ruta, `PUT /proyectos/${ID}`, "un proyecto borrado no reaparece con su id")

  // Un apunte con fecha en el futuro (reloj cambiado) tampoco se reintenta a ciegas.
  const futuro = armar(t, { respuestas: [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { status: 200, cuerpo: { version: 1 } }] })
  anotar(futuro.dirDatos, { pendiente: pendienteDe({ creado: AHORA + 1 }) })
  await futuro.gestor.guardar({ nombre: "Semáforo" })
  assert.equal(futuro.pedidos[0].ruta, `GET /proyectos/${ID}`)
})

test("auditoría 8: la lista dice si en la cuenta hay una versión más nueva, y si el de la carpeta no figura", async (t) => {
  const masNueva = armar(t, { respuestas: [{ status: 200, cuerpo: { proyectos: [{ ...ITEM, version: 5 }], tope: 30 } }] })
  anotar(masNueva.dirDatos, { guardado: guardadoEn() })
  const a = await masNueva.gestor.listar()
  assert.match(a, /1\. Semáforo — es el de esta carpeta, pero EN LA CUENTA HAY UNA VERSIÓN MÁS NUEVA/)
  assert.ok(!a.includes("es el que está abierto"))

  const noFigura = armar(t, { respuestas: [{ status: 200, cuerpo: { proyectos: [{ ...ITEM, id: OTRO_ID, nombre: "Alarma" }], tope: 30 } }] })
  anotar(noFigura.dirDatos, { guardado: guardadoEn() })
  const b = await noFigura.gestor.listar()
  assert.match(b, /El proyecto de esta carpeta \(«Semáforo»\) NO figura en la lista: está en la papelera de la cuenta, o lo borraron del todo/)

  const vacia = armar(t, { respuestas: [{ status: 200, cuerpo: { proyectos: [], tope: 30 } }] })
  anotar(vacia.dirDatos, { guardado: guardadoEn() })
  assert.match(await vacia.gestor.listar(), /está vacío.*NO figura en la lista/s)

  const masVieja = armar(t, { respuestas: [{ status: 200, cuerpo: { proyectos: [{ ...ITEM, version: 1 }], tope: 30 } }] })
  anotar(masVieja.dirDatos, { guardado: guardadoEn() })
  assert.match(await masVieja.gestor.listar(), /lo anotado acá no coincide con la cuenta/)
})

test("auditoría 10: un crear a medias del mismo circuito pero con OTRO nombre tampoco se reintenta sobre su id", async (t) => {
  // HISTORIA. Este caso se escapó a la primera tanda de tests de los arreglos: la
  // mutación «no comparar el nombre» sobrevivía, porque todos los casos de «otro
  // pendiente» cambiaban también el circuito.
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { status: 200, cuerpo: { version: 1 } }] })
  anotar(dirDatos, { pendiente: pendienteDe() })
  assert.match(await gestor.guardar({ nombre: "Otro nombre" }), /^Guardé el proyecto «Otro nombre»/)
  assert.equal(pedidos[0].ruta, `GET /proyectos/${ID}`)
  assert.notEqual(pedidos[1].ruta, `PUT /proyectos/${ID}`)
  assert.equal(pedidos[1].json.nombre, "Otro nombre")
})

// ── abrir un proyecto guardado ──────────────────────────────────────────────
//
// Lo que se mira acá son CUATRO cosas: qué se dice, qué pedidos salieron, qué se le
// pidió al motor (y con qué anotado en la carpeta en ese instante) y qué quedó
// anotado al final.

const IR_DE_LA_CUENTA = '{ "schemaVersion":"1.0.0", "id":"otro", "placa":"esp32-devkit-v1", "revision":9 }'
const EN_DISCO = `${IR_DE_LA_CUENTA} /*revision local*/`
const leidoParaAbrir = (extra = {}) => leido({ id: OTRO_ID, nombre: "Alarma", irJson: IR_DE_LA_CUENTA, version: 5, ...extra })

test("abrir: en modo aula, sin id válido o sin saber cuál, no sale ningún pedido ni se toca el circuito", async (t) => {
  const aula = armar(t, { modo: "aula" })
  assert.match(await aula.gestor.abrir({ id: OTRO_ID }), /modo aula/)
  const malId = armar(t)
  assert.match(await malId.gestor.abrir({ id: "../memoria" }), /no es válido/)
  const sinId = armar(t)
  assert.match(await sinId.gestor.abrir(), /no sé a cuál te referís/)
  for (const c of [aula, malId, sinId]) {
    assert.deepEqual(c.pedidos, [])
    assert.deepEqual(c.estado.reemplazos, [])
  }
})

test("abrir: con el proyecto de la carpeta ilegible no se pide nada ni se reemplaza", async (t) => {
  const { gestor, pedidos, estado } = armar(t, { circuito: { estado: "ilegible" } })
  assert.match(await gestor.abrir({ id: OTRO_ID }), /no lo reemplazo/)
  assert.deepEqual(pedidos, [])
  assert.deepEqual(estado.reemplazos, [])
})

test("abrir: si el proyecto no existe, está en la papelera o no se pudo traer, el circuito no se toca y lo anotado queda", async (t) => {
  const casos = [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, /ya no existe en la cuenta/],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, /está en la papelera/],
    [{ status: 500, cuerpo: "boom" }, /No pude traer ese proyecto/],
  ]
  for (const [respuesta, dice] of casos) {
    const { gestor, pedidos, dirDatos, estado } = armar(t, { respuestas: [respuesta] })
    anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
    const texto = await gestor.abrir({ id: OTRO_ID, confirmar: true })
    assert.match(texto, dice)
    assert.match(texto, /sigue como estaba/)
    assert.deepEqual(pedidos.map((x) => x.ruta), [`GET /proyectos/${OTRO_ID}`])
    assert.deepEqual(estado.reemplazos, [])
    assert.deepEqual(estado.respaldos, [])
    assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos) })
  }
})

test("abrir sobre una carpeta guardada y sin cambios: copia, borra lo anotado, reemplaza y recién ahí anota el proyecto nuevo", async (t) => {
  const { gestor, pedidos, dirDatos, estado } = armar(t, { respuestas: [leidoParaAbrir()] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.abrir({ id: OTRO_ID })
  assert.match(texto, /^Abrí «Alarma» en esta carpeta/)
  assert.match(texto, /<fecha 1764590000000>/)
  assert.match(texto, /la compu «NOTEBOOK»/)
  assert.match(texto, /copia de seguridad en esta compu: \/copias\/copia-1\.json/)
  assert.deepEqual(pedidos.map((x) => x.ruta), [`GET /proyectos/${OTRO_ID}`])
  assert.deepEqual(estado.respaldos, [IR], "la copia es del circuito que había, no del que llega")
  // En el instante de reemplazar: la copia ya estaba hecha y la carpeta NO tenía nada anotado.
  assert.deepEqual(estado.reemplazos, [{ irJson: IR_DE_LA_CUENTA, anotadoEnEseMomento: { estado: "ok" }, respaldosHastaAhi: 1 }])
  assert.deepEqual(leerAnotado(dirDatos), {
    estado: "ok",
    guardado: { base: API, cuenta: CUENTA, proyectoId: OTRO_ID, version: 5, nombre: "Alarma", huella: huellaDe(EN_DISCO), huellaEnCuenta: huellaDe(IR_DE_LA_CUENTA) },
  })
})

test("abrir: sin proyecto en la carpeta, o con uno vacío, abre sin avisar y sin copia", async (t) => {
  for (const circuito of [{ estado: "sin-proyecto" }, { estado: "ok", irJson: IR, resumen: "", vacio: true }]) {
    const { gestor, estado, dirDatos } = armar(t, { respuestas: [leidoParaAbrir()], circuito })
    const texto = await gestor.abrir({ id: OTRO_ID })
    assert.match(texto, /^Abrí «Alarma»/)
    assert.doesNotMatch(texto, /copia de seguridad/)
    assert.deepEqual(estado.respaldos, [])
    assert.equal(estado.reemplazos.length, 1)
    assert.equal(leerAnotado(dirDatos).guardado.proyectoId, OTRO_ID)
  }
})

test("abrir con cambios sin guardar: la primera llamada no abre nada, aunque venga con confirmar", async (t) => {
  // Tres maneras de «no está guardado»: nunca se guardó, cambió desde el guardado, quedó un crear a medias.
  const casos = [
    [{}, /NO está guardado en la cuenta/],
    [{ guardado: guardadoEn(null, { huella: huellaDe(IR_CAMBIADO) }) }, /tiene cambios que NO están guardados en la cuenta \(desde la última vez que se guardó como «Semáforo»\)/],
    [{ guardado: guardadoEn(null), pendiente: pendienteDe({ proyectoId: OTRO_ID }) }, /quedó a medias un guardado/],
  ]
  for (const [anotado, dice] of casos) {
    const { gestor, dirDatos, estado } = armar(t, { respuestas: [leidoParaAbrir()] })
    anotar(dirDatos, anotado)
    const antes = leerAnotado(dirDatos)
    const texto = await gestor.abrir({ id: OTRO_ID, confirmar: true })
    assert.match(texto, /^NO abrí nada/)
    assert.match(texto, dice)
    assert.match(texto, /confirmar en true/)
    assert.match(texto, /NO en la cuenta/)
    assert.match(texto, /Abrir «Alarma» \(guardado el <fecha 1764590000000> desde la compu «NOTEBOOK»\)/)
    assert.deepEqual(estado.reemplazos, [])
    assert.deepEqual(estado.respaldos, [])
    assert.deepEqual(leerAnotado(dirDatos), antes)
  }
})

test("abrir con cambios sin guardar: la segunda llamada con confirmar abre, con copia de lo que había", async (t) => {
  const { gestor, dirDatos, estado } = armar(t, { respuestas: [leidoParaAbrir(), leidoParaAbrir()] })
  assert.match(await gestor.abrir({ id: OTRO_ID }), /^NO abrí nada/)
  const texto = await gestor.abrir({ id: OTRO_ID, confirmar: true })
  assert.match(texto, /^Abrí «Alarma»/)
  assert.deepEqual(estado.respaldos, [IR])
  assert.equal(leerAnotado(dirDatos).guardado.proyectoId, OTRO_ID)
})

test("abrir: confirmar no vale si cambió el circuito de la carpeta, la versión de la cuenta o el proyecto pedido", async (t) => {
  const cambios = {
    "cambió el circuito": (c) => { c.estado.circuito = { estado: "ok", irJson: IR_CAMBIADO, resumen: RESUMEN, vacio: false } },
    "cambió la versión de la cuenta": () => {},
    "es otro proyecto": () => {},
  }
  const segundas = {
    "cambió el circuito": [leidoParaAbrir(), OTRO_ID],
    "cambió la versión de la cuenta": [leidoParaAbrir({ version: 6 }), OTRO_ID],
    // Misma versión que lo avisado, a propósito: si no, lo ataja la versión y esto no prueba nada.
    "es otro proyecto": [leido({ irJson: IR_DE_LA_CUENTA, version: 5 }), ID],
  }
  for (const caso of Object.keys(cambios)) {
    const [segunda, id] = segundas[caso]
    const c = armar(t, { respuestas: [leidoParaAbrir(), segunda, segunda] })
    assert.match(await c.gestor.abrir({ id: OTRO_ID }), /^NO abrí nada/, caso)
    cambios[caso](c)
    assert.match(await c.gestor.abrir({ id, confirmar: true }), /^NO abrí nada/, caso)
    assert.deepEqual(c.estado.reemplazos, [], caso)
    // Y lo que se avisó recién pasa a ser lo que vale: ahora sí.
    assert.match(await c.gestor.abrir({ id, confirmar: true }), /^Abrí «/, caso)
  }
})

test("abrir con cambios sin guardar: repetir la llamada SIN confirmar no abre nunca", async (t) => {
  const { gestor, estado } = armar(t, { respuestas: [leidoParaAbrir(), leidoParaAbrir(), leidoParaAbrir()] })
  for (let i = 0; i < 3; i++) assert.match(await gestor.abrir({ id: OTRO_ID }), /^NO abrí nada/)
  assert.deepEqual(estado.reemplazos, [])
})

test("abrir: «ya es lo que está abierto» sólo se dice del MISMO proyecto y la MISMA versión, aunque el circuito sea idéntico", async (t) => {
  // Otro proyecto con el mismo texto y el mismo número de versión (pasa con «guardar como nuevo»).
  const otro = armar(t, { respuestas: [leido({ id: OTRO_ID, nombre: "Copia" })] })
  anotar(otro.dirDatos, { guardado: guardadoEn(null) })
  assert.match(await otro.gestor.abrir({ id: OTRO_ID }), /^Abrí «Copia»/)
  assert.equal(leerAnotado(otro.dirDatos).guardado.proyectoId, OTRO_ID)
  // El mismo proyecto con el mismo texto y una versión más: hay que anotar la versión nueva.
  const masUna = armar(t, { respuestas: [leido({ version: 3 })] })
  anotar(masUna.dirDatos, { guardado: guardadoEn(null) })
  assert.match(await masUna.gestor.abrir(), /^Abrí «Semáforo»/)
  assert.equal(leerAnotado(masUna.dirDatos).guardado.version, 3)
})

test("abrir: confirmar vale una sola vez", async (t) => {
  const { gestor, estado } = armar(t, { respuestas: [leidoParaAbrir(), leidoParaAbrir(), leidoParaAbrir()] })
  estado.reemplazar = () => ({ estado: "rechazado", motivo: "Está hecho con una versión más nueva de Tecnia Bot." })
  await gestor.abrir({ id: OTRO_ID })
  assert.match(await gestor.abrir({ id: OTRO_ID, confirmar: true }), /^No abrí «Alarma»/)
  assert.match(await gestor.abrir({ id: OTRO_ID, confirmar: true }), /^NO abrí nada/)
  assert.equal(estado.reemplazos.length, 1)
})

test("abrir: sin copia de seguridad no se reemplaza, y lo anotado queda", async (t) => {
  const { gestor, dirDatos, estado } = armar(t, { respuestas: [leidoParaAbrir()] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  estado.respaldar = () => ({ estado: "no-pude" })
  assert.match(await gestor.abrir({ id: OTRO_ID }), /sin copia no lo reemplazo/)
  assert.deepEqual(estado.reemplazos, [])
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos) })
})

test("abrir: si el motor lo rechaza, dice por qué y la carpeta vuelve a quedar atada a lo de antes, también lo de otra cuenta", async (t) => {
  for (const guardado of [guardadoEn(null), guardadoEn(null, { cuenta: OTRA_CUENTA })]) {
    const { gestor, dirDatos, estado } = armar(t, { respuestas: [leidoParaAbrir(), leidoParaAbrir()] })
    anotar(dirDatos, { guardado })
    estado.reemplazar = () => ({ estado: "rechazado", motivo: "Está hecho con una versión más nueva de Tecnia Bot." })
    await gestor.abrir({ id: OTRO_ID })
    const texto = await gestor.abrir({ id: OTRO_ID, confirmar: true })
    assert.match(texto, /^No abrí «Alarma»: Está hecho con una versión más nueva de Tecnia Bot\. El circuito de esta carpeta sigue como estaba\.$/)
    assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado })
  }
})

test("abrir: si el reemplazo falla sin decir cómo terminó, no dice «abrí» y la carpeta queda SIN atar", async (t) => {
  const { gestor, dirDatos, estado } = armar(t, { respuestas: [leidoParaAbrir()] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  estado.reemplazar = () => {
    throw new Error("se cortó")
  }
  const texto = await gestor.abrir({ id: OTRO_ID })
  assert.match(texto, /^NO SÉ si «Alarma» quedó abierto/)
  assert.match(texto, /copia-1\.json/)
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok" })
})

test("abrir: si reemplazó pero no pudo releer el disco, o no pudo anotar, lo dice y no queda atada a medias", async (t) => {
  const sinLeer = armar(t, { respuestas: [leidoParaAbrir()] })
  anotar(sinLeer.dirDatos, { guardado: guardadoEn(null) })
  sinLeer.estado.reemplazar = () => ({ estado: "ok", irJson: null })
  const texto = await sinLeer.gestor.abrir({ id: OTRO_ID })
  assert.match(texto, /^Abrí «Alarma»/)
  assert.match(texto, /PERO no pude anotar/)
  assert.deepEqual(leerAnotado(sinLeer.dirDatos), { estado: "ok" })

  const sinAnotar = armar(t, { respuestas: [leidoParaAbrir()], circuito: { estado: "sin-proyecto" } })
  sinAnotar.estado.reemplazar = () => {
    // Algo ocupa el lugar del archivo de lo anotado: no se va a poder escribir.
    mkdirSync(rutaDeLoAnotado(sinAnotar.dirDatos))
    return { estado: "ok", irJson: EN_DISCO }
  }
  assert.match(await sinAnotar.gestor.abrir({ id: OTRO_ID }), /PERO no pude anotar/)
})

test("abrir sin id trae la versión de la cuenta del proyecto de esta carpeta; y si ya es igual, lo confirma sin tocar nada", async (t) => {
  const masNueva = armar(t, { respuestas: [leido({ irJson: IR_DE_LA_CUENTA, version: 3 })] })
  anotar(masNueva.dirDatos, { guardado: guardadoEn(null) })
  assert.match(await masNueva.gestor.abrir(), /^Abrí «Semáforo»/)
  assert.deepEqual(masNueva.pedidos.map((x) => x.ruta), [`GET /proyectos/${ID}`])
  assert.equal(leerAnotado(masNueva.dirDatos).guardado.version, 3)

  const igual = armar(t, { respuestas: [leido()] })
  anotar(igual.dirDatos, { guardado: guardadoEn(null) })
  const texto = await igual.gestor.abrir()
  assert.match(texto, /ya es lo que está abierto en esta carpeta/)
  assert.deepEqual(igual.estado.reemplazos, [])
  assert.deepEqual(igual.estado.respaldos, [])

  // Misma versión pero OTRO texto en la cuenta: no es «igual», se abre.
  const otroTexto = armar(t, { respuestas: [leido({ irJson: IR_DE_LA_CUENTA })] })
  anotar(otroTexto.dirDatos, { guardado: guardadoEn(null) })
  assert.match(await otroTexto.gestor.abrir(), /^Abrí «Semáforo»/)
})

test("dos compus: después de abrir, «guardar» sin cambios confirma contra la cuenta, y con cambios guarda sobre la versión abierta", async (t) => {
  const { gestor, pedidos, dirDatos, estado } = armar(t, {
    respuestas: [leidoParaAbrir(), leidoParaAbrir(), leidoParaAbrir({ irJson: IR_CAMBIADO }), { status: 200, cuerpo: { version: 6, actualizado: FECHA } }],
  })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  await gestor.abrir({ id: OTRO_ID })
  // Sin cambios: el texto de la carpeta NO es el de la cuenta (otra revisión) y aun así es «igual».
  assert.match(await gestor.guardar(), /«Alarma» ya está guardado en la cuenta y es igual/)
  // Si en la cuenta, con la misma versión, hubiera otro texto, no es «igual».
  assert.match(await gestor.guardar(), /no coincide con lo que hay en la cuenta/)
  // Con cambios: va al proyecto abierto, sobre su versión.
  estado.circuito = { estado: "ok", irJson: IR_CAMBIADO, resumen: RESUMEN, vacio: false }
  assert.match(await gestor.guardar(), /^Guardé los cambios de «Alarma»/)
  const put = pedidos.at(-1)
  assert.equal(put.ruta, `PUT /proyectos/${OTRO_ID}`)
  assert.equal(put.json.versionAnterior, 5)
  // Lo que hay en la cuenta ahora ES el texto de la carpeta: la segunda huella se va.
  assert.deepEqual(leerAnotado(dirDatos), {
    estado: "ok",
    guardado: { base: API, cuenta: CUENTA, proyectoId: OTRO_ID, version: 6, nombre: "Alarma", huella: huellaDe(IR_CAMBIADO) },
  })
})

test("anotado: una segunda huella que no es una huella hace ilegible el archivo", (t) => {
  const { dirDatos } = armar(t)
  writeFileSync(rutaDeLoAnotado(dirDatos), JSON.stringify({ esquema: 1, guardado: { ...guardadoEn(null), huellaEnCuenta: "abc" } }))
  assert.equal(leerAnotado(dirDatos).estado, "ilegible")
  assert.equal(anotar(dirDatos, { guardado: { ...guardadoEn(null), huellaEnCuenta: 7 } }).estado, "no-pude-anotar")
})

// ── agregado 5 del contrato: el 410 dice si todavía se puede recuperar ──────
//
// POR QUÉ EXISTE. Un proyecto que se está borrando del todo (`purgando`) contesta
// el mismo 410 `en-papelera` que uno que está en la papelera. Hasta el 3/12/2026 el
// gestor decía «se recupera desde la plataforma» ante cualquier 410, en siete
// lugares. Acá se recorren los siete con las tres respuestas posibles.

const PROMETE = /[Ss]e recupera desde|[Dd]espués de recuperarlo|se puede recuperar hasta/
const con410 = (extra) => ({ status: 410, cuerpo: { error: "en-papelera", ...extra } })

/** Los siete caminos del gestor que pueden recibir un 410. Cada uno devuelve lo que se le dice al docente. */
const CAMINOS_410 = {
  "guardar con cambios": async (t, r) => {
    const c = armar(t, { circuito: CAMBIADO, respuestas: [r] })
    anotar(c.dirDatos, { guardado: guardadoEn() })
    const texto = await c.gestor.guardar()
    assert.deepEqual(leerAnotado(c.dirDatos).guardado, guardadoEn(), "la carpeta sigue atada al proyecto")
    return texto
  },
  "guardar sin cambios": async (t, r) => {
    const c = armar(t, { respuestas: [r] })
    anotar(c.dirDatos, { guardado: guardadoEn() })
    return c.gestor.guardar()
  },
  "reintento de un crear": async (t, r) => {
    const c = armar(t, { respuestas: [r] })
    anotar(c.dirDatos, { pendiente: pendienteDe() })
    const texto = await c.gestor.guardar({ nombre: "Semáforo" })
    assert.equal(c.pedidos[0].ruta, `PUT /proyectos/${ID}`, "precondición: es el camino del reintento")
    return texto
  },
  "un crear a medias que ya no se reintenta": async (t, r) => {
    const c = armar(t, { circuito: CAMBIADO, respuestas: [r] })
    anotar(c.dirDatos, { pendiente: pendienteDe() })
    const texto = await c.gestor.guardar({ nombre: "Semáforo" })
    assert.deepEqual(c.pedidos.map((p) => p.ruta), [`GET /proyectos/${ID}`], "precondición: sólo lee el pendiente, no manda nada")
    return texto
  },
  renombrar: async (t, r) => {
    const c = armar(t, { respuestas: [r] })
    anotar(c.dirDatos, { guardado: guardadoEn() })
    return c.gestor.renombrar("Otro nombre")
  },
  abrir: async (t, r) => {
    const c = armar(t, { respuestas: [r] })
    anotar(c.dirDatos, { guardado: guardadoEn() })
    const texto = await c.gestor.abrir({ id: OTRO_ID, confirmar: true })
    assert.deepEqual(c.estado.reemplazos, [], "no tocó el circuito")
    return texto
  },
  "mandar a la papelera": async (t, r) => {
    const c = armar(t, { respuestas: [r] })
    anotar(c.dirDatos, { guardado: guardadoEn() })
    const texto = await c.gestor.papelera()
    assert.match(texto, /^No hice nada/)
    assert.ok(!/quedó en la papelera/.test(texto), "un 410 no es «lo mandé a la papelera»")
    return texto
  },
}

for (const [camino, recorrer] of Object.entries(CAMINOS_410)) {
  test(`410 en «${camino}»: sólo promete recuperar si la plataforma dijo que se puede`, async (t) => {
    const si = await recorrer(t, con410({ recuperable: true }))
    assert.match(si, /Se recupera desde la plataforma, en «Mis proyectos guardados»/)

    const no = await recorrer(t, con410({ recuperable: false }))
    assert.match(no, /se está borrando del todo de la cuenta y ya NO se puede recuperar/)
    assert.doesNotMatch(no, PROMETE)

    // Una plataforma anterior al agregado 5 no manda el campo. Tampoco se promete.
    for (const cuerpo of [{}, { recuperable: "true" }, { recuperable: null }]) {
      const noSe = await recorrer(t, con410(cuerpo))
      assert.match(noSe, /la plataforma no me dijo si todavía se puede recuperar/, JSON.stringify(cuerpo))
      assert.doesNotMatch(noSe, PROMETE, JSON.stringify(cuerpo))
    }
  })
}

// ── aviso temprano (agregado 3, obligación 17, D-25) ────────────────────────
//
// Es la única operación del gestor que nadie pidió: corre sola al empezar a
// trabajar. Por eso lo que se prueba es sobre todo lo que NO hace: no escribe en
// la cuenta, no toca la carpeta, y calla en vez de explicar.

/** Arma una carpeta atada al proyecto ID en la versión 2, y devuelve también el texto exacto de lo anotado. */
function atada(t, opciones) {
  const c = armar(t, opciones)
  anotar(c.dirDatos, { guardado: guardadoEn() })
  return { ...c, anotadoAntes: readFileSync(rutaDeLoAnotado(c.dirDatos), "utf8") }
}

test("aviso temprano: con una versión más nueva en la cuenta avisa cuándo y desde dónde, y sólo lee", async (t) => {
  const c = atada(t, { circuito: CAMBIADO, respuestas: [leido({ version: 3, etiquetaCompu: "PC-DE-CASA" })] })
  const texto = await c.gestor.avisoTemprano()
  assert.match(texto, /^En la cuenta de Tecnia Lab hay una versión de «Semáforo» MÁS NUEVA que la de esta carpeta/)
  assert.ok(texto.includes(`se guardó el <fecha ${FECHA}> desde la compu «PC-DE-CASA»`), texto)
  assert.match(texto, /No traje nada ni cambié nada/)
  assert.match(texto, /usá la acción 'abrir'/)
  assert.deepEqual(c.pedidos.map((p) => p.ruta), [`GET /proyectos/${ID}`], "un solo pedido, y de lectura")
  assert.equal(readFileSync(rutaDeLoAnotado(c.dirDatos), "utf8"), c.anotadoAntes, "lo anotado en la carpeta no cambió ni un carácter")
  assert.deepEqual(c.estado.reemplazos, [])
  assert.deepEqual(c.estado.respaldos, [])
})

test("aviso temprano: si la cuenta tiene la misma versión o una anterior, no dice nada y no anota nada", async (t) => {
  // Con otro nombre en la cuenta: `guardar` lo pondría al día en lo anotado. Esto no.
  for (const version of [2, 1]) {
    const c = atada(t, { respuestas: [leido({ version, nombre: "Renombrado en la web" })] })
    assert.equal(await c.gestor.avisoTemprano(), "", `versión ${version}`)
    assert.equal(c.pedidos.length, 1)
    assert.equal(readFileSync(rutaDeLoAnotado(c.dirDatos), "utf8"), c.anotadoAntes)
  }
})

test("aviso temprano: ante cualquier cosa que no sea un proyecto leído, calla y no toca la carpeta", async (t) => {
  const respuestas = [
    { status: 404, cuerpo: { error: "sin-proyecto" } },
    { status: 410, cuerpo: { error: "en-papelera", recuperable: true } },
    { status: 401, cuerpo: { error: "sesion-invalida" } },
    { status: 429, cuerpo: { error: "demasiados-pedidos" } },
    { status: 500, cuerpo: "boom" },
    { lanza: new Error("sin red") },
  ]
  for (const respuesta of respuestas) {
    const c = atada(t, { respuestas: [respuesta] })
    assert.equal(await c.gestor.avisoTemprano(), "", JSON.stringify(respuesta))
    assert.equal(readFileSync(rutaDeLoAnotado(c.dirDatos), "utf8"), c.anotadoAntes, "ni siquiera olvida un proyecto que ya no existe: eso lo hace guardar, a pedido")
  }
})

test("aviso temprano: en modo aula, sin cuenta, o con la carpeta sin atar o atada a otra cuenta, no manda ningún pedido", async (t) => {
  // En cada caso la plataforma contestaría «hay una más nueva»: si el pedido saliera, habría aviso.
  const nueva = leido({ version: 9 })
  const aula = atada(t, { modo: "aula", respuestas: [nueva] })
  const sinCuenta = atada(t, { sesion: false, respuestas: [nueva] })
  const sinAtar = armar(t, { respuestas: [nueva] })
  const otraCuenta = armar(t, { respuestas: [nueva] })
  anotar(otraCuenta.dirDatos, { guardado: guardadoEn(otraCuenta.dirDatos, { cuenta: "huella-de-otra-cuenta" }) })
  const soloPendiente = armar(t, { respuestas: [nueva] })
  anotar(soloPendiente.dirDatos, { pendiente: pendienteDe() })
  for (const [nombre, c] of Object.entries({ aula, sinCuenta, sinAtar, otraCuenta, soloPendiente })) {
    assert.equal(await c.gestor.avisoTemprano(), "", nombre)
    assert.deepEqual(c.pedidos, [], `${nombre}: no sale nada a la red`)
  }
})

test("aviso temprano: con lo anotado ilegible calla, en vez de explicar algo que nadie preguntó", async (t) => {
  const c = armar(t, { respuestas: [leido({ version: 9 })] })
  writeFileSync(rutaDeLoAnotado(c.dirDatos), "{ esto no")
  assert.equal(await c.gestor.avisoTemprano(), "")
  assert.deepEqual(c.pedidos, [])
})

// ── agregado 6 del contrato (borrador): la plataforma está ocupada ──────────

test("plataforma ocupada: lo dice, invita a repetir, no reintenta sola y no afirma que no se guardó", async (t) => {
  const OCUPADA = { status: 503, cuerpo: { error: "ocupado" } }
  const caminos = {
    "guardar con cambios": (c) => c.gestor.guardar(),
    renombrar: (c) => c.gestor.renombrar("Otro nombre"),
    papelera: (c) => c.gestor.papelera(),
    listar: (c) => c.gestor.listar(),
    abrir: (c) => c.gestor.abrir({ id: OTRO_ID }),
  }
  for (const [camino, hacer] of Object.entries(caminos)) {
    // Dos respuestas preparadas: si el gestor reintentara solo, consumiría la segunda.
    const c = armar(t, { circuito: CAMBIADO, respuestas: [OCUPADA, OCUPADA] })
    anotar(c.dirDatos, { guardado: guardadoEn() })
    const texto = await hacer(c)
    assert.match(texto, /la plataforma está ocupada en este momento; se puede repetir el pedido en un rato/, camino)
    assert.equal(c.pedidos.length, 1, `${camino}: un solo pedido, sin reintento automático`)
    assert.doesNotMatch(texto, /no se guardó nada|no se escribió/i, `${camino}: eso no está medido en uno de los dos casos`)
    assert.doesNotMatch(texto, /^(Guardé|Abrí|El proyecto ahora|El proyecto quedó)/, camino)
    assert.deepEqual(leerAnotado(c.dirDatos).guardado, guardadoEn(), `${camino}: lo anotado no cambia`)
  }
})

// ── historial: versiones y volver (agregado 7, cerrado el 4/12/2026) ─────────
//
// Contra un `fetch` falso: el historial no está publicado al escribir esto. Lo que se
// prueba es lo que el bot hace con cada respuesta, y que volver tenga los cuidados de
// abrir (obligación 25) más el guardado sobre la versión actual (obligación 22).

const IR_VIEJO = '{ "schemaVersion":"1.0.0", "id":"activo", "placa":"esp32-devkit-v1", "revision":1 }'
// El motor de verdad escribe un JSON válido con OTRA revisión. El reemplazo de mentira
// de `armar` le pega un comentario, que no es JSON: sirve para abrir, pero un guardado
// posterior lo rechaza antes de mandarlo (con razón). Volver guarda después de abrir,
// así que acá el reemplazo imita al motor. Lo encontró la primera corrida: tres rojos
// que eran de la prueba, no del código.
const VIEJO_EN_DISCO = IR_VIEJO.replace('"revision":1', '"revision":10')
function comoMotor(c) {
  c.estado.reemplazar = (irJson) => {
    const enDisco = irJson.replace('"revision":1', '"revision":10')
    c.estado.circuito = { estado: "ok", irJson: enDisco, resumen: RESUMEN, vacio: false }
    return { estado: "ok", irJson: enDisco }
  }
  return c
}
const versionesResp = (versiones) => ({ status: 200, cuerpo: { versiones, tope: 10 } })
const versionLeida = (extra = {}) => ({ status: 200, cuerpo: { esquema: 1, id: ID, version: 3, irJson: IR_VIEJO, irEsquema: "1.0.0", resumen: "Placa: ESP32 DevKit.\nPiezas (0).", actualizado: FECHA - 100, etiquetaCompu: "PC-DE-CASA", ...extra } })
/** La versión actual del proyecto ID en la cuenta: la 5, con el mismo circuito que la carpeta. */
const actual = (extra = {}) => leido({ version: 5, ...extra })
/** Una carpeta atada a ID en la versión 5 y sin cambios. */
const guardadaEn5 = (dirDatos) => anotar(dirDatos, { guardado: guardadoEn(dirDatos, { version: 5 }) })

test("versiones: en modo aula, sin id válido o sin saber cuál, no sale ningún pedido", async (t) => {
  const aula = armar(t, { modo: "aula" })
  assert.match(await aula.gestor.versiones(ID), /modo aula/)
  const malId = armar(t)
  assert.match(await malId.gestor.versiones("../memoria"), /no es válido/)
  const sinId = armar(t)
  assert.match(await sinId.gestor.versiones(), /no sé a cuál te referís/)
  for (const c of [aula, malId, sinId]) assert.deepEqual(c.pedidos, [])
})

test("versiones: lista las anteriores con fecha, compu y resumen, y explica cómo volver", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, {
    respuestas: [versionesResp([
      { version: 4, actualizado: FECHA, etiquetaCompu: "NOTEBOOK", resumen: "Placa: ESP32 DevKit.\nPiezas (2): LED, Pulsador." },
      { version: 3, actualizado: FECHA - 100, etiquetaCompu: "", resumen: "Placa: ESP32 DevKit." },
    ])],
  })
  guardadaEn5(dirDatos)
  const texto = await gestor.versiones()
  assert.deepEqual(pedidos.map((x) => x.ruta), [`GET /proyectos/${ID}/versiones`], "sin id, el proyecto de esta carpeta")
  assert.match(texto, /^Versiones ANTERIORES de este proyecto en la cuenta \(2; se guardan hasta 10\)/)
  assert.match(texto, /La versión actual no está en esta lista/)
  assert.match(texto, /- Versión 4: guardada el <fecha 1764590000000> desde la compu «NOTEBOOK»\.\n {5}Placa: ESP32 DevKit\.\n {5}Piezas \(2\): LED, Pulsador\./)
  assert.match(texto, /- Versión 3: guardada el <fecha 1764589999900> desde otra compu \(sin nombre\)/)
  assert.ok(texto.indexOf("Versión 4") < texto.indexOf("Versión 3"), "la más nueva primero")
  assert.match(texto, /acción 'volver'/)
  assert.match(texto, /Volver no borra nada/)
})

test("versiones: sin historial lo dice y explica por qué; los demás casos tienen su texto", async (t) => {
  const vacia = armar(t, { respuestas: [versionesResp([])] })
  const sin = await vacia.gestor.versiones(ID)
  assert.match(sin, /todavía no tiene versiones anteriores/)
  assert.match(sin, /últimas 10 versiones anteriores/)
  const casos = [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, /ya no existe en la cuenta/],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, /está en la papelera.*Después de recuperarlo se pueden ver sus versiones/s],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: false } }, /ya NO se puede recuperar/],
    [{ status: 500, cuerpo: "boom" }, /No pude traer las versiones anteriores.*No sé qué versiones hay/s],
  ]
  for (const [respuesta, dice] of casos) {
    const { gestor } = armar(t, { respuestas: [respuesta] })
    const texto = await gestor.versiones(ID)
    assert.match(texto, dice)
    assert.doesNotMatch(texto, /Versiones ANTERIORES/)
  }
  // Obligación 20: sólo con recuperable true se promete algo. Lo agregó una mutación que vivía.
  for (const cuerpo of [{ error: "en-papelera", recuperable: false }, { error: "en-papelera" }]) {
    const { gestor } = armar(t, { respuestas: [{ status: 410, cuerpo }] })
    assert.doesNotMatch(await gestor.versiones(ID), PROMETE, JSON.stringify(cuerpo))
  }
})

test("volver: un número de versión que no sirve no sale de la compu", async (t) => {
  for (const version of [0, -2, 1.5, Number.NaN, 1_000_000_000, "3"]) {
    const { gestor, pedidos, estado, dirDatos } = armar(t)
    guardadaEn5(dirDatos)
    assert.match(await gestor.volver({ version }), /no es válido/, String(version))
    assert.deepEqual(pedidos, [])
    assert.deepEqual(estado.reemplazos, [])
  }
})

test("volver sobre una carpeta guardada: trae la versión, la abre con copia, y la guarda como nueva sobre la ACTUAL", async (t) => {
  const { gestor, pedidos, dirDatos, estado } = comoMotor(armar(t, { respuestas: [versionLeida(), actual(), { status: 200, cuerpo: { version: 6 } }] }))
  guardadaEn5(dirDatos)
  const texto = await gestor.volver({ version: 3 })
  assert.deepEqual(pedidos.map((x) => x.ruta), [`GET /proyectos/${ID}/versiones/3`, `GET /proyectos/${ID}`, `PUT /proyectos/${ID}`])
  // Obligación 22: un guardado normal, sobre la versión actual, con lo que quedó en la carpeta.
  assert.deepEqual(pedidos[2].json, { esquema: 1, irJson: VIEJO_EN_DISCO, resumen: RESUMEN, versionAnterior: 5 })
  assert.deepEqual(estado.respaldos, [IR], "la copia es del circuito que había")
  assert.deepEqual(estado.reemplazos, [{ irJson: IR_VIEJO, anotadoEnEseMomento: { estado: "ok" }, respaldosHastaAhi: 1 }])
  assert.match(texto, /^Volví «Semáforo» a la versión 3, guardada el <fecha 1764589999900> desde la compu «PC-DE-CASA»: quedó en la cuenta como la versión 6, y la plataforma lo confirmó\./)
  assert.match(texto, /La que había hasta ahora \(la 5\) no se perdió: pasó al historial\./)
  assert.match(texto, /copia de seguridad en esta compu: \/copias\/copia-1\.json/)
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos, { version: 6, huella: huellaDe(VIEJO_EN_DISCO) }) })
})

test("volver: «esa versión no está» no es un error del bot, y no toca nada (obligación 23)", async (t) => {
  const { gestor, pedidos, dirDatos, estado } = armar(t, { respuestas: [{ status: 404, cuerpo: { error: "sin-version" } }] })
  guardadaEn5(dirDatos)
  const antes = leerAnotado(dirDatos)
  const texto = await gestor.volver({ version: 3, confirmar: true })
  assert.match(texto, /La versión 3 no está en el historial de la cuenta/)
  assert.match(texto, /ya rotó/)
  assert.match(texto, /ni la carpeta ni la cuenta cambiaron/)
  assert.doesNotMatch(texto, /Tecnia Bot/, "no se presenta como una falla del bot")
  assert.equal(pedidos.length, 1)
  assert.deepEqual(estado.reemplazos, [])
  assert.deepEqual(leerAnotado(dirDatos), antes)
})

test("volver: cada otra respuesta de la plataforma deja todo como estaba", async (t) => {
  const casos = [
    [[{ status: 404, cuerpo: { error: "sin-proyecto" } }], /ya no existe en la cuenta/],
    [[{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }], /está en la papelera/],
    [[versionLeida({ esquema: 2 })], /formato más nuevo.*hay que actualizar Tecnia Bot/s],
    [[{ status: 500, cuerpo: "boom" }], /No pude traer la versión 3/],
    // La versión vino bien, pero la actual no se pudo leer: sin ella no se sabe sobre qué guardar.
    [[versionLeida(), { status: 404, cuerpo: { error: "sin-proyecto" } }], /ya no existe en la cuenta/],
    [[versionLeida(), { status: 500, cuerpo: "boom" }], /No pude leer la versión actual/],
  ]
  for (const [respuestas, dice] of casos) {
    const { gestor, dirDatos, estado, pedidos } = armar(t, { respuestas })
    guardadaEn5(dirDatos)
    const antes = leerAnotado(dirDatos)
    const texto = await gestor.volver({ version: 3, confirmar: true })
    assert.match(texto, dice)
    assert.match(texto, /ni la carpeta ni la cuenta cambiaron/)
    assert.equal(pedidos.length, respuestas.length)
    assert.deepEqual(estado.reemplazos, [])
    assert.deepEqual(estado.respaldos, [])
    assert.deepEqual(leerAnotado(dirDatos), antes)
  }
})

test("volver con cambios sin guardar: la primera llamada no hace nada aunque traiga confirmar; la segunda sí, con copia", async (t) => {
  const { gestor, dirDatos, estado, pedidos } = comoMotor(armar(t, { respuestas: [versionLeida(), actual(), versionLeida(), actual(), { status: 200, cuerpo: { version: 6 } }] }))
  anotar(dirDatos, { guardado: guardadoEn(dirDatos, { version: 5, huella: huellaDe(IR_CAMBIADO) }) })
  const primera = await gestor.volver({ version: 3, confirmar: true })
  assert.match(primera, /^NO hice nada: el circuito que hay ahora en esta carpeta NO está guardado/)
  assert.match(primera, /confirmar en true/)
  assert.deepEqual(estado.reemplazos, [])
  assert.equal(pedidos.length, 2, "ni un PUT")
  const segunda = await gestor.volver({ version: 3, confirmar: true })
  assert.match(segunda, /^Volví «Semáforo» a la versión 3/)
  assert.deepEqual(estado.respaldos, [IR])
})

test("volver: confirmar no vale si cambió el circuito de la carpeta desde el aviso", async (t) => {
  // Lo agregó una mutación que vivía: sin esto, se podía avisar sobre un circuito y
  // reemplazar otro distinto.
  const { gestor, dirDatos, estado } = armar(t, { respuestas: [versionLeida(), actual(), versionLeida(), actual()] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos, { version: 5, huella: huellaDe(IR_CAMBIADO) }) })
  assert.match(await gestor.volver({ version: 3 }), /^NO hice nada/)
  estado.circuito = { estado: "ok", irJson: IR_CAMBIADO.replace('"revision":4', '"revision":44'), resumen: RESUMEN, vacio: false }
  assert.match(await gestor.volver({ version: 3, confirmar: true }), /^NO hice nada/)
  assert.deepEqual(estado.reemplazos, [])
})

test("volver: el confirmar de un aviso de 'abrir' no habilita un 'volver', ni el de otra versión", async (t) => {
  const { gestor, dirDatos, estado } = armar(t, { respuestas: [leido({ version: 5 }), versionLeida(), actual(), versionLeida({ version: 2 }), actual()] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos, { version: 5, huella: huellaDe(IR_CAMBIADO) }) })
  assert.match(await gestor.abrir({ id: ID }), /^NO abrí nada/)
  assert.match(await gestor.volver({ version: 3, confirmar: true }), /^NO hice nada/, "lo avisado por abrir no vale para volver")
  assert.match(await gestor.volver({ version: 2, confirmar: true }), /^NO hice nada/, "lo avisado para la 3 no vale para la 2")
  assert.deepEqual(estado.reemplazos, [])
})

test("volver: sin copia de seguridad no se reemplaza; si el motor la rechaza, lo dice y la carpeta vuelve a quedar atada como antes", async (t) => {
  const sinCopia = armar(t, { respuestas: [versionLeida(), actual()] })
  guardadaEn5(sinCopia.dirDatos)
  sinCopia.estado.respaldar = () => ({ estado: "no-pude" })
  assert.match(await sinCopia.gestor.volver({ version: 3 }), /no pude dejar una copia de seguridad/)
  assert.deepEqual(sinCopia.estado.reemplazos, [])
  assert.equal(sinCopia.pedidos.length, 2, "ni un PUT")

  const rechazada = armar(t, { respuestas: [versionLeida(), actual()] })
  guardadaEn5(rechazada.dirDatos)
  const antes = leerAnotado(rechazada.dirDatos)
  rechazada.estado.reemplazar = () => ({ estado: "rechazado", motivo: "El proyecto usa piezas que este Tecnia Bot no conoce." })
  const texto = await rechazada.gestor.volver({ version: 3 })
  assert.match(texto, /^No volví a la versión 3.*El proyecto usa piezas que este Tecnia Bot no conoce\. Esa versión no se puede abrir con esta versión de Tecnia Bot\./s)
  assert.match(texto, /ni la carpeta ni la cuenta cambiaron/)
  assert.equal(rechazada.pedidos.length, 2, "obligación 25: si no abre, no se guarda nada")
  assert.deepEqual(leerAnotado(rechazada.dirDatos), antes)
})

test("volver: si justo guardaron otra versión, no pisa: lo muestra, y 'pisar' después vale sobre eso", async (t) => {
  const conflicto = { status: 409, cuerpo: { error: "conflicto", version: 7, actualizado: FECHA + 50, etiquetaCompu: "PC-DE-CASA" } }
  const { gestor, dirDatos, pedidos } = comoMotor(armar(t, { respuestas: [versionLeida(), actual(), conflicto, { status: 200, cuerpo: { version: 8 } }] }))
  guardadaEn5(dirDatos)
  const texto = await gestor.volver({ version: 3 })
  assert.match(texto, /^En esta carpeta ya está abierta la versión 3/)
  assert.match(texto, /PERO no la guardé en la cuenta: justo ahora se guardó otra versión de «Semáforo», el <fecha 1764590000050> desde la compu «PC-DE-CASA»/)
  assert.match(texto, /pisar en true/)
  // La carpeta quedó atada a la versión actual que se leyó, con el circuito distinto: nada se perdió.
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos, { version: 5 }) })
  const pisado = await gestor.guardar({ pisar: true })
  assert.match(pisado, /^Guardé los cambios de «Semáforo»/)
  assert.deepEqual(pedidos[3].json, { esquema: 1, irJson: VIEJO_EN_DISCO, resumen: RESUMEN, versionAnterior: 7 }, "pisa sobre lo que se mostró")
})

test("volver: si el guardado se corta, la carpeta queda con la versión vieja y atada a la actual; un 'guardar' normal termina el trabajo", async (t) => {
  const { gestor, dirDatos, pedidos } = comoMotor(armar(t, { respuestas: [versionLeida(), actual(), { lanza: new TypeError("fetch failed") }, { status: 200, cuerpo: { version: 6 } }] }))
  guardadaEn5(dirDatos)
  const texto = await gestor.volver({ version: 3 })
  assert.match(texto, /^En esta carpeta ya está abierta la versión 3/)
  assert.match(texto, /PERO no la pude guardar en la cuenta/)
  assert.match(texto, /La cuenta sigue con la versión 5; no doy nada por guardado\./)
  assert.match(texto, /repetí 'guardar' \(sin nombre\)/)
  assert.doesNotMatch(texto, /^Volví/)
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos, { version: 5 }) })
  assert.match(await gestor.guardar(), /^Guardé los cambios de «Semáforo» en la cuenta/)
  assert.deepEqual(pedidos[3].json, { esquema: 1, irJson: VIEJO_EN_DISCO, resumen: RESUMEN, versionAnterior: 5 }, "el mismo guardado que habría hecho volver")
})
