// Pintar — Phase 2, Slice 1 (writer W3, tarea 3). Aplica el plan de
// `planDePintado(modeloDeVista)` (`plan-de-pintado.js`, PURO) al DOM. Este módulo SÍ
// toca `document` — pero es deliberadamente "tonto": ninguna decisión propia sobre
// QUÉ pintar (eso ya lo decidió `plan-de-pintado.js`), sólo CÓMO construir los
// elementos que cada instrucción describe.
//
// Recibe `doc` como parámetro (nunca usa el global `document` directo) — así es
// testeable en `node --test` con un "document" mínimo fabricado a mano en el test,
// sin ningún DOM real (jsdom/happy-dom no son dependencias de este repo,
// PHASE_2_SLICE_1_DESIGN.md no las suma). Sólo usa tres operaciones de un
// document/elemento real: `createElement`, `setAttribute`, `appendChild` — más
// `addEventListener` en el <select> del GPIO, guardado detrás de un chequeo de tipo
// para que un fake document que no lo implemente no rompa (el fake del test unitario
// no necesita simular eventos: eso lo verifica el orquestador en un navegador real).
//
// `manejadores.onCambioGpio({componenteId, terminalId, valor})` es la ÚNICA
// integración con el llamador (`app.js`) — este módulo nunca hace `fetch` ni decide
// qué pasa con el cambio, sólo avisa. `valor` es `null` cuando el usuario elige la
// opción "sin asignar" (AsignarPin con `pin: null` es una forma válida,
// `nucleo/operaciones.ts::validarFormaPayload`, caso `AsignarPin`).
//
// JS plano, ES module, sin build step (mismo criterio que `plan-de-pintado.js` y
// `opencode/tecniabot-web/*.js`) — nunca TypeScript acá, se sirve tal cual al
// navegador (`opencode/servidor/servidor-proyecto.ts`, lista blanca de `/assets/`).

/**
 * @param {Document} doc
 * @param {readonly object[]} instrucciones - salida de `planDePintado`.
 * @param {{ onCambioGpio?: (evento: { componenteId: string, terminalId: string, valor: string | null }) => void,
 *   onCambioRegla?: (e: { reglaId: string | null, slot: string, valor: string | null }) => void,
 *   onQuitarRegla?: (e: { reglaId: string | null }) => void, onAgregarRegla?: () => void,
 *   onDescartarBorrador?: (e: { reglaId: string | null }) => void,
 *   onAlternarTraza?: (e: { reglaId: string }) => void }} [manejadores]
 * @returns {{ circuito: Element, cables: Element, controles: Element, reglas: Element, motivos: Element,
 *   leyenda: Element, resumen: Element, resumenEstado: Element, resumenAvisos: Element, contadorAvisos: Element }}
 *   Raíces NUEVAS (nunca reusa ni muta un elemento existente): las cinco de siempre más la
 *   leyenda de cables y las cuatro del resumen (2026-11-26) — el llamador
 *   (`app.js`) las monta donde corresponda (ej. `contenedor.replaceChildren(raiz)`).
 *   Reconstruir siempre desde cero, en vez de diffear el DOM anterior, es a
 *   propósito: la misma disciplina que el resto del slice ("nunca reconstruir
 *   estado desde algo viejo") — cada repintado sale de un snapshot autoritativo
 *   completo, nunca de un DOM parcialmente actualizado.
 */
