// Pruebas de `opencode/plataforma/circuito-de-la-carpeta.ts`: lo que el gestor de
// proyectos usa para leer, respaldar y reemplazar el circuito REAL de la carpeta.
//
// CON QUÉ SE MIDE. Con el servicio de verdad (`obtenerServicioDeProyectoConVista`) y
// archivos de verdad en una carpeta temporal. «El texto del circuito» se compara
// contra el archivo que escribió el almacén, byte a byte: es el supuesto en el que
// se apoya todo el archivo, y un supuesto que no se mide es una esperanza.
//
// VERIFICADAS POR MUTACIÓN el 2/12/2026. La primera pasada dejó cuatro mutaciones
// vivas de treinta, y cada una enseñó algo distinto:
//   - no limpiar la revisión vista cuando una lectura falla: faltaba la prueba;
//   - sacar el chequeo de la forma de la vista: sobraba el chequeo (se sacó);
//   - no releer la copia después de escribirla: no había forma de hacerla fallar,
//     por eso ahora el disco se puede inyectar;
//   - escribir el texto con `JSON.stringify` en vez de la forma canónica: pasaba
//     porque el motor arma sus objetos con las claves ya en orden. Es una
//     casualidad, no una garantía: la prueba ahora usa un proyecto desordenado.

import { test } from "node:test"
import assert from "node:assert/strict"
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { REPO, nuevoDir, nuevoIdProyecto, op, prepararProyectoConLed, canonicalizar } from "./phase2-helpers.mjs"

const { crearCircuitoDeLaCarpeta } = await import(join(REPO, "opencode/plataforma/circuito-de-la-carpeta.ts"))
const { resumenDeProyecto } = await import(join(REPO, "opencode/plataforma/resumen-proyecto.ts"))
const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))

const enDisco = (dir, id) => readFileSync(join(dir, `${id}.json`), "utf8")
const AHORA = Date.UTC(2026, 11, 2, 15, 4, 5, 678)

/** Un proyecto «guardado en otra compu»: ESP32 + LED en un pin. Devuelve su texto, como viajaría. */
function proyectoGuardado() {
  const dir = nuevoDir("circuito-origen")
  const id = nuevoIdProyecto("origen")
  const { servicio } = prepararProyectoConLed(dir, id)
  const texto = enDisco(dir, id)
  servicio.cerrar()
  return texto
}

/** Una carpeta con su servicio real y los tres puertos armados encima. */
function carpeta(t, extra = {}) {
  const dir = nuevoDir("circuito-carpeta")
  const id = nuevoIdProyecto("carpeta")
  const servicio = obtenerServicioDeProyectoConVista({ directorio: dir, idProyecto: id })
  t.after(() => servicio.cerrar())
  const dirRespaldos = join(dir, "respaldos")
  const puertos = crearCircuitoDeLaCarpeta({ obtenerServicio: () => servicio, canonicalizar, dirRespaldos, ahora: () => AHORA, ...extra })
  const aplicar = (tipo, payload) => {
    const r = servicio.aplicar(op(tipo, payload, servicio.snapshot().revision))
    assert.equal(r.ok, true, JSON.stringify(r.motivos))
  }
  return { dir, id, servicio, dirRespaldos, puertos, aplicar, disco: () => enDisco(dir, id) }
}

test("leerCircuito: el texto es EL DEL ARCHIVO, y el resumen sale de la vista", (t) => {
  const c = carpeta(t)
  c.aplicar("SetPlaca", { placa: "arduino-uno" })
  c.aplicar("AgregarComponente", { tipo: "led" })
  const leido = c.puertos.leerCircuito()
  assert.equal(leido.estado, "ok")
  assert.equal(leido.irJson, c.disco(), "el texto que se guarda en la cuenta es el que está en el archivo")
  assert.equal(leido.vacio, false)
  assert.equal(leido.resumen, resumenDeProyecto(c.servicio.snapshot().vista))
  assert.match(leido.resumen, /Arduino/i, "el resumen habla de ESTE circuito")
})

test("leerCircuito: vacío es sin placa, sin piezas y sin reglas; con sólo la placa ya no", (t) => {
  const c = carpeta(t)
  assert.equal(c.puertos.leerCircuito().vacio, true)
  c.aplicar("SetPlaca", { placa: "arduino-uno" })
  assert.equal(c.puertos.leerCircuito().vacio, false, "una placa elegida ya es algo que se puede perder")
})

