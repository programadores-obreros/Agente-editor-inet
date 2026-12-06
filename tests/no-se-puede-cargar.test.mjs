// Lo que impide generar y cargar el programa le llega al modelo dicho, no para deducir.
//
// POR QUÉ EXISTE (H3, sesión de placa del 2026-12-06). El núcleo marcó un pin no permitido y el
// asistente se lo presentó al docente como algo opcional («podrías cambiar el pin»). El docente
// no entendió que así no se podía cargar. El dato estaba en la salida de `proyecto-fisico`, pero
// como `severidad: "blocking"` dentro de cada motivo, en inglés, mezclado con los avisos que sí
// son opcionales y debajo de un «APLICADO — revisión X→Y». En `vista-fisica` decía «con 1 aviso
// para corregir», y «aviso» suena a sugerencia.
//
// QUÉ MIDEN ESTAS PRUEBAS Y QUÉ NO.
//   - Con el motor real: un proyecto con algo que frena trae `noSePuedeCargar` en `leer`, en un
//     `aplicar` que entró y en un `simular` (con su texto «SI SE APLICA»); uno sin nada que frene
//     no lo trae; un rechazo (no cambió nada) tampoco, porque eso ya lo dice `resultado`.
//   - Un proyecto INCOMPLETO (falta un pin) no lo trae: ahí no hay nada que frene, y que el campo
//     falte no quiere decir «listo». La prueba lo fija para que nadie lo convierta en un «listo».
//   - NO miden que el modelo lo diga bien: eso sólo se ve hablando con el bot.
//   - El `resultado.ok ?` de `aplicar`/`simular` NO tiene test que lo ponga rojo (mutación medida
//     el 2026-12-06: sacarlo deja todo verde). Con el motor de hoy un rechazo trae sólo motivos
//     `rechazo`, que el filtro ya descarta: se probó un lote con GPIO34 más una operación que
//     rechaza y volvió sólo REFERENCIA_INEXISTENTE. Queda como cinturón por si el motor cambia.
//   - Los motivos que se cuentan se sacan de la salida misma y se comparan con la lista del
//     marcador, para que el marcador no pueda quedarse con una lista vieja o inventada.

import { test } from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO, nuevoDir, nuevoIdProyecto, GPIO_X } from "./phase2-helpers.mjs"

const proyectoFisico = (await import(join(REPO, "opencode/tool/proyecto-fisico.ts"))).default
const { marcadorDeNoSePuedeCargar } = await import(join(REPO, "opencode/tool/proyecto-fisico.ts"))
const { resumenDelProyecto, noSePuedeCargar } = await import(join(REPO, "opencode/tool/vista-fisica.ts"))
const { directorioDeDatos } = await import(join(REPO, "opencode/vista-fisica/ubicacion-proyecto.ts"))
const { obtenerServicioDeProyectoConVista } = await import(join(REPO, "opencode/servidor/servicio-con-vista.ts"))
const { construirCatalogoMinimoReal } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))

const llamar = async (args, dir) => JSON.parse(await proyectoFisico.execute(args, { directory: dir }))
const frenan = (motivos) => motivos.filter((m) => m.severidad === "blocking" && m.clasificacion !== "rechazo")

/** ESP32 + pulsador. Devuelve el directorio, el id del proyecto, el id del pulsador y la revisión. */
async function placaConPulsador(nombre) {
  const dir = nuevoDir(nombre)
  const idProyecto = nuevoIdProyecto()
  const r = await llamar({ accion: "aplicar", idProyecto, baseRevision: 0, operaciones: [{ tipo: "SetPlaca", payload: { placa: "esp32-devkit-v1" } }, { tipo: "AgregarComponente", payload: { tipo: "pulsador" } }] }, dir)
  assert.equal(r.ok, true, JSON.stringify(r.motivos))
  const lectura = await llamar({ accion: "leer", idProyecto }, dir)
  return { dir, idProyecto, idPulsador: lectura.componentes.find((c) => c.tipo === "pulsador").id, revision: lectura.revision }
}

