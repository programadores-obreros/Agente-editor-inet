/* ============================================================
   Piezas PROPIAS de Tecnia Bot para la vista física (SVG, estilo Wokwi).
   Para las piezas que Component Knowledge cubre y que el bundle de Wokwi
   Elements NO trae. Se registran como custom elements: <pb-dht11>, etc.

   Mismo contrato que `componentes-extra.js` (que sigue siendo del circuito
   legado y no se carga en la vista física): `pinInfo` de INSTANCIA,
   [{name, x, y, signals}], x/y en píxeles desde el borde del elemento, SVG 1:1
   (width/height == viewBox). Lo verifica `tests/pininfo-piezas.test.mjs`
   contra el archivo, y `tests/ck-cg2-dht11.test.mjs` contra el `pinInfo`
   leído en Chromium real (CK-CG2, 2026-10-12).

   Este archivo es un asset con procedencia propia
   (`conocimiento/anexos/procedencia.ts`, `tecnia-piezas-propias`): cada
   cambio acá cambia su sha256 y hay que actualizar ese registro a propósito.
   ============================================================ */
(function () {
  const ALIM = (signal) => ({ type: 'power', signal });

  function definir(nombre, render, pines) {
    if (customElements.get(nombre)) return;
    const lista = Array.isArray(pines) ? pines : [];
    const motivo = typeof pines === 'string' ? pines : null;
    class Pieza extends HTMLElement {
      connectedCallback() {
        this.style.display = 'inline-block';
        this.innerHTML = render(this);
      }
      // Copia nueva en cada lectura: el consumidor no nos pisa las coordenadas.
      get pinInfo() {
        return lista.map((p) => ({ ...p, signals: (p.signals || []).slice() }));
      }
    }
    Pieza.sinPinesDibujados = motivo;
    customElements.define(nombre, Pieza);
  }

  // --- DHT11, módulo DFRobot Gravity (SKU DFR0067, placa V2) ------------------
  // CK-CG2. Lo que se dibuja es el MÓDULO de tres cables, no el chip pelado de
  // cuatro patas ni el DHT22: placa azul con el sensor DHT11 (bloque celeste con
  // rejilla) y el conector Gravity PH2.0 de 3 posiciones abajo. El orden de los
  // pines sale del esquemático oficial "DHT11 Temperature & Humidity Sensor,
  // Revision V2, 2013-05-20" (J1: pin 1 = DATA, pin 2 = VCC, pin 3 = GND; sha256
  // 43010677fa259acd63b82464f6552db8616bb04ce19a186f321863451925afa7) y la
  // serigrafía de la placa real va con la letra «D» del lado de la señal (imagen
  // de conexión de la wiki de DFRobot). Es un dibujo esquemático, no una foto a
  // escala: la forma es reconocible, las proporciones no se midieron.
  definir('pb-dht11', () => `
    <svg width="90" height="120" viewBox="0 0 90 120" xmlns="http://www.w3.org/2000/svg">
      <rect x="8" y="6" width="74" height="100" rx="5" fill="#1565c0"/>
      <circle cx="16" cy="14" r="2.5" fill="#dfe6ee"/>
      <circle cx="74" cy="14" r="2.5" fill="#dfe6ee"/>
      <rect x="25" y="18" width="40" height="48" rx="3" fill="#2e86c1"/>
      <rect x="29" y="22" width="32" height="32" rx="2" fill="#5dade2"/>
      <rect x="31" y="24" width="28" height="28" fill="none" stroke="#2874a6" stroke-width="1.2"/>
      <line x1="31" y1="31" x2="59" y2="31" stroke="#2874a6" stroke-width="1.2"/>
      <line x1="31" y1="38" x2="59" y2="38" stroke="#2874a6" stroke-width="1.2"/>
      <line x1="31" y1="45" x2="59" y2="45" stroke="#2874a6" stroke-width="1.2"/>
      <line x1="38" y1="24" x2="38" y2="52" stroke="#2874a6" stroke-width="1.2"/>
      <line x1="45" y1="24" x2="45" y2="52" stroke="#2874a6" stroke-width="1.2"/>
      <line x1="52" y1="24" x2="52" y2="52" stroke="#2874a6" stroke-width="1.2"/>
      <text x="45" y="63" font-size="7" fill="#eaf2f8" text-anchor="middle" font-family="sans-serif">DHT11</text>
      <text x="45" y="76" font-size="6.5" fill="#fff" text-anchor="middle" font-family="sans-serif">Gravity DHT11 V2</text>
      <text x="27" y="84" font-size="6" fill="#fff" text-anchor="middle" font-family="sans-serif">D</text>
      <text x="45" y="84" font-size="6" fill="#fff" text-anchor="middle" font-family="sans-serif">VCC</text>
      <text x="63" y="84" font-size="6" fill="#fff" text-anchor="middle" font-family="sans-serif">GND</text>
      <rect x="18" y="86" width="54" height="18" rx="2" fill="#ecf0f1"/>
      <circle cx="27" cy="95" r="3" fill="#27ae60"/>
      <circle cx="45" cy="95" r="3" fill="#e74c3c"/>
      <circle cx="63" cy="95" r="3" fill="#333"/>
    </svg>`, [
    // Los tres <circle cy="95"> del conector Gravity: x = su cx (27 / 45 / 63).
    // El orden izquierda→derecha es el del esquemático V2 (DATA, VCC, GND) y el de
    // la serigrafía que dibuja la propia pieza (<text> D / VCC / GND). El color
    // repite la convención de los cables Gravity digitales de DFRobot (verde =
    // señal, rojo = VCC, negro = GND), pero la verdad es el rótulo, no el color.
    { name: 'DATA', x: 27, y: 95, signals: [] },
    { name: 'VCC', x: 45, y: 95, signals: [ALIM('VCC')] },
    { name: 'GND', x: 63, y: 95, signals: [ALIM('GND')] },
  ]);

  // --- Transistor NPN PN2222A (TO-92) ---------------------------------------
  // Llave con transistor, corte L2. Se dibuja de frente, con la cara plana a la
  // vista y las patas hacia abajo, en el orden del PN2222A de onsemi: E, B, C de
  // izquierda a derecha («TO-92 EBC», hoja de onsemi; sha256 f1eda848…a6d2). Otro
  // modelo (BC547: C-B-E) tiene otro orden: por eso el rótulo de cada pata está
  // dibujado debajo y la pieza lleva el aviso `patas-segun-modelo`. Dibujo
  // esquemático, no a escala. Sin señales de alimentación: el emisor va a GND por
  // un dato del catálogo, no por un borne de la pieza.
  definir('pb-transistor-npn', () => `
    <svg width="60" height="96" viewBox="0 0 60 96" xmlns="http://www.w3.org/2000/svg">
      <path d="M10 46 V22 Q10 6 30 6 Q50 6 50 22 V46 Z" fill="#2b2b2b"/>
      <text x="30" y="26" font-size="6.5" fill="#eee" text-anchor="middle" font-family="sans-serif">PN2222A</text>
      <text x="30" y="36" font-size="6" fill="#bbb" text-anchor="middle" font-family="sans-serif">NPN</text>
      <rect x="15" y="46" width="2" height="36" fill="#9e9e9e"/>
      <rect x="29" y="46" width="2" height="36" fill="#9e9e9e"/>
      <rect x="43" y="46" width="2" height="36" fill="#9e9e9e"/>
      <circle cx="16" cy="84" r="3" fill="#b0b0b0"/>
      <circle cx="30" cy="84" r="3" fill="#b0b0b0"/>
      <circle cx="44" cy="84" r="3" fill="#b0b0b0"/>
      <text x="16" y="95" font-size="7" fill="#333" text-anchor="middle" font-family="sans-serif">E</text>
      <text x="30" y="95" font-size="7" fill="#333" text-anchor="middle" font-family="sans-serif">B</text>
      <text x="44" y="95" font-size="7" fill="#333" text-anchor="middle" font-family="sans-serif">C</text>
    </svg>`, [
    // La punta de cada pata: el <circle cy="84"> de x = 16 / 30 / 44, y la letra
    // debajo (<text> E / B / C). El orden es el de la hoja del PN2222A.
    { name: 'E', x: 16, y: 84, signals: [] },
    { name: 'B', x: 30, y: 84, signals: [] },
    { name: 'C', x: 44, y: 84, signals: [] },
  ]);

  // --- Diodo 1N4007 ------------------------------------------------------------
  // Llave con transistor, corte L2. Cuerpo negro con la raya gris del lado del
  // cátodo (a la derecha), como se marca el 1N4007 (hoja de onsemi, sha256
  // 403a8acc…d141). Patas axiales: A (ánodo) a la izquierda, K (cátodo) a la
  // derecha. Dibujo esquemático, no a escala.
  definir('pb-diodo', () => `
    <svg width="90" height="40" viewBox="0 0 90 40" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="14" width="22" height="2" fill="#9e9e9e"/>
      <rect x="64" y="14" width="22" height="2" fill="#9e9e9e"/>
      <rect x="26" y="8" width="38" height="14" rx="3" fill="#1c1c1c"/>
      <rect x="54" y="8" width="5" height="14" fill="#c9c9c9"/>
      <text x="39" y="17.5" font-size="6" fill="#eee" text-anchor="middle" font-family="sans-serif">1N4007</text>
      <circle cx="4" cy="15" r="3" fill="#b0b0b0"/>
      <circle cx="86" cy="15" r="3" fill="#b0b0b0"/>
      <text x="6" y="34" font-size="7" fill="#333" text-anchor="middle" font-family="sans-serif">A</text>
      <text x="84" y="34" font-size="7" fill="#333" text-anchor="middle" font-family="sans-serif">K</text>
    </svg>`, [
    // Las puntas de las patas: <circle cy="15"> de x = 4 (ánodo) y 86 (cátodo,
    // del lado de la raya).
    { name: 'A', x: 4, y: 15, signals: [] },
    { name: 'K', x: 86, y: 15, signals: [] },
  ]);

  // --- Ventilador axial de 5 V, dos cables -------------------------------------
  // Llave con transistor, corte L6. El bundle de Wokwi no trae ventilador; el
  // `pb-motor` del circuito legado dibuja un motor de continua con escobillas, que
  // la revisión del ventilador (fila C7) deja afuera, y además la vista física no
  // lo carga. Dibujo mínimo: el marco cuadrado de 40 mm visto de frente, la boca
  // circular con el cubo y cuatro aspas, y los dos cables abajo: el rojo (+) a la
  // izquierda y el negro (−) a la derecha, como los describe la hoja de referencia
  // (Same Sky CFM-4010V-058-206: rojo +Vin, negro −Vin). Esquemático, no a escala.
  // Sin señales de alimentación: el + va a 5 V por un dato del catálogo, y el −
  // no va a masa sino al colector de la llave.
  definir('pb-ventilador', () => `
    <svg width="80" height="104" viewBox="0 0 80 104" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="4" width="72" height="72" rx="6" fill="#2b2b2b"/>
      <circle cx="11" cy="11" r="2.5" fill="#dfe6ee"/>
      <circle cx="69" cy="11" r="2.5" fill="#dfe6ee"/>
      <circle cx="11" cy="69" r="2.5" fill="#dfe6ee"/>
      <circle cx="69" cy="69" r="2.5" fill="#dfe6ee"/>
      <circle cx="40" cy="40" r="31" fill="#4a4a4a"/>
      <ellipse cx="40" cy="25" rx="7" ry="13" fill="#8a8a8a"/>
      <ellipse cx="40" cy="55" rx="7" ry="13" fill="#8a8a8a"/>
      <ellipse cx="25" cy="40" rx="13" ry="7" fill="#8a8a8a"/>
      <ellipse cx="55" cy="40" rx="13" ry="7" fill="#8a8a8a"/>
      <circle cx="40" cy="40" r="9" fill="#1c1c1c"/>
      <text x="40" y="42.5" font-size="6" fill="#eee" text-anchor="middle" font-family="sans-serif">5 V</text>
      <rect x="31" y="76" width="2" height="14" fill="#c0392b"/>
      <rect x="47" y="76" width="2" height="14" fill="#1c1c1c"/>
      <circle cx="32" cy="92" r="3" fill="#c0392b"/>
      <circle cx="48" cy="92" r="3" fill="#1c1c1c"/>
      <text x="32" y="103" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">+</text>
      <text x="48" y="103" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">−</text>
    </svg>`, [
    // La punta de cada cable: el <circle cy="92"> de x = 32 (rojo, +) y 48
    // (negro, −), con su signo debajo (<text> + / −).
    { name: '+', x: 32, y: 92, signals: [] },
    { name: '-', x: 48, y: 92, signals: [] },
  ]);

  // --- LM35 suelto, encapsulado TO-92 (LP), tres patas -----------------------
  // Decisión del dueño del 2026-12-05: «el LM35 no va a la sesión de placa con
  // un dibujo que tenga las patas en otro orden: o el dibujo muestra el orden
  // real con el nombre de cada pata, o el LM35 espera». Antes se prestaba el
  // módulo NTC del bundle (GND, VCC, OUT), que NO tiene el orden del LM35.
  //
  // Fuente (EXTRAÍDO): TI SNIS159H (rev. diciembre de 2017), p. 3, §5 «Pin
  // Configuration and Functions», figura «LP Package 3-Pin TO-92 (Bottom
  // View)»: la figura tiene la cara plana ARRIBA (el borde recto del
  // semicírculo) y, de izquierda a derecha, 1 = +VS, 2 = VOUT, 3 = GND. La tabla
  // «Pin Functions» de la misma página dice lo mismo (TO92: VOUT 2, GND 3, +VS 1).
  // sha256 del PDF: 889c0c94b03d4fb31ea9c6a0a9656594568d472c3f6898c31ae552118d23cbf1.
  //
  // De la vista inferior a la de frente (CALCULADO, geometría): parado el LM35
  // con las patas abajo y la cara plana hacia vos, llamá «derecha» a tu derecha.
  // Inclinalo alejando la punta de arriba, girando alrededor del eje
  // izquierda-derecha, hasta que las patas te apunten: ahora ves la vista
  // inferior. Ese giro no mueve la izquierda ni la derecha, y la cara plana, que
  // te miraba, queda arriba. O sea: la vista inferior CON LA CARA PLANA ARRIBA
  // (la de TI) tiene el mismo orden izquierda→derecha que la vista de frente con
  // la cara plana hacia vos. No se invierte. (Se invertiría si se girara
  // alrededor del eje vertical, porque entonces la cara plana quedaría abajo en
  // la vista inferior; no es el caso de la figura de TI.) Con la cuenta: mirando
  // de frente, adelante = +y, arriba = +z, derecha = adelante × arriba = +x;
  // mirando de abajo con la cara plana (−y) arriba de la imagen, adelante = +z,
  // arriba = −y, derecha = (+z) × (−y) = +x. La misma derecha.
  //
  // Dibujo: el cuerpo negro visto de FRENTE, la cara plana con «LM35» hacia el
  // que mira, las tres patas abajo (las de los costados abiertas, como vienen de
  // fábrica) y el nombre de cada pata debajo de su punta: +VS, VOUT, GND. Las
  // tres patas son del mismo metal: la función la dice el rótulo, no el color.
  // Esquemático, no a escala. La pieza real del aula no se comparó con esto.
  definir('pb-lm35', () => `
    <svg width="80" height="112" viewBox="0 0 80 112" xmlns="http://www.w3.org/2000/svg">
      <path d="M14 10 L20 4 L60 4 L66 10 L66 56 L14 56 Z" fill="#2b2b2b"/>
      <rect x="19" y="12" width="42" height="40" rx="2" fill="#3a3a3a"/>
      <text x="40" y="32" font-size="10" font-weight="bold" fill="#eee" text-anchor="middle" font-family="sans-serif">LM35</text>
      <text x="40" y="44" font-size="6" fill="#bbb" text-anchor="middle" font-family="sans-serif">cara plana</text>
      <polyline points="30,56 30,64 16,76 16,89" fill="none" stroke="#9e9e9e" stroke-width="2"/>
      <polyline points="40,56 40,89" fill="none" stroke="#9e9e9e" stroke-width="2"/>
      <polyline points="50,56 50,64 64,76 64,89" fill="none" stroke="#9e9e9e" stroke-width="2"/>
      <circle cx="16" cy="92" r="3" fill="#9e9e9e"/>
      <circle cx="40" cy="92" r="3" fill="#9e9e9e"/>
      <circle cx="64" cy="92" r="3" fill="#9e9e9e"/>
      <text x="16" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">+VS</text>
      <text x="40" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">VOUT</text>
      <text x="64" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">GND</text>
    </svg>`, [
    // La punta de cada pata: el <circle cy="92"> de x = 16 / 40 / 64, con su
    // nombre debajo (<text> +VS / VOUT / GND). Izquierda→derecha = TI p. 3.
    { name: '+VS', x: 16, y: 92, signals: [ALIM('VCC')] },
    { name: 'VOUT', x: 40, y: 92, signals: [] },
    { name: 'GND', x: 64, y: 92, signals: [ALIM('GND')] },
  ]);

  // --- Ultrasónico RCWL-1601 (Adafruit 4007), de frente, cuatro patas --------
  // Decisión del dueño del 2026-12-06, literal: «Del RCWL-1601: (a) en la 1,
  // dibujo propio que diga RCWL-1601». Antes se prestaba `wokwi-hc-sr04`, que
  // trae la serigrafía «HC-SR04» y el cristal ovalado del clásico: justo lo que
  // el docente mira para saber que NO tiene un RCWL-1601.
  //
  // Fuente del orden (EXTRAÍDO): foto de Adafruit 4007-07 («Top view», la placa
  // de frente con los cilindros hacia el que mira y las patas abajo;
  // https://cdn-shop.adafruit.com/970x728/4007-07.jpg, sha256
  // f7de36ce36ae04dc9e484547b33303289a4529124a0eaee882bb1aa6d01c49c2). La
  // serigrafía junto a cada pata dice, de izquierda a derecha, «Vcc», «Trig»,
  // «Echo», «Gnd»; arriba, entre los cilindros, «RCWL-1601». No hace falta dar
  // vuelta nada: la foto ya es la vista de frente que se dibuja acá.
  //
  // Dibujo: placa verde, los dos transductores (cilindros plateados con su
  // malla), «RCWL-1601» arriba, sin cristal entre los cilindros, y las cuatro
  // patas abajo con su nombre debajo de la punta. Las patas son del mismo metal:
  // la función la dice el rótulo, no el color. Esquemático, no a escala: en la
  // placa real las patas van juntas (2,54 mm) en el medio; acá se separan para
  // que cada nombre se lea. La pieza real del aula no se comparó con esto.
  definir('pb-rcwl1601', () => `
    <svg width="140" height="112" viewBox="0 0 140 112" xmlns="http://www.w3.org/2000/svg">
      <rect x="4" y="4" width="132" height="70" rx="3" fill="#1e9e4a"/>
      <circle cx="9" cy="9" r="2" fill="#dfe6ee"/>
      <circle cx="131" cy="9" r="2" fill="#dfe6ee"/>
      <circle cx="9" cy="69" r="2" fill="#dfe6ee"/>
      <circle cx="131" cy="69" r="2" fill="#dfe6ee"/>
      <text x="70" y="15" font-size="9" font-weight="bold" fill="#fff" text-anchor="middle" font-family="sans-serif">RCWL-1601</text>
      <circle cx="36" cy="44" r="24" fill="#c9cdd1"/>
      <circle cx="36" cy="44" r="19" fill="#3b3b3b"/>
      <circle cx="36" cy="44" r="19" fill="none" stroke="#6b6b6b" stroke-width="1" stroke-dasharray="2 2"/>
      <circle cx="36" cy="44" r="9" fill="#555"/>
      <circle cx="104" cy="44" r="24" fill="#c9cdd1"/>
      <circle cx="104" cy="44" r="19" fill="#3b3b3b"/>
      <circle cx="104" cy="44" r="19" fill="none" stroke="#6b6b6b" stroke-width="1" stroke-dasharray="2 2"/>
      <circle cx="104" cy="44" r="9" fill="#555"/>
      <rect x="22" y="70" width="96" height="6" fill="#222"/>
      <line x1="31" y1="76" x2="31" y2="89" stroke="#9e9e9e" stroke-width="2"/>
      <line x1="57" y1="76" x2="57" y2="89" stroke="#9e9e9e" stroke-width="2"/>
      <line x1="83" y1="76" x2="83" y2="89" stroke="#9e9e9e" stroke-width="2"/>
      <line x1="109" y1="76" x2="109" y2="89" stroke="#9e9e9e" stroke-width="2"/>
      <circle cx="31" cy="92" r="3" fill="#9e9e9e"/>
      <circle cx="57" cy="92" r="3" fill="#9e9e9e"/>
      <circle cx="83" cy="92" r="3" fill="#9e9e9e"/>
      <circle cx="109" cy="92" r="3" fill="#9e9e9e"/>
      <text x="31" y="106" font-size="7.5" fill="#333" text-anchor="middle" font-family="sans-serif">VCC</text>
      <text x="57" y="106" font-size="7.5" fill="#333" text-anchor="middle" font-family="sans-serif">TRIG</text>
      <text x="83" y="106" font-size="7.5" fill="#333" text-anchor="middle" font-family="sans-serif">ECHO</text>
      <text x="109" y="106" font-size="7.5" fill="#333" text-anchor="middle" font-family="sans-serif">GND</text>
    </svg>`, [
    // La punta de cada pata: el <circle cy="92"> de x = 31 / 57 / 83 / 109, con su
    // nombre debajo (<text> VCC / TRIG / ECHO / GND). Izquierda→derecha = foto
    // 4007-07 de Adafruit (Vcc, Trig, Echo, Gnd).
    { name: 'VCC', x: 31, y: 92, signals: [ALIM('VCC')] },
    { name: 'TRIG', x: 57, y: 92, signals: [] },
    { name: 'ECHO', x: 83, y: 92, signals: [] },
    { name: 'GND', x: 109, y: 92, signals: [ALIM('GND')] },
  ]);
})();
