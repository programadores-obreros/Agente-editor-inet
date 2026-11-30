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
//   - El renglón que arma `vista-fisica` (`comoEstaElProyecto`, `resumenDelProyecto`) se mide de
//     verdad: se arma un proyecto con el motor real, se ejecuta y se mira el texto.
//   - Las reglas del agente (`agent/tecnia-bot.md`) se miden por PRESENCIA: que la regla esté y
//     nombre lo que tiene que nombrar. NO miden que el modelo la cumpla: eso sólo se ve hablando
//     con el bot. Un modelo puede leer «sin emojis» y escribir uno igual.
//   - No se tocó el texto de `resultado` de las tools (`APLICADO — revisión X→Y`): hay reglas del
//     agente y pruebas que dependen de esas palabras exactas. Se le dice al modelo cómo decirlo.

//
// POR QUÉ LA PRIMERA VERSIÓN DE ESTAS PRUEBAS ERA FLOJA (auditoría independiente, 2026-11-30).
//   - El primer arreglo decía «ningún aviso que frene el proyecto» cuando no había avisos de los
//     que frenan. Para un proyecto al que le falta un pin eso es FALSO (no está listo, y de esa
//     frase el asistente sacó «está listo para seguir»). Las pruebas fijaban el texto para 0, 1 y
//     N y ninguna armaba un proyecto incompleto: daban verde con el OK falso adentro.
//   - Las reglas del agente se medían buscando frases sueltas. El auditor cambió la fila de
//     `APLICADO` por «ya quedó cargado en la placa y funcionando» y todo siguió verde. Ahora las
//     filas se comparan ENTERAS, y se mira que las viñetas viejas sobre los fracasos sigan ahí.
//   - El detector de emojis no veía tres rangos (relojes, flechas-botón, letras-símbolo).

import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { REPO, nuevoDir, nuevoIdProyecto } from "./phase2-helpers.mjs"

const AGENTE = readFileSync(join(REPO, "opencode/agent/tecnia-bot.md"), "utf8")
const { comoEstaElProyecto, resumenDelProyecto } = await import(join(REPO, "opencode/tool/vista-fisica.ts"))
const { directorioDeDatos } = await import(join(REPO, "opencode/vista-fisica/ubicacion-proyecto.ts"))
const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))
const { construirCatalogoMinimoReal } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { TEXTOS_DE_LA_VENTANA } = await import(join(REPO, "opencode/conocimiento/anexos/pedagogia-es-AR.ts"))

// ── el renglón de `vista-fisica` ─────────────────────────────────────────────────────────────

test("comoEstaElProyecto: repite el estado que le pasan y cuenta los avisos; sin estado no afirma nada", () => {
  assert.equal(comoEstaElProyecto("El proyecto está completo", 0), "cómo está: «El proyecto está completo»")
  assert.equal(comoEstaElProyecto("Todavía le falta algo", 0), "cómo está: «Todavía le falta algo»")
  assert.equal(comoEstaElProyecto("Hay algo para corregir", 1), "cómo está: «Hay algo para corregir», con 1 aviso para corregir")
  assert.equal(comoEstaElProyecto("Hay algo para corregir", 3), "cómo está: «Hay algo para corregir», con 3 avisos para corregir")
  for (const sinEstado of [undefined, "", "   "]) {
    const texto = comoEstaElProyecto(sinEstado, 0)
    assert.match(texto, /^no pude saber cómo está el proyecto/, JSON.stringify(sinEstado))
    assert.doesNotMatch(texto, /completo|listo/i, "sin estado no se puede decir que está completo")
  }
  assert.match(comoEstaElProyecto(undefined, 2), /con 2 avisos para corregir/)
})

