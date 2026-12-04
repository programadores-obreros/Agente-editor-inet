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
])
