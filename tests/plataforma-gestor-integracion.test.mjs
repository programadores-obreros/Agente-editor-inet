// El gestor de proyectos del bot contra el EMULADOR de la plataforma Tecnia Lab.
// Corre con:
//   TECNIA_EMULADOR_SESIONES=/ruta/al/sesiones.json node --test tests/plataforma-gestor-integracion.test.mjs
//
// POR QUÉ EXISTE. Los otros tests de `plataforma/` prueban este lado contra un
// `fetch` falso que responde lo que dice el contrato. Eso prueba que el bot hace lo
// acordado; no prueba que la plataforma conteste así. Este archivo es la otra
// mitad: el cliente y el gestor de verdad, con `fetch` de verdad, contra las
// funciones de la plataforma corriendo en su emulador.
//
// SIN LA VARIABLE NO CORRE, Y LO DICE. No corre en CI ni en la suite de todos los
// días: necesita el emulador del repo de la plataforma levantado. Cada test se
// saltea con el motivo escrito. Un salteo NO es un verde: quien lea «0 fallas» sin
// mirar los salteados no probó la integración.
//
// SÓLO HABLA CON ESTA MÁQUINA. Antes de mandar nada comprueba que la dirección sea
// `http://127.0.0.1` o `http://localhost`. Con cualquier otra, falla: este archivo
// crea y manda a la papelera proyectos, y no tiene que poder hacerlo en la
// plataforma real por un archivo de sesiones equivocado.
//
// CÓMO SE CONSIGUE EL ARCHIVO. En el repo de la plataforma (`sgi-cenet`), con los
// emuladores de auth, firestore y functions levantados:
//   node seed/bot-sesion-emulador.mjs > /ruta/al/sesiones.json
// Da la dirección de la API, dos sesiones del MISMO docente (dos compus) y una de
// OTRO docente. Los detalles de cómo se siembran viven allá y no se copian acá.
//
// QUÉ HACER CON UN ROJO. Si la plataforma contesta distinto de lo que este lado
// espera, es un hallazgo: se escribe, y se decide contra el contrato cuál de los
// dos lados está mal. No se adapta este archivo para que dé verde.
//
// HISTORIA DE LA PRIMERA CORRIDA (2/12/2026, emulador de sgi-cenet en f579241).
// Hubo tres rojos y ninguno era de la plataforma ni del bot: los tres eran de este
// archivo o de cómo se lo corrió.
//   - Esperaba que este lado RECHAZARA un resumen con retorno de carro. No lo
//     rechaza: lo arregla antes de mandar (agregado 1 del contrato).
//   - Esperaba 201 al crear. El contrato dice 200, y la plataforma contesta 200.
//   - Corrido dos veces seguidas con las mismas sesiones, la plataforma contesta 429
//     (60 pedidos por minuto por sesión). Hay que sembrar sesiones nuevas antes de
//     cada corrida. De paso se vio que el bot dice bien ese 429: «la plataforma
//     pidió esperar un momento», sin dar nada por guardado.

// UN ARCHIVO POR VEZ, CADA UNO CON SESIONES NUEVAS. Corrido junto con
// `plataforma-gestor-circuito-real-integracion.test.mjs` y las mismas sesiones, entre
// los dos pasan los 60 pedidos por minuto y aparece un 429 (visto el 3/12/2026).
//
// DESDE EL 3/12/2026 PIDE LA ETAPA 3 DE LA PLATAFORMA (`sgi-cenet` en `dd4ce6d` o
// posterior): el 410 tiene que traer `recuperable` (agregado 5 del contrato). Contra
// un emulador con la etapa 2 sola, la prueba de la papelera da rojo, y está bien que
// lo dé: el bot ya no promete recuperar sin que la plataforma lo diga.

import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const VARIABLE = "TECNIA_EMULADOR_SESIONES"
const SIN_EMULADOR = `no está definida ${VARIABLE}: esta prueba necesita el emulador de la plataforma (ver el encabezado del archivo). NO se probó la integración.`

