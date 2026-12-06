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

// Lo de arriba (2.11.0 y 2.12.0) es la historia de la cadena de la llave (feat/llave-ventilador),
// con su identidad 2.12.0 = 15967e9e…87ef. La cadena analógica (feat/analogica-revision) salió del
// mismo punto (la 2.10.0) y numeró su propia 2.11.0 y su propia 2.12.0, con otros hashes:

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

// 2.13.0 — Integración de las dos cadenas para la sesión de prueba en placa (rama
// integracion/sesion-placa, 2026-12-05; regla del dueño del 2026-12-04: nada se mergea sin probarlo
// en placa). Todas las piezas de las dos cadenas, sin cambiar ninguna; las dos 2.12.0 no son una
// anterior a la otra, así que la unión es una versión nueva. Las dos listas son la unión de las de
// cada cadena (las oficiales, todas por revisión firmada en su cadena).
// - `anterior` es la 2.5.0 (9a2746a6…41a9): la que tiene main, la última publicada (0.7.0). Las
//   2.6.0 a 2.12.0 nunca llegaron a main; un proyecto que el docente tenga guardado es de la 2.5.0.
// - `sumaSobreAnterior` deja de existir: de la 2.5.0 a la 2.13.0 cambian registros que entran al
//   hash (protocolos de escritura, curvas analógicas), así que no hay «quitar piezas y
//   restricciones» que vuelva a la 2.5.0. En su lugar, `puntasDeCadena` dice qué quitarle a la
//   2.13.0 para volver EXACTO a la punta de cada cadena; los tests de cada cadena que reconstruían su
//   `anterior` ahora reconstruyen su punta, y desde ahí sus 2.11.0 con los literales de siempre.
// El hash se calculó con `sha256Hex(canonicalizarCatalogo(...))` sobre los datos, y la misma cuenta
// con lo que dice `puntasDeCadena` quitado dio exactamente 15967e9e…87ef (llave) y 2bf7d17a…e39f
// (analógica); no se copió de un test en rojo.

// La rama del LM35 (feat/analogica-lm35) salió de la punta analógica (su 2.12.0) y numeró su propia
// 2.13.0, con otro hash que la 2.13.0 de arriba (c6cc38df…b493 contra cf45eee9…8d54):
//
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

// 2.15.0 — Integración del LM35 en la rama de la sesión de prueba (2026-12-06): la 2.13.0 de la
// integración más la 2.13.0 del LM35, sin cambiar ninguna pieza. Ninguna de las dos 2.13.0 es
// anterior a la otra, así que la unión es una versión nueva; la 2.14.0 ya la usa otra rama sin
// mergear (RCWL-1601), así que salta a la 2.15.0. Las dos listas son la unión (el LM35 es oficial
// por su revisión firmada en su rama).
// - `anterior` sigue siendo la 2.5.0 (9a2746a6…41a9) de main, la última publicada, con el mismo
//   criterio que la 2.13.0 de la integración.
// - `puntasDeCadena` suma la punta del LM35 (su 2.13.0) y cada `quitar` suma `formasDeCurva`: la
//   rama del LM35 agregó una FORMA al registro `curvasAnalogicas` (que entra al hash), y para volver
//   a la punta analógica no alcanza con sacar piezas, hay que sacar esa forma. La llave saca el
//   registro entero, así que no necesita sacar formas sueltas.
// El hash se calculó con `sha256Hex(canonicalizarCatalogo(...))` sobre los datos, y la misma cuenta
// con lo que dice `puntasDeCadena` quitado dio exactamente 15967e9e…87ef (llave), 2bf7d17a…e39f
// (analógica) y c6cc38df…b493 (LM35); sin el LM35 ni su forma de curva, cf45eee9…8d54 (la 2.13.0 de
// la integración). No se copió de un test en rojo.

// La cadena del Echo y del RCWL-1601 (feat/rcwl-1601-v2) salió de la familia A después de la
// 2.10.0 (a3606dd, que esta rama ya tenía) y fijó su 2.16.0 y su 2.17.0:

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

// 2.18.0 — Integración del RCWL-1601 en la rama de la sesión de prueba 2 (2026-12-06): la 2.15.0 de
// arriba más la 2.17.0 de feat/rcwl-1601-v2 (que trae la 2.16.0), sin cambiar ninguna pieza. Ninguna
// de las dos es anterior a la otra, así que la unión es una versión nueva; la 2.16.0 y la 2.17.0 son
// de esa cadena, así que salta a la 2.18.0. Las dos listas son la unión: `rcwl1601` se suma a
// `componentesShippeados` y NO a `oficiales` (su revisión eléctrica sigue sin firmar).
// - `anterior` sigue siendo la 2.5.0 (9a2746a6…41a9) de main, la última publicada, con el mismo
//   criterio que la 2.13.0 y la 2.15.0.
// - `puntasDeCadena` suma la punta del RCWL-1601 (su 2.17.0) y cada `quitar` suma `camposDeTerminal`
//   y `camposDePlaca`: esa cadena declaró `bajoEnReposo` en el Echo del HC-SR04 (que las otras
//   puntas tienen sin ese dato) y el campo de placa `umbralAltoDeEntrada`, y para volver a las otras
//   puntas no alcanza con sacar piezas, hay que sacar esos campos. La punta del RCWL-1601 saca el
//   registro `curvasAnalogicas` entero, como la llave.
// El hash se calculó con `sha256Hex(canonicalizarCatalogo(...))` sobre los datos, y la misma cuenta
// con lo que dice `puntasDeCadena` quitado dio exactamente 15967e9e…87ef (llave), 2bf7d17a…e39f
// (analógica), c6cc38df…b493 (LM35) y 841bd1c2…e011 (RCWL-1601); sin el RCWL-1601 ni los dos campos,
// f396b673…8c5b (la 2.15.0 de esta rama). No se copió de un test en rojo.

