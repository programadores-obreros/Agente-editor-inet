// Catálogo 2.16.0 — el Echo del HC-SR04 en GPIO0 ya no queda «listo».
//
// QUÉ ESTABA MAL (un OK falso publicado, hallado el 2026-12-06 en la revisión de tecnia-bot-67). En
// el ESP32, GPIO0 en BAJO al arrancar manda la placa a modo de descarga y el programa no corre
// (Espressif, ESP32 Series Datasheet v5.3, Tablas 3-1 y 3-3). El Echo del HC-SR04 está en bajo
// mientras el módulo no mide, y encima su divisor pone 2 kΩ entre el pin y GND, que le ganan al
// pull-up interno de ≈45 kΩ: GPIO0 queda en 3,3 V × 2 / (2 + 45) ≈ 0,14 V (CALCULADO). La familia A
// (catálogo 2.10.0) bloqueaba GPIO0 sólo para un terminal con `requierePullUpInterno` (un contacto);
// el Echo no lo declara, así que con Echo en GPIO0 el proyecto quedaba listo con un `PIN_STRAPPING`
// informativo y nada más, y generaba programa.
//
// QUÉ CAMBIÓ. El Echo declara `bajoEnReposo: true` (dato del terminal, entra al hash) y la misma
// regla de `evaluarRestriccionesPin` pasa a ser `(requierePullUpInterno || bajoEnReposo) &&
// arranqueEnBajoSinPrograma`. Para el Echo el código es `PIN_ARRANQUE_EN_BAJO` (blocking,
// representable), con su propio texto: no es un contacto. Los contactos siguen con
// `PIN_ARRANQUE_CON_CONTACTO`, igual que antes. El codegen no mira el dato: Echo sigue sin pull-up.
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe (cada una se mutó antes del commit):
//   E1 el dato: sólo el Echo lo declara              → sacar `bajoEnReposo` del Echo, ponerlo en Trig
//   E2 Echo en GPIO0: bloquea, no listo, sin programa → sacar el `||` de la regla, cambiar el código
//   E3 Echo en GPIO18: programa byte a byte igual al   → que el codegen ponga pull-up por el dato
//      de la 2.10.0 (salvo el hash), sin INPUT_PULLUP
//   E4 un contacto en GPIO0 sigue con su código        → unificar los códigos
//   E5 Trig en GPIO0 no bloquea por esto (es salida)   → declarar el dato en Trig
//   E6 en cualquier otro pin del ESP32 y en el UNO, el → que la regla mire el dato sin la restricción
//      Echo da lo mismo que sin el dato
//   E7 GPIO0 no se le ofrece al Echo                   → bajar la severidad
//   E8 texto para el alumno (PROPUESTO), sin contactos → borrar o cambiar la entrada
//   (dejar el dato fuera del hash lo agarra ID-1 de `familia-a-contacto.test.mjs` y el fijado)
//
// LO QUE ESTE ARCHIVO NO PRUEBA: nada en una placa. Que el Echo con el divisor deje GPIO0 en bajo al
// arrancar y la placa no corra el programa es CALCULADO e INFERIDO de las hojas, no medido. El
// texto para el alumno está PROPUESTO, sin aprobar.
//
// La huella del programa de E3 se tomó en a3606dd (catálogo 2.10.0), ANTES de tocar nada, con este
// mismo proyecto; el hash del catálogo se reemplaza por `<HASH>` antes de calcularla.

import { test } from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { evaluarRestriccionesPin } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { generarPrograma } = await import(join(REPO, "opencode/codegen/programa.ts"))
const { explicarMotivos } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))

const ESP32 = "esp32-devkit-v1"
const UNO = "arduino-uno"
const sha = (s) => createHash("sha256").update(s).digest("hex")
const HUELLA_2100 = Object.freeze({
  main: "0624596dd4b09f2ba2059aa1fd4c7f5020efeb5e9ea080641cd971999028cb0a",
  ini: "b4ea2df4fc2401ec488b0254ff714176119e561447817a99631de64da7321fde",
})

