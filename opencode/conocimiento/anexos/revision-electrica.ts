// ANEXO DE REVISIÓN ELÉCTRICA — Component Knowledge F2a (CK-04,
// `component-knowledge/18_F2A_SCOPE.md` §2 F2a-2).
//
// Revisión HUMANA de los hechos eléctricos (D-13): ningún flag la aprueba la IA ni un
// importador. La validez eléctrica depende del PAR (componente, placa), no del componente
// solo (un HC-SR04 es seguro en un UNO y daña un ESP32 sin adaptación), así que cada
// revisión de componente nombra la placa para la que se hizo.
//
// Antes vivía como `REVISION_ELECTRICA` (por id) dentro de `conocimiento/admision.ts`. Se
// mudó sin cambiar ningún resultado: las tres piezas del conjunto inicial se revisaron en el
// contexto ESP32 del Decision Freeze (su evidencia cita ese circuito), y el ESP32 tiene su
// propia revisión de placa.
//
// Dato de P5 (madurez): no entra al hash semántico.

export interface RevisionDeComponente {
  readonly tipo: string
  readonly placa: string
  readonly revisadoPor: string
  readonly evidencia: string
}

export interface RevisionDePlaca {
  readonly placa: string
  readonly revisadoPor: string
  readonly evidencia: string
}

const FREEZE = "revisión humana del Component System Decision Freeze (2026-10-04)"

// CK-FAMILIA-A: texto base que firmó Alejandro Palestrini (humano) el 2026-12-04, literal, de
// §2 de REVISION-FAMILIA-A-ESP32.md (catalogo-30/revisiones, sha256 7fb422cc…6e5b). Cada renglón
// del bloque firmado es una oración de abajo, unidas con un espacio. Vale SÓLO junto con la fila de
// cada pieza (§3), nunca solo: por eso no es una revisión por sí mismo, sino el comienzo de las
// cuatro de la familia, al final de `REVISIONES_DE_COMPONENTE`.
// La oración de GPIO0 NO es la de §2: decía «Tecnia Bot hoy sólo lo informa como pin de strapping,
// no lo bloquea (deuda FAMA-GPIO0-01)», y dejó de ser cierta cuando el motor pasó a bloquear GPIO0
// para un contacto (recomendación 2). El dueño firmó la frase corregida el mismo día («a: firmo la
// frase corregida», DECISIONES-HUMANAS-2026-12-04.md, catalogo-30): desde «en vez de correr el
// programa (…Tablas 3-1 y 3-3); » sigue «Tecnia Bot lo bloquea para cualquier terminal que pida
// pull-up interno (PIN_ARRANQUE_CON_CONTACTO), lo que cierra la deuda FAMA-GPIO0-01.». El resto de
// la base, literal. El nombre del código está en el texto firmado: si cambia, vuelve a firma.
const BASE_FAMILIA_A =
  "Familia A, contacto seco con pull-up interno, en ESP32 DevKit V1 (texto base; vale junto con la fila de cada pieza en la tabla de diferencias, nunca solo). " +
  "Modelo pedagógico aprobado en Tecnia Bot: un contacto mecánico o magnético pasivo, de dos terminales, sin alimentación, sin LED y sin electrónica propia, " +
  "representado mediante senal y gnd en ESP32 DevKit V1. No cubre el Arduino UNO ni módulos con plaquita (con LED, comparador o pata de alimentación): " +
  "esos son otra pieza, con otro id. Qué cierra el contacto (inclinación, palanca, imán, nivel de líquido) lo dice la fila de cada pieza. " +
  "Alimentación: ninguna. La pieza no se conecta a 3V3, a VIN ni a ningún riel; sólo a un GPIO y a GND. " +
  "Señal: senal va a un GPIO del ESP32 configurado como entrada con pull-up interno (≈45 kΩ típ., Espressif, ESP32 Series Datasheet v5.3, Tabla 5-3) y gnd a GND. " +
  "Contacto abierto → el pull-up deja el pin en ALTO; contacto cerrado → el pin queda en BAJO. estadoBooleano verdadero = contacto cerrado. " +
  "La pieza no entrega tensión: la única tensión del circuito es la del pull-up de la placa (3,3 V), y la corriente por el contacto cerrado es " +
  "≈3,3 V / 45 kΩ ≈ 73 µA (calculada con el valor típico; la tabla no da mínimo ni máximo). " +
  "La tensión y la corriente máximas que admite cada contacto están en su fila y están muy por encima de esos valores. " +
  "Pines no válidos: GPIO34–39 (no tienen pull-up interno; Tecnia Bot los bloquea con PIN_SIN_PULLUP_INTERNO), GPIO6–11 (flash; bloqueados). " +
  "GPIO0 no se usa para un contacto: si el contacto está cerrado mientras la placa arranca, GPIO0 queda en bajo y el ESP32 entra en modo de descarga " +
  "en vez de correr el programa (ESP32 Series Datasheet v5.3, Tablas 3-1 y 3-3); Tecnia Bot lo bloquea para cualquier terminal que pida pull-up interno " +
  "(PIN_ARRANQUE_CON_CONTACTO), lo que cierra la deuda FAMA-GPIO0-01. GPIO1 y GPIO3 conservan su advertencia (carga del programa y monitor serie). " +
  "Tiempos: el contacto rebota al cambiar de estado; el programa no filtra rebotes, así que durante unos milisegundos el actuador puede seguir esos cambios. " +
  "No daña nada: es un efecto visible, no eléctrico. Los tiempos propios de cada pieza están en su fila. " +
  "No cubre: contactos que manejen una carga (la pieza sólo informa un estado a la placa; nunca va en serie con un motor, una lámpara ni nada alimentado), " +
  "tensiones distintas de la del pull-up de la placa, ni cables largos fuera del aula (no se evaluó ruido ni protección en cables más largos que los que trae la pieza). " +
  "Pendiente de medir en una pieza real, para toda la familia: que con 73 µA el contacto cierre de forma confiable (ninguna hoja consultada da una corriente " +
  "mínima de contacto; deuda FAMA-CARGA-MINIMA-01) y cuánto dura el rebote (FAMA-REBOTE-01). No se probó en una placa real. " +
  "Fuentes de la base: Espressif, ESP32 Series Datasheet v5.3 (sha256 a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf); " +
  "revisión vigente del interruptor en ESP32 (Post-D0 Electrical Review Hardening #1, 2026-10-05), de la que esta base es una generalización."

// CK-FAMILIA-C (llave con transistor): texto base que firmó Alejandro Palestrini (humano) el
// 2026-12-05, literal, de §1 de FIRMA-FAMILIA-C-ESP32-BUZZER.md (catalogo-30/revisiones, sha256
// 7ca989c4…206e). Cada renglón del bloque firmado es una oración de abajo, unidas con un espacio,
// como en `BASE_FAMILIA_A`. Vale SÓLO junto con la fila de cada pieza (§2), nunca solo: es el
// comienzo de los tres pares de la llave, al final de `REVISIONES_DE_COMPONENTE`. Dos nombres del
// código están en el texto firmado (PIN_ACTIVA_CARGA_AL_ARRANCAR y la deuda LLAVE-RBASE-VALOR-01):
// si cambian, vuelve a firma.
const BASE_FAMILIA_C_LLAVE =
  "Familia C, salida por llave con transistor NPN, en ESP32 DevKit V1 (texto base; vale junto con la fila de cada pieza en la tabla de diferencias, nunca solo). " +
  "Modelo pedagógico aprobado en Tecnia Bot: una pieza que pide más corriente o más tensión de la que da un pin del ESP32 (una bobina o un buzzer de 5 V) " +
  "no se conecta al pin. Se conecta entre el riel de 5 V (VIN) y el colector de un transistor NPN, cuyo emisor va a GND; el pin de la placa maneja la base " +
  "a través de una resistencia. El transistor hace de llave: con el pin en ALTO conduce y la pieza recibe 5 V; con el pin en BAJO corta y la pieza queda " +
  "sin corriente. Un diodo de rueda libre va en paralelo con la pieza: el ánodo a la pata de la pieza que va al colector y el cátodo (la raya) a 5 V (VIN). " +
  "No cubre módulos con plaquita (con transistor, optoacoplador o LED propios): esos son otra pieza, con otro id. No cubre el Arduino UNO. " +
  "Piezas de la llave: transistor NPN PN2222A (onsemi; corriente de colector 1,0 A máx., 40 V entre colector y emisor), resistencia de base de 330 Ω " +
  "y diodo 1N4007 (onsemi; 1000 V, 1 A). Son piezas sueltas, y el transistor y el diodo tienen cada uno su fila. El orden de patas depende del modelo: " +
  "el PN2222A de onsemi es E-B-C y el BC547 de onsemi es C-B-E (mirando la cara plana); un transistor con otro orden cambiado de lugar invierte colector " +
  "y emisor. Antes de armar se confirma el orden del transistor que se tiene en la mano. " +
  "Armado en Tecnia Bot: en el proyecto, el emisor va fijo a GND y el cátodo del diodo fijo a 5 V. Si falta el transistor, la resistencia de base o el " +
  "diodo, o si alguno está unido de otra forma (la pieza en otra pata del transistor, una llave o un diodo compartidos entre dos piezas, el diodo unido " +
  "a la pieza por el cátodo), Tecnia Bot no deja el proyecto listo y no genera programa. Pide la resistencia de 330 Ω pero no comprueba su valor " +
  "(deuda LLAVE-RBASE-VALOR-01), y no ve cómo están pinchadas las piezas en la protoboard. " +
  "Alimentación: la pieza toma su corriente del riel de 5 V (VIN, con la placa por USB), nunca de 3V3 ni del pin. La corriente de cada pieza está en su " +
  "fila; Tecnia Bot no suma corrientes entre piezas (no hay presupuesto de corriente). " +
  "Señal: el pin es una salida digital que sólo entrega la corriente de base: con 330 Ω, (3,3 V − 0,8 V) / 330 Ω ≈ 7,6 mA nominales y, en el peor caso " +
  "de la hoja (pin en 2,64 V, base en 1,2 V), ≈ 4,4 mA; los dos por debajo de la fuerza de salida por defecto del pin (≈20 mA, Espressif, ESP32 Series " +
  "Datasheet v5.3, nota 8 de la tabla IO_MUX). Activo en alto: encender = ALTO, apagar = BAJO; el programa deja escrito el BAJO antes de hacer salida " +
  "el pin, así la pieza arranca apagada. " +
  "Pines no válidos: GPIO34–39 (no son salida), GPIO6–11 (flash; bloqueados). La base no va a GPIO0, GPIO1, GPIO3, GPIO5, GPIO14 ni GPIO15: GPIO0, " +
  "GPIO5 y GPIO15 tienen resistencia interna hacia arriba durante el arranque (Espressif, Tabla 3-1), GPIO14 la tiene apenas termina el reset, y GPIO1 " +
  "y GPIO3, que son la carga del programa y el monitor serie, también quedan hacia arriba (Espressif, tabla IO_MUX); en todos pasa corriente de base " +
  "antes de que corra el programa. Tecnia Bot los bloquea para un terminal que enciende su pieza en alto (PIN_ACTIVA_CARGA_AL_ARRANCAR); GPIO1 y GPIO3 " +
  "conservan además su advertencia. " +
  "Tiempos: la llave conmuta mucho más rápido que la pieza; los tiempos propios de cada pieza están en su fila. " +
  "No cubre: piezas que pidan más de 1,0 A, tensiones de la pieza distintas de los 5 V de VIN, ni cargas con otra fuente (salvo el lado de contactos " +
  "del relé, que tiene su bloque propio). " +
  "Pendiente de medir en una pieza real, para toda la familia: la tensión real de VIN con la placa por USB (deuda FAMC-VIN-01; no hay dato del " +
  "fabricante de la placa), la tensión entre colector y emisor con la pieza encendida (FAMC-SATURACION-01) y que la pieza no se active al enchufar " +
  "ni al resetear (FAMC-ARRANQUE-01). No se probó en una placa real. " +
  "Fuentes de la base: Espressif, ESP32 Series Datasheet v5.3 (sha256 a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf); " +
  "onsemi PN2222A (sha256 f1eda8482f5f227f5c80c8ba750ae28ff2159139e268158bd656bc8f0db0a6d2); " +
  "onsemi BC546/547/548 (sha256 3c9cb390e5daadfaca42bf6fb73a30e2b7ee94f68ed70444f19bc029e4ce0eb7); " +
  "onsemi 1N4001–1N4007 (sha256 403a8acc154cb3da70fcfd9724e918ab99ecc6f635cdb03560391b505711d141)."

