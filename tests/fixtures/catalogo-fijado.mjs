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
//
// 2.6.0 a 2.13.0 — los usan otras ramas sin mergear; ésta no los toma.
// 2.14.0 — Familia E, fila E1: se agrega `rcwl1601` (ultrasónico de 3,3 V) con la misma lectura
// `pulso-eco` y el mismo requisito `adaptacion-nivel` que el clásico (cambio menor: un tipo más). NO
// entra a `oficiales`: su revisión eléctrica está escrita pero sin firmar, y sin ella la admisión
// no lo da por bueno. `anterior` pasa a ser 2.5.0 (la rama sale de main, no de las otras). Sin la
// pieza nueva, el hash vuelve a dar exactamente el de 2.5.0: el HC-SR04 declara lo mismo que antes.
// La misma 2.14.0 suma, el 2026-12-06, el campo OPCIONAL `umbralAltoDeEntrada` de las placas
// (ESP32 0,75 y UNO 0,6, de sus hojas): entra al hash, así que el de 2.14.0 pasó de baa91fb0…8c46 a
// dc4aab9d…b652 (calculado con `sha256Hex(canonicalizarCatalogo(...))`, no copiado de un test en
// rojo). Sin la pieza Y sin el campo, el hash sigue siendo exactamente el de 2.5.0 (CAT-3).

export const CATALOGO_FIJADO = Object.freeze({
  version: "2.14.0",
  hash: "dc4aab9d52570c83c2235192d7060984f1ed11146acf9e95aaa688b463a1b652",
  componentesShippeados: Object.freeze(["dht11", "dht22", "hcsr04", "interruptor", "led", "ntc", "pulsador", "rcwl1601", "resistencia"]),
  oficiales: Object.freeze(["dht11", "dht22", "esp32-devkit-v1", "hcsr04", "interruptor", "led", "pulsador", "resistencia"]),
  anterior: Object.freeze({ version: "2.5.0", hash: "9a2746a60d1a0b74215b60b7062a2c3d92cb1004419560a650ef6ca54c3541a9" }),
})