const pinDelPulsador = (idPulsador, pin) => [{ tipo: "AsignarPin", payload: { componente: idPulsador, terminal: "senal", pin } }]

test("un pin que frena (pulsador en GPIO34): `aplicar` y `leer` traen noSePuedeCargar, con la lista exacta", async () => {
  const { dir, idProyecto, idPulsador, revision } = await placaConPulsador("h3-frena")
  const r = await llamar({ accion: "aplicar", idProyecto, baseRevision: revision, operaciones: pinDelPulsador(idPulsador, "GPIO34") }, dir)
  assert.equal(r.ok, true, "el commit entra: es un motivo representable, no un rechazo")
  assert.equal(Object.keys(r)[0], "resultado", "`resultado` sigue siendo lo primero")
  assert.equal(Object.keys(r)[1], "noSePuedeCargar", "el marcador va inmediatamente después de `resultado`")
  assert.ok(frenan(r.motivos).some((m) => m.codigo === "PIN_SIN_PULLUP_INTERNO"), "precondición: el motor marcó el pin")
  assert.match(r.noSePuedeCargar.aviso, /^NO SE PUEDE GENERAR NI CARGAR el programa hasta resolver: /)
  assert.deepEqual(r.noSePuedeCargar.hayQueResolver, frenan(r.motivos).map((m) => ({ codigo: m.codigo, explicacion: m.explicacion })))
  for (const m of frenan(r.motivos)) assert.ok(r.noSePuedeCargar.aviso.includes(m.explicacion), `el aviso repite la explicación tal cual: ${m.explicacion}`)
  assert.match(r.noSePuedeCargar.comoDecirlo, /NO es opcional/)

  const lectura = await llamar({ accion: "leer", idProyecto }, dir)
  assert.equal(Object.keys(lectura)[1], "noSePuedeCargar")
  assert.deepEqual(lectura.noSePuedeCargar.hayQueResolver, frenan(lectura.motivos).map((m) => ({ codigo: m.codigo, explicacion: m.explicacion })))
  assert.match(lectura.noSePuedeCargar.aviso, /^NO SE PUEDE GENERAR NI CARGAR/)
})

test("`simular` con un pin que frena lo dice en condicional: SI SE APLICA", async () => {
  const { dir, idProyecto, idPulsador, revision } = await placaConPulsador("h3-simular")
  const r = await llamar({ accion: "simular", idProyecto, baseRevision: revision, operaciones: pinDelPulsador(idPulsador, "GPIO34") }, dir)
  assert.equal(r.ok, true)
  assert.match(r.noSePuedeCargar.aviso, /^SI SE APLICA, NO SE VA A PODER GENERAR NI CARGAR/)
})

test("sin nada que frene (pulsador en un pin que sirve): ni `aplicar` ni `leer` traen el marcador", async () => {
  const { dir, idProyecto, idPulsador, revision } = await placaConPulsador("h3-no-frena")
  const r = await llamar({ accion: "aplicar", idProyecto, baseRevision: revision, operaciones: pinDelPulsador(idPulsador, GPIO_X) }, dir)
  assert.equal(r.ok, true)
  assert.equal(frenan(r.motivos).length, 0, `precondición: nada que frene (si esto cambia, la prueba ya no mide el caso): ${JSON.stringify(r.motivos)}`)
  assert.equal("noSePuedeCargar" in r, false)
  const lectura = await llamar({ accion: "leer", idProyecto }, dir)
  assert.equal("noSePuedeCargar" in lectura, false)
})

test("un proyecto INCOMPLETO (pulsador sin pin) no trae el marcador: no hay nada que frene, y eso no lo vuelve «listo»", async () => {
  const { dir, idProyecto } = await placaConPulsador("h3-incompleto")
  const lectura = await llamar({ accion: "leer", idProyecto }, dir)
  assert.equal(frenan(lectura.motivos).length, 0, `precondición: ${JSON.stringify(lectura.motivos)}`)
  assert.equal("noSePuedeCargar" in lectura, false)
  assert.doesNotMatch(JSON.stringify(lectura).slice(0, 200), /listo/i, "la ausencia del marcador no se dice como «listo»")
})

