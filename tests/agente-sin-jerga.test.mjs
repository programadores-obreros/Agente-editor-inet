// Lo que el asistente le dice al docente no lleva jerga interna ni emojis.
//
// POR QUÉ EXISTE (2026-11-29, prueba 14 en la notebook real, Windows 10 con la consola clásica).
//   1. El asistente escribió emojis. La fuente de esa consola (Consolas) no los tiene: cada uno
//      salió como un cuadradito con un signo de pregunta, que parece un error.
//   2. El asistente le dijo al docente «Cero motivos bloqueantes», «APLICADO — revisión 26→27»,
//      «environment ESP32 DevKit» y «el motor los nombra LED y LED 2». Ninguna de esas palabras
//      es del docente: son las que las tools usan para hablarle AL MODELO, y el modelo las repetía.
//
// QUÉ MIDEN ESTAS PRUEBAS Y QUÉ NO.
//   - El renglón que arma `vista-fisica` (`avisosQueFrenan`, `resumenDelProyecto`) se mide de
//     verdad: se ejecuta y se mira el texto.
//   - Las reglas del agente (`agent/tecnia-bot.md`) se miden por PRESENCIA: que la regla esté y
//     nombre lo que tiene que nombrar. NO miden que el modelo la cumpla: eso sólo se ve hablando
//     con el bot. Un modelo puede leer «sin emojis» y escribir uno igual.
//   - No se tocó el texto de `resultado` de las tools (`APLICADO — revisión X→Y`): hay reglas del
//     agente y pruebas que dependen de esas palabras exactas. Se le dice al modelo cómo decirlo.

import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const AGENTE = readFileSync(join(REPO, "opencode/agent/tecnia-bot.md"), "utf8")
const { avisosQueFrenan } = await import(join(REPO, "opencode/tool/vista-fisica.ts"))

test("avisosQueFrenan: cero, uno y varios, con las palabras de la ventana y sin «motivo bloqueante»", () => {
  assert.equal(avisosQueFrenan(0), "ningún aviso que frene el proyecto")
  assert.equal(avisosQueFrenan(1), "1 aviso que frena el proyecto")
  assert.equal(avisosQueFrenan(2), "2 avisos que frenan el proyecto")
  assert.equal(avisosQueFrenan(7), "7 avisos que frenan el proyecto")
  for (const n of [0, 1, 2, 7]) assert.doesNotMatch(avisosQueFrenan(n), /bloqueante|motivo/i)
})

test("la ventana llama «Avisos» a esa sección: el renglón de la tool usa la misma palabra", () => {
  const pagina = readFileSync(join(REPO, "opencode/vista-fisica/web/index.html"), "utf8")
  assert.match(pagina, />\s*Avisos\s*</, "la ventana ya no tiene una sección «Avisos»: revisá el renglón de `vista-fisica`")
  assert.match(avisosQueFrenan(1), /\baviso\b/)
})

/** El párrafo del agente que empieza con ese título en negrita, hasta la línea en blanco. */
function parrafo(titulo) {
  const desde = AGENTE.indexOf(`**${titulo}`)
  assert.ok(desde >= 0, `el agente no tiene la regla «${titulo}»`)
  const hasta = AGENTE.indexOf("\n\n", desde)
  return AGENTE.slice(desde, hasta < 0 ? undefined : hasta)
}

test("el agente tiene la regla de no escribir emojis, y dice por qué", () => {
  const regla = parrafo("Sin emojis")
  assert.match(regla, /consola de Windows/)
  assert.match(regla, /signo de pregunta/)
  assert.match(regla, /letras, números y la puntuación/)
})

test("las instrucciones del agente no dan el mal ejemplo: no traen ningún emoji", () => {
  // Emojis y pictogramas. Las flechas (→ ⇒) quedan afuera a propósito: Consolas las dibuja
  // (se vio «26→27» en la notebook) y el agente las usa para escribir sus reglas.
  const emojis = AGENTE.match(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu) ?? []
  assert.deepEqual(emojis, [])
})

test("el agente sabe cómo decirle al docente cada palabra interna que se le escapó en la prueba", () => {
  const desde = AGENTE.indexOf("**Las palabras de las herramientas son para vos")
  assert.ok(desde >= 0, "falta la regla «Las palabras de las herramientas son para vos»")
  const hasta = AGENTE.indexOf("**Nivel de respuesta:**", desde)
  assert.ok(hasta > desde, "la regla tiene que estar antes de «Nivel de respuesta», en Estilo pedagógico")
  const regla = AGENTE.slice(desde, hasta)
  for (const interna of ["APLICADO — revisión", "VACIADO — revisión", "COMPILADO — revisión", "«environment»", "«motivo bloqueante»", "«el motor»"]) {
    assert.ok(regla.includes(interna), `la regla no dice cómo traducir ${interna}`)
  }
  assert.match(regla, /El número de revisión no se lo digas/)
})

test("…y esa regla NO afloja la de los fracasos: lo que no se hizo se sigue diciendo con todas las letras", () => {
  const desde = AGENTE.indexOf("**Las palabras de las herramientas son para vos")
  const regla = AGENTE.slice(desde, AGENTE.indexOf("**Nivel de respuesta:**", desde))
  for (const fracaso of ["NO SE APLICÓ NADA", "SÓLO LECTURA", "SIMULACIÓN", "NO SE GENERÓ EL PROGRAMA"]) assert.ok(regla.includes(fracaso), fracaso)
  assert.match(regla, /nunca lo conviertas en un éxito/)
  // La regla original sigue en pie, y apunta a la nueva en vez de contradecirla.
  assert.match(AGENTE, /Tu relato calca esa línea, siempre:/)
  assert.match(AGENTE, /Calcar es no cambiarle el sentido/)
})
