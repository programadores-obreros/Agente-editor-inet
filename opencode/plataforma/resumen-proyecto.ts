// Resumen de un proyecto — el texto que acompaña al circuito cuando se guarda en la cuenta.
//
// PARA QUÉ ESTÁ. La web de Tecnia Lab no interpreta el circuito: lo guarda como
// texto y no sabe dibujarlo. Lo que el docente ve ahí, al lado del nombre, es este
// resumen: qué placa, qué piezas y qué hace. Sin él tendría una lista de nombres y
// nada más para reconocer cuál es cuál.
//
// LO ARMA EL PROGRAMA, NO EL MODELO (contrato del gestor de proyectos, §5,
// obligación 1). Sale entero de la vista del circuito, que a su vez sale del
// proyecto y del catálogo. No lleva texto libre del docente ni una redacción del
// agente: dos guardados del mismo circuito dan el mismo resumen, y lo que dice es
// lo que hay.
//
// LA WEB LO MUESTRA COMO TEXTO, nunca como Markdown ni HTML. Por eso acá no hay
// asteriscos ni títulos: renglones y nada más.
//
// QUÉ NO HACE: no manda nada y no toca el disco. Devuelve un string.
//
// Este archivo no importa nada de `vista-fisica/`: recibe sólo las partes de la
// vista que usa (`CircuitoParaResumen`), y `ModeloDeVista` las cumple. Así
// `plataforma/` sigue sin depender de cómo se dibuja el circuito.

import { MAX_LARGO_RESUMEN } from "./proyectos-remotos.ts"

/** Las partes de `ModeloDeVista` que usa el resumen. */
export interface CircuitoParaResumen {
  readonly placa: { readonly nombre: string } | null
  readonly componentes: readonly { readonly nombre: string }[]
  readonly resumen: {
    readonly estado: { readonly texto: string }
    readonly reglas: readonly { readonly texto: string }[]
    readonly hayReglas: boolean
  }
}

/** Cuánto puede ocupar el renglón de las piezas antes de cortarlo con «y N más». */
export const MAX_LARGO_PIEZAS = 600

export const AVISO_DE_CORTE = "(El proyecto tiene más reglas de las que entran en este resumen.)"

/**
 * Deja un texto en un solo renglón: cualquier tramo de espacios, saltos, tabulaciones
 * o caracteres de control pasa a ser un espacio.
 *
 * Los textos vienen del catálogo y del anexo de pedagogía, que hoy no traen nada de
 * eso. Se limpia igual porque el servidor rechaza el resumen ENTERO por un solo
 * carácter de control (agregado 1 del contrato), y un nombre de pieza no puede ser
 * el motivo de que el docente no pueda guardar.
 */
function enUnRenglon(texto: string): string {
  return texto.replace(/[\s\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").trim()
}

/** Los textos de estado del anexo vienen sin punto final («El proyecto está completo»). */
function conPunto(texto: string): string {
  return /[.!?…]$/.test(texto) ? texto : `${texto}.`
}

function renglonDePiezas(componentes: CircuitoParaResumen["componentes"]): string {
  const nombres = componentes.map((c) => enUnRenglon(c.nombre)).filter((n) => n.length > 0)
  if (nombres.length === 0) return "Piezas: ninguna todavía."
  const encabezado = `Piezas (${nombres.length}): `
  let lista = ""
  for (let i = 0; i < nombres.length; i++) {
    const siguiente = lista === "" ? nombres[i]! : `${lista}, ${nombres[i]!}`
    const quedan = nombres.length - (i + 1)
    const cola = quedan > 0 ? ` y ${quedan} más` : ""
    if (encabezado.length + siguiente.length + cola.length + 1 > MAX_LARGO_PIEZAS && lista !== "") {
      return `${encabezado}${lista} y ${nombres.length - i} más.`
    }
    lista = siguiente
  }
  return `${encabezado}${lista}.`
}

/**
 * Arma el resumen de un circuito.
 *
 * Siempre devuelve entre 1 y 2.000 caracteres, con `\n` como único salto de línea:
 * es lo que acepta la plataforma. Si las reglas no entran todas, pone las que
 * entran y lo dice en el último renglón; nunca corta un renglón por la mitad ni
 * recorta en silencio.
 */
export function resumenDeProyecto(circuito: CircuitoParaResumen): string {
  const fijos = [
    circuito.placa ? `Placa: ${enUnRenglon(circuito.placa.nombre)}.` : "Placa: todavía no se eligió.",
    renglonDePiezas(circuito.componentes),
    `Estado: ${conPunto(enUnRenglon(circuito.resumen.estado.texto))}`,
  ]
  const frases = circuito.resumen.reglas.map((r) => enUnRenglon(r.texto)).filter((t) => t.length > 0)
  // Sin reglas, la vista trae UNA frase que lo dice: va sin número, porque un «1.» al
  // lado se leería como si fuera la regla 1.
  const reglas = circuito.resumen.hayReglas ? frases.map((t, i) => `${i + 1}. ${t}`) : frases
  const renglones = [...fijos, ...(reglas.length > 0 ? ["Qué hace:", ...reglas] : [])]

  const completo = renglones.join("\n")
  if (completo.length <= MAX_LARGO_RESUMEN) return completo

  // No entra: se sacan reglas desde el final hasta que entre con el aviso.
  const quedan = [...renglones]
  while (quedan.length > fijos.length + 1 && [...quedan, AVISO_DE_CORTE].join("\n").length > MAX_LARGO_RESUMEN) quedan.pop()
  const cortado = [...quedan, AVISO_DE_CORTE].join("\n")
  // Con los topes de arriba esto no pasa; si pasara, se corta el texto antes que
  // devolver algo que la plataforma va a rechazar.
  return cortado.length <= MAX_LARGO_RESUMEN ? cortado : cortado.slice(0, MAX_LARGO_RESUMEN)
}
