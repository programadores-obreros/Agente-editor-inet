// Llave con transistor, corte L1 — los pines que activan una carga al arrancar (catálogo 2.11.0).
//
// QUÉ ESTABA MAL. Una carga manejada por una llave NPN a masa (el buzzer, después el ventilador y el
// relé) se prende con el pin de la base en ALTO. En el ESP32 hay pines que quedan en alto entre el
// reset y el momento en que corre el programa: GPIO0, GPIO5, GPIO15 y GPIO14 por su pull-up, GPIO1 y
// GPIO3 por la UART (Espressif, ESP32 Series Datasheet v5.3, tabla IO_MUX, «At Reset / After Reset»).
// Con la carga en uno de esos, se prendería sola cada vez que se enchufa o se resetea la placa, antes
// de que el programa pueda apagarla. Ningún dato lo modelaba: `strapping` sólo informa, y no incluye
// 5 ni 14. El dueño decidió bloquearlos el 2026-12-05 (decisión 3 de DISENO-LLAVE-TRANSISTOR.md).
//
// QUÉ CAMBIÓ. Los seis pines llevan la restricción nueva `altoAlArrancar` (`nucleo/placas.ts`), el
// terminal puede declarar `nivelActivo` (`nucleo/catalogo.ts`, entra al hash) y la combinación
// `nivelActivo: "alto"` × `altoAlArrancar` da PIN_ACTIVA_CARGA_AL_ARRANCAR, bloqueante y
// `representable`. Por DATO, nunca por número de pin.
//
// Ninguna pieza real declara `nivelActivo` en este corte (el buzzer llega en L5): la pieza de acá es
// de PRUEBA, agregada como dato a un catálogo de test.
//
// QUÉ PROTEGE ESTE ARCHIVO, y con qué se rompe (mutaciones del commit de L1):
//   ARR-1 los seis pines bloquean; los de la prueba en placa no   → sacar la regla, bajarla a warning,
//                                                                   `rechazo`, sacar un pin del dato
//   ARR-2 los seis no se ofrecen; los otros sí                     → (mismo dato que ARR-1, por la fachada)
//   ARR-3 guard que se prueba: sin el dato, con «bajo», un LED     → sacar la condición del terminal
//         real o un pulsador en GPIO5 no dan nada                    o mirar `nivelActivo` sin su valor
//   ARR-4 el dato entra al hash                                    → sacar `nivelActivo` de la proyección
//   ARR-5 texto para el alumno (PROPUESTO)                         → borrar o cambiar la entrada
//   ARR-6 la admisión no acepta el dato donde no significa nada    → sacar el chequeo de admisión
//
// LO QUE ESTE ARCHIVO NO PRUEBA: nada en una placa. Que ~75 µA de pull-up por 330 Ω alcancen para que
// un buzzer real suene al arrancar es una cuenta (DISENO §4.1), no una medición. El texto para el
// alumno está PROPUESTO, sin aprobar.

import { test } from "node:test"
import assert from "node:assert/strict"
import { join } from "node:path"
import { REPO } from "./phase2-helpers.mjs"

const { CONOCIMIENTO_ACTIVO: K } = await import(join(REPO, "opencode/conocimiento/conocimiento-activo.ts"))
const { crearConocimiento } = await import(join(REPO, "opencode/conocimiento/conocimiento.ts"))
const { admitirComponente } = await import(join(REPO, "opencode/conocimiento/admision.ts"))
const { construirCatalogo, evaluarRestriccionesPin } = await import(join(REPO, "opencode/nucleo/catalogo.ts"))
const { COMPONENTES_CATALOGO_MINIMO, PLACAS_CATALOGO_MINIMO, CONVERSIONES_UNIDAD_MINIMAS, VERSION_CATALOGO_MINIMO } = await import(join(REPO, "opencode/nucleo/catalogo-datos.ts"))
const { sha256Hex } = await import(join(REPO, "opencode/nucleo/adaptadores/hash-catalogo.node.ts"))
const { crearProyecto } = await import(join(REPO, "opencode/nucleo/cargador.ts"))
const { ejecutarOperacion } = await import(join(REPO, "opencode/nucleo/operaciones.ts"))
const { validarProyecto, derivarReadiness } = await import(join(REPO, "opencode/nucleo/validar.ts"))
const { explicarMotivos } = await import(join(REPO, "opencode/vista-fisica/snapshot-a-vista.ts"))
const { CATALOGO_FIJADO } = await import(join(REPO, "tests/fixtures/catalogo-fijado.mjs"))
const { hashDeLaPunta } = await import(join(REPO, "tests/fixtures/puntas-de-cadena.mjs"))