export const CATALOGO_FIJADO = Object.freeze({
  version: "2.18.0",
  hash: "c8c938fcb1075fe71dde6b08f39e78e58e611589db1b506491dfc21da6e425c1",
  componentesShippeados: Object.freeze(["boya", "buzzer-activo-5v", "dht11", "dht22", "diodo-1n4007", "final-de-carrera", "hcsr04", "interruptor", "ldr", "led", "lm35", "ntc", "potenciometro", "pulsador", "rcwl1601", "reed", "resistencia", "sensor-inclinacion", "servo-sg90", "transistor-pn2222a", "ventilador-5v"]),
  oficiales: Object.freeze(["arduino-uno", "boya", "buzzer-activo-5v", "dht11", "dht22", "diodo-1n4007", "esp32-devkit-v1", "final-de-carrera", "hcsr04", "interruptor", "ldr", "led", "lm35", "potenciometro", "pulsador", "reed", "resistencia", "sensor-inclinacion", "servo-sg90", "transistor-pn2222a", "ventilador-5v"]),
  anterior: Object.freeze({ version: "2.5.0", hash: "9a2746a60d1a0b74215b60b7062a2c3d92cb1004419560a650ef6ca54c3541a9" }),
  // Qué quitarle a los datos de la 2.18.0 para volver exacto a la punta de cada cadena: componentes,
  // restricciones de pin, claves de la proyección semántica (registros que entran al hash), formas
  // sueltas del registro de curvas analógicas, campos de todos los terminales y campos de todas las
  // placas.
  puntasDeCadena: Object.freeze({
    llave: Object.freeze({
      version: "2.12.0",
      hash: "15967e9e4f8b7c2979ef8f2e6e0bf6b1cc8dfb906cd9e52007129b1a741887ef",
      quitar: Object.freeze({ componentes: Object.freeze(["potenciometro", "ldr", "lm35", "rcwl1601"]), restricciones: Object.freeze([]), registros: Object.freeze(["curvasAnalogicas"]), formasDeCurva: Object.freeze([]), camposDeTerminal: Object.freeze(["bajoEnReposo"]), camposDePlaca: Object.freeze(["umbralAltoDeEntrada"]) }),
    }),
    analogica: Object.freeze({
      version: "2.12.0",
      hash: "2bf7d17ace9b16c525a89c0633668d0413d0484660179553eea7808d439ae39f",
      quitar: Object.freeze({ componentes: Object.freeze(["transistor-pn2222a", "diodo-1n4007", "buzzer-activo-5v", "ventilador-5v", "lm35", "rcwl1601"]), restricciones: Object.freeze(["altoAlArrancar"]), registros: Object.freeze([]), formasDeCurva: Object.freeze(["lineal-en-tension"]), camposDeTerminal: Object.freeze(["bajoEnReposo"]), camposDePlaca: Object.freeze(["umbralAltoDeEntrada"]) }),
    }),
    lm35: Object.freeze({
      version: "2.13.0",
      hash: "c6cc38dfeecf8cd6a1e95782c715e90b5d561fd624fb2abc32d218c933aeb493",
      quitar: Object.freeze({ componentes: Object.freeze(["transistor-pn2222a", "diodo-1n4007", "buzzer-activo-5v", "ventilador-5v", "rcwl1601"]), restricciones: Object.freeze(["altoAlArrancar"]), registros: Object.freeze([]), formasDeCurva: Object.freeze([]), camposDeTerminal: Object.freeze(["bajoEnReposo"]), camposDePlaca: Object.freeze(["umbralAltoDeEntrada"]) }),
    }),
    rcwl: Object.freeze({
      version: "2.17.0",
      hash: "841bd1c2d0951f67e1c1cd4b560c3fbfd3d56ce35f06cf81a7566736f5fde011",
      quitar: Object.freeze({ componentes: Object.freeze(["transistor-pn2222a", "diodo-1n4007", "buzzer-activo-5v", "ventilador-5v", "potenciometro", "ldr", "lm35"]), restricciones: Object.freeze(["altoAlArrancar"]), registros: Object.freeze(["curvasAnalogicas"]), formasDeCurva: Object.freeze([]), camposDeTerminal: Object.freeze([]), camposDePlaca: Object.freeze([]) }),
    }),
  }),
})
