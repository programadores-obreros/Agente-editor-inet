// Proyectos del docente guardados en la plataforma (`opencode/plataforma/proyectos-remotos.ts`).
// Corre con: node --test tests/plataforma-proyectos-remotos.test.mjs
//
// QUÉ PRUEBA Y QUÉ NO. Todo corre contra un `fetch` FALSO que responde lo que dice
// el contrato del gestor de proyectos (versión 1 + agregado 1, cerrado en papel el
// 1/12/2026). Prueba la lógica de este lado: qué pedido arma, cómo lee lo que vuelve
// y qué nombre le pone a cada cosa que puede pasar.
// NO prueba que la plataforma responda así: del otro lado estas rutas todavía no
// existen. Eso se mide contra el emulador cuando estén.
//
// Cada test de falla existe porque esa falla, mal nombrada, termina en un «guardado»
// que es mentira, en un proyecto pisado a ciegas o en un «no existe» sobre algo que
// sí está.
//
// EN LOS CASOS DE «UNA SOLA COSA ROTA» cada caso parte de una respuesta buena y le
// rompe UN campo. Es la lección de `plataforma-memoria-remota.test.mjs`: si el caso
// rompe dos cosas, el chequeo de la segunda no tiene guardián.
//
// MUTACIONES que ponen rojo este archivo (probadas con el cambio ya commiteado):
// ver el cuerpo del commit que lo agregó.

import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")

const {
  listarProyectos,
  leerProyecto,
  guardarProyecto,
  crearProyecto,
  renombrarProyecto,
  mandarAPapelera,
  listarVersiones,
  leerVersion,
  MAX_NUMERO_DE_VERSION,
  nuevoIdDeProyecto,
  esIdDeProyecto,
  prepararNombre,
  prepararResumen,
  revisarIrJson,
  MAX_LARGO_NOMBRE,
  MAX_LARGO_IR_JSON,
  MAX_LARGO_IR_ESQUEMA,
  MAX_LARGO_RESUMEN,
} = await import(join(REPO, "opencode/plataforma/proyectos-remotos.ts"))

const BASE = "http://127.0.0.1:18001/demo/region/botApi"
const TOKEN = "token-secreto-de-prueba"
const ID = "AAAAAAAAAAAAAAAAAAAAAA"
const OTRO_ID = "BBBBBBBBBBBBBBBBBBBBBB"

// Caracteres que no se pueden escribir en el código sin que se pierdan.
const SEPARADOR_DE_LINEA = String.fromCharCode(0x2028)
const SEPARADOR_DE_PARRAFO = String.fromCharCode(0x2029)
const MITAD_DE_PAR = String.fromCharCode(0xd83d)

/** `fetch` falso: anota cada pedido y responde lo que le digan, en orden. */
function crearFetchFalso(...respuestas) {
  const pedidos = []
  const cola = [...respuestas]
  const fetchFalso = async (url, init) => {
    pedidos.push({ url, ...init, json: init.body ? JSON.parse(init.body) : undefined })
    const r = cola.shift()
    if (!r) throw new Error("el test no esperaba otro pedido")
    if (r.lanza) throw r.lanza
    return { status: r.status, text: async () => (typeof r.cuerpo === "string" ? r.cuerpo : JSON.stringify(r.cuerpo)) }
  }
  return { fetchFalso, pedidos }
}

function deps(fetchFalso, extra = {}) {
  return { fetch: fetchFalso, base: BASE, token: async () => TOKEN, ...extra }
}

/** Una respuesta buena con UN campo cambiado (o borrado, si el valor es `undefined`). */
function con(base, cambios) {
  const copia = { ...base, ...cambios }
  for (const [k, v] of Object.entries(cambios)) if (v === undefined) delete copia[k]
  return copia
}

// El circuito viaja como texto. Lleva espacios raros y un orden de claves que un
// `JSON.stringify(JSON.parse(x))` cambiaría: si alguien lo vuelve a escribir, se nota.
const IR_JSON = '{ "schemaVersion":"1.0.0",\n  "id" : "activo", "componentes":[ ] ,"revision":3}'
const RESUMEN = "Placa: ESP32 DevKit.\nPiezas (1): LED."
const NOMBRE = "Semáforo de la esquina"

const ITEM = { id: ID, nombre: NOMBRE, version: 2, actualizado: 1_764_590_000_000, etiquetaCompu: "NOTEBOOK-AULA", irEsquema: "1.0.0", tieneImagen: false }
const LISTA = { proyectos: [ITEM], tope: 30 }
const LEIDO = { esquema: 1, id: ID, nombre: NOMBRE, irJson: IR_JSON, resumen: RESUMEN, version: 2, actualizado: 1_764_590_000_000, etiquetaCompu: "NOTEBOOK-AULA" }
const CONFLICTO = { error: "conflicto", version: 5, actualizado: 1_764_600_000_000, etiquetaCompu: "PC-DE-CASA" }

const FALLAS_COMUNES = [
  [{ status: 401, cuerpo: { error: "sesion-invalida" } }, { estado: "sesion-invalida" }],
  [{ status: 429, cuerpo: { error: "demasiados-pedidos" } }, { estado: "demasiados-pedidos" }],
  // Agregado 6 (borrador): «ocupada» sólo con el código de la plataforma. Un 503 pelado, o
  // el código en otro número, es un error cualquiera.
  [{ status: 503, cuerpo: { error: "ocupado" } }, { estado: "ocupada" }],
  [{ status: 503, cuerpo: "<html>Service Unavailable</html>" }, { estado: "error", http: 503, detalle: "HTTP 503" }],
  [{ status: 503, cuerpo: { error: "interno" } }, { estado: "error", http: 503, detalle: "interno" }],
  [{ status: 500, cuerpo: { error: "ocupado" } }, { estado: "error", http: 500, detalle: "ocupado" }],
  [{ status: 500, cuerpo: { error: "interno" } }, { estado: "error", http: 500, detalle: "interno" }],
  [{ status: 404, cuerpo: { error: "ruta-desconocida" } }, { estado: "error", http: 404, detalle: "ruta-desconocida" }],
  [{ status: 404, cuerpo: "<html>Not Found</html>" }, { estado: "error", http: 404, detalle: "HTTP 404" }],
  [{ status: 502, cuerpo: "<html>portal de la escuela</html>" }, { estado: "error", http: 502, detalle: "HTTP 502" }],
  [{ lanza: Object.assign(new Error("se cortó"), { name: "TypeError" }) }, { estado: "sin-conexion", detalle: "no se pudo conectar" }],
  [{ lanza: Object.assign(new Error("tardó"), { name: "TimeoutError" }) }, { estado: "sin-conexion", detalle: "la plataforma no respondió a tiempo" }],
]

// ── los archivos mismos ─────────────────────────────────────────────────────

test("los fuentes no llevan caracteres invisibles escritos tal cual", () => {
  // HISTORIA. La primera versión de estos archivos tenía los separadores de línea
  // U+2028 y U+2029 escritos tal cual adentro de una expresión regular, en vez de su
  // escape. Para JavaScript son un salto de línea: el archivo no cargaba («Invalid
  // regular expression: missing /») y en el editor no se veía nada raro.
  // Volvió a pasar el 1/12/2026 con las marcas de dirección del texto (U+202A y
  // compañía): la herramienta con la que se escribió el archivo convirtió el escape
  // en el carácter. Esa vez el archivo cargaba igual, así que sólo lo vio este test,
  // ampliado ese mismo día para mirar también los invisibles de formato.
  for (const archivo of ["opencode/plataforma/proyectos-remotos.ts", "opencode/plataforma/resumen-proyecto.ts", "opencode/plataforma/gestor-proyectos.ts", "opencode/plataforma/proyecto-en-cuenta.ts"]) {
    const texto = readFileSync(join(REPO, archivo), "utf8")
    const raros = [...texto].filter((c) => {
      const n = c.codePointAt(0)
      // Controles, separadores de línea de Unicode, y los invisibles de formato:
      // ancho cero (200b a 200f), dirección del texto (202a a 202e, 2060 a 2069) y la marca de orden de bytes.
      return (n < 32 && c !== "\n") || (n >= 0x7f && n <= 0x9f) || n === 0x2028 || n === 0x2029 || (n >= 0x200b && n <= 0x200f) || (n >= 0x202a && n <= 0x202e) || (n >= 0x2060 && n <= 0x2069) || n === 0xfeff
    })
    assert.deepEqual(raros.map((c) => c.codePointAt(0).toString(16)), [], archivo)
  }
})

