// `carga/una-carga-a-la-vez.ts` — en esta ventana, una sola `programa cargar` a la vez.
//
// POR QUÉ (H9, notebook, 0.7.0.2, 2026-12-06). El modelo llamó DOS veces a `programa` con
// `accion: "cargar"` en paralelo, con 34 ms de diferencia. Una volvió con `PUERTO_OCUPADO`
// («desde esta misma ventana») a los 3309 ms; la otra quedó con el cartel abierto hasta que el
// dueño aprobó, y cargó. En el código el candado del puerto se toma DESPUÉS del gate y de
// detectar la placa (`pio device list`) y ANTES del cartel: esos 3 s son, en lo que se lee del
// código (no se midió por separado), el gate y la detección de la llamada que perdió. No pasó
// nada malo, pero el docente vio dos cargas pedidas a la vez y no sabía cuál era la buena. Y si
// las dos hubieran detectado puertos distintos (dos placas enchufadas), el candado no las
// separaba: habría habido dos carteles.
//
// LO QUE HACE. Una marca en la memoria de este proceso, puesta y mirada SIN `await` en el medio
// (en JS eso no se puede intercalar con otra llamada): la segunda `cargar` vuelve al instante,
// antes del gate, de detectar la placa y del cartel. Se suelta en `finally`: éxito, error,
// rechazo del docente y excepción.
//
// LO QUE NO HACE. No reemplaza al candado del puerto (`./puertos.ts`): ése cubre otras ventanas
// y otros procesos, y sigue en su lugar. Esto es sólo dentro de un proceso.
//
// UN CARTEL QUE NADIE CONTESTA. Mientras el cartel está abierto, la carga está "en curso" y la
// marca sigue puesta: es a propósito, el mensaje le dice al docente que conteste ESE cartel. No
// hay un plazo propio: el cartel ya corre en carrera contra la cancelación de la sesión
// (`preguntarConCorte`), y si el docente cancela (Esc) la carga termina CANCELADO y la marca se
// suelta. Si el proceso se cierra, la marca se va con él (vive sólo en memoria). Lo único que la
// dejaría puesta para siempre es un `ctx.ask` colgado que además ignore la cancelación: en ese
// caso el candado del puerto tampoco se suelta, y la salida es cerrar y volver a abrir.

export const TEXTO_CARGA_EN_CURSO = "NO SE CARGÓ — ya hay una carga en curso (o esperando tu aprobación) en esta ventana. Esperá a que termine esa."

let enCurso = false

/** Si en este proceso hay ahora una carga en curso o esperando el cartel. Para informar y para los tests. */
export function hayUnaCargaEnCurso(): boolean {
  return enCurso
}

/**
 * Corre `cargar` si no hay otra en curso en este proceso; si la hay, devuelve `siYaHayUna()`
 * sin llamar a `cargar`. La marca se suelta cuando la promesa de `cargar` termina, de la forma
 * que sea (no cuando se devuelve la promesa).
 */
export async function conUnaCargaALaVez<T>(cargar: () => Promise<T>, siYaHayUna: () => T): Promise<T> {
  if (enCurso) return siYaHayUna()
  enCurso = true
  try {
    return await cargar()
  } finally {
    enCurso = false
  }
}
