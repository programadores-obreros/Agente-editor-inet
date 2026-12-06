// Validación niveles 3-4 — hardware + componente, CON catálogo. Gate 4.
//
// Reusa las reglas genéricas de `catalogo.ts` (`asignarPin`, `evaluarRequisito`) —
// nunca reimplementa el despacho por tipo/rol acá. Un componente/placa con `tipo`/id
// que el catálogo ACTIVO ya no reconoce es REPRESENTABLE (R2): nunca se borra el
// componente, nunca se rechaza la operación completa — el motivo viaja al lado.
//
// Phase 1.1 (hallazgo externo E1-03, CRÍTICO): este archivo nunca miraba
// `proyecto.comportamientos` — un `ComportamientoRegla` con una `capacidad` que el
// catálogo VIGENTE ya no reconoce para ese sensor, o con `umbral.magnitud`/`unidad`
// que no coinciden con la capacidad real, quedaba SIN diagnóstico (hasta
// `listo:true`) sin importar por qué puerta entró (loader, `proyectoInicial`,
// revalidación con otro catálogo — `validarTecnico`/`validarProyecto` corren igual
// en las tres). Brief §8.1 clasifica "capability incompatible" como REPRESENTABLE
// (categoría A, §9.1): el comportamiento NUNCA se borra ni se reescribe acá (P8
// sigue diferida, sin resolver) — sólo se diagnostica, mismo criterio que
// `PIN_OCUPADO` de más abajo. Reusa `propagarMagnitud` (ya auditada, SIN cambios)
// como el ORÁCULO de compatibilidad magnitud/unidad — la misma regla que
// `reemplazarSensor`/`CambiarComponente` ya asumían que corría acá (`catalogo.ts`,
// comentario de `reemplazarSensor` sobre el cast de `cuando.umbral`, ahora
// finalmente cierto). El `valor` convertido que `propagarMagnitud` devolvería nunca
// REEMPLAZA el umbral del comportamiento del estudiante — esta validación sólo
// diagnostica, nunca muta ni reescribe nada en la IR (Phase 1.2 SÍ lo LEE, ver abajo,
// exclusivamente para comparar contra el rango — nunca para persistirlo).
//
// Phase 1.2 (hallazgo externo REA-02, MAYOR — re-auditoría externa AUD-C-02): un
// umbral con magnitud/unidad COMPATIBLE puede seguir siendo físicamente imposible
// para el sensor vigente (DHT22, rango [0,60]°C, umbral de 200°C) — antes de este
// fix, sólo `reemplazarSensor` (`catalogo.ts`, rama C, corrida ÚNICAMENTE durante
// `CambiarComponente`) lo diagnosticaba; el MISMO estado llegado por cualquier otra
// puerta (`SetComportamiento` directo, `proyectoInicial`, recarga) no tenía ningún
// aviso. Se cierra acá, en el mismo bucle continuo, reusando `estaFueraDeRango`
// (`catalogo.ts`) — el mismo chequeo que `reemplazarSensor` ya usaba, nunca una
// segunda regla divergente. WARNING (nunca `blocking`): Brief §8.1 ("se conserva el
// umbral/intención y se advierte") + §12.1 (`warning` no impide `ready`) — no afecta
// `derivarReadiness`. Ver `docs/programacion-intencion/IR-SPEC.md` §6.12.

import type { Proyecto, Componente } from "./ir.ts"
import type { Catalogo, ComponenteCatalogo, Cantidad, Magnitud, TerminalDatos, Unidad, PataVecina, PiezaDeLlave, VecindarioDeLlave } from "./catalogo.ts"
import type { Placa } from "./placas.ts"
import { asignarPin, evaluarPropiedades, evaluarRequisito, evaluarRestriccionesPin, propagarMagnitud, estaFueraDeRango, pideUnaPiezaPropia, tipoDePiezaEnSerie } from "./catalogo.ts"
import type { Motivo } from "./motivos.ts"
import { MAGNITUD_BOOLEANA, desenlaceDeCondicionBooleana } from "./estado-booleano.ts"