test("un rechazo no trae el marcador: no cambió nada y ya lo dice `resultado`", async () => {
  const { dir, idProyecto, revision } = await placaConPulsador("h3-rechazo")
  const r = await llamar({ accion: "aplicar", idProyecto, baseRevision: revision, operaciones: [{ tipo: "AsignarPin", payload: { componente: "no-existe", terminal: "senal", pin: "GPIO34" } }] }, dir)
  assert.equal(r.ok, false, "precondición: el motor lo rechaza")
  assert.match(r.resultado, /^NO SE APLICÓ NADA/)
  assert.equal("noSePuedeCargar" in r, false)
})

test("marcadorDeNoSePuedeCargar (función pura): sólo cuenta lo que frena y queda en el proyecto", () => {
  const m = (codigo, severidad, clasificacion, explicacion = `texto de ${codigo}`) => ({ codigo, severidad, clasificacion, entidad: null, explicacion })
  assert.deepEqual(marcadorDeNoSePuedeCargar([], "ahora"), {})
  assert.deepEqual(marcadorDeNoSePuedeCargar([m("A", "warning", "representable"), m("B", "info", null)], "ahora"), {}, "lo opcional no frena")
  assert.deepEqual(marcadorDeNoSePuedeCargar([m("C", "blocking", "rechazo")], "ahora"), {}, "un rechazo no queda en el proyecto")
  const conUno = marcadorDeNoSePuedeCargar([m("A", "warning", "representable"), m("D", "blocking", "representable"), m("E", "blocking", "representable", null)], "ahora")
  assert.deepEqual(conUno.noSePuedeCargar.hayQueResolver, [{ codigo: "D", explicacion: "texto de D" }, { codigo: "E", explicacion: null }])
  assert.equal(conUno.noSePuedeCargar.aviso, "NO SE PUEDE GENERAR NI CARGAR el programa hasta resolver: texto de D / E", "sin explicación, el código (nunca un texto inventado)")
})

test("vista-fisica: con algo que frena, el resumen lo dice antes que nada y sin la palabra «bloqueante»", () => {
  const servicio = obtenerServicioDeProyectoConVista({ directorio: directorioDeDatos(nuevoDir("h3-vista")), idProyecto: nuevoIdProyecto() })
  const conocimiento = crearConocimiento(construirCatalogoMinimoReal())
  try {
    const aplicar = (tipo, payload) => assert.equal(servicio.aplicar({ idOperacion: `h3-${tipo}-${servicio.snapshot().revision}`, actor: "agente", baseRevision: servicio.snapshot().revision, tipo, payload }).ok, true)
    aplicar("SetPlaca", { placa: "esp32-devkit-v1" })
    aplicar("AgregarComponente", { tipo: "pulsador" })
    const idPulsador = servicio.snapshot().proyecto.componentes[0].id
    aplicar("AsignarPin", { componente: idPulsador, terminal: "senal", pin: GPIO_X })
    const sinFreno = resumenDelProyecto(servicio.snapshot(), conocimiento)
    assert.match(sinFreno, /^Muestra: /, sinFreno)
    assert.doesNotMatch(sinFreno, /NO SE PUEDE/)

    aplicar("AsignarPin", { componente: idPulsador, terminal: "senal", pin: "GPIO34" })
    const conFreno = resumenDelProyecto(servicio.snapshot(), conocimiento)
    assert.ok(conFreno.startsWith(noSePuedeCargar(1)), conFreno)
    assert.match(conFreno, /^Así como está NO SE PUEDE GENERAR NI CARGAR el programa/)
    assert.doesNotMatch(conFreno, /bloqueante|motivo/i)
  } finally {
    servicio.cerrar()
  }
  assert.equal(noSePuedeCargar(0), "")
  assert.match(noSePuedeCargar(3), /las 3 cosas que marca/)
})