test("leerCircuito: con piezas y sin placa no es vacío", (t) => {
  // Se arma con un servicio falso: el motor real no deja agregar una pieza sin placa,
  // pero un proyecto traído de otro lado podría venir así.
  const foto = { revision: 3, proyecto: { placa: null, componentes: [{}], comportamientos: [] }, vista: { placa: null, componentes: [{ nombre: "LED" }], resumen: { estado: { texto: "x" }, reglas: [], hayReglas: false } } }
  const puertos = crearCircuitoDeLaCarpeta({ obtenerServicio: () => ({ snapshot: () => foto, reemplazar: () => ({ ok: false, motivos: [] }) }), canonicalizar, dirRespaldos: nuevoDir("circuito-nada"), ahora: () => AHORA })
  const leido = puertos.leerCircuito()
  assert.equal(leido.vacio, false)
  // Las claves de este proyecto NO están en orden alfabético: el texto tiene que
  // salir en forma canónica igual, que es como lo escribe el almacén.
  assert.equal(leido.irJson, '{"componentes":[{}],"comportamientos":[],"placa":null}')
  foto.proyecto = { placa: null, componentes: [], comportamientos: [{}] }
  assert.equal(puertos.leerCircuito().vacio, false, "con sólo una regla tampoco")
})

test("leerCircuito: si el servicio no se puede abrir, o no trae vista, es ilegible y no inventa", (t) => {
  const dirRespaldos = nuevoDir("circuito-nada")
  const roto = crearCircuitoDeLaCarpeta({
    obtenerServicio: () => {
      throw new Error("abierto en otro proceso")
    },
    canonicalizar,
    dirRespaldos,
    ahora: () => AHORA,
  })
  assert.deepEqual(roto.leerCircuito(), { estado: "ilegible" })
  const c = carpeta(t)
  const sinVista = crearCircuitoDeLaCarpeta({
    obtenerServicio: () => ({ snapshot: () => ({ ...c.servicio.snapshot(), vista: undefined }), reemplazar: c.servicio.reemplazar }),
    canonicalizar,
    dirRespaldos,
    ahora: () => AHORA,
  })
  assert.deepEqual(sinVista.leerCircuito(), { estado: "ilegible" }, "sin vista no hay resumen: no se guarda con uno inventado")
})

test("leerCircuito: una lectura que falla borra la revisión vista de la lectura anterior", () => {
  // Si no, un `reemplazar` posterior usaría la revisión de un circuito que ya no se pudo leer.
  let abre = true
  let reemplazos = 0
  const vista = { placa: null, componentes: [], resumen: { estado: { texto: "" }, reglas: [], hayReglas: false } }
  const puertos = crearCircuitoDeLaCarpeta({
    obtenerServicio: () => {
      if (!abre) throw new Error("candado")
      return { snapshot: () => ({ revision: 4, proyecto: { placa: null, componentes: [], comportamientos: [] }, vista }), reemplazar: () => (reemplazos++, { ok: true, motivos: [] }) }
    },
    canonicalizar,
    dirRespaldos: nuevoDir("circuito-nada"),
    ahora: () => AHORA,
  })
  assert.equal(puertos.leerCircuito().estado, "ok")
  abre = false
  assert.equal(puertos.leerCircuito().estado, "ilegible")
  abre = true
  const r = puertos.reemplazarCircuito("{}")
  assert.equal(r.estado, "rechazado")
  assert.match(r.motivo, /no había leído/)
  assert.equal(reemplazos, 0)
})

test("respaldar: si lo que quedó en el archivo no es lo que mandó a escribir, dice que no pudo", () => {
  const escrito = new Map()
  const fs = {
    mkdirSync: () => undefined,
    writeFileSync: (ruta, texto) => void escrito.set(ruta, texto),
    renameSync: (desde, hasta) => void (escrito.set(hasta, escrito.get(desde)), escrito.delete(desde)),
    readFileSync: (ruta) => escrito.get(ruta).slice(0, 5),
    unlinkSync: () => undefined,
  }
  const puertos = crearCircuitoDeLaCarpeta({ obtenerServicio: () => assert.fail("no hace falta"), canonicalizar, dirRespaldos: "/no-importa", ahora: () => AHORA, fs })
  assert.deepEqual(puertos.respaldar('{"un":"circuito entero"}'), { estado: "no-pude" })
  // Y con el mismo disco falso devolviendo lo escrito, sí: el rojo de arriba es por el texto cortado.
  fs.readFileSync = (ruta) => escrito.get(ruta)
  assert.equal(puertos.respaldar('{"un":"circuito entero"}').estado, "ok")
})

test("respaldar: deja el texto exacto en un archivo aparte y dice dónde", (t) => {
  const c = carpeta(t)
  c.aplicar("SetPlaca", { placa: "arduino-uno" })
  const texto = c.puertos.leerCircuito().irJson
  const r = c.puertos.respaldar(texto)
  assert.equal(r.estado, "ok")
  assert.equal(readFileSync(r.ruta, "utf8"), texto)
  assert.ok(r.ruta.startsWith(c.dirRespaldos + "/"), r.ruta)
  assert.match(r.ruta, /circuito-2026-12-02T15-04-05-678Z-[0-9a-f]{12}\.json$/, "el nombre lleva la hora y la huella")
  assert.deepEqual(readdirSync(c.dirRespaldos).filter((n) => n.includes(".tmp-")), [], "no queda el temporal")
})

