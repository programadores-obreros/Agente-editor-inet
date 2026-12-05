// Corte U-1 — los tres pines especiales del Arduino UNO: D0, D1 y D13.
//
// QUÉ ESTABA MAL. Los catorce digitales del UNO llevaban `restricciones: []` y los catorce
// entraban al reparto automático. El bot podía elegir solo D0 o D1 (el puerto serie que comparte
// el cable USB: con algo conectado ahí la carga del programa y el Monitor Serie pueden fallar) o
// D13 (que tiene soldado el LED «L» de la placa: como entrada puede leer mal), y no avisaba nada.
// En el ESP32 el mismo caso ya estaba resuelto (GPIO1 y GPIO3 con `uartUsb`, fuera del pool).
//
// QUÉ PROTEGE CADA TEST, y la mutación que lo pone rojo (todas corridas; ver el commit):
//   1. marcas del dato            → sacar `uartUsb` de D0 o D1, o `ledDePlaca` de D13 (`placas.ts`)
//   2. fuera del reparto          → volver a meter 0, 1 o 13 en `UNO_POOL_DIGITAL`
//   3. LED en D0/D1               → sacar la marca `uartUsb`; cambiar la severidad a `blocking`
//   4. pulsador en D13            → sacar la marca `ledDePlaca`; borrar la regla de `catalogo.ts`;
//                                   cambiar su severidad
//   5. LED en D13 no avisa        → sacar la condición «no es una salida» de la regla
//   6. por dirección del terminal → invertir o sacar la condición «no es una salida»
//   7. texto para el alumno       → borrar o cambiar la entrada `PIN_LED_DE_PLACA`
//   8. identidad del catálogo     → dejar la versión en 2.7.0, o cambiar el dato sin subirla
//   9. recarga de un proyecto 2.7.0 → (comportamiento del motor; acá se fija para el UNO)
//  10. el ESP32 no cambia         → marcar o desmarcar cualquier pin del ESP32, o tocar su pool
//
// POR QUÉ LOS AVISOS SE MIRAN EN EL SNAPSHOT Y NO SÓLO EN LA FUNCIÓN. `evaluarRestriccionesPin`
// puede devolver lo correcto y que el proyecto no lo muestre (o que lo muestre como rechazo). Los
// tests 3, 4 y 5 arman el proyecto con el motor real y leen `validacion.motivos`: el assert mide
// lo que le llega al alumno, no lo que dice una función suelta.
//
// LO QUE ESTE ARCHIVO NO PRUEBA: nada en una placa real. Que algo en D0/D1 moleste la carga y
// cómo se porta el LED de D13 en la placa del dueño (deuda UNO-D13-01) queda sin verificar.

import { test } from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { REPO, catalogo, nuevoDir, nuevoIdProyecto, obtenerServicioDeProyecto, op } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { evaluarRestriccionesPin, asignarPin } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { proyectarVista } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))

const UNO = "arduino-uno"
const ESP32 = "esp32-devkit-v1"
const pinDe = (placa, id) => K.placa(placa).pines.find((p) => p.id === id)
const terminalDe = (tipo, id) => K.terminales(tipo).find((t) => t.id === id)

/** Motivos que hablan de un pin: los de restricción y los de capacidad. Deja afuera lo que no es
 * de este corte (por ejemplo, la resistencia que le falta a un LED recién puesto). */
const motivosDePin = (snapshot, idComponente) => snapshot.validacion.motivos.filter((m) => m.entidad?.id === idComponente && m.codigo.startsWith("PIN_"))

/** UNO + una pieza con un terminal en un pin, armado por el motor real. */
function proyectoUnoCon(nombre, tipo, terminal, pin) {
  const directorio = nuevoDir(nombre)
  const idProyecto = nuevoIdProyecto(nombre)
  const servicio = obtenerServicioDeProyecto({ directorio, idProyecto })
  let r = servicio.aplicar(op("SetPlaca", { placa: UNO }, servicio.snapshot().revision))
  assert.equal(r.ok, true, `SetPlaca: ${JSON.stringify(r.motivos)}`)
  r = servicio.aplicar(op("AgregarComponente", { tipo }, servicio.snapshot().revision))
  assert.equal(r.ok, true, `AgregarComponente: ${JSON.stringify(r.motivos)}`)
  const idComponente = servicio.snapshot().proyecto.componentes[0].id
  r = servicio.aplicar(op("AsignarPin", { componente: idComponente, terminal, pin }, servicio.snapshot().revision))
  return { servicio, idComponente, asignacion: r, directorio, idProyecto }
}