/** Un proyecto de verdad, armado con el motor: devuelve su resumen y su snapshot. */
function armar(nombre, operaciones) {
  const servicio = obtenerServicioDeProyectoConVista({ directorio: directorioDeDatos(nuevoDir(nombre)), idProyecto: nuevoIdProyecto() })
  try {
    operaciones.forEach(([tipo, payload], i) => {
      const r = servicio.aplicar({ idOperacion: `${nombre}-${i}`, actor: "agente", baseRevision: servicio.snapshot().revision, tipo, payload })
      assert.equal(r.ok, true, `${tipo}: ${JSON.stringify(r)}`)
    })
    const snapshot = servicio.snapshot()
    return { snapshot, resumen: resumenDelProyecto(snapshot, crearConocimiento(construirCatalogoMinimoReal())) }
  } finally {
    servicio.cerrar()
  }
}

test("un proyecto al que le FALTA algo y no tiene nada para corregir: el renglón NO dice que está bien", () => {
  // Placa y un DHT22 sin pin: ningún aviso de los que frenan, y aun así no está listo.
  const { snapshot, resumen } = armar("jerga-incompleto", [
    ["SetPlaca", { placa: "esp32-devkit-v1" }],
    ["AgregarComponente", { tipo: "dht22" }],
  ])
  assert.equal(snapshot.validacion.readiness.listo, false, "precondición: el proyecto no está listo")
  assert.equal(snapshot.validacion.motivos.filter((m) => m.severidad === "blocking").length, 0, "precondición: sin nada para corregir (si esto cambia, esta prueba ya no mide el caso)")
  assert.ok(resumen.endsWith(`; cómo está: «${TEXTOS_DE_LA_VENTANA.estado.incompleto}».`), resumen)
  assert.doesNotMatch(resumen, /completo|ningún aviso|listo/i, resumen)
})

test("el renglón dice lo MISMO que el resumen de arriba de la ventana, palabra por palabra", () => {
  const { snapshot, resumen } = armar("jerga-igual-a-la-ventana", [
    ["SetPlaca", { placa: "esp32-devkit-v1" }],
    ["AgregarComponente", { tipo: "led" }],
  ])
  const enLaVentana = snapshot.vista.resumen.estado.texto
  assert.ok(Object.values(TEXTOS_DE_LA_VENTANA.estado).includes(enLaVentana), enLaVentana)
  assert.ok(resumen.includes(`cómo está: «${enLaVentana}»`), resumen)
  assert.doesNotMatch(resumen, /bloqueante|motivo/i, resumen)
})

test("`programa cargar` y la descripción de `vista-fisica` tampoco hablan de «motivos bloqueantes»", () => {
  const programa = readFileSync(join(REPO, "opencode/tool/programa.ts"), "utf8")
  const noCargo = programa.split("\n").filter((l) => l.includes('resultado: "NO SE CARGÓ — el proyecto tiene'))
  assert.equal(noCargo.length, 1, "no encuentro el renglón de «NO SE CARGÓ — el proyecto tiene…»: esta prueba no mira nada")
  // Sólo el TEXTO que le llega al modelo: el `codigo` interno (PROYECTO_CON_MOTIVOS_BLOQUEANTES) no cambia.
  const texto = /resultado: "([^"]*)"/.exec(noCargo[0])[1]
  assert.equal(texto, "NO SE CARGÓ — el proyecto tiene algo para corregir (está en la sección «Avisos» de la ventana): corregilo con `proyecto-fisico` antes de cargar.")
  const vista = readFileSync(join(REPO, "opencode/tool/vista-fisica.ts"), "utf8")
  const descripcion = /description: `([\s\S]*?)`,\n/.exec(vista)
  assert.ok(descripcion, "no encuentro la descripción de la tool")
  assert.doesNotMatch(descripcion[1], /bloqueante/i)
})

/** El párrafo del agente que empieza con ese título en negrita, hasta la línea en blanco. */
function parrafo(titulo) {
  const desde = AGENTE.indexOf(`**${titulo}`)
  assert.ok(desde >= 0, `el agente no tiene la regla «${titulo}»`)
  const hasta = AGENTE.indexOf("\n\n", desde)
  return AGENTE.slice(desde, hasta < 0 ? undefined : hasta)
}

// ── las reglas del agente ────────────────────────────────────────────────────────────────────