// CK-FAMILIA-D: texto base que firmó Alejandro Palestrini (humano) el 2026-12-05, literal: el bloque de
// §1 de FIRMA-FAMILIA-D-ESP32.md (catalogo-30/revisiones, sha256 77fbb59a…872e). Cada renglón del
// bloque firmado es una oración (o un párrafo) de abajo, unidos con un espacio; ni un número ni una
// marca cambiados. Vale SÓLO junto con la fila de cada pieza (§2), nunca solo: igual que
// `BASE_FAMILIA_A`, es el comienzo de las dos revisiones de la familia, al final de
// `REVISIONES_DE_COMPONENTE`. Lleva el nombre de un motivo del código (PIN_CON_SALIDA): si cambia,
// vuelve a firma, como PIN_ARRANQUE_CON_CONTACTO en la familia A.
const BASE_FAMILIA_D_ANALOGICA =
  "Familia D, lectura analógica de una pieza suelta, en ESP32 DevKit V1 (texto base; vale junto con la fila de cada pieza en la tabla de diferencias, " +
  "nunca solo). " +
  "Modelo pedagógico aprobado en Tecnia Bot: una pieza pasiva y suelta (sin plaquita, sin LED, sin electrónica propia) que, junto con lo que pide su " +
  "fila, forma un divisor de tensión entre 3V3 y GND cuyo punto medio va a una entrada analógica del ESP32 DevKit V1. El programa sólo lee esa entrada " +
  "(analogRead): nunca la usa como salida. No cubre el Arduino UNO ni las versiones en módulo (con plaquita, pata de alimentación propia o comparador): " +
  "esas son otra pieza, con otro id. " +
  "Alimentación: el divisor se alimenta SÓLO desde 3V3 (VLOGICA de esta placa) y GND. Nunca desde VIN ni desde 5 V: el pin del ESP32 admite como máximo " +
  "VDD + 0,3 V = 3,6 V (Espressif, ESP32 Series Datasheet v5.3, Tabla 5-3, VIH máx.; FAQ de hardware: «la tolerancia de tensión de los GPIO es 3,6 V»), y " +
  "con 5 V en el divisor el punto medio pasa ese límite en cuanto la pieza llega a su extremo. " +
  "Corriente: con la pieza bien montada, la corriente del divisor es del orden de medio miliampere (el número de cada pieza está en su fila) y el pin, " +
  "como entrada, toma como mucho 50 nA (Tabla 5-3, IIH/IIL). Con la pieza en su extremo (cursor del potenciómetro al tope o LDR con mucha luz) el pin " +
  "queda a 3,3 V o a 0 V, dentro de lo que admite: no hay riesgo mientras el pin sea entrada. " +
  "Pines válidos: GPIO34, GPIO35, GPIO36 (VP) y GPIO39 (VN). Son del ADC1 y son sólo entrada: no tienen salida, así que ni un programa viejo que haya " +
  "quedado cargado en la placa puede poner el pin en alto o en bajo contra la pieza (Datasheet v5.3, Tabla 6-1, nota 2). Los pines del ADC2 no se usan: " +
  "el Wi-Fi comparte el ADC2 y la lectura falla con el Wi-Fi encendido (ESP-IDF v4.4.7, «ADC Limitations»). GPIO32 y GPIO33 son del ADC1 pero tienen " +
  "salida: no se usan para esta familia; Tecnia Bot no los ofrece y los bloquea para la señal de cada pieza de la familia (PIN_CON_SALIDA), lo que cierra " +
  "la deuda FAMD-PIN-SALIDA-01. GPIO37 y GPIO38 no salen en esta placa. " +
  "Lectura: el ESP32 lee con 12 bits (de 0 a 4095) y 11 dB de atenuación. Espressif recomienda esa atenuación entre 150 mV y 2450 mV (ESP-IDF v4.4.7, " +
  "«ADC Attenuation»); arriba de ≈2450 mV la exactitud empeora (Datasheet v5.3, nota de la Tabla 4-3) y abajo de 150 mV no distingue. Es decir: el " +
  "porcentaje con el que compara la regla es confiable entre ≈4,5 % y ≈74 % de 3,3 V; arriba y abajo la lectura existe pero no es pareja. La referencia " +
  "del conversor varía de un chip a otro (1000 a 1200 mV): el porcentaje es de la escala del conversor, no del giro ni de la luz, y dos placas pueden " +
  "marcar distinto con la misma pieza. Es un efecto de exactitud, no un riesgo eléctrico. " +
  "Ruido: el programa promedia varias lecturas. Espressif sugiere además un capacitor de 100 nF en la entrada; esta familia no lo exige. " +
  "No cubre: piezas alimentadas desde VIN o 5 V; usar el pin como salida; cables largos fuera de la protoboard; luz solar directa sobre la LDR (la curva " +
  "de la hoja llega a 100 lux); la exactitud del número en volts o en lux. " +
  "Pendiente de medir en una pieza real, para toda la familia: cuánto se corre la lectura respecto de la tensión real del pin en la placa del aula " +
  "(FAMD-VREF-01) y la impedancia de fuente máxima que admite el ADC del ESP32, que ninguna fuente de Espressif consultada publica (FAMD-IMPEDANCIA-01). " +
  "No se probó en una placa real. " +
  "Fuentes de la base: Espressif, ESP32 Series Datasheet v5.3 (sha256 a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf); Espressif, " +
  "ESP-IDF v4.4.7, API de ADC del ESP32 (copia local, sha256 8927d461969bbaadd8cac8555fcdbea682d1104064fde1310d587cf8e4cec25e); Espressif, FAQ de diseño " +
  "de hardware (copia local, sha256 b7e8413767b21ffc1f4253eaf9a2663e7bf33f3249b31831afb7690bdc32465f)."

// CK-LM35 (corte L4): texto base que firmó Alejandro Palestrini (humano) el 2026-12-06, literal: el bloque
// de §1 de FIRMA-LM35-ESP32.md (catalogo-30/revisiones, sha256 c5507815…e7f1). Es una base PROPIA, no la
// de la familia D: el LM35 no es un divisor ni va a 3V3, va a VIN y entrega una tensión absoluta. Mismo
// formato de unión que `BASE_FAMILIA_D_ANALOGICA`: cada renglón del bloque firmado, unido con un espacio;
// ni un número ni una marca cambiados. Vale SÓLO junto con la fila D4, nunca sola. Nombra un motivo del
// código (PIN_CON_SALIDA) y una función del core (analogReadMilliVolts): si cambian, vuelve a firma.
const BASE_FAMILIA_D_TENSION_ABSOLUTA =
  "Familia D, lectura analógica de una pieza activa suelta con salida en tensión absoluta, en ESP32 DevKit V1 (texto base; vale junto con la fila de cada " +
  "pieza, nunca solo). Modelo pedagógico aprobado en Tecnia Bot: un circuito integrado suelto, de tres patas y sin plaquita, que se alimenta de VIN (5 V) " +
  "y GND y entrega en su salida una tensión que es la medida, independiente de la tensión con que se lo alimenta. Esa salida va a una entrada analógica " +
  "del ESP32 DevKit V1 a través de una resistencia de 2 kΩ en serie. El programa sólo lee esa entrada: nunca la usa como salida. No cubre el Arduino UNO, " +
  "las versiones en módulo, ni la pieza alimentada desde 3V3. Alimentación: desde VIN y GND, porque la pieza pide más de lo que da 3V3 (el número de cada " +
  "pieza está en su fila); VIN tiene que medir al menos lo que la fila pide (deuda FAMC-VIN-01). La salida de la pieza, bien montada y dentro de su " +
  "rango, no pasa de la tensión que dice su fila, siempre menor que los 3,6 V que admite el pin (Espressif, ESP32 Series Datasheet v5.3, Tabla 5-3; FAQ " +
  "de hardware). Nunca se conecta VIN ni 5 V a la fila del pin. Montaje: la pieza al revés (alimentación invertida) queda fuera de sus máximos absolutos " +
  "y no se sabe qué tensión pone en la salida. Por eso el orden de las patas se confirma con la pieza en la mano, mirando su hoja, antes de armar; y " +
  "antes de conectar la salida al pin, se mide con el multímetro con la placa alimentada, y sólo se conecta si da lo que dice la fila. La resistencia en " +
  "serie limita la corriente hacia el pin si algo quedó mal; no hace segura una tensión mayor a 3,6 V. Tecnia Bot exige que la salida de la pieza tenga " +
  "su propia resistencia y no comprueba su valor: que sea la de la fila y que vaya entre la salida y el pin se confirma en la mesa. Pines válidos: " +
  "GPIO34, GPIO35, GPIO36 (VP) y GPIO39 (VN), del ADC1 y sólo entrada, igual que en la base de la familia D firmada el 2026-12-05; GPIO32 y GPIO33 no se " +
  "usan y Tecnia Bot los bloquea (PIN_CON_SALIDA). Lectura: el programa lee la tensión en milivoltios calibrados con la calibración de fábrica del chip " +
  "(analogReadMilliVolts), con 2,5 dB de atenuación en el pin de esta pieza, y promedia varias lecturas. Espressif recomienda esa atenuación entre 100 mV " +
  "y 1250 mV (ESP-IDF v4.4.7, «ADC Attenuation») y da, tras calibrar, un error total de hasta ±30 mV (Datasheet v5.3, Tabla 4-4). Si el umbral de una " +
  "regla cae debajo de esa zona, dentro del rango de la pieza, Tecnia Bot genera el programa igual y no avisa que cae fuera de la zona: es un límite " +
  "conocido, aceptado por el dueño el 2026-12-06 por ahora. El número de la regla es exacto respecto de los milivoltios que mide la placa, no respecto de " +
  "la magnitud real: el error de la placa se suma al de la pieza. Es un efecto de exactitud, no un riesgo eléctrico. No cubre: la pieza alimentada desde " +
  "3V3; la pieza al revés; usar el pin como salida; cables largos fuera de la protoboard; la exactitud del número contra un instrumento patrón. Pendiente " +
  "de medir en una pieza real: la tensión de VIN de la placa del aula (FAMC-VIN-01), cuánto se corre la lectura respecto de la tensión real de la salida " +
  "(deuda de la fila) y la impedancia de fuente máxima que admite el ADC (FAMD-IMPEDANCIA-01). No se probó en una placa real. Fuentes de la base: " +
  "Espressif, ESP32 Series Datasheet v5.3 (sha256 a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf); Espressif, ESP-IDF v4.4.7, API de " +
  "ADC del ESP32 (copia local, sha256 8927d461969bbaadd8cac8555fcdbea682d1104064fde1310d587cf8e4cec25e); Espressif, FAQ de diseño de hardware (copia " +
  "local, sha256 b7e8413767b21ffc1f4253eaf9a2663e7bf33f3249b31831afb7690bdc32465f); arduino-esp32 2.0.17, esp32-hal-adc.c (copia local, sha256 " +
  "e88b8b365635d7b42407f161b4ceb0e8baa517b06c7cc02ea8cb5826a99be41b)."

export const REVISIONES_DE_PLACA: readonly RevisionDePlaca[] = Object.freeze([
  Object.freeze({
    placa: "esp32-devkit-v1",
    revisadoPor: FREEZE,
    evidencia: "nucleo/placas.ts (pines, restricciones y terminales de potencia contra circuito.ts:624-667 y docs/wokwi-pinout-dump.md)",
  }),
  // U-2: aprobada por Alejandro Palestrini (humano) el 2026-12-04, con el texto literal de abajo
  // (Design Gate UNO, §3.1). Vale para el Arduino UNO R3 ORIGINAL; un clon no queda cubierto sin
  // mirarlo (el alias `arduino uno clon` de `nucleo/placas.ts` apunta a esta misma placa: decisión
  // abierta). La oración de D0, D1 y D13 se corrigió ANTES de entrar: la del diseño decía «avisa si
  // se eligen a mano», y con una salida en D13 el motor no avisa (`nucleo/catalogo.ts`, U-1); el
  // dueño aprobó la redacción de abajo el mismo día. `tests/uno-revision-basica.test.mjs` ata esa
  // oración a lo que el motor hace. Deudas: UNO-PLACA-01 (no se probó en una placa real) y
  // UNO-RIEL-01 (la corriente real por el jack no tiene dato).
  Object.freeze({
    placa: "arduino-uno",
    revisadoPor: "revisión humana de Alejandro Palestrini (U-2, Arduino UNO R3 original, 2026-12-04)",
    evidencia:
      "nucleo/placas.ts::PLACA_ARDUINO_UNO. Vale para el Arduino UNO R3 original (SKU A000066, esquemático UNO-TH_Rev3e); un clon puede " +
      "diferir en el chip USB, los reguladores, el fusible y el LED de D13, y no queda cubierto sin mirarlo. " +
      "Lógica a 5 V: un pin lee alto desde 3,0 V y bajo hasta 1,5 V, y tolera como máximo VCC + 0,5 V (Microchip, ATmega48A/PA/88A/PA/168A/PA/328/P " +
      "Data Sheet DS40002061B, §29.1 y Tabla 30-1). Corriente por pin: 20 mA garantizados, 40 mA de máximo absoluto; no más de 150 mA entre " +
      "D0–D4 y A0–A5, no más de 150 mA entre D5–D13, y 200 mA de máximo absoluto para todo el chip (ídem). " +
      "Alimentación por USB: sin regular, a través de un fusible que sostiene 0,5 A a 23 °C y 0,44 A a 40 °C (esquemático, F1 MF-MSMF050-2; " +
      "Bourns, MF-MSMF Series). Por el jack: 7 a 12 V recomendados, 20 V de máximo absoluto (Arduino, UNO R3 User Manual, §2.2); la corriente " +
      "que entrega el regulador de 5 V la limita el calor y no tiene número oficial. El pin 3V3 entrega 50 mA como máximo (Arduino, Full Pinout A000066). " +
      "D0 y D1 son el puerto serie del USB y D13 lleva el LED de la placa y es SCK: Tecnia Bot no los ofrece en el reparto automático. " +
      "Si se eligen a mano, avisa siempre en D0 y D1, y en D13 sólo cuando lo que se conecta es una entrada; como salida D13 funciona igual. " +
      "D10–D13 son SPI; A4 y A5 son I2C. PWM en D3, D5, D6, D9, D10 y D11, a 490 Hz (980 Hz en D5 y D6): no sirve como señal de servo. " +
      "Pull-up interno de 20 a 50 kΩ en todos los pines. " +
      "Entradas analógicas A0–A5 de 10 bits, referidas a la alimentación. Memoria: 32 256 bytes de programa y 2 048 de RAM (ArduinoCore-avr, boards.txt). " +
      "Sin dato: el consumo propio de la placa (el manual lo deja en blanco) y la corriente real por el jack (deuda UNO-RIEL-01). " +
      "No se probó en una placa real (deuda UNO-PLACA-01).",
  }),
])