export function pintar(doc, instrucciones, manejadores = {}) {
  const raiz = {
    circuito: doc.createElement("div"),
    cables: doc.createElement("ul"),
    controles: doc.createElement("div"),
    reglas: doc.createElement("div"),
    motivos: doc.createElement("ul"),
    // 2026-11-26: la leyenda de cables y el resumen. Si el plan no trae su instrucción, quedan
    // vacías: una raíz vacía no afirma nada.
    leyenda: doc.createElement("div"),
    resumen: doc.createElement("ol"),
    resumenEstado: doc.createElement("strong"),
    resumenAvisos: doc.createElement("div"),
    contadorAvisos: doc.createElement("span"),
  }

  // Fase 2, Slice 2 (§3.4, resaltado C): `"tipo:id"` -> el elemento del circuito que
  // `pintarElemento` creó para esa entidad — SÓLO en memoria de esta llamada, nunca
  // toca el DOM para leerlo de vuelta (serían 4 operaciones más allá de las 3
  // documentadas arriba). Permite que `pintarMotivo`, más abajo en el MISMO plan,
  // marque `data-afectado` sobre el elemento ya creado sin ningún `getAttribute`.
  const elementosPorEntidad = new Map()

  // PFX-1 (RED-PHT-PHYSICAL-TRUTH F1): `componenteId` del ancla (`agrupadoCon`) ->
  // el grupo `<figure>`/fila ya creados para ESA fusión, mientras se espera la
  // instrucción del ancla misma — SÓLO en memoria de esta llamada (mismo patrón que
  // `elementosPorEntidad`, nunca se relee del DOM). El orden del plan YA garantiza
  // que la pieza fusionada llega ANTES que su ancla (servidor,
  // `snapshot-a-vista.ts::reordenarParaAdyacencia`): acá sólo se obedece ese orden.
  const gruposPendientes = new Map()

  // Physical View UX #1: `rol` -> la caja de piezas de esa zona del esquema
  // (`zonaCircuito`). Sólo en memoria de esta llamada, mismo patrón que los mapas de arriba.
  const zonasPorRol = new Map()
  // id de componente -> su <figure> en el esquema (para notas de conexión).
  const figurasPorEntidad = new Map()

  for (const instruccion of instrucciones) {
    if (instruccion.tipo === "notaConexion") {
      // Physical View UX #1: la nota va dentro del contenedor de su pieza (o, si la pieza
      // no tiene contenedor propio, al final del circuito) — siempre visible.
      const figura = figurasPorEntidad.get(instruccion.entidad.id)
      const nota = doc.createElement("p")
      nota.setAttribute("data-nota-conexion", instruccion.entidad.id)
      nota.textContent = instruccion.texto
      ;(figura ?? raiz.circuito).appendChild(nota)
      continue
    }
    if (instruccion.tipo === "zonaCircuito") {
      pintarZona(doc, raiz.circuito, instruccion, zonasPorRol)
      continue
    }
    if (instruccion.tipo === "crearElemento") {
      const zona = instruccion.zona ? zonasPorRol.get(instruccion.zona) : undefined
      if (zona) pintarPiezaEnZona(doc, zona, instruccion, elementosPorEntidad, gruposPendientes, figurasPorEntidad)
      else pintarElemento(doc, raiz.circuito, instruccion, elementosPorEntidad, gruposPendientes)
      continue
    }
    if (instruccion.tipo === "filaCable") {
      pintarCable(doc, raiz.cables, instruccion)
      continue
    }
    if (instruccion.tipo === "selectorGpio") {
      pintarSelectorGpio(doc, raiz.controles, instruccion, manejadores)
      continue
    }
    if (instruccion.tipo === "reglaFrase") {
      pintarReglaFrase(doc, raiz.reglas, instruccion, elementosPorEntidad, manejadores)
      continue
    }
    if (instruccion.tipo === "reglaAviso") {
      const aviso = doc.createElement("p")
      aviso.setAttribute("data-aviso-reglas", "true")
      aviso.textContent = instruccion.texto
      raiz.reglas.appendChild(aviso)
      continue
    }
    if (instruccion.tipo === "reglaAgregar") {
      raiz.reglas.appendChild(crearBoton(doc, "agregar-regla", instruccion.etiqueta, instruccion.deshabilitado, () => avisar(manejadores.onAgregarRegla), "tb-boton tb-boton--primario"))
      continue
    }
    if (instruccion.tipo === "panelMotivo") {
      pintarMotivo(doc, raiz.motivos, instruccion, elementosPorEntidad)
      continue
    }
    if (instruccion.tipo === "estadoVacio") {
      pintarEstadoVacio(doc, raiz.circuito, instruccion)
      continue
    }
    if (instruccion.tipo === "sinAvisos") {
      const fila = doc.createElement("li")
      fila.setAttribute("data-sin-avisos", "true")
      fila.textContent = instruccion.texto
      raiz.motivos.appendChild(fila)
      continue
    }
    if (instruccion.tipo === "leyendaCables") {
      pintarLeyenda(doc, raiz.leyenda, instruccion)
      continue
    }
    if (instruccion.tipo === "resumen") {
      pintarResumen(doc, raiz, instruccion)
      continue
    }
    if (instruccion.tipo === "piezaSinRepresentacion") {
      const zona = instruccion.zona ? zonasPorRol.get(instruccion.zona) : undefined
      pintarPiezaSinRepresentacion(doc, zona ?? raiz.circuito, instruccion, elementosPorEntidad)
      continue
    }
    // Instrucción de un tipo que este pintor no conoce todavía — se ignora, nunca se
    // inventa un render: el mismo criterio fail-closed que `plan-de-pintado.js` ya
    // aplica para un componente sin tabla de render (se omite, no se dibuja con un
    // tag falso).
  }

  return raiz
}

// El resumen de arriba de la ventana (2026-11-26). Todo lo que se escribe acá es el texto que
// trajo la instrucción (que es el del servidor): este pintor no elige el estado, no cuenta y no
// redacta. `ANCLA_DE_AVISOS` es a dónde lleva el enlace: el id de la sección «Avisos» de la
// página (`tests/ventana-resumen.test.mjs` comprueba que exista en `index.html`).
export const ANCLA_DE_AVISOS = "paso-avisos"

/** A dónde lleva el renglón «todavía no hay programa»: el id de la sección del programa (paso 3). */
export const ANCLA_DEL_PROGRAMA = "paso-programa"

/**
 * El renglón del programa en «Cómo está» (2026-11-26). Recibe lo que ya decidió `renglonDelPrograma`
 * (`web/vista-codigo.js`): `null` deja el renglón vacío y oculto (no se sabe, no se afirma nada).
 * El texto va con `textContent`; si lleva al programa, es un enlace al paso 3.
 */
