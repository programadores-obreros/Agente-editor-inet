// ANEXO DE PEDAGOGÍA (es-AR) — Component System Foundation #1 (D-10 del Decision Freeze).
//
// Todo texto que ve un estudiante o un docente sobre un componente o una placa vive acá,
// NUNCA en el núcleo semántico (`nucleo/`): cambiar un texto no cambia la identidad del
// catálogo (el hash semántico) ni invalida un proyecto. Las claves son los ids estables
// del núcleo; no existe un campo `displayKey` en el núcleo.
//
// Origen de los datos (mudados sin cambiar el texto):
// - nombres: `nombreVisible` de `nucleo/catalogo-datos.ts` y `nucleo/placas.ts`;
// - conceptos: el campo `pedagogico.conceptos` de `nucleo/catalogo-datos.ts`;
// - etiquetas de terminal: `vista-fisica/etiquetas-terminales.ts` (Fase 3, Wave 0, F-09),
//   que ahora sólo reexporta desde acá.

export const NOMBRE_DE_COMPONENTE: Readonly<Record<string, string>> = {
  led: "LED",
  resistencia: "Resistencia",
  pulsador: "Pulsador",
  dht22: "DHT22",
  ntc: "Sensor de temperatura NTC",
  interruptor: "Interruptor",
  // CK-CG2: el módulo DFRobot Gravity de 3 cables, no el chip pelado de 4 patas.
  dht11: "DHT11 (módulo Gravity)",
  // CK-HCSR04: el módulo clásico de 5 V y cuatro patas, no las variantes de 3,3 V.
  hcsr04: "Sensor ultrasónico HC-SR04",
  // CK-SERVO: el micro servo de 9 g y tres cables.
  "servo-sg90": "Servo SG90",
  // Familia A (contacto seco): textos PROPUESTOS, pendientes de aprobación del dueño. Van en
  // masculino porque la frase de la regla dice «Mientras el …».
  "sensor-inclinacion": "Sensor de inclinación",
  "final-de-carrera": "Final de carrera",
  reed: "Interruptor reed",
  boya: "Flotante de nivel",
  // Llave con transistor (L2): textos PROPUESTOS, pendientes de aprobación del dueño.
  "transistor-pn2222a": "Transistor NPN PN2222A",
  "diodo-1n4007": "Diodo 1N4007",
  // Buzzer (L5): PROPUESTO. «activo» = suena solo con tensión, no hace falta mandarle un tono.
  "buzzer-activo-5v": "Buzzer activo",
  // Ventilador (L6): PROPUESTO. Masculino, por la frase de la regla («Mientras el …»).
  "ventilador-5v": "Ventilador de 5 V",
  // Lectura analógica (tanda 3): la pieza suelta de tres patas. Texto PROPUESTO, pendiente del dueño.
  potenciometro: "Potenciómetro",
  // LDR suelta (tanda 3, corte 2): como la dice el brief del dueño y la serigrafía de los kits
  // («LDR: luz 37,5 %» en el monitor). Masculino, como la familia A. Texto PROPUESTO.
  ldr: "LDR",
  // LM35 suelto (2026-12-05): el nombre que propone el diseño de la lectura analógica (§7), como el
  // del NTC. Masculino («Mientras el …»). Texto PROPUESTO.
  lm35: "Sensor de temperatura LM35",
  // Familia E, fila E1: el de 3,3 V. El nombre lleva el modelo de la serigrafía y la tensión: el
  // dibujo es el del HC-SR04 (no hay uno propio) y este rótulo, que va pegado a la pieza, es lo que
  // los distingue en pantalla. Texto PROPUESTO, pendiente de aprobación del dueño.
  rcwl1601: "Sensor ultrasónico RCWL-1601 (3,3 V)",
}

export const NOMBRE_DE_PLACA: Readonly<Record<string, string>> = {
  "esp32-devkit-v1": "ESP32 DevKit",
  "arduino-uno": "Arduino UNO",
}