// ── el id ───────────────────────────────────────────────────────────────────

test("id: 16 bytes al azar dan 22 caracteres de base64url", () => {
  const pedidos = []
  const id = nuevoIdDeProyecto((n) => {
    pedidos.push(n)
    return new Uint8Array(16).fill(0xfb)
  })
  assert.deepEqual(pedidos, [16])
  // 0xfb repetido: en base64 común daría «+» y «/», que en una URL se rompen.
  assert.equal(id, "-_v7-_v7-_v7-_v7-_v7-w")
  assert.equal(id.length, 22)
  assert.ok(esIdDeProyecto(id))
})

test("id: dos seguidos con el azar de verdad son distintos y válidos", () => {
  const a = nuevoIdDeProyecto()
  const b = nuevoIdDeProyecto()
  assert.notEqual(a, b)
  assert.ok(esIdDeProyecto(a) && esIdDeProyecto(b))
})

test("id: la forma es exactamente la del contrato", () => {
  assert.equal(esIdDeProyecto(ID), true)
  for (const malo of ["", "A".repeat(21), "A".repeat(23), `${"A".repeat(21)}+`, `${"A".repeat(21)}/`, `${"A".repeat(21)}=`, `${"A".repeat(21)}\n`, `../${"A".repeat(19)}`, 22, null, undefined]) {
    assert.equal(esIdDeProyecto(malo), false, JSON.stringify(malo))
  }
})

test("ninguna función manda un pedido con un id que no tiene la forma del contrato", async () => {
  // Un id con «/» o «..» armaría otra ruta de la API.
  const { fetchFalso, pedidos } = crearFetchFalso()
  const d = deps(fetchFalso)
  const malo = "../memoria"
  for (const r of [
    await leerProyecto(d, malo),
    await guardarProyecto(d, malo, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 1 }),
    await crearProyecto(d, malo, { nombre: NOMBRE, irJson: IR_JSON, resumen: RESUMEN }),
    await renombrarProyecto(d, malo, NOMBRE),
    await mandarAPapelera(d, malo),
  ]) {
    assert.equal(r.estado, "pedido-mal-armado")
  }
  assert.equal(pedidos.length, 0)
})

// ── el nombre ───────────────────────────────────────────────────────────────

test("nombre: le quita los espacios de las puntas y devuelve el que va a viajar", () => {
  assert.equal(prepararNombre("  Semáforo  "), "Semáforo")
  assert.equal(prepararNombre("Semáforo de la esquina"), "Semáforo de la esquina")
})

test("nombre: de 1 a 80, medido después de quitar las puntas", () => {
  assert.equal(prepararNombre("a"), "a")
  assert.equal(prepararNombre("a".repeat(MAX_LARGO_NOMBRE)), "a".repeat(MAX_LARGO_NOMBRE))
  assert.equal(prepararNombre(`  ${"a".repeat(MAX_LARGO_NOMBRE)}  `), "a".repeat(MAX_LARGO_NOMBRE))
  assert.equal(prepararNombre("a".repeat(MAX_LARGO_NOMBRE + 1)), null)
  assert.equal(prepararNombre(""), null)
  assert.equal(prepararNombre("    "), null)
})

test("nombre: una sola línea, sin caracteres de control; no se arregla, se rechaza", () => {
  for (const malo of ["dos\nlíneas", "dos\r\nlíneas", "con\ttab", "con\u0000nulo", "con\u007fdel", "con\u0085c1", `con${SEPARADOR_DE_LINEA}sep`, `con${SEPARADOR_DE_PARRAFO}sep`, `mitad${MITAD_DE_PAR}`, 7, null, undefined, ["a"]]) {
    assert.equal(prepararNombre(malo), null, JSON.stringify(malo))
  }
  // Un emoji entero (par completo) y las tildes sí son texto válido.
  assert.equal(prepararNombre("Riego 🌱 del patio"), "Riego 🌱 del patio")
})

test("nombre: no caben las marcas de dirección del texto ni un nombre hecho sólo de caracteres invisibles", () => {
  // Es la misma regla que aplica la plataforma. Los caracteres se arman con su número
  // para que no se pierdan en el archivo.
  const c = (n) => String.fromCodePoint(n)
  for (const n of [0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069]) {
    assert.equal(prepararNombre(`Semáforo${c(n)}`), null, `U+${n.toString(16)}`)
  }
  // Espacio de ancho cero, unión de ancho cero, marca de orden de bytes: pasan el recorte y no se ven.
  for (const invisible of [c(0x200b), c(0x200d), c(0x2060), `${c(0x200b)}${c(0x200b)}`]) {
    assert.equal(prepararNombre(invisible), null, [...invisible].map((x) => x.codePointAt(0).toString(16)).join(" "))
  }
  // Un emoji compuesto lleva una unión de ancho cero ADENTRO y se ve: entra.
  const familia = `${c(0x1f468)}${c(0x200d)}${c(0x1f469)}${c(0x200d)}${c(0x1f467)}`
  assert.equal(prepararNombre(`Proyecto ${familia}`), `Proyecto ${familia}`)
  assert.equal(prepararNombre(`a${c(0x200b)}b`), `a${c(0x200b)}b`, "con algo visible, un carácter invisible suelto no lo invalida")
  // Uso privado: no tiene dibujo acordado, no cuenta como visible.
  assert.equal(prepararNombre(c(0xe000)), null, "uso privado solo")
  // Sin asignar en el Unicode de este Node (U+0378 lleva décadas reservado): ENTRA.
  // Qué está asignado depende de la versión del motor; si el bot lo rechazara, un
  // carácter nuevo entraría o no según la compu. Es la misma regla de la plataforma.
  assert.equal(/\p{Cn}/u.test(c(0x378)), true, "la prueba necesita un punto de código que este Node tenga por no asignado")
  assert.equal(prepararNombre(c(0x378)), c(0x378), "sin asignar: entra")
})

test("id: los que la base de datos reserva (__…__) no valen, y el bot no puede generar uno así", () => {
  const reservado = `__${"A".repeat(18)}__`
  assert.equal(reservado.length, 22)
  assert.equal(esIdDeProyecto(reservado), false)
  assert.equal(esIdDeProyecto(`__${"A".repeat(20)}`), true, "sólo con el principio no es reservado")
  assert.equal(esIdDeProyecto(`${"A".repeat(20)}__`), true, "sólo con el final tampoco")

  // Por qué no hace falta «si sale reservado, generar otro»: de 16 bytes, el
  // carácter 22 lleva sólo 2 bits y no puede ser un guion bajo. Se prueba con los
  // bytes que más guiones bajos dan (todo 0xff) y con muchos al azar.
  assert.equal(nuevoIdDeProyecto(() => new Uint8Array(16).fill(0xff)), "_____________________w")
  const finales = new Set()
  for (let i = 0; i < 2000; i++) finales.add(nuevoIdDeProyecto().at(-1))
  assert.deepEqual([...finales].sort(), ["A", "Q", "g", "w"])
})

// ── el resumen ──────────────────────────────────────────────────────────────

test("resumen: el salto de línea de Windows se pasa al único que acepta la plataforma", () => {
  assert.equal(prepararResumen("uno\r\ndos\r\ntres"), "uno\ndos\ntres")
  assert.equal(prepararResumen("uno\ndos"), "uno\ndos")
})