export function pintarRenglonDelPrograma(doc, elemento, renglon) {
  elemento.replaceChildren()
  if (!renglon) {
    elemento.setAttribute("hidden", "")
    return
  }
  elemento.removeAttribute("hidden")
  if (renglon.llevaAlPrograma) {
    const enlace = doc.createElement("a")
    enlace.setAttribute("href", `#${ANCLA_DEL_PROGRAMA}`)
    enlace.textContent = renglon.texto
    elemento.appendChild(enlace)
  } else {
    elemento.textContent = renglon.texto
  }
}

function pintarResumen(doc, raiz, instruccion) {
  // Sin reglas, la única entrada es la frase que lo dice: sin número (un «1» se leería como la
  // regla 1). El dato lo manda el servidor; sólo un `false` explícito saca la numeración.
  raiz.resumen.setAttribute("class", instruccion.hayReglas === false ? "tb-lista resumen-sin-reglas" : "tb-lista tb-lista--numerada")
  for (const regla of instruccion.reglas) {
    const fila = doc.createElement("li")
    if (regla.sinTerminar) fila.setAttribute("data-sin-terminar", "true")
    fila.textContent = regla.texto
    raiz.resumen.appendChild(fila)
  }

  // `data-readiness` es la clave del estado (dato, para el color); lo que se LEE es el texto.
  raiz.resumenEstado.setAttribute("data-readiness", instruccion.estado.clave)
  raiz.resumenEstado.textContent = instruccion.estado.texto

  const enlace = doc.createElement("a")
  enlace.setAttribute("href", `#${ANCLA_DE_AVISOS}`)
  enlace.setAttribute("data-cantidad", String(instruccion.avisos.cantidad))
  enlace.textContent = instruccion.avisos.texto
  raiz.resumenAvisos.appendChild(enlace)

  // El contador de la navegación: el número, y oculto cuando no hay ninguno.
  raiz.contadorAvisos.setAttribute("data-cantidad", String(instruccion.avisos.cantidad))
  raiz.contadorAvisos.setAttribute("class", "tb-chip tb-chip--acento")
  if (instruccion.avisos.cantidad === 0) raiz.contadorAvisos.setAttribute("hidden", "")
  raiz.contadorAvisos.textContent = String(instruccion.avisos.cantidad)
}

// La leyenda de cables: una muestra de trazo (`data-rol-cable`, el MISMO rol que lleva cada cable
// dibujado, así el CSS los pinta igual) y al lado el texto del servidor.
function pintarLeyenda(doc, contenedor, instruccion) {
  for (const entrada of instruccion.entradas) {
    const item = doc.createElement("span")
    item.setAttribute("data-leyenda", entrada.rol)
    const muestra = doc.createElement("i")
    muestra.setAttribute("data-rol-cable", entrada.rol)
    muestra.setAttribute("aria-hidden", "true")
    item.appendChild(muestra)
    const texto = doc.createElement("span")
    texto.textContent = entrada.texto
    item.appendChild(texto)
    contenedor.appendChild(item)
  }
}

// W0-8 (PHASE_3_WAVE_0_DESIGN.md): "Este proyecto todavía no tiene componentes..." —
// VISIBLE en `raiz.circuito` (no una superficie vacía). `instruccion.texto` ya viene
// resuelto por `plan-de-pintado.js`; este módulo sólo decide CÓMO construir el nodo
// (mismo criterio "tonto" del resto del archivo).
function pintarEstadoVacio(doc, contenedor, instruccion) {
  const parrafo = doc.createElement("p")
  parrafo.setAttribute("data-estado-vacio", "true")
  parrafo.textContent = instruccion.texto
  contenedor.appendChild(parrafo)
}

// Component System Foundation #1 (D-17): una pieza del proyecto sin representación
// (hoy dht22/ntc) se MUESTRA como aviso en el circuito, nunca se omite en silencio.
// Queda registrada como elemento de su entidad para que un motivo pueda resaltarla.
// Physical View UX #1: una zona del esquema — título + frase corta (anexo de pedagogía,
// ya resueltos por el servidor) y la caja donde caen sus piezas. Es un <section> con
// encabezado propio, así el rol se lee por TEXTO y por POSICIÓN, nunca sólo por color.
function pintarZona(doc, contenedor, instruccion, zonasPorRol) {
  contenedor.setAttribute("data-esquema", "true")
  const zona = doc.createElement("section")
  zona.setAttribute("data-zona", instruccion.rol)
  zona.setAttribute("aria-label", instruccion.titulo)
  const titulo = doc.createElement("h3")
  titulo.setAttribute("data-zona-titulo", instruccion.rol)
  titulo.textContent = instruccion.titulo
  zona.appendChild(titulo)
  const descripcion = doc.createElement("p")
  descripcion.setAttribute("data-zona-descripcion", instruccion.rol)
  descripcion.textContent = instruccion.descripcion
  zona.appendChild(descripcion)
  const piezas = doc.createElement("div")
  piezas.setAttribute("data-zona-piezas", instruccion.rol)
  zona.appendChild(piezas)
  contenedor.appendChild(zona)
  zonasPorRol.set(instruccion.rol, piezas)
}