test("el agente tiene la regla de no escribir emojis en el chat, y dice por qué", () => {
  const regla = parrafo("Sin emojis")
  assert.match(regla, /consola de Windows que no los dibuja/)
  assert.match(regla, /cuadradito con un signo de pregunta/)
  assert.match(regla, /En el chat escribí sólo letras, números y la puntuación de siempre\./)
  assert.doesNotMatch(regla, /pod[eé]s usar|est[aá] bien usar|s[ií] pod[eé]s/i, "la regla no puede dar permiso")
})

test("…la regla le gana a los skills y a las tools, y deja pasar lo que la consola sí dibuja", () => {
  const desde = AGENTE.indexOf("\nEsto le gana a cualquier skill o herramienta que te dé un emoji.")
  assert.ok(desde >= 0, "falta el párrafo que dice que la regla le gana a los skills")
  const regla = AGENTE.slice(desde + 1, AGENTE.indexOf("\n\n", desde + 1))
  assert.match(regla, /El color de un cable se escribe con la palabra/)
  assert.match(regla, /contá lo que dice y dejá el emoji afuera/)
  assert.match(regla, /`│`, `─`, `┌`/)
  assert.match(regla, /la regla es para el chat/)
})

/** Emojis y pictogramas. Quedan AFUERA a propósito las flechas simples (→ ⇒ ← ↔), las rayas de
 * caja (│ ─ ┌) y las figuras que Consolas sí trae (■ ►): se vio «26→27» y el «■ Importante» en
 * la notebook, y los skills las usan en sus dibujos. De las figuras geométricas sólo entran las
 * que los sistemas pintan como emoji (▶ ◀ ▪ ▫ ◻ ◼ ◽ ◾). */
const EMOJIS = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{2300}-\u{23FF}\u{25B6}\u{25C0}\u{25AA}\u{25AB}\u{25FB}-\u{25FE}\u{2139}\u{203C}\u{2049}]/gu

test("el detector de emojis ve lo que tiene que ver y deja pasar lo que la consola dibuja", () => {
  for (const emoji of ["🔴", "⚫", "🟡", "✅", "⚠️", "🎉", "📖", "⏰", "ℹ", "▶", "🤖"]) assert.ok(emoji.match(EMOJIS), `no ve ${emoji}`)
  for (const bien of ["revisión 26→27", "A ⇒ B", "│ ─ ┌ ┐ └ ┘ ├", "■ Importante", "──►|──", "«hola» ¿sí? 30 °C · 70 %"]) assert.equal(bien.match(EMOJIS), null, bien)
})

test("las instrucciones del agente no dan el mal ejemplo: no traen ningún emoji", () => {
  assert.deepEqual(AGENTE.match(EMOJIS) ?? [], [])
})

test("el skill que dibuja las conexiones EN EL CHAT escribe el color con la palabra, sin círculos", () => {
  // El agente manda usar este skill cada vez que hay más de una pieza, y su dibujo va a la consola.
  const skill = readFileSync(join(REPO, "opencode/skills/diagramas-conexion/SKILL.md"), "utf8")
  assert.deepEqual(skill.match(EMOJIS) ?? [], [])
  assert.match(skill, /escribí el color CON LA PALABRA/)
  assert.match(skill, /├─amarillo─/)
})

/** La regla de las palabras internas, entera. */
function reglaDeLasPalabras() {
  const desde = AGENTE.indexOf("**Las palabras internas de las herramientas son para vos")
  assert.ok(desde >= 0, "falta la regla «Las palabras internas de las herramientas son para vos»")
  const hasta = AGENTE.indexOf("**Nivel de respuesta:**", desde)
  assert.ok(hasta > desde, "la regla tiene que estar antes de «Nivel de respuesta», en Estilo pedagógico")
  return AGENTE.slice(desde, hasta)
}