test("1. el dato: D0 y D1 llevan uartUsb, D13 lleva ledDePlaca y los otros once digitales no llevan nada", () => {
  assert.deepEqual(pinDe(UNO, "D0").restricciones, ["uartUsb"])
  assert.deepEqual(pinDe(UNO, "D1").restricciones, ["uartUsb"])
  assert.deepEqual(pinDe(UNO, "D13").restricciones, ["ledDePlaca"])
  for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) assert.deepEqual(pinDe(UNO, `D${n}`).restricciones, [], `D${n} no tiene nada conectado en la placa`)
  for (const n of [0, 1, 2, 3, 4, 5]) assert.deepEqual(pinDe(UNO, `A${n}`).restricciones, [], `A${n} no cambia`)
})

test("2. D0, D1 y D13 no salen como recomendados, pero siguen pudiendo elegirse a mano", () => {
  for (const id of ["D0", "D1", "D13"]) assert.equal(pinDe(UNO, id).enPoolAutomatico.digital, false, `${id} está fuera del reparto automático`)

  for (const [tipo, terminal] of [["led", "anodo"], ["pulsador", "senal"]]) {
    const oferta = K.pinesPermitidos(UNO, tipo, terminal)
    // Precondición: la oferta tiene recomendados. Sin esto, «ninguno de los tres es recomendado»
    // pasaría igual con una oferta vacía o con todo en `false`.
    assert.deepEqual(oferta.filter((p) => p.recomendado).map((p) => p.id), ["D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12"], `${tipo}: los recomendados son los once pines libres`)
    for (const id of ["D0", "D1", "D13"]) {
      const pin = oferta.find((p) => p.id === id)
      assert.ok(pin, `${tipo}: ${id} se sigue ofreciendo (se puede elegir a mano)`)
      assert.equal(pin.recomendado, false, `${tipo}: ${id} no se recomienda`)
    }
    // Los no recomendados van al final: el bot que toma el primero nunca cae en uno de estos.
    assert.deepEqual(oferta.slice(-3).map((p) => p.id), ["D0", "D1", "D13"], tipo)
  }
  // La oferta lleva el aviso que corresponde a cada pieza.
  const avisosDe = (tipo, terminal, id) => K.pinesPermitidos(UNO, tipo, terminal).find((p) => p.id === id).avisos
  assert.deepEqual(avisosDe("led", "anodo", "D0"), ["PIN_UART_USB"])
  assert.deepEqual(avisosDe("led", "anodo", "D13"), [])
  assert.deepEqual(avisosDe("pulsador", "senal", "D13"), ["PIN_LED_DE_PLACA"])

  // Elegir a mano: el motor acepta la asignación.
  for (const id of ["D0", "D1", "D13"]) {
    const { servicio, asignacion } = proyectoUnoCon(`uno-a-mano-${id}`, "led", "anodo", id)
    assert.equal(asignacion.ok, true, `${id}: ${JSON.stringify(asignacion.motivos)}`)
    servicio.cerrar()
  }
})

test("3. un LED en D0 o D1 del UNO da PIN_UART_USB como aviso y el proyecto sigue representable", () => {
  for (const id of ["D0", "D1"]) {
    const { servicio, idComponente, asignacion } = proyectoUnoCon(`uno-led-${id}`, "led", "anodo", id)
    assert.equal(asignacion.ok, true, `${id}: la operación no se rechaza`)
    const motivos = motivosDePin(servicio.snapshot(), idComponente)
    assert.equal(motivos.length, 1, JSON.stringify(motivos))
    assert.equal(motivos[0].codigo, "PIN_UART_USB")
    assert.equal(motivos[0].severidad, "warning", "aviso: no bloquea")
    assert.equal(motivos[0].clasificacion, "representable")
    assert.deepEqual(motivos[0].datos, { pin: id, terminal: "anodo", restriccion: "uartUsb", impacto: "carga del programa y Monitor Serie" })
    servicio.cerrar()
  }
  // Con una pieza sin requisitos propios se ve que el aviso, solo, no saca al proyecto de «listo».
  const { servicio, idComponente } = proyectoUnoCon("uno-pulsador-D0", "pulsador", "senal", "D0")
  const s = servicio.snapshot()
  assert.deepEqual(s.validacion.motivos.filter((m) => m.entidad?.id === idComponente).map((m) => [m.codigo, m.severidad]), [["PIN_UART_USB", "warning"]])
  assert.equal(s.validacion.readiness.listo, true, "un aviso no bloquea")
  servicio.cerrar()
})