export function validarTecnico(proyecto: Proyecto, catalogo: Catalogo): readonly Motivo[] {
  const motivos: Motivo[] = []

  if (proyecto.placa !== null && !catalogo.tienePlaca(proyecto.placa)) {
    motivos.push({
      codigo: "PLACA_DESCONOCIDA_EN_DOCUMENTO",
      categoria: "tecnica",
      severidad: "blocking",
      clasificacion: "representable",
      entidad: { tipo: "placa", id: proyecto.placa },
      datos: { placa: proyecto.placa },
    })
  }

  const pinesDePlaca = proyecto.placa ? catalogo.pinesDePlaca(proyecto.placa) : undefined
  const ocupacionPines = new Map<string, string>() // pinId → primer componente.id que lo tomó
  const cantidadPorTipo = new Map<string, number>() // CK-SERVO: para `maximoPorProyecto`

  for (const componente of proyecto.componentes) {
    const compCatalogo = catalogo.obtenerComponente(componente.tipo)
    if (!compCatalogo) {
      motivos.push({
        codigo: "CATALOGO_COMPONENTE_DESCONOCIDO",
        categoria: "tecnica",
        severidad: "blocking",
        clasificacion: "representable",
        entidad: { tipo: "componente", id: componente.id },
        datos: { tipo: componente.tipo },
      })
      continue // sin definición de catálogo no hay terminales/requisitos que chequear
    }

    for (const terminal of compCatalogo.terminales) {
      const pinId = componente.pines[terminal.id]
      if (pinId === null || pinId === undefined) continue // incompleto — eso es readiness, no acá
      if (!terminal.asignable) continue // no ocupa un pin de la placa (D-04: `asignable` derivado en el catálogo)

      const yaOcupadoPor = ocupacionPines.get(pinId)
      if (yaOcupadoPor !== undefined && yaOcupadoPor !== componente.id) {
        motivos.push({
          codigo: "PIN_OCUPADO",
          categoria: "tecnica",
          severidad: "blocking",
          clasificacion: "representable",
          entidad: { tipo: "componente", id: componente.id },
          datos: { pin: pinId, ocupadoPor: yaOcupadoPor },
        })
      } else {
        ocupacionPines.set(pinId, componente.id)
      }

      const pinReal = pinesDePlaca?.find((p) => p.id === pinId)
      if (pinReal) {
        const incompatible = asignarPin(terminal, pinReal)
        if (incompatible) motivos.push({ ...incompatible, entidad: { tipo: "componente", id: componente.id } })
        // D1/D2/D3/D5/D7 (PHASE_2_SLICE_1_HARDENING_DESIGN.md §1-2): restricciones de
        // GPIO del pin ASIGNADO — mismo llamador que `asignarPin`, nunca la reemplaza
        // (la operación sigue sin rechazarse por esto, D11). `evaluarRestriccionesPin`
        // es terminal-aware por dato (`requierePullUpInterno`), nunca por `if GPIO<n>`.
        for (const restriccion of evaluarRestriccionesPin(terminal, pinReal)) {
          motivos.push({ ...restriccion, entidad: { tipo: "componente", id: componente.id } })
        }
      } else if (pinesDePlaca !== undefined) {
        // D10 (PIN_INEXISTENTE_EN_DOCUMENTO): la placa SÍ se reconoce (si no fuera
        // así, ya se reportó `PLACA_DESCONOCIDA_EN_DOCUMENTO` arriba y `pinesDePlaca`
        // sería `undefined`), pero este pin no existe en SU registro — por cualquier
        // camino (`SetPlaca` a otra placa con el pin ya asignado, o un documento
        // editado a mano en disco con un GPIO fuera del registro). Antes de este fix
        // este caso se salteaba en silencio (`if (pinReal)`, sin más) — mismo patrón
        // que `PLACA_DESCONOCIDA_EN_DOCUMENTO`: blocking, representable, el
        // componente NUNCA se borra, el proyecto carga, queda not-ready y editable.
        motivos.push({
          codigo: "PIN_INEXISTENTE_EN_DOCUMENTO",
          categoria: "tecnica",
          severidad: "blocking",
          clasificacion: "representable",
          entidad: { tipo: "componente", id: componente.id },
          datos: { pin: pinId, terminal: terminal.id, placa: proyecto.placa },
        })
      }
    }

    const conectadosPorTerminal = resolverConectadosPorTerminal(proyecto, componente, compCatalogo)
    // CK-HCSR04: un requisito puede depender de la placa (adaptación de nivel) y de lo que hay
    // encadenado en serie al terminal, no sólo de lo conectado directo.
    const placaDelProyecto = proyecto.placa ? catalogo.placas.find((p) => p.id === proyecto.placa) : undefined
    const cadenaPorTerminal = resolverCadenaPorTerminal(proyecto, componente, compCatalogo, catalogo)
    // Llave con transistor (L3): quién toca qué alrededor de la pata de control de una carga.
    const llavePorTerminal = resolverLlavePorTerminal(proyecto, componente, compCatalogo, catalogo)
    for (const m of evaluarRequisito(compCatalogo, conectadosPorTerminal, { placa: placaDelProyecto, cadenaPorTerminal, llavePorTerminal })) {
      motivos.push(m.entidad ? m : { ...m, entidad: { tipo: "componente", id: componente.id } })
    }
    motivos.push(...requisitosSinPiezaPropia(proyecto, componente, compCatalogo, catalogo))

    // CK-SERVO: las propiedades que el tipo declara (las dos posiciones de un servo). Por dato,
    // nunca por id de componente. Una pieza sin `propiedades` declaradas no se mira.
    for (const defecto of evaluarPropiedades(compCatalogo, componente.propiedades)) {
      const declarada = compCatalogo.propiedades?.find((p) => p.id === defecto.propiedad)
      motivos.push({
        codigo: "PROPIEDAD_INVALIDA",
        categoria: "componente",
        severidad: "blocking",
        clasificacion: "representable",
        entidad: { tipo: "componente", id: componente.id },
        datos: { componente: compCatalogo.id, ...defecto, minimo: declarada?.rango.min.valor, maximo: declarada?.rango.max.valor, unidad: declarada?.unidad },
      })
    }

    // CK-SERVO: límite declarado de piezas de un tipo. Las primeras `maximo` quedan sanas; el
    // motivo va en cada una que sobra, para que la vista marque cuál hay que quitar.
    const cantidad = (cantidadPorTipo.get(compCatalogo.id) ?? 0) + 1
    cantidadPorTipo.set(compCatalogo.id, cantidad)
    if (compCatalogo.maximoPorProyecto !== undefined && cantidad > compCatalogo.maximoPorProyecto) {
      motivos.push({
        codigo: "LIMITE_DE_PIEZAS_EXCEDIDO",
        categoria: "componente",
        severidad: "blocking",
        clasificacion: "representable",
        entidad: { tipo: "componente", id: componente.id },
        datos: { componente: compCatalogo.id, maximo: compCatalogo.maximoPorProyecto },
      })
    }

    // CK-SERVO: lo que la pieza avisa de sí misma. No bloquea: el motor no puede comprobarlo.
    for (const aviso of compCatalogo.avisos ?? []) {
      motivos.push({
        codigo: "AVISO_DE_COMPONENTE",
        categoria: "componente",
        severidad: "warning",
        clasificacion: "representable",
        entidad: { tipo: "componente", id: componente.id },
        datos: { componente: compCatalogo.id, aviso },
      })
    }
    if (placaDelProyecto) motivos.push(...alimentacionFueraDeRiel(proyecto, componente, compCatalogo, catalogo, placaDelProyecto))
  }

  // Phase 1.1 (hallazgo externo E1-03): capacidad/magnitud/unidad de cada
  // `ComportamientoRegla` contra el catálogo VIGENTE. Si el sensor no existe o su
  // `tipo` no tiene definición de catálogo, ya se reportó arriba (referencial /
  // `CATALOGO_COMPONENTE_DESCONOCIDO`) — acá sólo se salta, nunca se duplica.
  // Phase 3 (B2): sólo se diagnostica lo PRESENTE — sin sensor, o sin la triada
  // capacidad/comparador/umbral, no hay nada dimensional que comparar (la completitud
  // es un diagnóstico semántico aparte, `validar.ts`).
  for (const comportamiento of proyecto.comportamientos) {
    const cuando = comportamiento.cuando
    if (!cuando || cuando.sensor === undefined || cuando.capacidad === undefined || cuando.umbral === undefined) continue
    const sensor = proyecto.componentes.find((c) => c.id === cuando.sensor)
    if (!sensor) continue
    const compCatalogoSensor = catalogo.obtenerComponente(sensor.tipo)
    if (!compCatalogoSensor) continue

    const capacidadReal = compCatalogoSensor.capacidades.find((cap) => cap.id === cuando.capacidad)
    if (!capacidadReal) {
      motivos.push({
        codigo: "CAPACIDAD_INEXISTENTE_EN_CATALOGO",
        categoria: "tecnica",
        severidad: "blocking",
        clasificacion: "representable",
        entidad: { tipo: "comportamiento", id: comportamiento.id },
        datos: { sensor: sensor.id, tipo: sensor.tipo, capacidad: cuando.capacidad },
      })
      continue
    }

    // Capacidades sin `magnitud`/`unidad` declaradas (ej. algunas booleanas puras)
    // no tienen nada dimensional que comparar — se usa el propio umbral como
    // "destino" en ese caso, lo que hace que `propagarMagnitud` compare consigo
    // mismo y nunca reporte incompatibilidad por un dato que el catálogo no exige.
    const magnitudDestino = (capacidadReal.magnitud ?? cuando.umbral.magnitud) as Magnitud
    const unidadDestino = (capacidadReal.unidad ?? cuando.umbral.unidad) as Unidad
    const propagacion = propagarMagnitud(cuando.umbral as Cantidad, magnitudDestino, unidadDestino, catalogo)
    // Sólo importa la incompatibilidad (`!ok`): un `ok:true` — aunque haya requerido
    // conversión — significa que el umbral SIGUE siendo representable contra esta
    // capacidad; el `valor`/motivo `UNIDAD_CONVERTIDA` que devolvería no aplica acá
    // (nada se está convirtiendo de verdad, sólo diagnosticando) y se descarta.
    if (!propagacion.ok) {
      motivos.push({ ...propagacion.motivo, entidad: { tipo: "comportamiento", id: comportamiento.id } })
      continue
    }

    // Phase 1.2 (hallazgo externo REA-02, MAYOR — re-auditoría externa AUD-C-02,
    // `PHASE_1_1_EXTERNAL_FINDINGS.md`): un `umbral` con la MISMA magnitud física y
    // una unidad compatible (`propagacion.ok`, arriba) puede seguir siendo
    // FÍSICAMENTE imposible para el sensor vigente — ej. un DHT22 (rango [0,60]°C)
    // con un umbral de 200°C. Antes de este fix, `reemplazarSensor` (`catalogo.ts`)
    // era el ÚNICO lugar que chequeaba esto (rama C, §8.1 del brief), y sólo en el
    // instante de la operación `CambiarComponente` — el mismo estado (mismo sensor,
    // mismo umbral, mismo rango) llegado por CUALQUIER OTRA puerta (`SetComportamiento`
    // directo, `proyectoInicial`, recarga desde disco) validaba SIN ningún aviso,
    // hasta `listo:true` (evidencia:
    // `reaudit/AUD-C/scripts/10_rango_sensor_deuda2.mjs`). Brief §8.1 ("rango
    // incompatible: se conserva el umbral/intención y se advierte, según el contrato
    // de validación aplicable, §12.1") y §12.1 (`warning` = "proyecto utilizable pero
    // requiere atención"; sólo `blocking` impide `ready`) — decisión del orquestador,
    // `DECISIONS.md`: esto es un WARNING DERIVADO DEL ESTADO, no del camino, y NUNCA
    // afecta `derivarReadiness` (que sólo mira `severidad === "blocking"`,
    // `validar.ts`). Reusa `estaFueraDeRango` (`catalogo.ts`) — el MISMO chequeo que
    // `reemplazarSensor` ya usaba, nunca una segunda regla — contra el `valor` YA
    // propagado a la unidad de la capacidad (`propagacion.valor`, la conversión
    // EXPLÍCITA que ya corrió arriba): si la unidad difiere, se compara DESPUÉS de
    // convertir, nunca comparando unidades distintas directo. El umbral del
    // comportamiento del estudiante NUNCA se toca (ni se clampa, ni se reinterpreta):
    // sólo se diagnostica, mismo criterio que `PIN_OCUPADO`/`MAGNITUD_INCOMPATIBLE`
    // de este mismo archivo.
    // NUC-01 (decisión del owner del 2026-11-23): una condición sobre un estado de 0 o 1
    // que se cumple SIEMPRE o NUNCA no depende del sensor. Se avisa y no se bloquea,
    // mismo criterio que el rango de abajo: es un diagnóstico del ESTADO (vale por
    // cualquier puerta: operación, recarga, proyecto inicial), el comportamiento del
    // estudiante no se toca y `derivarReadiness` no lo mira. La capacidad booleana no
    // declara rango, así que UMBRAL_FUERA_DE_RANGO nunca la alcanzaba.
    if (capacidadReal.magnitud === MAGNITUD_BOOLEANA) {
      const desenlace = desenlaceDeCondicionBooleana(cuando.comparador, propagacion.valor.valor)
      if (desenlace !== "decide") {
        motivos.push({
          codigo: "CONDICION_SIN_EFECTO",
          categoria: "tecnica",
          severidad: "warning",
          clasificacion: "representable",
          entidad: { tipo: "comportamiento", id: comportamiento.id },
          datos: { desenlace, sensor: sensor.id, comparador: cuando.comparador, umbral: cuando.umbral.valor },
        })
      }
    }

    if (estaFueraDeRango(propagacion.valor.valor, capacidadReal.rango)) {
      motivos.push({
        codigo: "UMBRAL_FUERA_DE_RANGO",
        categoria: "tecnica",
        severidad: "warning",
        clasificacion: "representable",
        entidad: { tipo: "comportamiento", id: comportamiento.id },
        datos: { umbral: cuando.umbral.valor, unidad: cuando.umbral.unidad, rango: capacidadReal.rango },
      })
    }
  }

  return motivos
}