const ESP32 = "esp32-devkit-v1"
const VEDADOS = ["GPIO0", "GPIO1", "GPIO3", "GPIO5", "GPIO14", "GPIO15"]
// Los de la prueba en placa de la tanda 2 y la familia A (DISENO §6.1): ninguno tiene pull al arrancar.
const LIBRES = ["GPIO4", "GPIO18", "GPIO19", "GPIO23", "GPIO25", "GPIO26", "GPIO27"]

/** Carga de prueba: se alimenta de 5 V y se activa con su pata de control en ALTO. */
const cargaDePrueba = (nivelActivo) => ({
  id: "carga-de-prueba",
  clase: "actuador",
  terminales: [
    { id: "positivo", rol: "alimentacion", electrica: "riel-fijo", destinoFijo: "V5" },
    { id: "llave", rol: "senal", electrica: "digital", direccion: "salida", ...(nivelActivo === undefined ? {} : { nivelActivo }) },
  ],
  capacidades: [],
  requisitos: [],
  acciones: ["encender", "apagar"],
  compatibilidades: { placas: [ESP32] },
})
const catalogoCon = (pieza) =>
  construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: [...COMPONENTES_CATALOGO_MINIMO, pieza], placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex)
const K_ALTO = crearConocimiento(catalogoCon(cargaDePrueba("alto")))

function proyecto(conocimiento, ops) {
  const { catalogo } = conocimiento
  let p = crearProyecto({ catalogoVersion: catalogo.version, catalogoHash: catalogo.hash, generadorId: () => "proyecto-llave-arranque", ahora: () => "2026-01-01T00:00:00.000Z" })
  ops.forEach(([tipo, payload], i) => {
    const r = ejecutarOperacion(p, { idOperacion: `op-${i}`, actor: "agente", baseRevision: p.revision, tipo, payload }, catalogo)
    if (!r.ok) assert.fail(`${tipo}: ${JSON.stringify(r.motivos)}`)
    p = r.proyecto
  })
  return p
}
const piezaEn = (conocimiento, tipo, terminal, pin) =>
  proyecto(conocimiento, [
    ["SetPlaca", { placa: ESP32 }],
    ["AgregarComponente", { tipo }],
    ["AsignarPin", { componente: "cmp-0", terminal, pin }],
  ])
const codigos = (conocimiento, p) => validarProyecto(p, conocimiento.catalogo).filter((m) => m.entidad?.id === "cmp-0").map((m) => m.codigo)
const pinDe = (id) => K.placa(ESP32).pines.find((p) => p.id === id)

test("ARR-1 una carga activa en alto en GPIO0, 1, 3, 5, 14 o 15: PIN_ACTIVA_CARGA_AL_ARRANCAR bloqueante y representable, no queda lista; en los pines de la prueba en placa, nada", () => {
  assert.deepEqual(K.placa(ESP32).pines.filter((p) => p.restricciones.includes("altoAlArrancar")).map((p) => p.id), VEDADOS)
  assert.ok(!K.placa("arduino-uno").pines.some((p) => p.restricciones.includes("altoAlArrancar")), "el UNO no lleva la restricción (no se investigó)")
  for (const pin of VEDADOS) {
    const p = piezaEn(K_ALTO, "carga-de-prueba", "llave", pin) // la operación NO se rechaza
    const motivos = validarProyecto(p, K_ALTO.catalogo).filter((m) => m.codigo === "PIN_ACTIVA_CARGA_AL_ARRANCAR")
    assert.deepEqual(
      motivos.map((m) => [m.severidad, m.clasificacion, m.categoria, m.entidad, m.datos]),
      [["blocking", "representable", "tecnica", { tipo: "componente", id: "cmp-0" }, { pin, terminal: "llave", restriccion: "altoAlArrancar" }]],
      pin,
    )
    assert.equal(derivarReadiness(p, validarProyecto(p, K_ALTO.catalogo)).listo, false, pin)
  }
  for (const pin of LIBRES) {
    const p = piezaEn(K_ALTO, "carga-de-prueba", "llave", pin)
    assert.deepEqual(codigos(K_ALTO, p), [], pin)
  }
  // Los avisos que esos pines ya daban siguen saliendo, aparte.
  assert.deepEqual(codigos(K_ALTO, piezaEn(K_ALTO, "carga-de-prueba", "llave", "GPIO15")).sort(), ["PIN_ACTIVA_CARGA_AL_ARRANCAR", "PIN_STRAPPING"])
  assert.deepEqual(codigos(K_ALTO, piezaEn(K_ALTO, "carga-de-prueba", "llave", "GPIO1")).sort(), ["PIN_ACTIVA_CARGA_AL_ARRANCAR", "PIN_UART_USB"])
})