export const CONCEPTOS_DE_COMPONENTE: Readonly<Record<string, readonly string[]>> = {
  led: ["salida digital", "resistencia limitadora"],
  pulsador: ["entrada digital", "INPUT_PULLUP"],
  dht22: ["sensor digital", "temperatura", "humedad"],
  ntc: ["sensor analógico", "temperatura", "termistor"],
  // D0: lo que lo distingue del pulsador es pedagógico: queda en la posición en que lo dejan.
  interruptor: ["entrada digital", "INPUT_PULLUP", "estado mantenido"],
  // CK-CG2: mide lo mismo que el DHT22, con menos precisión (±2 °C) y sin decimales; lee cada
  // 3 s y entrega la medición anterior, así que el LED tarda unos segundos en reaccionar.
  dht11: ["sensor digital", "temperatura", "humedad", "lectura lenta"],
  // CK-HCSR04: mide cuánto tarda en volver un sonido que no escuchamos. Trabaja con 5 V, y por eso
  // su respuesta (Echo) no puede ir directo a una placa de 3,3 V: va por un divisor de tensión.
  hcsr04: ["sensor digital", "distancia", "ultrasonido", "eco", "divisor de tensión"],
  // CK-SERVO: no se prende ni se apaga: va a una posición y se queda ahí. La placa le dice cuál
  // con el ancho de un pulso. Es la primera pieza que puede pedir más corriente de la que da la placa.
  "servo-sg90": ["salida digital", "posición", "ángulo", "ancho de pulso", "alimentación"],
  // Familia A: los cuatro se leen igual que el interruptor; lo que cambia es qué cierra el
  // contacto. PROPUESTOS, pendientes del dueño.
  "sensor-inclinacion": ["entrada digital", "INPUT_PULLUP", "inclinación"],
  "final-de-carrera": ["entrada digital", "INPUT_PULLUP", "fin de recorrido"],
  reed: ["entrada digital", "INPUT_PULLUP", "imán"],
  boya: ["entrada digital", "INPUT_PULLUP", "nivel de líquido"],
  // Llave con transistor (L2): PROPUESTOS. El transistor es la llave que deja pasar la corriente de
  // la carga cuando el pin pone la base en alto; el diodo frena el golpe de tensión de una bobina.
  "transistor-pn2222a": ["llave con transistor", "transistor NPN", "corriente de base"],
  "diodo-1n4007": ["diodo de rueda libre", "polaridad"],
  // Buzzer (L5): PROPUESTOS. Suena mientras tiene tensión; la placa lo prende con una llave.
  "buzzer-activo-5v": ["salida digital", "llave con transistor", "sonido"],
  // Ventilador (L6): PROPUESTOS. Gira mientras tiene tensión; la placa lo prende con una llave.
  "ventilador-5v": ["salida digital", "llave con transistor", "motor"],
  // Lectura analógica (tanda 3): es un divisor de tensión que se gira; la placa lo lee como un
  // número de su escala, no en grados. PROPUESTOS, pendientes del dueño.
  potenciometro: ["entrada analógica", "divisor de tensión", "escala del conversor"],
  // LDR suelta: una resistencia que baja con la luz, puesta como mitad de un divisor; la otra mitad
  // es la fija. PROPUESTOS, pendientes del dueño.
  ldr: ["entrada analógica", "fotorresistencia", "divisor de tensión", "resistencia fija", "escala del conversor"],
  // LM35: no es un divisor; entrega una tensión que ES la temperatura (10 mV por grado). PROPUESTOS.
  lm35: ["sensor analógico", "temperatura", "tensión absoluta", "milivoltios", "resistencia en serie"],
  // Familia E, fila E1: mide igual que el clásico, pero se alimenta con 3,3 V, así que su Echo va
  // directo a la placa, sin divisor.
  rcwl1601: ["sensor digital", "distancia", "ultrasonido", "eco"],
}

/**
 * Etiqueta por `(tipo, terminal)`. La tabla vieja era por id de terminal solo, y `senal`
 * significaba lo mismo para un pulsador, un DHT22 y un NTC. Primero se busca la clave
 * compuesta; si no está, la genérica por id (comportamiento de la tabla de Wave 0).
 */