/**
 * La pieza en serie tiene que ser PROPIA del componente (NUC-03, auditoría de código del
 * 2026-11-22; decisión del owner del 2026-11-23: una resistencia en serie por LED).
 *
 * `evaluarRequisito` sólo contesta «¿hay alguna resistencia conectada a este terminal?».
 * Con eso, una sola resistencia entre los ánodos de dos LEDs dejaba los dos «listos», y
 * una resistencia con sus dos patas en el mismo ánodo también, aunque no limite nada.
 *
 * Acá se mira la topología, que `evaluarRequisito` no puede ver porque no camina la IR.
 * Una pieza NO cumple el requisito de este componente si:
 *   - «compartida»: también está conectada al terminal de OTRO componente que pide una
 *     pieza de ese tipo en serie;
 *   - «puenteada»: tiene dos patas distintas en este mismo terminal, o sus patas unidas
 *     entre sí. En los dos casos la corriente no pasa por ella.
 * Hasta el 2026-12-05 alcanzaba con UNA pieza sana, y nada más del nodo se miraba: ver
 * `topologiaConOtraConexion`, que es lo que se agregó. Ahora una sola pieza puenteada o compartida
 * ya bloquea, y con todas sanas el armado tiene que ser exactamente ése («con-otra-conexion»).
 * Si no hay ninguna pieza conectada no se dice nada acá: ese motivo ya lo emitió
 * `evaluarRequisito`, y dos motivos por la misma falta confunden.
 *
 * Es por DATO, nunca por id de componente: vale para cualquier componente que declare
 * `resistencia-serie`, no sólo para el LED.
 *
 * LÍMITES, a propósito: no mira el VALOR de la pieza (la IR no tiene un campo declarado
 * para eso: `propiedades` es una bolsa libre), ni adónde va su otro extremo si alguien lo
 * conectó a una pieza que no pide resistencia (eso es `validarConexion`, deuda declarada
 * en COMPONENT-CATALOG.md).
 *
 * LDR suelta (tanda 3): la fija de un `resistencia-pull` pasa por acá también, con su propia
 * regla, más estricta (`defectoDeLaFija`). Y la «compartida» del LED ahora también cuenta a una
 * pieza que la pide como fija de un divisor: una resistencia entre el ánodo de un LED y la señal
 * de una LDR no es de ninguno de los dos.
 */
