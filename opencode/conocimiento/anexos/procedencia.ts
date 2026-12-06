// ANEXO DE PROCEDENCIA — Component System Foundation #1 (D-09 del Decision Freeze).
//
// Todo asset distribuido que respalda la representación de una pieza tiene un registro
// acá. Lo que no se sabe se escribe UNKNOWN; no se inventa. Un asset sin registro no
// puede respaldar el flag de soporte de ninguna pieza (D-13).

import { ASSET_POR_ELEMENTO } from "./representacion.ts"

export interface RegistroProcedencia {
  readonly assetId: string
  readonly kind: "bundle" | "svg" | "dataset"
  readonly fuente: { readonly nombre: string; readonly url?: string; readonly version: string; readonly sha256: string }
  readonly licencia: { readonly spdx: string; readonly atribucion?: string; readonly notas?: string }
  /** Revisión HUMANA (nunca "auto"). */
  readonly revisadoPor: string
}

export const PROCEDENCIA: readonly RegistroProcedencia[] = [
  {
    assetId: "wokwi-elements-bundle",
    kind: "bundle",
    fuente: {
      nombre: "@wokwi/elements (bundle vendorizado: opencode/tecniabot-web/wokwi-bundle.js)",
      url: "https://github.com/wokwi/wokwi-elements",
      // Ver opencode/tecniabot-web/WOKWI-VERSION.md: no hay tarball, tag ni build
      // registrados. Pendiente LEGAL-PROVENANCE CHECK (ON-08 del Decision Freeze).
      version: "UNKNOWN",
      sha256: "4f860e9035b680c6f1fc73acf24be7f22877662d29558fd8fafb1f5347b1a06d",
    },
    licencia: {
      spdx: "MIT",
      atribucion: "opencode/tecniabot-web/LICENSE-wokwi-elements",
      notas: "Embebe Lit 3.3.x (BSD-3-Clause) sin LICENSE propio en el repo; pendiente (ON-08).",
    },
    revisadoPor: "revisión humana del Engineering Baseline 2026 (commit 57b6de5, WOKWI-VERSION.md)",
  },
  // CK-CG2: piezas dibujadas por Tecnia Bot (SVG propio, estilo Wokwi) para lo que el bundle no
  // trae. El sha256 es el del archivo tal como se commitea: cambiar el dibujo obliga a actualizar
  // este registro a propósito (igual que el bundle). Licencia: la del repo (package.json).
  //
  // Llave con transistor (L2, 2026-12-05): el archivo suma `pb-transistor-npn` y `pb-diodo`. Lo que
  // respalda la procedencia es de quién es el dibujo y bajo qué licencia: dibujos propios, GPL del
  // repo. El dueño aprobó dibujarlos acá al elegir la opción A de la llave (decisión 1 del
  // 2026-12-05, DISENO-LLAVE-TRANSISTOR.md §5: «dibujo propio nuevo … en piezas-tecnia.js con su
  // asset de procedencia»). Esa aprobación NO es haber mirado los dos dibujos: el dueño todavía no
  // los vio en un navegador. Si eso cambia la lectura de `revisadoPor`, se decide aparte.
  //
  // Ventilador (L6, 2026-12-05): el archivo suma `pb-ventilador`, porque ni el bundle ni la vista
  // física tienen un ventilador (el `pb-motor` del circuito legado es un motor con escobillas, que la
  // fila C7 no cubre, y la vista no carga ese archivo). Es el dibujo propio mínimo que el diseño
  // preveía para L6 (DISENO-LLAVE-TRANSISTOR.md §6: «`pb-motor` verificado o `pb-ventilador`»).
  // `revisadoPor` NO se amplió: el dueño no aprobó ni vio este dibujo; queda pendiente de su mirada.
  //
  // LM35 (2026-12-05): el archivo suma `pb-lm35` (TO-92 de frente, patas en el orden de TI
  // SNIS159H p. 3), por decisión del dueño: el módulo NTC prestado tenía las patas en otro orden.
  // 2026-12-06: el dueño vio el dibujo (commit a32f993) y lo aprobó, literal: «El dibujo del LM35
  // está bien». `revisadoPor` lo suma; el sha256 no cambia porque el archivo no cambió.
  //
  // Integración del LM35 en la rama de la sesión de prueba (2026-12-06): el archivo es la unión de
  // las dos puntas (los cinco dibujos, sin cambiar un byte de ninguno), así que su sha256 es uno
  // nuevo, recalculado sobre el archivo tal como se commitea. `revisadoPor` une las dos: la
  // aprobación del LM35 entra y el ventilador sigue sin aprobación.
  // RCWL-1601 (2026-12-06): el archivo suma `pb-rcwl1601` (la placa de frente, patas en el orden de
  // la foto 4007-07 de Adafruit), por decisión del dueño: «dibujo propio que diga RCWL-1601».
  // `revisadoPor` NO se amplió: el dueño todavía no vio este dibujo; queda pendiente de su mirada.
  //
  // Integración del RCWL-1601 (rama de la sesión de prueba 2, 2026-12-06): el archivo vuelve a ser la
  // unión de las dos puntas (los seis dibujos, sin cambiar un byte de ninguno: comparado bloque por
  // bloque contra 27d2680 y contra feat/rcwl-1601-v2), así que su sha256 es otro, recalculado sobre
  // el archivo tal como se commitea. `revisadoPor` no cambia: el RCWL-1601 y el ventilador siguen
  // sin aprobación del dueño.
  {
    assetId: "tecnia-piezas-propias",
    kind: "svg",
    fuente: {
      nombre: "piezas propias de Tecnia Bot (opencode/tecniabot-web/piezas-tecnia.js)",
      version: "CK-CG2 (2026-10-12) + llave con transistor L2 (2026-12-05) + ventilador L6 (2026-12-05) + LM35 TO-92 (2026-12-05) + RCWL-1601 (2026-12-06)",
      sha256: "c4d1eb15b6e3253e943a0af19d3f266c1456fa444139d6144039200c55416d25",
    },
    licencia: { spdx: "GPL-3.0-or-later", atribucion: "LICENSE (raíz del repo)" },
    revisadoPor:
      "revisión humana de Alejandro Palestrini (Design Gate DHT11, opción A: pieza propia <pb-dht11>, 2026-10-12; llave con transistor, opción A: transistor y diodo como piezas propias, 2026-12-05); pb-lm35: dibujo aprobado por el dueño el 2026-12-06",
  },
]

/**
 * Qué asset respalda la representación de un ELEMENTO: los `wokwi-*` salen del bundle
 * vendorizado; una pieza propia (CK-CG2, `ASSET_POR_ELEMENTO` en `representacion.ts`) tiene su
 * propio registro. Sin elemento (o sin entrada), el bundle, como antes de CK-CG2.
 */
export function assetDeRepresentacionWokwi(elemento?: string): string {
  return (elemento !== undefined ? ASSET_POR_ELEMENTO[elemento] : undefined) ?? "wokwi-elements-bundle"
}

export function procedenciaDe(assetId: string): RegistroProcedencia | undefined {
  return PROCEDENCIA.find((r) => r.assetId === assetId)
}