test("resumen: un retorno de carro suelto, una tabulación o un carácter de control no se arreglan", () => {
  for (const malo of ["uno\rdos", "uno\tdos", "uno\u0000dos", "uno\u000bdos", "uno\u000cdos", "uno\u007fdos", "uno\u0085dos", `uno${SEPARADOR_DE_LINEA}dos`, `uno${SEPARADOR_DE_PARRAFO}dos`, `mitad${MITAD_DE_PAR}`, 7, null, undefined]) {
    assert.equal(prepararResumen(malo), null, JSON.stringify(malo))
  }
})

test("resumen: de 1 a 2.000, medido después de normalizar, y no puede ser sólo espacios", () => {
  assert.equal(prepararResumen("a".repeat(MAX_LARGO_RESUMEN)), "a".repeat(MAX_LARGO_RESUMEN))
  assert.equal(prepararResumen("a".repeat(MAX_LARGO_RESUMEN + 1)), null)
  // 1.000 renglones de una letra con salto de Windows miden 2.998; normalizados, 1.999:
  // entra. Si se midiera ANTES de normalizar, se rechazaría un resumen que cumple.
  const deWindows = Array(1000).fill("a").join("\r\n")
  assert.equal(deWindows.length, 2998)
  assert.equal(prepararResumen(deWindows)?.length, MAX_LARGO_RESUMEN - 1)
  // Con 1.001 renglones, normalizado mide 2.001: no entra.
  assert.equal(prepararResumen(Array(1001).fill("a").join("\r\n")), null)
  for (const vacio of ["", "   ", "\n\n", " \n "]) assert.equal(prepararResumen(vacio), null, JSON.stringify(vacio))
})

// ── el circuito ─────────────────────────────────────────────────────────────

test("circuito: tiene que ser el JSON de un objeto con schemaVersion de texto", () => {
  assert.equal(revisarIrJson(IR_JSON), null)
  assert.equal(revisarIrJson('{"schemaVersion":"1.0.0"}'), null)
  for (const malo of ["", "no es json", "[]", "null", '"texto"', "7", "{}", '{"schemaVersion":1}', '{"schemaVersion":null}', '{"schemaVersion":"1.0.0"', { schemaVersion: "1.0.0" }, null, undefined, `{"schemaVersion":"1.0.0","x":"${MITAD_DE_PAR}"}`]) {
    assert.equal(revisarIrJson(malo), "invalido", JSON.stringify(malo))
  }
})

test("circuito: los dos topes del contrato dan «no cabe», justo en el borde", () => {
  const relleno = (largoTotal) => {
    const base = '{"schemaVersion":"1.0.0","x":""}'
    return base.replace('""}', `"${"a".repeat(largoTotal - base.length)}"}`)
  }
  assert.equal(relleno(MAX_LARGO_IR_JSON).length, MAX_LARGO_IR_JSON)
  assert.equal(revisarIrJson(relleno(MAX_LARGO_IR_JSON)), null)
  assert.equal(revisarIrJson(relleno(MAX_LARGO_IR_JSON + 1)), "no-cabe")
  assert.equal(revisarIrJson(`{"schemaVersion":"${"1".repeat(MAX_LARGO_IR_ESQUEMA)}"}`), null)
  assert.equal(revisarIrJson(`{"schemaVersion":"${"1".repeat(MAX_LARGO_IR_ESQUEMA + 1)}"}`), "no-cabe")
})

// ── listar ──────────────────────────────────────────────────────────────────

test("listar: pide la lista con el token de la sesión y la devuelve en el orden en que vino", async () => {
  const dos = { proyectos: [ITEM, con(ITEM, { id: OTRO_ID, nombre: "Alarma", tieneImagen: true })], tope: 30 }
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: dos })
  const r = await listarProyectos(deps(fetchFalso))
  assert.equal(pedidos.length, 1)
  assert.equal(pedidos[0].method, "GET")
  assert.equal(pedidos[0].url, `${BASE}/proyectos`)
  assert.deepEqual(pedidos[0].headers, { Authorization: `Bearer ${TOKEN}` })
  assert.equal(pedidos[0].body, undefined)
  assert.deepEqual(r, { estado: "ok", proyectos: dos.proyectos, tope: 30 })
})

test("listar: una cuenta sin proyectos es una lista vacía, no un error", async () => {
  const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: { proyectos: [], tope: 30 } })
  assert.deepEqual(await listarProyectos(deps(fetchFalso)), { estado: "ok", proyectos: [], tope: 30 })
})

test("listar: no arrastra campos que el contrato no nombra", async () => {
  const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: { proyectos: [con(ITEM, { irJson: "{}", secreto: 1 })], tope: 30 } })
  const r = await listarProyectos(deps(fetchFalso))
  assert.deepEqual(r.proyectos, [ITEM])
})

test("listar: con UN renglón que no tiene la forma del contrato, la lista entera no vale", async () => {
  const rotos = {
    "id con otra forma": con(ITEM, { id: "corto" }),
    "sin id": con(ITEM, { id: undefined }),
    "nombre que no es texto": con(ITEM, { nombre: 7 }),
    "nombre vacío": con(ITEM, { nombre: "" }),
    "versión 0": con(ITEM, { version: 0 }),
    "versión con decimales": con(ITEM, { version: 1.5 }),
    "versión como texto": con(ITEM, { version: "2" }),
    "sin fecha": con(ITEM, { actualizado: undefined }),
    "fecha 0": con(ITEM, { actualizado: 0 }),
    "sin compu": con(ITEM, { etiquetaCompu: undefined }),
    "sin esquema del circuito": con(ITEM, { irEsquema: undefined }),
    "tieneImagen que no es sí o no": con(ITEM, { tieneImagen: "no" }),
    "un renglón que no es un objeto": "proyecto",
    "un renglón nulo": null,
  }
  for (const [caso, roto] of Object.entries(rotos)) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: { proyectos: [ITEM && con(ITEM, { id: OTRO_ID }), roto], tope: 30 } })
    const r = await listarProyectos(deps(fetchFalso))
    assert.equal(r.estado, "respuesta-invalida", caso)
    assert.equal(r.proyectos, undefined, `${caso}: no tiene que devolver los que sí entendió`)
  }
})

test("listar: el mismo proyecto dos veces, un cuerpo sin lista o sin tope no valen", async () => {
  for (const cuerpo of [{ proyectos: [ITEM, ITEM], tope: 30 }, { tope: 30 }, { proyectos: "ninguno", tope: 30 }, { proyectos: [ITEM] }, { proyectos: [ITEM], tope: 0 }, [], "ok", null]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo })
    assert.equal((await listarProyectos(deps(fetchFalso))).estado, "respuesta-invalida", JSON.stringify(cuerpo))
  }
})

test("listar: cada falla común llega con su nombre", async () => {
  for (const [respuesta, esperado] of FALLAS_COMUNES) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await listarProyectos(deps(fetchFalso)), esperado)
  }
})

test("sin token no sale ningún pedido", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso()
  for (const token of [async () => "", async () => { throw new Error("no hay sesión") }]) {
    assert.deepEqual(await listarProyectos(deps(fetchFalso, { token })), { estado: "sesion-invalida" })
    assert.deepEqual(await leerProyecto(deps(fetchFalso, { token }), ID), { estado: "sesion-invalida" })
    assert.deepEqual(await mandarAPapelera(deps(fetchFalso, { token }), ID), { estado: "sesion-invalida" })
  }
  assert.equal(pedidos.length, 0)
})

// ── leer ────────────────────────────────────────────────────────────────────

test("leer: pide ese proyecto y devuelve el circuito carácter por carácter", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: LEIDO })
  const r = await leerProyecto(deps(fetchFalso), ID)
  assert.equal(pedidos[0].method, "GET")
  assert.equal(pedidos[0].url, `${BASE}/proyectos/${ID}`)
  assert.deepEqual(pedidos[0].headers, { Authorization: `Bearer ${TOKEN}` })
  assert.deepEqual(r, { estado: "ok", proyecto: { id: ID, nombre: NOMBRE, irJson: IR_JSON, resumen: RESUMEN, version: 2, actualizado: 1_764_590_000_000, etiquetaCompu: "NOTEBOOK-AULA" } })
  assert.equal(r.proyecto.irJson, IR_JSON)
  assert.notEqual(r.proyecto.irJson, JSON.stringify(JSON.parse(IR_JSON)), "precondición: el circuito de prueba no es el que daría volver a escribirlo")
})