test("la tabla de las palabras internas dice EXACTAMENTE esto (fila por fila, no por frases sueltas)", () => {
  const filas = reglaDeLasPalabras().split("\n").filter((l) => l.startsWith("| ") && !l.startsWith("| Lo que te llega") && !l.startsWith("|---"))
  assert.deepEqual(filas, [
    "| `APLICADO — revisión 26→27` | «Ya quedó en el proyecto.» Y si el proyecto sigue con algo por corregir o por completar, decilo en la misma respuesta. |",
    "| `VACIADO — revisión 24→25: se quitaron …` | «El proyecto quedó vacío.» Contale también cuánto se quitó y que no quedó copia: lo trae esa misma línea. |",
    "| `COMPILADO — revisión 27, environment …` | «Compiló bien. Todavía no está en la placa.» |",
    "| `COMPILADO — …, pero el proyecto cambió …` | NO compiló lo que hay ahora: decilo, y volvé a compilar. |",
    "| «environment» | «la placa» |",
    "| «motivo bloqueante» | «algo para corregir» (está en la sección «Avisos» de la ventana) |",
    "| «el motor», «la IR», «el catálogo» | «el proyecto», «las piezas que conozco» |",
  ])
  assert.match(reglaDeLasPalabras(), /\nEl número de revisión no se lo digas: no le sirve\. Sólo si te lo pregunta\.\n/)
})

test("ninguna fila de la tabla promete más de lo que la herramienta comprobó", () => {
  // Nada de «cargado», «funcionando», «andando», «listo» o «terminado» en lo que se le dice al docente.
  const dichos = [...reglaDeLasPalabras().matchAll(/«([^»]+)»/g)].map((m) => m[1])
  assert.ok(dichos.length >= 8, "no encontré los dichos de la tabla: esta prueba no mira nada")
  for (const dicho of dichos) assert.doesNotMatch(dicho, /cargad|funcion|andando|\blisto\b|terminad/i, dicho)
})

test("los dos límites de la regla están escritos enteros: los fracasos, y lo que va tal cual", () => {
  const regla = reglaDeLasPalabras()
  const limites = regla.split("\n").filter((l) => l.startsWith("- **"))
  assert.deepEqual(limites, [
    "- **Lo que NO se hizo se dice con sus palabras.** `NO SE APLICÓ NADA`, `SÓLO LECTURA`, `SIMULACIÓN`, `NO SE GENERÓ EL PROGRAMA`, `NO SE CARGÓ`: sigue valiendo lo de siempre, decí exactamente eso y nunca lo conviertas en un éxito. La tabla es sólo para lo que salió bien, y decir «ya quedó» sigue pidiendo haber visto `APLICADO`.",
    "- **Lo que una herramienta escribe PARA el docente va tal cual.** La `explicacion` de `programa`, el `texto` de una regla que trae `leer`, el código de seis dígitos de `cuenta` y lo que `cuenta` devuelve: donde otra regla te manda repetirlo sin cambiarlo, se repite sin cambiarlo. Eso ya está en castellano de aula; no lo mejores.",
  ])
})

test("las reglas viejas sobre afirmar estados siguen ENTERAS, y el paréntesis nuevo no las pisa", () => {
  const desde = AGENTE.indexOf("### Afirmaciones de estado: SÓLO después de `APLICADO`")
  assert.ok(desde >= 0)
  const seccion = AGENTE.slice(desde, AGENTE.indexOf("\n### ", desde + 10))
  assert.match(seccion, /Tu relato calca esa línea, siempre:/)
  assert.match(seccion, /- Decí "armé", "rearmé", "ya quedó" o "vas a ver" \*\*sólo\*\* cuando la línea\n  diga `APLICADO`\./)
  assert.match(seccion, /- Si dice `NO SE APLICÓ NADA`, `SÓLO LECTURA` o `SIMULACIÓN`, decí exactamente\n  eso —con esas palabras—, nunca lo traduzcas a un éxito\./)
  const parentesis = /\(Calcar es no cambiarle el sentido\.[\s\S]*?\)\n/.exec(seccion)
  assert.ok(parentesis, "falta el paréntesis que apunta a la regla nueva")
  assert.match(parentesis[0], /Cuando salió BIEN/)
  assert.match(parentesis[0], /Cuando NO se hizo, vale la segunda viñeta de acá abajo, tal como está\./)
})