test("4. un pulsador en D13 del UNO da PIN_LED_DE_PLACA como aviso, sin bloquear", () => {
  const { servicio, idComponente, asignacion } = proyectoUnoCon("uno-pulsador-D13", "pulsador", "senal", "D13")
  assert.equal(asignacion.ok, true, "la operación no se rechaza")
  const s = servicio.snapshot()
  const motivos = s.validacion.motivos.filter((m) => m.entidad?.id === idComponente)
  assert.equal(motivos.length, 1, JSON.stringify(motivos))
  assert.equal(motivos[0].codigo, "PIN_LED_DE_PLACA")
  assert.equal(motivos[0].categoria, "tecnica")
  assert.equal(motivos[0].severidad, "warning")
  assert.equal(motivos[0].clasificacion, "representable")
  assert.deepEqual(motivos[0].datos, { pin: "D13", terminal: "senal", restriccion: "ledDePlaca" })
  assert.equal(s.validacion.readiness.listo, true, "un aviso no bloquea")
  servicio.cerrar()

  // Control: el mismo pulsador en un pin común no trae nada. Sin esto, el test de arriba pasaría
  // con una regla que avise en cualquier pin.
  const comun = proyectoUnoCon("uno-pulsador-D2", "pulsador", "senal", "D2")
  assert.deepEqual(comun.servicio.snapshot().validacion.motivos.filter((m) => m.entidad?.id === comun.idComponente), [])
  comun.servicio.cerrar()
})

test("5. un LED en D13 del UNO no da ningún aviso de pin", () => {
  const { servicio, idComponente, asignacion } = proyectoUnoCon("uno-led-D13", "led", "anodo", "D13")
  assert.equal(asignacion.ok, true)
  const s = servicio.snapshot()
  // Precondición: el pin quedó asignado de verdad. Si la asignación no se hubiera guardado, «no
  // hay avisos» sería cierto por la razón equivocada.
  assert.ok(JSON.stringify(s.proyecto).includes('"D13"'), "el LED quedó en D13")
  assert.deepEqual(motivosDePin(s, idComponente), [])
  // Y lo que sí tiene el LED es lo mismo que en un pin común: D13 no le suma ni le saca nada.
  const comun = proyectoUnoCon("uno-led-D2", "led", "anodo", "D2")
  const codigos = (x, id) => x.validacion.motivos.filter((m) => m.entidad?.id === id).map((m) => [m.codigo, m.severidad])
  assert.deepEqual(codigos(s, idComponente), codigos(comun.servicio.snapshot(), comun.idComponente))
  servicio.cerrar()
  comun.servicio.cerrar()
})

test("6. PIN_LED_DE_PLACA depende del sentido del terminal: avisa en todo lo que no es salida, y sólo ahí", () => {
  const d13 = pinDe(UNO, "D13")
  const vistos = { salida: 0, entrada: 0, bidireccional: 0 }
  for (const componente of catalogo.componentes) {
    for (const terminal of componente.terminales) {
      if (!terminal.asignable || asignarPin(terminal, d13) !== null) continue // no va a un GPIO, o no entra en D13
      vistos[terminal.direccion]++
      const avisa = evaluarRestriccionesPin(terminal, d13).some((m) => m.codigo === "PIN_LED_DE_PLACA")
      assert.equal(avisa, terminal.direccion !== "salida", `${componente.id}.${terminal.id} (${terminal.direccion})`)
    }
  }
  // El guard se prueba a sí mismo: el recorrido tocó los tres sentidos. Si el catálogo dejara de
  // tener alguno, el bucle de arriba pasaría sin haber medido ese caso.
  for (const [direccion, cuantos] of Object.entries(vistos)) assert.ok(cuantos > 0, `ningún terminal «${direccion}» pasó por el recorrido`)

  // Casos con nombre, para que la falla se lea sola.
  assert.deepEqual(evaluarRestriccionesPin(terminalDe("led", "anodo"), d13), [])
  assert.deepEqual(evaluarRestriccionesPin(terminalDe("pulsador", "senal"), d13).map((m) => m.codigo), ["PIN_LED_DE_PLACA"])
  assert.deepEqual(evaluarRestriccionesPin(terminalDe("dht22", "senal"), d13).map((m) => m.codigo), ["PIN_LED_DE_PLACA"], "un bus bidireccional también lee")
  // En un pin sin la marca no avisa nunca, sea cual sea el terminal.
  assert.deepEqual(evaluarRestriccionesPin(terminalDe("pulsador", "senal"), pinDe(UNO, "D12")), [])
})