// Physical View UX #1: cada pieza del esquema va en su propia <figure> enfocable, con el
// NOMBRE de la pieza debajo (el rol ya lo dice la zona). Una pieza que existe por el
// requisito de otra (`agrupadoCon`, la resistencia del LED) abre un grupo: la pieza
// ancla llega después y se suma a la MISMA fila; la explicación de para qué está queda
// visible dentro del grupo. `data-camino` es la identidad del grupo para resaltar sus
// cables (`cableado.js`).
function pintarPiezaEnZona(doc, contenedor, instruccion, elementosPorEntidad, gruposPendientes, figurasPorEntidad) {
  const elemento = doc.createElement(instruccion.tag)
  elemento.setAttribute("data-entidad-tipo", instruccion.entidad.tipo)
  elemento.setAttribute("data-entidad-id", instruccion.entidad.id)
  for (const [clave, valor] of Object.entries(instruccion.atributos)) {
    if (clave === "style") continue // el tamaño en el esquema lo da el CSS de la zona, no la escala de la placa
    elemento.setAttribute(clave, valor)
  }
  elementosPorEntidad.set(`${instruccion.entidad.tipo}:${instruccion.entidad.id}`, elemento)

  const pieza = doc.createElement("span")
  pieza.setAttribute("data-pieza", instruccion.entidad.id)
  pieza.appendChild(elemento)
  const nombre = doc.createElement("span")
  nombre.setAttribute("data-nombre-pieza", instruccion.entidad.id)
  nombre.textContent = instruccion.nombre ?? ""
  pieza.appendChild(nombre)

  if (instruccion.agrupadoCon) {
    // CK-HCSR04: un ancla puede traer MÁS de una pieza (las dos resistencias de un divisor). La
    // segunda no abre otro grupo: entra a la fila del que abrió la primera. Antes de esto cada
    // pieza abría el suyo y la última pisaba a la anterior en `gruposPendientes`, que quedaba
    // dibujada lejos de su ancla. La explicación se muestra una vez si es la misma.
    const abierto = gruposPendientes.get(instruccion.agrupadoCon)
    if (abierto) {
      abierto.fila.appendChild(pieza)
      abierto.nombres.push(instruccion.nombre)
      if (instruccion.explicacion && instruccion.explicacion !== abierto.explicacion) abierto.grupo.appendChild(crearExplicacion(doc, instruccion.entidad.id, `${instruccion.nombre}: ${instruccion.explicacion}`))
      figurasPorEntidad.set(instruccion.entidad.id, abierto.grupo)
      return elemento
    }
    const grupo = crearFiguraDeZona(doc, instruccion.agrupadoCon, instruccion.agrupadoCon)
    grupo.setAttribute("aria-label", instruccion.nombre ?? "")
    grupo.setAttribute("data-grupo-fusion", "true")
    const fila = doc.createElement("span")
    fila.setAttribute("data-fila-fusion", "true")
    fila.appendChild(pieza)
    grupo.appendChild(fila)
    if (instruccion.explicacion) grupo.appendChild(crearExplicacion(doc, instruccion.entidad.id, `${instruccion.nombre}: ${instruccion.explicacion}`))
    contenedor.appendChild(grupo)
    figurasPorEntidad.set(instruccion.entidad.id, grupo)
    gruposPendientes.set(instruccion.agrupadoCon, { grupo, fila, nombres: [instruccion.nombre], explicacion: instruccion.explicacion ?? null })
    return elemento
  }

  const pendiente = gruposPendientes.get(instruccion.entidad.id)
  if (pendiente) {
    pendiente.fila.appendChild(pieza)
    figurasPorEntidad.set(instruccion.entidad.id, pendiente.grupo)
    pendiente.grupo.setAttribute("aria-label", [...pendiente.nombres, instruccion.nombre].join(" y "))
    gruposPendientes.delete(instruccion.entidad.id)
    return elemento
  }

  const figura = crearFiguraDeZona(doc, instruccion.entidad.id, instruccion.camino ?? (instruccion.entidad.tipo === "placa" ? "placa" : instruccion.entidad.id))
  figura.setAttribute("data-entidad-tipo", instruccion.entidad.tipo)
  figura.setAttribute("aria-label", instruccion.nombre ?? "")
  figura.appendChild(pieza)
  if (instruccion.explicacion) figura.appendChild(crearExplicacion(doc, instruccion.entidad.id, instruccion.explicacion))
  contenedor.appendChild(figura)
  figurasPorEntidad.set(instruccion.entidad.id, figura)
  return elemento
}

function crearFiguraDeZona(doc, entidadId, camino) {
  const figura = doc.createElement("figure")
  figura.setAttribute("data-entidad-tipo", "componente")
  figura.setAttribute("data-entidad-id", entidadId)
  figura.setAttribute("data-camino", camino)
  figura.setAttribute("tabindex", "0")
  return figura
}

function crearExplicacion(doc, entidadId, texto) {
  const explicacion = doc.createElement("figcaption")
  explicacion.setAttribute("data-explicacion-de", entidadId)
  explicacion.textContent = texto
  return explicacion
}