function requisitosSinPiezaPropia(proyecto: Proyecto, componente: Componente, compCatalogo: ComponenteCatalogo, catalogo: Catalogo): readonly Motivo[] {
  const motivos: Motivo[] = []
  for (const req of compCatalogo.requisitos) {
    if (!pideUnaPiezaPropia(req) || req.enTerminal === undefined) continue
    const terminal = req.enTerminal
    const tipoEsperado = tipoDePiezaEnSerie(req)

    // Las piezas del tipo pedido conectadas a ESTE terminal, y por cuáles de sus patas.
    const patasPorPieza = new Map<string, Set<string>>()
    for (const cx of proyecto.conexiones) {
      for (const [aca, alla] of [[cx.desde, cx.hasta], [cx.hasta, cx.desde]] as const) {
        if (aca.componente !== componente.id || aca.terminal !== terminal || alla.componente === componente.id) continue
        if (proyecto.componentes.find((c) => c.id === alla.componente)?.tipo !== tipoEsperado) continue
        let patas = patasPorPieza.get(alla.componente)
        if (!patas) patasPorPieza.set(alla.componente, (patas = new Set()))
        patas.add(alla.terminal)
      }
    }
    if (patasPorPieza.size === 0) continue

    if (req.tipo === "resistencia-pull") {
      const defecto = defectoDeLaFija(proyecto, catalogo, componente.id, terminal, tipoEsperado, patasPorPieza)
      if (defecto !== null) {
        motivos.push({
          codigo: "REQUISITO_INSATISFECHO",
          categoria: "componente",
          severidad: "blocking",
          clasificacion: "representable",
          entidad: { tipo: "componente", id: componente.id },
          // Los mismos campos que emite `evaluarRequisito` para esta falta, más por qué no alcanza.
          datos: { componente: compCatalogo.id, requisito: req.tipo, terminal, esperado: tipoEsperado, valor: req.spec.valor, hacia: req.spec.hacia, ...defecto },
        })
      }
      continue
    }

    // Una pieza puenteada o compartida en el nodo ya bloquea, aunque haya otra sana al lado: la
    // otra no saca del nodo a la que lo une con otro pin (fix del 2026-12-05, ver abajo).
    let primerDefecto: { causa: "compartida" | "puenteada" | "con-otra-conexion"; pieza?: string; compartidaCon?: string } | null = null
    for (const [pieza, patas] of patasPorPieza) {
      const puenteada = esPuenteada(proyecto, pieza, patas)
      const compartidaCon = puenteada ? undefined : otroQueLaPideEnSerie(proyecto, catalogo, pieza, tipoEsperado, componente.id)
      if (!puenteada && compartidaCon === undefined) continue
      primerDefecto ??= puenteada ? { causa: "puenteada", pieza } : { causa: "compartida", pieza, compartidaCon }
    }
    primerDefecto ??= topologiaConOtraConexion(proyecto, componente, compCatalogo, terminal, patasPorPieza)
    if (primerDefecto === null) continue

    motivos.push({
      codigo: "REQUISITO_INSATISFECHO",
      categoria: "componente",
      severidad: "blocking",
      clasificacion: "representable",
      entidad: { tipo: "componente", id: componente.id },
      // Los cuatro primeros campos son los mismos que emite `evaluarRequisito` (los leen la
      // vista y la tool); `causa`, `pieza` y `compartidaCon` dicen por qué no alcanza.
      datos: { componente: compCatalogo.id, requisito: req.tipo, terminal, esperado: tipoEsperado, ...primerDefecto },
    })
  }
  return motivos
}

