// Cableado del esquema físico — Physical View UX #1. Capa de NAVEGADOR (toca el DOM real).
//
// Recibe la instrucción `cableado` del plan (QUÉ se une con QUÉ: sale del servidor, IR +
// ComponentKnowledge) y la dibuja sobre las piezas Wokwi ya montadas:
//   1. mide cada pieza: su caja en pantalla y sus pines (`pinInfo`, el dato del propio
//      renderer — nunca una tabla de coordenadas copiada acá);
//   2. le pide a `ruteo.js` (puro) por dónde pasa cada cable;
//   3. dibuja un <svg> encima: cables, puntos de conexión y el rótulo del pin de la placa.
// No decide ninguna conexión ni ningún pin: si algo no se puede medir, ese cable no se
// dibuja (sigue en la lista de texto de conexiones).
//
// También conecta el resaltado: al pasar el mouse o enfocar una pieza (`data-camino`),
// se destacan los cables de su camino y se atenúan los demás.

import { rutear, LUGAR_ROTULO } from "./ruteo.js"

const SVG = "http://www.w3.org/2000/svg"

/** Dibuja (o redibuja) el cableado dentro de `contenedor` (el #circuito en modo esquema). */
export function dibujarCableado(doc, contenedor, instruccion) {
  for (const viejo of contenedor.querySelectorAll("svg[data-cableado]")) viejo.remove()
  if (!instruccion || instruccion.cables.length === 0) return null

  const origen = contenedor.getBoundingClientRect()
  // El esquema puede estar achicado para que entre en la ventana (`encajarEsquema`), y el <svg>
  // va ADENTRO de él: se mide en pantalla y se pasa a sus medidas propias, o el achique se
  // aplicaría dos veces.
  const escala = Number(contenedor.dataset?.escala) || 1
  const entidades = {}
  const elementos = new Map()
  for (const cable of instruccion.cables) {
    for (const extremo of [cable.desde, cable.hasta]) {
      const clave = `${extremo.entidad.tipo}:${extremo.entidad.id}`
      if (entidades[clave] !== undefined) continue
      const elemento = buscarPieza(contenedor, extremo.entidad)
      if (!elemento) continue
      elemento.style.transform = "" // medir siempre sin espejar
      const rect = elemento.getBoundingClientRect()
      const pines = {}
      for (const pin of elemento.pinInfo ?? []) pines[pin.name] = { x: pin.x, y: pin.y }
      entidades[clave] = {
        rect: { x: (rect.left - origen.left) / escala, y: (rect.top - origen.top) / escala, w: rect.width / escala, h: rect.height / escala },
        zoom: elemento.currentCSSZoom ?? 1, // el `zoom` propio de la pieza; la transformación no lo toca
        pines,
        espejable: extremo.entidad.tipo !== "placa",
        esPlaca: extremo.entidad.tipo === "placa",
      }
      elementos.set(clave, elemento)
    }
  }

  const resultado = rutear({
    entidades,
    cables: instruccion.cables.map((c) => ({
      id: c.id,
      camino: c.camino,
      desde: { clave: `${c.desde.entidad.tipo}:${c.desde.entidad.id}`, anclas: c.desde.anclas, etiqueta: c.desde.etiqueta, potencia: c.desde.potencia },
      hasta: { clave: `${c.hasta.entidad.tipo}:${c.hasta.entidad.id}`, anclas: c.hasta.anclas, etiqueta: c.hasta.etiqueta, potencia: c.hasta.potencia },
    })),
  })

  // Espejar es sólo mirar la pieza desde el otro lado (ver `ruteo.js`): la caja no cambia.
  for (const clave of resultado.espejadas) {
    const elemento = elementos.get(clave)
    if (elemento) elemento.style.transform = "scaleX(-1)"
  }

  const svg = doc.createElementNS(SVG, "svg")
  svg.setAttribute("data-cableado", "true")
  svg.setAttribute("aria-hidden", "true") // la versión accesible es la lista de conexiones en texto
  svg.setAttribute("width", String(Math.ceil(contenedor.clientWidth)))
  svg.setAttribute("height", String(Math.ceil(contenedor.clientHeight)))
  const caminos = [...new Set(resultado.trazos.map((t) => t.camino ?? ""))]
  // El rol de potencia de cada cable (tierra / alimentación) viene resuelto del servidor en la
  // instrucción; acá sólo se copia a un atributo para que el CSS lo dibuje. Nunca se deduce del
  // nombre de un pin.
  const rolPorCable = new Map(instruccion.cables.map((c) => [c.id, c.desde.rolPotencia ?? c.hasta.rolPotencia ?? null]))
  const porId = new Map(instruccion.cables.map((c) => [c.id, c]))
  const rotulosPunta = doc.createElementNS(SVG, "g")
  rotulosPunta.setAttribute("class", "rotulos-punta")
  for (const trazo of resultado.trazos) {
    const grupo = doc.createElementNS(SVG, "g")
    grupo.setAttribute("data-cable-id", trazo.id)
    grupo.setAttribute("data-camino", trazo.camino ?? "")
    const rolPotencia = rolPorCable.get(trazo.id) ?? null
    if (rolPotencia !== null) grupo.setAttribute("data-rol-potencia", rolPotencia)
    grupo.setAttribute("class", trazo.potencia ? "cable cable-potencia" : `cable cable-senal color-${caminos.indexOf(trazo.camino ?? "") % 5}`)
    const puntos = trazo.puntos.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")
    // Borde del color del fondo DEBAJO de cada cable: si dos cables se cruzan, el de
    // arriba "corta" al de abajo y se lee como un cruce, nunca como una unión.
    const borde = doc.createElementNS(SVG, "polyline")
    borde.setAttribute("class", "borde")
    borde.setAttribute("points", puntos)
    grupo.appendChild(borde)
    const linea = doc.createElementNS(SVG, "polyline")
    linea.setAttribute("class", "linea")
    linea.setAttribute("points", puntos)
    grupo.appendChild(linea)
    for (const [x, y] of trazo.extremos) {
      const punto = doc.createElementNS(SVG, "circle")
      punto.setAttribute("cx", x.toFixed(1))
      punto.setAttribute("cy", y.toFixed(1))
      punto.setAttribute("r", "3.5")
      grupo.appendChild(punto)
    }
    // Los rótulos de punta van en su propio grupo, encima de todos los cables y sin la
    // transparencia de los de potencia: la «E» del emisor está sobre un cable de GND.
    for (const rotulo of rotulosDePunta(trazo, porId.get(trazo.id), entidades)) {
      const texto = doc.createElementNS(SVG, "text")
      texto.setAttribute("data-rotulo-punta", trazo.id)
      texto.setAttribute("x", rotulo.x.toFixed(1))
      texto.setAttribute("y", rotulo.y.toFixed(1))
      texto.setAttribute("text-anchor", rotulo.alinear)
      texto.setAttribute("dominant-baseline", "central")
      texto.textContent = rotulo.texto
      rotulosPunta.appendChild(texto)
    }
    if (trazo.rotulo) {
      const texto = doc.createElementNS(SVG, "text")
      texto.setAttribute("x", trazo.rotulo.x.toFixed(1))
      texto.setAttribute("y", trazo.rotulo.y.toFixed(1))
      texto.setAttribute("text-anchor", trazo.rotulo.alinear)
      texto.textContent = trazo.rotulo.texto
      grupo.appendChild(texto)
    }
    svg.appendChild(grupo)
  }
  svg.appendChild(rotulosPunta)
  contenedor.appendChild(svg)
  conectarResaltado(contenedor)
  // Un redibujo (cambio de tamaño) conserva el resaltado vigente.
  aplicarResaltado(contenedor, contenedor.dataset.resaltado ?? null)
  return resultado
}