function pintarPiezaSinRepresentacion(doc, contenedor, instruccion, elementosPorEntidad) {
  const aviso = doc.createElement("p")
  aviso.setAttribute("data-sin-representacion", "true")
  aviso.setAttribute("data-entidad-tipo", instruccion.entidad.tipo)
  aviso.setAttribute("data-entidad-id", instruccion.entidad.id)
  aviso.textContent = instruccion.texto
  contenedor.appendChild(aviso)
  elementosPorEntidad.set(`${instruccion.entidad.tipo}:${instruccion.entidad.id}`, aviso)
}

function pintarElemento(doc, contenedor, instruccion, elementosPorEntidad, gruposPendientes) {
  const elemento = doc.createElement(instruccion.tag)
  elemento.setAttribute("data-entidad-tipo", instruccion.entidad.tipo)
  elemento.setAttribute("data-entidad-id", instruccion.entidad.id)
  for (const [clave, valor] of Object.entries(instruccion.atributos)) {
    elemento.setAttribute(clave, valor)
  }
  if (elementosPorEntidad) elementosPorEntidad.set(`${instruccion.entidad.tipo}:${instruccion.entidad.id}`, elemento)

  // PFX-1 (RED-PHT-PHYSICAL-TRUTH F1, criterio pedagógico del diseño §2): esta pieza
  // es la RESISTENCIA de una fusión (`instruccion.agrupadoCon`, resuelto por el
  // servidor) — se dibuja en una fila DENTRO de un grupo propio, primero (a la
  // izquierda); el ancla llega después en el plan y se agrega a esta MISMA fila (ver
  // más abajo). El grupo no tiene rótulo todavía: lo pone el ancla, con SU rol.
  if (instruccion.agrupadoCon) {
    // CK-HCSR04: la segunda pieza del mismo ancla entra a la fila ya abierta (ver
    // `pintarPiezaEnZona`).
    const abierto = gruposPendientes.get(instruccion.agrupadoCon)
    if (abierto) {
      abierto.fila.appendChild(elemento)
      return elemento
    }
    const grupo = doc.createElement("figure")
    grupo.setAttribute("data-entidad-tipo", "componente")
    grupo.setAttribute("data-entidad-id", instruccion.agrupadoCon)
    grupo.setAttribute("data-grupo-fusion", "true")
    grupo.setAttribute("style", "display:flex;flex-direction:column;align-items:flex-start;gap:4px")
    const fila = doc.createElement("span")
    fila.setAttribute("data-fila-fusion", "true")
    fila.setAttribute("style", "display:flex;flex-direction:row;align-items:center;gap:4px")
    fila.appendChild(elemento)
    grupo.appendChild(fila)
    contenedor.appendChild(grupo)
    gruposPendientes.set(instruccion.agrupadoCon, { grupo, fila })
    return elemento
  }

  // Esta pieza es el ANCLA de un grupo ya abierto por SU resistencia (arriba) — se
  // agrega a la MISMA fila (después, a la derecha) y el grupo recién ahora recibe su
  // ÚNICO rótulo: el rol del ancla (nunca el de la resistencia, que es `null`).
  const grupoPendiente = gruposPendientes?.get(instruccion.entidad.id)
  if (grupoPendiente) {
    grupoPendiente.fila.appendChild(elemento)
    if (instruccion.etiquetaRol) {
      const rotulo = doc.createElement("figcaption")
      rotulo.setAttribute("data-rol-de-componente", instruccion.entidad.id)
      rotulo.textContent = instruccion.etiquetaRol
      grupoPendiente.grupo.appendChild(rotulo)
    }
    gruposPendientes.delete(instruccion.entidad.id)
    return elemento
  }

  // Fix post-gate (Chromium real, .../s2impl/gate-vista/v2-gpio34-blocking.png): con
  // `#circuito` en `flex-wrap` (§3.5), un rótulo de rol pintado como hermano SUELTO
  // de la pieza podía terminar en OTRA línea del wrap, lejos de su componente ("El
  // rótulo 'Entrada' del pulsador se veía debajo del ESP32"). Fix: la pieza CON rol
  // va envuelta en un contenedor propio (`<figure>`, DOM/CSS mínimo, sin motor de
  // layout) que agrupa la pieza + su rótulo — flex-wrap sólo puede envolver ese
  // contenedor ENTERO, nunca separar la pieza de su texto. El contenedor repite
  // `data-entidad-tipo`/`data-entidad-id` (mismos valores que la pieza) para que
  // "mismo contenedor, misma entidad" sea trivial de verificar desde afuera.
  //
  // Sin rol (placa, componente sin rol pedagógico): la pieza sigue siendo hija
  // DIRECTA de `contenedor`, exactamente como antes de este fix — nunca se envuelve
  // sin necesidad. Un componente SIN fusión (ni `agrupadoCon` ni un grupo pendiente
  // esperándolo) cae acá EXACTAMENTE como antes de PFX-1.
  if (instruccion.etiquetaRol) {
    const contenedorPieza = doc.createElement("figure")
    contenedorPieza.setAttribute("data-entidad-tipo", instruccion.entidad.tipo)
    contenedorPieza.setAttribute("data-entidad-id", instruccion.entidad.id)
    contenedorPieza.setAttribute("data-pieza-de", instruccion.entidad.id)
    contenedorPieza.appendChild(elemento)

    const rotulo = doc.createElement("figcaption")
    rotulo.setAttribute("data-rol-de-componente", instruccion.entidad.id)
    rotulo.textContent = instruccion.etiquetaRol
    contenedorPieza.appendChild(rotulo)

    contenedor.appendChild(contenedorPieza)
  } else {
    contenedor.appendChild(elemento)
  }

  return elemento
}

