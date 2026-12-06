// `vaciar` («empezar uno nuevo») deja un proyecto con el sello del catálogo CARGADO; un proyecto
// que sigue siendo el mismo conserva el suyo (D-03).
// Corre con: node --test tests/vaciar-catalogo-nuevo.test.mjs
//
// POR QUÉ EXISTE. Hallazgo H2 de la sesión de placa del 2026-12-06. En la notebook, `activo.json`
// (revisión 51, recién armado con «empezar uno nuevo») guardaba `catalogoVersion` 2.4.0 con el
// catálogo 2.13.0 cargado. `vaciar` quitaba todo con operaciones sobre el MISMO proyecto, y el
// sello (`catalogoVersion`/`catalogoHash`, createdWith) es inmutable por D-03: se escribe una sola
// vez, al crear el proyecto. No daba un resultado falso —validar y generar usan el catálogo
// cargado—, pero el sello mentía, el aviso CATALOGO_CAMBIO_DETECTADO quedaba como ruido para
// siempre y el sello viejo viajaba al proyecto guardado en la cuenta.
//
// QUÉ PRUEBA. (1) Vaciar un proyecto sembrado con un sello viejo deja EN DISCO el sello del
// catálogo cargado, y el snapshot ya no trae el aviso. (2) Lo que D-03 sí protege no se toca: un
// proyecto que no se vació, abierto con otro catálogo, sigue con su sello y su aviso, también
// después de un commit.
//
// POR QUÉ SE SIEMBRA A MANO. Un proyecto con un sello viejo no se puede armar con la tool: la tool
// crea con el catálogo cargado. Se escribe con el almacén real, igual que el documento histórico
// de `wave0-tool.test.mjs`. El hash sembrado no está en la tabla de identidades heredadas
// (`identidad-catalogo.ts`): si estuviera, no habría aviso y la prueba (1) no distinguiría nada;
// por eso se comprueba el aviso ANTES de vaciar.
//
// MUTACIONES (corridas a mano; ver el commit): volver a vaciar con `aplicarTransaccion` pone roja
// la (1); armar el proyecto nuevo con el sello del anterior en vez del cargado, también.

import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { REPO, nuevoDir, nuevoIdProyecto } from "./phase2-helpers.mjs"