test("ARR-2 los seis pines no se le ofrecen a la carga activa en alto; los de la prueba en placa sí", () => {
  const ofrecidos = K_ALTO.pinesPermitidos(ESP32, "carga-de-prueba", "llave").map((p) => p.id)
  for (const pin of VEDADOS) assert.ok(!ofrecidos.includes(pin), pin)
  for (const pin of LIBRES) assert.ok(ofrecidos.includes(pin), pin)
})

test("ARR-3 el guard se prueba a sí mismo: sin el dato, con «bajo», un LED real o un pulsador en GPIO5 no dan PIN_ACTIVA_CARGA_AL_ARRANCAR", () => {
  // Control positivo, para que los negativos de abajo signifiquen algo: con el dato, GPIO5 bloquea.
  assert.ok(codigos(K_ALTO, piezaEn(K_ALTO, "carga-de-prueba", "llave", "GPIO5")).includes("PIN_ACTIVA_CARGA_AL_ARRANCAR"))
  const sinDato = crearConocimiento(catalogoCon(cargaDePrueba(undefined)))
  assert.deepEqual(codigos(sinDato, piezaEn(sinDato, "carga-de-prueba", "llave", "GPIO5")), [])
  const activaEnBajo = crearConocimiento(catalogoCon(cargaDePrueba("bajo")))
  assert.deepEqual(codigos(activaEnBajo, piezaEn(activaEnBajo, "carga-de-prueba", "llave", "GPIO5")), [], "un pull-up deja APAGADA a una pieza activa en bajo")
  // El LED no declara el dato (su nivel sale de la forma): en GPIO5 sigue como siempre.
  assert.deepEqual(codigos(K, piezaEn(K, "led", "anodo", "GPIO5")).filter((c) => c.startsWith("PIN_")), [])
  assert.deepEqual(codigos(K, piezaEn(K, "pulsador", "senal", "GPIO5")), [])
  // Por la función, con el pin real: el ánodo del LED no declara el dato.
  const anodo = K.terminales("led").find((t) => t.id === "anodo")
  assert.equal(anodo.nivelActivo, undefined)
  assert.deepEqual(evaluarRestriccionesPin(anodo, pinDe("GPIO14")), [])
  // REESCRITO a propósito (ventilador, L6, catálogo 2.12.0, 2026-12-05): miraba que sólo declararan
  // `nivelActivo` las piezas de `sumaSobreAnterior`, que en la 2.11.0 eran las de esta rama. Con la
  // 2.12.0 `anterior` es la 2.11.0 y el buzzer ya no está en esa lista. Lo que protege sigue igual
  // (ninguna pieza de antes de la llave declara el dato), ahora con las dos cargas por llave, literales.
  assert.deepEqual(K.catalogo.componentes.filter((c) => c.terminales.some((t) => t.nivelActivo !== undefined)).map((c) => c.id), ["buzzer-activo-5v", "ventilador-5v"], "sólo las cargas por llave declaran nivelActivo")
})

// Título REESCRITO (L6, 2.12.0): decía «la 2.11.0 sin lo que suma es exacto la 2.10.0». La cuenta es
// genérica (`CATALOGO_FIJADO.sumaSobreAnterior` contra `anterior`): ahora es la 2.12.0 contra la 2.11.0.
// Título REESCRITO OTRA VEZ en la rama de integración (catálogo 2.13.0, 2026-12-05): `anterior` es la
// 2.5.0 de main y `sumaSobreAnterior` no existe (de la 2.5.0 a la 2.13.0 cambian registros del hash).
// La cuenta sigue siendo genérica, ahora contra `CATALOGO_FIJADO.puntasDeCadena`: la versión fijada,
// sin lo que le suma a la punta de cada cadena, es exacto esa punta. Y la restricción `altoAlArrancar`
// (L1) es de la llave: la punta analógica sólo vuelve si se la quita.
test("ARR-4 `nivelActivo` es significado: dos catálogos que sólo difieren en ese dato tienen hashes distintos; y la versión fijada sin lo que le suma a cada punta de cadena es exacto esa punta", () => {
  const alto = catalogoCon(cargaDePrueba("alto")).hash
  assert.notEqual(alto, catalogoCon(cargaDePrueba(undefined)).hash)
  assert.notEqual(alto, catalogoCon(cargaDePrueba("bajo")).hash)
  assert.equal(K.catalogo.hash, CATALOGO_FIJADO.hash)
  const control = construirCatalogo({ version: VERSION_CATALOGO_MINIMO, componentes: COMPONENTES_CATALOGO_MINIMO, placas: PLACAS_CATALOGO_MINIMO, unidades: { conversiones: CONVERSIONES_UNIDAD_MINIMAS } }, sha256Hex)
  assert.equal(control.hash, CATALOGO_FIJADO.hash, "control: con todo da el hash fijado")
  for (const [cadena, punta] of Object.entries(CATALOGO_FIJADO.puntasDeCadena)) assert.equal(hashDeLaPunta(cadena), punta.hash, cadena)
  assert.ok(CATALOGO_FIJADO.puntasDeCadena.analogica.quitar.restricciones.includes("altoAlArrancar"), "la restricción de L1 es de la llave")
})