test("leer: «no existe» y «está en la papelera» sólo si la plataforma lo dice con su código", async () => {
  const casos = [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { estado: "sin-proyecto" }],
    // Agregado 5: `recuperable` sale «si» sólo con un `true` de verdad. Sin el campo, o con otra cosa, «no-se».
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, { estado: "en-papelera", recuperable: "si" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: false } }, { estado: "en-papelera", recuperable: "no" }],
    [{ status: 410, cuerpo: { error: "en-papelera" } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: "true" } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: 1 } }, { estado: "en-papelera", recuperable: "no-se" }],
    // Un 404 o un 410 de otro lado (un proxy, una ruta mal armada) NO es «no existe».
    [{ status: 404, cuerpo: "<html>Not Found</html>" }, { estado: "error", http: 404, detalle: "HTTP 404" }],
    [{ status: 404, cuerpo: { error: "ruta-desconocida" } }, { estado: "error", http: 404, detalle: "ruta-desconocida" }],
    [{ status: 410, cuerpo: {} }, { estado: "error", http: 410, detalle: "HTTP 410" }],
    // Y el código en otro número tampoco.
    [{ status: 410, cuerpo: { error: "sin-proyecto" } }, { estado: "error", http: 410, detalle: "sin-proyecto" }],
    [{ status: 404, cuerpo: { error: "en-papelera" } }, { estado: "error", http: 404, detalle: "en-papelera" }],
  ]
  for (const [respuesta, esperado] of casos) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await leerProyecto(deps(fetchFalso), ID), esperado)
  }
})

test("leer: si la plataforma devuelve OTRO proyecto, no se abre", async () => {
  const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: con(LEIDO, { id: OTRO_ID }) })
  assert.deepEqual(await leerProyecto(deps(fetchFalso), ID), { estado: "respuesta-invalida", detalle: "la plataforma devolvió otro proyecto" })
})

test("leer: un esquema más nuevo se informa y no se interpreta", async () => {
  const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: con(LEIDO, { esquema: 2 }) })
  assert.deepEqual(await leerProyecto(deps(fetchFalso), ID), { estado: "esquema-desconocido", esquema: "2" })
})

test("leer: con UN campo que falta o tiene otro tipo, no hay proyecto", async () => {
  const rotos = {
    "sin esquema": { esquema: undefined },
    "esquema como texto": { esquema: "1" },
    "sin id": { id: undefined },
    "sin nombre": { nombre: undefined },
    "nombre vacío": { nombre: "" },
    "circuito como objeto": { irJson: { schemaVersion: "1.0.0" } },
    "sin circuito": { irJson: undefined },
    "sin resumen": { resumen: undefined },
    "resumen nulo": { resumen: null },
    "versión 0": { version: 0 },
    "sin versión": { version: undefined },
    "sin fecha": { actualizado: undefined },
    "fecha como texto": { actualizado: "ayer" },
    "sin compu": { etiquetaCompu: undefined },
  }
  for (const [caso, cambio] of Object.entries(rotos)) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: con(LEIDO, cambio) })
    assert.equal((await leerProyecto(deps(fetchFalso), ID)).estado, "respuesta-invalida", caso)
  }
  for (const cuerpo of [[], "ok", null, 7]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo })
    assert.equal((await leerProyecto(deps(fetchFalso), ID)).estado, "respuesta-invalida", JSON.stringify(cuerpo))
  }
})

test("leer: cada falla común llega con su nombre", async () => {
  for (const [respuesta, esperado] of FALLAS_COMUNES) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await leerProyecto(deps(fetchFalso), ID), esperado)
  }
})

// ── volver a guardar ────────────────────────────────────────────────────────

test("guardar: manda el circuito tal cual, sobre la versión que se leyó, y sin nombre", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: { version: 3 } })
  const r = await guardarProyecto(deps(fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 })
  assert.deepEqual(r, { estado: "guardado", version: 3 })
  assert.equal(pedidos.length, 1)
  assert.equal(pedidos[0].method, "PUT")
  assert.equal(pedidos[0].url, `${BASE}/proyectos/${ID}`)
  assert.deepEqual(pedidos[0].headers, { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" })
  // Exactamente estos campos: lo que viaje de más lo rechaza el servidor (400).
  assert.deepEqual(pedidos[0].json, { esquema: 1, irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 })
  assert.equal(pedidos[0].json.irJson, IR_JSON, "el circuito viaja carácter por carácter")
})

test("guardar: el resumen viaja con el salto de línea que acepta la plataforma", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: { version: 2 } })
  await guardarProyecto(deps(fetchFalso), ID, { irJson: IR_JSON, resumen: "Placa: UNO.\r\nPiezas: ninguna todavía.", versionAnterior: 1 })
  assert.equal(pedidos[0].json.resumen, "Placa: UNO.\nPiezas: ninguna todavía.")
  assert.ok(!pedidos[0].body.includes("\\r"), "en el cuerpo que sale no queda ningún retorno de carro")
})

test("guardar: un 200 que no confirma la versión siguiente no es «guardado»", async () => {
  for (const cuerpo of [{ version: 2 }, { version: 4 }, { version: "3" }, {}, { ok: true }, "ok", null, []]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo })
    const r = await guardarProyecto(deps(fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 })
    assert.deepEqual(r, { estado: "respuesta-invalida", detalle: "la plataforma no confirmó la versión nueva" }, JSON.stringify(cuerpo))
  }
})

test("guardar: si otra compu guardó antes, devuelve lo que había y NO reintenta", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 409, cuerpo: CONFLICTO })
  const r = await guardarProyecto(deps(fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 })
  assert.deepEqual(r, { estado: "conflicto", version: 5, actualizado: 1_764_600_000_000, etiquetaCompu: "PC-DE-CASA" })
  assert.equal(pedidos.length, 1)
})

test("guardar: un conflicto que no dice qué había no sirve para mostrárselo al docente", async () => {
  for (const cambio of [{ version: undefined }, { version: 0 }, { actualizado: undefined }, { actualizado: "ayer" }, { etiquetaCompu: undefined }, { etiquetaCompu: 7 }]) {
    const { fetchFalso } = crearFetchFalso({ status: 409, cuerpo: con(CONFLICTO, cambio) })
    const r = await guardarProyecto(deps(fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 })
    assert.equal(r.estado, "respuesta-invalida", JSON.stringify(cambio))
  }
})

test("guardar: «ya no existe», «está en la papelera», «no cabe» y el tope, cada uno con su nombre", async () => {
  const casos = [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { estado: "sin-proyecto" }],
    // Agregado 5: `recuperable` sale «si» sólo con un `true` de verdad. Sin el campo, o con otra cosa, «no-se».
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, { estado: "en-papelera", recuperable: "si" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: false } }, { estado: "en-papelera", recuperable: "no" }],
    [{ status: 410, cuerpo: { error: "en-papelera" } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: "true" } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: 1 } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "irJson" } }, { estado: "no-cabe", campo: "irJson" }],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "resumen" } }, { estado: "no-cabe", campo: "resumen" }],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "esquema" } }, { estado: "no-cabe", campo: "esquema" }],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "nombre" } }, { estado: "no-cabe", campo: "nombre" }],
    [{ status: 422, cuerpo: { error: "tope", de: "proyectos", max: 30 } }, { estado: "tope-de-proyectos", max: 30 }],
    // Lo que se parece pero no es:
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "otro" } }, { estado: "error", http: 422, detalle: "no-cabe" }],
    [{ status: 422, cuerpo: { error: "no-cabe" } }, { estado: "error", http: 422, detalle: "no-cabe" }],
    [{ status: 422, cuerpo: { error: "tope", de: "papelera", max: 30 } }, { estado: "error", http: 422, detalle: "tope" }],
    [{ status: 422, cuerpo: { error: "tope", de: "proyectos" } }, { estado: "error", http: 422, detalle: "tope" }],
    [{ status: 409, cuerpo: { error: "otro" } }, { estado: "error", http: 409, detalle: "otro" }],
    [{ status: 400, cuerpo: { error: "pedido-invalido" } }, { estado: "error", http: 400, detalle: "pedido-invalido" }],
    [{ status: 400, cuerpo: "<html>Bad Request</html>" }, { estado: "error", http: 400, detalle: "HTTP 400" }],
  ]
  for (const [respuesta, esperado] of casos) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await guardarProyecto(deps(fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 }), esperado)
  }
})