const proyectoFisico = (await import(join(REPO, "opencode/tool/proyecto-fisico.ts"))).default
const { directorioDeDatos } = await import(join(REPO, "opencode/tool/vista-fisica.ts"))
const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))
const { crearAlmacen } = await import(join(REPO, "opencode/nucleo/almacen.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { CATALOGO_ACTIVO } = await import(join(REPO, "opencode/nucleo/catalogo-activo.ts"))
const { IDENTIDADES_HEREDADAS } = await import(join(REPO, "opencode/nucleo/identidad-catalogo.ts"))

const VERSION_VIEJA = "2.4.0"
const HASH_VIEJO = "a1".repeat(32)

const llamar = async (args, dir) => JSON.parse(await proyectoFisico.execute(args, { directory: dir }))
const enDisco = (c) => JSON.parse(readFileSync(join(directorioDeDatos(c.dir), `${c.idProyecto}.json`), "utf8"))
const snapshot = (c) => obtenerServicioDeProyectoConVista({ directorio: directorioDeDatos(c.dir), idProyecto: c.idProyecto }).snapshot()
const avisos = (s) => s.validacion.motivos.filter((m) => m.codigo === "CATALOGO_CAMBIO_DETECTADO")

/** Un proyecto con placa, un LED y una resistencia, guardado con el sello de un catálogo viejo. */
function sembrarConSelloViejo(nombre) {
  const c = { dir: nuevoDir(`vaciar-catalogo-${nombre}`), idProyecto: nuevoIdProyecto("vaciar-catalogo") }
  const base = crearProyecto({ generadorId: () => c.idProyecto, ahora: () => "2026-11-01T00:00:00.000Z", catalogoVersion: VERSION_VIEJA, catalogoHash: HASH_VIEJO })
  const viejo = {
    ...base,
    placa: "esp32-devkit-v1",
    siguienteIdLocal: 2,
    componentes: [
      { id: "cmp-0", tipo: "led", pines: {}, propiedades: {} },
      { id: "cmp-1", tipo: "resistencia", pines: {}, propiedades: {} },
    ],
  }
  const guardado = crearAlmacen({ directorio: directorioDeDatos(c.dir), catalogo: CATALOGO_ACTIVO }).guardar(viejo)
  assert.equal(guardado.ok, true, `no se pudo sembrar el proyecto: ${JSON.stringify(guardado)}`)
  return c
}

test("precondición: el sello sembrado es otro que el cargado y no es una identidad heredada", () => {
  assert.notEqual(HASH_VIEJO, CATALOGO_ACTIVO.hash)
  assert.notEqual(VERSION_VIEJA, CATALOGO_ACTIVO.version)
  assert.equal(HASH_VIEJO in IDENTIDADES_HEREDADAS, false)
})

test("vaciar deja en disco el sello del catálogo cargado y el snapshot ya no trae CATALOGO_CAMBIO_DETECTADO", async () => {
  const c = sembrarConSelloViejo("vaciado")
  const antes = snapshot(c)
  // Punto de partida: el sello viejo está y el aviso sale. Si no, lo de abajo no prueba nada.
  assert.equal(antes.catalogoVersion, VERSION_VIEJA)
  assert.equal(avisos(antes).length, 1, JSON.stringify(antes.validacion.motivos))

  const r = await llamar({ accion: "vaciar", idProyecto: c.idProyecto, baseRevision: antes.revision }, c.dir)
  assert.equal(r.ok, true, JSON.stringify(r))
  assert.match(r.resultado, /^VACIADO — /)

  const disco = enDisco(c)
  assert.equal(disco.catalogoVersion, CATALOGO_ACTIVO.version)
  assert.equal(disco.catalogoHash, CATALOGO_ACTIVO.hash)
  // Lo que vaciar promete sigue igual: mismo id, una revisión más, la placa, nada adentro.
  assert.equal(disco.id, c.idProyecto)
  assert.equal(disco.revision, antes.revision + 1)
  assert.equal(disco.placa, "esp32-devkit-v1")
  assert.deepEqual([disco.componentes, disco.conexiones, disco.comportamientos], [[], [], []])

  const despues = snapshot(c)
  assert.equal(despues.catalogoHash, CATALOGO_ACTIVO.hash)
  assert.deepEqual(avisos(despues), [], JSON.stringify(despues.validacion.motivos))
})

test("D-03 se mantiene: un proyecto NO vaciado sigue con su sello viejo y su aviso, también después de un commit", async () => {
  const c = sembrarConSelloViejo("no-vaciado")
  const antes = snapshot(c)
  assert.equal(avisos(antes).length, 1, JSON.stringify(antes.validacion.motivos))
  assert.equal(avisos(antes)[0].datos.catalogoVersionGuardada, VERSION_VIEJA)

  // Un cambio común, por la misma tool: el proyecto sigue siendo el mismo.
  const r = await llamar({ accion: "aplicar", idProyecto: c.idProyecto, baseRevision: antes.revision, operaciones: [{ tipo: "AgregarComponente", payload: { tipo: "pulsador" } }] }, c.dir)
  assert.equal(r.ok, true, JSON.stringify(r))

  const disco = enDisco(c)
  assert.equal(disco.catalogoVersion, VERSION_VIEJA)
  assert.equal(disco.catalogoHash, HASH_VIEJO)
  const despues = snapshot(c)
  assert.equal(despues.catalogoHash, HASH_VIEJO)
  assert.equal(avisos(despues).length, 1, "el aviso sigue mientras el proyecto sea el mismo")
})