export const ETIQUETA_POR_TIPO_Y_TERMINAL: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  led: { anodo: "ánodo (+)", catodo: "cátodo (−)" },
  resistencia: { a: "pata A", b: "pata B" },
  pulsador: { senal: "señal", gnd: "GND" },
  interruptor: { senal: "señal", gnd: "GND" },
  // Familia A: dos patas sin polaridad, nombradas como las del interruptor.
  "sensor-inclinacion": { senal: "señal", gnd: "GND" },
  "final-de-carrera": { senal: "señal", gnd: "GND" },
  reed: { senal: "señal", gnd: "GND" },
  boya: { senal: "señal", gnd: "GND" },
  // Lectura analógica (tanda 3): la pata del medio es el cursor; las otras dos, los extremos.
  // PROPUESTOS, pendientes del dueño.
  potenciometro: { vcc: "extremo (+)", senal: "cursor (señal)", gnd: "extremo (GND)" },
  // LDR suelta: dos patas sin polaridad; lo que las distingue es adónde van. PROPUESTOS.
  ldr: { alimentacion: "pata a (+)", senal: "pata a la señal" },
  // LM35: los nombres de la hoja de TI (+VS, VOUT, GND), con adónde va cada una. PROPUESTOS.
  lm35: { vcc: "+VS (a VIN)", senal: "VOUT (señal)", gnd: "GND" },
  dht22: { vcc: "VCC (+)", senal: "señal (DATA)", gnd: "GND" },
  // CK-CG2: en la serigrafía del módulo Gravity la señal es «D»; el nombre completo es DATA.
  dht11: { vcc: "VCC (+)", senal: "señal (D / DATA)", gnd: "GND" },
  // CK-HCSR04: los nombres de la serigrafía, con lo que hace cada pata.
  hcsr04: { vcc: "VCC (5 V)", trig: "Trig (disparo)", echo: "Echo (respuesta)", gnd: "GND" },
  // CK-SERVO: el servo no trae nombres impresos: se lo reconoce por el color de cada cable.
  "servo-sg90": { vcc: "cable rojo (5 V)", senal: "cable naranja (señal)", gnd: "cable marrón (GND)" },
  // Llave con transistor (L2): PROPUESTOS. La letra es la de la hoja del fabricante; el destino fijo,
  // entre paréntesis, porque esa pata no se elige.
  "transistor-pn2222a": { base: "base (B)", colector: "colector (C)", emisor: "emisor (E, a GND)" },
  "diodo-1n4007": { anodo: "ánodo", catodo: "cátodo (la raya, a 5 V)" },
  // Buzzer (L5): PROPUESTOS. La pata + es la más larga y suele venir marcada con «+».
  "buzzer-activo-5v": { positivo: "pata + (5 V)", llave: "pata − (a la llave)" },
  // Ventilador (L6): PROPUESTOS. No trae patas sino dos cables, que se reconocen por el color.
  "ventilador-5v": { positivo: "cable rojo (+, a 5 V)", llave: "cable negro (−, a la llave)" },
  // Familia E, fila E1: la serigrafía dice «Vcc», «Trig», «Echo» y «Gnd» (foto de Adafruit 4007-07),
  // en el mismo orden que el clásico.
  rcwl1601: { vcc: "VCC (3,3 V)", trig: "Trig (disparo)", echo: "Echo (respuesta)", gnd: "GND" },
}

/** Tabla genérica de Wave 0 (F-09), por id de terminal: se conserva tal cual como
 * respaldo. Claves verificadas contra `nucleo/catalogo-datos.ts`. */
export const ETIQUETA_POR_TERMINAL: Readonly<Record<string, string>> = {
  anodo: "ánodo (+)",
  catodo: "cátodo (−)",
  senal: "señal",
  gnd: "GND",
  a: "pata A",
  b: "pata B",
}

/** Etiqueta de los terminales de potencia de la placa (D-05). */
export const ETIQUETA_DE_TERMINAL_DE_POTENCIA: Readonly<Record<string, string>> = {
  GND: "GND (masa)",
  "3V3": "3,3 V",
  "5V": "5 V",
  VIN: "VIN (entrada de alimentación)",
}

/**
 * Zonas del esquema físico (Physical View UX #1): el rol pedagógico de cada parte del
 * circuito, con una frase corta para el estudiante. La ASIGNACIÓN de una pieza a una
 * zona no sale de acá: sale de la `clase` del catálogo (`snapshot-a-vista.ts::rolDeClase`)
 * y del requisito que agrupa a la resistencia con su LED.
 *
 * 2026-11-26: la descripción decía «Lo que el ESP32 lee.» fija, y en la notebook real, con el
 * proyecto pasado a Arduino UNO, la ventana seguía nombrando al ESP32. Ahora `{placa}` se
 * reemplaza con la placa DEL PROYECTO (`textoDeZona`). Este anexo no guarda el artículo de cada
 * placa, así que la frase no lo necesita: el sustantivo es «la placa» y el nombre va después
 * («la placa Arduino UNO»). Sin placa elegida queda «la placa» sola.
 * Las descripciones de entrada y salida las aprobó el dueño el 2026-11-26.
 */