const { crearGestor } = await import(join(REPO, "opencode/plataforma/gestor-proyectos.ts"))
const { leerAnotado, huellaDe } = await import(join(REPO, "opencode/plataforma/proyecto-en-cuenta.ts"))
const { guardarSesionLocal } = await import(join(REPO, "opencode/plataforma/sesion-local.ts"))
const remotos = await import(join(REPO, "opencode/plataforma/proyectos-remotos.ts"))

/** Lee el archivo de sesiones y comprueba que apunte a esta máquina. `null` si no hay variable. */
function leerSesiones() {
  const ruta = process.env[VARIABLE]?.trim()
  if (!ruta) return null
  const doc = JSON.parse(readFileSync(ruta, "utf8"))
  const url = new URL(doc.botApi)
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`la dirección del archivo de sesiones (${url.origin}) no es de esta máquina: no corro`)
  }
  assert.equal(doc.docente.sesiones.length, 2, "hacen falta dos sesiones del mismo docente")
  assert.ok(doc.otroDocente.sesiones.length >= 1, "hace falta una sesión de otro docente")
  return doc
}

const sesiones = leerSesiones()
const API = sesiones ? sesiones.botApi.replace(/\/$/, "") : ""

const IR_1 = '{"componentes":[],"id":"activo","placa":"esp32-devkit-v1","revision":1,"schemaVersion":"1.0.0"}'
const IR_2 = '{"componentes":[],"id":"activo","placa":"esp32-devkit-v1","revision":2,"schemaVersion":"1.0.0"}'
const IR_3 = '{"componentes":[],"id":"activo","placa":"arduino-uno","revision":3,"schemaVersion":"1.0.0"}'
const RESUMEN = "Placa: ESP32 DevKit.\nPiezas: ninguna todavía.\nEstado: Todavía le falta algo."
const decirFecha = (ms) => `<${ms}>`

/** Una «compu»: su carpeta de configuración con una sesión, y una carpeta de proyecto. */
function compu(t, email, sesion, { dirDatos } = {}) {
  const raiz = mkdtempSync(join(tmpdir(), "tecnia-integracion-"))
  t.after(() => rmSync(raiz, { recursive: true, force: true }))
  const carpeta = join(raiz, "config")
  const datos = dirDatos ?? join(raiz, "proyecto", ".tecnia-vista-fisica")
  mkdirSync(carpeta, { recursive: true })
  mkdirSync(datos, { recursive: true })
  assert.equal(guardarSesionLocal({ token: sesion.token, cuenta: { nombre: "Docente", email }, base: API }, carpeta).estado, "guardada")
  const estado = { irJson: IR_1, copias: [] }
  const gestor = crearGestor({
    fetch: (url, init) => fetch(url, init),
    api: API,
    carpeta,
    dirDatos: datos,
    leerCircuito: () => ({ estado: "ok", irJson: estado.irJson, resumen: RESUMEN, vacio: false }),
    respaldar: (irJson) => {
      estado.copias.push(irJson)
      return { estado: "ok", ruta: `copia-${estado.copias.length}.json` }
    },
    // Como el motor de verdad: lo que queda en la carpeta es el mismo circuito con OTRO
    // número de revisión, así que su texto no es el que vino de la cuenta.
    reemplazarCircuito: (irJson) => {
      estado.irJson = irJson.replace(/"revision":\d+/, '"revision":77')
      return { estado: "ok", irJson: estado.irJson }
    },
    decirFecha,
    ahora: () => Date.now(),
  })
  const conSesion = { fetch: (url, init) => fetch(url, init), base: API, token: async () => sesion.token }
  return { gestor, estado, dirDatos: datos, conSesion, etiqueta: sesion.etiqueta }
}