test("7. el motivo nuevo le llega al alumno con su texto", () => {
  const { servicio } = proyectoUnoCon("uno-texto-D13", "pulsador", "senal", "D13")
  const vista = proyectarVista(servicio.snapshot().proyecto, catalogo)
  const motivo = vista.motivos.find((m) => m.codigo === "PIN_LED_DE_PLACA")
  assert.ok(motivo, JSON.stringify(vista.motivos.map((m) => m.codigo)))
  // Texto PROPUESTO, pendiente de aprobación del dueño: si se aprueba otro, se cambia acá también.
  assert.equal(motivo.explicacion, "D13 tiene conectado el LED de la placa: como entrada puede leer mal. Elegí otro pin.")
  servicio.cerrar()
})

/** La identidad que el corte U-1 reemplazó. Literal: `CATALOGO_FIJADO.anterior` ya no es ella. */
const IDENTIDAD_270 = Object.freeze({ version: "2.7.0", hash: "9b452f6281c024e16bec0e5be7433c22ecbc092563d73e3401b8c9bf38256fbf" })

// REESCRITO A PROPÓSITO en el corte de la familia A (catálogo 2.9.0), como anunciaba el comentario
// de abajo: decía `version === "2.8.0"` y `anterior` = 2.7.0. Ahora el activo es la 2.9.0 y
// `anterior` es la 2.8.0 (lo protege `familia-a-contacto.test.mjs`, ID-1). Lo que este test sigue
// protegiendo de U-1 es que la 2.7.0 quedó atrás: su hash no es el activo.
test("8. identidad: el catálogo activo es el fijado y la 2.7.0 que U-1 reemplazó ya no es la activa", () => {
  assert.equal(K.catalogo.version, CATALOGO_FIJADO.version)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  // Antes: «Estos dos literales valen mientras 2.8.0 sea la versión activa. Cuando el catálogo
  // vuelva a subir, `anterior` pasa a ser 2.8.0 y este bloque se actualiza junto con el fixture».
  assert.notEqual(IDENTIDAD_270.hash, K.catalogo.hash, "el dato del UNO entra al hash")
})

// REESCRITO A PROPÓSITO en el corte de la familia A: usaba `CATALOGO_FIJADO.anterior`, que era la
// 2.7.0. Al subir a 2.9.0, `anterior` pasó a ser la 2.8.0, que YA trae el aviso de D13: el test
// seguía verde, pero dejaba de probar lo que dice su título (un proyecto de ANTES del aviso). Se
// fija la 2.7.0 literal.
test("9. un proyecto de UNO guardado con el catálogo 2.7.0 recarga, conserva createdWith, ve CATALOGO_CAMBIO_DETECTADO y los avisos nuevos", () => {
  const anterior = IDENTIDAD_270
  const { servicio, idComponente, directorio, idProyecto } = proyectoUnoCon("uno-recarga-270", "pulsador", "senal", "D13")
  servicio.cerrar()
  const ruta = join(directorio, `${idProyecto}.json`)
  // El documento tal como lo habría escrito el catálogo anterior: sólo cambia createdWith.
  writeFileSync(ruta, JSON.stringify({ ...JSON.parse(readFileSync(ruta, "utf8")), catalogoVersion: anterior.version, catalogoHash: anterior.hash }))

  const recargado = obtenerServicioDeProyecto({ directorio, idProyecto })
  try {
    const s = recargado.snapshot()
    assert.equal(s.catalogoHash, anterior.hash, "createdWith se conserva al recargar")
    const aviso = s.validacion.motivos.find((m) => m.codigo === "CATALOGO_CAMBIO_DETECTADO")
    assert.ok(aviso, JSON.stringify(s.validacion.motivos))
    assert.equal(aviso.severidad, "info")
    assert.equal(aviso.datos.catalogoHashGuardado, anterior.hash)
    assert.equal(aviso.datos.catalogoHashActivo, K.catalogo.hash)
    // El proyecto viejo, que tenía el pulsador en D13 sin ningún aviso, ahora lo muestra y sigue listo.
    assert.deepEqual(s.validacion.motivos.filter((m) => m.entidad?.id === idComponente).map((m) => [m.codigo, m.severidad]), [["PIN_LED_DE_PLACA", "warning"]])
    assert.equal(s.validacion.readiness.listo, true)
  } finally {
    recargado.cerrar()
  }
  const enDisco = JSON.parse(readFileSync(ruta, "utf8"))
  assert.equal(enDisco.catalogoHash, anterior.hash, "sin reescritura en disco")
  assert.equal(enDisco.catalogoVersion, anterior.version, "sin migración de versión en disco")
})