export const ZONAS_DEL_CIRCUITO: Readonly<Record<"entrada" | "controlador" | "salida" | "otras", { readonly titulo: string; readonly descripcion: string }>> = {
  entrada: { titulo: "Entrada", descripcion: "Lo que lee {placa}." },
  controlador: { titulo: "Controlador", descripcion: "Lee la entrada y decide la salida." },
  salida: { titulo: "Salida", descripcion: "Lo que maneja {placa}." },
  otras: { titulo: "Otras piezas", descripcion: "Todavía no forman parte de una entrada o una salida." },
}

/** Cómo se nombra la placa adentro de la frase de una zona (aprobado por el dueño, 2026-11-26). */
export const PLACA_EN_LA_ZONA = {
  conNombre: "la placa {nombre}",
  sinNombre: "la placa",
} as const

/** El título y la descripción de una zona, con la placa del proyecto (`null`: no hay placa elegida). */
export function textoDeZona(rol: keyof typeof ZONAS_DEL_CIRCUITO, nombreDePlaca: string | null): { readonly titulo: string; readonly descripcion: string } {
  const zona = ZONAS_DEL_CIRCUITO[rol]
  const placa = nombreDePlaca === null ? PLACA_EN_LA_ZONA.sinNombre : PLACA_EN_LA_ZONA.conNombre.replace("{nombre}", nombreDePlaca)
  return { titulo: zona.titulo, descripcion: zona.descripcion.replace("{placa}", placa) }
}

/**
 * Textos fijos de la ventana «vista física» que no dependen de una pieza ni de una placa.
 * Viajan en el snapshot (`vista.textos`): el navegador los muestra, nunca los redacta.
 *
 * Textos aprobados por el dueño el 2026-11-26, todos los de esta tabla.
 */
export const TEXTOS_DE_LA_VENTANA = {
  /** Se cambió un pin en la ventana y el pedido no llegó (Tecnia Bot cerrado, red cortada). */
  cambioDePinNoGuardado: "No se pudo guardar el cambio: se cortó la conexión con Tecnia Bot. El pin quedó como estaba.",
  /** Cómo está el proyecto, en palabras. Las claves son las del estado que deriva el núcleo. */
  estado: {
    listo: "El proyecto está completo",
    invalido: "Hay algo para corregir",
    incompleto: "Todavía le falta algo",
  },
  /** En «Qué hace tu circuito»: una regla que todavía no se puede leer como una oración. */
  reglaSinTerminar: "Hay una regla sin terminar.",
  /** En «Qué hace tu circuito»: el proyecto no tiene ninguna regla. */
  sinReglas: "Todavía no hay ninguna regla: el circuito no hace nada.",
  /** Cuántos avisos hay. `{cantidad}` se reemplaza por el número (de 2 en adelante). */
  avisos: {
    ninguno: "Sin avisos.",
    uno: "Hay 1 aviso para mirar.",
    varios: "Hay {cantidad} avisos para mirar.",
  },
  /** Lo que dice la sección «Avisos» cuando no hay ninguno. */
  sinAvisos: "No hay avisos: no encontramos nada para revisar en este proyecto.",
  /** La etiqueta que lleva cada aviso según su severidad (las claves son las del núcleo). */
  severidad: {
    blocking: "Hay que corregir",
    warning: "Atención",
    info: "Dato",
  },
  /**
   * Cómo leer los cables del esquema. `{terminales}` se reemplaza por las etiquetas de los
   * terminales de potencia de ESA placa (`ETIQUETA_DE_TERMINAL_DE_POTENCIA`): en un ESP32 la
   * alimentación es «3,3 V» y en un Arduino UNO es «5 V».
   */
  leyenda: {
    senal: "señal: un color por pieza",
    alimentacion: "{terminales}: alimentación, siempre en rojo",
    tierra: "{terminales}: siempre en negro y punteado",
  },
} as const