export const REVISIONES_DE_COMPONENTE: readonly RevisionDeComponente[] = Object.freeze([
  Object.freeze({ tipo: "led", placa: "esp32-devkit-v1", revisadoPor: FREEZE, evidencia: "nucleo/catalogo-datos.ts::LED (circuito.ts:947-975, 220 ohm en serie)" }),
  Object.freeze({ tipo: "resistencia", placa: "esp32-devkit-v1", revisadoPor: FREEZE, evidencia: "nucleo/catalogo-datos.ts::RESISTENCIA (puente sin polaridad, circuito.ts:117)" }),
  Object.freeze({ tipo: "pulsador", placa: "esp32-devkit-v1", revisadoPor: FREEZE, evidencia: "nucleo/catalogo-datos.ts::PULSADOR (INPUT_PULLUP, circuito.ts:1089-1105)" }),
  // Post-D0 Electrical Review Hardening #1: aprobada por el product owner (humano) para ESTE
  // par y ESTE modelo, nada más. No vale para el UNO ni para cualquier producto llamado
  // "interruptor": un módulo con alimentación propia o salida activa es otro componente.
  Object.freeze({
    tipo: "interruptor",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana del product owner (Post-D0 Electrical Review Hardening #1, 2026-10-05)",
    evidencia:
      "nucleo/catalogo-datos.ts::INTERRUPTOR. Modelo aprobado: interruptor mecánico pasivo de estado mantenido, contacto seco; " +
      "senal a un GPIO del ESP32 con pull-up interno (≈45 kΩ típ., ESP32 Series Datasheet v5.3, Tabla 5-3) y gnd a GND; " +
      "abierto → GPIO en ALTO por el pull-up, cerrado → GPIO a GND; estadoBooleano verdadero = contacto cerrado; " +
      "un GPIO sin pull-up interno (GPIO34-39) sigue bloqueado por PIN_SIN_PULLUP_INTERNO. Corriente de contacto ≈73 µA (inferida). " +
      "Respaldo, NO especificación normativa: un interruptor deslizante representativo (C&K OS102011MS2QN1) declara 100 mA @ 12 V DC (ficha DigiKey).",
  }),
  // CK-CG1: aprobada por Alejandro Palestrini (humano) el 2026-10-06, con el texto literal de abajo
  // (R8 con sus dos correcciones finales). Vale para ESTE par y ESTE modelo, nada más: no cubre el
  // UNO ni el DHT11. Deudas abiertas que la revisión registra: DHT-PULLUP-01 (el pull-up requerido
  // no se verifica), H-01 (rango 0-60 °C contra −40-80 °C) y ESP-STRAP-05 (GPIO5 fuera del registro
  // de strapping, ver `nucleo/placas.ts`).
  Object.freeze({
    tipo: "dht22",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-CG1, DHT22 en ESP32 DevKit V1, 2026-10-06)",
    evidencia:
      "nucleo/catalogo-datos.ts::DHT22 (CK-CG1). Modelo pedagógico aprobado en Tecnia Bot: DHT22/AM2302 representado mediante VCC, DATA y GND en ESP32 DevKit V1. " +
      "VCC al 3V3 del ESP32 (fabricante: 3,3–5,5 V; alimentado con 3,3 V, cable de no más de 100 cm — Aosong, Manual AM2302 v1.1, §4.2 y §7.1 nota 2). " +
      "DATA bidireccional: el microcontrolador lleva SDA a bajo al menos 800 µs (típico 1 ms) para iniciar cada lectura (§7.4 paso 2), " +
      "así que requiere un GPIO con entrada y salida digital; GPIO34–39 no son válidos. " +
      "El bus requiere un pull-up a VCC (el fabricante indica uno externo de aprox. 5,1 kΩ para cables de menos de 30 m, §7.1 nota 1 y §7.2); " +
      "esta revisión NO afirma la existencia de un pull-up incorporado; Tecnia Bot todavía no verifica la presencia ni el valor del pull-up requerido (deuda DHT-PULLUP-01). " +
      "GPIO12 (MTDI) no es válido para DATA: con el bus elevado durante el reset selecciona VDD_SDIO de 1,8 V " +
      "(Espressif, ESP32 Series Datasheet v5.3, §3.2); los demás pines de strapping mantienen la política vigente. " +
      "Intervalo mínimo entre lecturas: 2 s (§7.1 nota 3); después del encendido, esperar al menos 2 s antes de la primera instrucción (§7.4 paso 1). " +
      "El rango del catálogo (0–60 °C) difiere del indicado por el fabricante (−40–80 °C): deuda H-01, no se corrige en esta revisión. " +
      "Fuentes: Manual AM2302 v1.1 (sha256 615c668659e42c797e87226d7510f50c88e5b58998d2b6dc57fb747f611069bd), " +
      "Aosong DHT22 datasheet (sha256 c91441a385cdf58f5f0ae50b194f294d5d1f0faeaac9a010efacb7ecf21be448), " +
      "Espressif ESP32 Series Datasheet v5.3 (sha256 a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf).",
  }),
  // CK-CG2: aprobada por Alejandro Palestrini (humano) el 2026-10-12, con el texto literal de abajo
  // (§9 de DHT11-ELECTRICAL-REVIEW.md, Design Gate DHT11; veredicto externo APPROVE_WITH_LIMITATIONS).
  // Vale para ESTE par y ESTE modelo, nada más: el módulo DFRobot Gravity DHT11 (DFR0067, placa V2)
  // sobre ESP32 DevKit V1. No cubre el UNO, el DHT11 pelado de 4 patas ni el DHT22. Deudas:
  // DHT-PULLUP-02 (el pull-up del módulo no se verifica físicamente) y DHT11-RANGO-01 (se declara
  // 0-50 °C / 20-90 %RH, el mínimo común de las revisiones del chip; la V1.3 indica -20-60 °C / 5-95 %RH).
  // El último párrafo («Addendum CK-CG2 …») NO es parte del texto aprobado: resuelve la observación del
  // revisor externo (el manual dice «> 2 s») de forma explícita, sin alterar el texto aprobado.
  Object.freeze({
    tipo: "dht11",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-CG2, DHT11 DFRobot Gravity DFR0067 en ESP32 DevKit V1, 2026-10-12)",
    evidencia:
      "nucleo/catalogo-datos.ts::DHT11 (CK-CG2). Modelo pedagógico aprobado en Tecnia Bot: módulo DFRobot Gravity DHT11 (SKU DFR0067, placa V2) " +
      "representado mediante VCC, DATA y GND en ESP32 DevKit V1. " +
      "VCC al 3V3 del ESP32, nunca a VIN/5 V: el chip admite 3,3–5,5 V (Aosong, DHT11 Product Manual V1.3, 2017-03-31) y la tienda de DFRobot indica 3,3–5 V; " +
      "la wiki de DFRobot indica +5 V, contradicción documental resuelta a favor de 3,3 V porque el GPIO del ESP32 tolera 3,6 V como máximo " +
      "(Espressif, ESP32 Series Datasheet v5.3, Tabla 5-3; ESP-FAQ hardware design). A 3,3 V el cable del módulo debe ser corto (V1.3). " +
      "Conector Gravity J1 (PH2.0): pin 1 DATA, pin 2 VCC, pin 3 GND (DFRobot, esquemático DHT11 Temperature & Humidity Sensor Revision V2, 2013-05-20); " +
      "la asignación se verifica por la serigrafía del módulo, nunca por el color del cable. " +
      "El módulo trae un pull-up R1 entre DATA y VCC (5,1 kΩ en el esquemático V2; 4,7 kΩ visible en fotos de producto de 2025) y un condensador de 100 nF; no tiene LED ni regulador. " +
      "DATA bidireccional: el microcontrolador lleva el bus a bajo al menos 18 ms (máximo 30 ms) para iniciar cada lectura (V1.3), así que requiere un GPIO con entrada y salida digital; " +
      "GPIO34–39 no son válidos; GPIO12 (MTDI) no es válido para DATA (strapping VDD_SDIO); GPIO4 es I/O y no es pin de strapping (datasheet v5.3, Tabla 3-1). " +
      "Espera tras el encendido: 1 s; intervalo mínimo entre lecturas: 2 s; la lectura entrega la medición anterior (V1.3). " +
      "Rango declarado: 0–50 °C ±2 °C y 20–90 %RH ±5 %RH, resolución 1 °C / 1 %RH (DFRobot DFR0067; Aosong revisiones ≤ 2015). " +
      "Fuentes: Aosong DHT11 Product Manual V1.3 (sha256 1b7391fafd7fee7170be4c574dc609d7353f064043f2ea27cdbdf41d172f56fe), " +
      "DFRobot esquemático DFR0067 V2 (sha256 43010677fa259acd63b82464f6552db8616bb04ce19a186f321863451925afa7), " +
      "DFRobot wiki DFR0067 (sha256 41adc3959d85fb3c7295689928057cc2f60a6307394092d175f22653c1685239), " +
      "DFRobot tienda product-174 (sha256 a9c9803380d12f91e7080b04fe0a5b97e75db599456f485c411cdd417943ed64), " +
      "Espressif ESP32 Series Datasheet v5.3 (sha256 a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf). " +
      "Addendum CK-CG2 (2026-10-12, observación del revisor externo, no forma parte del texto aprobado): el manual V1.3 indica un intervalo de lectura " +
      "estrictamente mayor que 2 s («> 2 s»); Component Knowledge declara periodoMinimo = 3 s para cumplirlo con margen (nucleo/catalogo-datos.ts::LECTURA_DHT11).",
  }),
  // CK-HCSR04: aprobada por Alejandro Palestrini (humano) el 2026-12-02, con el texto literal de abajo
  // (§9 de HCSR04-ELECTRICAL-REVIEW.md, Design Gate HC-SR04, sha256 fab10ef5…2c10). Vale para ESTE par
  // y ESTE modelo, nada más: el módulo ultrasónico HC-SR04 clásico de 5 V y cuatro patas sobre ESP32
  // DevKit V1. No cubre el UNO ni las variantes de 3,3 V (HC-SR04-33, HC-SR04P, RCWL-1601). Deudas:
  // HCSR04-ECHO-01 (la tensión de Echo es inferida), HCSR04-TRIG-01 (disparo con 3,3 V respaldado por un
  // solo manual), HCSR04-ECO-AUSENTE-01, HCSR04-FUENTE-01 (fuentes de revendedores) y HCSR04-DIVISOR-01
  // (el divisor no se verifica físicamente). El último párrafo («Addendum CK-HCSR04 …») NO es parte del
  // texto aprobado: deja a la vista dos precisiones, sin alterar el texto aprobado.
  Object.freeze({
    tipo: "hcsr04",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-HCSR04, HC-SR04 clásico de 5 V en ESP32 DevKit V1, 2026-12-02)",
    evidencia:
      "nucleo/catalogo-datos.ts::HCSR04. Modelo pedagógico aprobado en Tecnia Bot: módulo ultrasónico HC-SR04 clásico de 5 V, " +
      "representado mediante VCC, Trig, Echo y GND en ESP32 DevKit V1. No cubre las variantes de 3,3 V ni el Arduino UNO. " +
      "VCC al riel de 5 V de la placa (VIN, con la placa alimentada por USB), nunca a 3V3: los manuales declaran 5 V DC " +
      "(4,5–5,5 V) y 15 mA de consumo en trabajo (AccuDIY, HC-SR04 Manual, 2011; Cytron, HC-SR04 User's Manual V1.0, 2013). " +
      "Trig es entrada del módulo: el ESP32 lo maneja con una salida digital, pulso en alto de más de 10 µs; el nivel alto aceptado " +
      "es TTL, mayor a 2,4 V (un solo manual: AccuDIY), así que requiere un GPIO con salida digital; GPIO34–39 no son válidos para Trig. " +
      "Echo es salida del módulo: un pulso en alto cuyo ancho es proporcional a la distancia. Ningún manual consultado da su tensión; " +
      "se asume igual a la de alimentación (5 V) como criterio conservador. El GPIO del ESP32 tolera 3,6 V como máximo " +
      "(Espressif, ESP32 Series Datasheet v5.3, Tabla 5-3; ESP-FAQ hardware design), así que Echo NO se conecta directo: " +
      "va por un divisor de 1 kΩ (entre Echo y el GPIO) y 2 kΩ (entre el GPIO y GND), que lo deja en 3,33 V (calculado), " +
      "por encima del mínimo que el ESP32 lee como alto (0,75 × VDD = 2,475 V, Tabla 5-3). " +
      "Tecnia Bot exige el divisor en el proyecto pero no verifica que esté montado ni sus valores (deuda HCSR04-DIVISOR-01). " +
      "Rango declarado: 2–400 cm, resolución 0,3 cm; intervalo entre mediciones mayor a 60 ms (AccuDIY, nota 2). " +
      "Pendiente de medir en una pieza real: la tensión de Echo (HCSR04-ECHO-01), que el módulo dispare con 3,3 V en Trig " +
      "(HCSR04-TRIG-01) y qué hace Echo cuando no vuelve eco (HCSR04-ECO-AUSENTE-01). " +
      "Fuentes: AccuDIY HC-SR04 Manual (sha256 1e6cf815d40d4fb8aa84697c5f4d2392390e2b9ec55f40d55186eea5e6c75690), " +
      "Cytron HC-SR04 User's Manual V1.0 (sha256 450a9f7b5cdaadfb8dce6f1f5b51ebe825c40976fb798afb85cd1d7c9019c510), " +
      "HC-SR04-33 Datasheet alojado por SparkFun, sólo para delimitar la variante excluida (sha256 7048abf099668b896ec4694900db9bf45e3f6ce5db45898e571fc6bce6dfc314), " +
      "Espressif ESP32 Series Datasheet v5.3 (sha256 a7917e6b47528c9dcab06837a49d452e582751335797db879f1cf2d17cd29adf). " +
      "Addendum CK-HCSR04 (2026-12-02, no forma parte del texto aprobado): el manual indica un intervalo estrictamente mayor que 60 ms; " +
      "Component Knowledge declara periodoMinimo = 0,1 s para cumplirlo con margen (nucleo/catalogo-datos.ts::HCSR04). " +
      "Con VCC en el máximo declarado por Cytron (5,5 V) el divisor deja 3,67 V, 0,07 V por encima de los 3,6 V: el dueño lo aceptó " +
      "como límite declarado el 2026-12-02 (Design Gate HC-SR04, P-4), porque la placa alimenta el módulo desde el USB (5 V nominales).",
  }),
  // CK-SERVO: aprobada por Alejandro Palestrini (humano) el 2026-12-03, con el texto literal de abajo. Vale para ESTE par
  // y ESTE modelo, nada más: el micro servo SG90 de 9 g sobre ESP32 DevKit V1. No cubre el UNO ni otros
  // servos. Deudas: SERVO-CORRIENTE-01 (el consumo está en conflicto entre fuentes y no se midió),
  // SERVO-RECORRIDO-01 (el recorrido real no se midió), SERVO-SENAL-01 (ninguna hoja da el umbral de la
  // señal), SERVO-FUENTE-01 (sin hoja formal del fabricante) y SERVO-COPIA-01 (la pieza puede ser una copia).
  Object.freeze({
    tipo: "servo-sg90",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-SERVO, micro servo SG90 en ESP32 DevKit V1, 2026-12-03)",
    evidencia:
      "nucleo/catalogo-datos.ts::SERVO_SG90. Modelo pedagógico aprobado en Tecnia Bot: micro servo SG90 de 9 g, tres cables " +
      "(marrón a GND, rojo a 5 V, naranja señal) y 180° nominales, sobre ESP32 DevKit V1. No cubre el Arduino UNO ni otros servos. " +
      "El fabricante original es TowerPro y advierte que circulan copias: la pieza del aula puede serlo. " +
      "Alimentación: 4,8 a 6 V (TowerPro, página del producto; Kjell & Company, hoja del artículo 87897); va al riel de 5 V de la " +
      "placa (VIN, con la placa alimentada por USB). El consumo está en conflicto entre fuentes: TowerPro responde «0,5 A a 2 A» y " +
      "recomienda fuente externa; Kjell declara menos de 600 mA. No se midió y no hay dato de cuánto entrega VIN. Por decisión del " +
      "dueño se autoriza UN solo servo desde VIN como límite declarado, no como garantía: si la placa se reinicia al moverlo, " +
      "hace falta una fuente de 5 V aparte con el GND unido al de la placa. " +
      "Señal: va de la placa al servo, por una salida digital; el servo no entrega tensión por ese cable (inferido: es una entrada " +
      "de control), así que no lleva adaptación de nivel. El ESP32 entrega en alto al menos 0,8 × VDD = 2,64 V (Espressif, ESP32 " +
      "Series Datasheet v5.3, Tabla 5-3); ninguna hoja consultada dice qué tensión acepta el servo como alto: que obedezca a 3,3 V " +
      "queda por medir. Pulso que se repite cada 20 ms, de 1,0 ms (0°) a 2,0 ms (180°), con 1,5 ms en el centro (Kjell; la hoja sin " +
      "firma «SG90 9 g Micro Servo» da los mismos valores como aproximados). El recorrido real está en conflicto: TowerPro responde " +
      "que sus servos comunes hacen de 0 a 150° salvo indicación; con este rango de pulsos «180°» puede quedar corto, y no se midió.",
  }),
  // U-2: los cuatro pares de abajo los aprobó Alejandro Palestrini (humano) el 2026-12-04, con el
  // texto literal (Design Gate UNO, §3.2). Valen para ESTOS pares y ESTOS modelos sobre el Arduino
  // UNO R3 original, nada más: no cubren el ultrasónico, los DHT ni el servo en el UNO (cada uno
  // es otro corte; el del servo es el par U-5, al final de esta lista). Deudas: UNO-LED-SUMA-01 (el tope de 8 LED se declara y nadie lo cuenta),
  // UNO-SHIELD-01 (un LED directo en la tira de un shield no tiene resistencia), UNO-PLACA-01 (no
  // se probó en una placa real).
  Object.freeze({
    tipo: "led",
    placa: "arduino-uno",
    revisadoPor: "revisión humana de Alejandro Palestrini (U-2, LED con resistencia en Arduino UNO R3, 2026-12-04)",
    evidencia:
      "nucleo/catalogo-datos.ts::LED. Modelo aprobado: LED suelto de 5 mm con una resistencia de 220 Ω en serie, entre un pin digital y GND. " +
      "A 5 V la corriente es de unos 14 mA con un LED rojo (1,9 V típicos), 13 mA con uno verde y 8 mA con uno azul (calculado; Kingbright " +
      "WP7113ID, WP7113SGC y WP7113QBC/D como piezas representativas: el LED del kit no está identificado). Queda por debajo de los 20 mA " +
      "que el pin garantiza y de los 40 mA de máximo absoluto (Microchip DS40002061B, §29.1 y Tabla 30-1). " +
      "Sin la resistencia el pin no limita la corriente: no se conecta nunca un LED directo. " +
      "Límite declarado: no más de 8 LED encendidos a la vez (unos 113 mA con LED rojos, calculado), para no acercarse a los 150 mA por grupo de pines " +
      "ni a los 200 mA del chip. Tecnia Bot no cuenta los LED ni lo impide (deuda UNO-LED-SUMA-01). " +
      "No cubre un LED enchufado directo en una tira G/V/S de un shield: ahí no hay resistencia (deuda UNO-SHIELD-01).",
  }),
  Object.freeze({
    tipo: "resistencia",
    placa: "arduino-uno",
    revisadoPor: "revisión humana de Alejandro Palestrini (U-2, 2026-12-04)",
    evidencia:
      "nucleo/catalogo-datos.ts::RESISTENCIA (puente sin polaridad). En el UNO disipa unos 44 mW en serie con un LED (calculado, 220 Ω a 14 mA); " +
      "la potencia nominal de las resistencias del kit no tiene fuente.",
  }),
  Object.freeze({
    tipo: "pulsador",
    placa: "arduino-uno",
    revisadoPor: "revisión humana de Alejandro Palestrini (U-2, pulsador en Arduino UNO R3, 2026-12-04)",
    evidencia:
      "nucleo/catalogo-datos.ts::PULSADOR. Modelo aprobado: pulsador mecánico de contacto seco; una pata a un pin digital con pull-up interno " +
      "(20 a 50 kΩ, Microchip DS40002061B, Tabla 30-1) y la otra a GND, sin resistencia externa. Suelto → el pin queda en alto; apretado → en bajo. " +
      "Corriente por el contacto: 0,10 a 0,25 mA (calculado). Todos los pines del UNO tienen pull-up interno. " +
      "D0 y D1 (puerto serie del USB) y D13 (LED de la placa: en placas sin seguidor el pull-up no alcanza a levantar el pin; Arduino, Digital Pins) " +
      "quedan fuera del reparto automático; si se eligen a mano, Tecnia Bot avisa y no lo impide. " +
      "No cubre un módulo pulsador de tres patas con resistencia propia: es otra pieza y puede dar la lógica al revés.",
  }),
  Object.freeze({
    tipo: "interruptor",
    placa: "arduino-uno",
    revisadoPor: "revisión humana de Alejandro Palestrini (U-2, interruptor en Arduino UNO R3, 2026-12-04)",
    evidencia:
      "nucleo/catalogo-datos.ts::INTERRUPTOR. Modelo aprobado: interruptor mecánico pasivo de estado mantenido, contacto seco; senal a un pin digital " +
      "con pull-up interno (20 a 50 kΩ, Microchip DS40002061B, Tabla 30-1) y gnd a GND; abierto → pin en ALTO, cerrado → pin a GND; " +
      "estadoBooleano verdadero = contacto cerrado. Corriente de contacto 0,10 a 0,25 mA (calculada). " +
      "D0, D1 y D13 quedan fuera del reparto automático; si se eligen a mano, Tecnia Bot avisa y no lo impide. " +
      "No vale para un módulo con alimentación propia o salida activa.",
  }),
  // U-5: aprobada por Alejandro Palestrini (humano) el 2026-12-04, con el texto literal de abajo.
  // Vale para ESTE par y ESTE modelo, nada más: el micro servo SG90 de 9 g sobre el Arduino UNO R3.
  // No cubre otros servos ni un segundo servo. El borrador (informe 02 del Design Gate UNO, §D.2)
  // traía dos frases que no entraron así: la del modo de generar la señal estaba «a definir» y
  // quedó cerrada con la decisión del dueño (temporizador de 16 bits, sin librería, sólo D9 o D10:
  // corte U-5a, `nucleo/placas.ts` y `codegen/escrituras.ts`); la de «no se asigna a D0, D1 ni D13»
  // no figura en el texto firmado. `tests/uno-servo-revision.test.mjs` ata lo que el texto dice del
  // sistema a lo que el sistema hace (un solo servo, el pin 5V, D9 y D10, sin librería).
  // Deudas: SERVO-CORRIENTE-01 (el consumo no se midió y el fusible del USB sostiene 0,5 A),
  // SERVO-RECORRIDO-01 (el recorrido real no se midió), UNO-SERVO-SENAL-01 (la señal no se midió
  // con instrumento), UNO-PWM-TIMER1-01 (`analogWrite` en D9 y D10 con el servo en marcha) y
  // UNO-PLACA-01 (no se probó en una placa real).
  Object.freeze({
    tipo: "servo-sg90",
    placa: "arduino-uno",
    revisadoPor: "revisión humana de Alejandro Palestrini (U-5, micro servo SG90 en Arduino UNO R3, 2026-12-04)",
    evidencia:
      "nucleo/catalogo-datos.ts::SERVO_SG90. Modelo pedagógico: micro servo SG90 de 9 g, tres cables (marrón a GND, rojo a 5 V, naranja señal), " +
      "sobre Arduino UNO R3. La pieza del aula puede ser una copia. " +
      "Alimentación: 4,8 a 6 V (TowerPro; Kjell & Company, artículo 87897); va al pin 5V. " +
      "El consumo está en conflicto entre fuentes («0,5 A a 2 A» según TowerPro; menos de 600 mA según Kjell) y no se midió. " +
      "Con la placa por USB, el riel pasa por un fusible que sostiene 0,5 A a 23 °C y 0,44 A a 40 °C (esquemático UNO-TH_Rev3e, F1; " +
      "Bourns, MF-MSMF Series): no está demostrado que alcance. " +
      "Arduino indica que uno o dos servos pueden ir al pin 5V y que más piden fuente aparte con el GND unido (librería Servo, documentación). " +
      "Por decisión del dueño se autoriza UN solo servo desde el pin 5V como límite declarado, no como garantía: si la placa se reinicia " +
      "o se comporta raro al moverlo, hace falta una fuente de 5 V aparte con el GND unido al de la placa. " +
      "Señal: sale de un pin digital, que entrega al menos 4,2 V en alto (Microchip DS40002061B, Tabla 30-1); ninguna hoja dice qué tensión " +
      "acepta el servo. Pulso que se repite cada 20 ms, de 1,0 ms a 2,0 ms (Kjell). " +
      "El PWM de analogWrite (490 o 980 Hz) no sirve para generarlo: se genera con el temporizador de 16 bits de la placa, sin librería, " +
      "y por eso sólo en D9 o D10. " +
      "El recorrido real sigue en conflicto y sin medir (SERVO-RECORRIDO-01). " +
      "No se probó con un servo ni con una placa reales.",
  }),
  // CK-FAMILIA-A: los cuatro pares de abajo los firmó Alejandro Palestrini (humano) el 2026-12-04
  // («sí, firmo las cuatro con las cuatro recomendaciones»), sobre REVISION-FAMILIA-A-ESP32.md
  // (catalogo-30/revisiones, sha256 7fb422cc…6e5b): el texto base de §2 (`BASE_FAMILIA_A`, arriba)
  // y la fila de cada pieza de la tabla de §3, literales. La fila va en prosa: cada columna es
  // «<encabezado>: <celda>.»; no cambia ningún dato ni ninguna marca de fuente (EXTRAÍDO, CALCULADO,
  // INFERIDO, NO ENCONTRADO); sólo se sacaron las marcas de Markdown (negritas y comillas de código).
  // Valen para ESTOS pares sobre ESP32 DevKit V1, nada más: no cubren el UNO ni módulos con plaquita.
  // Decisiones de §6 que el dueño tomó con la firma (las cuatro recomendaciones): (1) la boya se
  // firma con la ficha de Seeed que publica su distribuidor oficial Core (deuda A4-FUENTE-01);
  // (2) GPIO0 queda BLOQUEADO para terminales con pull-up interno (alcanza al pulsador y al
  // interruptor ya firmados; hecho: restricción `arranqueEnBajoSinPrograma` de GPIO0 en
  // `nucleo/placas.ts` y motivo PIN_ARRANQUE_CON_CONTACTO en `nucleo/catalogo.ts`, que cierra
  // FAMA-GPIO0-01; la base lleva la frase corregida que el dueño firmó); (3) el final de carrera de
  // tres terminales vale cableando C y NO; (4) el rebote se acepta sin filtro. Deudas de la familia:
  // FAMA-CARGA-MINIMA-01, FAMA-REBOTE-01, y las propias de cada fila. Nada se probó en una placa:
  // la prueba de la familia es el SW-520D en GPIO18 con el LED en GPIO4 (§5 del documento).
  // `tests/familia-a-revision.test.mjs` fija el sha256 de cada texto y sus fragmentos clave.
  Object.freeze({
    tipo: "sensor-inclinacion",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-A, Inclinación SW-520D en ESP32 DevKit V1, 2026-12-04)",
    evidencia:
      BASE_FAMILIA_A +
      " Fila A1, Inclinación SW-520D. " +
      "Modelo exacto aprobado y qué no cubre: Interruptor de bolita SW-520D suelto, dos patas, cuerpo cilíndrico metálico (hoja de referencia: XKB SW-520DS-AB12G). " +
      "No cubre el módulo KY-020/Educabot con plaquita ni el SW-420 de vibración (módulos, familia B). " +
      "Alimentación: ninguna. " +
      "Tensión que entrega la señal: no entrega. " +
      "Lo que admite el contacto (contra 3,3 V / 73 µA): < 12 V, < 20 mA — EXTRAÍDO (XKB). Otros valores, sólo vistos en el buscador y no descargados: " +
      "12 V / 0,1 A, 20 V / 0,3 A, 20 V / 30 mA. Cualquiera está muy por encima — CALCULADO. " +
      "Nivel activo (qué cierra el contacto): Cerrado (verdadero) cuando la punta de la pata dorada queda más de 10° por debajo de la horizontal; " +
      "abierto si se inclina más de 10° hacia la tapa; de costado cambia a 45° — EXTRAÍDO (XKB). Depende de cómo se monte: el alumno tiene que saber hacia dónde la inclina. " +
      "Pines no válidos de más: ninguno además de la base. " +
      "Tiempos: «Conduction time: 2 ms» — EXTRAÍDO (XKB; la hoja no define qué mide). Mientras la bolita rueda, el contacto abre y cierra varias veces — INFERIDO. " +
      "Rango: no aplica (dos estados). " +
      "Límite por proyecto: ninguno. " +
      "Riesgo físico (no eléctrico): ninguno. " +
      "Deudas propias: A1-ORIENTACION-01 (que la pieza del aula cierre hacia la pata dorada, como dice XKB); " +
      "A1-FABRICANTE-01 (la hoja es de XKB; el SW-520D del aula puede ser de otro fabricante). " +
      "Fuentes (archivo, sha256): lcsc-sw520d-a.pdf 46a64c1b458ecb427a41ad9fd0ed54ef6539a4e0f2fba8a4e1c529e8b902101d; " +
      "para comparar, lcsc-sw520d-b.pdf 693dacb48ba13c51c057c8408bd8175528d28830f37ff4a1fb26cc871306511c. " +
      "Veredicto de la fila: FIRMABLE.",
  }),
  Object.freeze({
    tipo: "final-de-carrera",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-A, Final de carrera en ESP32 DevKit V1, 2026-12-04)",
    evidencia:
      BASE_FAMILIA_A +
      " Fila A2, Final de carrera. " +
      "Modelo exacto aprobado y qué no cubre: Microinterruptor de palanca de dos terminales, normalmente abierto (Adafruit 818). " +
      "Cubre también el de tres terminales (C, NO, NC; referencia SparkFun COM-13014) sólo cableando C y NO; la NC queda libre. No cubre finales de carrera industriales. " +
      "Alimentación: ninguna. " +
      "Tensión que entrega la señal: no entrega. " +
      "Lo que admite el contacto (contra 3,3 V / 73 µA): 30 V DC / 250 mA recomendados, «no tenemos especificación detallada» — EXTRAÍDO (Adafruit 818). " +
      "El de tres terminales: 250 V AC / 6 A, contacto ≤ 0,02 Ω — EXTRAÍDO (SparkFun 13014). " +
      "Nivel activo (qué cierra el contacto): Cerrado (verdadero) mientras la palanca está apretada; momentáneo, vuelve solo — EXTRAÍDO (Adafruit 818). " +
      "Si se cablea la NC en vez de la NO, la lógica queda al revés (verdadero = suelto); no daña nada — INFERIDO. " +
      "Pines no válidos de más: ninguno además de la base. " +
      "Tiempos: Rebote: NO ENCONTRADO. " +
      "Rango: no aplica. " +
      "Límite por proyecto: ninguno. " +
      "Riesgo físico (no eléctrico): suele ir junto a algo que se mueve. " +
      "Deudas propias: A2-NO-NC-01 (el docente tiene que identificar la NO; la serigrafía no se verificó en una pieza). " +
      "A2-CARGA-MINIMA-01 (contacto de 6 A trabajando con 73 µA; ver FAMA-CARGA-MINIMA-01). " +
      "Fuentes (archivo, sha256): adafruit-product-818.html 133359643651ddff46b4449f318ea119b1c1be466bbad0e6aef94840a623a235; " +
      "sparkfun-microswitch-13014.html 0e80c3e6a2e227efc2ba48ba899d63afb202f35e711365eface3ff28210dfda1. " +
      "Veredicto de la fila: FIRMABLE (la de dos terminales sin condición; la de tres, con la condición C + NO).",
  }),
  Object.freeze({
    tipo: "reed",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-A, Reed switch en ESP32 DevKit V1, 2026-12-04)",
    evidencia:
      BASE_FAMILIA_A +
      " Fila A3, Reed switch. " +
      "Modelo exacto aprobado y qué no cubre: Ampolla de vidrio de dos patas, normalmente abierta (Hamlin MDSR-4, la que vende SparkFun COM-08642). " +
      "No cubre sensores magnéticos con plaquita, los de efecto Hall (familia B) ni reeds normalmente cerrados o inversores. " +
      "Alimentación: ninguna. " +
      "Tensión que entrega la señal: no entrega. " +
      "Lo que admite el contacto (contra 3,3 V / 73 µA): 10 W; conmuta hasta 200 V DC y 0,5 A; conduce 1,2 A; contacto ≤ 0,10 Ω — EXTRAÍDO (Hamlin MDSR-4). " +
      "Nivel activo (qué cierra el contacto): Cerrado (verdadero) con un imán cerca; abierto sin imán — EXTRAÍDO (SparkFun 8642; Hamlin «contact form A»). " +
      "Pines no válidos de más: ninguno además de la base. " +
      "Tiempos: Cierra en 0,6 ms máx., abre en 0,2 ms máx. — EXTRAÍDO (Hamlin). " +
      "Rango: A qué distancia del imán cierra: NO ENCONTRADO (la hoja da 12-23 amperevueltas con bobina de prueba, no centímetros). " +
      "Límite por proyecto: ninguno. " +
      "Riesgo físico (no eléctrico): vidrio frágil: hay que manejarlo con cuidado porque se rompe más fácil — EXTRAÍDO (SparkFun 8642). " +
      "Doblar las patas pegado al vidrio puede rajarlo — INFERIDO. " +
      "Deudas propias: A3-DISTANCIA-01 (a cuántos cm cierra con el imán del aula). " +
      "Fuentes (archivo, sha256): sparkfun-mdsr-4.pdf 918efe373847df8967cd18f01ded9471973e754708cde1cabd0b6c25bba7a6ae; " +
      "sparkfun-reed-8642.html 58f7ecfdf45813386516a3337b1c6f490641db1be8fa6256842e45f580b6a53e. " +
      "Veredicto de la fila: FIRMABLE.",
  }),
  Object.freeze({
    tipo: "boya",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-A, Boya (interruptor de nivel) en ESP32 DevKit V1, 2026-12-04)",
    evidencia:
      BASE_FAMILIA_A +
      " Fila A4, Boya (interruptor de nivel). " +
      "Modelo exacto aprobado y qué no cubre: Boya de dos cables con reed adentro y un imán en el flotador (Seeed Studio 311120001 «Water level switch»). " +
      "Es un contacto seco de verdad: el flotador sube o baja con el líquido y su imán cierra el reed — EXTRAÍDO. " +
      "No cubre boyas con electrónica, sensores por electrodos ni boyas que manejan una bomba directo. " +
      "Alimentación: ninguna. " +
      "Tensión que entrega la señal: no entrega. " +
      "Lo que admite el contacto (contra 3,3 V / 73 µA): 10 W; conmuta hasta 100 V DC y 0,5 A; ruptura 250 V DC; contacto ≤ 0,4 Ω; cable 40 cm — " +
      "EXTRAÍDO (Seeed, ficha publicada por Core). El reed de adentro aguanta 100 V DC: 30 veces la tensión del pull-up — CALCULADO. " +
      "Nivel activo (qué cierra el contacto): Cerrado (verdadero) cuando el flotador llega a la altura del reed; abierto cuando se aleja — EXTRAÍDO (Seeed). " +
      "Qué nivel de agua es «cerrado» según cómo se monte: NO ENCONTRADO; que dar vuelta el flotador invierte la lógica es pista de foros, no fuente. " +
      "Pines no válidos de más: ninguno además de la base. " +
      "Tiempos: NO ENCONTRADO. " +
      "Rango: no aplica. " +
      "Límite por proyecto: ninguno. " +
      "Riesgo físico (no eléctrico): agua: la boya está sellada, pero el ESP32, la protoboard y los empalmes no — INFERIDO; " +
      "el cable de 40 cm obliga a que la placa quede cerca del recipiente. " +
      "Deudas propias: A4-FUENTE-01 (ficha del distribuidor oficial; la página de Seeed no la encontré). " +
      "A4-MONTAJE-01 (qué nivel da «cerrado» según cómo se monte). " +
      "Fuentes (archivo, sha256): core-seeed-water-level-switch.md 4ef48463901e5543e82bf841e9affb7d619808ac61f92315a7a2921f2bdf0078. " +
      "Veredicto de la fila: FIRMABLE CON CONDICIÓN: sólo si el dueño acepta la ficha del distribuidor oficial como fuente del fabricante (decisión 1). " +
      "Si no, NO FIRMABLE por falta de hoja del fabricante.",
  }),
  // CK-FAMILIA-C (llave con transistor): los tres pares de abajo los firmó Alejandro Palestrini
  // (humano) el 2026-12-05 («sí, firmo la base de la llave y las tres filas: buzzer, transistor y
  // diodo»), sobre FIRMA-FAMILIA-C-ESP32-BUZZER.md (catalogo-30/revisiones, sha256 7ca989c4…206e):
  // el texto base de §1 (`BASE_FAMILIA_C_LLAVE`, arriba) y las filas C3, C5 y C6 de §2, literales
  // (ya venían en prosa; no cambia ningún dato ni ninguna marca de fuente). Valen para ESTOS pares
  // sobre ESP32 DevKit V1, nada más: no cubren el UNO, el relé ni el ventilador. El transistor y el
  // diodo tienen fila propia porque el generador exige que TODA pieza del proyecto esté revisada en
  // la placa (`codegen/programa.ts`, admisión eléctrica); la resistencia de 330 Ω de la base usa el
  // par `resistencia`/ESP32 del Decision Freeze (arriba). Condiciones de la firma: C3, buzzer del aula
  // de 5 V y ≤ 30 mA, y VIN ≥ 4,3 V medido en la prueba; C5, el transistor del aula identificado
  // (PN2222A u orden E-B-C) antes de armar; C6, mirar la raya antes de enchufar. Nada se probó en una
  // placa: la prueba es el buzzer en GPIO25 sobre el montaje de la familia A.
  // `tests/familia-c-revision.test.mjs` fija el sha256 de cada texto y sus fragmentos clave.
  Object.freeze({
    tipo: "buzzer-activo-5v",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Buzzer activo suelto en ESP32 DevKit V1, 2026-12-05)",
    evidencia:
      BASE_FAMILIA_C_LLAVE +
      " Fila C3, Buzzer activo suelto. " +
      "Modelo exacto aprobado y qué no cubre: Buzzer magnético con oscilador interno de 5 V, dos patas con polaridad, Ø12 × 9,5 mm (hoja de referencia: " +
      "Same Sky CMI-1295IC-0585T; su gemelo CMI-1295-0585T da lo mismo en corriente). No cubre el buzzer pasivo (sin oscilador: es la familia F3), " +
      "el de 3 V, ni el módulo KY-012 ni ninguno con plaquita. " +
      "Alimentación: VIN (5 V) → pata + del buzzer; pata − al colector. " +
      "Corriente que toma de VIN: 30 mA máx. a 5 V — EXTRAÍDO (Same Sky). " +
      "Tensión que admite la pieza (contra VIN menos la llave): funciona de 4 a 7 V — EXTRAÍDO. Con VIN = 5 V y el PN2222A saturado (≤ 0,3 V a 150 mA, " +
      "EXTRAÍDO) le quedan ≥ 4,7 V — CALCULADO. Si VIN real baja de ~4,3 V queda por debajo del mínimo: FAMC-VIN-01. " +
      "Nivel activo: encender = ALTO (suena); apagar = BAJO. " +
      "Pines no válidos de más: ninguno además de la base. " +
      "Tiempos: tono fijo de 2,3 a 2,5 kHz (EXTRAÍDO); arranque del sonido: NO ENCONTRADO. " +
      "Rango: no aplica (dos estados, un solo tono). " +
      "Límite por proyecto: uno (INFERIDO: no hay presupuesto de corriente en VIN). " +
      "Diodo: obligatorio, por decisión del dueño (tanda 2, 2026-12-04: el buzzer magnético también lleva diodo): un 1N4007 con el ánodo en la pata − " +
      "del buzzer (la que va al colector) y el cátodo (raya) en VIN. La hoja no lo pide (NO ENCONTRADO); el oscilador interno maneja su propia bobina y " +
      "la llave sólo le da continua — INFERIDO; si al cortar la llave aparece un pico que haga falta recortar, nadie lo midió: deuda C3-DIODO-01. " +
      "Riesgo físico (no eléctrico): ruido: 85 dB a 10 cm (EXTRAÍDO); cerca del oído, molesta. " +
      "Deudas propias: C3-FABRICANTE-01 (el buzzer del aula no tiene hoja; se aprueba sólo si su rótulo dice 5 V y su consumo medido es ≤ 30 mA); " +
      "C3-DIODO-01 (mirar el colector al cortar). " +
      "Fuentes (archivo, sha256): samesky-cmi-1295ic-0585t.pdf 298d5cc0f6436efa742d690007a681ab209457ffd50fe41cae8a7bc7d276910f; " +
      "samesky-cmi-1295-0585t.pdf 6350d4f977bac8439a1f340cdd1cea9db66953624a4d86b6ee55c46796e59bd0. " +
      "Veredicto de la fila: FIRMABLE CON CONDICIÓN: que el buzzer del aula sea de 5 V con consumo ≤ 30 mA (rótulo o medición) y que la prueba en placa " +
      "mida VIN ≥ 4,3 V. Directo al pin: NO FIRMABLE.",
  }),
  Object.freeze({
    tipo: "transistor-pn2222a",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Transistor NPN PN2222A en ESP32 DevKit V1, 2026-12-05)",
    evidencia:
      BASE_FAMILIA_C_LLAVE +
      " Fila C5, Transistor NPN PN2222A (pieza de la llave). " +
      "Modelo exacto aprobado y qué no cubre: Transistor NPN PN2222A de onsemi, cápsula TO-92, patas E-B-C mirando la cara plana — EXTRAÍDO " +
      "(onsemi, «TO-92 EBC»). Vale sólo como llave de una pieza de esta familia: base a la resistencia de 330 Ω, colector a la pata de la pieza, emisor " +
      "a GND. No cubre el BC547 (100 mA máx., patas C-B-E — EXTRAÍDO, onsemi), otros transistores vendidos como «2N2222A» en TO-92 con otro orden de " +
      "patas — INFERIDO (no se bajaron otras hojas), ni un transistor usado para otra cosa que la llave. " +
      "Alimentación: ninguna propia; el emisor va a GND y por el colector pasa la corriente de la pieza que maneja. " +
      "Corriente que toma de VIN: la de la pieza que maneja, que está en su fila (buzzer: 30 mA máx.), contra 1,0 A máx. de colector — EXTRAÍDO " +
      "(onsemi): el 3 % — CALCULADO. Por la base entran ≈ 7,6 mA nominales y ≈ 4,4 mA en el peor caso (texto base). " +
      "Tensión que admite la pieza (contra VIN menos la llave): 40 V entre colector y emisor — EXTRAÍDO; cortado ve VIN (≈ 5 V) — INFERIDO, más el pico " +
      "al cortar, que recorta el diodo de la fila C6. Saturado: ≤ 0,3 V entre colector y emisor a 150 mA — EXTRAÍDO; ganancia mínima de 35 a 0,1 mA " +
      "— EXTRAÍDO. " +
      "Nivel activo: conduce con el pin en ALTO (a través de la resistencia de base); corta con el pin en BAJO. " +
      "Pines no válidos de más: ninguna pata va a un pin: la base llega al pin a través de la resistencia, y los pines vedados para la base son los del " +
      "texto base. " +
      "Tiempos: conmuta mucho más rápido que la pieza (texto base). " +
      "Rango: no aplica. " +
      "Límite por proyecto: ninguno propio; cada pieza lleva su propio transistor. " +
      "Diodo: no aplica (lo lleva la pieza; fila C6). " +
      "Riesgo físico (no eléctrico): ninguno además del orden de patas: un transistor con otro orden, pinchado como si fuera E-B-C, invierte colector y " +
      "emisor. " +
      "Deudas propias: FAMC-SATURACION-01 (de la base); C5-PATAS-01 (orden de patas del transistor del aula: leer lo impreso y buscar la base con el " +
      "multímetro en modo diodo antes de armar); LLAVE-MESA-01 (nadie ve cómo está pinchado en la protoboard). " +
      "Fuentes (archivo, sha256): pn2222a-onsemi.pdf f1eda8482f5f227f5c80c8ba750ae28ff2159139e268158bd656bc8f0db0a6d2; para comparar, bc547-onsemi.pdf " +
      "3c9cb390e5daadfaca42bf6fb73a30e2b7ee94f68ed70444f19bc029e4ce0eb7. " +
      "Veredicto de la fila: FIRMABLE CON CONDICIÓN: que el transistor del aula sea un PN2222A, o que se confirme su orden de patas antes de armar " +
      "(C5-PATAS-01). La hoja es del fabricante.",
  }),
  Object.freeze({
    tipo: "diodo-1n4007",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Diodo 1N4007 en ESP32 DevKit V1, 2026-12-05)",
    evidencia:
      BASE_FAMILIA_C_LLAVE +
      " Fila C6, Diodo 1N4007 (pieza de la llave). " +
      "Modelo exacto aprobado y qué no cubre: Diodo rectificador 1N4007 de onsemi (serie 1N4001–1N4007), axial, dos patas; la raya marca el cátodo. " +
      "Vale sólo como diodo de rueda libre de una pieza de esta familia: en paralelo con la pieza, ánodo a la pata de la pieza que va al colector y " +
      "cátodo (raya) a VIN (5 V). No cubre otros diodos (1N4148, Schottky, zener), ni LEDs, ni el 1N4007 usado para otra cosa. " +
      "Alimentación: el cátodo va a VIN (5 V); el ánodo, a la pata de la pieza. " +
      "Corriente que toma de VIN: ninguna; con la llave conduciendo o cortada queda en inverso — INFERIDO. Al cortar la llave hace circular por un " +
      "instante la corriente que traía la pieza (buzzer: 30 mA máx., fila C3) contra 1 A — EXTRAÍDO (onsemi; EF-relé §6.4). " +
      "Tensión que admite la pieza (contra VIN menos la llave): 1000 V en inverso — EXTRAÍDO (onsemi; EF-relé §6.4); en el circuito ve en inverso como " +
      "mucho VIN (≈ 5 V) — INFERIDO. " +
      "Nivel activo: no aplica. " +
      "Pines no válidos de más: ninguna pata va a un pin. " +
      "Tiempos: no aplica. " +
      "Rango: no aplica. " +
      "Límite por proyecto: ninguno propio; cada pieza lleva su propio diodo. " +
      "Diodo: no aplica (esta fila es el diodo). " +
      "Riesgo físico (no eléctrico): ninguno propio. El error que importa es de la mesa: pinchado al revés (la raya del lado del colector), cada vez que " +
      "la llave conduce pone 5 V contra GND a través del diodo y el transistor (EF-relé §6.7); cuánta corriente pasa: NO ENCONTRADO. " +
      "Deudas propias: C6-DIODO-MESA-01 (nadie ve si el diodo se pinchó al revés en la protoboard; igual que RELE-DIODO-MESA-01). " +
      "Fuentes (archivo, sha256): 1n4007-onsemi.pdf 403a8acc154cb3da70fcfd9724e918ab99ecc6f635cdb03560391b505711d141. " +
      "Veredicto de la fila: FIRMABLE. La hoja es del fabricante.",
  }),
  // CK-FAMILIA-C, fila C7 (ventilador de 5 V suelto): la firmó Alejandro Palestrini (humano) el
  // 2026-12-05 («sí al merge del LED con CI verde, sí al texto, y firmo la analógica y el
  // ventilador»), sobre FIRMA-FAMILIA-C-ESP32-VENTILADOR.md (catalogo-30/revisiones, sha256
  // 193a14dc…e734, verificado contra DECISIONES-HUMANAS-2026-12-04.md antes de escribir): sólo la
  // fila de §a, literal. El texto base es el que ya estaba firmado (`BASE_FAMILIA_C_LLAVE`, sin
  // cambios). Firmó también, en la misma frase, el tope de 110 mA en marcha y la prueba de rotor
  // trabado (lápiz, 5 s como máximo) en la sesión. Vale para ESTE par sobre ESP32 DevKit V1, nada
  // más. El tope de 110 mA vive acá, en el texto: el catálogo no tiene dónde declarar una corriente
  // y Tecnia Bot no suma corrientes. Condiciones de la firma: ventilador del aula de 5 V, de dos
  // cables y ≤ 110 mA en marcha (rótulo o medición); en la prueba, con el ventilador girando,
  // VIN ≥ 4,3 V y colector-emisor ≤ 0,8 V, y que arranque sin reiniciar la placa. Nada se probó en
  // una placa: la prueba es el ventilador en GPIO26 sobre el montaje de la familia A.
  // `tests/familia-c-revision.test.mjs` fija el sha256 del texto y sus fragmentos clave.
  Object.freeze({
    tipo: "ventilador-5v",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-C, Ventilador de 5 V en ESP32 DevKit V1, 2026-12-05)",
    evidencia:
      BASE_FAMILIA_C_LLAVE +
      " Fila C7, Ventilador de 5 V suelto. Modelo exacto aprobado y qué no cubre: Ventilador axial de 5 V, 40 × 40 × 10 mm, motor de continua sin " +
      "escobillas de 4 polos, dos cables (rojo +, negro −), con protección de rotor trabado y rearranque automático (hoja de referencia: Same Sky " +
      "CFM-4010V-058-206, versión sin señales). Vale sólo para prender y apagar: la hoja prohíbe variar la velocidad cortando la alimentación o la " +
      "masa con PWM — EXTRAÍDO; con la llave sólo se escribe ALTO o BAJO (texto base). No cubre ventiladores que tomen más de 110 mA en marcha (por " +
      "ejemplo el Same Sky CFM-4010-03, de 0,24 A máx., ni un «cooler» rotulado 0,2 A), los de 12 V, los de 3 o 4 cables usados con su señal de " +
      "velocidad o de PWM, los motores de continua con escobillas (motorreductores, motores sueltos) ni el ventilador en módulo con plaquita. " +
      "Alimentación: VIN (5 V) → cable rojo (+) del ventilador; cable negro (−) al colector. Corriente que toma de VIN: 109 mA máx. en marcha (a 5 " +
      "V, 25 °C, después de 10 minutos) y 0,55 W máx. — EXTRAÍDO (Same Sky); contra 1,0 A del PN2222A: el 11 % — CALCULADO. Al arrancar y con el " +
      "rotor trabado: NO ENCONTRADO (la hoja describe el corte por rotor trabado sin dar corriente ni tiempos); se mide en la prueba " +
      "(C7-ARRANQUE-01). Por el puerto USB 2.0: el de alta potencia da 500 mA una vez configurado el dispositivo; sin configurar, o en un puerto de " +
      "baja potencia, 100 mA — EXTRAÍDO (USB-IF). El ventilador solo usa el 22 % de 500 mA y pasa los 100 mA — CALCULADO; lo que consume la placa: " +
      "NO ENCONTRADO. Tensión que admite la pieza (contra VIN menos la llave): funciona de 3,5 a 6 V y arranca con 3,5 V (columna típica) — " +
      "EXTRAÍDO. Le llega VIN menos lo que cae en el transistor. A 109 mA la llave NO garantiza los 0,3 V de saturación: la hoja los da con base = " +
      "colector/10 (150 mA con 15 mA de base) — EXTRAÍDO, y acá la relación colector/base es 14 con 7,6 mA y 25 con 4,4 mA — CALCULADO. Ganancia " +
      "mínima de la hoja cerca de esa corriente: 50 (150 mA, 1 V entre colector y emisor) y 40 (500 mA, 10 V) — EXTRAÍDO; con 4,4 mA de base la " +
      "llave sostiene al menos 176 mA — CALCULADO; que entre colector y emisor queden ≤ 1 V a 109 mA es INFERIDO de la ganancia de 50 a 150 mA. Con " +
      "≤ 1 V hace falta VIN ≥ 4,5 V; con la caída medida ≤ 0,8 V alcanza VIN ≥ 4,3 V, el mismo piso de la fila C3 — CALCULADO. El transistor disipa " +
      "≤ 1 V × 0,109 A ≈ 0,11 W contra 625 mW — CALCULADO. Cuánto da VIN por USB: el puerto de alta potencia da de 4,75 a 5,25 V (hasta 5,50 V por " +
      "una enmienda) y uno de baja potencia desde 4,40 V; el cable puede perder hasta 125 mV en el + y otros 125 mV en GND — EXTRAÍDO (USB-IF); lo " +
      "que cae en el diodo o fusible de la placa entre el USB y VIN: NO ENCONTRADO (FAMC-VIN-01). Nivel activo: encender = ALTO (gira); apagar = " +
      "BAJO (se detiene). Pines no válidos de más: ninguno además de la base. Tiempos: cuánto tarda en llegar a régimen y en detenerse: NO " +
      "ENCONTRADO; las 5800 RPM son a régimen, después de 10 minutos — EXTRAÍDO. Rango: no aplica (dos estados; sin control de velocidad). Límite " +
      "por proyecto: uno (INFERIDO: no hay presupuesto de corriente en VIN). Diodo: obligatorio, por decisión del dueño (tanda 2, 2026-12-04: «el " +
      "ventilador, obligatorio»): un 1N4007 con el ánodo en el cable negro (−, el que va al colector) y el cátodo (raya) en VIN. La hoja no lo pide " +
      "ni lo prohíbe (NO ENCONTRADO); el ventilador trae su propio circuito de manejo (motor sin escobillas — EXTRAÍDO) y qué pico aparece en el " +
      "colector al cortar: NO ENCONTRADO (C7-DIODO-01). Al cortar, el diodo lleva como mucho los 109 mA que traía el ventilador: el 11 % de su 1 A " +
      "— CALCULADO. Riesgo físico (no eléctrico): la hélice gira a 5800 RPM (EXTRAÍDO): dedos, pelo y cables lejos; se apoya o se fija con la " +
      "hélice libre. Polaridad: la hoja no declara protección contra conexión invertida y advierte que invertirla puede dar humo, fuego o la rotura " +
      "— EXTRAÍDO; en el proyecto el + va a VIN por dato, pero en la protoboard nadie lo ve (C7-POLARIDAD-MESA-01). Deudas propias: " +
      "C7-FABRICANTE-01 (el ventilador del aula no tiene hoja: se aprueba sólo si su rótulo dice 5 V, tiene dos cables y su consumo medido en " +
      "marcha es ≤ 110 mA); C7-ARRANQUE-01 (corriente o caída de VIN al arrancar, y con el rotor trabado); C7-SATURACION-01 (colector-emisor con el " +
      "ventilador girando ≤ 0,8 V); C7-DIODO-01 (mirar el colector al cortar); C7-POLARIDAD-MESA-01 (cable rojo a VIN en la protoboard). Fuentes " +
      "(archivo, sha256): samesky-cfm-40v.pdf d100b1a1f0529d2ba9135418d2e61cadab8aadca74d977f0e263030d1adb4dee; pn2222a-onsemi.pdf " +
      "f1eda8482f5f227f5c80c8ba750ae28ff2159139e268158bd656bc8f0db0a6d2; usbif-usb_20.pdf " +
      "d39698a33486c399124af92bd02e4f978fd9a836b5cf4e52e6e4633eb1d89f61; usbif-ecn-vbus-max-limit.pdf " +
      "9ea1f49b46f295e71e175d950ffaebd9edfd82f831787c40e74c2486d7773767; para comparar, samesky-cfm-40.pdf " +
      "65e6f95daa4e84d1ac7a13a236983f4831800a3709e935e03f3772a6f5fdcaa5. Veredicto de la fila: FIRMABLE CON CONDICIÓN: que el ventilador del aula " +
      "sea de 5 V, de dos cables y tome ≤ 110 mA en marcha (rótulo o medición), y que la prueba en placa mida, con el ventilador girando, VIN ≥ 4,3 " +
      "V y colector-emisor ≤ 0,8 V, y que arranque sin reiniciar la placa. Directo al pin: NO FIRMABLE.",
  }),
  // CK-FAMILIA-D: los dos pares de abajo los firmó Alejandro Palestrini (humano) el 2026-12-05 («sí al
  // merge del LED con CI verde, sí al texto, y firmo la analógica y el ventilador»), sobre
  // FIRMA-FAMILIA-D-ESP32.md (catalogo-30/revisiones, sha256
  // 77fbb59a6f2a86715811c6a9c5a59e3c7d54a3b5192029950d5db8123038872e): el texto base de §1
  // (`BASE_FAMILIA_D_ANALOGICA`, arriba) y la fila de cada pieza de §2, cada una tal cual su bloque
  // firmado (ya viene en prosa y empieza con un espacio). Comparadas con un script contra el documento.
  // Valen para ESTOS pares sobre ESP32 DevKit V1, nada más: no cubren el UNO ni las versiones en módulo.
  // Antes de entrar se re-contrastó contra el código (catálogo 2.12.0) cada frase que afirma algo del
  // sistema (§3 del documento y las siete de su nota, que dependían del corte de la LDR): el corte salió
  // como lo describe el texto (fija de 4,7 kΩ `hacia: "GND"`, `requierePinSinSalida`, lectura
  // `analogica` proporcional, sin capacitor, aviso `montaje-invertido-no-detectable`); el texto de ese
  // aviso sigue PROPUESTO. `tests/familia-d-revision.test.mjs` ata esas frases al motor.
  // La resistencia fija de la LDR es una `resistencia`, que ya tiene su par en ESP32 (arriba, FREEZE):
  // esta firma no agrega otro; su disipación como fija está en la fila D2.
  // Deudas de la familia: FAMD-VREF-01, FAMD-IMPEDANCIA-01, y las propias de cada fila (D1-MODELO-01,
  // D1-RESIDUAL-01, D2-FUENTE-01, LDR-PULL-01, D2-MONTAJE-01). Nada se probó en una placa: la prueba es
  // el pote en GPIO34 y la LDR en GPIO35, con el montaje al revés a propósito.
  Object.freeze({
    tipo: "potenciometro",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-D, Potenciómetro lineal 10 kΩ en ESP32 DevKit V1, 2026-12-05)",
    evidencia:
      BASE_FAMILIA_D_ANALOGICA +
      " Fila D1, Potenciómetro. Modelo exacto aprobado y qué no cubre: Potenciómetro rotativo de carbón, 3 terminales, lineal, 10 kΩ. Hoja de referencia: " +
      "Bourns PTV09A, cono lineal «(0B): B0», código de resistencia 103 — EXTRAÍDO (bourns-ptv09.pdf, tabla de resistencias y gráfico «B Series Tapers»); que " +
      "el número de pedido completo sea p. ej. «PTV09A-4020F-B0 103» no lo comprobé — INFERIDO. Cubre cualquier pote lineal de 10 kΩ de tres patas en el que " +
      "el cursor sea la del medio, con la condición de que se identifique en la prueba (deuda D1-MODELO-01). No cubre potes logarítmicos («A»), " +
      "presets/trimmers, potes dobles, ni el joystick. Alimentación: extremos a 3V3 y GND; nunca VIN. Tensión que entrega la señal: de 0 a 3,3 V según el " +
      "giro; nunca más que el riel. Corriente y potencia del divisor (contra los máximos de la pieza): 3,3 V / 10 kΩ = 0,33 mA; con la tolerancia ±20 % (8-12 " +
      "kΩ), 0,28-0,41 mA; 1,1 mW (0,9-1,4 mW) — CALCULADO. La hoja da 0,05 W y 20 V DC máx. — EXTRAÍDO: 45 veces de margen — CALCULADO. Fuente vista por el " +
      "pin: máx. R/4 = 2,5 kΩ con el cursor al medio — CALCULADO. Qué pasa en los extremos: Cursor al tope: el pin queda a 3,3 V a través de la residual (≤ " +
      "500 Ω, mínimo NO ENCONTRADO); como entrada, corriente ≤ 50 nA — CALCULADO / EXTRAÍDO: sin riesgo. El error peligroso no es el pin, es el cursor a un " +
      "riel: si la pata del medio va a 3V3 o a GND en vez de al pin, al girar hacia el otro extremo el pote pone 3V3 contra GND a través de la residual: con " +
      "500 Ω, 6,6 mA y 22 mW (aguanta); con 218 Ω ya son los 50 mW de toda la pista; con menos, se quema el pote o cae el 3V3 de la placa — CALCULADO (3,3² / " +
      "0,05 W = 218 Ω); la residual mínima: NO ENCONTRADO. Para comparar, el preset Bourns 3386 da «2 ohms max» al extremo: 1,65 A y 5,4 W contra 0,5 W — " +
      "CALCULADO (bourns-3386.pdf). Una resistencia en serie en el pin no protege de esto. Rango de giro / de luz en la zona no lineal: Con el cono B0 la " +
      "salida es 0 % hasta ≈5 % del giro y 100 % desde ≈95 % (lectura del gráfico, a ojo) — EXTRAÍDO con reserva; giro mecánico 280° ±10° — EXTRAÍDO. Si " +
      "fuera ideal: abajo de 150 mV ⇔ giro < 9 %; arriba de 2450 mV ⇔ giro > 72 % (5 + 0,742 × 90) — CALCULADO. O sea, el último ≈ 28 % del giro (≈ 78°) cae " +
      "en la zona donde la lectura empeora. Valor de la resistencia fija: no aplica (el pote es su propio divisor). Pines no válidos de más: ninguno además " +
      "de la base. Tiempos: no aplica (sigue al giro). Límite por proyecto: ninguno. Riesgo físico (no eléctrico): ninguno (eje aislado — EXTRAÍDO). Deudas " +
      "propias: D1-MODELO-01 (qué pote hay en el aula: valor, cono, cuál es la pata del medio); D1-RESIDUAL-01 (medir la residual al extremo: la hoja sólo da " +
      "máximo). Fuentes (archivo, sha256): bourns-ptv09.pdf 411cdb6a62e61f9c5bc2df76ed64ee21d7bcfbee035c1ba36beff08c43f28558 (REV. 01/25); para comparar, " +
      "bourns-3386.pdf 2b4a3fb768cfe410a96275377ef45214ec33dc0873d91d44d31e6119e8ea06bb. Veredicto de la fila: FIRMABLE CON CONDICIÓN: que el pote del aula " +
      "sea lineal, de 10 kΩ y con el cursor en la pata del medio, y que se identifique en la prueba (D1-MODELO-01); el dueño aprobó ese alcance el " +
      "2026-12-05. La hoja es del fabricante.",
  }),
  Object.freeze({
    tipo: "ldr",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (CK-FAMILIA-D, LDR suelta con fija de 4,7 kΩ en ESP32 DevKit V1, 2026-12-05)",
    evidencia:
      BASE_FAMILIA_D_ANALOGICA +
      " Fila D2, Fotorresistencia (LDR) suelta. Modelo exacto aprobado y qué no cubre: Fotorresistencia de CdS GL5528, Ø5 mm, dos patas, sin plaquita — " +
      "EXTRAÍDO (Senba, hoja «GL5 系列»). Una LDR sin marca se trata como GL5528 (decisión del dueño del 2026-12-05; deuda D2-FUENTE-01). Montaje único: una " +
      "pata a 3V3, la otra al pin; la resistencia fija de 4,7 kΩ entre el pin y GND (decisión del dueño del 2026-12-05). No cubre la LDR en módulo (con " +
      "plaquita y comparador), otros modelos GL55xx (otra R a 10 lux, otra fila), ni el montaje invertido (fija arriba): ese sería otra pieza con otro id. " +
      "Alimentación: LDR a 3V3; fija a GND; nunca VIN. Tensión que entrega la señal: de ≈0 (oscuridad) a < 3,3 V (mucha luz); nunca más que el riel. " +
      "Corriente y potencia del divisor (contra los máximos de la pieza): Máx. 3,3 V / 4,7 kΩ = 0,70 mA (LDR ≈ 0 Ω); la LDR disipa como mucho V²/(4·Rf) = " +
      "3,3² / 18,8 kΩ = 0,58 mW contra 100 mW de la hoja; tensión ≤ 3,3 V contra 150 V — CALCULADO / EXTRAÍDO. La fija disipa ≤ 3,3² / 4,7 kΩ = 2,3 mW — " +
      "CALCULADO (su potencia nominal: NO ENCONTRADO, ninguna hoja de resistencia en las fuentes). Fuente vista por el pin: ≤ 4,7 kΩ (tiende a Rf a oscuras) " +
      "— CALCULADO. Qué pasa en los extremos: Mucha luz: el nodo sube hacia 3,3 V, nunca más. A oscuras: ≈0 V. Si se olvida la fija, el pin queda tirado a " +
      "3V3 por la LDR: lee alto siempre, no rompe nada — INFERIDO. Si se pone la fija entre 3V3 y GND sin LDR: 0,70 mA, no rompe nada — CALCULADO. Si la LDR " +
      "se conecta directo entre 3V3 y GND: con 100 lux, ≥ 1,27 kΩ → ≤ 2,6 mA y ≤ 8,6 mW — CALCULADO; con sol directo NO ENCONTRADO (la curva termina en 100 " +
      "lux). Rango de giro / de luz en la zona no lineal: Con 4,7 kΩ abajo (fracción = Rf / (Rf + R_LDR)), la lectura entra a la zona alta (> 74,2 %) desde ≈ " +
      "100 a ≈ 1500 lux según la unidad (típica Senba: ≈ 400 lux), y a la baja (< 4,5 %) por debajo de ≈ 0,1 a 1,4 lux — CALCULADO. En un aula iluminada la " +
      "lectura queda típicamente entre ≈ 56 % y ≈ 86 % (300 lux, extrapolado fuera del gráfico — INFERIDO). Valor de la resistencia fija: 4,7 kΩ (cuenta en " +
      "§3.2 de REVISION-FAMILIA-D-ESP32.md; decisión del dueño del 2026-12-05). Con 10 kΩ también es seguro: 0,33 mA, 0,27 mW — CALCULADO. Pines no válidos " +
      "de más: ninguno además de la base. Tiempos: Subida 30 ms, bajada 30 ms — EXTRAÍDO (Senba). Rapid dice 20 / 30 ms — EXTRAÍDO; SparkFun no da tiempos. " +
      "Más lento que la vuelta del loop, más rápido que la mano: sin efecto visible — INFERIDO. Límite por proyecto: ninguno. Riesgo físico (no eléctrico): " +
      "cadmio: la celda es de CdS — EXTRAÍDO («CdS photoconductive cells»). Entera y encapsulada en epoxi no expone nada — INFERIDO; no se rompe ni se lija, " +
      "y se descarta como residuo electrónico, no a la basura común — INFERIDO, sin fuente de disposición en las fuentes. Deudas propias: D2-FUENTE-01 (la " +
      "LDR del aula no trae marca: se trata como GL5528 por decisión del dueño); LDR-PULL-01 (el motor exige la fija pero no verifica su valor ni que vaya a " +
      "GND); D2-MONTAJE-01 (montada al revés, el programa «anda» con la lógica invertida: sólo la prueba y el autocontrol lo ven). Fuentes (archivo, sha256): " +
      "lcsc-senba-gl55.pdf 260a5d94295119f764d8e730c849ae66351a1261e1b142f6787b167e2c09fbf4 (Senba, fabricante, alojada por LCSC; aceptada por el dueño el " +
      "2026-12-05); para comparar, gl5528-sparkfun-sen09088.pdf 568ea23f647b2c7b14daee99984244c5134cbc0d0ed63f4f424615c96d90384d (copia de revendedor) y " +
      "rapid-gl5528-58-0134.pdf c11b2ac83273db4657606b77ab962fe3fcadc90c0d321c7b840af1ea3f7e1ba5 (transcripción del distribuidor). Veredicto de la fila: " +
      "FIRMABLE: el dueño aceptó el 2026-12-05 la hoja de Senba alojada por LCSC como fuente del fabricante, decidió tratar la LDR sin marca del aula como " +
      "GL5528 (D2-FUENTE-01) y fijó la resistencia en 4,7 kΩ.",
  }),
  // CK-LM35 (corte L4): el par de abajo lo firmó Alejandro Palestrini (humano) el 2026-12-06 («firmo el
  // LM35»), sobre FIRMA-LM35-ESP32.md (catalogo-30/revisiones, sha256
  // c55078156dfe034d903cc6358d71b184aeb6da01a7c9ae6b13d318d40fc1e7f1): el texto base de §1
  // (`BASE_FAMILIA_D_TENSION_ABSOLUTA`, arriba) y la fila D4 de §2, tal cual su bloque firmado (ya viene
  // en prosa y empieza con un espacio). Comparados con un script contra el documento.
  // Vale para ESTE par sobre ESP32 DevKit V1, nada más: no cubre el UNO, el LM35 en módulo ni otro
  // encapsulado. Antes de entrar se re-contrastó contra el código de este commit cada frase que afirma
  // algo del sistema (§3 del documento); la que dependía de este corte («Tecnia Bot genera el programa»)
  // la ata `tests/lm35-esp32.test.mjs` (GEN-1). Lo que el código NO distingue, porque no ve la pieza: el
  // logo de TI y el sufijo (deuda LM35-MODELO-01). El requisito de la resistencia es por adyacencia en
  // esta rama; al juntarse con el evaluador de topología exacta (#129) hay que volver a contrastar.
  // La resistencia de 2 kΩ es una `resistencia`, que ya tiene su par en ESP32 (arriba, FREEZE): esta
  // firma no agrega otro. Condiciones de la firma, que se cumplen en la mesa y no en el código: VIN ≥
  // 4,0 V y VOUT entre 50 y 600 mV medidos antes de conectar el pin, el orden de las patas con la pieza
  // en la mano y el LM35 DZ, CZ o CAZ con logo de TI. Nada se probó en una placa.
  Object.freeze({
    tipo: "lm35",
    placa: "esp32-devkit-v1",
    revisadoPor: "revisión humana de Alejandro Palestrini (FIRMA-LM35-ESP32, Sensor de temperatura LM35 de TI con 2 kΩ en serie en ESP32 DevKit V1, 2026-12-06)",
    evidencia:
      BASE_FAMILIA_D_TENSION_ABSOLUTA +
      " Fila D4, Sensor de temperatura LM35. Modelo exacto aprobado y qué no cubre: Texas Instruments LM35 en encapsulado TO-92 (LP), tres patas, sin " +
      "plaquita: LM35DZ (0 a 100 °C), LM35CZ o LM35CAZ (−40 a 110 °C) — EXTRAÍDO (TI SNIS159H, §6.3 y anexo de pedidos); son los tres que aprobó el dueño el " +
      "2026-12-05, sólo con logo de TI. Patas, con la cara plana hacia uno y las patas abajo: +VS, VOUT, GND — EXTRAÍDO de la vista inferior (§5), pasado a " +
      "vista frontal — INFERIDO; se confirma en la prueba. El dibujo de Tecnia Bot (pieza propia pb-lm35, aprobada por el dueño el 2026-12-06) muestra las " +
      "patas en el orden de la hoja de TI, con el nombre de cada una; igual, el orden se confirma con la pieza en la mano, mirando la hoja, antes de armar. " +
      "Un LM35 sin logo de TI no está aprobado (decisión del dueño del 2026-12-06) y esta fila no lo cubre: el del aula se identifica en la prueba (deuda " +
      "LM35-MODELO-01). No cubre el LM35 en TO-CAN, SOIC o TO-220, el LM35 en módulo, ni otros sensores (LM34, LM335, TMP36). Alimentación: +VS a VIN, GND a " +
      "GND; nunca 3V3. La hoja pide de 4 a 30 V (máx. absoluto 35 V) — EXTRAÍDO; a 3,3 V no garantiza nada (curva típica de ≈ 3,1 V a 25 °C, Fig. 5, a ojo) — " +
      "EXTRAÍDO con reserva. VIN por USB de 4,40 a 5,50 V según el puerto, menos hasta 0,25 V de cable — EXTRAÍDO (USB-IF); lo que cae en la placa: NO " +
      "ENCONTRADO: VIN ≥ 4,0 V medido (FAMC-VIN-01). Tensión que entrega la señal: 10 mV/°C × T — EXTRAÍDO; de ≈ 20 mV (2 °C, piso del circuito básico) a 1,0 " +
      "V (100 °C, fin del rango del LM35DZ); 1,5 V a 150 °C, máximo de la juntura — EXTRAÍDO / CALCULADO; siempre menor que 3,6 V. Corriente y potencia " +
      "(contra los máximos de la pieza): corriente de reposo 56 µA típ., 80 µA máx. a 5 V y 25 °C, 138 µA máx. de −40 a 125 °C — EXTRAÍDO; potencia ≤ 5,5 V × " +
      "138 µA = 0,76 mW — CALCULADO; autocalentamiento ≤ 0,76 mW × 180 °C/W = 0,14 °C (típ. 0,28 mW → 0,05 °C; la hoja dice 0,08 °C en aire quieto) — " +
      "CALCULADO / EXTRAÍDO. Hacia el pin: ≤ 50 nA (Espressif, Tabla 5-3) contra 10 mA máx. de la salida; la salida absorbe como mucho 1 µA — EXTRAÍDO. Con 2 " +
      "kΩ en serie: 50 nA × 2 kΩ = 0,1 mV = 0,01 °C de error — CALCULADO. Carga: la salida maneja 50 pF sin nada; con más, una resistencia de aislamiento (2 " +
      "kΩ, Fig. 12) — EXTRAÍDO. Qué pasa en los extremos: dado vuelta (cara plana hacia atrás), la alimentación queda en −5 V contra −0,2 V de máximo " +
      "absoluto — EXTRAÍDO; qué tensión pone en la salida y cuánto se calienta: NO ENCONTRADO (lo razonable es cerca de VIN menos un diodo, arriba de 3,6 V — " +
      "INFERIDO): por eso la salida se mide antes de conectarla al pin, y no se toca la pieza hasta medir. El cable de VIN en la fila del pin pone 5 V en el " +
      "pin: prohibido por la base. A 3V3 por error: sin riesgo, lectura sin respaldo. Salida a GND: corriente de cortocircuito NO ENCONTRADO (máx. absoluto " +
      "10 mA). Salida suelta: lectura al azar — EXTRAÍDO (ESP-IDF). Rango en la zona no lineal: con 2,5 dB la zona es 100-1250 mV = 10 a 125 °C — CALCULADO; " +
      "con un umbral entre 2 y 10 °C Tecnia Bot genera el programa igual y no avisa que cae debajo de la zona: es un límite conocido, aceptado por el dueño " +
      "el 2026-12-06 por ahora. Con 11 dB sería 15 a 245 °C y ±60 mV = ±6 °C — CALCULADO. Error total de punta a punta en el aula: LM35DZ ±1,5 °C a 25 °C más " +
      "la placa ±3 °C = ±4,5 °C — CALCULADO. Tecnia Bot muestra un aviso que no bloquea, uno por cada LM35 del proyecto, con el texto que aprobó el dueño el " +
      "2026-12-06: «El LM35 mide con un margen de unos 4 °C: una regla de 28 °C puede activarse entre 24 y 32 °C. Si la regla tiene que ser precisa, usá el " +
      "DHT22.» Los unos 4 °C del aviso son una cifra redonda para el alumno; el peor caso que calcula esta fila es el de la oración anterior. Valor de la " +
      "resistencia fija: no hay divisor; resistencia en serie de 2 kΩ entre VOUT y el pin (decisión del dueño del 2026-12-05). Pines no válidos de más: " +
      "ninguno además de la base. Tiempos: la salida se asienta en decenas de µs al encender (Fig. 11); la pieza tarda de decenas de segundos a minutos en " +
      "seguir un cambio de temperatura (Figs. 2 y 3, que no coinciden entre sí) — EXTRAÍDO con reserva. Más lento que la vuelta del loop: sin efecto en el " +
      "programa; para el alumno, «esperá un minuto» — INFERIDO. Límite por proyecto: ninguno eléctrico (0,08 mA por pieza); los cuatro pines analógicos se " +
      "comparten con el resto de la familia. Riesgo físico (no eléctrico): calentarlo sólo con los dedos; nunca llama, soldador ni pistola de calor. Si se " +
      "montó al revés puede calentarse (INFERIDO, la hoja no lo dice): no se toca hasta medir la salida. Deudas propias: LM35-MODELO-01 (sufijo y fabricante " +
      "del LM35 del aula); LM35-ERROR-ADC-01 (lo que muestra el monitor contra VOUT × 100); LM35-RUIDO-01 (cuánto se mueve la lectura promediada, quieta); " +
      "LM35-ARRASTRE-01 (si otra lectura analógica corre la del LM35); LM35-INVERTIDO-01 (qué hace dado vuelta: NO ENCONTRADO, no se prueba). Fuentes " +
      "(archivo, sha256): ti-lm35-snis159h.pdf 889c0c94b03d4fb31ea9c6a0a9656594568d472c3f6898c31ae552118d23cbf1 (Texas Instruments, SNIS159H, revisada en " +
      "diciembre de 2017); usbif-usb_20.pdf d39698a33486c399124af92bd02e4f978fd9a836b5cf4e52e6e4633eb1d89f61 y usbif-ecn-vbus-max-limit.pdf " +
      "9ea1f49b46f295e71e175d950ffaebd9edfd82f831787c40e74c2486d7773767 (USB-IF). Veredicto de la fila: FIRMABLE CON CONDICIÓN: que la prueba mida VIN ≥ 4,0 " +
      "V y VOUT entre 50 y 600 mV antes de conectar el pin, que el orden de las patas se confirme con la pieza en la mano contra la hoja, y que el LM35 del " +
      "aula se identifique como LM35DZ, CZ o CAZ de Texas Instruments en TO-92, con logo de TI (LM35-MODELO-01); el dueño aprobó esos tres modelos el " +
      "2026-12-05, y sólo con logo de TI el 2026-12-06. La hoja es del fabricante.",
  }),
])
