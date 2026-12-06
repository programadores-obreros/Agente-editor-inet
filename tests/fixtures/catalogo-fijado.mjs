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

// 2.16.0 — Echo en GPIO0 (OK falso hallado el 2026-12-06): el Echo del HC-SR04 declara
// `bajoEnReposo` (entra al hash) y en GPIO0 da `PIN_ARRANQUE_EN_BAJO` (bloquea). Se salta de la
// 2.10.0 a la 2.16.0 a propósito: de la 2.11.0 a la 2.15.0 las usan otras ramas. Las listas de abajo
// no cambian: no se suma ninguna pieza y nadie entra ni sale de `oficiales`. `anterior` pasa a ser
// 2.10.0. El hash se calculó con `construirCatalogoMinimoReal()` sobre los datos, y la misma cuenta
// con `bajoEnReposo` quitado del Echo dio exactamente el hash fijado de la 2.10.0; no se copió de un
// test en rojo.

// 2.17.0 — Familia E, fila E1: se agrega `rcwl1601` (ultrasónico de 3,3 V) con la misma lectura
// `pulso-eco` y el mismo requisito `adaptacion-nivel` que el clásico (cambio menor: un tipo más). NO
// entra a `oficiales`: su revisión eléctrica está escrita pero sin firmar, y sin ella la admisión
// no lo da por bueno. Historia: se cortó primero sobre main como 2.14.0, con `anterior` 2.5.0 (rama
// `feat/rcwl-1601`); se rehízo sobre la 2.16.0 (`feat/rcwl-1601-v2`) para heredar el bloqueo del Echo
// en GPIO0, y toma la 2.17.0 porque la 2.14.0 queda como la de aquel corte y la 2.15.0 la usa otra
// rama. `anterior` pasa a ser 2.16.0. Sin la pieza nueva, el hash vuelve a dar exactamente el de la
// 2.16.0: el HC-SR04 declara lo mismo que antes. El hash se calculó con
// `construirCatalogoMinimoReal()` sobre los datos; no se copió de un test en rojo.
// La misma 2.17.0 suma, el 2026-12-06, el campo OPCIONAL `umbralAltoDeEntrada` de las placas
// (ESP32 0,75 y UNO 0,6, de sus hojas): entra al hash, así que el de la 2.17.0 pasó de
// 2c1f5502…bac2 a aac901f1…6e72 (calculado con `construirCatalogoMinimoReal()`, no copiado de un
// test en rojo). Sin la pieza Y sin el campo, el hash sigue siendo exactamente el de la 2.16.0
// (CAT-3 de ck-rcwl1601). En la primera versión de la rama, sobre main, la 2.14.0 hizo el mismo
// paso: de baa91fb0…8c46 a dc4aab9d…b652.
// Y la misma 2.17.0 declara, el 2026-12-06, `bajoEnReposo` en el Echo del RCWL-1601 (entra al hash):
// pasa de aac901f1…6e72 a 841bd1c2…e011, calculado con `construirCatalogoMinimoReal()`. Sin la pieza
// Y sin el umbral sigue dando exactamente la 2.16.0: el dato vive en la pieza nueva. Las listas no
// cambian.

export const CATALOGO_FIJADO = Object.freeze({
  version: "2.17.0",
  hash: "841bd1c2d0951f67e1c1cd4b560c3fbfd3d56ce35f06cf81a7566736f5fde011",
  componentesShippeados: Object.freeze(["boya", "dht11", "dht22", "final-de-carrera", "hcsr04", "interruptor", "led", "ntc", "pulsador", "rcwl1601", "reed", "resistencia", "sensor-inclinacion", "servo-sg90"]),
  oficiales: Object.freeze(["arduino-uno", "boya", "dht11", "dht22", "esp32-devkit-v1", "final-de-carrera", "hcsr04", "interruptor", "led", "pulsador", "reed", "resistencia", "sensor-inclinacion", "servo-sg90"]),
  anterior: Object.freeze({ version: "2.16.0", hash: "7522400acaf4bd1ebc4a33c777d05f21666affe97c19257ea699a0323be6b832" }),
})