/**
 * H11: dónde va cada rótulo de punta (`rotulo` del extremo, ver `plan-de-pintado.js`). La punta
 * es el extremo del trazo que cae en la pieza; el rótulo va del lado de la pieza, nunca sobre el
 * cable: una letra, centrada sobre su pata (las patas del transistor están a 14 px: no entra de
 * costado); un texto largo, debajo de la pieza y alineado con su punta, en el lugar que el ruteo
 * deja libre ahí (`LUGAR_ROTULO`): encima tapaba el cuerpo y el nombre de la pieza.
 */
export function rotulosDePunta(trazo, cable, entidades) {
  if (!cable) return []
  const rotulos = []
  const n = trazo.puntos.length
  const lados = [
    [cable.desde, cable.hasta.entidad.tipo === "placa" ? trazo.extremos[1] : trazo.extremos[0]],
    [cable.hasta, trazo.extremos[1]],
  ]
  for (const [extremo, punta] of lados) {
    if (!extremo.rotulo || extremo.entidad.tipo === "placa") continue
    const i = trazo.puntos[0][0] === punta[0] && trazo.puntos[0][1] === punta[1] ? 0 : n - 1
    const vecino = trazo.puntos[i === 0 ? 1 : n - 2]
    const dx = Math.sign(vecino[0] - punta[0])
    const dy = Math.sign(vecino[1] - punta[1])
    if (extremo.rotulo.length === 1) {
      rotulos.push({ texto: extremo.rotulo, x: punta[0] - dx * DISTANCIA_LETRA, y: punta[1] - dy * DISTANCIA_LETRA, alinear: "middle" })
    } else {
      const caja = entidades[`${extremo.entidad.tipo}:${extremo.entidad.id}`]?.rect
      if (!caja) continue
      rotulos.push({ texto: extremo.rotulo, x: punta[0], y: caja.y + caja.h + LUGAR_ROTULO / 2, alinear: dx > 0 ? "end" : dx < 0 ? "start" : "middle" })
    }
  }
  return rotulos
}
const DISTANCIA_LETRA = 10

