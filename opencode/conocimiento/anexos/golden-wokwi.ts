// GOLDEN DE REPRESENTACIÓN WOKWI — Component Knowledge F2a (`component-knowledge/
// 18_F2A_SCOPE.md` §2 F2a-2).
//
// Los pines que el custom element Wokwi REAL expone (`el.pinInfo`, leído contra el bundle
// vendorizado del repo). Un ancla del anexo de representación que no esté acá no cuenta
// como verificada (check 9 de la admisión). Es dato de P2 (representación): no entra al hash.
//
// Antes vivía como `PINES_VERIFICADOS_WOKWI` dentro de `conocimiento/admision.ts`; se mudó
// sin cambios.
//
// Fuentes por elemento:
// - `wokwi-led`, `wokwi-pushbutton`: docs/wokwi-pinout-dump.md (:79, :82).
// - `wokwi-resistor`: `el.pinInfo` en Chromium headless contra el bundle (Fase 3, Wave 0,
//   EXP-B; ver la cabecera de `anexos/representacion.ts`).
// - `wokwi-esp32-devkit-v1`: los 30 pines de `el.pinInfo` (revisión post red-team B1; ver la
//   cabecera de `anexos/representacion.ts`).
// - `wokwi-arduino-uno`: docs/wokwi-pinout-dump.md (:17-63).
// - `wokwi-slide-switch`: `el.pinInfo` en Chromium headless contra el bundle del repo
//   (Component Knowledge D0, 2026-10-05) + docs.wokwi.com/parts/wokwi-slide-switch.
// - `wokwi-dht22`: el `pinInfo` de la clase en el bundle vendorizado (sha256 4f860e90…a06d,
//   CK-CG1, 2026-10-06) = docs/wokwi-pinout-dump.md:84.

