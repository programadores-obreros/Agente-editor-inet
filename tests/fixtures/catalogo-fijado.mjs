// Expectativas FIJADAS del catálogo — Component Knowledge F2a (`component-knowledge/
// 18_F2A_SCOPE.md` §2 F2a-3). Una sola fuente para lo que antes estaba repetido en
// `componentes-admision.test.mjs`, `arquitectura-conocimiento.test.mjs` y
// `nucleo-catalogo.test.mjs`. Las aserciones no cambiaron: sólo de dónde sale el valor.
//
// Cambiar una línea de acá es un cambio EXPLÍCITO y revisado:
// - `version` + `hash`: la identidad semántica del catálogo (D-03). Si el significado
//   cambia, el hash cambia y la versión tiene que subir (test D de arquitectura).
// - `componentesShippeados`: los tipos que trae el catálogo, ordenados.
// - `oficiales`: los ids oficialmente soportados (placas y componentes), ordenados (D-17).
//   Entrar o salir de esta lista es una decisión, nunca un efecto colateral.
// - `anterior`: la identidad fijada INMEDIATAMENTE anterior. Un proyecto creado con ella
//   tiene que seguir recargando, sin reescribir `createdWith` y mostrando
//   `CATALOGO_CAMBIO_DETECTADO` (test genérico `catalogo-extensible.test.mjs`).
//
// 2.2.0 — Component Knowledge D0: se agrega `interruptor` (cambio menor).
// Post-D0 Electrical Review Hardening #1: con la revisión eléctrica HUMANA del par
// (interruptor, esp32-devkit-v1), `interruptor` entra a `oficiales` como resultado DERIVADO de
// la admisión. La revisión no es identidad semántica: versión y hash no cambian.
//
// 2.3.0 — CK-CG1: `Capacidad.lectura` + registro de protocolos en el hash, `pullUpExterno`, DATA
// del DHT22 bidireccional y GPIO12 con `strappingVddSdio` (cambio menor que cambia el significado
// de piezas existentes). Con la revisión eléctrica HUMANA del par (dht22, esp32-devkit-v1) de
// Alejandro Palestrini (2026-10-06), `dht22` entra a `oficiales` como resultado DERIVADO de la
// admisión. `anterior` pasa a ser 2.2.0.
//
// 2.4.0 — CK-CG2: se agrega `dht11` (módulo DFRobot Gravity) con el protocolo `bus-unico-dht11`
// (cambio menor: un tipo más, el registro de protocolos entra al hash). Con la revisión eléctrica
// HUMANA del par (dht11, esp32-devkit-v1) de Alejandro Palestrini (2026-10-12) y su representación
// propia `pb-dht11`, `dht11` entra a `oficiales` como resultado DERIVADO de la admisión. Sigue NO
// GENERABLE hasta Codegen S2b (sin backend para su protocolo). `anterior` pasa a ser 2.3.0.
//
// 2.5.0 — CK-HCSR04: se agrega `hcsr04` (ultrasónico clásico de 5 V) con el protocolo `pulso-eco`,
// `nivelDeSalida` en la proyección del hash, `terminalDeDisparo` en la lectura y el requisito
// `adaptacion-nivel` (cambio menor: un tipo más; ninguna pieza anterior declara los campos nuevos).
// Con la revisión eléctrica HUMANA del par (hcsr04, esp32-devkit-v1) de Alejandro Palestrini
// (2026-12-02), `hcsr04` entra a `oficiales` como resultado DERIVADO de la admisión. Sigue NO
// GENERABLE (sin backend para su protocolo). `anterior` pasa a ser 2.4.0. El hash se calculó con
// `sha256Hex(canonicalizarCatalogo(...))` sobre los datos, no se copió de un test en rojo.

// 2.6.0 — CK-SERVO: se agrega `servo-sg90` con las acciones complementarias `mover` ↔ `volver`, la
// magnitud `angulo` en `grado` y tres campos de la pieza que entran al hash (`propiedades`,
// `maximoPorProyecto`, `avisos`). Cambio menor: un tipo más; ninguna pieza anterior declara los
// campos nuevos ni ofrece las acciones nuevas. Con la revisión eléctrica HUMANA del par
// (servo-sg90, esp32-devkit-v1) de Alejandro Palestrini (2026-12-03), `servo-sg90` entra a
// `oficiales` como resultado DERIVADO de la admisión. Sigue NO GENERABLE (el generador no sabe
// escribir una posición). `anterior` pasa a ser 2.5.0. El hash se calculó con
// `sha256Hex(canonicalizarCatalogo(...))` sobre los datos, no se copió de un test en rojo.