function pintarCable(doc, contenedor, instruccion) {
  const fila = doc.createElement("li")
  fila.setAttribute("data-cable-id", instruccion.id)
  fila.textContent = `${instruccion.desde} → ${instruccion.hasta}`
  contenedor.appendChild(fila)
}

function pintarSelectorGpio(doc, contenedor, instruccion, manejadores) {
  // F-09 (PHASE_3_WAVE_0_DESIGN.md): el texto primario es `instruccion.etiqueta`
  // ("Pulsador — señal:"), YA resuelto por `plan-de-pintado.js` — este módulo nunca
  // arma el texto a partir de los ids crudos. `componenteId`/`terminalId` siguen acá
  // como `data-*`, metadata secundaria para quien los necesite (nunca texto primario).
  const etiqueta = doc.createElement("label")
  etiqueta.setAttribute("data-componente-id", instruccion.componenteId)
  etiqueta.setAttribute("data-terminal-id", instruccion.terminalId)
  etiqueta.textContent = instruccion.etiqueta ?? ""

  const selector = doc.createElement("select")
  selector.setAttribute("data-componente-id", instruccion.componenteId)
  selector.setAttribute("data-terminal-id", instruccion.terminalId)
  // Un control de formulario sin `id` ni `name` el navegador lo marca como problema (pestaña
  // «Issues» de las herramientas de desarrollo): no puede recordarlo ni autocompletarlo. El
  // nombre sale de los mismos ids que ya lleva como `data-*`; no se muestra ni se manda a nadie.
  selector.setAttribute("name", `pin-${instruccion.componenteId}-${instruccion.terminalId}`)

  const opcionVacia = doc.createElement("option")
  opcionVacia.setAttribute("value", "")
  opcionVacia.textContent = "— sin asignar —"
  selector.appendChild(opcionVacia)

  for (const opcion of instruccion.opciones) {
    const elementoOpcion = doc.createElement("option")
    elementoOpcion.setAttribute("value", opcion.valor)
    elementoOpcion.textContent = opcion.etiqueta
    selector.appendChild(elementoOpcion)
  }

  selector.value = instruccion.valorActual ?? ""
  // Revisión post red-team (Hallazgo B2, MAJOR): sin conexión SSE viva, el selector
  // sale deshabilitado — nunca se decide acá POR QUÉ (eso es de `app.js`/
  // `plan-de-pintado.js`), sólo se aplica el dato de la instrucción.
  selector.disabled = Boolean(instruccion.deshabilitado)

  if (typeof selector.addEventListener === "function" && typeof manejadores.onCambioGpio === "function") {
    selector.addEventListener("change", () => {
      manejadores.onCambioGpio({
        componenteId: instruccion.componenteId,
        terminalId: instruccion.terminalId,
        valor: selector.value === "" ? null : selector.value,
      })
    })
  }

  etiqueta.appendChild(selector)
  contenedor.appendChild(etiqueta)
}