test("guardar: lo que no cumple el contrato no sale de la compu", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso()
  const d = deps(fetchFalso)
  const bien = { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 }
  assert.equal((await guardarProyecto(d, ID, { ...bien, versionAnterior: 0 })).estado, "pedido-mal-armado", "con 0 se crea, no se vuelve a guardar")
  assert.equal((await guardarProyecto(d, ID, { ...bien, versionAnterior: -1 })).estado, "pedido-mal-armado")
  assert.equal((await guardarProyecto(d, ID, { ...bien, versionAnterior: 1.5 })).estado, "pedido-mal-armado")
  assert.equal((await guardarProyecto(d, ID, { ...bien, versionAnterior: "2" })).estado, "pedido-mal-armado")
  assert.equal((await guardarProyecto(d, ID, { ...bien, irJson: "no es json" })).estado, "pedido-mal-armado")
  assert.deepEqual(await guardarProyecto(d, ID, { ...bien, irJson: `{"schemaVersion":"1.0.0","x":"${"a".repeat(MAX_LARGO_IR_JSON)}"}` }), { estado: "no-cabe", campo: "irJson" })
  assert.deepEqual(await guardarProyecto(d, ID, { ...bien, resumen: "a".repeat(MAX_LARGO_RESUMEN + 1) }), { estado: "no-cabe", campo: "resumen" })
  assert.deepEqual(await guardarProyecto(d, ID, { ...bien, resumen: "con\ttab" }), { estado: "no-cabe", campo: "resumen" })
  assert.deepEqual(await guardarProyecto(d, ID, { ...bien, resumen: "   " }), { estado: "no-cabe", campo: "resumen" })
  assert.equal(pedidos.length, 0)
})

test("guardar: cada falla común llega con su nombre", async () => {
  for (const [respuesta, esperado] of FALLAS_COMUNES) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await guardarProyecto(deps(fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 }), esperado)
  }
})

// El reintento del volver a guardar (agregado 3 del contrato, obligación 12).
const UNA_MAS = { error: "conflicto", version: 3, actualizado: 1_764_600_000_000, etiquetaCompu: "NOTEBOOK-AULA" }
const RELEIDA = con(LEIDO, { version: 3 })
const A_GUARDAR = { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 }

test("guardar, reintento: si en la cuenta hay justo una versión más y es EXACTAMENTE lo que se mandó, ya estaba guardado", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 409, cuerpo: UNA_MAS }, { status: 200, cuerpo: RELEIDA })
  const r = await guardarProyecto(deps(fetchFalso), ID, A_GUARDAR)
  assert.deepEqual(r, { estado: "ya-guardado", version: 3, nombre: NOMBRE })
  assert.deepEqual(pedidos.map((p) => `${p.method} ${p.url}`), [`PUT ${BASE}/proyectos/${ID}`, `GET ${BASE}/proyectos/${ID}`])
})

test("guardar, reintento: el resumen que se compara es el que viajó, ya normalizado", async () => {
  const { fetchFalso } = crearFetchFalso({ status: 409, cuerpo: UNA_MAS }, { status: 200, cuerpo: con(RELEIDA, { resumen: "uno\ndos" }) })
  const r = await guardarProyecto(deps(fetchFalso), ID, { ...A_GUARDAR, resumen: "uno\r\ndos" })
  assert.equal(r.estado, "ya-guardado")
})

test("guardar, reintento: si lo que hay difiere en UNA cosa, es un conflicto de verdad y se informa lo que hay ahora", async () => {
  const distintos = {
    "un espacio de más en el circuito": { irJson: `${IR_JSON} ` },
    "otro resumen": { resumen: `${RESUMEN}.` },
    "ya hay otra versión más": { version: 4 },
  }
  for (const [caso, cambio] of Object.entries(distintos)) {
    const { fetchFalso } = crearFetchFalso({ status: 409, cuerpo: UNA_MAS }, { status: 200, cuerpo: con(RELEIDA, { ...cambio, etiquetaCompu: "PC-DE-CASA" }) })
    const r = await guardarProyecto(deps(fetchFalso), ID, A_GUARDAR)
    // Con nombre y resumen de lo releído (agregado 7 §4). Sin ellos, el conflicto más
    // común —una sola versión de diferencia— salía sin lo que el 409 directo sí trae:
    // lo encontró la prueba contra el emulador del 5/12/2026.
    assert.deepEqual(r, { estado: "conflicto", version: cambio.version ?? 3, actualizado: 1_764_590_000_000, etiquetaCompu: "PC-DE-CASA", nombre: NOMBRE, resumen: cambio.resumen ?? RESUMEN }, caso)
  }
})

test("guardar, reintento: si no se pudo volver a leer, no es ni «guardado» ni «conflicto»", async () => {
  for (const [respuesta, porque] of [
    [{ status: 500, cuerpo: {} }, "error"],
    [{ lanza: new Error("se cortó") }, "sin-conexion"],
    [{ status: 410, cuerpo: { error: "en-papelera" } }, "en-papelera"],
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, "sin-proyecto"],
  ]) {
    const { fetchFalso } = crearFetchFalso({ status: 409, cuerpo: UNA_MAS }, respuesta)
    assert.deepEqual(await guardarProyecto(deps(fetchFalso), ID, A_GUARDAR), { estado: "sin-comprobar", porque })
  }
})

test("guardar: un conflicto que NO es la versión siguiente no se relee", async () => {
  for (const version of [1, 2, 4, 9]) {
    const { fetchFalso, pedidos } = crearFetchFalso({ status: 409, cuerpo: con(UNA_MAS, { version }) })
    const r = await guardarProyecto(deps(fetchFalso), ID, A_GUARDAR)
    assert.equal(r.estado, "conflicto", `versión ${version}`)
    assert.equal(r.version, version)
    assert.equal(pedidos.length, 1)
  }
})

// ── crear ───────────────────────────────────────────────────────────────────

const NUEVO = { nombre: NOMBRE, irJson: IR_JSON, resumen: RESUMEN }
const CREADO_ANTES = { error: "conflicto", version: 1, actualizado: 1_764_590_000_000, etiquetaCompu: "NOTEBOOK-AULA" }
const RELEIDO = con(LEIDO, { version: 1 })

test("crear: manda versión 0 y el nombre, y devuelve lo que de verdad viajó", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: { version: 1 } })
  const r = await crearProyecto(deps(fetchFalso), ID, { nombre: "  Semáforo de la esquina ", irJson: IR_JSON, resumen: "Placa: UNO.\r\nPiezas: ninguna todavía." })
  assert.deepEqual(r, { estado: "guardado", version: 1, nombre: NOMBRE, resumen: "Placa: UNO.\nPiezas: ninguna todavía.", comprobado: "respuesta" })
  assert.equal(pedidos.length, 1)
  assert.equal(pedidos[0].method, "PUT")
  assert.equal(pedidos[0].url, `${BASE}/proyectos/${ID}`)
  assert.deepEqual(pedidos[0].json, { esquema: 1, irJson: IR_JSON, resumen: "Placa: UNO.\nPiezas: ninguna todavía.", versionAnterior: 0, nombre: NOMBRE })
})