/**
 * El segundo renglón de «Cómo está» (2026-11-26): qué pasa con el PROGRAMA. El estado del proyecto
 * habla del montaje y de las reglas; en la notebook real, «El proyecto está completo» al lado de
 * «Todavía no hay programa» se leyó como una falla. Este renglón lo dice aparte.
 *
 * Viaja en `vista.resumen.programa`. El servidor manda las DOS frases; cuál se muestra lo decide la
 * página con lo que ya le contestó `/api/programa` para ESA revisión (`web/vista-codigo.js`), y si
 * todavía no lo sabe (actualizando, falla, otra revisión, sin conexión) no muestra ninguna.
 *
 * Textos aprobados por el dueño el 2026-11-26. Viven fuera de `TEXTOS_DE_LA_VENTANA` porque los
 * pinta `app.js` con la respuesta de `/api/programa`, no el plan de pintado.
 */
export const TEXTOS_DEL_PROGRAMA_EN_EL_RESUMEN = {
  /** Llegó el programa de la revisión que se está mostrando. */
  generado: "El programa de esta revisión está generado.",
  /** El servidor dijo, para esta revisión, que no hay programa. Va con un enlace al paso 3. */
  sinPrograma: "Todavía no hay programa para este proyecto: mirá el paso 3, «Mirá el código».",
} as const

/** «Sin avisos.» / «Hay 1 aviso para mirar.» / «Hay N avisos para mirar.»: el plural se arma acá. */
export function textoDeCantidadDeAvisos(cantidad: number): string {
  if (cantidad <= 0) return TEXTOS_DE_LA_VENTANA.avisos.ninguno
  if (cantidad === 1) return TEXTOS_DE_LA_VENTANA.avisos.uno
  return TEXTOS_DE_LA_VENTANA.avisos.varios.replace("{cantidad}", String(cantidad))
}

/** Una entrada de la leyenda de cables para los terminales de potencia dados (ya como etiquetas). */
export function textoDeLeyendaDePotencia(rol: "alimentacion" | "tierra", etiquetas: readonly string[]): string {
  const terminales = etiquetas.length <= 1 ? etiquetas.join("") : `${etiquetas.slice(0, -1).join(", ")} y ${etiquetas[etiquetas.length - 1]}`
  return TEXTOS_DE_LA_VENTANA.leyenda[rol].replace("{terminales}", terminales)
}

/**
 * Para qué está una pieza que existe por un REQUISITO de otra (Physical View UX #1).
 * Clave: el tipo de requisito del núcleo; `{componente}` es el nombre de la pieza que
 * lo pide. Texto pedagógico: nunca entra al núcleo ni al hash.
 */
export const EXPLICACION_DE_REQUISITO: Readonly<Record<string, string>> = {
  "resistencia-serie": "Protege al {componente} limitando la corriente.",
  // CK-HCSR04: las dos resistencias del divisor. La frase vale para las dos.
  "adaptacion-nivel": "Baja la tensión que entrega el {componente} para no dañar la placa (divisor de tensión).",
  // Llave con transistor (L4): PROPUESTOS, pendientes del dueño. La primera vale para el transistor y
  // para su resistencia de base; la segunda, para el diodo.
  "llave-transistor": "Es la llave del {componente}: el pin maneja el transistor a través de la resistencia, y el transistor deja pasar la corriente de la carga.",
  "diodo-de-rueda-libre": "Protege al transistor del golpe de tensión que devuelve el {componente} cada vez que se apaga.",
  // LDR suelta: la fija, que va de la señal a GND. PROPUESTO, pendiente del dueño.
  "resistencia-pull": "Es la otra mitad del divisor del {componente}: va entre la señal y GND. Sin ella la lectura queda siempre arriba.",
}

/**
 * LM35 (2026-12-05): la misma pieza por el mismo requisito puede estar para otra cosa según quién la
 * pide. La resistencia en serie de un LED limita su corriente; la del LM35 va entre su salida y el
 * pin (decisión del dueño), y «protege al LM35» sería falso. Clave: tipo de componente, después tipo
 * de requisito. Si no hay una propia, vale la general de arriba. PROPUESTO, pendiente del dueño.
 */
export const EXPLICACION_DE_REQUISITO_POR_TIPO: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  lm35: {
    "resistencia-serie": "Va entre la salida del {componente} y el pin. Si algo quedó mal armado, limita la corriente que llega al pin; igual, la salida se mide con el multímetro antes de conectarla.",
  },
}

export function explicacionDeRequisito(tipoRequisito: string, nombreComponente: string, tipoComponente?: string): string | undefined {
  const propia = tipoComponente === undefined || !Object.hasOwn(EXPLICACION_DE_REQUISITO_POR_TIPO, tipoComponente) ? undefined : EXPLICACION_DE_REQUISITO_POR_TIPO[tipoComponente]?.[tipoRequisito]
  return (propia ?? EXPLICACION_DE_REQUISITO[tipoRequisito])?.replace("{componente}", nombreComponente)
}