// REESCRITO A PROPÓSITO en CK-FAMILIA-A (catálogo 2.10.0, 2026-12-04): la huella de abajo se
// comparaba contra los pines del ESP32 tal cual. Ese corte le sumó a GPIO0 la restricción
// `arranqueEnBajoSinPrograma` (decisión del dueño, recomendación 2 de la familia A), así que la
// huella cruda se movió, como tenía que pasar. Ahora se compara la MISMA huella con esa restricción
// quitada (prueba de que U-1 no tocó el ESP32 y de que CK-FAMILIA-A tocó sólo eso), y se afirma
// aparte que la restricción nueva está en GPIO0 y en ningún otro pin.
// REESCRITO OTRA VEZ en la llave con transistor (2.11.0, 2026-12-05): la restricción `altoAlArrancar`
// (GPIO0, 1, 3, 5, 14 y 15) también es posterior a U-1. Se quita igual que la de la familia A, y se
// afirma aparte en qué pines está: la huella de 2.7.0 sigue probando que U-1 no tocó el ESP32.
test("10. el ESP32 no cambia por U-1: sus pines, restricciones y pool quedan idénticos (salvo las restricciones posteriores: GPIO0 de CK-FAMILIA-A y `altoAlArrancar` de la llave)", () => {
  const pines = K.placa(ESP32).pines
  // Huella de `JSON.stringify(pines)` medida en el commit 8f9eaeb (catálogo 2.7.0), ANTES de este
  // corte, con el mismo cálculo. Cubre id, banco, número, etiquetas, capacidades, restricciones y
  // pool de los 32 pines: cualquier cambio en el ESP32 la mueve.
  assert.equal(pines.length, 32)
  assert.deepEqual(pines.filter((p) => p.restricciones.includes("arranqueEnBajoSinPrograma")).map((p) => p.id), ["GPIO0"])
  assert.deepEqual(pines.filter((p) => p.restricciones.includes("altoAlArrancar")).map((p) => p.id), ["GPIO0", "GPIO1", "GPIO3", "GPIO5", "GPIO14", "GPIO15"])
  const posteriores = ["arranqueEnBajoSinPrograma", "altoAlArrancar"]
  const sinLaDeFamiliaA = pines.map((p) => ({ ...p, restricciones: p.restricciones.filter((r) => !posteriores.includes(r)) }))
  assert.equal(createHash("sha256").update(JSON.stringify(sinLaDeFamiliaA)).digest("hex"), "677ad85ed7b1943e0c5d86591f3e69df796362c8f3f3df9ba47e6a3359dfd6a4")
  // Y, legible: la restricción nueva es sólo del UNO.
  assert.ok(!pines.some((p) => p.restricciones.includes("ledDePlaca")), "ningún pin del ESP32 lleva ledDePlaca")
  assert.deepEqual(pines.filter((p) => p.restricciones.includes("uartUsb")).map((p) => p.id), ["GPIO1", "GPIO3"])
  // Un pulsador en un pin común del ESP32 sigue sin avisos.
  assert.deepEqual(evaluarRestriccionesPin(terminalDe("pulsador", "senal"), pinDe(ESP32, "GPIO4")), [])
})