test("crear: un 200 con otra versión que no es la 1 no es «guardado»", async () => {
  for (const cuerpo of [{ version: 2 }, { version: 0 }, {}, "ok"]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo })
    assert.equal((await crearProyecto(deps(fetchFalso), ID, NUEVO)).estado, "respuesta-invalida", JSON.stringify(cuerpo))
  }
})

test("crear, reintento: si ya estaba y es EXACTAMENTE lo que se mandó, quedó guardado y se dice cómo se supo", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 409, cuerpo: CREADO_ANTES }, { status: 200, cuerpo: RELEIDO })
  const r = await crearProyecto(deps(fetchFalso), ID, NUEVO)
  assert.deepEqual(r, { estado: "guardado", version: 1, nombre: NOMBRE, resumen: RESUMEN, comprobado: "relectura" })
  assert.deepEqual(pedidos.map((p) => `${p.method} ${p.url}`), [`PUT ${BASE}/proyectos/${ID}`, `GET ${BASE}/proyectos/${ID}`])
})

test("crear, reintento: si lo que quedó guardado difiere en UNA cosa, no es «guardado»", async () => {
  const distintos = {
    "un espacio de más en el circuito": { irJson: `${IR_JSON} ` },
    "el mismo circuito vuelto a escribir": { irJson: JSON.stringify(JSON.parse(IR_JSON)) },
    "otro resumen": { resumen: `${RESUMEN}.` },
    "ya lo volvieron a guardar": { version: 2 },
  }
  for (const [caso, cambio] of Object.entries(distintos)) {
    const { fetchFalso } = crearFetchFalso({ status: 409, cuerpo: CREADO_ANTES }, { status: 200, cuerpo: con(RELEIDO, cambio) })
    const r = await crearProyecto(deps(fetchFalso), ID, NUEVO)
    assert.equal(r.estado, "conflicto", caso)
    assert.equal(r.etiquetaCompu, "NOTEBOOK-AULA", caso)
    assert.equal(r.version, cambio.version ?? 1, caso)
    // Agregado 7 §4: el conflicto dice nombre y resumen de lo que hay, también por la relectura.
    assert.equal(r.nombre, NOMBRE, caso)
    assert.equal(r.resumen, cambio.resumen ?? RESUMEN, caso)
  }
})

test("crear, reintento: si en el medio lo renombraron desde la web, quedó guardado y se informa el nombre que tiene", async () => {
  // Renombrar no cambia la versión ni el circuito. Decir «no es lo que mandé» sería falso.
  const { fetchFalso } = crearFetchFalso({ status: 409, cuerpo: CREADO_ANTES }, { status: 200, cuerpo: con(RELEIDO, { nombre: "Semáforo (corregido)" }) })
  const r = await crearProyecto(deps(fetchFalso), ID, NUEVO)
  assert.deepEqual(r, { estado: "guardado", version: 1, nombre: "Semáforo (corregido)", resumen: RESUMEN, comprobado: "relectura" })
})

test("un conflicto o una lista con la compu sin nombre valen: la plataforma acepta una etiqueta vacía", async () => {
  // Lo avisó la sesión de la plataforma: el canje de hoy acepta una etiqueta vacía.
  // Exigir texto no vacío trataría un conflicto real como una respuesta inválida.
  const conflicto = crearFetchFalso({ status: 409, cuerpo: con(CONFLICTO, { etiquetaCompu: "" }) })
  assert.deepEqual(await guardarProyecto(deps(conflicto.fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 }), { estado: "conflicto", version: 5, actualizado: 1_764_600_000_000, etiquetaCompu: "" })
  const lista = crearFetchFalso({ status: 200, cuerpo: { proyectos: [con(ITEM, { etiquetaCompu: "" })], tope: 30 } })
  assert.equal((await listarProyectos(deps(lista.fetchFalso))).estado, "ok")
  const leido = crearFetchFalso({ status: 200, cuerpo: con(LEIDO, { etiquetaCompu: "" }) })
  assert.equal((await leerProyecto(deps(leido.fetchFalso), ID)).estado, "ok")
})

test("crear, reintento: si no se pudo volver a leer, no dice ni «guardado» ni «no guardado»", async () => {
  const casos = [
    [{ status: 500, cuerpo: { error: "interno" } }, "error"],
    [{ lanza: Object.assign(new Error("se cortó"), { name: "TypeError" }) }, "sin-conexion"],
    [{ status: 401, cuerpo: { error: "sesion-invalida" } }, "sesion-invalida"],
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, "sin-proyecto"],
    [{ status: 410, cuerpo: { error: "en-papelera" } }, "en-papelera"],
    [{ status: 200, cuerpo: con(RELEIDO, { id: OTRO_ID }) }, "respuesta-invalida"],
  ]
  for (const [respuesta, porque] of casos) {
    const { fetchFalso } = crearFetchFalso({ status: 409, cuerpo: CREADO_ANTES }, respuesta)
    assert.deepEqual(await crearProyecto(deps(fetchFalso), ID, NUEVO), { estado: "sin-comprobar", porque })
  }
})

test("crear: un conflicto en una versión mayor que 1 no es este crear y no se vuelve a leer", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 409, cuerpo: CONFLICTO })
  assert.deepEqual(await crearProyecto(deps(fetchFalso), ID, NUEVO), { estado: "conflicto", version: 5, actualizado: 1_764_600_000_000, etiquetaCompu: "PC-DE-CASA" })
  assert.equal(pedidos.length, 1)
})

test("crear: sobre un id que está en la papelera, sobre el tope y con un «no existe» que no corresponde", async () => {
  const casos = [
    // Agregado 5: `recuperable` sale «si» sólo con un `true` de verdad. Sin el campo, o con otra cosa, «no-se».
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, { estado: "en-papelera", recuperable: "si" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: false } }, { estado: "en-papelera", recuperable: "no" }],
    [{ status: 410, cuerpo: { error: "en-papelera" } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: "true" } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: 1 } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 422, cuerpo: { error: "tope", de: "proyectos", max: 30 } }, { estado: "tope-de-proyectos", max: 30 }],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "nombre" } }, { estado: "no-cabe", campo: "nombre" }],
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { estado: "respuesta-invalida", detalle: "la plataforma dijo que el proyecto no existe al crearlo" }],
  ]
  for (const [respuesta, esperado] of casos) {
    const { fetchFalso, pedidos } = crearFetchFalso(respuesta)
    assert.deepEqual(await crearProyecto(deps(fetchFalso), ID, NUEVO), esperado)
    assert.equal(pedidos.length, 1)
  }
})

test("crear: un nombre, un circuito o un resumen que no cumplen no salen de la compu", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso()
  const d = deps(fetchFalso)
  assert.deepEqual(await crearProyecto(d, ID, { ...NUEVO, nombre: "   " }), { estado: "no-cabe", campo: "nombre" })
  assert.deepEqual(await crearProyecto(d, ID, { ...NUEVO, nombre: "a".repeat(MAX_LARGO_NOMBRE + 1) }), { estado: "no-cabe", campo: "nombre" })
  assert.deepEqual(await crearProyecto(d, ID, { ...NUEVO, nombre: "dos\nlíneas" }), { estado: "no-cabe", campo: "nombre" })
  assert.equal((await crearProyecto(d, ID, { ...NUEVO, irJson: "[]" })).estado, "pedido-mal-armado")
  assert.deepEqual(await crearProyecto(d, ID, { ...NUEVO, resumen: "" }), { estado: "no-cabe", campo: "resumen" })
  assert.equal(pedidos.length, 0)
})

test("crear: cada falla común llega con su nombre", async () => {
  for (const [respuesta, esperado] of FALLAS_COMUNES) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await crearProyecto(deps(fetchFalso), ID, NUEVO), esperado)
  }
})

// ── renombrar ───────────────────────────────────────────────────────────────