test("ARR-5 el alumno lee el motivo en palabras (texto PROPUESTO), con el pin y el nombre de la pieza", async () => {
  const { readFileSync } = await import("node:fs")
  const fuente = readFileSync(join(REPO, "opencode/vista-fisica/explicaciones-motivos.ts"), "utf8")
  assert.match(fuente, /Llave con transistor \(L1\): texto PROPUESTO[^\n]*\n\s*PIN_ACTIVA_CARGA_AL_ARRANCAR:/, "la entrada está marcada como PROPUESTA en el fuente")
  const p = piezaEn(K_ALTO, "carga-de-prueba", "llave", "GPIO5")
  const [m] = explicarMotivos(validarProyecto(p, K_ALTO.catalogo), p, K_ALTO.catalogo, K_ALTO).filter((x) => x.codigo === "PIN_ACTIVA_CARGA_AL_ARRANCAR")
  // La pieza de prueba no tiene nombre en el anexo: el texto usa el id de la instancia (así resuelve
  // nombres la vista para lo que no conoce), nunca inventa uno.
  assert.equal(m.explicacion, "GPIO5 queda en alto mientras la placa arranca, antes de que corra el programa: el cmp-0 se prendería solo cada vez que la enchufás o la reseteás. Elegí otro pin.")
})

test("ARR-6 la admisión no acepta `nivelActivo` donde no significa nada: en un terminal que no va a un pin, que no es salida, o con un nivel desconocido", () => {
  const conTerminal = (cambio) => {
    const pieza = cargaDePrueba("alto")
    return { ...pieza, terminales: pieza.terminales.map((t) => (t.id === "llave" ? { ...t, ...cambio } : t)) }
  }
  const semantico = (pieza) => {
    const informe = admitirComponente(crearConocimiento(catalogoCon(pieza)), "carga-de-prueba")
    // REESCRITO a propósito en L3 (2026-12-05): el filtro tomaba todo problema que nombrara
    // `nivelActivo`. Desde L3 la regla 3 de la admisión suma uno ELÉCTRICO («declara nivelActivo y
    // ningún requisito "llave-transistor" lo protege»), que esta pieza de prueba sin llave tiene a
    // propósito. Este test mira la forma del dato (lo semántico); lo eléctrico lo prueba ADM-3 en
    // `llave-requisito.test.mjs`.
    return { ok: informe.flags.semantico, problemas: informe.problemas.filter((x) => x.startsWith("semantico:") && x.includes("nivelActivo")) }
  }
  assert.deepEqual(semantico(cargaDePrueba("alto")), { ok: true, problemas: [] }, "control: bien declarado no tiene problemas de nivelActivo")
  for (const [cambio, texto] of [
    [{ nivelActivo: "medio" }, 'semantico: terminal "llave": nivelActivo desconocido "medio"'],
    [{ direccion: "entrada" }, 'semantico: terminal "llave": nivelActivo en un terminal que no es una salida digital asignable'],
    [{ electrica: "riel-fijo", direccion: undefined, destinoFijo: "GND" }, 'semantico: terminal "llave": nivelActivo en un terminal que no es una salida digital asignable'],
  ]) {
    const r = semantico(conTerminal(cambio))
    assert.equal(r.ok, false, JSON.stringify(cambio))
    assert.ok(r.problemas.includes(texto), `${JSON.stringify(cambio)}: ${JSON.stringify(r.problemas)}`)
  }
})