/**
 * La topología EXACTA de la pieza en serie («esto y nada más»; fix de la revisión independiente
 * del 2026-12-05). Con la pieza propia, sana y sin compartir, todavía quedaban LISTOS:
 *   - la señal de otro pin unida al terminal que pide la pieza (el ánodo del LED): dos pines en
 *     el mismo nodo, o un pin metiendo corriente al LED sin pasar por la resistencia;
 *   - la misma señal en un terminal que ya va fijo a un riel por dato (el cátodo a GND);
 *   - el componente unido consigo mismo (ánodo con cátodo);
 *   - la señal de otro pin en la pata LIBRE de la resistencia: esa pata es la del pin. La vista,
 *     que así no fusiona, dibujaba el GPIO directo al ánodo, sin resistencia, y el núcleo daba listo.
 * Ahora: el terminal toca UNA sola conexión, la de su pieza; esa pieza no tiene ninguna otra
 * conexión (la otra pata queda libre: es la del pin); y los terminales del componente que van
 * fijos a un riel (`destinoFijo`) no tienen ninguna. Es justo lo que la vista fusiona: lo que el
 * núcleo da por listo, la vista lo dibuja con la resistencia en el medio.
 *
 * Por dato (requisito, `destinoFijo`, tipo de la pieza), nunca por id de componente. Se llama
 * sólo si ya hay al menos una pieza del tipo en el terminal (si no, el motivo es el de siempre).
 */
function topologiaConOtraConexion(
  proyecto: Proyecto,
  componente: Componente,
  compCatalogo: ComponenteCatalogo,
  terminal: string,
  patasPorPieza: ReadonlyMap<string, ReadonlySet<string>>,
): { causa: "con-otra-conexion" } | null {
  const otra = { causa: "con-otra-conexion" } as const
  const yo = componente.id
  // Lo que tiene enfrente cada conexión de `yo` en el terminal `t`, salvo las de `yo` consigo mismo.
  const ajenasEn = (t: string) =>
    proyecto.conexiones.flatMap((cx) =>
      cx.desde.componente === yo && cx.hasta.componente === yo ? [] : cx.desde.componente === yo && cx.desde.terminal === t ? [cx.hasta] : cx.hasta.componente === yo && cx.hasta.terminal === t ? [cx.desde] : [],
    )
  // 1. El terminal toca UNA sola conexión ajena, y es la de su pieza (dos piezas, o la señal de
  //    otro pin al lado de la pieza, ya son otra cosa en el nodo).
  if (ajenasEn(terminal).length !== 1) return otra
  // 2. El componente no se une consigo mismo (ánodo con cátodo: el LED en corto).
  if (proyecto.conexiones.some((cx) => cx.desde.componente === yo && cx.hasta.componente === yo)) return otra
  // 3. La pieza: sólo esa conexión. Su otra pata es la del pin y no va a ningún otro lado.
  const [pieza] = patasPorPieza.keys()
  if (pieza === undefined || proyecto.conexiones.filter((cx) => cx.desde.componente === pieza || cx.hasta.componente === pieza).length !== 1) return otra
  // 4. Los terminales que van fijos a un riel por dato (el cátodo a GND): ninguna conexión ajena.
  if (compCatalogo.terminales.some((t) => t.destinoFijo !== undefined && ajenasEn(t.id).length > 0)) return otra
  return null
}