test("renombrar: manda sólo el nombre, ya sin las puntas, a la ruta del nombre", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: { nombre: "Alarma del taller" } })
  const r = await renombrarProyecto(deps(fetchFalso), ID, "  Alarma del taller ")
  assert.deepEqual(r, { estado: "renombrado", nombre: "Alarma del taller" })
  assert.equal(pedidos[0].method, "PUT")
  assert.equal(pedidos[0].url, `${BASE}/proyectos/${ID}/nombre`)
  assert.deepEqual(pedidos[0].json, { nombre: "Alarma del taller" })
})

test("renombrar: si la plataforma no devuelve el mismo nombre, no es «renombrado»", async () => {
  for (const cuerpo of [{ nombre: "Alarma" }, { nombre: "alarma del taller" }, { nombre: " Alarma del taller" }, {}, { ok: true }, "ok"]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo })
    const r = await renombrarProyecto(deps(fetchFalso), ID, "Alarma del taller")
    assert.deepEqual(r, { estado: "respuesta-invalida", detalle: "la plataforma no confirmó el nombre nuevo" }, JSON.stringify(cuerpo))
  }
})

test("renombrar: cada respuesta con su nombre, y un nombre que no cumple no sale de la compu", async () => {
  const casos = [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { estado: "sin-proyecto" }],
    // Agregado 5: `recuperable` sale «si» sólo con un `true` de verdad. Sin el campo, o con otra cosa, «no-se».
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, { estado: "en-papelera", recuperable: "si" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: false } }, { estado: "en-papelera", recuperable: "no" }],
    [{ status: 410, cuerpo: { error: "en-papelera" } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: "true" } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: 1 } }, { estado: "en-papelera", recuperable: "no-se" }],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "nombre" } }, { estado: "no-cabe", campo: "nombre" }],
    [{ status: 422, cuerpo: { error: "no-cabe", campo: "resumen" } }, { estado: "error", http: 422, detalle: "no-cabe" }],
    ...FALLAS_COMUNES,
  ]
  for (const [respuesta, esperado] of casos) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await renombrarProyecto(deps(fetchFalso), ID, "Alarma"), esperado)
  }
  const { fetchFalso, pedidos } = crearFetchFalso()
  assert.deepEqual(await renombrarProyecto(deps(fetchFalso), ID, "con\ttab"), { estado: "no-cabe", campo: "nombre" })
  assert.equal(pedidos.length, 0)
})

// ── papelera ────────────────────────────────────────────────────────────────

test("papelera: pide el borrado y devuelve hasta cuándo se puede recuperar", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: { enPapelera: true, purgarEn: 1_767_182_000_000 } })
  const r = await mandarAPapelera(deps(fetchFalso), ID)
  assert.deepEqual(r, { estado: "en-papelera", purgarEn: 1_767_182_000_000 })
  assert.equal(pedidos[0].method, "DELETE")
  assert.equal(pedidos[0].url, `${BASE}/proyectos/${ID}`)
  assert.equal(pedidos[0].body, undefined)
})

test("papelera: un 200 que no confirma que quedó en la papelera no se da por hecho", async () => {
  for (const cuerpo of [{ enPapelera: false, purgarEn: 1 }, { purgarEn: 1_767_182_000_000 }, { enPapelera: true }, { enPapelera: true, purgarEn: 0 }, { enPapelera: true, purgarEn: "en un mes" }, { enPapelera: "sí", purgarEn: 1 }, { borrada: true }, {}, "ok"]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo })
    assert.deepEqual(await mandarAPapelera(deps(fetchFalso), ID), { estado: "respuesta-invalida", detalle: "la plataforma no confirmó que quedó en la papelera" }, JSON.stringify(cuerpo))
  }
})

test("papelera: «no existe» y «papelera llena», cada uno con su nombre", async () => {
  const casos = [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { estado: "sin-proyecto" }],
    [{ status: 422, cuerpo: { error: "tope", de: "papelera", max: 30 } }, { estado: "papelera-llena", max: 30 }],
    // El tope de proyectos no es el de la papelera.
    [{ status: 422, cuerpo: { error: "tope", de: "proyectos", max: 30 } }, { estado: "error", http: 422, detalle: "tope" }],
    [{ status: 422, cuerpo: { error: "tope", de: "papelera" } }, { estado: "error", http: 422, detalle: "tope" }],
    ...FALLAS_COMUNES,
  ]
  for (const [respuesta, esperado] of casos) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await mandarAPapelera(deps(fetchFalso), ID), esperado)
  }
})

// ── el token ────────────────────────────────────────────────────────────────

test("el token no aparece en nada de lo que devuelven estas funciones", async () => {
  const respuestas = [
    { status: 500, cuerpo: { error: TOKEN } },
    { status: 200, cuerpo: `eco: ${TOKEN}` },
    { lanza: new Error(`fallé con Bearer ${TOKEN}`) },
  ]
  for (const respuesta of respuestas) {
    for (const llamar of [
      (d) => listarProyectos(d),
      (d) => leerProyecto(d, ID),
      (d) => guardarProyecto(d, ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 1 }),
      (d) => renombrarProyecto(d, ID, "Alarma"),
      (d) => mandarAPapelera(d, ID),
    ]) {
      const { fetchFalso } = crearFetchFalso(respuesta)
      const r = await llamar(deps(fetchFalso))
      // El único caso donde el texto del servidor pasa es el CÓDIGO de un error
      // (vocabulario cerrado de la plataforma). Un servidor que devuelva el token
      // como código es un servidor roto, no algo que este lado pueda tapar; lo que
      // sí se comprueba es que un cuerpo libre o un error de red no lo arrastran.
      if (respuesta.status === 500) continue
      assert.ok(!JSON.stringify(r).includes(TOKEN), JSON.stringify(r))
    }
  }
})

test("papelera: un 410 no es «quedó en la papelera»: el proyecto ya no está entre los activos, y dice si se puede recuperar", async () => {
  // Agregado 5 del contrato. Un proyecto que se está borrando contesta 410 al DELETE.
  for (const [cuerpo, recuperable] of [
    [{ error: "en-papelera", recuperable: false }, "no"],
    [{ error: "en-papelera", recuperable: true }, "si"],
    [{ error: "en-papelera" }, "no-se"],
  ]) {
    const { fetchFalso } = crearFetchFalso({ status: 410, cuerpo })
    assert.deepEqual(await mandarAPapelera(deps(fetchFalso), ID), { estado: "ya-no-esta", recuperable })
  }
  const otro = crearFetchFalso({ status: 410, cuerpo: { error: "otra-cosa" } })
  assert.equal((await mandarAPapelera(deps(otro.fetchFalso), ID)).estado, "error")
})


// ── historial de versiones (agregado 7, cerrado el 4/12/2026) ───────────────
//
// Lo mismo que arriba: contra un `fetch` falso que responde lo que dice el agregado.
// Ninguna de estas rutas está publicada al escribir esto.

const VERSIONES = {
  versiones: [
    { version: 4, actualizado: 1_764_590_000_000, etiquetaCompu: "NOTEBOOK-AULA", resumen: "Placa: ESP32 DevKit.\nPiezas (2): LED, Pulsador." },
    { version: 3, actualizado: 1_764_580_000_000, etiquetaCompu: "PC-DE-CASA", resumen: RESUMEN },
  ],
  tope: 10,
}
const VERSION_3 = { esquema: 1, id: ID, version: 3, irJson: IR_JSON, irEsquema: "1.0.0", resumen: RESUMEN, actualizado: 1_764_580_000_000, etiquetaCompu: "PC-DE-CASA" }