test("respaldar: dos circuitos distintos en el mismo instante no se pisan", (t) => {
  const c = carpeta(t)
  const a = c.puertos.respaldar('{"uno":1}')
  const b = c.puertos.respaldar('{"dos":2}')
  assert.notEqual(a.ruta, b.ruta)
  assert.equal(readFileSync(a.ruta, "utf8"), '{"uno":1}')
  assert.equal(readFileSync(b.ruta, "utf8"), '{"dos":2}')
})

test("respaldar: si no puede escribir, dice que no pudo", (t) => {
  const dir = nuevoDir("circuito-sin-lugar")
  const ocupado = join(dir, "respaldos")
  writeFileSync(ocupado, "soy un archivo, no una carpeta")
  const puertos = crearCircuitoDeLaCarpeta({ obtenerServicio: () => assert.fail("no hace falta"), canonicalizar, dirRespaldos: ocupado, ahora: () => AHORA })
  assert.deepEqual(puertos.respaldar("{}"), { estado: "no-pude" })
})

test("reemplazarCircuito: el circuito de la carpeta pasa a ser el que vino, y devuelve el texto que quedó EN EL ARCHIVO", (t) => {
  const origen = proyectoGuardado()
  const c = carpeta(t)
  c.aplicar("SetPlaca", { placa: "arduino-uno" })
  const antes = c.puertos.leerCircuito()
  const revisionAntes = c.servicio.snapshot().revision
  const r = c.puertos.reemplazarCircuito(origen)
  assert.equal(r.estado, "ok")
  assert.equal(r.irJson, c.disco(), "lo que devuelve es lo que quedó en disco")
  assert.notEqual(r.irJson, antes.irJson)
  assert.notEqual(r.irJson, origen, "no es igual al que vino: cambian la revisión y el id")
  const quedo = JSON.parse(c.disco())
  assert.equal(quedo.placa, "esp32-devkit-v1")
  assert.equal(quedo.componentes.length, 1)
  assert.equal(quedo.revision, revisionAntes + 1)
  assert.equal(quedo.id, c.id, "el id es el de esta carpeta")
  assert.equal(c.puertos.leerCircuito().irJson, r.irJson, "y volver a leer da ese mismo texto")
})

test("reemplazarCircuito: sin haber leído antes no reemplaza", (t) => {
  const origen = proyectoGuardado()
  const c = carpeta(t)
  c.aplicar("SetPlaca", { placa: "arduino-uno" })
  const antes = c.disco()
  const r = c.puertos.reemplazarCircuito(origen)
  assert.equal(r.estado, "rechazado")
  assert.match(r.motivo, /no había leído/)
  assert.equal(c.disco(), antes)
})

test("reemplazarCircuito: si el circuito cambió después de leerlo, NO lo pisa", (t) => {
  // Es el caso que justifica usar la revisión vista: el gestor leyó, avisó y dejó
  // la copia de ESE circuito; lo que cambió después no tiene copia.
  const origen = proyectoGuardado()
  const c = carpeta(t)
  c.aplicar("SetPlaca", { placa: "arduino-uno" })
  c.puertos.leerCircuito()
  c.aplicar("AgregarComponente", { tipo: "led" })
  const conElCambio = c.disco()
  const r = c.puertos.reemplazarCircuito(origen)
  assert.equal(r.estado, "rechazado")
  assert.match(r.motivo, /cambió mientras lo estaba abriendo/)
  assert.equal(c.disco(), conElCambio, "el cambio de la ventana sigue ahí")
})

test("reemplazarCircuito: la revisión vista vale una sola vez", (t) => {
  const origen = proyectoGuardado()
  const c = carpeta(t)
  // Un proyecto recién creado todavía no tiene archivo: se escribe con el primer cambio.
  c.aplicar("SetPlaca", { placa: "arduino-uno" })
  c.puertos.leerCircuito()
  assert.equal(c.puertos.reemplazarCircuito("esto no es json").estado, "rechazado")
  const antes = c.disco()
  const r = c.puertos.reemplazarCircuito(origen)
  assert.equal(r.estado, "rechazado", "después de un intento hay que volver a leer")
  assert.match(r.motivo, /no había leído/)
  assert.equal(c.disco(), antes)
})