export const PINES_VERIFICADOS_WOKWI: Readonly<Record<string, readonly string[]>> = {
  "wokwi-led": ["A", "C"],
  "wokwi-pushbutton": ["1.l", "2.l", "1.r", "2.r"],
  "wokwi-resistor": ["1", "2"],
  "wokwi-slide-switch": ["1", "2", "3"],
  "wokwi-dht22": ["VCC", "SDA", "NC", "GND"],
  // CK-HCSR04: el `pinInfo` de la clase en el bundle vendorizado (sha256 4f860e90…a06d, leído el
  // 2026-12-02; evidencia: ~/tecnia-bot-docs/hcsr04-design-gate/evidencia/pininfo-wokwi-hc-sr04.txt)
  // = docs/wokwi-pinout-dump.md:81.
  "wokwi-hc-sr04": ["VCC", "TRIG", "ECHO", "GND"],
  // CK-SERVO: el `pinInfo` de la clase en el bundle vendorizado, leído el 2026-12-03
  // (`this.pinInfo=[{name:"GND"…},{name:"V+"…},{name:"PWM"…}]`) = docs/wokwi-pinout-dump.md:80.
  "wokwi-servo": ["GND", "V+", "PWM"],
  // Familia A: el `pinInfo` de la clase en el bundle vendorizado, leído el 2026-12-04
  // (`this.pinInfo=[{name:"GND"…},{name:"VCC"…},{name:"OUT"…}]`, justo antes de
  // `d("wokwi-tilt-switch")`). No está en docs/wokwi-pinout-dump.md.
  "wokwi-tilt-switch": ["GND", "VCC", "OUT"],
  // Lectura analógica (tanda 3): el `pinInfo` de la clase en el bundle vendorizado (sha256
  // 4f860e90…a06d), leído el 2026-12-04 justo antes de `d("wokwi-potentiometer")`:
  // `[{name:"GND",x:29…},{name:"SIG",x:39…},{name:"VCC",x:49…}]`. No está en docs/wokwi-pinout-dump.md.
  "wokwi-potentiometer": ["GND", "SIG", "VCC"],
  // LDR suelta (tanda 3, corte 2): el `pinInfo` de la clase en el bundle vendorizado (sha256
  // 4f860e90…a06d), leído el 2026-12-05, el único de la clase entre su definición y
  // `d("wokwi-photoresistor-sensor")`: `[{name:"VCC",x:172,y:16…},{name:"GND",x:172,y:26…},
  // {name:"DO",x:172,y:35.8…},{name:"AO",x:172,y:45.5…}]`. No está en docs/wokwi-pinout-dump.md.
  "wokwi-photoresistor-sensor": ["VCC", "GND", "DO", "AO"],
  // LM35 suelto (2026-12-05): pieza PROPIA de `piezas-tecnia.js` (antes se prestaba el módulo NTC,
  // con otro orden de patas; su entrada se sacó porque ya nadie lo usa). `el.pinInfo` leído en
  // Chromium headless (`chromium --headless=new --dump-dom`, dx = dy = 0) contra el archivo del
  // worktree el 2026-12-05, con el sha256 que registra `procedencia.ts`: [{"+VS", x 16, y 92},
  // {"VOUT", x 40, y 92}, {"GND", x 64, y 92}]. Lo fija `lm35-esp32` (VIS-1b).
  "pb-lm35": ["+VS", "VOUT", "GND"],
  // CK-CG2: pieza PROPIA (`tecniabot-web/piezas-tecnia.js`, asset `tecnia-piezas-propias`), no
  // del bundle. `el.pinInfo` leído en Chromium headless contra el archivo del repo el
  // 2026-10-12 (evidencia: ~/tecnia-bot-docs/component-knowledge-ck-cg2-dht11/renderer/).
  "pb-dht11": ["DATA", "VCC", "GND"],
  // Llave con transistor (L2): piezas PROPIAS del mismo archivo. `el.pinInfo` leído en Chromium
  // headless (`chromium --headless=new --dump-dom`) contra el archivo del worktree el 2026-12-05, con
  // el sha256 que registra `procedencia.ts`. Lo fija también `tests/llave-piezas.test.mjs` (VIS-2).
  "pb-transistor-npn": ["E", "B", "C"],
  "pb-diodo": ["A", "K"],
  // Buzzer (L5): `el.pinInfo` del `wokwi-buzzer` leído en Chromium headless contra el bundle
  // vendorizado (sha256 4f860e90…a06d) el 2026-12-05: [{"1", x 27, y 84}, {"2", x 37, y 84}].
  "wokwi-buzzer": ["1", "2"],
  // Ventilador (L6): pieza PROPIA de `piezas-tecnia.js`. `el.pinInfo` leído en Chromium headless
  // (`chromium --headless=new --dump-dom`) contra el archivo del worktree el 2026-12-05, con el sha256
  // que registra `procedencia.ts`: [{"+", x 32, y 92}, {"-", x 48, y 92}]. Lo fija `ck-ventilador` (VIS-2).
  "pb-ventilador": ["+", "-"],
  // Familia E, fila E1: pieza PROPIA `pb-rcwl1601` (mismo archivo y mismo asset que `pb-dht11`).
  // `el.pinInfo` leído en Chromium headless contra el archivo del repo el 2026-12-06 (dx = dy = 0):
  // VCC (31, 92), TRIG (57, 92), ECHO (83, 92), GND (109, 92), de izquierda a derecha.
  "pb-rcwl1601": ["VCC", "TRIG", "ECHO", "GND"],
  "wokwi-esp32-devkit-v1": [
    "3V3", "D12", "D13", "D14", "D15", "D18", "D19", "D2", "D21", "D22", "D23", "D25", "D26", "D27", "D32", "D33",
    "D34", "D35", "D4", "D5", "EN", "GND.1", "GND.2", "RX0", "RX2", "TX0", "TX2", "VIN", "VN", "VP",
  ],
  "wokwi-arduino-uno": [
    "A5.2", "A4.2", "AREF", "GND.1", "13", "12", "11", "10", "9", "8", "7", "6", "5", "4", "3", "2", "1", "0",
    "IOREF", "RESET", "3.3V", "5V", "GND.2", "GND.3", "VIN", "A0", "A1", "A2", "A3", "A4", "A5",
  ],
}
