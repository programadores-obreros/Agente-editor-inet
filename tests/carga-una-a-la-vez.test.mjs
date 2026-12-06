// `opencode/carga/una-carga-a-la-vez.ts`: la marca de "hay una carga en curso en esta ventana",
// probada DIRECTO, sin la tool.
//
// POR QUÉ ESTE ARCHIVO, si `programa-cargar.test.mjs` ya prueba las dos cargas a la vez (H9):
// por la tool, una excepción NUNCA llega a la marca — `ejecutarPrograma` la ataja adentro y la
// convierte en ERROR_INESPERADO. Así, sacar el `finally` y soltar la marca sólo al volver bien
// seguía en verde allá. Acá la función tira de verdad (sincrónica y asincrónicamente), y se
// mira que la marca se soltó y que la carga siguiente corre.
//
// Mutaciones hechas a mano: sin la marca (`if (enCurso)` nunca cierto), sin el `finally` (soltar
// sólo después del `await`) y soltar antes de tiempo (`return cargar()` sin `await`): cada una
// pone rojo al menos un test de acá.

import { test } from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { conUnaCargaALaVez, hayUnaCargaEnCurso, TEXTO_CARGA_EN_CURSO } = await import(join(REPO, "opencode/carga/una-carga-a-la-vez.ts"))

const OCUPADO = "ocupado"
const correr = (fn) => conUnaCargaALaVez(fn, () => OCUPADO)

test("mientras una corre, la segunda vuelve al instante sin llamar a su función; al terminar, se suelta", async () => {
  let soltar
  const primera = correr(() => new Promise((r) => (soltar = r)))
  assert.equal(hayUnaCargaEnCurso(), true)
  let llamada = false
  assert.equal(await correr(async () => ((llamada = true), "no")), OCUPADO)
  assert.equal(llamada, false, "la segunda no corrió")
  soltar("primera")
  assert.equal(await primera, "primera")
  assert.equal(hayUnaCargaEnCurso(), false)
  assert.equal(await correr(async () => "tercera"), "tercera")
})

test("una excepción asincrónica sale tal cual y suelta la marca", async () => {
  await assert.rejects(correr(async () => {
    throw new Error("explotó")
  }), /explotó/)
  assert.equal(hayUnaCargaEnCurso(), false)
  assert.equal(await correr(async () => "siguiente"), "siguiente")
})

test("una excepción sincrónica (antes de devolver la promesa) también suelta la marca", async () => {
  await assert.rejects(correr(() => {
    throw new Error("antes")
  }), /antes/)
  assert.equal(hayUnaCargaEnCurso(), false)
  assert.equal(await correr(async () => "siguiente"), "siguiente")
})

test("el texto: dice que no se cargó y qué hacer", () => {
  assert.equal(TEXTO_CARGA_EN_CURSO, "NO SE CARGÓ — ya hay una carga en curso (o esperando tu aprobación) en esta ventana. Esperá a que termine esa.")
})