/** Un nombre que no choque con corridas anteriores sobre el mismo emulador. */
const nombreUnico = (base) => `${base} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

test("integración: guardar por primera vez deja el circuito en la cuenta carácter por carácter", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  const nombre = nombreUnico("Semáforo")
  assert.match(await a.gestor.guardar({ nombre }), new RegExp(`^Guardé el proyecto «${nombre}» en la cuenta\\. La plataforma lo confirmó\\.`))
  const anotado = leerAnotado(a.dirDatos).guardado
  assert.equal(anotado.version, 1)
  assert.equal(anotado.huella, huellaDe(IR_1))

  const leido = await remotos.leerProyecto(a.conSesion, anotado.proyectoId)
  assert.equal(leido.estado, "ok")
  assert.equal(leido.proyecto.irJson, IR_1, "la plataforma devuelve el mismo texto que recibió")
  assert.equal(leido.proyecto.resumen, RESUMEN)
  assert.equal(leido.proyecto.nombre, nombre)
  assert.equal(leido.proyecto.version, 1)
  assert.equal(leido.proyecto.etiquetaCompu, a.etiqueta, "la compu la pone la plataforma, de la sesión")

  const lista = await remotos.listarProyectos(a.conSesion)
  assert.equal(lista.estado, "ok")
  const enLista = lista.proyectos.find((p) => p.id === anotado.proyectoId)
  assert.ok(enLista, "el proyecto recién creado aparece en la lista")
  assert.equal(enLista.irEsquema, "1.0.0")
  assert.match(await a.gestor.listar(), new RegExp(`${nombre} — es el que está abierto en esta carpeta`))
})

test("integración: sin cambios, el bot le pregunta a la plataforma y confirma que es lo mismo", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  const nombre = nombreUnico("Sin cambios")
  await a.gestor.guardar({ nombre })
  assert.equal(await a.gestor.guardar(), `«${nombre}» ya está guardado en la cuenta y es igual al circuito de esta carpeta; lo confirmé recién con la plataforma. No hizo falta guardar nada.`)
  assert.equal(leerAnotado(a.dirDatos).guardado.version, 1, "no subió la versión por un guardado sin cambios")
})

test("integración: dos compus del mismo docente; la segunda no pisa, ve el conflicto, y recién con «pisar» escribe", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  const nombre = nombreUnico("Dos compus")
  await a.gestor.guardar({ nombre })
  const id = leerAnotado(a.dirDatos).guardado.proyectoId

  // La compu B abre la MISMA carpeta de proyecto (como si se la hubiera llevado en un pendrive).
  const b = compu(t, sesiones.docente.email, sesiones.docente.sesiones[1], { dirDatos: a.dirDatos })

  // A cambia el circuito y guarda: versión 2.
  a.estado.irJson = IR_2
  assert.match(await a.gestor.guardar(), /^Guardé los cambios/)
  // B se quedó con lo anotado en la versión 1... pero comparte la carpeta, así que
  // se le repone lo que tenía antes de que A guardara, para simular dos carpetas.
  const { anotar } = await import(join(REPO, "opencode/plataforma/proyecto-en-cuenta.ts"))
  const deA = leerAnotado(a.dirDatos).guardado
  anotar(b.dirDatos, { guardado: { ...deA, version: 1, huella: huellaDe(IR_1) } })

  b.estado.irJson = IR_3
  const conflicto = await b.gestor.guardar()
  assert.match(conflicto, new RegExp(`^NO guardé nada: en la cuenta hay una versión de «${nombre}» más nueva`))
  assert.match(conflicto, new RegExp(`desde la compu «${a.etiqueta}»`))
  assert.equal((await remotos.leerProyecto(b.conSesion, id)).proyecto.irJson, IR_2, "lo de A sigue intacto")

  assert.match(await b.gestor.guardar({ pisar: true }), /^Guardé los cambios/)
  const final = await remotos.leerProyecto(a.conSesion, id)
  assert.equal(final.proyecto.irJson, IR_3)
  assert.equal(final.proyecto.version, 3)
  assert.equal(final.proyecto.etiquetaCompu, b.etiqueta)
})

test("integración: un guardado que ya había entrado se reconoce al reintentar, no se muestra como conflicto", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  const nombre = nombreUnico("Reintento")
  await a.gestor.guardar({ nombre })
  const id = leerAnotado(a.dirDatos).guardado.proyectoId

  // El guardado entra «por atrás», como si la respuesta se hubiera perdido: la
  // plataforma queda en la versión 2 y la carpeta sigue creyendo que está en la 1.
  a.estado.irJson = IR_2
  const directo = await remotos.guardarProyecto(a.conSesion, id, { irJson: IR_2, resumen: RESUMEN, versionAnterior: 1 })
  assert.deepEqual(directo, { estado: "guardado", version: 2 })

  const texto = await a.gestor.guardar()
  assert.match(texto, /^Guardé los cambios de «.*» en la cuenta; un intento anterior ya los había guardado/)
  assert.equal(leerAnotado(a.dirDatos).guardado.version, 2)
  assert.equal((await remotos.leerProyecto(a.conSesion, id)).proyecto.version, 2, "el reintento no escribió de nuevo")
})

test("integración: renombrar, y la papelera vista desde el bot", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  const nombre = nombreUnico("Para renombrar")
  await a.gestor.guardar({ nombre })
  const id = leerAnotado(a.dirDatos).guardado.proyectoId
  const antes = (await remotos.leerProyecto(a.conSesion, id)).proyecto

  const nuevo = nombreUnico("Renombrado")
  assert.equal(await a.gestor.renombrar(`  ${nuevo}  `), `El proyecto ahora se llama «${nuevo}» en la cuenta; la plataforma lo confirmó.`)
  const despues = (await remotos.leerProyecto(a.conSesion, id)).proyecto
  assert.equal(despues.nombre, nuevo)
  assert.equal(despues.version, antes.version, "renombrar no cambia la versión")
  assert.equal(despues.actualizado, antes.actualizado, "ni la fecha del circuito")
  assert.equal(despues.irJson, antes.irJson)

  const texto = await a.gestor.papelera()
  assert.match(texto, /^El proyecto quedó en la papelera de la cuenta\. NO está borrado/)
  // Agregado 5: la plataforma dice que desde la papelera todavía se puede recuperar.
  assert.deepEqual(await remotos.leerProyecto(a.conSesion, id), { estado: "en-papelera", recuperable: "si" })
  assert.ok(!(await remotos.listarProyectos(a.conSesion)).proyectos.some((p) => p.id === id), "la lista sólo trae los activos")
  // Mandarlo de nuevo no reinicia el plazo ni da error.
  const otra = await remotos.mandarAPapelera(a.conSesion, id)
  assert.equal(otra.estado, "en-papelera")
  // Y desde la carpeta, guardar lo dice en vez de «ya está».
  assert.match(await a.gestor.guardar(), /está en la papelera de la cuenta/)
  a.estado.irJson = IR_2
  const conCambios = await a.gestor.guardar()
  assert.match(conCambios, /^No guardé nada: «.*» está en la papelera de la cuenta/)
  assert.match(conCambios, /Se recupera desde la plataforma, en «Mis proyectos guardados»/, "con `recuperable: true` el bot sí puede prometerlo")
})

test("integración: otro docente no ve ni toca los proyectos del primero", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  await a.gestor.guardar({ nombre: nombreUnico("Privado") })
  const id = leerAnotado(a.dirDatos).guardado.proyectoId

  const otro = compu(t, sesiones.otroDocente.email, sesiones.otroDocente.sesiones[0])
  assert.deepEqual(await remotos.leerProyecto(otro.conSesion, id), { estado: "sin-proyecto" }, "para otra cuenta, ese proyecto no existe")
  assert.ok(!(await remotos.listarProyectos(otro.conSesion)).proyectos.some((p) => p.id === id))
  assert.deepEqual(await remotos.renombrarProyecto(otro.conSesion, id, "Robado"), { estado: "sin-proyecto" })
  assert.deepEqual(await remotos.mandarAPapelera(otro.conSesion, id), { estado: "sin-proyecto" })
  assert.deepEqual(await remotos.guardarProyecto(otro.conSesion, id, { irJson: IR_3, resumen: RESUMEN, versionAnterior: 1 }), { estado: "sin-proyecto" })

  const intacto = (await remotos.leerProyecto(a.conSesion, id)).proyecto
  assert.equal(intacto.irJson, IR_1)
  assert.equal(intacto.version, 1)
})

test("integración: la carpeta de un docente, abierta con la cuenta de otro, no cuenta como guardada", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  await a.gestor.guardar({ nombre: nombreUnico("En pendrive") })
  const colega = compu(t, sesiones.otroDocente.email, sesiones.otroDocente.sesiones[0], { dirDatos: a.dirDatos })
  const texto = await colega.gestor.guardar()
  assert.match(texto, /^Ojo: esta carpeta tiene anotado un proyecto guardado con OTRA cuenta/)
  assert.match(texto, /hace falta un nombre/)
})

test("integración: la plataforma rechaza lo mismo que este lado rechaza antes de mandar", { skip: sesiones ? false : SIN_EMULADOR }, async () => {
  // Se manda por debajo del cliente, para ver qué dice la plataforma de lo que el
  // cliente nunca dejaría salir. Si acá la plataforma acepta algo, los dos lados
  // dejaron de decir lo mismo.
  const token = sesiones.docente.sesiones[0].token
  const poner = async (id, cuerpo) => {
    const r = await fetch(`${API}/proyectos/${id}`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) })
    return { status: r.status, cuerpo: await r.json().catch(() => null) }
  }
  const bueno = { esquema: 1, irJson: IR_1, resumen: RESUMEN, versionAnterior: 0, nombre: nombreUnico("Borde") }
  const c = (n) => String.fromCodePoint(n)
  const casos = {
    "nombre de sólo espacios": [{ ...bueno, nombre: "   " }, 422, "nombre"],
    "nombre de 81": [{ ...bueno, nombre: "a".repeat(81) }, 422, "nombre"],
    "nombre con salto de línea": [{ ...bueno, nombre: "dos\nlíneas" }, 422, "nombre"],
    "nombre con marca de dirección": [{ ...bueno, nombre: `Semáforo${c(0x202e)}` }, 422, "nombre"],
    "nombre invisible": [{ ...bueno, nombre: c(0x200b) }, 422, "nombre"],
    "resumen con retorno de carro": [{ ...bueno, resumen: "uno\r\ndos" }, 422, "resumen"],
    "resumen con tabulación": [{ ...bueno, resumen: "uno\tdos" }, 422, "resumen"],
    "resumen de sólo espacios": [{ ...bueno, resumen: "   " }, 422, "resumen"],
    "resumen de 2001": [{ ...bueno, resumen: "a".repeat(2001) }, 422, "resumen"],
    "circuito de más de 32768": [{ ...bueno, irJson: `{"schemaVersion":"1.0.0","x":"${"a".repeat(32768)}"}` }, 422, "irJson"],
    "schemaVersion de 21": [{ ...bueno, irJson: `{"schemaVersion":"${"1".repeat(21)}"}` }, 422, "irJson"],
  }
  for (const [caso, [cuerpo, status, campo]] of Object.entries(casos)) {
    const r = await poner(remotos.nuevoIdDeProyecto(), cuerpo)
    assert.equal(r.status, status, `${caso}: ${JSON.stringify(r.cuerpo)}`)
    assert.equal(r.cuerpo?.campo, campo, caso)
    // Y este lado no lo habría mandado así. El retorno de carro es el único caso que
    // este lado no rechaza sino que ARREGLA (agregado 1 del contrato): lo que saldría
    // es el mismo resumen sin `\r`. La primera corrida contra el emulador (2/12/2026)
    // falló acá porque el test esperaba un rechazo: el error era del test.
    const arreglado = campo === "resumen" ? remotos.prepararResumen(cuerpo.resumen) : null
    const local =
      campo === "nombre"
        ? remotos.prepararNombre(cuerpo.nombre) === null
        : campo === "resumen"
          ? arreglado === null || (arreglado !== cuerpo.resumen && !arreglado.includes("\r"))
          : remotos.revisarIrJson(cuerpo.irJson) === "no-cabe"
    assert.equal(local, true, `${caso}: este lado lo dejaba pasar`)
  }
  for (const [caso, cuerpo] of Object.entries({ "circuito que no es JSON": { ...bueno, irJson: "no es json" }, "circuito sin schemaVersion": { ...bueno, irJson: "{}" }, "campo de más": { ...bueno, extra: 1 } })) {
    const r = await poner(remotos.nuevoIdDeProyecto(), cuerpo)
    assert.equal(r.status, 400, `${caso}: ${JSON.stringify(r.cuerpo)}`)
  }
  // Un id reservado no llega a ninguna ruta.
  assert.equal((await poner(`__${"A".repeat(18)}__`, bueno)).status, 404)
  // Y lo que este lado manda después de arreglar el resumen, la plataforma lo acepta.
  assert.equal((await poner(remotos.nuevoIdDeProyecto(), { ...bueno, resumen: remotos.prepararResumen("uno\r\ndos") })).status, 200)
})

test("integración: una compu guarda, la otra lo abre, lo cambia y lo guarda, y la primera trae la versión nueva", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  const b = compu(t, sesiones.docente.email, sesiones.docente.sesiones[1])
  const nombre = nombreUnico("Viajero")
  assert.match(await a.gestor.guardar({ nombre }), /^Guardé el proyecto/)
  const id = leerAnotado(a.dirDatos).guardado.proyectoId

  // B tiene en su carpeta otro circuito, sin guardar: la primera llamada no abre.
  b.estado.irJson = IR_3
  assert.match(await b.gestor.abrir({ id }), /^NO abrí nada: el circuito que hay ahora en esta carpeta NO está guardado en la cuenta/)
  assert.equal(b.estado.irJson, IR_3)
  const abierto = await b.gestor.abrir({ id, confirmar: true })
  assert.match(abierto, new RegExp(`^Abrí «${nombre}» en esta carpeta`))
  assert.ok(abierto.includes(`«${a.etiqueta}»`), "dice desde qué compu se había guardado")
  assert.deepEqual(b.estado.copias, [IR_3])
  assert.notEqual(b.estado.irJson, IR_1, "el texto de la carpeta no es el de la cuenta: cambió la revisión")
  const anotadoB = leerAnotado(b.dirDatos).guardado
  assert.deepEqual(
    { proyectoId: anotadoB.proyectoId, version: anotadoB.version, huella: anotadoB.huella, huellaEnCuenta: anotadoB.huellaEnCuenta },
    { proyectoId: id, version: 1, huella: huellaDe(b.estado.irJson), huellaEnCuenta: huellaDe(IR_1) },
  )

  // Recién abierto y sin tocar: «guardar» lo confirma contra la cuenta, no lo sube ni se queja.
  assert.match(await b.gestor.guardar(), /ya está guardado en la cuenta y es igual/)
  assert.equal((await remotos.leerProyecto(a.conSesion, id)).proyecto.version, 1)

  // B cambia el circuito y guarda: va al mismo proyecto, versión 2.
  b.estado.irJson = IR_2
  assert.match(await b.gestor.guardar(), new RegExp(`^Guardé los cambios de «${nombre}»`))
  assert.equal(leerAnotado(b.dirDatos).guardado.huellaEnCuenta, undefined)

  // A no cambió nada desde su guardado: sin id y sin avisos, trae la versión de B.
  const traido = await a.gestor.abrir()
  assert.match(traido, new RegExp(`^Abrí «${nombre}»`))
  assert.ok(traido.includes(`«${b.etiqueta}»`))
  assert.deepEqual(a.estado.copias, [IR_1])
  assert.equal(leerAnotado(a.dirDatos).guardado.version, 2)
  assert.match(await a.gestor.abrir(), /ya es lo que está abierto en esta carpeta/)
})

// ── agregado 5 del contrato: un proyecto que se está borrando ───────────────
//
// La semilla de `sgi-cenet` deja un proyecto del docente de prueba en estado
// `purgando` y pone su id en `docente.proyectos.purgando`. Sin ese id esta prueba
// se saltea y lo dice: la semilla es anterior a la etapa 3.

const ID_PURGANDO = sesiones?.docente?.proyectos?.purgando
const SIN_PURGANDO = sesiones
  ? "el archivo de sesiones no trae `docente.proyectos.purgando`: la semilla es anterior a la etapa 3 de la plataforma. NO se probó el agregado 5 contra un proyecto que se está borrando."
  : SIN_EMULADOR
const PROMETE = /[Ss]e recupera desde|[Dd]espués de recuperarlo|se puede recuperar hasta/

test("integración: de un proyecto que se está borrando, el bot no promete que se recupera", { skip: ID_PURGANDO ? false : SIN_PURGANDO }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  const SE_BORRA = /se está borrando del todo de la cuenta y ya NO se puede recuperar/

  // La plataforma, pedido por pedido: el mismo 410, con `recuperable: false`.
  assert.deepEqual(await remotos.leerProyecto(a.conSesion, ID_PURGANDO), { estado: "en-papelera", recuperable: "no" })
  assert.deepEqual(await remotos.renombrarProyecto(a.conSesion, ID_PURGANDO, "Otro nombre"), { estado: "en-papelera", recuperable: "no" })
  assert.deepEqual(await remotos.mandarAPapelera(a.conSesion, ID_PURGANDO), { estado: "ya-no-esta", recuperable: "no" }, "no es el 200 idempotente de la papelera")
  const lista = await remotos.listarProyectos(a.conSesion)
  assert.equal(lista.estado, "ok")
  assert.ok(!lista.proyectos.some((p) => p.id === ID_PURGANDO), "no sale en la lista")

  // Y lo que el gestor le dice al docente por cada camino que recibe un id.
  for (const [camino, texto] of [
    ["abrir", await a.gestor.abrir({ id: ID_PURGANDO, confirmar: true })],
    ["renombrar", await a.gestor.renombrar("Otro nombre", ID_PURGANDO)],
    ["papelera", await a.gestor.papelera(ID_PURGANDO)],
  ]) {
    assert.match(texto, SE_BORRA, camino)
    assert.doesNotMatch(texto, PROMETE, camino)
  }
  assert.equal(a.estado.irJson, IR_1, "el circuito de la carpeta no se tocó")
  assert.deepEqual(a.estado.copias, [])
})

// ── aviso temprano (agregado 3, obligación 17) ──────────────────────────────

test("integración: el aviso temprano avisa en la compu que quedó atrás, y calla en la que está al día", { skip: sesiones ? false : SIN_EMULADOR }, async (t) => {
  const a = compu(t, sesiones.docente.email, sesiones.docente.sesiones[0])
  const b = compu(t, sesiones.docente.email, sesiones.docente.sesiones[1])
  const nombre = nombreUnico("Con aviso")
  assert.match(await a.gestor.guardar({ nombre }), /^Guardé el proyecto/)
  const id = leerAnotado(a.dirDatos).guardado.proyectoId
  assert.equal(await a.gestor.avisoTemprano(), "", "recién guardado: no hay nada más nuevo")

  // `confirmar` sólo vale después de que el gestor mostró el aviso: la primera versión
  // de esta prueba lo mandaba de entrada y el gestor, bien, no abrió.
  assert.match(await b.gestor.abrir({ id }), /^NO abrí nada/)
  assert.match(await b.gestor.abrir({ id, confirmar: true }), /^Abrí/)
  b.estado.irJson = IR_2
  assert.match(await b.gestor.guardar(), /^Guardé los cambios/)

  const anotadoAntes = JSON.stringify(leerAnotado(a.dirDatos))
  const aviso = await a.gestor.avisoTemprano()
  assert.match(aviso, new RegExp(`^En la cuenta de Tecnia Lab hay una versión de «${nombre}» MÁS NUEVA`))
  assert.ok(aviso.includes(`«${b.etiqueta}»`), "dice desde qué compu se guardó")
  assert.equal(JSON.stringify(leerAnotado(a.dirDatos)), anotadoAntes, "no tocó lo anotado")
  assert.equal(a.estado.irJson, IR_1, "ni el circuito")
  assert.equal((await remotos.leerProyecto(a.conSesion, id)).proyecto.version, 2, "ni la cuenta")
  assert.equal(await b.gestor.avisoTemprano(), "")
})