function pintarMotivo(doc, contenedor, instruccion, elementosPorEntidad) {
  const fila = doc.createElement("li")
  fila.setAttribute("data-motivo-codigo", instruccion.codigo)
  fila.setAttribute("data-motivo-severidad", instruccion.severidad)
  if (instruccion.clasificacion) fila.setAttribute("data-motivo-clasificacion", instruccion.clasificacion)

  // FX-3 (RED-W0-UX (a), ronda de fixes): con explicación en texto llano YA resuelta
  // del lado del servidor (`explicaciones-motivos.ts`), el alumno ve SÓLO esa
  // explicación — nunca "[blocking]"/el código crudo ("REQUISITO_INSATISFECHO")/la
  // clasificación entre paréntesis ("(representable)") como texto PRIMARIO. Esos tres
  // datos siguen disponibles como `data-*` (arriba), para quien los necesite — mismo
  // criterio que F-09 ya aplica para los ids crudos de componente/terminal
  // (`plan-de-pintado.js::etiquetaDeExtremo`).
  //
  // SIN traducción (`explicacion: null`), se mantiene el fallback crudo de SIEMPRE
  // (contrato Slice 2): un código que esta tabla no conoce todavía nunca se oculta,
  // se ve tal cual.
  const clasificacion = instruccion.clasificacion ? ` (${instruccion.clasificacion})` : ""
  const texto = instruccion.explicacion ? instruccion.explicacion : `[${instruccion.severidad}] ${instruccion.codigo}${clasificacion}`
  // 2026-11-26: la severidad se LEE. Si el plan trae su etiqueta (texto del servidor: «Hay que
  // corregir», «Atención», «Dato»), va escrita como TEXTO adelante del aviso, en su propio
  // elemento. Antes del rediseño la severidad sólo se veía por el color del recuadro, y el
  // prototipo la ponía con `content:` de CSS, que un lector de pantalla puede no leer y que no se
  // puede seleccionar ni buscar. Sin etiqueta (un modelo que no la trae), la fila queda como
  // siempre: sólo el texto.
  if (instruccion.etiquetaSeveridad) {
    fila.setAttribute("class", "tb-aviso")
    const etiqueta = doc.createElement("span")
    etiqueta.setAttribute("class", "tb-aviso__etiqueta")
    etiqueta.setAttribute("data-etiqueta-severidad", instruccion.severidad)
    etiqueta.textContent = instruccion.etiquetaSeveridad
    fila.appendChild(etiqueta)
    const cuerpo = doc.createElement("span")
    cuerpo.setAttribute("class", "tb-aviso__cuerpo")
    cuerpo.setAttribute("data-texto-motivo", "true")
    cuerpo.textContent = texto
    fila.appendChild(cuerpo)
  } else {
    fila.textContent = texto
  }

  // Fase 2, Slice 2 (§3.4, resaltado C): `data-entidad-*` en la fila — presentación
  // pura, derivada de `motivo.entidad` (que `plan-de-pintado.js` ya calculaba desde
  // Slice 1 y este pintor descartaba). Nunca inventa una entidad: sin `entidad`, no
  // se agrega ningún atributo.
  if (instruccion.entidad) {
    fila.setAttribute("data-entidad-tipo", instruccion.entidad.tipo)
    fila.setAttribute("data-entidad-id", instruccion.entidad.id)
  }

  contenedor.appendChild(fila)

  // Resaltado: el ELEMENTO del componente afectado (ya creado por `pintarElemento`,
  // antes en el mismo plan — `panelMotivo` siempre viene después de `crearElemento`
  // en `plan-de-pintado.js`) recibe `data-afectado="<severidad>"`. Un motivo sin
  // `entidad`, o cuya entidad no tiene un elemento creado (ej. una placa
  // desconocida, nunca dibujada), no marca nada — nunca se inventa un elemento.
  if (instruccion.entidad && elementosPorEntidad) {
    const afectado = elementosPorEntidad.get(`${instruccion.entidad.tipo}:${instruccion.entidad.id}`)
    if (afectado) afectado.setAttribute("data-afectado", instruccion.severidad)
  }
}

// ════════════════════════════════════════════════════════════════════════════════════
// Phase 3 (T5): la frase editable. Tonto a propósito: construye lo que la instrucción
// describe y avisa al llamador; nunca decide qué se manda ni qué significa un valor.
// ════════════════════════════════════════════════════════════════════════════════════

function avisar(manejador, evento) {
  if (typeof manejador === "function") manejador(evento)
}

// `clase`: las clases de la hoja compartida (`tb-boton` y su variante). Es sólo aspecto.
function crearBoton(doc, accion, texto, deshabilitado, alClick, clase = "tb-boton") {
  const boton = doc.createElement("button")
  boton.setAttribute("type", "button")
  boton.setAttribute("data-accion", accion)
  boton.setAttribute("class", clase)
  boton.textContent = texto
  boton.disabled = Boolean(deshabilitado)
  if (typeof boton.addEventListener === "function") boton.addEventListener("click", alClick)
  return boton
}

