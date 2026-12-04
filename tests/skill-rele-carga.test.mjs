// Lo que las skills le dicen al docente sobre cuánta carga aguanta el relé de placa.
//
// POR QUÉ EXISTE. Hasta la 0.5.0, `checklist-seguridad` decía que un calefactor de
// 2000 W (~9 A) estaba «al borde» para un SRD-05VDC-SL-C, apoyándose en el «10A»
// impreso en el relé. La hoja de datos de Songle para ese modelo da 7 A a 240 V de
// alterna: 9 A no está al borde, está pasado. Se vio el 3/12/2026 preparando el
// relé como pieza. `actuadores` ya decía «NO alcanza», así que además las dos skills
// se contradecían.
//
// La hoja que se leyó es una copia alojada por un tercero, no la del fabricante.
// Por eso el texto es conservador: nombra 7 A como techo. Si alguien encuentra la
// hoja original con otro número, se cambia el texto Y esta prueba, a propósito.
//
// PROBADO POR MUTACIÓN: con el texto viejo de cada skill, su prueba queda roja.
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const leer = (ruta) => readFileSync(join(REPO, ruta), "utf8")

/** El renglón (uno solo) que habla del calefactor de 2000 W tirando ~9 A. */
function renglonesDelCalefactor(texto) {
  return texto.split("\n").filter((l) => /2000\s*W/.test(l) && /9\s*A/.test(l))
}

test("checklist-seguridad: el tope del relé de placa es 7 A, y el calefactor de 2000 W no va", () => {
  const renglones = renglonesDelCalefactor(leer("opencode/skills/checklist-seguridad/SKILL.md"))
  assert.equal(renglones.length, 1, "tiene que haber un solo renglón sobre el calefactor")
  const [r] = renglones
  assert.match(r, /7\s*A/)
  assert.match(r, /no va/i)
  assert.ok(!/al borde|en el l[ií]mite/i.test(r), "9 A contra un tope de 7 A no es «al borde»")
})

test("actuadores: ningún renglón dice que 9 A está «en el límite» del relé de placa", () => {
  const renglones = renglonesDelCalefactor(leer("opencode/skills/actuadores/SKILL.md"))
  assert.ok(renglones.length >= 1, "la skill habla del calefactor")
  for (const r of renglones) assert.ok(!/al borde|en el l[ií]mite/i.test(r), r.slice(0, 80))
  assert.ok(renglones.some((r) => /7\s*A/.test(r)), "algún renglón nombra el tope de 7 A")
})