/**
 * Semantic Vertical #3: cómo se le nombra al alumno cada VALOR de una capacidad booleana,
 * por (tipo de componente, capacidad). La semántica (la tríada canónica) vive en
 * `nucleo/estado-booleano.ts`; esto es sólo el rótulo. Sin rótulo, el estado no se ofrece
 * en la frase ni en Blockly (no se inventa un texto).
 */
export const ETIQUETA_DE_ESTADO_BOOLEANO: Readonly<Record<string, Readonly<Record<string, { readonly verdadero: string; readonly falso: string }>>>> = {
  pulsador: { estadoBooleano: { verdadero: "presionado", falso: "suelto" } },
  // D0: mismo significado que el pulsador (verdadero = contacto cerrado), otro rótulo.
  interruptor: { estadoBooleano: { verdadero: "cerrado", falso: "abierto" } },
  // Familia A: mismo significado que el interruptor (verdadero = contacto cerrado), otro rótulo:
  // lo que el alumno ve que pasa cuando el contacto se cierra. Textos PROPUESTOS, pendientes de
  // aprobación del dueño. Los cuatro se leen en «Mientras el … esté ___».
  // - Inclinación: «derecho» = contacto cerrado se ASUMIÓ sin fuente (dato SW520D-POSICION-01, en
  //   `nucleo/catalogo-datos.ts`); si la revisión eléctrica dice lo contrario, se dan vuelta acá.
  "sensor-inclinacion": { estadoBooleano: { verdadero: "derecho", falso: "inclinado" } },
  "final-de-carrera": { estadoBooleano: { verdadero: "apretado", falso: "suelto" } },
  reed: { estadoBooleano: { verdadero: "con un imán cerca", falso: "sin un imán cerca" } },
  // La boya arriba es el nivel alcanzado.
  boya: { estadoBooleano: { verdadero: "arriba", falso: "abajo" } },
}

/**
 * Semantic Vertical #3: cómo se nombra cada ESTADO OBJETIVO de un actuador (el id de
 * `DEFINICIONES_ACCION`), en la forma "el LED está ___". Por id de acción: el rótulo es
 * el mismo para cualquier actuador que la declare.
 */
export const ETIQUETA_DE_ESTADO_OBJETIVO: Readonly<Record<string, string>> = {
  encender: "encendido",
  apagar: "apagado",
  // CK-SERVO: textos PROPUESTOS, pendientes de aprobación del dueño. La frase de una regla dice
  // «… el Servo SG90 está en su posición de trabajo».
  mover: "en su posición de trabajo",
  volver: "en su posición de reposo",
}

/**
 * CK-SERVO: cómo se nombra al alumno cada PROPIEDAD que una pieza declara (`PropiedadDeclarada`),
 * por id de propiedad. En minúscula, como sustantivo. Textos PROPUESTOS, pendientes del dueño.
 */
export const ETIQUETA_DE_PROPIEDAD: Readonly<Record<string, string>> = {
  posicionDeTrabajo: "posición de trabajo",
  posicionDeReposo: "posición de reposo",
}

export function etiquetaDePropiedad(propiedad: string): string | undefined {
  return Object.hasOwn(ETIQUETA_DE_PROPIEDAD, propiedad) ? ETIQUETA_DE_PROPIEDAD[propiedad] : undefined
}

/**
 * CK-SERVO: el texto de cada aviso que una pieza declara sobre sí misma (`AVISOS_DE_COMPONENTE`).
 * `{pieza}` se reemplaza por el nombre de la pieza. Texto PROPUESTO, pendiente del dueño; lo que
 * afirma sale de la revisión eléctrica aprobada el 2026-12-03 (no promete que la corriente alcanza).
 */