test("versiones: pide la lista de ese proyecto y la devuelve tal cual, la más nueva primero", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: VERSIONES })
  assert.deepEqual(await listarVersiones(deps(fetchFalso), ID), { estado: "ok", versiones: VERSIONES.versiones, tope: 10 })
  assert.equal(pedidos.length, 1)
  assert.equal(pedidos[0].method, "GET")
  assert.equal(pedidos[0].url, `${BASE}/proyectos/${ID}/versiones`)
  assert.deepEqual(pedidos[0].headers, { Authorization: `Bearer ${TOKEN}` })
  const vacia = crearFetchFalso({ status: 200, cuerpo: { versiones: [], tope: 10 } })
  assert.deepEqual(await listarVersiones(deps(vacia.fetchFalso), ID), { estado: "ok", versiones: [], tope: 10 }, "sin historial no es un error")
})

test("versiones: «no existe» y «en la papelera» sólo con su código", async () => {
  const casos = [
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { estado: "sin-proyecto" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, { estado: "en-papelera", recuperable: "si" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: false } }, { estado: "en-papelera", recuperable: "no" }],
    [{ status: 404, cuerpo: "<html>Not Found</html>" }, { estado: "error", http: 404, detalle: "HTTP 404" }],
    // Una plataforma sin el agregado 7 contesta así a esta ruta: es un error, no «sin historial».
    [{ status: 404, cuerpo: { error: "ruta-desconocida" } }, { estado: "error", http: 404, detalle: "ruta-desconocida" }],
  ]
  for (const [respuesta, esperado] of casos) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await listarVersiones(deps(fetchFalso), ID), esperado)
  }
})

test("versiones: con UN renglón roto, o fuera de orden, la lista entera no se entiende", async () => {
  const [v4, v3] = VERSIONES.versiones
  const rotos = [
    [con(v4, { version: 0 }), v3],
    [con(v4, { version: 4.5 }), v3],
    [con(v4, { version: MAX_NUMERO_DE_VERSION + 1 }), v3],
    [con(v4, { actualizado: undefined }), v3],
    [con(v4, { etiquetaCompu: 7 }), v3],
    [con(v4, { resumen: undefined }), v3],
    [v4, "no soy una versión"],
    // De la más vieja a la más nueva: elegir sobre eso es elegir mal.
    [v3, v4],
    // Repetida.
    [v4, v4],
  ]
  for (const versiones of rotos) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: { versiones, tope: 10 } })
    assert.equal((await listarVersiones(deps(fetchFalso), ID)).estado, "respuesta-invalida", JSON.stringify(versiones).slice(0, 80))
  }
  for (const cuerpo of [con(VERSIONES, { tope: undefined }), con(VERSIONES, { tope: 0 }), con(VERSIONES, { versiones: {} }), []]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo })
    assert.equal((await listarVersiones(deps(fetchFalso), ID)).estado, "respuesta-invalida")
  }
})

test("versiones: un id con otra forma no sale de la compu", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso()
  assert.equal((await listarVersiones(deps(fetchFalso), "corto")).estado, "pedido-mal-armado")
  assert.equal(pedidos.length, 0)
})

test("versiones: cada falla común llega con su nombre", async () => {
  for (const [respuesta, esperado] of FALLAS_COMUNES) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await listarVersiones(deps(fetchFalso), ID), esperado)
  }
})

test("leer una versión: pide esa y devuelve su circuito carácter por carácter", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso({ status: 200, cuerpo: VERSION_3 })
  const r = await leerVersion(deps(fetchFalso), ID, 3)
  assert.equal(pedidos[0].method, "GET")
  assert.equal(pedidos[0].url, `${BASE}/proyectos/${ID}/versiones/3`)
  assert.deepEqual(r, { estado: "ok", version: { id: ID, version: 3, irJson: IR_JSON, irEsquema: "1.0.0", resumen: RESUMEN, actualizado: 1_764_580_000_000, etiquetaCompu: "PC-DE-CASA" } })
  assert.equal(r.version.irJson, IR_JSON)
})

test("leer una versión: «no está», «no existe» y «en la papelera» sólo con su código", async () => {
  const casos = [
    [{ status: 404, cuerpo: { error: "sin-version" } }, { estado: "sin-version" }],
    [{ status: 404, cuerpo: { error: "sin-proyecto" } }, { estado: "sin-proyecto" }],
    [{ status: 410, cuerpo: { error: "en-papelera", recuperable: true } }, { estado: "en-papelera", recuperable: "si" }],
    [{ status: 404, cuerpo: "<html>Not Found</html>" }, { estado: "error", http: 404, detalle: "HTTP 404" }],
    [{ status: 404, cuerpo: { error: "ruta-desconocida" } }, { estado: "error", http: 404, detalle: "ruta-desconocida" }],
    // El código en otro número no vale.
    [{ status: 410, cuerpo: { error: "sin-version" } }, { estado: "error", http: 410, detalle: "sin-version" }],
  ]
  for (const [respuesta, esperado] of casos) {
    const { fetchFalso } = crearFetchFalso(respuesta)
    assert.deepEqual(await leerVersion(deps(fetchFalso), ID, 3), esperado)
  }
})

test("leer una versión: si vuelve OTRO proyecto u OTRA versión, no se usa", async () => {
  for (const [cambio, detalle] of [[{ id: OTRO_ID }, "la plataforma devolvió otro proyecto"], [{ version: 4 }, "la plataforma devolvió otra versión"]]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: con(VERSION_3, cambio) })
    assert.deepEqual(await leerVersion(deps(fetchFalso), ID, 3), { estado: "respuesta-invalida", detalle })
  }
  const nuevo = crearFetchFalso({ status: 200, cuerpo: con(VERSION_3, { esquema: 2 }) })
  assert.deepEqual(await leerVersion(deps(nuevo.fetchFalso), ID, 3), { estado: "esquema-desconocido", esquema: "2" })
})

test("leer una versión: con UN campo que falta o tiene otro tipo, no hay versión", async () => {
  for (const cambio of [{ esquema: undefined }, { irJson: undefined }, { irJson: 5 }, { irEsquema: undefined }, { resumen: undefined }, { actualizado: undefined }, { actualizado: 0 }, { etiquetaCompu: undefined }]) {
    const { fetchFalso } = crearFetchFalso({ status: 200, cuerpo: con(VERSION_3, cambio) })
    assert.equal((await leerVersion(deps(fetchFalso), ID, 3)).estado, "respuesta-invalida", JSON.stringify(cambio))
  }
})

test("leer una versión: un número con otra forma no sale de la compu", async () => {
  const { fetchFalso, pedidos } = crearFetchFalso()
  for (const n of [0, -1, 1.5, MAX_NUMERO_DE_VERSION + 1, "3", NaN]) {
    assert.equal((await leerVersion(deps(fetchFalso), ID, n)).estado, "pedido-mal-armado", String(n))
  }
  assert.equal((await leerVersion(deps(fetchFalso), "corto", 3)).estado, "pedido-mal-armado")
  assert.equal(pedidos.length, 0)
})

test("conflicto con nombre y resumen (agregado 7 §4): se leen si vienen bien, y si no se ignoran", async () => {
  // versionAnterior 2 contra un 5: un conflicto de verdad. Con 4 contra 5 entra el camino del
  // reintento (obligación 12), que relee antes de decir nada: no es lo que se prueba acá.
  const completo = crearFetchFalso({ status: 409, cuerpo: { ...CONFLICTO, nombre: "Semáforo", resumen: "Placa: ESP32." } })
  assert.deepEqual(await guardarProyecto(deps(completo.fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 }), {
    estado: "conflicto", version: 5, actualizado: 1_764_600_000_000, etiquetaCompu: "PC-DE-CASA", nombre: "Semáforo", resumen: "Placa: ESP32.",
  })
  // Con otra forma no se inventa nada, y el conflicto sigue sirviendo con los tres campos.
  const raro = crearFetchFalso({ status: 409, cuerpo: { ...CONFLICTO, nombre: "", resumen: 7 } })
  assert.deepEqual(await guardarProyecto(deps(raro.fetchFalso), ID, { irJson: IR_JSON, resumen: RESUMEN, versionAnterior: 2 }), {
    estado: "conflicto", version: 5, actualizado: 1_764_600_000_000, etiquetaCompu: "PC-DE-CASA",
  })
})
