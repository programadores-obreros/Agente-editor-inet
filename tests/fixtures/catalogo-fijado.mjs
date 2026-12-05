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

// 2.11.0 — Llave con transistor (decisiones del dueño del 2026-12-05). Una sola versión para toda la
// rama, armada por cortes; cada corte que cambia el hash lo recalcula y deja su renglón acá.
// - L1: los pines GPIO0, 1, 3, 5, 14 y 15 del ESP32 llevan la restricción nueva `altoAlArrancar` y
//   el dato del terminal `nivelActivo` entra a la proyección del hash (ninguna pieza lo declara
//   todavía). Las listas de abajo no cambian. `anterior` pasa a ser 2.10.0. El hash se calculó con
//   `construirCatalogoMinimoReal()`, y la misma cuenta con la restricción nueva quitada de los pines
//   dio exactamente el hash fijado de la 2.10.0; no se copió de un test en rojo.
// - L2: se suman `transistor-pn2222a` y `diodo-1n4007` (con los roles `base`/`colector`/`emisor` y el
//   aviso `patas-segun-modelo`). `componentesShippeados` suma los dos; `oficiales` NO cambia: no tienen
//   revisión eléctrica firmada. Hash recalculado con `construirCatalogoMinimoReal()`; quitando las dos
//   piezas da exacto el hash de L1 (6044d02b…9d16), y quitando además la restricción, el de la 2.10.0.
// - L5: se suma `buzzer-activo-5v`. `componentesShippeados` lo suma; `oficiales` NO cambia (sin
//   revisión eléctrica firmada). Hash recalculado igual; quitando el buzzer da exacto el de L2
//   (c683f32f…2869), y quitando todo lo que suma la rama, el de la 2.10.0.
// - CK-FAMILIA-C (2026-12-05): el dueño firmó las revisiones eléctricas HUMANAS de la llave en ESP32
//   (buzzer, transistor y diodo). Las tres entran a `oficiales` como resultado DERIVADO de la
//   admisión, como anunciaban los renglones de L2 y L5 (que quedan como historia). La revisión no es
//   identidad semántica: versión y hash NO cambian (siguen en 2.11.0, 48f2cca3…aa03).

// 2.12.0 — Ventilador de 5 V (corte L6 de la llave con transistor; decisión del dueño del 2026-12-04:
// suelto, con la misma llave y diodo obligatorio). Se suma `ventilador-5v`. `componentesShippeados`
// lo suma; `oficiales` NO cambia (sin revisión eléctrica firmada en este corte). `anterior` pasa a ser
// 2.11.0 y `sumaSobreAnterior` queda sólo con el ventilador (la restricción y las tres piezas de la
// 2.11.0 ya están en `anterior`). El hash se calculó con `canonicalizarCatalogo` sobre los datos, y la
// misma cuenta sin el ventilador dio exactamente el hash fijado de la 2.11.0 (48f2cca3…aa03); no se
// copió de un test en rojo. Ojo: la rama del potenciómetro también fija una 2.12.0, con otro hash;
// se resuelve al integrar.
// - CK-FAMILIA-C, fila C7 (2026-12-05): el dueño firmó la revisión eléctrica HUMANA del par
//   (ventilador-5v, esp32-devkit-v1). Entra a `oficiales` como resultado DERIVADO de la admisión, como
//   anunciaba el renglón de arriba (que queda como historia). La revisión no es identidad semántica:
//   versión y hash NO cambian (siguen en 2.12.0, 15967e9e…87ef).

export const CATALOGO_FIJADO = Object.freeze({
  version: "2.12.0",
  hash: "15967e9e4f8b7c2979ef8f2e6e0bf6b1cc8dfb906cd9e52007129b1a741887ef",
  componentesShippeados: Object.freeze(["boya", "buzzer-activo-5v", "dht11", "dht22", "diodo-1n4007", "final-de-carrera", "hcsr04", "interruptor", "led", "ntc", "pulsador", "reed", "resistencia", "sensor-inclinacion", "servo-sg90", "transistor-pn2222a", "ventilador-5v"]),
  oficiales: Object.freeze(["arduino-uno", "boya", "buzzer-activo-5v", "dht11", "dht22", "diodo-1n4007", "esp32-devkit-v1", "final-de-carrera", "hcsr04", "interruptor", "led", "pulsador", "reed", "resistencia", "sensor-inclinacion", "servo-sg90", "transistor-pn2222a", "ventilador-5v"]),
  anterior: Object.freeze({ version: "2.11.0", hash: "48f2cca3500b19de22c22cb6cf5b57973ce37dd91a868cdc01564d7be047aa03" }),
  // Lo que la versión fijada le SUMA a `anterior`, para los tests que reconstruyen la identidad de
  // antes (quitando esto de los datos tiene que dar exacto el hash de `anterior`). Se completa en
  // cada corte de la rama que cambia el hash, nunca se borra un renglón sin cambiar `anterior`.
  sumaSobreAnterior: Object.freeze({ restricciones: Object.freeze([]), componentes: Object.freeze(["ventilador-5v"]) }),
})