/** «Puenteada»: la pieza tiene dos patas distintas en el mismo terminal, o sus patas unidas entre
 * sí. La corriente no pasa por ella. */
function esPuenteada(proyecto: Proyecto, pieza: string, patasEnElTerminal: ReadonlySet<string>): boolean {
  return patasEnElTerminal.size > 1 || proyecto.conexiones.some((cx) => cx.desde.componente === pieza && cx.hasta.componente === pieza && cx.desde.terminal !== cx.hasta.terminal)
}

/** Por qué la resistencia fija de un `resistencia-pull` no sirve (los campos que se suman al motivo). */
type DefectoDeLaFija =
  | { readonly causa: "varias"; readonly cantidad: number }
  | { readonly causa: "puenteada"; readonly pieza: string }
  | { readonly causa: "compartida"; readonly pieza: string; readonly compartidaCon: string }
  | { readonly causa: "otra-pata-conectada"; readonly pieza: string; readonly conectadaA: string; readonly conectadaEn: string; readonly enLaMismaPieza: boolean }

/**
 * LDR suelta (tanda 3): la resistencia fija de un divisor `resistencia-pull` tiene que ser UNA sola,
 * con una pata en el terminal y la otra LIBRE en la IR, porque esa otra pata es la que va al riel
 * `hacia` (la IR no tiene nodos de riel: un cable al riel no es una `Conexion`). Más estricto que
 * la del LED a propósito: en serie con un LED, una resistencia de más no cambia hacia dónde va la
 * corriente; colgada de la señal de un divisor, cualquier otra cosa en el nodo cambia lo que lee el
 * pin, y la regla podría cumplirse en otro punto o al revés sin que nadie lo vea.
 *
 * En orden, el primer defecto:
 * - «varias»: hay más de una pieza del tipo pedido en el terminal.
 * - «puenteada»: como la del LED (dos patas en el terminal, o las patas unidas entre sí).
 * - «compartida»: la pieza también está conectada a OTRO terminal que pide una pieza propia de ese
 *   tipo (el ánodo de un LED, la señal de otra LDR): es de las dos y de ninguna.
 * - «otra-pata-conectada»: la pieza toca cualquier otra cosa (otra pieza que no la pide, otra pata
 *   de la misma LDR). Puede ser un cable a un terminal que también va a GND y estar bien: el motor
 *   no lo distingue y bloquea igual (falla cerrado; se corrige sacando esa conexión).
 * `null` = la fija sirve. Por DATO (`Requisito.tipo`/`spec.tipoComponente`), nunca por id de pieza.
 */
function defectoDeLaFija(proyecto: Proyecto, catalogo: Catalogo, componenteId: string, terminal: string, tipoPieza: string, patasPorPieza: ReadonlyMap<string, ReadonlySet<string>>): DefectoDeLaFija | null {
  if (patasPorPieza.size > 1) return { causa: "varias", cantidad: patasPorPieza.size }
  const [entrada] = patasPorPieza
  if (!entrada) return null
  const [pieza, patas] = entrada
  if (esPuenteada(proyecto, pieza, patas)) return { causa: "puenteada", pieza }
  const compartidaCon = otroQueLaPideEnSerie(proyecto, catalogo, pieza, tipoPieza, componenteId)
  if (compartidaCon !== undefined) return { causa: "compartida", pieza, compartidaCon }
  for (const cx of proyecto.conexiones) {
    for (const [aca, alla] of [[cx.desde, cx.hasta], [cx.hasta, cx.desde]] as const) {
      if (aca.componente !== pieza || alla.componente === pieza) continue
      if (alla.componente === componenteId && alla.terminal === terminal) continue // la que la cuelga del terminal
      return { causa: "otra-pata-conectada", pieza, conectadaA: alla.componente, conectadaEn: alla.terminal, enLaMismaPieza: alla.componente === componenteId }
    }
  }
  return null
}

/**
 * La pieza alimentada fuera de su riel (familia E, fila E1, RCWL-1601; 2026-12-06).
 *
 * El riel de la alimentación de una pieza lo fija su dato (`destinoFijo`): el RCWL-1601 va a 3V3
 * porque con 5 V su Echo saldría a 5 V y el pin del ESP32 admite 3,6 V como máximo. Pero la IR deja
 * unir ese terminal, con `Conectar`, al terminal de otra pieza que va fijo a OTRO riel (el VCC de un
 * HC-SR04, que va a VIN): en el armado real eso es VCC a VIN, y además une dos rieles de la placa.
 * Hasta acá el proyecto quedaba listo. Ahora es bloqueante.
 *
 * Por dato, nunca por id: vale para cualquier terminal de `rol: "alimentacion"` con `destinoFijo`,
 * y «otro riel» es otro terminal de potencia DE ESTA PLACA (`destinosDeRiel`), no otro nombre: en
 * el ESP32 `V3` y `VLOGICA` son el mismo 3V3 y no se dice nada. Sin placa no se sabe a qué
 * terminal de potencia va cada riel: no se emite nada (lo mismo que `adaptacion-nivel`).
 *
 * LÍMITES, a propósito: sólo mira lo unido DIRECTO al terminal (una resistencia en el medio corta
 * la búsqueda) y sólo cuando lo de enfrente va fijo a un riel. No ve un cable que el docente ponga
 * a mano en la protoboard: Tecnia Bot no verifica el armado físico.
 */