export const TEXTO_DE_AVISO_DE_COMPONENTE: Readonly<Record<string, string>> = {
  "alimentacion-no-garantizada":
    "El {pieza} puede pedir más corriente de la que entrega la placa. Si la placa se reinicia cuando se mueve, necesita una fuente de 5 V aparte, con su GND unido al GND de la placa.",
  // Llave con transistor (L2): texto PROPUESTO (DISENO-LLAVE-TRANSISTOR.md §2.3), pendiente del dueño.
  // Lo que afirma sale de las hojas de onsemi (PN2222A «TO-92 EBC»; BC547 «1. COLLECTOR 2. BASE 3. EMITTER»).
  "patas-segun-modelo":
    "El {pieza} tiene tres patas y el orden cambia según el modelo. El PN2222A, mirando la cara plana, es emisor, base y colector. Antes de pincharlo, leé lo que dice impreso.",
  // LDR suelta (2026-12-05): el texto de autocontrol del addendum «sueltas primero» §3.5 (i), con el
  // número del monitor. Habla de luz y lleva artículo femenino (la fotorresistencia): hoy lo declara sólo la LDR; otra pieza que lo necesite lleva
  // su propio texto. PROPUESTO, pendiente del dueño.
  "montaje-invertido-no-detectable":
    "Tapá la {pieza} con la mano: el número de luz del monitor tiene que bajar. Si sube, la {pieza} y su resistencia están cambiadas de lugar.",
  // LM35: pedido del dueño del 2026-12-05, «que el bot avise que el LM35 tiene un margen de unos
  // 3 °C y recomiende el DHT22 para reglas precisas». Texto aprobado por el dueño el 2026-12-06
  // (DECISIONES-HUMANAS-2026-12-04.md, «LM35: las tres previas a la firma», opción (b)): unos 4 °C,
  // porque al ±30 mV del conversor con 2,5 dB (±3 °C, Datasheet v5.3, Tabla 4-4) se suma el ±1,5 °C
  // del LM35DZ a 25 °C (TI SNIS159H); 28 ± 4 da 24 y 32. El DHT22 está en el catálogo y genera
  // programa en ESP32. Hoy lo declara sólo el LM35, así que nombra al LM35 y al DHT22 sin `{pieza}`.
  // Límite conocido, también decidido el 2026-12-06: con un umbral entre 2 y 10 °C (debajo de la zona
  // de 2,5 dB) el bot genera sin otro aviso, por ahora.
  "exactitud-limitada":
    "El LM35 mide con un margen de unos 4 °C: una regla de 28 °C puede activarse entre 24 y 32 °C. Si la regla tiene que ser precisa, usá el DHT22.",
}

export function textoDeAvisoDeComponente(aviso: string): string | undefined {
  return Object.hasOwn(TEXTO_DE_AVISO_DE_COMPONENTE, aviso) ? TEXTO_DE_AVISO_DE_COMPONENTE[aviso] : undefined
}

/**
 * CK-REQ-N1: cómo se nombra al alumno cada CAPACIDAD cuantitativa, por id de capacidad (los
 * ids de capacidad son globales: la `temperatura` de un DHT22 y la de un NTC son la misma
 * capacidad). En minúscula, como sustantivo ("la temperatura del DHT22"); la frase la arma
 * quien la consuma. Presentación: no entra al hash ni a la disponibilidad semántica.
 */
export const ETIQUETA_DE_CAPACIDAD: Readonly<Record<string, string>> = {
  temperatura: "temperatura",
  humedad: "humedad relativa",
  distancia: "distancia",
  // Lectura analógica (tanda 3): la del potenciómetro, en porcentaje de la escala de la placa
  // (D3 del dueño, 2026-12-04). Texto PROPUESTO, pendiente del dueño.
  posicion: "posición",
  // LDR suelta: en porcentaje de la escala de la placa, no en lux (D3). PROPUESTO.
  luz: "luz",
}

export function etiquetaDeCapacidad(capacidad: string): string | undefined {
  return Object.hasOwn(ETIQUETA_DE_CAPACIDAD, capacidad) ? ETIQUETA_DE_CAPACIDAD[capacidad] : undefined
}

export function etiquetaDeEstadoBooleano(tipo: string, capacidad: string, valor: "verdadero" | "falso"): string | undefined {
  return ETIQUETA_DE_ESTADO_BOOLEANO[tipo]?.[capacidad]?.[valor]
}

export function etiquetaDeEstadoObjetivo(accion: string): string | undefined {
  return ETIQUETA_DE_ESTADO_OBJETIVO[accion]
}

/**
 * Si el terminal no tiene etiqueta todavía, se devuelve su propio id (comportamiento de
 * Wave 0: nunca se inventa un texto). Para los tipos oficialmente soportados, la suite de
 * admisión exige etiqueta para todos sus terminales, así que este respaldo no se usa.
 */