function proyecto(ops) {
  let p = crearProyecto({ catalogoVersion: K.catalogo.version, catalogoHash: K.catalogo.hash, generadorId: () => "proyecto-echo-gpio0", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, K.catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const conectar = (desde, hasta) => ["Conectar", { desde: { componente: desde[0], terminal: desde[1] }, hasta: { componente: hasta[0], terminal: hasta[1] } }]
/** ESP32 + HC-SR04 (cmp-0) + LED (cmp-1) con su resistencia (cmp-2) + el divisor de Echo (cmp-3, cmp-4) + «a menos de 20 cm, encender». */
const ultrasonico = ({ trig, echo, led = "GPIO19" }) =>
  proyecto([
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo: "hcsr04" }],
    ["AgregarComponente", { tipo: "led" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AgregarComponente", { tipo: "resistencia" }],
    ["AsignarPin", { componente: "cmp-0", terminal: "trig", pin: trig }],
    ["AsignarPin", { componente: "cmp-0", terminal: "echo", pin: echo }],
    ["AsignarPin", { componente: "cmp-1", terminal: "anodo", pin: led }],
    conectar(["cmp-2", "a"], ["cmp-1", "anodo"]),
    conectar(["cmp-0", "echo"], ["cmp-3", "a"]),
    conectar(["cmp-3", "b"], ["cmp-4", "a"]),
    ["SetComportamiento", { comportamiento: { cuando: { sensor: "cmp-0", capacidad: "distancia", comparador: "<", umbral: { valor: 20, unidad: "cm", magnitud: "distancia" } }, entonces: { actuador: "cmp-1", accion: "encender" } } }],
  ])
const motivosPin = (p, id = "cmp-0") => validarProyecto(p, K.catalogo).filter((m) => m.entidad?.id === id && m.codigo.startsWith("PIN_"))
const listo = (p) => derivarReadiness(p, validarProyecto(p, K.catalogo)).listo
const terminal = (tipo, id) => K.catalogo.componentes.find((c) => c.id === tipo).terminales.find((t) => t.id === id)
const pinesDe = (placa) => K.catalogo.placas.find((p) => p.id === placa).pines

// E1 se reescribió a propósito en la 2.17.0 (2026-12-06): decía «sólo el Echo del HC-SR04». El
// RCWL-1601 entró con el mismo protocolo y su Echo declara el mismo dato (lo prueba ARR-1 de
// `ck-rcwl1601.test.mjs`). La lista sigue siendo exacta: ningún otro terminal, Trig tampoco.
test("E1 el dato: `bajoEnReposo` lo declaran los Echo del HC-SR04 y del RCWL-1601, y ningún otro terminal del catálogo (Trig tampoco)", () => {
  const con = K.catalogo.componentes.flatMap((c) => c.terminales.filter((t) => t.bajoEnReposo !== undefined).map((t) => [c.id, t.id, t.bajoEnReposo]))
  assert.deepEqual(con, [["hcsr04", "echo", true], ["rcwl1601", "echo", true]])
  assert.equal(terminal("hcsr04", "trig").bajoEnReposo, undefined)
  assert.equal(terminal("hcsr04", "echo").requierePullUpInterno ?? false, false, "el Echo no pide pull-up: no es un contacto")
})

test("E2 Echo en GPIO0 del ESP32: PIN_ARRANQUE_EN_BAJO bloqueante y representable, no queda listo y no hay programa", () => {
  const p = ultrasonico({ trig: "GPIO5", echo: "GPIO0" })
  const motivos = motivosPin(p)
  assert.deepEqual(motivos.map((m) => [m.codigo, m.severidad, m.clasificacion]), [["PIN_ARRANQUE_EN_BAJO", "blocking", "representable"], ["PIN_STRAPPING", "info", "representable"]])
  assert.deepEqual(motivos[0].datos, { pin: "GPIO0", terminal: "echo", restriccion: "arranqueEnBajoSinPrograma" })
  assert.equal(listo(p), false)
  const r = generarPrograma(p, K)
  assert.equal(r.ok, false)
  assert.equal(r.error.codigo, "CODEGEN_PROYECTO_NO_LISTO")
  assert.ok(r.error.datos.motivos.some((m) => m.codigo === "PIN_ARRANQUE_EN_BAJO"), JSON.stringify(r.error.datos.motivos))
  assert.ok(!("archivos" in r))
})

test("E3 Echo en GPIO18 y Trig en GPIO5: sin motivos de pin, listo, y el programa es byte a byte el de la 2.10.0 salvo el hash, sin INPUT_PULLUP", () => {
  const p = ultrasonico({ trig: "GPIO5", echo: "GPIO18" })
  assert.deepEqual(motivosPin(p), [])
  assert.equal(listo(p), true)
  const r = generarPrograma(p, K)
  assert.equal(r.ok, true, JSON.stringify(r.error ?? null))
  const main = r.archivos["src/main.cpp"]
  assert.equal(main.split(K.catalogo.hash).length, 2, "el hash del catálogo está una sola vez (en la cabecera)")
  assert.equal(sha(main.replaceAll(K.catalogo.hash, "<HASH>")), HUELLA_2100.main, "el programa cambió")
  assert.equal(sha(r.archivos["platformio.ini"]), HUELLA_2100.ini)
  assert.doesNotMatch(main, /INPUT_PULLUP/)
  assert.match(main, /pinMode\(PIN_CMP_0_ECHO, INPUT\);/)
  assert.doesNotMatch(readFileSync(join(REPO, "opencode/codegen/derivaciones.ts"), "utf8"), /bajoEnReposo/, "el codegen no mira el dato")
})

test("E4 un contacto en GPIO0 sigue con PIN_ARRANQUE_CON_CONTACTO, el mismo motivo de antes", () => {
  const senal = terminal("pulsador", "senal")
  const gpio0 = pinesDe(ESP32).find((p) => p.id === "GPIO0")
  assert.deepEqual(evaluarRestriccionesPin(senal, gpio0), [
    { codigo: "PIN_STRAPPING", categoria: "tecnica", severidad: "info", clasificacion: "representable", datos: { pin: "GPIO0", terminal: "senal", restriccion: "strapping" } },
    { codigo: "PIN_ARRANQUE_CON_CONTACTO", categoria: "tecnica", severidad: "blocking", clasificacion: "representable", datos: { pin: "GPIO0", terminal: "senal", restriccion: "arranqueEnBajoSinPrograma" } },
  ])
  // Un terminal que declarara los dos datos es un contacto: manda su código, no el del Echo.
  assert.deepEqual(evaluarRestriccionesPin({ ...senal, bajoEnReposo: true }, gpio0).map((m) => m.codigo), ["PIN_STRAPPING", "PIN_ARRANQUE_CON_CONTACTO"])
})

test("E5 Trig en GPIO0 no bloquea por esto (es una salida de la placa): sólo el aviso informativo, y queda listo", () => {
  const p = ultrasonico({ trig: "GPIO0", echo: "GPIO18" })
  assert.deepEqual(motivosPin(p).map((m) => [m.codigo, m.severidad, m.datos.terminal]), [["PIN_STRAPPING", "info", "trig"]])
  assert.equal(listo(p), true)
})

test("E6 fuera de GPIO0 del ESP32 (y en todo el UNO, que no tiene la restricción) el Echo da exactamente lo mismo que sin el dato", () => {
  const echo = terminal("hcsr04", "echo")
  const { bajoEnReposo, ...sinDato } = echo
  assert.equal(bajoEnReposo, true)
  assert.ok(!pinesDe(UNO).some((p) => p.restricciones.includes("arranqueEnBajoSinPrograma")))
  for (const placa of [ESP32, UNO]) {
    for (const pin of pinesDe(placa)) {
      if (placa === ESP32 && pin.id === "GPIO0") continue
      assert.deepEqual(evaluarRestriccionesPin(echo, pin), evaluarRestriccionesPin(sinDato, pin), `${placa} ${pin.id}`)
    }
  }
})

test("E7 GPIO0 no se le ofrece al Echo; al Trig sí, con el aviso informativo", () => {
  assert.equal(K.pinesPermitidos(ESP32, "hcsr04", "echo").some((p) => p.id === "GPIO0"), false)
  assert.ok(K.pinesPermitidos(ESP32, "hcsr04", "echo").some((p) => p.id === "GPIO18"))
  assert.deepEqual(K.pinesPermitidos(ESP32, "hcsr04", "trig").find((p) => p.id === "GPIO0")?.avisos, ["PIN_STRAPPING"])
})

test("E8 el alumno lee el motivo en palabras (texto PROPUESTO), sin hablar de contactos", () => {
  const fuente = readFileSync(join(REPO, "opencode/vista-fisica/explicaciones-motivos.ts"), "utf8")
  assert.match(fuente, /texto PROPUESTO[^\n]*\n[^\n]*\n\s*PIN_ARRANQUE_EN_BAJO:/, "la entrada está marcada como PROPUESTA en el fuente")
  const p = ultrasonico({ trig: "GPIO5", echo: "GPIO0" })
  const [m] = explicarMotivos(validarProyecto(p, K.catalogo), p, K.catalogo, K).filter((x) => x.codigo === "PIN_ARRANQUE_EN_BAJO")
  const nombre = K.nombre("componente", "hcsr04")
  assert.equal(m.explicacion, `El ${nombre} no puede ir al GPIO0: mientras no mide, deja ese pin en bajo, y si la placa arranca así entra en modo de descarga y tu programa no corre. Elegí otro pin.`)
  assert.doesNotMatch(m.explicacion, /contacto|cerrad/)
})
