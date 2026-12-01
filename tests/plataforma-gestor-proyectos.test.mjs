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

const { crearGestor } = await import(join(REPO, "opencode/plataforma/gestor-proyectos.ts"))
const { leerAnotado, anotar, huellaDe, rutaDeLoAnotado } = await import(join(REPO, "opencode/plataforma/proyecto-en-cuenta.ts"))
const { guardarSesionLocal } = await import(join(REPO, "opencode/plataforma/sesion-local.ts"))

const API = "http://127.0.0.1:18001/demo/region/botApi"
const TOKEN = "token-secreto-de-prueba"
const ID = "AAAAAAAAAAAAAAAAAAAAAA"
const OTRO_ID = "BBBBBBBBBBBBBBBBBBBBBB"
const IR = '{ "schemaVersion":"1.0.0", "id":"activo", "placa":"esp32-devkit-v1", "revision":3 }'
const IR_CAMBIADO = '{ "schemaVersion":"1.0.0", "id":"activo", "placa":"esp32-devkit-v1", "revision":4 }'
const RESUMEN = "Placa: ESP32 DevKit.\nPiezas (1): LED."
const FECHA = 1_764_590_000_000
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
  if (sesion) assert.equal(guardarSesionLocal({ token: TOKEN, cuenta: { nombre: "Docente De Prueba", email: "docente@example.com" }, base: API }, carpeta).estado, "guardada")
  if (modo) writeFileSync(join(carpeta, "tecnia-perfil.md"), `# Perfil\n- Modo: ${modo}\n`)
  const { fetchFalso, pedidos } = crearFetchFalso(...respuestas)
  const estado = { circuito }
  const gestor = crearGestor({ fetch: fetchFalso, api, carpeta, dirDatos, leerCircuito: () => estado.circuito, decirFecha })
  return { gestor, pedidos, dirDatos, carpeta, estado }
}

const guardadoEn = (dirDatos, extra = {}) => ({ base: API, proyectoId: ID, version: 2, nombre: "Semáforo", huella: huellaDe(IR), ...extra })

// ── lo anotado en la carpeta ────────────────────────────────────────────────

test("anotado: sin archivo no hay nada anotado, y eso no es un error", (t) => {
  const { dirDatos } = armar(t)
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok" })
})

test("anotado: lo que se anota se lee igual, y anotar nada borra el archivo", (t) => {
  const { dirDatos } = armar(t)
  const guardado = guardadoEn(dirDatos)
  const pendiente = { base: API, proyectoId: OTRO_ID, nombre: "Alarma", huella: huellaDe(IR_CAMBIADO) }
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
  assert.equal(pedidos.length, 1)
  const id = pedidos[0].ruta.match(/^PUT \/proyectos\/([A-Za-z0-9_-]{22})$/)?.[1]
  assert.ok(id, pedidos[0].ruta)
  assert.equal(pedidos[0].token, `Bearer ${TOKEN}`)
  assert.deepEqual(pedidos[0].json, { esquema: 1, irJson: IR, resumen: RESUMEN, versionAnterior: 0, nombre: "Semáforo de la esquina" })
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: { base: API, proyectoId: id, version: 1, nombre: "Semáforo de la esquina", huella: huellaDe(IR) } })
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
  assert.deepEqual(anotado, { estado: "ok", pendiente: { base: API, proyectoId: id, nombre: "Semáforo", huella: huellaDe(IR) } })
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
  })
  const segundo = await g2.guardar({ nombre: "Semáforo" })
  assert.match(segundo, /^Guardé el proyecto «Semáforo» en la cuenta\. Un intento anterior ya lo había guardado/)
  assert.deepEqual(pedidos.map((p) => p.ruta), [`PUT /proyectos/${id}`, `GET /proyectos/${id}`], "el reintento va sobre el MISMO id")
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: { base: API, proyectoId: id, version: 1, nombre: "Semáforo", huella: huellaDe(IR) } })
})