export function etiquetaDeTerminal(terminalId: string, tipo?: string): string {
  return (tipo !== undefined ? ETIQUETA_POR_TIPO_Y_TERMINAL[tipo]?.[terminalId] : undefined) ?? ETIQUETA_POR_TERMINAL[terminalId] ?? terminalId
}

export function nombreDeComponente(tipo: string): string | undefined {
  return NOMBRE_DE_COMPONENTE[tipo]
}

export function nombreDePlaca(id: string): string | undefined {
  return NOMBRE_DE_PLACA[id]
}

/**
 * Lo que dice cada renglón del bloque «al iniciar» de la ventana (2026-11-26): qué hace el
 * programa con cada pin apenas arranca la placa. Uno por clase de paso del mapa del generador
 * (`codegen/programa.ts::PasoDeInicio`).
 *
 * Textos aprobados PARA LA PRUEBA por el dueño el 2026-11-27, pendientes de verlos en pantalla:
 * los ajusta en la notebook. No es la aprobación final.
 */
export const TEXTOS_DE_AL_INICIAR = {
  // Forma de los tres (2026-11-27, revisión de textos tras la prueba en la notebook):
  //   - «{pieza} en {pin}», sin paréntesis: el nombre de una pieza puede traer los suyos, y
  //     «DHT11 (módulo Gravity) (GPIO5)» se leía mal;
  //   - «papel, detalle»: el detalle dice PARA QUÉ, con «para», porque debajo de «al iniciar» un
  //     «se mira su estado» se leería como que se mira una sola vez.
  /** Un pin que el programa va a leer por su nivel (un pulsador). */
  entrada: "{pieza} en {pin}: entrada, para mirar su estado",
  /** Un pin por el que el programa conversa con un sensor (un DHT). No dice «de datos»: por ese
   * pin el programa también escribe (le pide la lectura y después escucha). «Lectura» es la
   * palabra que ya usa la regla («Mientras la lectura de…»). */
  bus: "{pieza} en {pin}: entrada, para pedirle la lectura",
  /** CK-HCSR04: el pin por el que el programa le pide la medición a un sensor que responde por
   * OTRO pin (el Trig del ultrasónico). Texto PROPUESTO, pendiente de aprobación del dueño: sin
   * él, la ventana no podía mostrar «al iniciar» de ningún programa con ultrasónico. */
  disparo: "{pieza} en {pin}: salida, para pedirle la medición",
  /** Un pin que el programa maneja; `{reposo}` es cómo queda hasta que una regla diga otra cosa.
   * Va entre comillas, como palabra de la lista de la regla: así no hay que concordarla con el
   * género de la pieza («Bomba …: salida, arranca apagado» quedaría mal). */
  salida: "{pieza} en {pin}: salida, arranca en «{reposo}»",
  /** Lectura analógica (corte 2): un pin por el que el programa mide la tensión que entrega la
   * pieza (el cursor de un potenciómetro). Respeta la forma «papel, detalle» de los otros (el papel
   * es «entrada»; «para medir» dice que no es un estado sí o no). Texto PROPUESTO, pendiente de
   * aprobación del dueño. */
  medicion: "{pieza} en {pin}: entrada, para medir su tensión",
} as const

/**
 * El renglón de UN paso de «al iniciar», o `undefined` si falta algo para decirlo (una clase de
 * paso que acá no tiene texto, o el reposo de una salida sin etiqueta). No inventa: quien llama
 * decide qué hacer sin el texto.
 */
export function textoDePasoDeInicio(paso: { readonly papel: string; readonly pieza: string; readonly pin: string; readonly reposo?: string }): string | undefined {
  if (!Object.hasOwn(TEXTOS_DE_AL_INICIAR, paso.papel)) return undefined
  const plantilla: string = TEXTOS_DE_AL_INICIAR[paso.papel as keyof typeof TEXTOS_DE_AL_INICIAR]
  // Con función: un nombre de pieza con `$` no se interpreta como patrón de reemplazo.
  const base = plantilla.replace("{pieza}", () => paso.pieza).replace("{pin}", () => paso.pin)
  if (!plantilla.includes("{reposo}")) return base
  const reposo = paso.reposo === undefined ? undefined : etiquetaDeEstadoObjetivo(paso.reposo)
  return reposo === undefined ? undefined : base.replace("{reposo}", () => reposo)
}