function pintarReglaFrase(doc, contenedor, instruccion, elementosPorEntidad, manejadores) {
  const idTexto = instruccion.reglaId ?? ""
  const caja = doc.createElement("div")
  caja.setAttribute("data-regla-id", idTexto === "" ? "nueva" : idTexto)
  // Resaltado de los motivos de la regla (`panelMotivo` con entidad "comportamiento" marca
  // `data-afectado` sobre este elemento, mismo mecanismo que los componentes).
  if (instruccion.reglaId !== null) elementosPorEntidad.set(`comportamiento:${instruccion.reglaId}`, caja)

  const frase = doc.createElement("p")
  frase.setAttribute("data-frase", "true")
  // Puntuación: un texto fijo que empieza con coma (o el cierre) va pegado al control anterior,
  // y un texto fijo vacío no deja un espacio de más.
  const siguienteEmpiezaConPuntuacion = (i) => /^[,.;:]/.test(i + 1 < instruccion.selectores.length ? instruccion.selectores[i + 1].prefijo : instruccion.cierre)
  for (const [indice, sel] of instruccion.selectores.entries()) {
    if (sel.prefijo !== "") {
      const prefijo = doc.createElement("span")
      prefijo.textContent = `${sel.prefijo} `
      frase.appendChild(prefijo)
    }

    if (sel.tipo === "numero") {
      // Numeric Conditions S1: el número se escribe; el controlador lo interpreta y el Engine decide.
      const campoNumero = doc.createElement("input")
      campoNumero.setAttribute("type", "text")
      campoNumero.setAttribute("inputmode", "decimal")
      campoNumero.setAttribute("data-regla-id", idTexto === "" ? "nueva" : idTexto)
      campoNumero.setAttribute("data-slot", sel.slot)
      campoNumero.setAttribute("name", `regla-${idTexto === "" ? "nueva" : idTexto}-${sel.slot}`)
      campoNumero.value = sel.valorActual
      campoNumero.disabled = Boolean(sel.deshabilitado)
      if (typeof campoNumero.addEventListener === "function") {
        campoNumero.addEventListener("change", () => avisar(manejadores.onCambioRegla, { reglaId: instruccion.reglaId, slot: sel.slot, valor: campoNumero.value }))
      }
      frase.appendChild(campoNumero)
      const espacioNumero = doc.createElement("span")
      espacioNumero.textContent = siguienteEmpiezaConPuntuacion(indice) ? "" : " "
      frase.appendChild(espacioNumero)
      continue
    }

    const selector = doc.createElement("select")
    selector.setAttribute("data-regla-id", idTexto === "" ? "nueva" : idTexto)
    selector.setAttribute("data-slot", sel.slot)
    selector.setAttribute("name", `regla-${idTexto === "" ? "nueva" : idTexto}-${sel.slot}`)
    if (sel.placeholder !== null) {
      const vacia = doc.createElement("option")
      vacia.setAttribute("value", "")
      vacia.textContent = sel.placeholder
      selector.appendChild(vacia)
    }
    for (const opcion of sel.opciones) {
      const o = doc.createElement("option")
      o.setAttribute("value", opcion.valor)
      o.textContent = opcion.etiqueta
      selector.appendChild(o)
    }
    selector.value = sel.valorActual ?? ""
    selector.disabled = Boolean(sel.deshabilitado)
    if (typeof selector.addEventListener === "function") {
      selector.addEventListener("change", () => avisar(manejadores.onCambioRegla, { reglaId: instruccion.reglaId, slot: sel.slot, valor: selector.value === "" ? null : selector.value }))
    }
    frase.appendChild(selector)
    const espacio = doc.createElement("span")
    espacio.textContent = siguienteEmpiezaConPuntuacion(indice) ? "" : " "
    frase.appendChild(espacio)
  }
  const cierre = doc.createElement("span")
  cierre.textContent = instruccion.cierre
  frase.appendChild(cierre)
  caja.appendChild(frase)

  if (instruccion.aviso) {
    const aviso = doc.createElement("p")
    aviso.setAttribute("data-aviso-condicion-avanzada", "true")
    aviso.textContent = instruccion.aviso
    caja.appendChild(aviso)
  }

  if (instruccion.ayuda) {
    const ayuda = doc.createElement("p")
    ayuda.setAttribute("data-ayuda-regla", "true")
    ayuda.textContent = instruccion.ayuda
    caja.appendChild(ayuda)
  }

  // Numeric Conditions S2: lo elegido de la condición todavía no se guardó (borrador efímero).
  if (instruccion.borrador) {
    const borrador = doc.createElement("p")
    borrador.setAttribute("data-borrador-regla", "true")
    borrador.textContent = instruccion.borrador.texto
    caja.appendChild(borrador)
    caja.appendChild(crearBoton(doc, "descartar-borrador", instruccion.borrador.descartar, instruccion.deshabilitado, () => avisar(manejadores.onDescartarBorrador, { reglaId: instruccion.reglaId })))
  }
  if (instruccion.avisoBorrador) {
    const aviso = doc.createElement("p")
    aviso.setAttribute("data-aviso-borrador", "true")
    aviso.textContent = instruccion.avisoBorrador
    caja.appendChild(aviso)
  }

  if (instruccion.explicaciones.length > 0) {
    const lista = doc.createElement("ul")
    lista.setAttribute("data-regla-motivos", "true")
    for (const texto of instruccion.explicaciones) {
      const fila = doc.createElement("li")
      fila.textContent = texto
      lista.appendChild(fila)
    }
    caja.appendChild(lista)
  }

  caja.appendChild(crearBoton(doc, "quitar-regla", "Quitar regla", instruccion.deshabilitado, () => avisar(manejadores.onQuitarRegla, { reglaId: instruccion.reglaId }), "tb-boton tb-boton--peligro"))
  if (instruccion.conTraza) {
    caja.appendChild(crearBoton(doc, "alternar-traza", instruccion.etiquetaTraza, instruccion.deshabilitado, () => avisar(manejadores.onAlternarTraza, { reglaId: instruccion.reglaId })))
  }
  if (instruccion.traza) {
    const traza = doc.createElement("div")
    traza.setAttribute("data-traza", "true")
    const etiqueta = doc.createElement("p")
    etiqueta.textContent = instruccion.traza.etiqueta
    traza.appendChild(etiqueta)
    const ramas = doc.createElement("ul")
    for (const texto of instruccion.traza.ramas) {
      const rama = doc.createElement("li")
      rama.textContent = texto
      ramas.appendChild(rama)
    }
    traza.appendChild(ramas)
    if (instruccion.traza.nota) {
      const nota = doc.createElement("p")
      nota.textContent = instruccion.traza.nota
      traza.appendChild(nota)
    }
    caja.appendChild(traza)
  }
  contenedor.appendChild(caja)
}
