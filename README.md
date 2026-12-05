<div align="center">

# Tecnia Bot 🤖⚡

**Asistente educativo de IA para enseñar Arduino y ESP32 en escuelas técnicas argentinas (programa INET).**

Habla en español, explica el *porqué* antes del código, comenta cada línea y traduce los errores técnicos a un lenguaje que se entiende. Pensado para **docentes y estudiantes con poca o nula experiencia** — en Windows se instala de un doble clic; los circuitos, fichas y hojas que genera funcionan sin internet (el chat sí necesita conexión). La API key gratis de Google es opcional para instalar y es lo que recomendamos para usarlo: ver [Instalación](#-instalación).

[![Versión](https://img.shields.io/github/v/release/programadores-obreros/Agente-editor-inet?label=versi%C3%B3n&color=6d28d9)](https://github.com/programadores-obreros/Agente-editor-inet/releases/latest)
[![CI](https://github.com/programadores-obreros/Agente-editor-inet/actions/workflows/ci.yml/badge.svg)](https://github.com/programadores-obreros/Agente-editor-inet/actions/workflows/ci.yml)
[![Instalador .exe](https://github.com/programadores-obreros/Agente-editor-inet/actions/workflows/build-installer.yml/badge.svg)](https://github.com/programadores-obreros/Agente-editor-inet/actions/workflows/build-installer.yml)
![Plataformas](https://img.shields.io/badge/plataformas-Windows%20%C2%B7%20Linux%20%C2%B7%20macOS%20(sin%20probar)-0b7285)
[![Licencia](https://img.shields.io/badge/licencia-GPLv3%20%2B%20CC%20BY--SA%204.0-blue)](#-licencia)

</div>

---

## ✨ ¿Qué hace?

- 🗣️ **Habla en español simple** — nada de jerga innecesaria, nunca asume que ya sabés.
- 🧑‍🏫 **Se adapta a vos** — pregunta si sos docente o alumno, y **te habla en tu género** (varón, mujer o no binario) con la concordancia correcta.
- 🎯 **Te guía un proyecto paso a paso** — materiales → concepto → cableado → código → seguridad → probar, un paso a la vez, y **recuerda en qué paso quedaste** para retomar la próxima sesión.
- 🔌 **Compila y carga a la placa** con PlatformIO, desde el mismo chat. Antes de cargar mira los pines del código (en ESP32 frena GPIO6 a GPIO11) y, si el circuito o la placa cambiaron desde la última carga, el checklist de seguridad es un paso obligado con cartel de OpenCode: lo contesta el docente (los botones están en inglés y una leyenda en español explica cada uno), y "Allow always" vale solo para ese cambio, en ese proyecto y en esa placa (cuando lo que cambió es la placa, pregunta siempre). Cargar solo funciona con el agente Tecnia Bot. Mira el código, no los cables: un componente cambiado en el mismo pin no lo nota. Con `opencode run`, sin pantalla, no hay a quién preguntar y no se carga.
- 🧰 **Dibuja circuitos visuales** con piezas reales (interactivos, funcionan sin internet) y un explicador de la protoboard.
- 🖨️ **Arma hojas para el aula** — materiales + conexiones + código comentado, listas para imprimir (Ctrl+P → PDF).
- 📄 **Trae 17 fichas A4 de Tecnia Lab** — una hoja por componente o concepto (LED, servo, relé, LDR, ultrasónico, PIR, DHT11, téster…). Pedísela y **te la abre en el navegador**, lista para repartir.
- ⚡ **Chequeo de seguridad antes de prender** — repasa lo crítico (los 3.3 V del ESP32, polaridad, cortos) para no quemar la placa.
- 📟 **Abre el monitor serial en una ventana** — ver los datos de la placa y mandarle teclas, sin escribir comandos. [Guía](docs/monitor-serial.md)
- 🇦🇷 **Traduce los errores** de compilación del inglés al español, con la solución paso a paso.
- ❓ **Manual de ayuda** — `/ayuda` abre un micro-sitio de onboarding (offline) con ejemplos y el catálogo de los 15 proyectos.

### 🔒 Privacidad de menores (Ley 25.326)

En las PCs de escuela una cuenta la comparten muchos chicos. Por eso Tecnia Bot distingue **tres modos**:

| Modo | Quién usa la compu | ¿Guarda el nombre? |
|------|--------------------|--------------------|
| **personal** | una sola persona | sí |
| **grupo** | pocas personas conocidas que rotan | sí, a cada una |
| **aula** | muchos alumnos anónimos | **no** — ni nombre ni género |

El **progreso** (nivel, proyectos hechos) se guarda como *"lo hecho en esta compu"*, no ligado a un alumno identificado.

---

## 🛠️ Tecnologías

Tecnia Bot se apoya en herramientas abiertas y estándar. Nada es a medida cuando ya existe algo bueno.

| Tecnología | Para qué |
|------------|----------|
| **[OpenCode](https://opencode.ai)** | La plataforma de agente sobre la que se monta la capa educativa (MIT). |
| **Big Pickle** (gratis, sin cuenta) | El modelo de lenguaje por defecto cuando no hay API key (`opencode/big-pickle`), servido por [OpenCode Zen](https://opencode.ai/zen). Gratis **por tiempo limitado**; mientras dure esa etapa, OpenCode puede usar las conversaciones para mejorar el modelo — ver [Instalación](#-instalación). |
| **Google Gemini 3.5 Flash-Lite** (gratis) | El modelo del agente cuando hay una API key de Google (`google/gemini-3.5-flash-lite`), vía la free tier de [Google AI Studio](https://aistudio.google.com/apikey). Se fija la versión explícita (no un alias `-latest`): un alias cambia solo, sin quedar registrado en ningún commit (ver CHANGELOG 0.3.63). El modelo **no** vive en el frontmatter del agente sino en `opencode.json` → `agent.tecnia-bot.model`, que escribe el instalador: OpenCode mezcla los agentes `.md` **encima** del JSON, así que un `model:` en el `.md` pisaría la elección. Detalle en [docs/api-key-google.md](docs/api-key-google.md). |
| **[Bun](https://bun.sh)** | Runtime de OpenCode: las herramientas del agente corren sobre Bun. |
| **TypeScript** | Las 11 herramientas del agente (`proyecto-fisico`, `vista-fisica`, `platformio`, `circuito`, `imprimible`, `ficha`, `ayuda`, `actualizar`, `perfil`, `memoria`, `clave`) y el Project Engine (`opencode/nucleo/`). |
| **[PlatformIO](https://platformio.org)** | Compila y carga el firmware a la placa real. |
| **Arduino UNO / ESP32** | El hardware objetivo del programa INET. |
| **[Wokwi Elements](https://github.com/wokwi/wokwi-elements)** (MIT) | Las piezas realistas de los circuitos visuales. |
| **HTML · CSS · JS puro** | El micro-sitio de ayuda y los circuitos — **offline, sin framework ni CDN** (funciona con `file://`). |
| **[Inno Setup](https://jrsoftware.org/isinfo.php)** | El instalador `.exe` de Windows (un doble clic, sin admin). |
| **[Scoop](https://scoop.sh)** | Gestor de paquetes que usa el bootstrap en Windows para instalar OpenCode, Python y Node.js sin permisos de administrador. |
| **Node.js** (`node --test`) | Los smoke tests corren con Node puro, sin dependencias. |
| **GitHub Actions** | CI (tests en cada push) + build del `.exe` en cada tag. |

---

## 🚀 Instalación

> 🪟 **¿Usás Windows y no sos desarrollador?** Descargá **[`Instalar-Tecnia-Bot.exe`](https://github.com/programadores-obreros/Agente-editor-inet/releases/latest)** de la última versión → doble clic → Siguiente → Siguiente → Finalizar. Instala TODO solo (Scoop, OpenCode, Python, PlatformIO, Node.js y Tecnia Bot), **sin permisos de administrador**. **Leé la última pantalla**: dice si quedó instalado, si quedó instalado pero incompleto, o si no quedó; en los dos últimos casos la salida es **"Reparar Tecnia Bot"** en el menú inicio. Guía paso a paso (todavía sin capturas): [instalación en Windows](docs/instalacion-windows.md).

### ⭐ Instalación fácil (recomendada)

Un solo comando instala **todo**: OpenCode + PlatformIO + Tecnia Bot (en Windows, además, Scoop, Python y Node.js). El bootstrap detecta lo que ya tengas y solo instala lo que falte. Al final dice, componente por componente, qué comprobó que anda: "¡Todo listo!" sale solo si comprobó los tres.

```bash
# Linux — sin sudo. Tienen que estar antes: curl y python3.
# macOS: los scripts están escritos para funcionar ahí, pero todavía NO se probó
# en una Mac real. Leé docs/instalacion-macos.md antes.
bash install/bootstrap.sh
```
```powershell
# Windows (clic derecho → "Ejecutar con PowerShell", o en una terminal)
powershell -ExecutionPolicy Bypass -File install\bootstrap.ps1
```

> 🔑 **La API key es opcional para instalar.** El instalador te la pregunta cada vez que lo corrés a mano (si ya hay una guardada, ofrece cambiarla y con Enter la deja como está) y decide el modelo según lo que hagas:
>
> - **Sin API key** (Enter): Tecnia Bot usa **Big Pickle** (`opencode/big-pickle`), el modelo gratuito de OpenCode. No hace falta cuenta ni login. Es gratis **por tiempo limitado**, y ⚠️ mientras dure esa etapa **OpenCode puede usar lo que se escribe en el chat para mejorar el modelo**: no pongas datos personales ni nombres de alumnos en la conversación.
> - **Con API key de Google** (gratis, sin tarjeta, sacala en [aistudio.google.com/apikey](https://aistudio.google.com/apikey)): usa **Gemini 3.5 Flash-Lite**, con cuota propia y sin esa cláusula. Pegala cuando el instalador te la pida: antes de guardarla en tu compu la prueba contra Google, y si Google la rechaza no la guarda.
>
> ⚠️ **Lo que recomendamos es la key.** El 25 de septiembre de 2026 registramos que Big Pickle, sin cuenta, había dejado de contestar (decisión [D-06](docs/decisiones.md)), y desde entonces no volvimos a comprobarlo. El instalador igual deja configurado Big Pickle si no ponés key; si al primer mensaje ves un error, no rompiste nada: sacá la key gratis y corré "Reparar Tecnia Bot" (Windows) o `bash install/install.sh` (Linux).
>
> Podés cambiar después: conseguí la key y corré **"Reparar Tecnia Bot"** (menú inicio en Windows) o `bash install/install.sh`; o, con el bot andando, escribí `/clave`. El instalador vuelve a elegir el modelo en cada corrida.

> 📖 Guías paso a paso (drivers USB + permisos del puerto serial + conectar la API key): [Windows](docs/instalacion-windows.md) · [Linux](docs/instalacion-linux.md) · [macOS (sin probar en una Mac real)](docs/instalacion-macos.md) · [Chromebook (en prueba)](docs/instalacion-chromebook.md) · [todo sobre la API key de Google — cómo conseguirla y qué hacer si deja de andar](docs/api-key-google.md) · para quien instala en muchas máquinas: [códigos de salida del instalador](docs/codigos-de-salida-instalador.md)

### 🔧 Instalación manual (avanzada)

Si ya tenés **OpenCode** y **PlatformIO Core**, copiá solo la capa de Tecnia Bot:

```bash
bash install/install.sh                                        # Linux (macOS: sin probar)
powershell -ExecutionPolicy Bypass -File install\install.ps1   # Windows
```

La capa se copia a la config global de OpenCode (`~/.config/opencode/`), así que queda disponible en **cualquier carpeta** donde abras OpenCode.

---

## 💻 Usar Tecnia Bot

1. **En Windows:** abrí **Tecnia Bot** desde el menú inicio (o el escritorio). Trabaja en la carpeta `Tecnia Bot` de tus Documentos.
   **En Linux:** abrí una terminal en cualquier carpeta y escribí `opencode`.
2. **Arranca directamente en Tecnia Bot** — vas a ver su logo violeta. El instalador lo deja como agente por defecto, así que no hace falta apretar Tab. Si alguna vez abre en otro agente, apretá **Tab** hasta `tecnia-bot`: quiere decir que el instalador no pudo escribir la configuración (lo avisa al final, con "instalado CON AVISOS") y conviene volver a correrlo.
3. Escribí `hola` y dejate guiar.

Probá:

- *"¿cómo prendo un LED con Arduino?"* — te explica el concepto y te da el código comentado.
- *"quiero armar el semáforo paso a paso"* — te guía el proyecto completo y recuerda dónde quedaste.
- *"armame el circuito de riego con higrómetro, relé y bomba"* — te dibuja un circuito visual interactivo.
- *"abrí el monitor serial"* — ventana para ver los datos de la placa y comandarla con el teclado.
- *"dame algo para repartir del LDR"* — te abre la ficha A4 en el navegador, lista para imprimir.
- `/ayuda` — resumen de uso + manual/onboarding en el navegador.
- `/diagnostico` — verifica tu entorno (OpenCode, PlatformIO, la placa).
- `/actualizar` — trae el último release publicado desde GitHub (verifica lo que bajó antes de instalarlo).
- `/clave` — ve, **prueba contra Google** y cambia la API key de esta computadora (o te deja seguir sin key, con Big Pickle). Nunca muestra la key.

---

## 🧩 ¿Cómo funciona?

Tecnia Bot es una **capa educativa** que se instala **encima de [OpenCode](https://opencode.ai)** — no lo reemplaza ni lo modifica. Agrega:

- **1 agente** (`tecnia-bot`) — el prompt pedagógico, en español.
- **11 herramientas** — `proyecto-fisico` (operaciones sobre el proyecto físico, vía el Project Engine), `vista-fisica` (abre la vista física viva en el navegador), `platformio` (compilar/cargar), `circuito` (visuales), `imprimible` (hojas de aula), `ficha` (abre las fichas A4 de Tecnia Lab), `ayuda` (manual), `actualizar` (auto-update de la capa), `perfil` (modo aula/grupo/personal + género), `memoria` (progreso de la compu) y `clave` (ver, probar contra Google y cambiar la API key de esta compu).
- **21 bases de conocimiento** (skills) — ver abajo.
- **5 comandos** — `/diagnostico`, `/reparar`, `/actualizar`, `/clave`, `/ayuda`.
- **Identidad de marca** — un plugin liviano que pone el logo de Tecnia Bot en el splash + un tema violeta.

### Los 15 proyectos INET

El skill `proyectos-inet` tiene los **15 proyectos refactorizados** (Saberes Digitales / INET-EDUCAR): cada uno con sus niveles, pinout exacto UNO/ESP32, cableado, código clave y *gotchas* verificados. Así el bot guía cualquiera de los 15 sin depender de internet.

**Los 21 skills:** `placas` · `arduino` · `esp32` · `educabot` · `sensores` · `actuadores` · `modulos-avanzados` · `errores-comunes` · `errores-del-bot` · `gotchas-hardware` · `checklist-seguridad` · `diagramas-conexion` · `circuitos-visuales` · `paginas` · `comunicacion-serial` · `librerias` · `fichas` · `diseno-curricular` · `proyectos-inet` · `proyecto-guiado` · `archify`

---

## 📁 Estructura del repo

```
├── opencode/               # La capa educativa (esto es lo que se instala)
│   ├── agent/              # El agente: tecnia-bot.md
│   ├── tool/               # 11 herramientas .ts (proyecto-fisico, vista-fisica, platformio, circuito, imprimible, ficha, ayuda, actualizar, perfil, memoria, clave)
│   ├── nucleo/             # Project Engine: IR, catálogo, placas, operaciones, motor transaccional, persistencia
│   ├── vista-fisica/       # Proyección de la IR a la vista física y lógica (Blockly), y su cliente web
│   ├── servidor/           # Servidor HTTP local (127.0.0.1) de la vista física
│   ├── skills/             # 21 bases de conocimiento
│   ├── command/            # Comandos: /diagnostico, /reparar, /actualizar, /clave, /ayuda
│   ├── plugins/            # tecnia-logo.tsx: marca en el splash + aviso de versión nueva; tecnia-idioma.ts: saca el plan en inglés que filtra el modelo
│   ├── themes/             # tecnia-violet.json: tema violeta de marca
│   └── tecniabot-web/      # Biblioteca visual (piezas Wokwi), pinouts.json y el micro-sitio de /ayuda (sitio/)
├── install/                # bootstrap.{sh,ps1} (todo-en-uno) e install.{sh,ps1} (solo la capa)
├── installer/              # tecnia-bot.iss (Inno Setup) + branding del .exe
├── scripts/                # Guardias y utilidades de desarrollo (manifest de fichas, seguridad, notas de release)
├── tests/                  # Smoke tests (Node puro, sin dependencias)
├── docs/                   # Guías de instalación + capturas
├── ejemplos/               # Sketches de ejemplo (blink, servo-teclado — UNO y ESP32)
└── .github/workflows/      # CI (tests) + build del .exe
```

---

## 🧪 Desarrollo

Los tests corren con **Node puro** (sin instalar dependencias) y también en cada push vía GitHub Actions.

**Los cuatro chequeos, y los cuatro tienen que dar verde antes de un commit:**

```bash
pnpm test              # la suite (o: node --test tests/*.test.mjs)
pnpm typecheck         # tsc --noEmit sobre los tools y los plugins
pnpm fichas:check      # las 17 hojas A4 contra MANIFEST.sha256
pnpm seguridad:check   # que ningún proyecto con partes móviles, calor o red
                       # eléctrica se quede sin su bloque de seguridad
```

`seguridad:check` es un guardián, no un linter de estilo: si agregás un proyecto a
`opencode/skills/proyectos-inet/proyectos/` que mencione un servo, un motor, calor o
220 V, **falla el PR** hasta que tenga su bloque `> ⚠️ **SEGURIDAD:**` — o una exención
explícita con su motivo, si el riesgo no es real. Corre también en el CI, junto con la
validación del frontmatter de las skills y la compilación del instalador con ISCC.

> ⚠️ **Los tests NO se pueden correr en paralelo entre sí**: usan rutas temporales con
> nombre fijo y dos corridas simultáneas se pisan, dando rojos falsos. Si delegás trabajo
> a varios agentes a la vez, que editen en paralelo pero que la suite la corra uno solo.

> ⚖️ **El gestor de paquetes del proyecto es `pnpm`.** `npm`, `npx` y `yarn` no
> se usan en ningún repo de Tecnia Lab. Para correr un binario suelto:
> `pnpm dlx <paquete>`, nunca `npx`.

Para agregar un componente al armador de circuitos o un skill nuevo: `opencode/tool/circuito.ts` (registro `COMPONENTES`) y `opencode/skills/`.

¿Vas a publicar una versión? El procedimiento completo, de punta a punta, está en
[`docs/publicar-release.md`](docs/publicar-release.md).

**Antes de "arreglar" algo que parezca raro, mirá [`docs/decisiones.md`](docs/decisiones.md).** Ahí están las decisiones que se tomaron a propósito, con su costo medido y su criterio de revisión —por ejemplo, por qué el instalador pesa 7,4 MB y no 2,6—. Si algo está así porque se decidió, conviene saberlo antes de cambiarlo.

---

## 📌 Estado

🚀 **v0.7.1 — Arreglo: Tecnia Bot ya no da por terminado un LED conectado de más, ni lo dibuja sin su resistencia.** Si ya tenés la 0.7.0, bajá este instalador y corrélo encima. De la 0.7.0: **Tecnia Bot guarda las últimas 10 versiones de cada proyecto en tu cuenta.** Le preguntás «¿qué versiones anteriores tiene?», te las muestra con la fecha, la compu y qué tenía cada una, y volvés a la que quieras: la que había no se pierde, pasa al historial. Y al empezar a charlar te avisa si desde otra compu guardaste una versión más nueva, sin traer ni cambiar nada. **Probado conversando con Tecnia Bot contra una plataforma de prueba con el mismo código que la publicada; todavía no en una notebook real.** Si ya tenés una versión anterior, bajá este instalador y corrélo encima. De la 0.6.0: **Tecnia Bot aprendió a guardar tus proyectos en tu cuenta de Tecnia Lab.** Con el circuito armado le pedís «guardalo en mi cuenta», y después lo ves en la plataforma con sus piezas y sus reglas, le escribís notas y lo volvés a abrir desde cualquier compu con Tecnia Bot. No guarda por su cuenta ni pisa nada sin preguntar: si desde otra compu guardaron algo más nuevo, te lo dice y elegís vos. En las compus del aula no guarda en la cuenta de nadie. También: sensor ultrasónico HC-SR04 en ESP32, con su divisor de dos resistencias y reglas por distancia. **Probado en una notebook real con Windows 10 y una cuenta real: guardar, listar, verlo en la plataforma y escribirle notas. Abrir desde otra compu y la papelera se probaron sólo contra una plataforma de prueba, y el ultrasónico no se probó con un sensor real.** Si ya tenés una versión anterior, bajá este instalador y corrélo encima. De la 0.5.0: **Tecnia Bot aprendió a programar por intención.** Le contás qué querés que haga el circuito ("que prenda una luz roja cuando hace calor y una verde cuando está fresco"), te pregunta lo que le falta, arma el proyecto y el programa sale solo: no lo escribe el modelo, lo genera Tecnia Bot a partir del proyecto, así que el que ves es el que se compila y el que se carga. Todo se ve en una ventana con el circuito, las reglas en palabras, los bloques y el código, y tocando un bloque se marcan sus líneas. Por ahora programa el ESP32 DevKit con DHT22, DHT11, pulsador, interruptor y LED. También: podés vincular tu cuenta de Tecnia Lab y ver de un vistazo si está vinculada, y en Windows las letras ya no se llenan de signos de pregunta. **Probado en una notebook real con Windows 10; cargar el programa a una placa de verdad no se llegó a probar en esa prueba.** Si ya tenés una versión anterior, bajá este instalador y corrélo encima. De la 0.4.11: En Windows, la primera vez que lo abrías la ventana quedaba en negro mientras bajaba unos archivos: unos 20 segundos con buena conexión, más de un minuto con la red de la escuela, y para siempre si en la computadora había un OpenCode más nuevo. Ahora el instalador deja eso resuelto antes de terminar, y si no pudo, lo dice. Si la computadora ya tenía otro OpenCode, lo reemplaza por el que usa Tecnia Bot: primero baja el suyo y recién después saca el otro. Si ya tenés la 0.4.10, bajá este instalador y corrélo encima. De la 0.4.10: **instalar en Windows vuelve a funcionar.** Desde el 11 de noviembre de 2026 el instalador no podía bajar OpenCode en ninguna computadora nueva y terminaba en "OpenCode NO ARRANCA": el repositorio de Scoop del que lo bajaba pasó a OpenCode 2 y dejó de ofrecer la versión con la que se prueba Tecnia Bot. Ahora el instalador trae escrito de dónde bajarla y ya no depende de eso. Si te pasó con la 0.4.9, bajá este instalador y corrélo encima. De la 0.4.9: **el instalador dice cómo quedó de verdad.** En Windows, la última pantalla ya no dice "¡Tecnia Bot quedó instalado!" si por detrás algo falló: dice si quedó bien, si quedó incompleto o si no quedó, y en los tres casos qué hacer. Si una descarga está bloqueada por la red de la escuela, instala igual todo lo demás. En una cuenta con tilde o ñ ("Dirección", "Muñoz"), reinstalar ya no rompe la configuración. Desinstalar eligiendo borrar los datos personales los borra de verdad, y avisa si no pudo. Una key de Google que no se pudo probar ya no pisa a la que andaba. Y en Linux el instalador instala Tecnia Bot aunque falte una dependencia, y sólo dice "¡Todo listo!" si lo comprobó. Se probó en una máquina virtual con Windows 10 y en las pruebas automáticas de Windows, Linux y macOS; todavía no en una notebook de aula. De la 0.4.8: **antes de cargar un circuito nuevo, el docente confirma el checklist de seguridad en un cartel, y el bot revisa los pines del código.** Si el circuito cambió desde la última carga, OpenCode muestra el cartel "¿Revisaste el circuito?" con lo que cambió y una leyenda en español debajo de los botones; en un ESP32, GPIO6 a GPIO11 frenan la carga, y los pines solo de entrada, las lecturas analógicas que el WiFi pisa o los pines de arranque se avisan al compilar. Y el bot ya no le muestra al docente su plan en inglés. De la 0.4.7: **si a una computadora le faltan las herramientas de ESP32 o Arduino UNO, el bot avisa en 3 minutos y no en 15**, y le dice al docente cómo conseguirlas: con buena red, "Reparar Tecnia Bot" o volver a correr el instalador (`/actualizar` no las baja), o traerlas en un pendrive a la carpeta exacta que le indica. El registro de la instalación ahora anota también la descarga de las herramientas. De la 0.4.6: **la primera compilación ya no se pasa un cuarto de hora descargando en clase.** El instalador baja de una vez las herramientas de ESP32 y Arduino UNO (más de 1 GB), y si una compilación se corta por tiempo el bot ya no la reintenta solo. De la 0.4.5: **el bot ya no se queda trabado esperando una respuesta que no llega.** Si la conexión con el modelo se corta en el medio, a los 60 segundos OpenCode corta el pedido y lo reintenta solo, en vez de quedar pensando para siempre. De la 0.4.4: **en Windows, el instalador ya no dice que OpenCode no arranca cuando sí arranca.** Desde fines de septiembre, una instalación nueva en Windows terminaba con *"OPENCODE NO ARRANCA"* aunque OpenCode andaba perfecto: Scoop, el programa que lo instala, cambió el nombre de un archivo y el instalador lo seguía buscando con el nombre viejo. Ahora reconoce los dos. Y en Windows, igual que en Linux desde la 0.4.3, **con key de Google el título de la charla usa el mismo Gemini que el bot**. De la 0.4.3: **actualizar en Linux ya no te borra archivos.** Del resto, todo lo de la 0.4.2: **el chequeo de seguridad ahora mira al pibe, no sólo a la placa.** Hasta acá el repaso de *antes de dar corriente* cuidaba el hardware —los 3,3 V del ESP32, la polaridad, los cortos— y **no decía una palabra de los 220 V**. Ahora, **si hay un enchufe en la historia el chequeo se activa**, y lo primero que pregunta no es por la placa: desenchufado, lado de red cableado por un adulto, sin cobre a la vista, y el relé con amperaje suficiente. Esas cuatro **bloquean**. Además **los quince proyectos avisan del riesgo físico**, no sólo del eléctrico: las hélices del dron, la barrera contra su tope, las paletas a 1500 rpm, el gatillo del pulverizador, y el radiador que **quema al tacto** aunque los 220 V estén bien resueltos. **El desinstalador ya ofrece borrar los datos personales** —perfil, memoria y key— para la notebook que se dona o se reasigna (Ley 25.326); antes los conservaba siempre, sin preguntar. Y se cerró una contradicción que confundía: **`analogWrite` en ESP32 sí existe**; la documentación decía que no porque ninguna versión de plataforma estaba fija. Ahora están **fijadas exactas**, así que dos alumnos con el mismo código obtienen **el mismo binario**, instalen el día que instalen. Del resto, todo lo de la 0.4.1: **dibuja tu Sensor Shield** con sus ternas —y te avisa que de las tres filas la de abajo (`S`) es la señal, porque la sigla "SVG" engaña—, el **ultrasónico con shield va al zócalo `URF01`**, y arma el esquema en **Arduino UNO** con su riel de 5 V y sus 220 Ω. Sabe qué placas puede programar y **frena con las que no**: diez soportadas —Arduino UNO (con Sensor Shield o IO Expansion), ESP32, ESP8266, **Educablocks UNO**, **Educabot Bhoot** y **Mis Ladrillos**— más ocho que reconoce y nombra sin improvisarles un `board =`. Pregunta la placa con un menú, y antes lo acorta mirando qué hay enchufado. Encuentra PlatformIO aunque no esté donde siempre y fija la versión de Python. Conoce los kits de **Educabot** con los datos del libro oficial. Funciona de punta a punta en **Windows y Linux**, validado end-to-end en Windows 10 real. **En macOS no se probó nunca en una Mac real**: los scripts de instalación están escritos para funcionar ahí, y la [guía de macOS](docs/instalacion-macos.md) dice qué falta comprobar. Hay una [guía para Chromebook](docs/instalacion-chromebook.md) — nadie la probó todavía, contanos en el [issue #16](https://github.com/programadores-obreros/Agente-editor-inet/issues/16). Con una API key gratis de Google usa Gemini; el modelo gratuito de respaldo de OpenCode hoy no contesta (ver [D-06](docs/decisiones.md)), así que la key es el camino. Compila y carga a hardware, **dibuja y simula circuitos** (el sensor mueve un slider y el actuador responde al umbral), guía proyectos con memoria, arma hojas para imprimir, trae las 17 fichas A4 de Tecnia Lab y un onboarding offline (`/ayuda`). Con instalador `.exe` de un doble clic, auto-actualización, smoke tests y CI en verde.

**Pendiente:**
- Firmar el `.exe` — hoy sin firma, Windows muestra el aviso de SmartScreen (se saltea con *"Ejecutar de todas formas"*) y, en Windows 11 con **Control Inteligente de Aplicaciones** activado, directamente **bloquea la instalación sin opción de saltear** (confirmado con un caso real del equipo). La firma gratuita se pidió a [SignPath Foundation](https://signpath.org/) el 2026-08-12 y **la rechazaron el 2026-09-01**: no por el programa, sino porque el proyecto todavía no tiene la visibilidad pública que piden (se puede volver a pedir). Hoy **no hay ninguna firma en trámite**. Ver issue [#4](https://github.com/programadores-obreros/Agente-editor-inet/issues/4).
- Prueba en aula real.

---

## 📄 Licencia

Tecnia Bot usa **licencia doble**, según el tipo de archivo:

- **Código** (`opencode/tool/*.ts`, `install/*.{sh,ps1}`) → **GPLv3** ([`LICENSE`](LICENSE)).
- **Contenido educativo** (skills, agente, comandos, docs `.md`) → **CC BY-SA 4.0** ([`LICENSE-CONTENT`](LICENSE-CONTENT)).

Ambas son *copyleft*: si modificás y redistribuís, compartí tus cambios bajo la misma licencia — para que las mejoras vuelvan a la comunidad educativa.

> Tecnia Bot se instala **junto a** OpenCode (MIT), no lo incluye ni lo modifica; por eso las licencias no se pisan.

**Terceros:** la biblioteca visual incluye [Wokwi Elements](https://github.com/wokwi/wokwi-elements) (MIT), redistribuida en `opencode/tecniabot-web/` con su licencia original (`LICENSE-wokwi-elements`). La vista lógica usa [Blockly](https://github.com/google/blockly) 13.3.0 (Apache-2.0), vendorizado en el mismo directorio (`blockly_compressed.js`, `blockly-es.js`, `LICENSE-blockly` y `BLOCKLY-VERSION.md` con origen y hashes); sirve sólo como vista, sin generadores ni CDN.

---

<div align="center">

**[Tecnia Lab](https://tecnialab.net.ar/tecnia-bot)** · Material educativo para escuelas técnicas argentinas · Programa INET

</div>