// 2.7.0 — Codegen servo: `servo-sg90` declara CÓMO se le escribe (`escritura`: protocolo
// `pulso-de-posicion`, período de 20 ms, pulso de 1,0 a 2,0 ms) y el registro de protocolos de
// escritura entra al hash. Cambio menor: ninguna pieza anterior declara el campo. Las listas de
// abajo no cambian (misma cantidad de piezas, mismas oficiales); lo que cambia es que el servo
// ahora SÍ llega a programa en la placa que declara el temporizador. `anterior` pasa a ser 2.6.0.
// El hash se calculó con `sha256Hex(canonicalizarCatalogo(...))` sobre los datos, no se copió de
// un test en rojo.

// 2.8.0 — U-1 (Arduino UNO): D0 y D1 llevan `uartUsb`, D13 lleva la restricción nueva
// `ledDePlaca` y los tres salen del reparto automático (`restricciones` y `enPoolAutomatico`
// entran al hash). Cambio menor que cambia el significado de una placa existente; el ESP32 no
// cambia. Las listas de abajo no cambian: no se suma ninguna pieza y el UNO sigue SIN ser oficial
// (su revisión eléctrica es otro corte). `anterior` pasa a ser 2.7.0. El hash se calculó con
// `construirCatalogoMinimoReal()` (`sha256Hex(canonicalizarCatalogo(...))`) sobre los datos, y
// antes de tocarlos se comprobó que la misma cuenta daba el hash fijado de la 2.7.0; no se copió
// de un test en rojo.
//
// U-2 (Arduino UNO, 2026-12-04): con la revisión eléctrica HUMANA de la placa (Alejandro
// Palestrini, Arduino UNO R3 original) `arduino-uno` entra a `oficiales` como resultado DERIVADO
// de la admisión. La revisión no es identidad semántica: versión y hash NO cambian (siguen en
// 2.8.0), igual que cuando entró el interruptor. Los pares revisados para el UNO en ese corte
// (led, resistencia, pulsador, interruptor) no agregan ids a la lista: esas piezas ya eran
// oficiales por su par con el ESP32. La línea de arriba («el UNO sigue SIN ser oficial») describe
// el estado al cerrar U-1 y se deja como historia.

// 2.9.0 — Familia A (tanda 1 de la meta de 30 piezas, aprobada por el dueño el 2026-12-04): se
// agregan `sensor-inclinacion`, `final-de-carrera`, `reed` y `boya`, con la forma del
// `interruptor`. Cambio menor: cuatro tipos más, ningún registro nuevo. `componentesShippeados`
// suma los cuatro; `oficiales` NO cambia a propósito: ninguna de las cuatro tiene todavía revisión
// eléctrica humana firmada, y sin ella la admisión no las da por oficiales (cuando el dueño firme
// sus pares, entrarán como resultado DERIVADO, igual que el interruptor). `anterior` pasa a ser
// 2.8.0. El hash se calculó con `construirCatalogoMinimoReal()` sobre los datos, y antes de
// tocarlos se comprobó que la misma cuenta daba el hash fijado de la 2.8.0; no se copió de un test
// en rojo.
//
// CK-FAMILIA-A (2026-12-04): el dueño firmó las revisiones eléctricas HUMANAS de los cuatro pares
// (pieza, esp32-devkit-v1). Las cuatro entran a `oficiales` como resultado DERIVADO de la admisión,
// como anunciaba el párrafo de arriba (que queda como historia de la 2.9.0). La revisión no es
// identidad semántica: versión y hash NO cambian (siguen en 2.9.0).

// 2.10.0 — CK-FAMILIA-A, recomendación 2: GPIO0 del ESP32 lleva la restricción nueva
// `arranqueEnBajoSinPrograma` y un terminal que pide pull-up interno ahí da
// `PIN_ARRANQUE_CON_CONTACTO` (bloquea). `restricciones` entra al hash. Las listas de abajo no
// cambian: no se suma ninguna pieza y nadie entra ni sale de `oficiales`. `anterior` pasa a ser
// 2.9.0. El hash se calculó con `construirCatalogoMinimoReal()` sobre los datos, y la misma cuenta
// con la restricción nueva quitada de los pines dio exactamente el hash fijado de la 2.9.0; no se
// copió de un test en rojo.