test("reemplazarCircuito: lo que no es un proyecto se rechaza diciendo por qué, y la carpeta queda igual", (t) => {
  const c = carpeta(t)
  c.aplicar("SetPlaca", { placa: "arduino-uno" })
  const antes = c.disco()
  c.puertos.leerCircuito()
  const noEsJson = c.puertos.reemplazarCircuito("{ cortado")
  assert.equal(noEsJson.estado, "rechazado")
  assert.match(noEsJson.motivo, /no es un proyecto que Tecnia Bot pueda leer/)
  c.puertos.leerCircuito()
  const otraCosa = c.puertos.reemplazarCircuito(JSON.stringify({ hola: "mundo" }))
  assert.equal(otraCosa.estado, "rechazado")
  assert.match(otraCosa.motivo, /no pudo aceptar el proyecto guardado \([A-Z_, ]+\)/, "lleva el código del motor")
  assert.equal(c.disco(), antes)
})

test("reemplazarCircuito: cada motivo del motor sale con su frase", () => {
  const con = (motivos, tira = false) => {
    const puertos = crearCircuitoDeLaCarpeta({
      obtenerServicio: () => ({
        snapshot: () => ({ revision: 1, proyecto: { placa: null, componentes: [], comportamientos: [] }, vista: { placa: null, componentes: [], resumen: { estado: { texto: "" }, reglas: [], hayReglas: false } } }),
        reemplazar: () => {
          if (tira) throw new Error("se cayó en el medio")
          return { ok: false, motivos }
        },
      }),
      canonicalizar,
      dirRespaldos: nuevoDir("circuito-nada"),
      ahora: () => AHORA,
    })
    puertos.leerCircuito()
    return puertos
  }
  assert.match(con([{ codigo: "PERSIST_FAILED" }]).reemplazarCircuito("{}").motivo, /no pude escribir el proyecto en el disco/)
  assert.match(con([{ codigo: "A" }, { codigo: "A" }, { codigo: "B" }, { codigo: "C" }, { codigo: "D" }]).reemplazarCircuito("{}").motivo, /\(A, B, C\)/, "sin repetir y a lo sumo tres")
  assert.match(con([]).reemplazarCircuito("{}").motivo, /sin motivo informado/)
  // Si el motor TIRA no se sabe si reemplazó: no se convierte en «rechazado».
  assert.throws(() => con([], true).reemplazarCircuito("{}"), /se cayó en el medio/)
})

test("reemplazarCircuito: si reemplazó pero no puede releer, lo dice con null y no con un texto supuesto", () => {
  let fotos = 0
  const vista = { placa: null, componentes: [], resumen: { estado: { texto: "" }, reglas: [], hayReglas: false } }
  const puertos = crearCircuitoDeLaCarpeta({
    obtenerServicio: () => ({
      snapshot: () => {
        if (++fotos > 1) throw new Error("no se pudo releer")
        return { revision: 1, proyecto: { placa: null, componentes: [], comportamientos: [] }, vista }
      },
      reemplazar: () => ({ ok: true, motivos: [] }),
    }),
    canonicalizar,
    dirRespaldos: nuevoDir("circuito-nada"),
    ahora: () => AHORA,
  })
  puertos.leerCircuito()
  assert.deepEqual(puertos.reemplazarCircuito("{}"), { estado: "ok", irJson: null })
})

test("reemplazarCircuito: si el servicio no se puede abrir, rechaza sin tocar nada", () => {
  let abre = true
  const vista = { placa: null, componentes: [], resumen: { estado: { texto: "" }, reglas: [], hayReglas: false } }
  const puertos = crearCircuitoDeLaCarpeta({
    obtenerServicio: () => {
      if (!abre) throw new Error("candado")
      return { snapshot: () => ({ revision: 1, proyecto: { placa: null, componentes: [], comportamientos: [] }, vista }), reemplazar: () => assert.fail("no tiene que llegar") }
    },
    canonicalizar,
    dirRespaldos: nuevoDir("circuito-nada"),
    ahora: () => AHORA,
  })
  puertos.leerCircuito()
  abre = false
  const r = puertos.reemplazarCircuito("{}")
  assert.equal(r.estado, "rechazado")
  assert.match(r.motivo, /no pude abrir el proyecto de esta carpeta/)
})

test("plataforma/ sigue sin importar nada de afuera de su carpeta", () => {
  const fuente = readFileSync(join(REPO, "opencode/plataforma/circuito-de-la-carpeta.ts"), "utf8")
  const importes = [...fuente.matchAll(/from "([^"]+)"/g)].map((m) => m[1])
  assert.ok(importes.length >= 4, "la búsqueda tiene que haber visto los import")
  assert.deepEqual(importes.filter((i) => !i.startsWith("./") && !i.startsWith("node:")), [])
  assert.ok(existsSync(join(REPO, "opencode/plataforma/resumen-proyecto.ts")))
})