function alimentacionFueraDeRiel(proyecto: Proyecto, componente: Componente, compCatalogo: ComponenteCatalogo, catalogo: Catalogo, placa: Placa): readonly Motivo[] {
  const motivos: Motivo[] = []
  const potenciaDe = (destino: TerminalDatos["destinoFijo"]): string | undefined =>
    // `?.` / `?? []`: placas sintéticas de tests viejos pueden no declararlos (ver `catalogo.ts`).
    destino === "GND" || destino === "V3" || destino === "V5" || destino === "VLOGICA" ? placa.destinosDeRiel?.[destino] : undefined
  const tensionDe = (potencia: string): number | undefined => (placa.terminalesDePotencia ?? []).find((t) => t.id === potencia)?.tension?.valor
  for (const terminal of compCatalogo.terminales) {
    if (terminal.rol !== "alimentacion") continue
    const propio = potenciaDe(terminal.destinoFijo)
    if (propio === undefined) continue
    for (const cx of proyecto.conexiones) {
      for (const [aca, alla] of [[cx.desde, cx.hasta], [cx.hasta, cx.desde]] as const) {
        if (aca.componente !== componente.id || aca.terminal !== terminal.id || alla.componente === componente.id) continue
        const otro = proyecto.componentes.find((c) => c.id === alla.componente)
        const terminalOtro = otro ? catalogo.obtenerComponente(otro.tipo)?.terminales.find((t) => t.id === alla.terminal) : undefined
        const ajeno = potenciaDe(terminalOtro?.destinoFijo)
        if (ajeno === undefined || ajeno === propio) continue
        motivos.push({
          codigo: "ALIMENTACION_FUERA_DE_RIEL",
          categoria: "tecnica",
          severidad: "blocking",
          clasificacion: "representable",
          entidad: { tipo: "componente", id: componente.id },
          datos: {
            componente: compCatalogo.id,
            terminal: terminal.id,
            riel: propio,
            tension: tensionDe(propio),
            unidoA: alla.componente,
            terminalUnido: alla.terminal,
            otroRiel: ajeno,
            otraTension: tensionDe(ajeno),
          },
        })
      }
    }
  }
  return motivos
}

/** El id de OTRO componente (distinto de `salvo`) que tiene a `pieza` conectada en un
 * terminal donde pide una pieza PROPIA de `tipoPieza` (en serie, o la fija de un divisor
 * `resistencia-pull`). `undefined` si no hay ninguno. */
function otroQueLaPideEnSerie(proyecto: Proyecto, catalogo: Catalogo, pieza: string, tipoPieza: string, salvo: string): string | undefined {
  for (const cx of proyecto.conexiones) {
    for (const [aca, alla] of [[cx.desde, cx.hasta], [cx.hasta, cx.desde]] as const) {
      if (aca.componente !== pieza || alla.componente === pieza || alla.componente === salvo) continue
      const otro = proyecto.componentes.find((c) => c.id === alla.componente)
      const pide = otro && catalogo.obtenerComponente(otro.tipo)?.requisitos.some((r) => pideUnaPiezaPropia(r) && r.enTerminal === alla.terminal && tipoDePiezaEnSerie(r) === tipoPieza)
      if (pide) return alla.componente
    }
  }
  return undefined
}

/** Para cada terminal de `componente`, qué TIPOS de catálogo tiene conectados
 * (`evaluarRequisito` es una regla pura que no camina la IR — esto es lo que le arma
 * el insumo). */
function resolverConectadosPorTerminal(proyecto: Proyecto, componente: Componente, _compCatalogo: ComponenteCatalogo): Readonly<Record<string, readonly string[]>> {
  const resultado: Record<string, string[]> = {}
  const agregar = (terminal: string, otroComponenteId: string) => {
    const otro = proyecto.componentes.find((c) => c.id === otroComponenteId)
    if (!otro) return
    ;(resultado[terminal] ??= []).push(otro.tipo)
  }
  for (const cx of proyecto.conexiones) {
    if (cx.desde.componente === componente.id) agregar(cx.desde.terminal, cx.hasta.componente)
    if (cx.hasta.componente === componente.id) agregar(cx.hasta.terminal, cx.desde.componente)
  }
  return resultado
}

/**
 * CK-HCSR04: para cada terminal de `componente`, los TIPOS de las piezas encadenadas EN SERIE a
 * partir de él (insumo de `evaluarRequisito`, que no camina la IR). Se avanza mientras el camino
 * sea único y la pieza sea un puente de exactamente dos patas: del terminal a la ÚNICA pieza
 * conectada a él, de ahí a la ÚNICA pieza conectada a su otra pata, y así. Ante cualquier
 * ambigüedad (dos piezas en el mismo punto, una pieza de más de dos patas, un tipo desconocido,
 * un ciclo) la cadena se corta ahí: nunca se adivina cuál es "la" serie.
 */
