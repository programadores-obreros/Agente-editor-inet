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

  // --- Familia A: contactos secos sueltos, dos patas, sin polaridad ----------
  // Regla del dueño (sesión de placa del 2026-12-06, fijada con el LM35): «o el
  // dibujo muestra el orden real con el nombre de cada pata, o […] espera». Un
  // alumno copia lo que ve. Antes estas cuatro se dibujaban con piezas prestadas
  // del bundle: el módulo de inclinación de TRES patas (VCC sin cable) y el
  // pulsador de cuatro, rotulado con otro nombre.
  //
  // Las cuatro son un contacto pasivo de dos patas (revisión firmada CK-FAMILIA-A,
  // texto base: «de dos terminales, sin alimentación»), así que las dos patas son
  // intercambiables: ninguna hoja les da nombre. Cada pata lleva debajo el nombre
  // del terminal del catálogo que se le conecta, con el rótulo del alumno
  // (`pedagogia-es-AR.ts`: «señal» y «GND»). Qué pata va a cuál es una elección
  // del dibujo, no una regla eléctrica: dadas vuelta andan igual. Ninguna lleva
  // señal de alimentación (no se conectan a ningún riel). Esquemáticos, no a
  // escala; la pieza real del aula no se comparó con ninguno.

  // Inclinación SW-520D suelto (fila A1). Fuente (EXTRAÍDO): XKB SW-520DS-AB12G
  // (lcsc-sw520d-a.pdf, sha256 46a64c1b…101d): tubo cilíndrico de Ø5,2 × 12,5 mm
  // cerrado de un lado (la «tapa») y, del otro, un tapón de goma por el que salen
  // las DOS patas, a 2,4 mm: la del centro es el «guide pin» dorado y la otra sale
  // del tubo, corrida del centro (vista de punta de la misma hoja). La hoja dice que
  // cierra cuando la punta de la pata DORADA queda más de 10° por debajo de la
  // horizontal: por eso la dorada se pinta dorada y se rotula, aunque para conectar
  // dé lo mismo (A1-ORIENTACION-01 sigue abierta: que la del aula se porte así).
  // Dibujo: parado, la tapa arriba y las patas abajo, abiertas para que se lean.
  definir('pb-sw520d', () => `
    <svg width="80" height="112" viewBox="0 0 80 112" xmlns="http://www.w3.org/2000/svg">
      <rect x="22" y="6" width="26" height="52" rx="3" fill="#b8bec4"/>
      <rect x="22" y="6" width="26" height="7" rx="3" fill="#9aa1a8"/>
      <text x="35" y="21" font-size="5" fill="#333" text-anchor="middle" font-family="sans-serif">tapa</text>
      <text x="35" y="36" font-size="6" font-weight="bold" fill="#222" text-anchor="middle" font-family="sans-serif">SW-520D</text>
      <rect x="24" y="56" width="22" height="6" fill="#333"/>
      <polyline points="27,62 27,68 18,78 18,89" fill="none" stroke="#9e9e9e" stroke-width="2"/>
      <polyline points="35,62 35,68 50,78 50,89" fill="none" stroke="#d4a017" stroke-width="2"/>
      <text x="55" y="82" font-size="6" fill="#9a7b1c" font-family="sans-serif">dorada</text>
      <circle cx="18" cy="92" r="3" fill="#9e9e9e"/>
      <circle cx="50" cy="92" r="3" fill="#d4a017"/>
      <text x="18" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">GND</text>
      <text x="50" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">señal</text>
    </svg>`, [
    // La punta de cada pata: el <circle cy="92"> de x = 18 (la del tubo) y x = 50
    // (la dorada), con su nombre debajo. Sin polaridad: el par se puede invertir.
    { name: 'GND', x: 18, y: 92, signals: [] },
    { name: 'señal', x: 50, y: 92, signals: [] },
  ]);

  // Final de carrera (fila A2). Modelo exacto aprobado: microinterruptor de
  // palanca de DOS terminales, normalmente abierto (Adafruit 818; EXTRAÍDO de
  // adafruit-product-818.html, sha256 13335964…a235: «flat metal lever actuator
  // and two terminals. Normally they are not connected, when actuated they short
  // together»). Dos terminales del mismo contacto: sin polaridad. Lo que NO se
  // dibuja: el de tres terminales (C, NO, NC; SparkFun COM-13014), que la firma
  // cubre cableando C y NO. Ninguna fuente guardada dice en qué orden salen C, NO
  // y NC del cuerpo (A2-NO-NC-01: la serigrafía no se verificó en una pieza), y
  // dibujar tres lengüetas en un orden inventado es justo lo que la regla del
  // dueño prohíbe. Queda pendiente.
  // Dibujo: cuerpo negro, la palanca de metal arriba sobre el botón rojo, y las
  // dos lengüetas abajo con su agujero.
  definir('pb-final-de-carrera', () => `
    <svg width="80" height="112" viewBox="0 0 80 112" xmlns="http://www.w3.org/2000/svg">
      <rect x="36" y="16" width="8" height="8" fill="#b71c1c"/>
      <line x1="14" y1="22" x2="70" y2="8" stroke="#c0c4c8" stroke-width="3" stroke-linecap="round"/>
      <rect x="10" y="22" width="60" height="34" rx="2" fill="#222"/>
      <circle cx="17" cy="30" r="2.5" fill="#555"/>
      <circle cx="63" cy="30" r="2.5" fill="#555"/>
      <text x="40" y="44" font-size="6" fill="#eee" text-anchor="middle" font-family="sans-serif">final de carrera</text>
      <rect x="22" y="56" width="6" height="33" fill="#c9c9c9"/>
      <rect x="52" y="56" width="6" height="33" fill="#c9c9c9"/>
      <circle cx="25" cy="70" r="1.5" fill="#777"/>
      <circle cx="55" cy="70" r="1.5" fill="#777"/>
      <circle cx="25" cy="92" r="3" fill="#c9c9c9"/>
      <circle cx="55" cy="92" r="3" fill="#c9c9c9"/>
      <text x="25" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">señal</text>
      <text x="55" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">GND</text>
    </svg>`, [
    // La punta de cada lengüeta: el <circle cy="92"> de x = 25 / 55, con su nombre debajo.
    { name: 'señal', x: 25, y: 92, signals: [] },
    { name: 'GND', x: 55, y: 92, signals: [] },
  ]);

  // Reed (fila A3). Modelo exacto aprobado: ampolla de vidrio de dos patas,
  // normalmente abierta (Hamlin MDSR-4, SparkFun COM-08642). Fuente (EXTRAÍDO):
  // sparkfun-reed-8642.html (sha256 58f7ecfd…a53e): «glass-enclosed SPST reed
  // switch … with straight leads», «Termination Style: Axial», «Contact Form:
  // SPST», «Normally Open». Axial: una pata sale por cada punta de la ampolla. Dos
  // láminas que se superponen sin tocarse adentro (se tocan con un imán cerca).
  // Sin polaridad. Dibujo: la ampolla acostada y cada pata doblada hacia abajo
  // LEJOS del vidrio (doblarla pegada puede rajarlo, riesgo de la fila A3).
  definir('pb-reed', () => `
    <svg width="90" height="112" viewBox="0 0 90 112" xmlns="http://www.w3.org/2000/svg">
      <text x="45" y="24" font-size="7" fill="#333" text-anchor="middle" font-family="sans-serif">reed</text>
      <polyline points="24,37 12,37 12,89" fill="none" stroke="#9e9e9e" stroke-width="2"/>
      <polyline points="66,37 78,37 78,89" fill="none" stroke="#9e9e9e" stroke-width="2"/>
      <rect x="22" y="30" width="46" height="14" rx="7" fill="#e3f4fa" stroke="#8fb8c9" stroke-width="1"/>
      <line x1="24" y1="36" x2="49" y2="36" stroke="#7a7a7a" stroke-width="1.6"/>
      <line x1="41" y1="38.5" x2="66" y2="38.5" stroke="#7a7a7a" stroke-width="1.6"/>
      <circle cx="12" cy="92" r="3" fill="#9e9e9e"/>
      <circle cx="78" cy="92" r="3" fill="#9e9e9e"/>
      <text x="12" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">señal</text>
      <text x="78" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">GND</text>
    </svg>`, [
    // La punta de cada pata: el <circle cy="92"> de x = 12 / 78, con su nombre debajo.
    { name: 'señal', x: 12, y: 92, signals: [] },
    { name: 'GND', x: 78, y: 92, signals: [] },
  ]);

  // Boya (fila A4). Modelo exacto aprobado: Seeed Studio 311120001 «Water level
  // switch». Fuente (EXTRAÍDO): core-seeed-water-level-switch.md (sha256
  // 4ef48463…0078): reed adentro y un imán en el flotador, que sube o baja con el
  // líquido; cable de 40 cm. Dos cables (fila A4: «Boya de dos cables»), sin
  // polaridad. El color de los cables reales NO está en la fuente: se dibujan los
  // dos iguales, en gris, para no sugerir un rojo/negro que no se sabe.
  // Dibujo esquemático: la rosca con su tuerca arriba (por donde salen los
  // cables), el vástago, el flotador y el tope de abajo.
  definir('pb-boya', () => `
    <svg width="80" height="112" viewBox="0 0 80 112" xmlns="http://www.w3.org/2000/svg">
      <polyline points="37,12 37,5 14,5 14,89" fill="none" stroke="#555" stroke-width="2.5"/>
      <polyline points="43,12 43,5 66,5 66,89" fill="none" stroke="#555" stroke-width="2.5"/>
      <rect x="34" y="10" width="12" height="16" fill="#e0e0e0" stroke="#999" stroke-width="0.8"/>
      <rect x="28" y="20" width="24" height="6" fill="#cfcfcf" stroke="#999" stroke-width="0.8"/>
      <rect x="37" y="26" width="6" height="58" fill="#f2f2f2" stroke="#999" stroke-width="0.8"/>
      <rect x="26" y="44" width="28" height="24" rx="6" fill="#fafafa" stroke="#888" stroke-width="1"/>
      <text x="40" y="58" font-size="5.5" fill="#555" text-anchor="middle" font-family="sans-serif">flotante</text>
      <rect x="33" y="84" width="14" height="3" fill="#cfcfcf"/>
      <circle cx="14" cy="92" r="3" fill="#b87333"/>
      <circle cx="66" cy="92" r="3" fill="#b87333"/>
      <text x="14" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">señal</text>
      <text x="66" y="106" font-size="8" fill="#333" text-anchor="middle" font-family="sans-serif">GND</text>
    </svg>`, [
    // La punta pelada de cada cable: el <circle cy="92"> de x = 14 / 66, con su nombre debajo.
    { name: 'señal', x: 14, y: 92, signals: [] },
    { name: 'GND', x: 66, y: 92, signals: [] },
  ]);
})();