test("guardar por primera vez: lo pendiente de OTRO circuito o de otro nombre no se reusa", async (t) => {
  for (const pendiente of [
    { base: API, proyectoId: OTRO_ID, nombre: "Semáforo", huella: huellaDe(IR_CAMBIADO) },
    { base: API, proyectoId: OTRO_ID, nombre: "Otro nombre", huella: huellaDe(IR) },
    { base: "https://otra.example/botApi", proyectoId: OTRO_ID, nombre: "Semáforo", huella: huellaDe(IR) },
  ]) {
    const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { version: 1 } }] })
    assert.equal(anotar(dirDatos, { pendiente }).estado, "anotado")
    await gestor.guardar({ nombre: "Semáforo" })
    assert.notEqual(pedidos[0].ruta, `PUT /proyectos/${OTRO_ID}`, JSON.stringify(pendiente))
  }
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
    [{ status: 410, cuerpo: { error: "en-papelera" } }, /ya existía con otro contenido/],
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
  assert.equal(anotar(dirDatos, { pendiente: { base: API, proyectoId: ID, nombre: "Semáforo", huella: huellaDe(IR) } }).estado, "anotado")
  const { fetchFalso, pedidos } = crearFetchFalso(
    { status: 409, cuerpo: { error: "conflicto", version: 1, actualizado: FECHA, etiquetaCompu: "NOTEBOOK" } },
    { status: 200, cuerpo: { esquema: 1, id: ID, nombre: "Semáforo (corregido)", irJson: IR, resumen: RESUMEN, version: 1, actualizado: FECHA, etiquetaCompu: "NOTEBOOK" } },
  )
  const gestor = crearGestor({ fetch: fetchFalso, api: API, carpeta, dirDatos, leerCircuito: () => ({ estado: "ok", irJson: IR, resumen: RESUMEN, vacio: false }), decirFecha })
  const texto = await gestor.guardar({ nombre: "Semáforo" })
  assert.match(texto, /Guardé el proyecto «Semáforo \(corregido\)»/)
  assert.match(texto, /le cambiaron el nombre desde la web/)
  assert.equal(pedidos[0].ruta, `PUT /proyectos/${ID}`)
  assert.equal(leerAnotado(dirDatos).guardado.nombre, "Semáforo (corregido)")
})

// ── volver a guardar ────────────────────────────────────────────────────────

test("volver a guardar: si el circuito no cambió, no manda nada y lo dice", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t)
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  assert.equal(await gestor.guardar(), "El proyecto «Semáforo» no cambió desde la última vez que lo guardé en la cuenta. No hizo falta guardar nada.")
  assert.equal(pedidos.length, 0)
})

test("volver a guardar: manda sobre la versión anotada, sin nombre, y anota la versión y la huella nuevas", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { circuito: { estado: "ok", irJson: IR_CAMBIADO, resumen: RESUMEN, vacio: false }, respuestas: [{ status: 200, cuerpo: { version: 3 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  // El nombre que venga se ignora: el proyecto ya tiene uno.
  assert.equal(await gestor.guardar({ nombre: "Otro" }), "Guardé los cambios de «Semáforo» en la cuenta; la plataforma lo confirmó.")
  assert.deepEqual(pedidos, [{ ruta: `PUT /proyectos/${ID}`, token: `Bearer ${TOKEN}`, json: { esquema: 1, irJson: IR_CAMBIADO, resumen: RESUMEN, versionAnterior: 2 } }])
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok", guardado: guardadoEn(dirDatos, { version: 3, huella: huellaDe(IR_CAMBIADO) }) })
})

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
  assert.match(texto, /todavía no se puede hacer desde Tecnia Bot/)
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

test("volver a guardar: «ya no existe» y «está en la papelera» no tocan nada y ofrecen guardarlo como nuevo", async (t) => {
  for (const [respuesta, patron] of [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, /ya no existe en la cuenta/],
    [{ status: 410, cuerpo: { error: "en-papelera" } }, /está en la papelera de la cuenta/],
  ]) {
    const { gestor, dirDatos } = armar(t, { circuito: CAMBIADO, respuestas: [respuesta] })
    anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
    const texto = await gestor.guardar()
    assert.match(texto, /^No guardé nada/)
    assert.match(texto, patron)
    assert.match(texto, /comoNuevo en true/)
    assert.deepEqual(leerAnotado(dirDatos).guardado, guardadoEn(dirDatos))
  }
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
    [{ status: 410, cuerpo: { error: "en-papelera" } }, /^No cambié nada: ese proyecto está en la papelera/],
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

test("papelera: nunca dice «borré»; dice hasta cuándo se recupera y desata la carpeta sin tocar el circuito", async (t) => {
  const { gestor, pedidos, dirDatos } = armar(t, { respuestas: [{ status: 200, cuerpo: { enPapelera: true, purgarEn: FECHA + 30 } }] })
  anotar(dirDatos, { guardado: guardadoEn(dirDatos) })
  const texto = await gestor.papelera()
  assert.deepEqual(pedidos.map((p) => p.ruta), [`DELETE /proyectos/${ID}`])
  assert.match(texto, /^El proyecto quedó en la papelera de la cuenta\. NO está borrado/)
  assert.match(texto, new RegExp(`hasta el <fecha ${FECHA + 30}>`))
  assert.match(texto, /El circuito de esta carpeta sigue acá, sin cambios/)
  assert.ok(!/\b(lo borré|borrado definitivamente|eliminé)\b/i.test(texto))
  assert.deepEqual(leerAnotado(dirDatos), { estado: "ok" }, "la carpeta ya no está atada a ese proyecto")
})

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