/**
 * Lo más que se achica el esquema para entrar en la ventana: los rótulos de punta (13 px) quedan
 * en 11 px. Más chico se lee mal; ahí se prefiere la barra de desplazamiento.
 */
export const ESCALA_MINIMA = 11 / 13

/**
 * H11: en una notebook de 1280 o 1366 px el esquema de la llave (cuatro piezas en la fila de
 * Salida) es más ancho que la ventana, y lo de la derecha — el ventilador, su nombre — quedaba
 * cortado. La escala que lo hace entrar: 1 si ya entra, nunca menos que `ESCALA_MINIMA`.
 */
export function escalaParaElAncho(anchoDelEsquema, anchoDisponible) {
  if (!(anchoDelEsquema > 0) || !(anchoDisponible > 0) || anchoDelEsquema <= anchoDisponible) return 1
  return Math.max(ESCALA_MINIMA, Math.floor((anchoDisponible / anchoDelEsquema) * 1000) / 1000)
}

/** Lo que `encajarEsquema` le pone al esquema (y `impresion.js` le saca para el papel). */
export const ESTILOS_DEL_ENCAJE = ["width", "flex", "transform", "transformOrigin", "marginRight", "marginBottom"]

/**
 * Achica el esquema de `circuito` lo justo para que entre a lo ancho. Con `transform`, no con
 * `zoom`: bajo un `zoom` fraccionario Chromium dibuja la placa unos 15 px más arriba de la caja
 * que informa, y el cable de GPIO25 caía en la pata de D26 (medido a 1280 px). La transformación
 * no cambia el lugar que ocupa: el ancho se fija y los márgenes negativos devuelven lo que sobra.
 * La escala queda en `data-escala`: `dibujarCableado` mide en pantalla y divide por ella.
 */
export function encajarEsquema(circuito, esquema) {
  if (!esquema.hasAttribute("data-esquema")) return 1
  for (const propiedad of ESTILOS_DEL_ENCAJE) esquema.style[propiedad] = ""
  delete esquema.dataset.escala
  const { width: ancho, height: alto } = esquema.getBoundingClientRect()
  const escala = escalaParaElAncho(ancho, circuito.clientWidth)
  if (escala === 1) return 1
  Object.assign(esquema.style, {
    width: `${ancho}px`,
    flex: "none",
    transform: `scale(${escala})`,
    transformOrigin: "0 0",
    marginRight: `${-ancho * (1 - escala)}px`,
    marginBottom: `${-alto * (1 - escala)}px`,
  })
  esquema.dataset.escala = String(escala)
  return escala
}

function buscarPieza(contenedor, entidad) {
  for (const candidato of contenedor.querySelectorAll(`[data-entidad-tipo="${entidad.tipo}"][data-entidad-id="${CSS.escape(entidad.id)}"]`)) {
    if (Array.isArray(candidato.pinInfo)) return candidato
  }
  return null
}

function aplicarResaltado(contenedor, camino) {
  if (camino === null) delete contenedor.dataset.resaltado
  else contenedor.dataset.resaltado = camino
  for (const g of contenedor.querySelectorAll("svg[data-cableado] g[data-camino]")) {
    const propio = camino === "placa" || g.getAttribute("data-camino") === camino
    g.classList.toggle("resaltado", camino !== null && propio)
    g.classList.toggle("atenuado", camino !== null && !propio)
  }
}

function conectarResaltado(contenedor) {
  const resaltar = (camino) => aplicarResaltado(contenedor, camino)
  for (const figura of contenedor.querySelectorAll("figure[data-camino]")) {
    if (figura.dataset.resaltadoConectado === "true") continue
    figura.dataset.resaltadoConectado = "true"
    const camino = figura.getAttribute("data-camino")
    figura.addEventListener("mouseenter", () => resaltar(camino))
    figura.addEventListener("focus", () => resaltar(camino))
    figura.addEventListener("mouseleave", () => resaltar(null))
    figura.addEventListener("blur", () => resaltar(null))
  }
}