// 2.11.0 — Lectura analógica, corte 1 (tanda 3 de la meta de 30 piezas; decisiones del dueño del
// 2026-12-04, D2 y D3): la lectura de una capacidad puede ser `analogica` (terminal + curva), el
// registro `CURVAS_ANALOGICAS` entra al hash y se agrega `potenciometro`. `componentesShippeados`
// suma el potenciómetro; `oficiales` NO cambia a propósito: no tiene revisión eléctrica humana
// firmada, y sin ella la admisión no lo da por oficial. `anterior` pasa a ser 2.10.0. El hash se
// calculó con `sha256Hex(canonicalizarCatalogo(...))` sobre los datos, y la misma cuenta sin el
// potenciómetro y sin el registro de curvas dio exactamente el hash fijado de la 2.10.0; no se
// copió de un test en rojo.

// 2.12.0 — Lectura analógica, corte 2 (decisiones del dueño del 2026-12-05): se agrega `ldr` (la
// fotorresistencia suelta), que declara el requisito `resistencia-pull` con su riel (`spec.hacia`,
// entra al hash con la pieza). Cambio menor: un tipo más; ninguna pieza anterior declara ese
// requisito y su evaluador no entra al hash. La LDR también declara el aviso nuevo
// `montaje-invertido-no-detectable` (el registro de avisos no entra al hash; el aviso de la pieza,
// sí). `componentesShippeados` suma la LDR; `oficiales` NO cambia a propósito: no tiene revisión eléctrica humana firmada. `anterior` pasa a ser 2.11.0. El
// hash se calculó con `construirCatalogoMinimoReal()` sobre los datos, y la misma cuenta sin la LDR
// dio exactamente el hash fijado de la 2.11.0; no se copió de un test en rojo.
//
// CK-FAMILIA-D (2026-12-05): el dueño firmó las revisiones eléctricas HUMANAS de (potenciometro,
// esp32-devkit-v1) y (ldr, esp32-devkit-v1). Las dos entran a `oficiales` como resultado DERIVADO de
// la admisión, como anunciaban los dos párrafos de arriba (que quedan como historia de la 2.11.0 y la
// 2.12.0). La revisión no es identidad semántica: versión y hash NO cambian (siguen en 2.12.0).

// 2.13.0 — LM35 suelto en ESP32 (decisiones del dueño del 2026-12-05: milivoltios calibrados, 2,5
// dB sólo para él, 2 kΩ en serie entre la salida y el pin, TI LM35DZ/CZ/CAZ): el registro
// `CURVAS_ANALOGICAS` suma la forma `lineal-en-tension` (entra al hash, así que el hash cambia para
// todo el catálogo, no sólo por la pieza nueva) y se agrega `lm35`, con el aviso nuevo
// `exactitud-limitada`. `componentesShippeados` suma el LM35; `oficiales` NO cambia a propósito:
// no tiene revisión eléctrica humana firmada. `anterior` pasa a ser 2.12.0. El hash se calculó con
// `sha256Hex(canonicalizarCatalogo(...))` sobre los datos, y la misma cuenta sin el LM35 y sin la
// forma nueva del registro dio exactamente el hash fijado de la 2.12.0; no se copió de un test en
// rojo (`tests/lm35-esp32.test.mjs`, DAT-2).
//
// CK-LM35, corte L4 (2026-12-06): el dueño firmó la revisión eléctrica HUMANA de (lm35,
// esp32-devkit-v1) («firmo el LM35», FIRMA-LM35-ESP32.md). `lm35` entra a `oficiales` como resultado
// DERIVADO de la admisión, como anunciaba el párrafo de arriba (que queda como historia de la 2.13.0).
// La revisión no es identidad semántica: versión y hash NO cambian (siguen en 2.13.0).

export const CATALOGO_FIJADO = Object.freeze({
  version: "2.13.0",
  hash: "c6cc38dfeecf8cd6a1e95782c715e90b5d561fd624fb2abc32d218c933aeb493",
  componentesShippeados: Object.freeze(["boya", "dht11", "dht22", "final-de-carrera", "hcsr04", "interruptor", "ldr", "led", "lm35", "ntc", "potenciometro", "pulsador", "reed", "resistencia", "sensor-inclinacion", "servo-sg90"]),
  oficiales: Object.freeze(["arduino-uno", "boya", "dht11", "dht22", "esp32-devkit-v1", "final-de-carrera", "hcsr04", "interruptor", "ldr", "led", "lm35", "potenciometro", "pulsador", "reed", "resistencia", "sensor-inclinacion", "servo-sg90"]),
  anterior: Object.freeze({ version: "2.12.0", hash: "2bf7d17ace9b16c525a89c0633668d0413d0484660179553eea7808d439ae39f" }),
})