export function resolverCadenaPorTerminal(proyecto: Proyecto, componente: Componente, compCatalogo: ComponenteCatalogo, catalogo: Pick<Catalogo, "obtenerComponente">): Readonly<Record<string, readonly string[]>> {
  const vecinos = (componenteId: string, terminalId: string): readonly { readonly componente: string; readonly terminal: string }[] => {
    const salida: { componente: string; terminal: string }[] = []
    for (const cx of proyecto.conexiones) {
      if (cx.desde.componente === componenteId && cx.desde.terminal === terminalId) salida.push(cx.hasta)
      else if (cx.hasta.componente === componenteId && cx.hasta.terminal === terminalId) salida.push(cx.desde)
    }
    return salida
  }
  const resultado: Record<string, string[]> = {}
  for (const terminal of compCatalogo.terminales) {
    const cadena: string[] = []
    const visitados = new Set<string>([componente.id])
    let actual = { componente: componente.id, terminal: terminal.id }
    for (;;) {
      const siguientes = vecinos(actual.componente, actual.terminal)
      const siguiente = siguientes.length === 1 ? siguientes[0] : undefined
      if (!siguiente || visitados.has(siguiente.componente)) break
      const instancia = proyecto.componentes.find((c) => c.id === siguiente.componente)
      const tipo = instancia ? catalogo.obtenerComponente(instancia.tipo) : undefined
      if (!instancia || !tipo) break
      cadena.push(instancia.tipo)
      visitados.add(instancia.id)
      const otras = tipo.terminales.filter((t) => t.id !== siguiente.terminal)
      const otra = tipo.terminales.length === 2 ? otras[0] : undefined
      if (!otra) break
      actual = { componente: instancia.id, terminal: otra.id }
    }
    if (cadena.length > 0) resultado[terminal.id] = cadena
  }
  return resultado
}

/**
 * Llave con transistor (L3): para cada terminal de `componente` donde pide `llave-transistor` o
 * `diodo-de-rueda-libre`, el vecindario que necesita `evaluarRequisito` (que no camina la IR). No
 * decide nada: junta quién toca la pata de la carga, y para cada pieza a uno o dos saltos (el
 * transistor y el diodo, y lo que toca a sus patas, como la resistencia de base) quién toca cada una
 * de sus patas, con el rol del catálogo. El recorrido de `resolverCadenaPorTerminal` no sirve acá: se
 * corta donde llegan dos piezas (colector y diodo) y en una pieza de tres patas (el transistor), y
 * cambiarlo cambiaría el significado de `adaptacion-nivel`.
 */
export function resolverLlavePorTerminal(proyecto: Proyecto, componente: Componente, compCatalogo: ComponenteCatalogo, catalogo: Pick<Catalogo, "obtenerComponente">): Readonly<Record<string, VecindarioDeLlave>> {
  const terminales = [...new Set(compCatalogo.requisitos.filter((r) => (r.tipo === "llave-transistor" || r.tipo === "diodo-de-rueda-libre") && r.enTerminal !== undefined).map((r) => r.enTerminal as string))]
  if (terminales.length === 0) return {}
  const instancia = (id: string) => proyecto.componentes.find((c) => c.id === id)
  const pataVecina = (extremo: { readonly componente: string; readonly terminal: string }): PataVecina | undefined => {
    const otra = instancia(extremo.componente)
    if (!otra) return undefined
    const tipo = catalogo.obtenerComponente(otra.tipo)
    return {
      componente: otra.id,
      tipo: otra.tipo,
      terminal: extremo.terminal,
      rol: tipo?.terminales.find((t) => t.id === extremo.terminal)?.rol,
      pide: (tipo?.requisitos ?? []).filter((r) => r.enTerminal === extremo.terminal).map((r) => r.tipo),
    }
  }
  /** Lo que toca a (pieza, terminal), sin contar a la pieza misma. */
  const vecinos = (componenteId: string, terminalId: string): readonly PataVecina[] => {
    const salida: PataVecina[] = []
    for (const cx of proyecto.conexiones) {
      for (const [aca, alla] of [[cx.desde, cx.hasta], [cx.hasta, cx.desde]] as const) {
        if (aca.componente !== componenteId || aca.terminal !== terminalId || alla.componente === componenteId) continue
        const v = pataVecina(alla)
        if (v) salida.push(v)
      }
    }
    return salida
  }
  const pieza = (id: string): PiezaDeLlave | undefined => {
    const inst = instancia(id)
    const tipo = inst ? catalogo.obtenerComponente(inst.tipo) : undefined
    if (!inst || !tipo) return undefined
    const patas: Record<string, { rol?: string; vecinos: readonly PataVecina[] }> = {}
    for (const t of tipo.terminales) patas[t.id] = { rol: t.rol, vecinos: vecinos(id, t.id) }
    const unidaConsigoMisma = proyecto.conexiones.some((cx) => cx.desde.componente === id && cx.hasta.componente === id && cx.desde.terminal !== cx.hasta.terminal)
    return { tipo: inst.tipo, patas, unidaConsigoMisma }
  }
  const cantidadPorTipo: Record<string, number> = {}
  for (const c of proyecto.componentes) cantidadPorTipo[c.tipo] = (cantidadPorTipo[c.tipo] ?? 0) + 1

  const resultado: Record<string, VecindarioDeLlave> = {}
  for (const terminal of terminales) {
    const enTerminal = vecinos(componente.id, terminal)
    const piezas: Record<string, PiezaDeLlave> = {}
    const agregar = (id: string) => {
      if (id === componente.id || Object.hasOwn(piezas, id)) return
      const p = pieza(id)
      if (p) piezas[id] = p
    }
    for (const v of enTerminal) agregar(v.componente)
    for (const id of Object.keys(piezas)) {
      for (const pata of Object.values(piezas[id]?.patas ?? {})) for (const v of pata.vecinos) agregar(v.componente)
    }
    const cargaUnidaConsigoMisma = proyecto.conexiones.some(
      (cx) => cx.desde.componente === componente.id && cx.hasta.componente === componente.id && cx.desde.terminal !== cx.hasta.terminal && (cx.desde.terminal === terminal || cx.hasta.terminal === terminal),
    )
    resultado[terminal] = { carga: { componente: componente.id, terminal }, enTerminal, piezas, cantidadPorTipo, cargaUnidaConsigoMisma }
  }
  return resultado
}
