# Changelog

Todas las versiones importantes de Tecnia Bot. Formato basado en [Keep a Changelog](https://keepachangelog.com/es/).

## [Unreleased]

## [0.7.1] — 2026-12-05

**Arreglo: Tecnia Bot ya no da por terminado un LED conectado de más, ni lo dibuja sin su resistencia.**

### Si ya tenés instalada una versión anterior

Bajá este instalador y corrélo encima: no hace falta desinstalar. Se conserva todo.

### Arreglado

- **Un LED con una conexión de más ya no queda «listo».** Si al armar el circuito quedaba unida al LED la señal de otro pin (en el ánodo o en el cátodo), el LED unido consigo mismo, o la señal de otro pin en la pata libre de su resistencia, Tecnia Bot lo daba por terminado y generaba el programa. En el último caso, además, la ventana del circuito dibujaba el pin directo al LED, sin la resistencia: si lo armabas como estaba dibujado, el LED quedaba sin protección. Ahora no lo da por terminado y explica: «El LED tiene algo unido de más. Va así y nada más: el pin a su propia resistencia, la resistencia al LED, y ninguna otra conexión.» Lo encontró una revisión independiente el 5 de diciembre de 2026 y venía de versiones anteriores. Un LED bien armado sigue igual: el programa que genera es exactamente el mismo.

### Qué se probó y qué no

- Se probó con las pruebas automáticas y con un script que arma los cinco casos; cada parte del arreglo se rompió a propósito para comprobar que las pruebas lo detectan. No se probó en una notebook ni con una placa.
- **Límite conocido:** dos resistencias seguidas entre el pin y el LED tampoco quedan «listas». Tecnia Bot nunca lo arma así solo, y la ventana del circuito no lo puede dibujar.

## [0.7.0] — 2026-12-05

**Tecnia Bot ahora guarda las últimas 10 versiones de cada proyecto en tu cuenta: le preguntás «¿qué versiones tiene?» y volvés a la que quieras sin perder ninguna. Y al empezar a charlar te avisa si desde otra compu guardaste algo más nuevo.**

### Si ya tenés instalada una versión anterior

Bajá este instalador y corrélo encima: no hace falta desinstalar. Tu perfil, tu memoria, tu cuenta vinculada y tus proyectos guardados se conservan.

### Nuevo

- **Volver a una versión anterior de un proyecto guardado.** Pedile a Tecnia Bot «¿qué versiones anteriores tiene mi proyecto?» y te muestra las que hay (se guardan las últimas 10), la más nueva primero, con la fecha, la compu desde donde se guardó y qué tenía cada una. Elegís una y le decís «volvé a la versión 3»: la abre en la carpeta y la guarda en la cuenta como una versión nueva. No se pierde nada: la que había pasa al historial. Antes de reemplazar el circuito de la carpeta tiene los mismos cuidados que al abrir un proyecto: si lo de la carpeta no está guardado, avisa y pregunta, y deja una copia de seguridad en la compu. La versión la elegís vos: el bot no elige por su cuenta.
- **Al empezar a charlar, Tecnia Bot te avisa si en tu cuenta hay una versión más nueva del proyecto de esta carpeta.** Pasa cuando guardaste cambios desde otra compu: antes te enterabas recién al guardar, con un conflicto. Te dice cuándo y desde qué compu se guardó, y nada más: no trae ni cambia nada. Si querés la versión de la cuenta, se la pedís. Lo dice una sola vez, en su primera respuesta. Si no hay cuenta vinculada, no hay conexión o la plataforma tarda más de 5 segundos, no dice nada.

### Arreglado

- **Tecnia Bot ya no inventa por qué un proyecto volvió de la papelera.** Si mandabas un proyecto a la papelera desde el chat, lo recuperabas desde la plataforma y le pedías la lista, el bot lo mostraba bien pero suponía una causa falsa («puede que la lista tarde en refrescarse») y ofrecía sacarlo de la papelera, cosa que no sabe hacer. Ahora dice lo que pasó: lo restauraste desde la plataforma. Se vio el 4 de diciembre de 2026 probando la 0.6.0 en una notebook real.

### Qué se probó y qué no

- **El historial y el aviso se probaron conversando con Tecnia Bot, en nuestras máquinas, contra una plataforma de prueba con el mismo código que la publicada** (5 de diciembre de 2026): ver las versiones, volver a la 1 sin perder la que había, y el aviso en una charla nueva desde otra compu, sin repetirlo en el mensaje siguiente. Esa prueba encontró dos detalles de redacción que se corrigieron antes de publicar.
- **Todavía no se probó en una notebook real contra la plataforma de verdad.** Es la próxima prueba.
- **El historial no es retroactivo.** Empieza con el primer guardado después del 5 de diciembre de 2026 a las 15 h: ese guardado conserva la versión que reemplaza, y las anteriores a ésa no están.
- **El historial no se ve en la plataforma web**, a propósito: se mira y se usa desde Tecnia Bot.

### Interno

- **El conflicto que el bot arma después de releer el proyecto ahora trae el nombre y el resumen**, igual que el que manda la plataforma. Hoy el bot no los muestra; lo encontró la prueba contra la plataforma de prueba.
- **Si el modelo llama a la herramienta de proyectos sin el campo de la acción, la respuesta le dice cuál falta.** En la prueba el modelo lo escribió en inglés y se quedó repitiendo el mismo error.
- **Pruebas del historial contra la plataforma de prueba** (`tests/plataforma-historial-integracion.test.mjs`), que se corren aparte con la plataforma levantada.

## [0.6.0] — 2026-12-04

**Tecnia Bot aprendió a guardar tus proyectos en tu cuenta de Tecnia Lab: le pedís «guardá mi proyecto», lo ves en la plataforma con sus piezas y sus reglas, le escribís notas, y lo volvés a abrir desde cualquier compu que tenga Tecnia Bot.**

### Si ya tenés instalada una versión anterior

Bajá este instalador y corrélo encima: no hace falta desinstalar. Tu perfil, tu memoria y tu cuenta vinculada se conservan. Si ya habías vinculado la compu con tu cuenta, no hay que vincularla de nuevo.

### Nuevo

- **Guardá un proyecto en tu cuenta.** Con el circuito armado, pedile «guardalo en mi cuenta» y decile qué nombre ponerle. El bot no inventa el nombre ni guarda por su cuenta: lo hace sólo cuando se lo pedís. Hace falta tener la compu vinculada con tu cuenta de Tecnia Lab (eso ya se podía desde la 0.5.0). Entran hasta 30 proyectos.
- **Miralo en la plataforma.** En tu perfil de Tecnia Lab, pestaña Tecnia Bot, hay una sección nueva: «Mis proyectos guardados». Cada proyecto muestra la placa, las piezas, si está completo y qué hace, con las mismas palabras que ves en Tecnia Bot. Desde ahí le cambiás el nombre, le escribís notas, lo mandás a la papelera, lo recuperás o lo borrás del todo. El circuito no se edita en la web: se arma y se cambia en Tecnia Bot.
- **Abrilo desde otra compu.** Pedile «¿qué tengo guardado?» y después «abrí el semáforo». Abrir un proyecto reemplaza el circuito de la carpeta, así que si lo que hay ahí no está guardado, el bot avisa y pregunta antes. Y cuando reemplaza, deja una copia de seguridad del circuito anterior en esa compu.
- **Si guardaste desde dos compus, no pisa nada sin preguntarte.** Cuando en la cuenta hay una versión más nueva que la de la carpeta, el bot no guarda: te dice cuándo y desde qué compu se guardó la otra, y elegís vos entre quedarte con la de la carpeta, guardarla aparte con otro nombre, o traer la de la cuenta.
- **La papelera no es borrar.** Un proyecto mandado a la papelera se puede recuperar desde la plataforma durante 30 días. El bot te dice hasta qué fecha, y nunca dice «lo borré».
- **En las compus del aula, no.** Si la compu está en modo aula, los proyectos son del grupo y no se guardan en la cuenta de nadie. Esta función es para la compu del docente.
- **El bot te avisa cuando el vínculo con tu cuenta está por vencer.** Cada vínculo dura 180 días. Cuando le preguntás por tu cuenta y faltan 14 días o menos, te dice la fecha. Y si la cuenta deja de responder, ya no inventa el motivo: dice que venció sólo cuando lo sabe.
- **Sensor ultrasónico HC-SR04 en ESP32.** El bot lo arma con su divisor de dos resistencias en la pata Echo (el sensor devuelve 5 V y la placa trabaja con 3,3 V), acepta reglas por distancia —por ejemplo, «mientras haya algo a menos de 20 cm, encender el LED»— y genera el programa sin librerías. En Arduino UNO todavía no genera programa.
- **Podés pedirle una página con tu lista de proyectos**, para proyectar o imprimir. Es una foto del momento: si guardás otro proyecto, pedísela de nuevo.

### Arreglado

- **La guía de seguridad decía que un calefactor de 2000 W estaba «al borde» para el relé de placa. Está pasado.** El relecito azul (SRD-05VDC-SL-C) suele tener impreso 10A, pero su hoja de datos da 7 A para 240 V de alterna, y el calefactor tira unos 9. Ahora la guía toma 7 A como techo (unos 1500 W) y dice que para un calefactor hace falta un contactor. La hoja que se leyó es una copia alojada por un tercero, no la del fabricante: por eso el número elegido es el más prudente. Tecnia Bot no arma circuitos con relé por su cuenta; esto es lo que contesta cuando le preguntan.

### Qué se probó y qué no

- **Probado en una notebook real con Windows 10, con una cuenta real de Tecnia Lab** (4 de diciembre de 2026): guardar un proyecto, pedirle la lista, verlo en la plataforma con sus piezas y sus reglas, y escribirle una nota desde la web.
- **Probado sólo en nuestras máquinas, contra una plataforma de prueba** (3 de diciembre de 2026): abrir el proyecto desde otra compu, el aviso cuando hay una versión más nueva, la copia de seguridad al abrir, y mandar a la papelera. Anduvo, pero todavía nadie lo hizo con la plataforma de verdad. Tampoco se probó en real cambiar el nombre ni recuperar de la papelera desde la web.
- **La limpieza automática de la papelera corre por primera vez el 5 de diciembre de 2026.** Al publicar esta versión todavía no se la había visto funcionar.
- **El ultrasónico no se probó con un sensor y una placa reales.** El programa compila, pero nadie midió una distancia con él. Si lo usás en el aula y algo no anda, contanos.
- **Cargar el programa a una placa de verdad sigue sin probarse en nuestra notebook de prueba**, igual que en la 0.5.0.
- **El instalador sigue sin firma.** Windows puede mostrar el cartel azul de «Windows protegió su PC»: tocá «Más información» y «Ejecutar de todas formas». Con la 0.5.0, el antivirus de Windows llegó a marcar el instalador por error durante un día; Microsoft lo revisó y lo dio por limpio. Puede volver a pasar con un instalador nuevo.

### Qué hay que saber

- **Todavía no hay historial de versiones.** Cada vez que guardás, la versión nueva reemplaza a la anterior en la cuenta. Si necesitás conservar una, guardala aparte con otro nombre.
- **Las notas se escriben en la plataforma, no en el bot.** El bot no las ve ni las cambia.
- **Si dos pestañas de la plataforma le cambian el nombre al mismo proyecto, queda el último.** No se pierde ningún circuito.

### Interno

- **Guardar proyectos se hizo en dos mitades, con un contrato escrito entre el bot y la plataforma.** Antes de exponerlo hubo ocho auditorías cruzadas, hechas por revisores a los que no se les dio la opinión de quien escribió el código, y las pruebas de cada lado se verificaron rompiendo el código a propósito para ver que fallaran. La plataforma contesta «ocupada» en vez de un error cuando le llegan muchos pedidos juntos, y el bot dice eso mismo, sin dar nada por guardado. Queda escrito, sin conectar todavía, el aviso automático de «hay una versión más nueva en la cuenta» al abrir la carpeta.
- **El antivirus de Windows puede marcar el instalador de la 0.5.0 como si fuera un virus. No lo es.** Pasa porque el instalador es nuevo y todavía no está firmado: Microsoft Defender desconfía de los instaladores sin firma que poca gente bajó. En nuestras pruebas, bajarlo e instalarlo funcionó, Tecnia Bot quedó andando, y lo que el antivirus se llevó después fue el instalador de la carpeta de Descargas, no el programa. Si a vos te bloquea la descarga, avisanos. El día de la publicación cambiamos el instalador por otro compilado del mismo código creyendo que eso lo arreglaba; una hora después el antivirus marcó ese también. La solución es firmar el instalador, y el trámite está en curso. Quedó escrito en `docs/antivirus-marca-el-instalador.md`.
- **La firma gratuita del instalador no está en trámite: la habían rechazado.** Los documentos decían que la solicitud a SignPath Foundation seguía en revisión. No era así: SignPath la rechazó el 1 de septiembre de 2026, porque el proyecto todavía no tiene la visibilidad pública que piden, y nadie había vuelto a mirar el correo. Quedó corregido en el `README`, en `docs/publicar-release.md` y en `docs/antivirus-marca-el-instalador.md`, con las alternativas que se averiguaron y un límite: firmar ayuda, pero no garantiza que el antivirus deje de marcar el instalador.
- **Se le avisó a Microsoft que su antivirus se equivoca con el instalador de la 0.5.0.** El 1 de diciembre de 2026 se reportó el falso positivo por el formulario de Microsoft para desarrolladores, con el mismo archivo que bajan los docentes. Está en revisión y todavía no contestaron. Si sale bien, arregla ese instalador, no los de las versiones que vengan: para eso sigue haciendo falta la firma, y ese mismo día se le consultó a Certum (un certificado pago, 49 euros por año) si lo emiten a alguien que vive en Argentina. No se compra nada hasta que contesten. El paso a paso del reporte quedó en `docs/antivirus-marca-el-instalador.md`, sección «Cómo se le reporta a Microsoft».
- **Microsoft contestó que el instalador de la 0.5.0 está limpio, y el antivirus dejó de marcarlo.** El mismo 1 de diciembre de 2026 cerraron el reporte: sus escáneres no detectan nada en ese archivo. Ese día, en la notebook donde había saltado la alarma, el instalador se bajó de la página y se instaló sin ningún cartel. No está resuelto para siempre: se probó en una sola compu y por unos minutos, y la próxima versión es otro archivo que arranca de cero. Sigue haciendo falta la firma. El detalle está en `docs/antivirus-marca-el-instalador.md`, sección «Qué contestó Microsoft».
- **Tecnia Bot manda a la plataforma un pedido por vez.** Todo pedido que lleva la sesión del docente espera a que conteste el anterior. Varios a la vez con la misma sesión competían por el contador del límite de frecuencia de la plataforma (segundos de demora y, una vez, un error 500 en su emulador). Vale dentro de un Tecnia Bot abierto; dos abiertos en la misma compu todavía pueden mandar a la vez.

## [0.5.0] — 2026-11-30

**Tecnia Bot aprendió a programar por intención: le contás qué querés que haga el circuito, él arma el proyecto y el programa sale solo. Lo ves en una ventana con el circuito, las reglas en palabras, los bloques y el código, todo diciendo lo mismo.**

### Si ya tenés instalada una versión anterior

Bajá este instalador y corrélo encima: no hace falta desinstalar. Tu perfil, tu memoria y tu cuenta vinculada se conservan.


### Nuevo

- **Le contás qué querés que haga el circuito, y Tecnia Bot escribe el programa.** Por ejemplo: "quiero que prenda una luz roja cuando hace calor y una verde cuando está fresco". El bot te pregunta lo que le falta (con qué sensor, cuántos grados es "calor": no inventa los números), arma el proyecto con la placa, las piezas, los pines y las reglas, y el programa sale solo. A eso lo llamamos programar por intención. Cada regla es una frase: "Mientras la lectura de temperatura del DHT22 sea mayor a 28 °C, el LED está encendido".
- **El programa no lo escribe el modelo: lo genera Tecnia Bot a partir del proyecto.** El mismo proyecto da siempre el mismo programa, y es exactamente el que se ve en la ventana, el que se compila y el que se carga. Si cambiás un número en una regla, el programa se vuelve a generar solo.
- **Podés pedirle que lo compile y que lo cargue a la placa.** "Compilá el programa" lo compila y te dice si compiló; no afirma que está en la placa hasta haberlo cargado. Por ahora programa la placa ESP32 DevKit, con sensores de temperatura y humedad DHT22 y DHT11 (módulo Gravity), pulsador, interruptor y LED. Con otra placa u otra pieza te dice con su nombre qué es lo que todavía no programa.
- **Un cuadradito te dice de un vistazo si tu cuenta de Tecnia Lab está vinculada.** Está al lado del nombre del modelo, abajo del cuadro donde escribís. Gris: no hay cuenta en esta compu. Amarillo: hay una cuenta guardada pero no se pudo comprobar (sin internet, por ejemplo). Verde, con tu nombre: Tecnia Lab acaba de confirmar que es tu cuenta. En modo aula no muestra el nombre, y tu correo no aparece nunca.
- **En Windows, la pantalla de inicio te dice cómo pegar y copiar.** En esa ventana el texto se pega con Ctrl+Shift+V (Ctrl+V pega imágenes) y, para copiar, hay que seleccionar y apretar Ctrl+C. No es lo que uno espera, así que ahora está escrito.
- **Podés vincular Tecnia Bot con tu cuenta de Tecnia Lab.** Es para docentes, con la cuenta que ya tenés en la plataforma. Pedíselo al bot ("quiero vincular Tecnia Bot con mi cuenta de Tecnia Lab"): se abre el navegador, entrás con tu cuenta y escribís en la página el código de seis números que te muestra el bot. La contraseña se escribe sólo en el navegador, nunca en el chat.
- **Tu memoria de progreso puede viajar con vos.** Con la cuenta vinculada podés pedirle al bot que guarde en tu cuenta la memoria de esta compu ("guardá mi memoria en mi cuenta") y que la traiga en otra ("traé mi memoria"). Sólo lo hace cuando se lo pedís. Si en la cuenta y en la compu hay memorias distintas, te muestra las dos y elegís vos: nunca pisa una sin preguntar.
- **Desde tu perfil en la plataforma, pestaña "Tecnia Bot",** ves qué recuerda el bot de vos y en qué compus está vinculado, y podés cortarle el acceso a cualquiera o borrar la memoria.
- **Cerrar la sesión desde el bot** ("cerrá mi sesión de Tecnia Lab") la cierra en la plataforma y la borra de la compu. El bot te dice por separado qué pasó en cada lado.
- **La ventana del circuito se lee de arriba abajo, en tres pasos, y se puede imprimir.** Arriba dice qué hace el circuito, con las reglas en palabras, y si el proyecto está completo. Después vienen, en orden, "Mirá cómo se conecta", "Decidí qué hace" y "Mirá el código", y al final los avisos, cada uno con su etiqueta escrita (no sólo un color). Los cables de alimentación van siempre en rojo y los de masa en negro punteado, y la leyenda nombra los de tu placa. Los bloques de las reglas tienen los mismos colores que la entrada y la salida del esquema. Hay modo oscuro, que se acuerda de tu elección, y un botón para imprimir o guardar como PDF: sale en claro, apaisada, sin botones y con los cables sobre sus pines. Antes eran secciones sueltas, sin un orden de lectura, y no había una forma pensada de imprimirla.
- **El bot arma páginas para leer, repartir o proyectar: una guía de clase, un apunte, la consigna de un trabajo práctico, el resumen de la clase.** Salen con el mismo diseño de Tecnia Bot —encabezado, índice de secciones, modo oscuro y un botón para imprimir o guardar como PDF— y quedan en tu carpeta. El bot te pregunta lo que le falta (el tema, el curso o la placa), te cuenta qué partes va a tener, y cuando está lista te ofrece abrirla: no se abre sola. Los pines y las conexiones los copia del proyecto, del circuito que armó o de la ficha del proyecto del INET; si no los tiene, la página va sin conexiones y lo dice. El código del proyecto no va en la página: sigue estando en la ventana del circuito. Si no la puede guardar, te dice por qué en palabras simples: falta permiso en la carpeta, o el disco está lleno. Antes, para una guía o una consigna no había más que el texto del chat, o una hoja pensada para otra cosa.
- **Los bloques muestran cómo está armado el programa.** En "Decidí qué hace", los bloques tienen ahora dos partes: "al iniciar", con lo que el programa prepara una sola vez cuando arranca la placa (cada pieza, en qué pin está, si es entrada o salida y cómo arranca), y "por siempre", con las reglas adentro, que es lo que el programa repite sin parar. Antes las reglas iban sueltas y esa forma se veía recién en el código. Los bloques se agrandan o se achican para ocupar el ancho de la ventana. Lo probamos en una notebook con Windows con la primera versión; los últimos ajustes (tamaño, forma de las reglas, textos) todavía no.
- **Tocás un bloque y se marcan sus líneas en el código; tocás una línea y se marca su bloque.** Sirve para ver que el bloque y el programa dicen lo mismo. Vale tocar el bloque o cualquiera de sus casilleros. Arriba de los bloques dice en qué líneas está, con un botón para ir; debajo del código, de qué bloque sale. El código lleva número de línea y, con el teclado, las flechas lo recorren línea por línea.
- **Arriba del código podés ver qué pieza es cada nombre.** El programa nombra las piezas y las reglas con un código (`cmp-12`, `beh-28`), y con cuatro LED no se sabía cuál era cuál. Arriba del programa hay un renglón para abrir, "¿Qué es cmp-12? Los nombres que usa el código", con la lista: "cmp-12 es «DHT22»", "beh-28 es la regla 1", y también "setup es «al iniciar»" y "loop es «por siempre»". El programa no cambia. La primera versión la vimos en la notebook; ésta, plegable, sólo en un navegador de escritorio.

### Arreglado

- **En Windows, las letras ya no se llenan de signos de pregunta.** A mitad de una charla, al pegar algo o abrir el navegador, la ventana cambiaba de letra y los bordes y las tildes salían como "?". Ahora Tecnia Bot vuelve a poner la letra buena cuando eso pasa. Y el cartel que aparece al abrirlo muestra el robot de Tecnia Bot.
- **El bot ya no usa emojis en la charla.** Esa ventana de Windows no los dibuja: cada uno salía como un cuadradito con un signo de pregunta, y parecía un error. Los colores de los cables los escribe con la palabra ("rojo", "negro").
- **El bot te habla sin sus palabras de adentro.** Decía cosas como "cero motivos bloqueantes" o "APLICADO — revisión 26→27". Ahora dice "ya quedó en el proyecto", y cuando te cuenta cómo está el proyecto usa las mismas palabras que la ventana ("El proyecto está completo", "Todavía le falta algo"). Lo que NO se pudo hacer te lo sigue diciendo con todas las letras.
- **El botón "Ir a esas líneas" se ve.** Al tocar un bloque aparecía un enlace finito que casi no se notaba. Ahora es un botón violeta.
- **Debajo de cada regla ya no dice "Rango declarado en el catálogo".** Dice "Tecnia Bot considera que este sensor mide de 0 a 60 °C".
- **La ventana del circuito ya no pierde el permiso para cambiar el proyecto.** Si tocabas un enlace del menú de arriba ("Decidí qué hace", por ejemplo) y después recargabas la página, la ventana se seguía viendo bien pero ya no dejaba cambiar un pin ni una regla: decía que se había abierto "sin la llave de la sesión". Ahora la pestaña recuerda la llave mientras está abierta. Lo vimos en un navegador de escritorio; falta la notebook.
- **Con muchas reglas, el recuadro de los bloques ya no las corta.** Medía siempre lo mismo y, con cuatro reglas, mostraba dos y media. Ahora crece con lo que tiene adentro. Lo medimos con cuatro y con seis reglas en un navegador de escritorio; falta verlo en la notebook.
- **Cuando no hay programa, Tecnia Bot dice por qué.** Si el proyecto está armado con una placa o una pieza que esta versión todavía no programa, la ventana lo dice con su nombre ("todavía no programa la placa «Arduino UNO». Por ahora programa: «ESP32 DevKit»"), y el bot te dice lo mismo. Antes la ventana decía sólo que "no sabe programar este proyecto" y el bot contestaba con un código interno.
- **El bot ya puede leer las guías de los proyectos.** Al pedirle la guía de un proyecto (el semáforo, por ejemplo), el bot no podía abrir la ficha y contestaba sin ella. Pasaba en todas las versiones anteriores.
- **El bot no puede escribir archivos `.html` ni `.svg` por su cuenta.** La regla ya estaba, pero otra la pisaba: en vez de estar prohibido, preguntaba. Las páginas y los dibujos salen sólo de sus herramientas.
- **El paso del código se llama igual en todos lados.** El bot decía "sección Código" y la ventana "Mirá el programa". Ahora los dos dicen "Mirá el código".
- **El indicador de arriba de la ventana del circuito ya no dice "conectado".** Se leía como "la placa está conectada", y lo que dice es si la ventana sigue enganchada con Tecnia Bot. Ahora dice "Ventana al día" o "Ventana sin conexión"; cuando se corta, la explicación de qué hacer aparece debajo del encabezado.
- **"El proyecto está completo" ya no se lee como "listo para cargar".** Con una UNO, la ventana decía arriba que el proyecto estaba completo y, más abajo, que todavía no había programa: parecía una falla. "Completo" habla del montaje y de las reglas, y sigue igual. Ahora la tarjeta "Cómo está" suma un renglón sobre el programa: si el de esta revisión ya está generado, lo dice; si todavía no hay, lo dice y te lleva al paso 3, "Mirá el código". Mientras se está actualizando, o si no se pudo pedir, no dice nada: nunca afirma que hay programa sin haberlo recibido.
- **Con un Arduino UNO, el esquema ya no habla del ESP32.** Las zonas de la ventana del circuito decían "Lo que el ESP32 lee" y "Lo que el ESP32 maneja" aunque el proyecto fuera de una UNO. Ahora nombran la placa de tu proyecto ("Lo que lee la placa Arduino UNO") y, si todavía no elegiste placa, dicen "la placa".
- **Si cambiás un pin en la ventana del circuito y se corta la conexión con el bot, la ventana te lo dice y deja el pin como estaba.** Antes no decía nada y el selector se quedaba mostrando el pin nuevo, que nunca se había guardado: el alumno cableaba lo que veía.
- **El instalador ya no dice "listo" si no pudo bajar las herramientas de las placas.** Al instalar se bajan el compilador y las librerías de ESP32 y Arduino UNO, que pesan más de 1 GB. Si esa descarga fallaba (sin buena red, o con menos de 3 GB libres), el instalador avisaba en el medio y terminaba igual con "LISTO!" en Windows y "¡Todo listo!" en Linux y macOS. Te enterabas en clase, en la primera compilación. Ahora, al terminar, busca esas herramientas en el disco: si faltan, cierra diciendo que Tecnia Bot quedó instalado pero incompleto, nombra cuáles faltan y en qué carpeta las buscó, y te dice cómo bajarlas ("Reparar Tecnia Bot" en Windows, o volver a correr el instalador en Linux y macOS, con buena red).
- **La hoja para imprimir ya no pierde los pines.** Cuando una conexión traía más de una flecha o dos puntos, la hoja se quedaba con el principio y tiraba el resto. "LED: Ánodo (+) → GPIO4 (con 220Ω), Cátodo (−) → GND" salía impreso como "LED | Ánodo (+)", sin el número de pin, y "GPIO18 → 220Ω → LED rojo" salía sin el LED. Es la hoja que el alumno lleva a la mesa. Ahora cada conexión llega entera: el nombre del componente en la primera columna y todo lo demás en la segunda.
- **La hoja para imprimir te dice siempre dónde quedó guardada.** Antes, si el navegador no llegaba a abrirse, el bot decía igual "te la abrí" y no había forma de encontrarla.
- **El bot ya no te manda a reinstalar PlatformIO por una carpeta mal escrita.** Si la carpeta del proyecto no existía, o era un archivo, el bot contestaba "PlatformIO no está instalado" y proponía repararlo, que son varios minutos y una descarga. Ahora dice que no encuentra la carpeta y cuál buscó. Y si PlatformIO está pero no se puede ejecutar, lo dice con el motivo en vez de darlo por no instalado.
- **El bot ya no dice "no hay ninguna placa conectada" cuando en realidad no pudo mirar.** Si la lista de puertos USB fallaba o tardaba demasiado, el bot afirmaba que no había placa y vos revisabas un cable que estaba bien. Ahora distingue: "no encuentro ninguna placa" sólo cuando pudo mirar y no hay, y "no pude ver los puertos" cuando no pudo.
- **El circuito ya no pone un sensor analógico en un pin que no puede leerlo.** Si pedías a mano, por ejemplo, el potenciómetro en GPIO23 del ESP32, el bot lo dibujaba ahí y decía "listo": ese pin no tiene conversor analógico y la lectura no mide nada. Ahora lo pasa a un pin que sí sirve y te dice por qué. Lo mismo con GPIO37 y GPIO38, que existen en el chip pero no salen a ningún pin de la placa.
- **"Mega con sensor shield" ya no sale dibujado como un Arduino UNO.** Si nombrabas una placa que el bot no sabe dibujar junto con la palabra "shield", armaba el circuito de un UNO y decía que no le habías dicho la placa. Ahora te dice que esa placa no la dibuja. Y acepta que le escribas "Arduino UNO" o "ESP32 DevKit", que antes rebotaba.
- **Con la instalación dañada, el circuito lo dice en vez de entregarte una página vacía.** Si la biblioteca de piezas había quedado en cero bytes, el bot decía "listo" y la página mostraba la tabla sin ninguna pieza.
- **El modo aula ya no depende de cómo esté escrito.** Si alguien editaba el perfil a mano y ponía "Aula" o "AULA" en vez de "aula", la compu dejaba de contar como compartida: el bot guardaba el nombre del alumno y dejaba vincular la cuenta del docente. Ahora los reconoce igual.
- **El perfil y la memoria no aceptan datos partidos en varios renglones.** Son archivos que el bot lee en cada sesión, renglón por renglón. Un dato con un salto de línea adentro podía agregar renglones que no eran suyos. Ahora el bot no lo guarda y te pide que se lo pases en un solo renglón.
- **El bot ya no te dice que sólo dibuja circuitos para ESP32.** Hace rato que dibuja también el Arduino UNO, pero una instrucción vieja le hacía contestar que con un UNO había que armar el cableado a mano. Ahora te pregunta la placa y dibuja la tuya. Lo que sigue igual: los circuitos ya armados (el semáforo, la estación meteorológica) son sólo de ESP32, y hay componentes que en UNO todavía no se dibujan.
- **Textos que decían una cosa mientras el bot hacía otra.** La ayuda prometía abrir el circuito solo, y ya no se abre sin que lo pidas. Si el manual no está instalado, el bot lo dice en vez de mandarte a abrir un archivo que no existe. Y el diagnóstico, cuando falta PlatformIO, te ofrece instalarlo desde el bot en vez de mandarte sólo al menú inicio.
- **El LCD en ESP32 ya no trae un cartel que contradice al dibujo.** El circuito lo conecta a 5 V, GND, SDA y SCL, y en la misma hoja decía que eso no se hace nunca. Ahora el plano y el texto dicen lo mismo: va a 5 V, con una aclaración. El adaptador que el display trae soldado atrás puede dejar los dos cables de datos en 5 V, y esos pines del ESP32 son de 3,3 V. Por eso el bot te pide medirlos con el téster y, si marcan cerca de 5 V, poner un conversor de nivel en el medio. La aclaración ahora también te llega por el chat, no sólo en la hoja.
- **"Reparar" ya no dice "listo" si la reparación no salió bien.** Cuando le pedías al bot que reparara, después sólo miraba si PlatformIO estaba en el disco. Si el instalador terminaba incompleto o con un error, igual contestaba "listo, ya se puede compilar y cargar". Ahora lee cómo terminó el instalador: dice "listo" sólo si terminó bien, y si quedó incompleto, falló, se cortó por tiempo o lo cancelaste, te lo dice con esas palabras.
- **El diagnóstico ya no dice "listo para usar" si faltan las herramientas de las placas.** Lo decía con sólo ver PlatformIO y una placa enchufada, aunque la primera compilación tuviera que bajar más de 1 GB. Ahora informa si las herramientas de ESP32 y Arduino UNO están, y si faltan te ofrece bajarlas.

### Qué hay que saber

- **Hay un solo proyecto por compu.** Si le pedís al bot que empiece uno nuevo, el anterior se borra y no queda copia. El bot te avisa antes de borrar.
- **Tecnia Lab guarda tu memoria de progreso, no el proyecto armado.** El proyecto (placa, piezas, pines y reglas) vive en la compu donde lo armaste.
- **Todavía no hay sensor de luz** entre las piezas que el bot sabe programar. Si se lo pedís, te lo dice y te ofrece una lámina de ejemplo.
- **El proyecto no guarda el color de cada LED:** los nombra "LED" y "LED 2". El rojo y el verde los elegís vos al armar.
- **El DHT22 se considera de 0 a 60 °C**, aunque el sensor mide también bajo cero. Con una regla "menor a −5 °C" la ventana te va a avisar que el número queda fuera de rango; el programa se genera igual.
- **En una compu de aula no se vincula.** Si el perfil de la compu está en modo aula, el bot no deja vincular una cuenta: esa compu la usan muchos chicos y la cuenta de un docente quedaría al alcance del que se siente después.
- **Cerrar la sesión no borra la memoria guardada en tu cuenta.** Sigue ahí para la próxima vez. Si querés borrarla, se hace desde tu perfil en la plataforma.
- **Si desinstalás Tecnia Bot eligiendo borrar los datos personales, se borra también la sesión guardada en la compu.** Eso no la cierra en la plataforma: el desinstalador te avisa que entres a tu perfil y cortes el acceso de esa compu.
- **El código de seis números sirve una sola vez y por cinco minutos.** Si lo escribís mal o tardás, hay que pedirle al bot que vincule de nuevo: sale un código distinto.
- **En una Windows recién estrenada, el navegador puede mostrar primero su pantalla de bienvenida.** La página de vincular está en esa misma ventana: hay que pasar la bienvenida.

### Qué se probó y qué no

**Probado en una notebook real con Windows 10, el 29 y 30 de noviembre de 2026**, con el instalador de esta versión, sin key (con Big Pickle) y en el navegador Brave: instalar encima de la versión anterior; la pantalla de inicio y la letra de la ventana; armar un proyecto desde cero contándole qué tiene que hacer (ESP32, DHT22 y dos LED, dos reglas de temperatura); que el programa se genere y que sea, letra por letra, el que se compila; compilarlo; la ventana del circuito con sus tres pasos, los bloques y el paso del bloque a sus líneas; cambiar un número en un bloque después de recargar la página; vincular la cuenta de Tecnia Lab contra la plataforma real y el cuadradito de la cuenta.

**No se probó cargar el programa a una placa de verdad.** La carga del programa generado está habilitada en Windows y pasa las pruebas automáticas, pero en esa prueba no había ninguna placa a mano. Si al cargar algo no anda, contanos qué te dijo el bot. Tampoco se probaron, de la cuenta de Tecnia Lab, guardar y traer la memoria ni cerrar la sesión en esa notebook; ni una notebook de aula sin permisos, ni Windows 11, ni Edge o Firefox, ni la impresión en papel.

**Lo que depende del modelo no se puede garantizar.** Que el bot no escriba un emoji o no use una palabra de adentro es una instrucción que se le da, y los modelos no siempre las cumplen. En la prueba las cumplió; si ves un cuadradito con un signo de pregunta en medio de una respuesta, es eso.

El aviso de las herramientas de las placas se probó ejecutando el instalador de Linux con descargas que fallan. En Windows no se probó una descarga que falla: sólo la instalación limpia, que es la que corre en la verificación automática.

Las páginas para leer o repartir se probaron con pruebas automáticas y con un pedido real en la notebook (la guía del semáforo). No se probó a fondo que el bot elija una página cuando corresponde y no la hoja del proyecto o el circuito. Tampoco un disco lleno o una carpeta sin permiso de verdad.

## [0.4.11] — 2026-11-21

**En Windows, Tecnia Bot ya no abre una ventana negra. Y si la computadora ya tenía otro OpenCode, el instalador lo reemplaza por el que usa Tecnia Bot, sin dejarte sin ninguno si la descarga falla.**

### Si ya tenés instalada la 0.4.10

Bajá este instalador y corrélo encima: no hace falta desinstalar nada. **"Reparar Tecnia Bot" no alcanza**, porque usa los archivos de la versión que ya tenés instalada.

### Corregido

- **Windows: la primera vez que abrís Tecnia Bot ya no queda la ventana en negro.** Al abrirlo por primera vez, OpenCode baja unos archivos de internet y no muestra nada hasta terminar. Con buena conexión eran unos 20 segundos; con la red de la escuela filtrada, o con el reloj de la computadora atrasado, la ventana quedaba negra entre uno y dos minutos, sin un cartel, y se repetía cada vez que la abrías hasta que una vez lograba bajar. Ahora esos archivos los deja puestos el instalador. Medido en una máquina virtual con Windows 11: abrir sin internet pasó de 71 segundos a 1.
- **Windows: si esos archivos no se pudieron bajar, el instalador lo dice.** La lista final tiene una línea nueva, "Arranque". Si quedó en amarillo, la instalación cierra como incompleta y avisa que la primera apertura va a necesitar internet y puede tardar; "Reparar Tecnia Bot" lo completa cuando haya conexión.
- **Windows: si la computadora ya tenía otro OpenCode, el instalador lo reemplaza por el de Tecnia Bot.** Hasta la 0.4.10, si ya había un OpenCode instalado con Scoop (por ejemplo la versión 2.x), Tecnia Bot quedaba funcionando sobre ese: con otro logo, sin el plugin de idioma y fuera de lo que se probó. Ahora el instalador primero baja el OpenCode de Tecnia Bot y comprueba que llegó entero; recién después saca el que había e instala el suyo. Si no pudo bajarlo, o si ese OpenCode está abierto en una ventana, no saca nada y el cierre dice por qué.
- **Windows: la base de datos de otro OpenCode ya no deja la ventana en negro.** Un OpenCode 2.x deja una base de datos que el de Tecnia Bot (1.18.18) no puede leer. Con esa base en la computadora, Tecnia Bot abría una ventana negra que no avanzaba nunca: en la prueba pasaron más de cuatro minutos sin una línea. Ahora el instalador la aparta: le cambia el nombre, con la fecha, y la deja en la misma carpeta. No la borra, y el cierre dice dónde quedó. Si no la puede apartar (por ejemplo, con OpenCode abierto), cierra como "ASÍ NO ABRE" y dice qué archivo renombrar.
- **Windows: el cierre ya no manda a "Reparar" cuando Reparar no arregla lo que falta.**
- **Windows: la instalación ya no muestra un error en rojo cuando todo va bien.** En una computadora donde Tecnia Bot se instalaba por primera vez, la ventana de instalación mostraba en el medio varios renglones rojos ("No se encuentra la ruta de acceso..."). No era una falla: era una revisión interna que miraba una carpeta antes de crearla. La instalación seguía y terminaba bien, pero asustaba.
- **Windows: al terminar de instalar se ve Tecnia Bot, no el navegador.** En la última pantalla del instalador, la casilla "Visitar la web de Tecnia Bot" ahora viene destildada. Con las dos tildadas, en una computadora recién estrenada el navegador abría su pantalla de bienvenida a pantalla completa y tapaba la ventana de Tecnia Bot. Si querés ver los primeros pasos, tildala o entrá a tecnialab.net.ar/tecnia-bot.

### Qué cambia para peor, y hay que saberlo

- **La instalación tarda alrededor de un minuto más.** Es el tiempo que antes se esperaba con la pantalla en negro.
- **Si ya tenías un OpenCode instalado con Scoop, este instalador te lo saca.** Tecnia Bot necesita su versión y Scoop no deja tener las dos. Tus conversaciones de ese OpenCode no se borran: quedan en la misma carpeta con otro nombre, pero ya no las vas a ver desde el programa. Si volvés a instalar tu OpenCode, Tecnia Bot vuelve a quedar sobre ese y hay que correr "Reparar Tecnia Bot".
- **Si se corta internet a mitad de la instalación, el instalador tarda más en terminar** (un minuto y medio en vez de 20 segundos en la prueba), porque intenta bajar esos archivos antes de rendirse. Nunca espera más de 3 minutos por esto.

### Qué no se probó

Una notebook de aula con esta versión. En Windows 10 la probó una persona del equipo y funcionó; las pruebas automáticas y las de máquina virtual fueron todas en Windows 11. Tampoco se probó en una computadora que tenga la aplicación de escritorio de OpenCode (queda pendiente). El instalador con su asistente se probó en una máquina virtual con Windows 11, pantalla por pantalla y con el teclado; no se probó el aviso de SmartScreen que aparece al bajarlo de internet, ni el botón Cancelar. El reemplazo se probó con un OpenCode 2.3.2 instalado por Scoop: no se probó con la aplicación de escritorio de OpenCode, ni con otras versiones, ni en computadoras con procesador ARM o sin AVX2. Queda un caso sin resolver: si después de sacar el OpenCode que había la instalación del nuevo falla, la computadora queda sin OpenCode hasta correr "Reparar Tecnia Bot" (que lo instala desde lo ya bajado, sin internet); el instalador lo avisa, pero no se pudo provocar en la prueba. Tampoco está probado que la ventana negra del aula del 17 de noviembre haya sido por esto: es una de las tres condiciones que la producen en la máquina virtual.

## [0.4.10] — 2026-11-17

**Instalar Tecnia Bot en Windows vuelve a funcionar. Desde el 11 de noviembre el instalador no podía bajar OpenCode y terminaba en "OpenCode NO ARRANCA", en cualquier computadora nueva. No era tu computadora ni tu red.**

### Corregido

- **Windows: el instalador vuelve a poder instalar OpenCode.** Tecnia Bot se prueba con una versión puntual de OpenCode (la 1.18.18) y el instalador se la pedía a Scoop, el programa que usa para bajar las dependencias. El 11 de noviembre Scoop pasó a ofrecer OpenCode 2 y dejó de poder entregar la 1.18.18: la descarga daba "(404) No se encontró" y la instalación terminaba con "OpenCode NO ARRANCA". Pasó en un aula, con los docentes delante. Ahora el instalador trae escrito de dónde se baja esa versión y con qué verificación, así que lo que cambie Scoop ya no lo afecta.
- **Windows: nunca se instala OpenCode 2 por las dudas.** OpenCode 2 no es compatible con esta versión de Tecnia Bot. Si la versión probada no se puede bajar, el instalador lo dice y no pone otra en su lugar.
- **Windows: los carteles ya no mandan a escribir un comando que no funciona.** El diagnóstico y la guía de instalación manual recomendaban `scoop install opencode@1.18.18`, que es justo lo que dejó de andar.

### Si te quedó "OpenCode NO ARRANCA" con la 0.4.9

Bajá este instalador y corrélo encima: no hace falta desinstalar nada. **"Reparar Tecnia Bot" no alcanza**, porque usa los archivos de la versión que ya tenés instalada, que es la que falla.

### Qué cambia para peor, y hay que saberlo

- **Si la computadora ya tiene otra versión de OpenCode, queda esa.** La 0.4.9 instalaba la versión probada al lado de la que hubiera. Scoop no permite hacer eso con el camino nuevo, así que el instalador deja la que estaba, te dice cuál es y avisa que no es la probada. No desinstala nada.

### Qué no se probó

Una notebook de aula, y una computadora que ya tuviera otra versión de OpenCode instalada.

## [0.4.9] — 2026-11-16

**El instalador ya no dice "listo" si no lo comprobó — en Windows y en Linux. Se probó en una máquina virtual y en las pruebas automáticas; todavía no en un aula: qué sí y qué no está dicho abajo, con el mismo tamaño de letra.**

### Corregido

- **Windows: la última pantalla del instalador dice cómo quedó de verdad.** Antes decía "¡Tecnia Bot quedó instalado!" siempre, aunque por detrás no se hubiera instalado nada: en una notebook real la instalación murió a los 2,4 segundos y la pantalla salió en verde igual. Ahora hay tres finales: **quedó instalado**, **quedó instalado pero incompleto** (el bot abre y falta algo: PlatformIO, Node, la versión probada de OpenCode o parte de la configuración) y **NO quedó instalado**. En los dos últimos la salida es la misma y no hace falta volver a bajar nada: menú inicio → **"Reparar Tecnia Bot"**. Si la instalación falló, ya no ofrece la casilla "Abrir Tecnia Bot ahora".
- **Windows: si una descarga está bloqueada, la instalación sigue con el resto.** Antes una descarga que fallaba podía cortar todo antes de llegar a Tecnia Bot. Ahora instala lo que puede (la única sin la que no puede seguir es Scoop, y lo dice) y cierra con un resumen, una línea por cosa (OpenCode, PlatformIO, Node, Tecnia Bot), que dice qué **comprobó** que anda.
- **Windows: "Reparar Tecnia Bot" es la salida ante casi todo, y los carteles lo dicen.** Los avisos de que falta algo, de una instalación que se cortó a la mitad o de una key de Google que no sirve mandaban a "volver a correr el instalador" o a escribir `/clave` adentro del bot — y con la key muerta el bot no contesta, así que `/clave` tampoco. Ahora todos mandan a Reparar.
- **Windows: una key que no se pudo probar ya no pisa a la que estaba guardada.** Con la red de la escuela filtrada, pegar mal una key nueva borraba la que andaba, y encima el instalador decía "no se tocó nada". Ahora, si no puede llegar a Google y ya había una key, deja la que estaba y lo dice.
- **Windows: usuarios con tilde o ñ.** En una cuenta llamada `Dirección` o `Muñoz`, cada "Reparar" agregaba a la configuración una copia rota de dos rutas. Ahora lee la configuración bien y saca las copias que dejaron las versiones anteriores.
- **Windows: el desinstalador avisa si no pudo borrar, y dice todo lo que deja.** Si elegías borrar los datos personales (perfil, memoria del aula, key) y el borrado fallaba —lo típico: Tecnia Bot abierto—, no avisaba: te ibas convencido de que los datos de los alumnos ya no estaban. Ahora vuelve a mirar el disco y, si algo quedó, un cartel dice **qué archivos siguen en la compu y dónde**. Borra los datos personales aunque la instalación estuviera a medias. Y ya no borra a ciegas la carpeta del programa: saca lo suyo, y si adentro hay algo que no puso el instalador (un proyecto guardado ahí por error) no lo toca y te avisa.
- **Windows: los proyectos se guardan en tu carpeta Documentos de verdad.** Si Windows la tiene en OneDrive, ahí. Antes podía crear una carpeta "Documents" suelta, y el docente abría Documentos y sus proyectos no estaban. Si Tecnia Bot no puede entrar a la carpeta de proyectos, no abre y lo explica, para que nada termine adentro de la carpeta del programa.
- **Windows y Linux: `/actualizar` reemplaza la copia en vez de copiar encima.** Antes los archivos que una versión nueva eliminaba quedaban en la compu para siempre. Ahora la copia queda igual a la versión publicada, y si algo falla a la mitad vuelve atrás y te dice si quedó como estaba. Si actualizó pero no pudo escribir parte de la configuración, dice **"actualizado CON AVISOS"** en vez de "actualizado".
- **Linux: el instalador instala Tecnia Bot aunque falle una dependencia.** Sin `curl` o sin `python3` cortaba antes de llegar a Tecnia Bot, y en otros casos terminaba con "¡Todo listo!" sin OpenCode instalado. Ahora instala lo que puede y cierra con el mismo tipo de resumen que Windows; "¡Todo listo!" sale sólo si comprobó las tres cosas.
- **Linux: no dice "instalado" si no pudo escribir la configuración.** Dice **"instalado CON AVISOS"** y lista qué falta, al final, que es lo que queda a la vista.
- **Linux: no se instala con `sudo`.** Corrido con `sudo` (lo que sale por reflejo) instalaba para otro usuario o dejaba archivos que después no se podían actualizar ni borrar. Ahora se niega, explica por qué y no toca nada.
- **Linux: la key de Google queda mejor guardada.** Ya no pasa por la línea de comandos, donde otro usuario de la misma compu podía verla, y los archivos con el perfil, la memoria y la key nacen legibles sólo por su dueño.
- **El reporte de "Diagnostico de Tecnia Bot" tapa las credenciales y avisa qué datos lleva** (tu usuario de Windows, el nombre de la compu, rutas de carpetas), para que lo leas antes de mandarlo. No lleva tu API key.

### Agregado

- **Linux: el instalador mira el permiso del puerto de la placa.** Sin ese permiso, cargar el programa falla con "Permission denied" en plena clase. Antes había que averiguar a mano a qué grupo sumarse; ahora el instalador lo revisa y escribe **el comando exacto para tu compu** (no lo corre: hace falta tu contraseña).
- **Linux: actualizar en una red que bloquea GitHub.** `install/update.sh` puede tomar la versión nueva de un servidor de la escuela o de un pendrive (`TECNIA_UPDATE_ESPEJO`), con las mismas verificaciones.
- **Para quien instala en muchas máquinas: códigos de salida.** El `.exe` en modo silencioso termina con `0` (bien), `21` (instalado pero incompleto) o `20` (no quedó usable); antes devolvía `0` siempre. Los de cada script están en [`docs/codigos-de-salida-instalador.md`](docs/codigos-de-salida-instalador.md).
- **Guía de macOS, que dice la verdad** ([`docs/instalacion-macos.md`](docs/instalacion-macos.md)): qué hace falta, cómo instalar y, sobre todo, qué no está probado.

### Documentación

- **macOS deja de figurar como plataforma probada.** El README lo listaba a la par de Windows y Linux, y Tecnia Bot nunca se instaló en una Mac. Ahora dice "sin probar".
- Las guías de [Windows](docs/instalacion-windows.md) y [Linux](docs/instalacion-linux.md) cuentan el instalador que hay: qué instala de verdad (también Python y Node, que no figuraban), cuándo pide la key (cada vez que se corre a mano, no "una sola vez"), y cómo desinstalar y qué queda en la compu.
- La guía de Chromebook mandaba a correr un script que no instala OpenCode ni PlatformIO. Corregido.

### Lo que NO se probó

Esto va con la misma claridad que lo de arriba, porque un "arreglado" que nadie vio andar es una promesa, no un hecho:

- **En Windows se probó en la máquina virtual, no en un aula.** El 15 de noviembre de 2026, en Windows 10 Pro 22H2 con un usuario sin permisos de administrador y el `.exe` compilado ahí: actualizar encima de la 0.4.7, las tres pantallas finales (bien, incompleto y "NO quedó instalado"), una instalación con la descarga de PlatformIO bloqueada, desinstalar eligiendo "No" y eligiendo "Sí" (con "Sí" se fueron la carpeta del programa, el perfil, la memoria y la key), reinstalar, el lanzador con una instalación cortada y con Documentos en una carpeta de red, el actualizador contra el release publicado (un archivo que el release no trae desapareció de la copia y de la configuración), el guardado de la key con Google inalcanzable, y la configuración en una carpeta con tilde. **No se probó:** una notebook de aula con la red de una escuela, `/actualizar` escrito adentro del bot (se probó el script que lanza), un procesador sin AVX2, ni cargar código a una placa. Antes de recomendarla en un aula hay que correr [`docs/prueba-rc.md`](docs/prueba-rc.md) en una notebook real.
- **En Linux se probó en las pruebas automáticas, no a mano.** En un Ubuntu de GitHub, el instalador bajó e instaló OpenCode y PlatformIO de verdad y se verificó en el disco lo que dejó; y sin `curl` ni `wget`, instaló Tecnia Bot igual y lo avisó. **No se probó:** una instalación hecha por una persona en su computadora, otra distribución (Debian, Mint, Fedora, Manjaro), con `sudo` real, ni el chequeo del puerto **con una placa conectada**.
- **macOS: sólo la prueba automática.** El 16 de noviembre de 2026 el instalador corrió por primera vez en una Mac (la de GitHub: macOS 26.7.2, procesador Apple, con Xcode y Python ya instalados) y pasó: instalar la capa, bajar OpenCode y PlatformIO, desinstalar. Ninguna persona lo instaló en una Mac real, ni en una sin herramientas de desarrollo, ni con procesador Intel; tampoco se abrió el bot ni se cargó a una placa.
- **Chromebook: nada**, igual que antes.

### Interno

- `.gitattributes` nuevo: fija los finales de línea, y el lanzador de Windows viaja en CRLF lo compile quien lo compile. Antes dependía de la máquina que armaba el `.exe`.
- Documentos de operación puestos al día con el código: `prueba-rc.md`, `prueba-desinstalador-vm.md`, `rollback.md`, `publicar-release.md`, `decisiones.md` (D-03), `key-de-google.md`.

## [0.4.8] — 2026-10-24

**Antes de cargar un circuito nuevo, el docente confirma el checklist en un cartel, y el bot revisa los pines del código.**

### Agregado

- **Antes de cargar, el bot mira los pines del código.** Al compilar, avisa si el código usa un pin que en esa placa trae problemas: en un ESP32, GPIO6 a GPIO11 (son de la memoria interna y la placa no arranca más; también cuenta `Serial1` sin pines, que usa dos de ellos), 34 a 39 como salida o con pull-up (son solo de entrada), una lectura analógica que el WiFi pisa, los pines de arranque y los del USB; en un Arduino UNO o Nano, D0/D1 junto con el monitor serie y `analogWrite` en un pin sin PWM. Mira todo el proyecto (`src/`, `include/` y `lib/`), los pines que se le pasan a librerías como DHT, LCD o NeoPixel, y las partes del código que dependen de la placa (`#ifdef ESP32`). Con GPIO6 a GPIO11 la carga se frena hasta que se cambie el pin; lo demás son avisos para charlar con el docente. Si el pin está en una variable que cambia mientras el programa corre, el bot no adivina y no avisa nada. Que no avise no quiere decir que el cableado esté bien.
- **Antes de cargar un circuito nuevo, el checklist de seguridad es un paso obligado con cartel de OpenCode.** Si el circuito cambió desde la última carga de ese proyecto (un pin nuevo, un pin que pasa de entrada a salida, un relé donde antes había un LED, un sensor o un servo nuevo), o si se carga en otra placa, o si en esa placa lo último que se cargó fue otro proyecto, antes de cargar aparece el cartel de permiso de OpenCode con la pregunta en español: "¿Revisaste el circuito? Cambió: relé en GPIO26, …". Lo contesta el docente, no el bot: "Allow once" carga, "Reject" no carga, y "Allow always" no vuelve a preguntar por ese mismo cambio, en ese proyecto y en esa placa (si el cartel salió porque cambió la placa o porque en esa placa hubo otro proyecto, si no se puede saber qué placa es, o si no se pudo leer todo el código, igual vuelve a preguntar, y la leyenda lo dice). La carga solo se hace con el agente Tecnia Bot: con otro agente (Build, Plan, un subagente) OpenCode aprobaría el cartel solo, así que no se carga y se pide cambiar con Tab; compilar sí se puede con cualquiera. El bot avisa antes que el cartel va a aparecer y repasa el checklist con el docente, y si el docente contesta que no, no vuelve a intentar hasta que se lo pidan. Si solo cambió el programa (otro tiempo, otra condición, otro `for` que no toca pines), carga directo, y cambiar el cable de enchufe USB tampoco pregunta. El LED de la propia placa no cuenta. Si alguna parte del código no se puede leer, pregunta en cada carga. Los pines que dejan la placa sin arrancar (GPIO6 a GPIO11 del ESP32) siguen frenando sin cartel: no hay respuesta que los levante. Lo que se anota de cada carga son solo códigos (hashes): ni la carpeta, ni la placa, ni la fecha. La compu guarda además un registro de qué proyecto se cargó en cada placa, con una clave propia de esa compu: sirve para que dos compus no se puedan cruzar, no para esconderlo de quien abra el archivo, y por eso el desinstalador lo borra junto con el perfil y la memoria. Si ese registro se borra, la próxima carga pregunta una sola vez. Lo que hay que saber: los botones del cartel son de OpenCode y están en inglés (no se pueden traducir); debajo del cartel aparece una leyenda en español que dice qué es cada uno. El bot mira el código, no los cables: si se cambia un componente por otro en el mismo pin sin tocar el código, no se entera. Un relé se reconoce por el nombre del pin. Las placas sin número de serie (la mayoría de los clones con chip CH340) no se pueden distinguir de otra igual, así que ahí "en esta placa lo último fue otro proyecto" es solo un aviso. Y en `opencode run` (sin pantalla) no hay a quién preguntar: OpenCode contesta que no a todos los permisos ("auto-rejecting") y no se carga nada que haya cambiado, salvo con `--dangerously-skip-permissions`, que contesta que sí a todo sin preguntar.
- Cuando el circuito cambia, la compilación le recuerda al bot qué conocimientos cargar: ESP32 si hay WiFi, sensores y librerías si hay un DHT, actuadores si hay un servo o un relé.

### Corregido

- **El bot ya no le muestra al docente su plan en inglés.** Con Gemini, en charlas largas y sobre todo después de que una herramienta da error, el modelo a veces escribía su planificación como texto visible y en inglés ("Let's communicate this clearly and warmly, following our rules: …"), y una vez que pasaba tendía a repetirlo: en una charla real fueron más de dos tercios de los textos, y el docente tuvo que pedir "en español, si?". Pedirlo en el prompt no alcanzaba. Ahora un plugin nuevo (`tecnia-idioma`) saca esos párrafos antes de guardar cada respuesta, y también del historial que lee el modelo, para que no se contagie. Sólo saca el inglés que va antes de la respuesta y que se nota que es el plan ("Let's…", "the user…"): el español, el código, las tablas, los términos técnicos ("LED", "WiFi", "Error 2") y el inglés que la respuesta muestra (un error copiado) no se tocan; si el docente pide algo en inglés o una traducción, esa respuesta y las dos siguientes no se filtran (salvo que pida volver al español), y el resumen que OpenCode hace cuando la charla se llena tampoco. Mientras la respuesta llega, el inglés todavía puede verse un instante antes de desaparecer. El prompt además pide escribir en español también entre una herramienta y otra.

## [0.4.7] — 2026-10-19

**Si a una computadora le faltan las herramientas de ESP32 o Arduino UNO, el bot avisa en 3 minutos, no en 15, y le dice al docente qué hacer.**

### Corregido

- **El registro de la instalación ahora cuenta todo.** En una notebook con Windows 10, el registro (`instalacion.log`) pasaba de "Instalando la capa de Tecnia Bot" a "LISTO!" sin nada en el medio: la segunda mitad de la instalación —la configuración del modelo y la descarga de las herramientas de ESP32 y UNO— no quedaba anotada. Si esa descarga fallaba en la computadora de un docente, el registro no lo iba a mostrar. Ahora esa parte queda anotada, también si la instalación se corta con un error. Mientras se bajan las herramientas, la barra de progreso se sigue viendo en pantalla.
- **Sin las herramientas de ESP32 o UNO, compilar se corta a los 3 minutos, no a los 15.** Desde la 0.4.6 las herramientas las baja el instalador; si igual faltan, es que esa descarga no llegó, y con la red del aula desde el bot tampoco va a llegar. Esperar un cuarto de hora para enterarse era lo que trababa la clase. Con las herramientas ya instaladas no cambia nada. Vale también para **cargar** sin compilar antes, que compila por adentro y antes esperaba 15 minutos sin avisar. Una escuela con red lenta puede fijar otro tope con la variable de entorno `TECNIA_PIO_TIMEOUT_MS` (en milisegundos), y se respeta tal cual, también para más.
- **El bot le dice al docente cómo conseguir las herramientas, por un camino que funciona.** Al reproducir el caso del taller, el bot no reintentaba (eso ya andaba bien desde la 0.4.6), pero el consejo era "actualizar Tecnia Bot con buena red", y `/actualizar` justamente no las baja; además terminaba ofreciendo "correr un diagnóstico". Ahora le pasa las dos opciones: con buena red, "Reparar Tecnia Bot" desde el menú inicio o volver a correr `Instalar-Tecnia-Bot.exe` (`/actualizar` no las baja, a propósito: se corre en clase), o traer las carpetas en un pendrive desde una computadora donde ya compila, con la carpeta exacta donde copiarlas. El instalador da el mismo consejo.
- **Si lo que se corta es la carga, el bot no habla de herramientas.** En "compilar y cargar", cuando la compilación ya había terminado bien y lo que no terminaba era la carga, el mensaje igual hablaba de herramientas faltantes y del pendrive. Ahora dice que la compilación anduvo y pide revisar el cable, el puerto y, en un ESP32, el botón BOOT.
- **El aviso "Bajando las herramientas…" mira la misma carpeta que PlatformIO, y el instalador también.** Si existe `C:\.platformio`, PlatformIO guarda todo ahí aunque el resto esté en la carpeta del usuario; Tecnia Bot miraba la otra y podía avisar de más o de menos. Ahora el bot, el instalador (que además mide el espacio libre en ese disco) y el diagnóstico usan la misma regla que PlatformIO.
- **Una ESP32-C3 o S3 ya no muestra "Bajando las herramientas…" de más.** El aviso le pedía a toda placa ESP32 el compilador del ESP32 clásico, que la C3 y la S3 no usan: si ese compilador no estaba, cada compilación anunciaba una descarga que no existía. Ahora a cada placa se le pide lo que de verdad usa de lo que baja el instalador.

## [0.4.6] — 2026-10-14

**La primera compilación ya no se pasa un cuarto de hora descargando en el medio de la clase.**

### Corregido

- **"Se queda parado" después de compilar, también con la 0.4.5.** La 0.4.5 resolvió los cortes con Gemini, pero en el taller el bot se seguía trabando. El registro de una docente mostró la causa real: después de escribir el programa, el bot mandó a compilar para ESP32 y la herramienta estuvo **15 minutos** sin dar señales; el bot lo reintentó y fueron **otros 15**. La primera vez que se compila para una placa, PlatformIO baja su compilador y su framework —para ESP32 son **más de 1 GB**— sin mostrar ningún avance, y con treinta computadoras bajando lo mismo por la red de la escuela no terminaba nunca.
  - **El instalador ahora baja las herramientas de ESP32 y Arduino UNO** con las versiones fijadas, una sola vez: después, compilar no baja nada (ESP32 compila en segundos). Si ya están, no baja nada; si hay menos de 3 GB libres, avisa en vez de llenar el disco. `/actualizar` **no** las baja (suele hacerse en clase): sólo avisa si faltan y cómo conseguirlas.
  - **Si una compilación se corta por tiempo, el bot ya no la reintenta solo.** Antes le decía "probá de nuevo, la segunda vez es rápido", y no lo era. Ahora explica que faltan las herramientas y cómo bajarlas una vez.
  - **Mientras baja las herramientas, la herramienta lo dice** ("Bajando las herramientas de ESP32 por primera vez…") en vez de parecer colgada.
  - **El bot escribe el `platformio.ini` con las versiones fijadas** (`espressif32@6.12.0`, `atmelavr@5.2.0`), las mismas que baja el instalador. Antes las dejaba sin versión y PlatformIO podía pedir otra.
## [0.4.5] — 2026-10-14

**El bot ya no se queda trabado esperando una respuesta que no llega.**

### Corregido

- **"Se traba a los 30K y no sale más."** En el taller del 14 de octubre, con más de treinta docentes, muchos vieron el bot pensando minutos enteros sin contestar; cerrar y volver a abrir no lo arreglaba. El registro de una de las máquinas mostró unos veintiséis pedidos colgados, de uno a diecisiete minutos cada uno, sin ningún error. Cuando la conexión con Google se corta en el medio (una red del aula que se cae, Gemini saturado, una notebook que se suspende), OpenCode esperaba la respuesta para siempre. Los "30K" no tenían que ver: es lo que pesa cada pedido de Tecnia Bot desde el primer mensaje. Ahora el instalador le pone un límite de espera de un minuto al proveedor del modelo; si en ese tiempo no llega nada, OpenCode corta el pedido y lo reintenta solo. Un pedido normal tarda entre dos y diez segundos.
## [0.4.4] — 2026-10-14

**En Windows, el instalador ya no te dice que OpenCode no arranca cuando sí arranca.**

### Corregido

- **"OPENCODE NO ARRANCA" con OpenCode andando.** Desde fines de septiembre, toda instalación nueva en Windows terminaba con ese cartel y con error, aunque OpenCode estaba instalado y funcionando. La causa no estaba en Tecnia Bot sino en Scoop, el programa que instala OpenCode: su versión 0.6.0, del 30 de septiembre, le cambió el nombre a los archivos donde anota qué instaló, y el instalador los seguía buscando con el nombre viejo. Ahora reconoce los dos nombres, así que funciona con el Scoop nuevo y con las computadoras que ya tenían el viejo. El diagnóstico (*Diagnóstico de Tecnia Bot* en el menú inicio) también vuelve a mostrar bien la versión de OpenCode y de Node. Se reprodujo en una máquina Windows de prueba y se verificó con una instalación completa desde cero.
- **Con key de Google, el título de la charla usa el mismo Gemini que el bot, también en Windows.** Es lo que la 0.4.3 hizo en Linux: OpenCode usa un modelo aparte para ponerle título a cada conversación y, si nadie se lo dice, elige otro Gemini que a veces está saturado. El docente veía un error de un modelo que nunca había elegido.

## [0.4.3] — 2026-10-14

**Actualizar o reinstalar en Linux ya no te deja con archivos de menos.**

### Corregido

- **El instalador de Linux podía borrar archivos al azar al reinstalar o actualizar.** Antes de copiar la versión nueva, el instalador borra lo que la vieja tenía y la nueva ya no trae. Para decidir qué era viejo, encadenaba dos comandos de una forma que, cada tanto, daba "no está en la lista" para un archivo que sí estaba, y lo borraba. Pasaba sólo cuando ya había una instalación (o sea, al actualizar) y no siempre con el mismo archivo, por eso no se veía. Se encontró el 14 de octubre en una notebook con Manjaro a la que le faltaban una herramienta entera y una licencia. Ahora esa comprobación no usa la cadena que fallaba, y un test nuevo corre la limpieza real y verifica que no borre nada que siga en la instalación. En Windows no pasaba: el instalador de Windows funciona distinto.
- **Con key de Google, el título de la charla usa el mismo Gemini que el bot.** OpenCode usa un modelo aparte para ponerle título a cada conversación y, si nadie se lo dice, elige uno por su cuenta. Con la key de Google elegía otro Gemini que a veces estaba saturado, y la docente veía un error (*"is way too hot right now"*) de un modelo que nunca había elegido. El instalador de Linux ahora lo fija igual que el del bot. El de Windows lo suma en la próxima versión, después de probar el instalador en una máquina Windows real.

## [0.4.2] — 2026-09-22

**El chequeo de seguridad dejó de mirar sólo la placa y empezó a mirar al pibe.** Hasta acá, el repaso que el bot hace *antes de dar corriente* cuidaba el hardware —los 3,3 V del ESP32, la polaridad, los cortos— y **no decía una palabra sobre los 220 V**. En un aula donde se arma un relé para encender una lámpara, eso es el hueco que importa.

### Agregado

- **El checklist de seguridad ahora frena en la red eléctrica.** Antes se disparaba con "¿puedo prenderlo?" y repasaba cinco cosas, todas sobre el equipo. Ahora, **si hay un enchufe en la historia, el skill se activa** y lo primero que pregunta no es por la placa: es si está desenchufado, si el lado de 220 V lo cableó un adulto, si no hay cobre a la vista y si el relé aguanta la carga. Esas cuatro **bloquean**: hasta que no estén respondidas no se dice "dale, prendé". El texto no se inventó — se reusó el que ya estaba en el skill `actuadores`: *"la red eléctrica mata, esto no es negociable"*.
- **Los proyectos avisan del riesgo físico, no sólo del eléctrico.** Nueve de los quince tenían partes móviles o calor y ninguna advertencia: el dron con sus hélices, la barrera del estacionamiento apoyando contra el tope cada vez que pasa un auto, las paletas del dron acuático a 1500 rpm —peligrosas justo cuando se prueba fuera del agua—, el servo de la cerradura haciendo fuerza contra el fin de carrera, el gatillo del pulverizador, y el radiador, **que quema al tacto aunque el 220 V esté bien resuelto**. Cada uno nombra el mecanismo, el momento de peligro y la acción que lo evita.
- **El desinstalador de Windows ofrece borrar los datos personales.** Hasta acá, desinstalar por el Panel de control **siempre conservaba** el perfil del aula, la memoria y la API key: una notebook que se dona o se reasigna se iba con datos de menores adentro (Ley 25.326). Ahora pregunta, con **"No" resaltado por defecto** —borrar no se puede deshacer— y en modo silencioso nunca borra, para que limpiar veinte máquinas con un script no termine en un borrado que nadie pidió.
- **Un guardián que evita que esto vuelva a pasar.** `pnpm seguridad:check` corta el PR si un proyecto nuevo menciona un servo, un motor, calor o 220 V y no trae su bloque de seguridad. Si el riesgo no es real, se declara con su motivo escrito; **una exención en blanco también falla.**

### Corregido

- **`analogWrite` en ESP32 SÍ existe, y la documentación decía que no.** El catálogo de placas afirmaba *"no existe `analogWrite`, usá `ledc`"* mientras las fichas de actuadores lo usaban en el código. Un alumno que leía las dos cosas no tenía forma de saber cuál valía. **La causa era que ninguna versión de plataforma estaba fija**: sin eso, la respuesta correcta cambiaba con lo que se hubiera bajado ese día. Ahora las plataformas están **fijadas exactas** (`espressif32@6.12.0`, `atmelavr@5.2.0`) y con esa versión —core Arduino-ESP32 2.0.17— `analogWrite` anda, verificado **compilando**. La corrección no borra el tema: explica cuándo conviene cada una, y cuál es la diferencia real con el UNO (allá el PWM sale sólo por los pines `~`; en ESP32 sirve casi cualquier GPIO).
- **Dos versiones fijas también significan el mismo binario para todos.** Antes, dos alumnos con el mismo código podían obtener compilados distintos según el día en que instalaron. En una escuela eso vale más que tener la última versión.
- **Los archivos que no se pueden perder ahora se escriben de forma atómica.** El perfil, la memoria y la key se guardaban en el lugar, así que una notebook que se apaga de golpe —batería, tapa cerrada, corte de luz— podía dejarlos cortados a la mitad. Con `auth.json` roto, OpenCode se quedaba sin **ninguna** credencial. Ahora se escribe al lado y se renombra encima: o está el archivo viejo entero, o el nuevo entero.
- **Dos skills no cargaban.** `educabot` y `librerías` tenían el encabezado mal formado —unos dos puntos sin comillas— y eran justo dos de las mejor documentadas. Ahora el CI valida el encabezado de las 19 en cada cambio.
- **El puerto serial se valida antes de usarse** en la rama de macOS, con una lista cerrada de formas válidas: sólo puede rechazar, nunca hacer ejecutar algo distinto.
- **El instalador no compilaba.** Tres errores de sintaxis que ninguna revisión veía porque sólo aparecen al construir el `.exe`. Ahora el CI lo compila en cada cambio.
- **El README decía "8 herramientas" y son 9** (faltaba `/clave`), y el documento que sirve de fuente para la web pública **omitía el aviso** de que, sin API key, lo que se escribe en el chat puede usarse para mejorar el modelo. Ese aviso ahora está en los dos lados.

### Para quien mantiene el proyecto

Se documentaron en `CLAUDE.md` las reglas que se venían reimprovisando: cómo se verifica que un test o un guardián **prueban algo de verdad**, las tres trampas de sintaxis del instalador, y por qué una decisión de tiempo de desinstalación no puede vivir en una sección que se resuelve al instalar. El `README` ahora documenta los **cuatro** chequeos, no sólo los tests.


## [0.4.1] — 2026-09-15

**El docente con Sensor Shield ve SU placa.** Hasta acá recibía el dibujo del Arduino UNO pelado — eléctricamente correcto y a la vez inservible en la mesa de trabajo, porque **el pibe no mete el cable en el header de la placa: lo mete en la terna de tres**.

### Agregado
- **La pieza del Sensor Shield se dibuja en la hoja.** Wokwi no tiene shields (verificado contra su catálogo: 50 elementos, cero) y tiene sentido — para un *simulador* un shield es transparente. Pero nosotros no simulamos: enseñamos a cablear. La pieza es propia, como las otras catorce, con **70 pines**: 16 ternas digitales, 6 analógicas y los 4 contactos del zócalo del ultrasónico. El dibujo y `pinInfo` llaman a **las mismas funciones**: el `<circle>` del agujero y el `{x,y}` del pin son el mismo número, así que no puede haber una coordenada que mienta.
- **Pedir el shield ya no rebota.** `"uno con sensor shield"`, `"Arduino UNO + Sensor Shield v5.0"`, `"IO Expansion DFRobot"` — antes daban *"no sé dibujar esa placa"* justo después de que el skill dijera que los pines son los mismos. Funcionaba **solo si el modelo adivinaba** traducir a `uno`, y nada se lo indicaba: ni el `.describe()`, ni el prompt (cero menciones al Sensor Shield), ni el skill. Ahora es determinista, y un shield se resuelve a la placa de abajo porque **es la misma placa con otra cara**, no una placa nueva.
- **El orden de la terna, con fuente:** `G` arriba (masa), `V` al medio (tensión) y **`S` abajo — la señal**, que es la que lleva el número de la tabla. **La sigla engaña**: todos dicen "SVG" pero el orden impreso es al revés, y las dos fuentes web consultadas se contradecían justo en eso. Lo zanjó el [diagrama funcional del fabricante](https://curtocircuito.com.br/datasheet/arduino_sensor_shield.pdf). Si se dibujaba al revés, **el dibujo quedaba precioso** y mandaba a los pibes a pinchar la señal del servo en la masa.

### Corregido
- **El ultrasónico con shield no va "a D4 y D5, por ejemplo".** Eso escribió el modelo en una prueba real cuando el tool rebotó el componente: *"por ejemplo"* es el modelo inventando, y ese texto **no pasa por ninguna regla del tool**; encima D5 es PWM, y se lo estaba comiendo para un Echo que no lo necesita. Con shield el HC-SR04 tiene **zócalo propio** (`URF01`, conector `VCC · A0 · A1 · GND` en ese orden) donde entra derecho. Ahora el rechazo **enseña**: el docente se va sin el dibujo pero **con la respuesta** — y sin eso, el modelo llena el hueco inventando.
- **Y la versión del shield decide.** El zócalo del ultrasónico es un **agregado de la v5.0**: las fuentes lo listan entre lo que *"la V5.0 suma sobre la V4.0"*, junto con el I²C, el Bluetooth, el SD y la alimentación externa. El docente que disparó todo esto escribió, textual, **"shield sensor v4"** — mandarlo al `URF01` era mandarlo a un conector que **no tiene**. Con `v4` se lo dice; con `v5.0` se lo ofrece; **sin número da el dato con su versión al lado y lo manda a mirar el que está impreso en su placa**, en vez de suponer por él.
- **El zócalo del SD Card del skill estaba mal escrito**: decía `VCC GND D11 D12 D13` y el diagrama muestra **seis** contactos, `VCC GND D11 D10 D13 D12`. Faltaba el `D10` (el *select*) y D12/D13 estaban invertidos.
- **Ningún shield recibe una cara prestada.** Del IO Expansion DFRobot y del "shield" genérico no tenemos ni dibujo ni datos: ésos siguen mostrando la placa pelada con su aviso. Darles la cara del v5.0 *"porque son parecidos"* es inventar hardware con cara de dato verificado.

### Calidad
- **556 → 571 tests.**
- **Catorce mutaciones** sobre la pieza y el skill: ninguna sobrevive. Invertir `G` y `S` mata un test **y sólo ése**.
- Se midieron las 22 ternas (`y(G) < y(V) < y(S)` en todas) y se pintó cada coordenada sobre el dibujo: **caen dentro de los agujeros**.
- **Un test que dependía de git, sacado de git.** Comparaba las 14 piezas contra `HEAD` y se autodetectaba inútil al commitear; apuntado a la merge-base con `origin/main`, **se rompió en el CI** porque el checkout es shallow. Ahora usa huellas escritas en el propio test: corre igual en un clon completo, en un checkout shallow y en cualquier máquina. Que actualizarlas obligue a un cambio deliberado y visible en el diff es una **feature**, no un costo.

## [0.4.0] — 2026-09-14

**Salto de minor porque el bot aprendió a dibujar una placa nueva.** Hasta acá el generador visual dibujaba **siempre un ESP32**: un docente con un Arduino UNO y un Sensor Shield pedía su circuito y recibía una placa que no es la suya, con pines que en la suya no existen. **El pibe cablea lo que ve en el dibujo.**

### Agregado
- **El tool `circuito` dibuja Arduino UNO**, que es lo que más hay en las escuelas técnicas. 23 de 33 componentes, con los pines, el riel de 5 V y las advertencias de esa placa —no las del ESP32 traducidas. Los datos salen de los skills, no de la cabeza de nadie: digitales D0-D13, PWM 3/5/6/9/10/11, A0-A5 con `analogRead` 0-1023, I²C en A4/A5, LED de placa en D13, y el Sensor Shield v5.0 que **no cambia ni un número**. Los no-PWM saltean los pines `~` para dejárselos a quien los necesita, así el servo siempre cae en uno. La escala y el ancho de columna se **midieron en el navegador**: a 230 px el UNO se montaba 22 px sobre las filas de conexión, porque `transform:scale` no cambia el layout box.
- **Y cuando no sabe, lo dice.** Los 10 componentes que faltan (ultrasónico, DHT22, PIR, receptor IR, stepper y los cinco de potencia) rebotan con el motivo, solos y en combinación, en vez de dibujar el texto del ESP32 como si fuera el del docente: *"lo único que puedo hacer es mostrarte el texto del ESP32 como si fuera el tuyo — que es justo lo que no quiero hacer"*.
- **El tool sabe cómo se llama cada pin en la pieza que dibuja.** Cimiento para que el cable nazca del pin y no de una barra gris al costado. Los nombres no coinciden y distinto en cada placa: el ESP32 dice `GPIO13` y Wokwi `D13`; el UNO dice `D2` y Wokwi `"2"` pelado; hay **tres tierras** y ninguna se llama `GND`. **Cero coordenadas hardcodeadas**: la posición se le pregunta a la pieza en el navegador del docente, así que si el bundle actualiza y un pin se mueve, el cable se mueve solo.
- **`VP` y `VN` del ESP32, con fuente.** La placa no rotula `GPIO36`/`GPIO39`: los llama `VP` y `VN`. Confirmado contra el [ESP32 Series Datasheet](https://documentation.espressif.com/esp32_datasheet_en.html) (tabla *Pin Definitions*: `SENSOR_VP` = pin físico 5 = GPIO36; `SENSOR_VN` = pin 8 = GPIO39) y escrito en el skill `esp32`, porque **el tool no puede ser la fuente de un dato de hardware**. Si el chico busca "GPIO36" en la serigrafía no lo encuentra, supone que su placa no lo trae y cablea en otro lado.

### Corregido
- **Los tres cables del semáforo en protoboard iban al agujero equivocado.** Las coordenadas estaban escritas a mano y cada comentario prometía un GPIO que la coordenada no era: `GPIO16` caía en **D19**, `GPIO17` en **D5** y `GPIO18` en **D4**. El `GND` sí caía bien, lo que confirma que el autor leía coordenadas correctas y erró en tres. Y `D16`/`D17` **ni existen** en la pieza: Wokwi los llama `RX2` y `TX2`. El docente veía tres cables saliendo de agujeros equivocados **con el rótulo correcto al lado**; el pibe copiaba el dibujo, cargaba el código del proyecto —que usa 16, 17 y 18— y no prendía ningún LED. Es uno de los quince proyectos del INET.
- **17 bugs del tool `circuito`**, de una auditoría de cuatro frentes. Los tres que arruinan una clase: sin `componentes-extra.js` el HTML salía **vacío** y el tool decía "Listo!"; el stepper se dibujaba colgado del GPIO sin driver, contradiciendo su propia advertencia; y un actuador de potencia se dibujaba sin relé, con el simulador enseñando el error que el prompt quiere evitar.
- **La resistencia del LED: 220 Ω, una sola respuesta en todo el repo.** Nueve skills y `pinouts.json` decían 330 Ω "en 5V (UNO)" mientras la ficha `03-led` decía *"220 ohm — es el valor de los kits"* y tres proyectos INET listaban 220 en materiales. Las dos son eléctricamente correctas, así que **ningún test de seguridad las iba a atrapar**: el daño es de coherencia. Si en la caja vienen 220 y el bot dice 330, el docente sale a comprar lo que ya tiene. El matiz de 3,3 V queda **reforzado**: un LED azul/InGaN no prende sobre 3,3 V y **no se arregla cambiando la resistencia** — con 330 le va peor.
- **`imprimible` ya no rotula la placa con un enum de dos opciones.** Era el mismo enum que se había sacado de `perfil.ts` por ser una segunda fuente de verdad sobre qué placas existen, y sobrevivió justo en el tool que imprime **el papel que el pibe se lleva a la mesa**: un docente con una Educablocks o un Bhoot recibía impresa una placa que no es la suya. Además daba de ejemplo `GPIO12`, que es strapping y que el otro tool **nunca reparte**.

### Descubierto
- **El simulador que nadie sabía que existía.** El tool no dibuja: **simula**. 8 sensores × 9 actuadores = 72 combinaciones con slider de la magnitud física y umbral con su signo. Buscar "umbral" o "simulador" en el prompt y los skills devolvía **cero**, así que un docente que pedía *"que el LED prenda a 20 grados"* recibía un dibujo estático. **Cinco de los quince proyectos del INET salían apagados por eso.**

### Calidad
- **489 → 552 tests.** Cada commit verde por sí solo.
- **Revisión adversarial con 28 mutaciones**: las 6 que sobrevivieron están cerradas. Entre ellas, el fallback silencioso al texto del ESP32 **a un `??` de distancia**, y que se podían **vaciar las 23 advertencias de UNO** sin que un solo test se pusiera rojo.
- **No-regresión medida, no inferida**: 638 circuitos de ESP32 generados contra el estado anterior, **pines idénticos en los 638**. Y 581 circuitos UNO aleatorios contra 7 invariantes, cero violaciones.
- **Siete tests que pasaban sin probar nada.** Uno pasaba **estando vacío**: `"Ω".toLowerCase()` devuelve `ω` (U+03C9), no `Ω` (U+03A9). Otro tenía el filtro más estrecho que el bug que lo motivó. Otro usaba 4 componentes de un pool de 13 y **nunca llegaba al único pin donde podía haber colisión**. Y uno **prohibía la frase correcta**: vetaba decir "3,3 V" en un UNO —que tiene riel de 3,3 V—, así que el aviso del OLED quedó escrito para esquivar el test en vez de para el aula. El método que los caza: **mutación, no lectura**.

## [0.3.80] — 2026-09-12

**Publicada como prerelease, no como Latest.** No cambia una línea de código respecto de la 0.3.79: lo único que suma es documentación. Sale así porque documenta una plataforma que **nadie probó todavía**, y anunciarla como estable sería afirmar algo que no verificamos.

### Agregado
- **Guía de prueba para Chromebook (`docs/instalacion-chromebook.md`), enlazada desde el README junto a las de Windows y Linux.** Las Chromebooks están en las escuelas argentinas por Conectar Igualdad y todavía nadie preguntó — la guía existe para tener la respuesta antes que la pregunta. **No hizo falta tocar el instalador**: el entorno Linux de una Chromebook es Debian, y `install/bootstrap.sh` ya está escrito para Debian. Lo que faltaba no era código, era **saber si el equipo sirve antes de instalar**, así que la guía arranca con un bloque de chequeo que no instala nada —arquitectura, disco libre, `python3`, si la placa se ve, y si `ModemManager` está robando el puerto serie— y le pide al docente que pegue la salida en el issue #16. Lo de `ModemManager` no está en ninguna guía y es el detalle que trabó al único reporte documentado de un Arduino cargando desde Crostini. Los dos motivos por los que una placa puede no aparecer están separados **porque tienen salidas distintas**: si el administrador del dominio deshabilitó el entorno Linux no hay arreglo posible desde el equipo (hay que pedírselo a quien administra la escuela), y si ChromeOS no reconoce el chip USB tampoco, porque quien decide no es Linux sino `permission_broker`, un servicio del host, con una lista blanca de VID:PID que está publicada en el código fuente de ChromeOS. Cruzada con las placas del catálogo: el **Arduino oficial** (`0x2341`) y el **CP2102** (`0x10c4`) pasan con comodín, el **CH9102** y el **FT232R** pasan, y el **CH340 clásico** (`0x1a86:0x7523`) —el chip de casi todos los clones baratos, justo lo que más hay en las escuelas— **no está en la lista**, igual que el USB nativo de los ESP32-S3/C3. De ahí sale la recomendación concreta: si vas a comprar placas para usar con Chromebooks, comprá Arduino oficial o algo con CP2102. La guía cierra diciendo que **si la Chromebook no da, el docente puede enseñar igual** —Educablocks y el Arduino Cloud Editor corren en el navegador, y las 17 fichas se imprimen desde cualquier lado—: lo que aporta Tecnia Bot es el acompañamiento en español y la traducción de los errores, no la capacidad de programar un Arduino, que ya existe por otros caminos. Y dice con todas las letras que nadie lo probó: cada pieza está verificada por separado (OpenCode tiene binario `linux-arm64`, PlatformIO tiene toolchains `linux_aarch64`, ChromeOS deja pasar el VID de Arduino, hay un reporte de un Arduino cargando desde Crostini), **la cadena completa no** — y "todas las partes deberían andar" no es lo mismo que "anda".

## [0.3.79] — 2026-09-12

El bot conocía dos placas y el parque real de una escuela técnica tiene diez. Frente a una que no conocía no frenaba: elegía un `board =` parecido y compilaba. No toca instalador, bootstrap ni la versión fijada de OpenCode (sigue 1.18.18).

### Agregado
- **El skill `placas`: el catálogo de qué placas sabe programar Tecnia Bot y de cuáles sabe que NO sabe.** Antes conocía dos —UNO y ESP32— y el parque real de una escuela técnica tiene diez: Educablocks UNO, Educabot Bhoot, ESP8266, Mis Ladrillos, DuinoBot de RobotGroup, Makeblock, Robobloq, Robustito. Frente a una que no estaba, el bot **no frenaba**: elegía un `board =` parecido, escribía el código y compilaba — y ahí está el veneno, porque `pio run` valida el **código**, no el **hardware**. Compila perfecto, el alumno cablea contra pines inventados, y nadie se entera hasta que hay humo. El catálogo tiene **tres** estados, no dos: **soportada** (hay `board =`, tensión y mapa de pines verificados), **parcial** (compila y carga, pero hay hardware que NO se alcanza desde PlatformIO — el caso del mBot2, cuyos motores cuelgan de un segundo microcontrolador con un protocolo que Makeblock no publicó) y **reconocida, no soportada** (se sabe que existe y cómo se llama, pero no hay datos). El estado del medio hizo falta porque sin él un alumno carga un programa correcto, el robot no se mueve, y concluye que el bot no sirve. Cada entrada dice **de dónde salió el dato**, y los que están en disputa entre dos fuentes oficiales del mismo fabricante quedan **marcados, no resueltos**: el CON7 del Mis Ladrillos R10 dice `A2` en el manual PDF y `D2` en el código de la extensión, y el skill manda a medir con tester en vez de elegir una. Diez placas soportadas, una parcial, ocho reconocidas.
- **Una regla de frenado que no corta la conversación.** Si la placa no está en el catálogo como soportada: no se escribe `platformio.ini`, no se elige un `board =` «parecido», no se escribe `src/main.cpp`, no se compila, y no se dice un número de pin, una tensión, un rango de ADC ni una librería. **Pero se sigue dando todo lo que no depende de la placa**, que es la mitad del trabajo: qué es el sensor y cómo funciona, la lógica del programa, el concepto del cableado (señal, VCC, GND, sin números), los errores típicos. Y se le dice con todas las letras cuál es el dato que falta y **dónde lo consigue** — la serigrafía de su plaqueta, el manual del fabricante o el tester. Un docente con un Robustito se va entendiendo su problema y sabiendo qué le falta, no con las manos vacías ni con un `board = uno` que le va a quemar un kit que ya no se consigue.
- **El menú de placas se arma con el tool `question`, y el diagnóstico lo poda antes.** El prompt preguntaba «¿un Arduino UNO o un ESP32?» con las dos opciones escritas a mano. Ahora el flujo es: mirar el `perfil` (si la placa está, no se pregunta de nuevo); si no está, correr `platformio` con `action: "diagnostico"`, que **acota pero no decide** —un CH340 puede ser un clon de Arduino, un ESP32 o un ESP8266— y con eso el menú sale más corto; abrir el menú **sin ninguna opción preseleccionada** y sin agregar «otra placa» (el tool ya suma solo la respuesta libre, y esa respuesta escrita a mano es justo el caso donde hay que frenar); y recién después del modelo, repreguntar la **variante** en las que la tienen. Un default sobre hardware es el mecanismo del falso positivo: acertás con el 95% y al 5% le quemás la placa sin que nadie se entere. El orden del menú es conveniencia y es reversible; un default clavado en el prompt, no.
- **Los datos de las placas se extrajeron, no se recordaron.** El mapa puerto→pin del Bhoot salió del **generador de código oficial de Educabot** (el bundle JS de `robots.educabot.com`, tabla `t.BHOOT`), que además trae el `compilerBoard` de cada placa de su plataforma. Los de Mis Ladrillos salieron de las **extensiones `.mext` de mBlock, que son ZIPs**: adentro, `index.js` tiene las constantes `CONNECTOR_N_PIN_M`. El micro del Bhoot salió de **leer la serigrafía** de una placa física (`MEGA328P-AU`, TQFP-32, ocho patas por lado). Y hay una coherencia cruzada que vale la pena dejar escrita: el puerto 5 del Bhoot es `A6` y aparece **sólo** en la lista analógica del generador, nunca en la digital — porque `A6` y `A7` del ATmega328P existen únicamente en el encapsulado TQFP y son ADC puros. El software confirma el encapsulado de la foto y viceversa.
- **El LED integrado del Bhoot (D13) y su zumbador (D12), con el primer programa que no necesita cablear nada.** No son puertos: son componentes soldados, y por eso no están en la tabla de conectores. Es el mejor punto de arranque que hay, por la misma razón que la ficha del Arduino UNO recomienda empezar por el LED «L»: si parpadea, **la computadora, el cable, el puerto y el programa están sanos**, y cualquier problema que aparezca después es del circuito. Si no parpadea, el problema no es el circuito —no hay circuito— así que es el cable, el puerto o el driver.
- **Cómo se avisa un gotcha por adelantado, en `Estilo pedagógico`.** Salió de probar el bot con un display en el puerto IIC de un Bhoot: avisó, textual, *«el LCD usa la dirección 0x27 por defecto. Si al cargarlo no muestra nada, es que tu módulo usa la 0x3F — se cambia en una sola línea y listo»*. El dato era **correcto** y aun así la frase no servía, por tres motivos: «se cambia en una sola línea» es una instrucción sobre un archivo que el docente **no tiene delante** (el bot no le pegó el código, por su propia regla — tranquiliza y no habilita, que es lo peor de los dos mundos); «si no muestra nada» tiene cinco causas —contraste, VCC, cableado, módulo muerto, dirección— y la frase las colapsa en una sola; y `0x27` en hexadecimal no lo puede ni leer en voz alta. Ahora la regla pide **un síntoma que el docente pueda reconocer** en vez de una causa, deja **la acción del lado del bot** («me avisás y te lo cambio», no «cambialo vos») y prohíbe la jerga en el aviso. Si después pregunta el porqué, ahí sí se explica — y ahí la explicación es bienvenida, porque la pidió.
- **Por qué el mismo display puede ser `0x27` o `0x3F`, en `modulos-avanzados`.** La mochilita que lleva pegada atrás el LCD tiene adentro un expansor de I/O, y de ese chip existen dos variantes: `PCF8574` (direcciones `0x20`–`0x27`) y `PCF8574A` (`0x38`–`0x3F`). Son idénticas en todo lo demás; lo único distinto es el rango. Y se fabricaron dos **justamente para poder usar las dos a la vez**: ocho de cada una son dieciséis módulos en el mismo par de cables. Siguiendo la analogía del skill, no son dos casas distintas: son **dos barrios**.

### Arreglado
- **El skill `educabot` afirmaba Educablocks UNO para cualquier placa de la marca, y eso estaba andando en producción.** Su `description` engancha con «placa Educabot», «Educablocks», «conectores de teléfono» — y contestaba ATmega328P **en zócalo DIP**, **USB-B cuadrado**, **20 conectores RJ12** y los puertos especiales **E3/E4/E6**. Un docente con un **Bhoot** tiene otra placa: 6 puertos numerados 0-5 más 2 IIC, motores **MI/MD** dedicados, zumbador y **Bluetooth HM-10 soldados a bordo**, y el ATmega328P en **TQFP soldado**, no en zócalo. Nada de los puertos especiales existe en su plaqueta. Recibía datos falsos que además **compilaban**, porque las dos placas son ATmega328P a 5 V y las dos usan `board = uno`: lo único que cambia es dónde se enchufa. Ahora el skill desambigua primero, con una tabla para distinguirlas a simple vista, y el mapa de cada una vive en un solo lugar. El Bhoot entra además con su **alias real**: el software de Educabot no lo llama Bhoot, lo llama **«Buty»** —la serigrafía dice una cosa y el código dice otra—, que es por qué su pinout no aparecía en ninguna búsqueda.
- **En los kits de Educabot la dirección del LCD ya no se avisa: se pone `0x27` y se sigue.** En los kits vistos hasta hoy la mochila fue siempre esa, y un aviso sobre algo que no pasa nunca entrena al docente a ignorar los avisos — el día que le des uno que importa, no lo va a leer. Queda escrito que es una **costumbre observada y no una garantía del fabricante**: el propio bloque «LCD I2C» de Educablocks ofrece `0x27 / 0x3F` como parámetro elegible, así que Educabot mismo contempla que cambie. Si algún día aparece un lote distinto, la línea dice qué evidencia había. Y si falla, el discriminador es **mirar, no probar**: `PCF8574` es `0x27`, `PCF8574A` es `0x3F`, y la diferencia se lee en el chip de la plaquita — una sola letra. Cinco segundos de observación en vez de dos compilaciones a ciegas.

### Cambiado
- **La placa del perfil dejó de ser un enum del tool y pasa a salir del catálogo.** Era `enum(["UNO", "ESP32", "no sé"])` en `opencode/tool/perfil.ts`: una **segunda fuente de verdad** sobre qué placas existen, que se desincronizó con la primera apenas el catálogo creció. El docente con una Educablocks UNO, un Bhoot o una Mis Ladrillos no tenía dónde caer — el enum le decía que su placa no existe. Ahora es un string: la lista vive en **un solo lugar**, el skill `placas`, y ampliarla es editar ese markdown, no tocar TypeScript y sacar versión. La validación no se pierde, **cambia de lugar**: al leer el perfil la placa se busca en el catálogo, y si no está, el bot vuelve a preguntar. La **variante** va en el mismo string a propósito (`Mis Ladrillos R10 v1.1`): meterla en un campo aparte obligaba a sumar una quinta columna al renglón `nombre | rol | genero | placa` de `## Personas`, que se parsea con una regex de cuatro grupos — los perfiles que ya existen en las compus de las escuelas dejarían de leerse.
- **La regla de la placa ya no describe un universo de dos.** Arrancaba con «no significan lo mismo en un UNO que en un ESP32» y una tabla comparativa de dos columnas. La tabla se queda, pero ahora es **un ejemplo para dimensionar**, no el universo completo. Y se sumó una prohibición que salió del propio trabajo de catalogación: **nunca afirmar el orden de los contactos de un conector** (RJ12, RJ25, las fichas de 3 pines). Es un patrón verificado en fabricantes de dos continentes — Educabot publica qué pin lleva cada puerto RJ12 pero no la posición de cada señal en los 6 contactos, y Makeblock publica el mapa de puertos en el código de su librería pero no el pinout del RJ25. El mapa **puerto → pin** se afirma; el contacto físico **siempre va a tester**.

## [0.3.78] — 2026-09-08

Tres semanas diciéndole a una docente que le faltaba PlatformIO mientras lo tenía instalado y andando. La causa raíz, confirmada hoy en la máquina real, y las dos cosas que la habían dejado invisible.

### Arreglado
- **CAUSA RAÍZ del «PlatformIO NO quedó instalado» que arrastrábamos desde hace tres semanas: PlatformIO se muda solo cuando el nombre de usuario no es ASCII.** En una máquina de la escuela Juana Manso la usuaria de Windows se llama `Dirección310` — con `ó`. PlatformIO Core **no soporta rutas con caracteres no-ASCII** (sus toolchains de gcc se rompen), así que en Windows **relocaliza su `core_dir` a la raíz del disco**: instala en `C:\.platformio` en vez de `C:\Users\Dirección310\.platformio`. Es comportamiento documentado de PlatformIO, no un bug de ellos. El instalador oficial lo dejó escrito en pantalla en esa máquina (`Creating a virtual environment at C:\.platformio\penv` … `The full path to platformio.exe is C:\.platformio\penv\Scripts\platformio.exe`), y `pio.exe --version` contestaba «PlatformIO Core, version 6.2.0». Tecnia Bot lo buscaba en **una sola ruta hardcodeada** (`$HOME/.platformio/…`) en **seis lugares distintos**, y en ninguno miraba `PLATFORMIO_CORE_DIR`. Es la **tercera vez** que este defecto muerde y ya tenía nombre en este repo: la lección «**TRES LUGARES DONDE BUSCAR, no uno**» del lanzador (`installer/abrir-tecnia-bot.cmd`), que se le aplicó a OpenCode y nunca a PlatformIO. Ahora los seis lugares —`bootstrap.ps1`, `diagnostico.ps1`, `install.ps1`, `bootstrap.sh`, `install.sh` y `opencode/tool/platformio.ts`— usan **una lista ORDENADA de candidatos, no una ruta**: `PLATFORMIO_CORE_DIR` → `$HOME/.platformio` → la raíz del disco de `$HOME` → `C:\.platformio` fijo → el PATH; y en cada carpeta se miran **`pio.exe` Y `platformio.exe`** (el mensaje final del instalador oficial nombra el segundo). La relocalización a la raíz **es sólo de Windows** y en Unix no se inventa. Los scripts de instalación y el diagnóstico le **preguntan `--version`** al primer candidato que existe (misma regla que `Buscar-Python`: cuesta un segundo, corre una vez, y atrapa un venv a medio armar); el tool **no** spawnea procesos porque está en el camino caliente y ya cachea — la asimetría está documentada en los dos lados. La lógica está repetida a propósito: ningún script hace dot-sourcing de otro, cada uno se copia y corre solo; lo que mantiene honestas a las seis copias es `tests/platformio-pio.test.mjs`, que le exige a cada archivo contemplar `PLATFORMIO_CORE_DIR` y la raíz del disco, y reproduce el caso de `Dirección310` sobre la función pura. Todos los tests nuevos verificados por mutación.
- **Los mensajes dicen la RUTA REAL, no «~/.platformio».** Cuando PlatformIO se relocaliza, decir la carpeta de siempre manda al docente a mirar una que no existe — que es exactamente lo que pasó durante tres semanas. El diagnóstico además distingue tres estados en vez de dos: instalado y responde, **el ejecutable está pero no contesta `--version`**, y falta; e informa el `core_dir` en uso y el valor de `PLATFORMIO_CORE_DIR`. Los cuatro pasos de «en cuál se cortó» se diagnostican contra la carpeta que PlatformIO usa de verdad: antes daban «NO existe» cuatro veces con PlatformIO instalado.
- **El filtro del log se comía la causa.** `diagnostico.ps1` filtraba `instalacion.log` por `[OK]|[X]|[!]|[..]|ERROR|WARN|Exception`, y la salida cruda de `get-platformio.py` no matchea ninguno de esos patrones. Del reporte de la escuela llegó esto entero: `[..] Instalando PlatformIO Core…` / `WARN 'python' (3.14.7) is already installed.` / `[!] PlatformIO NO quedo instalado.` — la causa estaba en el medio y nadie la imprimió, en el archivo cuyo encabezado promete «todo lo que hace falta para saber qué pasó». El resumen filtrado se queda, y debajo hay un bloque nuevo: si el log dice que PlatformIO falló, se imprimen las líneas **crudas** desde `Instalando PlatformIO Core` hasta el marcador, con tope de 40 líneas **diciendo cuántas se omitieron** (cortar en silencio es la misma falla que filtrar), truncadas a 300 caracteres como el log de OpenCode, y con el **usuario:clave tapado ANTES de imprimir** — mismo reemplazo que ya se usa para el proxy: este reporte se manda por WhatsApp y un índice de paquetes interno se configura como `https://usuario:clave@host/simple`. Si PlatformIO anduvo, no se imprime nada.

### Cambiado
- **La versión de Python queda FIJADA, en un archivo: `install/PYTHON_VERSION` (hoy `3.14.7`).** El ensayo de por qué instalar «la última de hoy» está mal ya estaba escrito en `bootstrap.ps1` — para OpenCode, resuelto en la 0.3.76 con `install/OPENCODE_VERSION` + `scoop hold`. Al bloque de Python nunca se le aplicó: seguía haciendo `scoop install python` a secas, y Python es el **primer eslabón** de la cadena que termina en PlatformIO. Se eligió 3.14.7 porque es la versión que **hoy, en la máquina real de la escuela**, instaló PlatformIO Core 6.2.0 y quedó verificada con `pio.exe --version`: no es una elección de catálogo, es la única con prueba de que la cadena entera funciona. Se lee relativo al script (el `.exe` copia `install\` entero) con la misma mecánica que `OPENCODE_VERSION`, y se deja fijada con `scoop hold python`. **Degrada con gracia a propósito**: si el archivo falta, o si `scoop install python@<versión>` falla porque el bucket ya no tiene esa versión, se instala sin fijar con un aviso claro en el log en vez de abortar — fijar una versión que no se resuelve no rompe una instalación, rompe todas las de la escuela el mismo día, y quedarse sin aula por un pin es peor que perder el pin. En Linux/macOS **no se toca nada**: `bootstrap.sh` no instala Python, sólo verifica que haya `python3` y remite al gestor de paquetes del sistema.
- **El diagnóstico decía «OK (otro python)» sobre instalaciones de Scoop perfectamente sanas.** El renglón «1. python (scoop)» —el primer eslabón de la cadena que explica por qué falta PlatformIO— comprobaba `scoop\shims\python.exe`, un archivo que **no existe en ninguna máquina y nunca existió**: el manifest `main/bucket/python.json` declara `bin: [["python.exe","python3"], …]`, y en Scoop `["archivo","nombre"]` significa «shimeá ESE archivo CON ESE nombre», así que el único shim que sale de ahí se llama `python3.exe` (además, `env_add_path: ["Scripts", "."]` mete la carpeta de la app en el PATH, y por eso `python` pelado resuelve igual). Medido en la VM Windows 10 sobre una instalación sana: `shims\python.exe` → False, `shims\python3.exe` → True, `apps\python\current\python.exe` → True. Ese `Test-Path` daba False **siempre**, así que el diagnóstico venía imprimiendo una mentira en cada reporte y mandaba a mirar al lado equivocado desde el paso 1. Ahora se comprueban las dos rutas que sí existen y **se dice cuál se encontró**. Queda anotado con un `TODO` —y un test que lo custodia— que ese mismo renglón todavía no descarta el señuelo de `%LOCALAPPDATA%\Microsoft\WindowsApps`: está fuera de alcance de esta versión, no olvidado.
- **El último recurso para Python se dispara por la señal correcta.** Si después de instalar no aparece **ningún** Python usable, se corre `scoop reset python` (rehace shims, `current` y PATH desde la versión ya instalada, sin descargar nada) y se vuelve a preguntar una vez; si sigue sin aparecer, gana el mensaje que explica cómo apagar el alias de la Microsoft Store. Una versión intermedia de este mismo cambio disparaba el reset cuando faltaba `scoop\shims\python.exe` teniendo la app, por analogía con el modo de falla que **sí** tiene OpenCode (Scoop extrae la app, arma `current` y aborta antes de crear el shim). Era un falso positivo: esa condición es verdadera en todas las máquinas, así que el reset habría corrido en cada instalación sin arreglar nada. `Buscar-Python` ya acertaba sin ayuda —su candidato número 2 es `apps\python\current\python.exe`, que sí existe—; el código estaba bien, el diagnóstico estaba mal. Dos tests nuevos impiden que ese disparador vuelva.

## [0.3.77] — 2026-09-07

Educabot entra al producto: la placa Educablocks UNO y los bloques de Educablocks, con los datos del *Libro de actividades* oficial. No toca instalador, bootstrap ni la versión fijada de OpenCode (sigue 1.18.18).

### Agregado
- **Skill `educabot`: la placa Educablocks UNO y los bloques de Educablocks/Robots.** Es un Arduino UNO (ATmega328P) con los 20 pines sacados a conectores RJ12 con código de colores: Tecnia Bot la compila y carga como `uno` a 9600, igual que hace el propio editor de Educabot (verificado en su código abierto: `arduino:avr:uno`, `avrdude -patmega328p -carduino -b115200`). Mapa puerto → pin con los dos puertos dobles, 3 (3+2) y 6 (6+7), que usan el ultrasónico y el motor; catálogo de módulos con su equivalente en `sensores`/`actuadores`; ocho equivalencias bloque → C++ generado → cómo se escribe en Tecnia Bot (`bloques-a-codigo.md` trae la tabla completa); la plataforma (tres niveles, el botón de «las dos llaves» que muestra el código, el plugin) y cuándo conviene cada herramienta. Dice con honestidad lo que no está publicado: el pinout del RJ12 (prohibido adivinarlo), el chip USB-serie, y que el tool `circuito` dibuja ESP32 y no esta placa. README pasa a 17 skills; test `skill-educabot`.
- **Skill `educabot` ampliado con el *Libro de actividades* oficial de Educabot** (180 páginas, copia en `docs/educabot/`, uso autorizado por el fabricante: `docs/permisos/educabot.md`). Lo que el libro corrige: los puertos "dobles" son **especiales E3, E4 y E6** y llevan **tres pines** más VIN (3+2+**11**, 4+5+**9**, 6+7+**10**): la velocidad del motor va por ese tercer pin PWM con los dos jumpers del puente H, no por `analogWrite(3)` como decía la versión anterior; el puerto 4 existe en la revisión del libro; la **matriz LED va al IIC** (el editor viejo usaba MAX7219: hubo dos módulos). Lo que agrega: las señales de cada conector RJ12 (diagrama p. 29, `docs/educabot/educablocks-uno-conectores.png`; el orden físico de los contactos sigue sin publicarse), el código de colores oficial (rosa/celeste/azul/verde/violeta/amarillo/rojo), LM335, DS18B20 y control IR en el catálogo, y los 17 proyectos del libro con sus puertos como escenas de ejemplo. Tests nuevos en `skill-educabot`.

## [0.3.76] — 2026-09-06

La API key de Google pasa a ser opcional: sin key, el agente usa Big Pickle, el modelo gratuito de OpenCode. Y se va la key embebida en el instalador.

### Cambiado
- **La CI ejecuta el instalador de Windows de verdad.** Job `windows` en `windows-latest` con PowerShell 5.1 (el de las escuelas, no `pwsh`): parsea todos los `.ps1` con el parser real y falla con archivo y línea; PSScriptAnalyzer en severidad Error; corre `bootstrap.ps1` de punta a punta sin atender (`TECNIA_SIN_PROMPT=1`, un reintento del paso entero porque el bootstrap es idempotente); verifica que OpenCode quede en la versión de `install/OPENCODE_VERSION` con `hold`, que `opencode.json` tenga el agente y `opencode/big-pickle`, y que `pio.exe` responda; compila `ejemplos/_test-librerias` para `uno` (ESP32 a pedido por `workflow_dispatch`, tarda 5 min y baja 300 MB); desinstala con `-Conservar` y comprueba que no quede rastro; sube `instalacion.log` siempre. Antes la CI corría sólo en Linux y ningún `.ps1` se ejecutaba: esta semana el PowerShell real cazó dos errores de sintaxis que 243 tests no vieron. `build-installer.yml` además parsea la copia instalada por el `.exe` y verifica `OPENCODE_VERSION` y `MANIFEST.sha256`.
- **`pnpm typecheck` pasa: 88 errores → 0**, y la CI de Linux lo corre. `@opencode-ai/plugin` fijado a la misma versión que `OPENCODE_VERSION` y `@types/bun` en vez del shim a mano de `env.d.ts`; `noUncheckedIndexedAccess` intacto (los `possibly undefined` se resolvieron con guards, no con `!`). `pnpm-workspace.yaml` deja explícito que `msgpackr-extract` no se compila.
- **`TECNIA_SIN_PROMPT`**: instalaciones desatendidas (CI, despliegue a varias PCs) no preguntan la key de Google y siguen con Big Pickle.
- **La versión de OpenCode queda FIJADA, en un solo archivo, para Windows y Linux**: `install/OPENCODE_VERSION` (hoy `1.18.18`, la validada en la VM con Big Pickle y el override del agente). Antes `bootstrap.ps1` hacía `scoop install opencode` a secas y cada PC se llevaba la última versión de ese día (en la VM ya ofrecía la 1.18.29, sin probar), mientras `bootstrap.sh` fijaba a mano una versión distinta y vieja (1.17.15); la capa depende de detalles que OpenCode cambia entre versiones (`default_agent`, `instructions`, `agent.<nombre>.model`, `tui.json`, plugins). Ahora los dos bootstraps leen el archivo (relativo a su propia carpeta, así viaja dentro del `.exe`) y cortan con mensaje claro si falta. En Windows se instala `scoop install opencode@<versión>` — Scoop regenera el manifest para esa versión con el bloque `autoupdate` (avisa "Attempting to generate manifest", es normal) — y enseguida `scoop hold opencode`, que escribe `"hold": true` en `current\install.json` y hace que `scoop update *` la saltee: así tampoco se pisa el binario `baseline` que se copia en CPUs sin AVX2. Si ya hay otra versión instalada **no se desinstala nada**: si la fijada está en el disco se activa con `scoop reset opencode@<versión>` (sólo mueve `current` y rehace shims); si no, se avisa y se deja. `diagnostico.ps1` muestra fijada vs instalada, si el hold está puesto y qué versiones hay en disco. Tests nuevos en `tests/opencode-version.test.mjs`, verificados por mutación. `update.ps1`/`update.sh`/`/actualizar` no tocan OpenCode (sólo bajan el fuente y reinstalan la capa), así que respetan el pin sin cambios.
- **El bootstrap sólo da por instalado a OpenCode si Scoop lo tiene registrado** (`Test-OpenCodeScoop`: existe `scoop\apps\opencode\current\manifest.json`) **y además arranca**. En la VM, tras `scoop uninstall opencode`, el instalador decía "[OK] OpenCode ya esta instalado" y no instalaba nada: en `scoop\shims\opencode.exe` quedaba un binario entero de 178 MB que Scoop no administra, `Get-Command` lo encontraba y `Test-OpenCode` decía que sí. Ahora ese caso avisa "Hay un opencode.exe suelto que Scoop no administra" e instala la versión fijada (Scoop sobreescribe el shim; no se borra nada antes). Si Scoop no logra registrarla y el exe suelto sigue ahí, el aviso final dice que probablemente está bloqueado y qué hacer.
- **`scoop hold` fallaba y el instalador decía [OK]**: verificado en `libexec/scoop-hold.ps1`, si la app no está imprime `ERROR 'x' is not installed` con `Write-Host` y termina con exit 0 (`exit $exitcode` con la variable sin definir). `Fijar-OpenCode` ahora detecta una línea que empieza con `ERROR` o `$LASTEXITCODE` distinto de 0, imprime "[X] No se pudo fijar la version: ..." y nunca el [OK] en ese caso.
- **`Reparar-Shim` ya no copia el programa entero (178 MB) como lanzador**: usa `scoop reset opencode`, que rehace shims, `current` y PATH desde la versión instalada sin descargar nada (`libexec/scoop-reset.ps1`). Esa copia era el origen del binario fantasma de arriba. Queda sólo como último recurso si el reset falla, con un aviso de que ese archivo queda fuera de Scoop. `diagnostico.ps1` marca el shim como "binario copiado a mano, no administrado por Scoop" si pesa más de 1 MB.
- **Se eliminó la key de Google embebida en `install.ps1`/`install.sh`** (la que usaba el instalador desde la v0.3.36 cuando nadie pegaba la suya) y **se rotó**: ya no sirve y no queda ninguna key en el repo. Un test nuevo (`tests/modelo.test.mjs`) lo verifica buscando literales con forma de key y las palabras con que se la nombraba. También se corrige `docs/api-key-google.md`, que decía que la key "nunca vive en este repositorio" cuando sí vivía.
- **Sin API key, Tecnia Bot usa `opencode/big-pickle`** (Big Pickle, el modelo gratuito de OpenCode Zen: sin cuenta ni login). Con key de Google guardada en `auth.json`, sigue usando `google/gemini-3.5-flash-lite`. El instalador escribe la elección como override por agente en `opencode.json` (`agent` → `tecnia-bot` → `model`), sin tocar el resto de la config del docente, y la **re-evalúa en cada corrida** (instalar, "Reparar Tecnia Bot", `/actualizar`): quien agrega una key después con `/connect` pasa a Gemini en la próxima corrida. Si `opencode.json` no se puede parsear, se deja intacto y se imprime cómo agregar el override a mano.
- **El modelo sale del frontmatter del agente**: `opencode/agent/tecnia-bot.md` ya no declara `model`. Se descubrió en la VM que, con el override escrito en `opencode.json`, el agente seguía en Gemini: OpenCode hace `mergeDeep(config.agent, agentes .md)` (`config.ts`), o sea que los `.md` se mezclan *encima* del JSON y el `model:` del frontmatter siempre ganaba. Ahora la única fuente del modelo es `opencode.json` → `agent.tecnia-bot.model`, escrita por el instalador. El test que exigía un modelo fijado (no `-latest`) en el frontmatter pasa a exigir que el frontmatter **no** tenga `model`; otro verifica que `install.ps1` e `install.sh` usen los mismos ids y que ningún `.md` de `opencode/agent/` declare modelo.
- **El prompt de la key dice que es opcional** ("Enter para seguir sin key: Tecnia Bot va a usar el modelo gratuito Big Pickle de OpenCode"), y al final el instalador imprime **exactamente qué modelo quedó configurado** y cómo cambiarlo. Sin key ya no se toca `auth.json` ni la variable de entorno `GOOGLE_GENERATIVE_AI_API_KEY`. Se dice sin vueltas lo que OpenCode documenta de Big Pickle: es gratis **por tiempo limitado** y, mientras lo sea, **las conversaciones pueden usarse para mejorar el modelo** — este producto lo usan menores, y se avisa en el instalador, el README y la guía de la key.
- **Las instalaciones existentes se limpian solas**: una máquina instalada con la v0.3.75 o anterior tiene la key compartida rotada en `auth.json` y, en Windows, en la variable de usuario `GOOGLE_GENERATIVE_AI_API_KEY` — una credencial muerta que el instalador daba por buena porque sólo miraba "hay key de google". Ahora la reconoce por su **SHA-256** (en el repo queda el hash, nunca el literal), la quita de los dos lugares preservando otras credenciales, avisa ("Se quitó la key de respaldo compartida que traían las versiones anteriores (ya no es válida)") y recién después decide el modelo. Si alguien la pega en el prompt desde un apunte viejo, se rechaza por el mismo motivo.
- **`diagnostico.ps1`** informa el modelo configurado para `tecnia-bot` (leído de `opencode.json`/`.jsonc`), si hay key de Google en `auth.json` (sólo si hay, nunca el valor), si esa key es la compartida vieja (por hash) y avisa si las cosas no cierran (key sin Gemini, o Gemini sin key).
- **README**: la fila de Tecnologías documentaba `google/gemini-flash-lite-latest`, un alias abandonado en la 0.3.63; ahora dice el id real (`google/gemini-3.5-flash-lite`) y suma Big Pickle.

### Arreglado
- **CAUSA RAÍZ del "OpenCode no arranca en esta máquina" que perseguíamos desde la capacitación del 20 de agosto: RedirectionGuard.** Inno Setup 6.7.0 (enero 2026) activa por defecto esa mitigación de Windows en el instalador y la heredan sus procesos hijos: `bootstrap.ps1` y el lanzador cuando se abre desde la última pantalla. La mitigación bloquea atravesar junctions creados sin privilegios, y Scoop enlaza cada app por el junction `apps\<app>\current`. Bajo el instalador, `opencode.exe` "no existía", el shim decía `Shim: Could not determine if target is a GUI app`, Scoop no podía rehacer shims (`Can't shim: File doesn't exist`) y el bootstrap concluía que OpenCode no arrancaba; a mano, el mismo binario contestaba al instante. La CI instala la última versión de Inno, así que todos los `.exe` publicados desde enero lo llevaban. Ahora `installer/tecnia-bot.iss` declara `RedirectionGuard=no`, con la justificación al lado: este instalador nunca eleva (`lowest`) e instala en el perfil del usuario, no hay privilegio que escalar. Reproducido y verificado en la VM con el `.exe` compilado localmente, desde el estado de una notebook real.
- **`Test-OpenCode` deja escrito por qué decide** (shim en PATH, bits del PowerShell, código de salida y salida del binario real, junction `current` y su destino, listado real de la carpeta, identidad del proceso): así se encontró la causa de arriba. Si el shim existe pero no contesta, se aparta como `opencode.exe.roto` en vez de borrarlo, y Scoop crea el suyo limpio.
- **`Test-OpenCode` ya no depende de que `opencode` esté en el PATH del proceso.** Lanzado desde el instalador, el proceso hereda un PATH sin `scoop\shims` y `Get-Command opencode` fallaba: el bootstrap iba por la rama de instalar aunque todo estuviera bien. Ahora, sin shim en el PATH, prueba directamente el binario real. La salida de `scoop reset` se muestra filtrada en el log en vez de tragarse: en una corrida bajo Inno el reset falló al rehacer el shim con un error de `Remove-Item` que no se pudo reproducir a mano; con este cambio, si vuelve a pasar, la causa queda escrita.
- **"OpenCode no arranca" cuando el que falla es el shim de Scoop.** Reproducido en la VM y en una notebook: el lanzador de 20 KB de Scoop tiró `Shim: Could not determine if target is a GUI app` justo después de que Scoop se actualizó a sí mismo, mientras `opencode.exe` andaba perfecto; el bootstrap concluía que OpenCode no arrancaba y el lanzador mostraba el cartel rojo. Ahora, si el shim falla dos veces, `Test-OpenCode` le pregunta al binario real (`scoop\apps\opencode\current\opencode.exe`); si contesta, OpenCode arranca, lo roto es el shim y se rehace con `scoop reset`. El lanzador usa el binario real primero, el shim después y el PATH al final.
- **Al instalar la versión fijada, si Scoop dice "already installed" se la activa.** En la notebook la carpeta 1.18.18 existía desde agosto pero `current` apuntaba a 1.18.29; Scoop avisaba que ya estaba instalada y el bootstrap reintentaba la misma instalación. Ahora la activa con `scoop reset opencode@<versión>`.
- **El pin de OpenCode se aplica aunque la versión fijada nunca haya estado en esa máquina.** Una notebook real venía de 1.18.19 → 1.18.29 (auto-update) y el bootstrap decía "se deja como está": el pin no servía para nada. Verificado en el código de Scoop: `scoop install opencode@<versión>` con otra versión instalada la pone AL LADO y cambia `current`, no borra nada. Ahora la instala, relee la versión y comprueba que arranque; si OpenCode está abierto lo dice y pide cerrarlo y volver a Reparar.
- **El lanzador reintenta una vez antes de decir "OpenCode no arranca".** En la misma notebook dijo que no arrancaba y OpenCode abrió un segundo después. Igual que el bootstrap: 3 segundos de espera y segundo intento.
- **El bootstrap deja de creerle a Scoop en silencio.** Scoop escribe sus errores con `Write-Host` (stream de información) y `2>&1` no los captura en PowerShell 5.1: `scoop hold` y `scoop reset` fallaban ("is not installed", "instances of opencode are still running") y el instalador decía [OK]. Ahora captura todos los streams (`*>&1`), relee la versión activa después del reset y, si no cambió, lo dice con la causa ("Tecnia Bot está abierto: cerralo y volvé a correr Reparar"). Tests que exigen `*>&1` en las tres invocaciones y la relectura tras el reset.
- **El pin de OpenCode se saltaba solo: OpenCode se auto-actualiza.** Una hora después de fijar 1.18.18 con `scoop hold`, la VM corría 1.18.29. OpenCode, ante cualquier versión *patch* nueva, se actualiza sin preguntar (`cli/upgrade.ts`), y en Scoop lo hace con `scoop install opencode@<nueva>`: una instalación explícita que **no respeta el hold** (el hold sólo frena `scoop update`) y que además reescribe `install.json` sin la marca. Ahora `install.ps1` e `install.sh` escriben `"autoupdate": false` en `opencode.json`: la versión la decide `install/OPENCODE_VERSION`, y las actualizaciones llegan por Reparar o `/actualizar`, probadas. Test que exige la clave en los dos instaladores.
- **`compile`/`flash`/`both` ya no pueden colgarse para siempre.** `run()` no tenía timeout: la primera compilación baja el toolchain sin mostrar progreso y parecía un cuelgue. Ahora 15 minutos para compilar/cargar y el bootstrap de `reparar` (override `TECNIA_PIO_TIMEOUT_MS`), 60 s para `pio --version` y `device list`; al vencer, el mensaje dice "sigue descargando herramientas o se colgó; probá de nuevo, la segunda vez es rápido". Cancelar desde OpenCode sigue cortando.
- **El error de compilación llega recortado alrededor del primero real** (±15 líneas del primer `error:` más las últimas 10, con conteo de omitidas) en vez de las 3000 líneas de warnings que consumían el contexto del modelo. La traducción de errores se hace sobre el texto completo, antes de recortar.
- **Windows:** `Get-CimInstance` en vez de `Get-WmiObject` (no existe en PowerShell 7) y salida en UTF-8 (los nombres de dispositivo con tildes llegaban rotos).
- **Tests de comportamiento de `execute()` para las seis acciones** (`tests/platformio-execute.test.mjs`, 20): compilación sana y rota, pio ausente, `flash` sin placa y con CH340 detectado, `both` que frena si la compilación falla y busca la placa después de compilar, timeout y cancelación, diagnóstico sin PowerShell fuera de Windows. La tool más crítica no tenía ninguno. 243 → 263 tests.
- **`/actualizar` no se cuelga ni revienta.** El tool leía la salida del proceso DESPUÉS de esperar que terminara (si llenaba el buffer, deadlock), lanzaba PowerShell fuera de un try/catch y consultaba GitHub sin timeout: en una escuela que bloquea GitHub, `/diagnostico` quedaba colgado detrás de ese fetch. Ahora lee stdout/stderr antes de esperar, tiene timeout de 8 s con aviso de red bloqueada, y si PowerShell no arranca lo dice sin excepción. Tests de comportamiento (fetch que nunca responde, spawn que falla, pipe que sólo termina si se lee).
- **`diagnostico.ps1` ya no busca una carpeta de red de una escuela.** Escribía primero en `\\192.168.100.9\Compartido` (la IP de UNA escuela, con datos de la máquina adentro): en cualquier otra red, `Test-Path` a un UNC inexistente puede tardar decenas de segundos. Ahora escribe en el Escritorio (o `%LOCALAPPDATA%\TecniaBot`, o TEMP); una carpeta compartida sólo con `-Compartido <ruta>`.
- **Desinstalar limpia lo que dejaba y pregunta antes de borrar datos personales.** Saca de `opencode.json` las dos rutas absolutas de `instructions` (perfil/memoria) y el bloque `agent.tecnia-bot`; `default_agent` sólo si es el nuestro; si el JSON no parsea, avisa y no lo toca. Pregunta (20 s, No por defecto; `-Conservar`/`-Borrar` para automatizar) antes de borrar la key de Google y los archivos de perfil/memoria. La desinstalación silenciosa de Inno pasa `-Conservar`. `uninstall.sh` espejo.
- **Bootstrap:** conserva los últimos 5 `instalacion-<fecha>.log` en vez de pisar el único log en cada Reparar (se perdía la falla original); silencia en una línea el `WinError 1921` con que pip falla al auto-actualizarse al final de la instalación de PlatformIO (`get-platformio.py` no tiene opción para saltearlo; no afecta a PlatformIO, pero decía "Listo" y abajo un error de Python); lanza `install.ps1` por `$PSHOME\powershell.exe`, no por nombre.
- **Lanzador y diagnóstico honran `XDG_CONFIG_HOME`** como ya hacían `install.ps1` y `bootstrap.ps1`: con la variable seteada, el lanzador creía que faltaba la capa y entraba en un bucle de "volvé a correr el instalador".
- **`docs/rollback.md`:** punto seguro unificado en v0.3.69 (decía v0.3.69 y v0.3.62 en el mismo documento). Test nuevo `tests/robustez.test.mjs` (12 invariantes), cada uno verificado por mutación.
- **El prompt, las tools y los docs dicen lo mismo.** El prompt afirmaba que las acciones de `platformio` eran "exactamente" cinco y "no existe ninguna otra", y sesenta líneas más abajo mandaba usar `reparar` con un parámetro `accion` que el tool no tiene (es `action`): ahora lista las seis acciones, usa `action:` en todos los ejemplos y la description del tool incluye `reparar`. El prompt nombra los 16 skills (faltaban `librerias`, `comunicacion-serial`, `fichas` y `circuitos-visuales`) y las tools `ficha` y `ayuda`; `/ayuda` y el micro-sitio listan `/reparar`. Una sola instrucción para "falta PlatformIO": primero el bot corre `reparar`, plan B el menú inicio; en Linux/Mac el comando exacto (`bash install/bootstrap.sh`) en vez de "instalá con el instalador oficial". Un solo mensaje canónico para reinstalar desde cero.
- **Modo aula: la placa NO se persiste.** `perfil` la guardaba (y su propia description lo decía) mientras el prompt aseguraba lo contrario; en una compu compartida, la placa del alumno anterior confundía al siguiente. Ahora en aula se ignora y se pide en cada sesión; tests de comportamiento.
- **El monitor serial toma `monitor_speed` del `platformio.ini`** del proyecto (env pedido, `[env]`, primer env) y sólo cae a 9600 si no hay ini. La description prometía "baudios automáticos" con 9600 fijo, y el ESP32 va a 115200: basura en pantalla garantizada.
- **Tool `circuito`: LEDs del ESP32 con 220Ω**, no 330Ω (3.3V; coherente con las skills). También en las dos plantillas de protoboard.
- **README y micro-sitio honestos**: 16 skills y 4 comandos (decían 14 y 3), "offline" reformulado (los materiales generados funcionan sin internet; el chat necesita conexión), instalador de 7,4 MB (decía 2,5). Test nuevo `tests/coherencia-prompt.test.mjs`: cada ejemplo de `platformio` del prompt usa `action:` con un valor del enum real, cada skill está nombrada, cada comando está en `/ayuda` y en el sitio, y los conteos del README son los reales.
- **Skills: errores técnicos que rompían en el aula, verificados contra Espressif/Worldsemi/HC-SR501.** Teclado 4x4 sin GPIO12 (strapping MTDI: con pull-up la placa no arranca); DHT unificado en GPIO4 en tabla, código y resumen (el código leía GPIO15 y el docente cableaba GPIO4: lectura `nan`); resistencia de LED coherente en `diagramas-conexion`, `gotchas-hardware` y `modulos-avanzados` (220Ω en 3.3V, 330Ω en 5V, medir Vf: tres skills decían "330Ω siempre" y `esp32` demostraba que a 3.3V no prende); PIR HC-SR501 con OUT de 3.3V directo al GPIO (tres lugares decían 5V con divisor); GPIO2 sólo importa junto con GPIO0 en LOW; watchdog sólo en ESP32 (el AVR no lo trae activo); ADC2 inutilizable con WiFi en la tabla de `esp32`; NeoPixel con nota de nivel 0,7·VDD; `modulos-avanzados` aclara que sus pines son ESP32 y da los equivalentes UNO.
- **Tool `circuito`:** el pull-up del DHT depende del módulo (3 pines ya lo trae; sensor pelado de 4 patas, 10kΩ) y el preset `lcd-esp32` avisa el problema de 5V en SDA/SCL (GPIO21/22 no toleran 5V: alimentar a 3.3V o conversor bidireccional).
- **`librerias`:** filas nuevas `deanisme/SevSeg` y `waspinator/AccelStepper`, que `modulos-avanzados` usaba sin declararlas (compilación cortada sin salida); ids confirmados en el registro oficial de PlatformIO y compilados en la VM.
- **Prompt:** en el chat va tabla de colores + ASCII; Mermaid sólo si se escribe un `.md` (la terminal no lo renderiza; el prompt pedía Mermaid SIEMPRE y contradecía a `diagramas-conexion`).
- **Test nuevo `tests/skills-coherencia.test.mjs`:** ningún snippet ESP32 usa GPIO12/15 como pin de trabajo; el DHT usa un único GPIO; todo `#include` de las skills tiene fila en `librerias`; la advertencia del PIR no dice 5V.
- **Fichas:** las 17 hojas del instalador vuelven a coincidir con su fuente (02, 04, 08 y 14 con dibujos propios en vez de fotos de catálogo; la 09 con el divisor del LDR como lo enseña el skill `sensores`, fix portado a `fichas-tecnialab/src/dibujos/ldr.mjs`) y ahora viajan firmadas: `opencode/skills/fichas/MANIFEST.sha256` se verifica en cada corrida de tests y con `pnpm fichas:check`; `pnpm publicar` en el repo de fichas copia, regenera el índice y firma. Antes cinco de diecisiete diferían en los dos sentidos y ningún test lo veía. El SKILL.md ya no marca hojas con foto de terceros: no queda ninguna.
- **`/actualizar` instala solo el último release publicado.** `update.ps1`/`update.sh` resuelven el tag con la API de GitHub (`releases/latest`, con User-Agent y TLS 1.2) y bajan `archive/refs/tags/<tag>`; antes bajaban la punta de `main` (código sin publicar) aunque el comentario decía "último release". Verifican que el `VERSION` descargado coincida con el tag ANTES de reemplazar la copia instalada; si algo falla, la copia queda intacta. Si ya estás en la última no descargan nada. En un clon de git nunca más `git reset --hard` ni `git clean`: si hay cambios sin commitear abortan sin tocar nada, y si está limpio se paran en el tag. `actualizar.ts` también consulta `releases/latest` (antes leía `main/VERSION` y se contradecía con el script).
- **Test nuevo para una trampa de PowerShell que la CI de Linux no ve**: `"$variable: texto"` se lee como prefijo de ámbito y el archivo no parsea. El PowerShell 5.1 real de la VM lo cazó dos veces en `update.ps1`; `tests/ps1-variables.test.mjs` lo prohíbe en todos los `.ps1` (la forma segura es `${variable}:`).
- **`/reparar` decía "PlatformIO sigue sin instalarse" después de instalarlo bien, y `compile` seguía fallando hasta reiniciar OpenCode**: `pioBin()` cacheaba la ruta del binario y, cuando PlatformIO no estaba, cacheaba también el fallback `"pio"`. Como `execute()` corre `pio --version` ANTES de reparar, el cache quedaba en `"pio"`, y al final se comprobaba `existsSync("pio")` — un archivo relativo al cwd, no el PATH — que daba falso aunque `~/.platformio/penv` ya tuviera el binario. El docente quedaba en un loop de /reparar. Ahora sólo se cachea una ruta real, y antes/después de reparar se vuelve a resolver sin cache (`pioDisponible()`). Test nuevo `tests/platformio-pio.test.mjs`: instala un `pio` falso en un HOME temporal después del primer chequeo, sin reiniciar el módulo, y exige que se detecte; falla con el código viejo.
- **`reparar` no podía correr cuando faltaba PlatformIO**, que es el único caso para el que existe. `execute()` hacía un pre-chequeo `pio --version` para toda acción salvo `diagnostico` y, si fallaba, devolvía el texto de `pioNoEncontrado()` ("Menú inicio → Reparar Tecnia Bot") — también para `reparar`, así que la rama de reparación era inalcanzable. Reproducido en la VM Windows 10 con `.platformio` movida: `/reparar` contestaba "andá al menú inicio" y no instalaba nada. Ahora el pre-chequeo también excluye `reparar`. Tests en `tests/platformio-pio.test.mjs`: `execute({action:"reparar"})` sin pio no devuelve ese texto y llega a su rama (Linux: "solo para Windows"; win32 simulado: "No encuentro el instalador"), mientras `compile` sin pio sigue avisando.
- **La ficha del LDR se contradecía con el skill y con el preset de `circuito`**: la hoja `09-ldr` dibujaba la resistencia de 10k arriba y el LDR abajo (1023 a oscuras, 0 al sol), mientras `skills/sensores`, el preset `ldr` de `circuito` y el proyecto 15 usan el LDR arriba (0 a oscuras, 4095 con luz). Un docente imprimía la ficha, le preguntaba al bot y recibía la lectura invertida. Se dio vuelta la ficha (dibujo, tensiones del punto medio y lecturas), sin tocar ninguna condición de código: gana el cableado del skill, que además es el intuitivo ("más luz, número más grande").
- **La protoboard ya no se explica por "filas" ni "columnas"**: el skill de Arduino decía que lo que se une es la FILA y el material de cátedra que es la COLUMNA, cada uno presentando al otro como "el error típico". Depende de cómo se apoye la placa. Ahora `skills/arduino`, la leyenda y el aviso de `circuito` y el proyecto 01 describen la protoboard por marcas fijas (el grupo de cinco, el canal central, los buses), y el texto vale mire como mire el alumno.

## [0.3.75] — 2026-08-23

`/reparar` podía avisar que PlatformIO quedó instalado sin haber corrido la reparación.

### Arreglado
- **`reparar` de la tool `platformio` daba un OK falso**: contestaba "Listo: PlatformIO quedó instalado" con sólo comprobar que estuviera presente AL FINAL — si el bootstrap ni siquiera llegaba a arrancar (PowerShell fuera del PATH, una política que lo bloquea, el antivirus) y PlatformIO ya estaba de una instalación anterior, el tool informaba un éxito por una reparación que nunca corrió. Ahora mira si PlatformIO está antes y después, distingue "lo instalé" de "ya estaba", y si el proceso ni pudo lanzarse (código 127) lo dice sin afirmar nada sobre la instalación — con "Reparar Tecnia Bot" del menú inicio como salida si esto falla. Salió de mirar los tiempos de una corrida real: 8,1 s en total, cuando instalar PlatformIO de cero tarda mucho más. Tests: 151 → 152.

## [0.3.74] — 2026-08-23

Nuevo comando `/reparar` + el bot deja de inflar "estás al día" a "todo al día".

### Nuevo
- **Comando `/reparar`**: corre el instalador completo (Scoop, OpenCode, Python, PlatformIO, capa educativa) revisando y completando lo que falte, sin tocar lo que ya está. Antes, pedirle en lenguaje natural "reparar tecnia bot" caía en la tool `actualizar`, que sólo mira la versión — un comando explícito saca la ambigüedad de que el modelo tenga que interpretar bien la intención.

### Arreglado
- **El bot decía "con PlatformIO y todo al día" sin haberlo mirado**: un docente pidió reparar, el modelo llamó a `actualizar` (que sólo devuelve la versión) y estiró la respuesta a "todo al día" — PlatformIO no estaba, se instaló recién en el mensaje siguiente. El alcance real ahora viaja en la respuesta de la propia tool y no sólo en el prompt (que se puede editar, resumir o quedar atrás): las cuatro respuestas de `actualizar` aclaran que sólo miran la versión. Tests: 148 → 151.

## [0.3.73] — 2026-08-23

Al diagnóstico le faltaba el único log que explica por qué falla un mensaje ya con todo instalado.

### Arreglado
- **`/diagnostico` no incluía el log de OpenCode**: juntaba el del bootstrap y el del instalador de Inno, que sólo cuentan cómo fue la instalación — ninguno sabe nada de lo que pasa después, con todo funcionando, que es cuando apareció "Failed to send prompt — Unexpected server error. Check server logs for details" sin forma de verlos. Ahora también junta las líneas ERROR y WARN (las últimas doce) del log de OpenCode; volcarlo entero sería tan inútil como no mandarlo. De paso se tapa cualquier credencial de proxy (`usuario:clave@proxy`) antes de imprimir el diagnóstico — no es la key de la API, pero es una credencial igual, en un archivo que circula por WhatsApp.

## [0.3.72] — 2026-08-20

El bot instala PlatformIO solo, en vez de mandar a buscar un acceso directo.

### Nuevo
- **`platformio` con acción `reparar`**: el docente dice "instalá platformio" o "hacelo" y el bot corre el bootstrap él mismo, en vez de derivarlo al menú inicio a correr un script a mano — el prompt se lo prohibía explícitamente hasta esta versión ("no instalás PlatformIO automáticamente"). Avisa antes que son unos 60 MB y varios minutos. De paso, el error trae escritas las dos causas habituales (el señuelo de Python de la Microsoft Store y el bloqueo de pypi.org) para que el modelo las reconozca en la conversación, en vez de tener que pedir el `instalacion.log` por foto de pantalla una tercera vez. Tests: 146 → 147.

## [0.3.71] — 2026-08-20

El bot mandaba a un acceso directo de reparación que no existía.

### Arreglado
- **"Volvé a correr el instalador desde el menú inicio" era un consejo imposible de seguir**: la v0.3.70 mejoró el mensaje, pero de los tres accesos directos instalados (abrir, diagnosticar, desinstalar) ninguno reinstala — una docente fue a buscarlo y no estaba. Ahora existe **Menú inicio → "Reparar Tecnia Bot"**, que corre el mismo bootstrap que ya usaba el lanzador para autocompletarse, y el tool nombra el acceso TAL CUAL, no "el instalador". Se sumó un test que contrasta cada acceso directo que el bot menciona contra los `[Icons]` reales del instalador — escribiéndolo apareció un segundo bug: el helper que limpiaba el `.iss` para comparar se comía `{autoprograms}`, la constante que identifica justo un acceso directo, así que el test encontraba cero accesos siempre, dijera lo que dijera el archivo. Se actualizó también `docs/rollback.md`: el punto seguro de vuelta atrás pasa de la v0.3.62 a la v0.3.69. Tests: 144 → 146.

## [0.3.70] — 2026-08-20

Python apuntaba al señuelo de la Microsoft Store, y un OpenCode sano se declaraba muerto.

### Arreglado
- **El instalador caía en el "Python" falso de la Microsoft Store**: Windows deja un `python.exe` en `WindowsApps` que sólo abre la tienda, y esa carpeta suele ir antes que los shims de Scoop en el PATH. El instalador probaba el shim de Scoop y, si no estaba, caía a `python` a secas — que resolvía directo al señuelo, justamente cuando no había otro Python en el PATH. Ahora `Buscar-Python` prueba varios lugares, descarta `WindowsApps` de entrada y le pregunta a cada candidato si es Python en vez de suponerlo por dónde vive.
- **`Test-OpenCode` declaraba muerto un OpenCode que andaba**: el shim de Scoop escribe "Could not determine if target is a GUI app" cuando el antivirus tiene tomado un binario recién bajado (casi 200 MB) — un falso negativo que disparaba una reinstalación innecesaria sobre algo que la misma docente usó ese mismo día. Ahora reintenta una vez, tres segundos después. Es, muy probablemente, el mismo misterio que explicaba bootstraps que morían a los 2,4 segundos y andaban perfecto corridos a mano dos minutos más tarde.
- **El diagnóstico mandaba a instalar Visual Studio Code**: `/diagnostico` le pidió al modelo "explicá brevemente los pasos" sin decir cuáles, y la documentación oficial de PlatformIO ofrece cinco métodos — el modelo eligió el más difundido en internet, que no es el que usa Tecnia Bot (PlatformIO Core). Ahora el tool y el comando nombran la única reparación que corresponde, con la prohibición explícita de nombrar VS Code. También el diagnóstico reporta ahora en qué eslabón se cortó la instalación de PlatformIO (Python, script, entorno, `pip install`) en vez de un genérico "FALTA". Todo salió del `instalacion.log` de una sola máquina de una capacitación real (Escuela Juana Manso, 20/08); decenas de máquinas instalaron sin problema. Tests: 141 → 144.

## [0.3.69] — 2026-08-20

Un `.describe()` que mentía dejaba seis fichas invisibles, y un script de soporte que nadie podía correr.

### Arreglado
- **El navegador se seguía abriendo solo, aunque el código ya estaba arreglado**: el reporte "cada vez que le pido algo me abre esto" seguía apareciendo cuando `circuito.ts` ya defaulteaba a no abrir — porque el modelo no lee el código, lee el `.describe()` del tool, y ahí seguía diciendo "si es true (default)". Un `.describe()` que miente es peor que no tenerlo: la implementación queda bien y nadie la invoca como corresponde.
- **Seis de las diecisiete fichas eran inencontrables**: `normalizar()` no trataba el espacio como separador, así que "corriente alterna" no matcheaba contra el archivo `06-corriente-alterna.html`. Se llevaba puestas todas las fichas de nombre compuesto (las dos de corriente, entradas y salidas, arduino uno, sensor shield, tecnia bot) — el bot contestaba que no existían, sin tirar error.
- **`reportar.ps1` no tenía acceso directo**: ciento once líneas instaladas y muertas, porque para correrlo había que abrir PowerShell a mano — justo lo que alguien con un problema no hace. Se absorbió en `diagnostico.ps1`, que sí tiene botón, junto con el bloque de credenciales y el chequeo de política de ejecución (una GPO de escuela puede bloquear todo sin avisar). De paso, ese bloque dejó de imprimir `$_.Exception.Message`: con el JSON roto ese mensaje suele citar el fragmento que no pudo leer, y ese fragmento sale de `auth.json` — con la clave adentro, justo en el único caso en que alguien manda el reporte.
- **Seis tests eran de cartón**: entre otros, `Test-OpenCode` exigía la palabra `LASTEXITCODE` en el código sin exigir que el resultado saliera de ahí, y `scoop install` tenía techo de fallos permitidos pero no piso — cero instalaciones exitosas pasaba en verde, literalmente el estado de la v0.3.48. Todos verificados por mutación.

### Nuevo
- **`docs/rollback.md`**: guía de cómo volver atrás una versión, escrita antes de necesitarla.

## [0.3.68] — 2026-08-20

El lanzador podía disparar un segundo bootstrap en paralelo con el de Inno.

### Arreglado
- **Regresión que sólo aparecía con muchas máquinas a la vez**: si la marca de instalación en curso seguía puesta a los 5 minutos, el lanzador se rendía, veía que faltaba sólo la capa educativa y llamaba a `:reparar` — que lanzaba un SEGUNDO `bootstrap.ps1` en paralelo con el que Inno todavía tenía corriendo. Es el mismo bug de instalaciones simultáneas que el `SetupMutex` de la v0.3.53 arregla, pero el mutex sólo bloquea un segundo `Setup.exe`, no un bootstrap lanzado desde el `.cmd` — y con 20 máquinas de un aula bajando OpenCode, Python y PlatformIO por el mismo enlace, pasar los 5 minutos es el caso normal, no el raro. Tres arreglos: `:reparar` ahora mira la marca antes de tocar nada, el techo de espera sube de 5 a 20 minutos, y la heurística de "marca huérfana" exige también que la capa educativa esté instalada (antes daba positivo en medio de una instalación normal y la borraba). Además, el `scoop uninstall opencode` que se había sacado del código en la v0.3.58 por ser la única operación capaz de dejar la máquina peor había quedado impreso en pantalla como consejo — se reemplazó por una derivación al diagnóstico. Tests: 123.

## [0.3.67] — 2026-08-20

Cuatro contradicciones graves entre las reglas de prompt agregadas la noche anterior.

### Arreglado
- **Las tres reglas críticas de la v0.3.66 se peleaban con reglas que ya existían**, y un modelo "lite" resuelve instrucciones contradictorias inventando. Cuatro casos: "una cosa por turno" prohibía compilar en el mismo paso que escribir el código, justo el procedimiento que otra regla vuelve obligatorio — ahora crear el proyecto, escribir y compilar cuentan como un solo paso, y lo que no se encadena es lo de después (mostrar, abrir, cargar). Ofrecer "¿te lo muestro? ¿lo cargo?" en un mismo mensaje, con una respuesta ambigua resolviendo siempre hacia cargar a la placa — ahora una respuesta ambigua sobre dos ofertas se aclara con una pregunta corta. El modo `aula` (pensado para máquinas compartidas) guardaba la placa en el perfil, así que un docente con un UNO heredaba la configuración ESP32 del que usó la máquina antes — ahora en `aula` la placa se pregunta una vez por sesión y no se persiste. Y había doce líneas de protocolo anti-invención para el diseño curricular y ninguna para hardware, donde un pin inventado manda a cablear mal sin que ningún error de compilación lo avise — ahora pines, direcciones I2C, librerías y tensiones que no estén en un skill o circuito propio no se afirman. Tests: 121.

## [0.3.66] — 2026-08-20

El bot avisa antes de trabajar — no es un detalle, es el carácter del producto.

### Nuevo
- **Regla crítica nueva, la primera de todas**: el hallazgo más importante que reportó el usuario probando el bot no era el código que pegaba de más, ni la ventana que se abría sola, ni la placa que asumía — era que "se lanza solo a trabajar, no interactúa". Ahora, antes de producir cualquier resultado (código, circuito, proyecto, carga a la placa), el bot dice en una línea qué va a hacer y espera; una cosa por turno; y cierra con la pelota del lado del docente. Con el contrapeso necesario para que no se vuelva un bot que interroga de más: si ya le pidieron algo concreto, lo hace sin pedir permiso de nuevo.

## [0.3.65] — 2026-08-20

El circuito se abría solo en cada pedido, y los presets asumían ESP32 sin avisar.

### Arreglado
- **El navegador se abría en cada pedido de circuito**: el parámetro `abrir` tenía default `true`, así que cada consulta interrumpía al docente con una ventana nueva. Ahora genera, cuenta en una línea qué armó y OFRECE abrirlo — la misma regla que ya rige para el código.
- **Los nueve presets de componentes eran todos de ESP32**: ni uno de Arduino UNO. Un docente con UNO recibía pines GPIO que no existen en su placa y 3,3 V donde la suya tiene 5, sin ninguna advertencia — el mismo tipo de error que la auditoría de la v0.3.45 había encontrado en las fichas. Por ahora se hace honesto: el tool avisa que el esquema es para ESP32 y el prompt obliga a decirlo antes de mostrar nada. Dibujar presets de Arduino queda como trabajo aparte.

## [0.3.64] — 2026-08-19

El bot ofrece el código en vez de pegarlo siempre, y pregunta siempre si lo carga.

### Cambiado
- **Ya no muestra automáticamente cuarenta líneas de C++**: pedido explícito de un docente probando el bot con un alumno en mente — "eso confunde, que lo haga y ofrezca mostrarlo, y que siempre pregunte si lo sube". Ahora, al compilar, cuenta en dos o tres líneas en criollo qué hace el programa y ofrece en un solo mensaje mostrarlo y cargarlo. Sigue pegando el código sin preguntar en cuatro casos donde el código ES la respuesta: cuando lo piden, cuando la pregunta era sobre el código, en ejemplos de tres o cuatro líneas, y cuando no compila. La pregunta de si carga a la placa se simplificó a "siempre, apenas el código está listo" (antes sólo en pedidos que sólo tenían sentido andando) — lo que sigue prohibido es cargar sin preguntar, porque es una acción física sobre hardware que puede quemarla si el circuito está mal armado.

## [0.3.63] — 2026-08-19

El alias del modelo apuntaba a una versión que las cuentas nuevas de Google ya no pueden usar.

### Arreglado
- **`google/gemini-flash-lite-latest` resolvía a la 2.5**, que Google dejó de dar a cuentas nuevas ("no longer available to new users"). Andaba perfecto en máquinas con una key vieja y fallaba en todas las keys nuevas — apareció la noche antes de una capacitación, cuando un docente sacó una key recién creada, y no había forma de haberlo visto probando: la máquina de prueba tenía key vieja. Se fija la versión explícita `gemini-3.5-flash-lite`, verificado contra la API directamente y contra el catálogo de modelos de OpenCode. Regla nueva, ahora un test: el modelo se fija, no se usa un alias — un alias es una dependencia que cambia sola, sin quedar registrada en ningún commit.

## [0.3.62] — 2026-08-19

El bot decía "listo" después de compilar, y el docente lo entendía como "ya está en la placa".

### Arreglado
- **Reporte real: "le dije que encienda un LED, dice que lo hace, y nada"**. No había ningún mock — el bot compilaba tal cual el prompt se lo pedía, y no cargaba a la placa (decisión correcta, que se mantiene: cargar es una acción física, y si el circuito está mal armado puede quemar el hardware). El problema era la comunicación: cerraba con "listo" a secas, el docente lo leía como "ya anda", miraba el LED apagado y concluía que el bot no servía. Ahora tiene prohibido cerrar sin las dos partes: que compiló bien Y que todavía no está en la placa, ofreciendo cargarlo. Y si piden algo que sólo tiene sentido andando ("que el LED parpadee"), pregunta antes de compilar si lo carga.

## [0.3.61] — 2026-08-19

El bootstrap deja su propio log de instalación.

### Nuevo
- **`{app}\instalacion.log`**: Inno cierra la consola del bootstrap al terminar, así que si algo fallaba el único rastro era un número de salida en el log de Inno — hubo que adivinar en qué paso murió el instalador en dos máquinas con tiempos de falla muy distintos (2,4 s contra 41 s), probando y descartando cuatro de cinco hipótesis sin poder confirmar la del antivirus. Ahora un transcript completo queda grabado y el diagnóstico lo muestra primero: la próxima vez no hace falta adivinar, se lee.

## [0.3.60] — 2026-08-19

El lanzador completa la instalación solo, si quedó a medias.

### Nuevo
- **Autocompletado en el lanzador**: en una notebook real el instalador terminó, mostró su pantalla verde de éxito, y no había instalado nada — el paso automático murió en 2,4 segundos, y el mismo script corrido a mano dos minutos después instaló todo perfecto en dos minutos (hipótesis más probable, sin confirmar: el antivirus escaneando el archivo recién escrito). Ahora, si al abrir el acceso directo falta OpenCode o la capa educativa, el lanzador corre el bootstrap él mismo, una sola vez y no en bucle, avisando en castellano que la instalación se está completando. Verificado en la VM con el caso peor (sin bootstrap, sin OpenCode, sin capa): 13 segundos y quedó todo instalado sin que el docente tipeara nada. Tests: 113.

## [0.3.59] — 2026-08-19

El instalador buscaba OpenCode sólo por el shim, y con el binario ya instalado igual decía que faltaba.

### Arreglado
- **Scoop instala en dos tiempos** (extrae el programa y arma el enlace `current`, y recién después crea el shim de 20 KB) y, si aborta en el medio, puede quedar todo menos esa pieza chiquita. Tanto el lanzador como el bootstrap buscaban únicamente el shim, así que un docente con los 180 MB del programa ya en el disco veía "No se encontró OpenCode". Ahora el lanzador prueba tres lugares (PATH, shim, binario directo) y el bootstrap, si sólo falta el shim, lo escribe en vez de reinstalar de cero — evita bajar 57 MB para recuperar 20 KB, una diferencia que en un aula con la red saturada es la clase entera. Verificado reproduciendo el estado exacto: shim reparado en 4,2 segundos sin bajar nada.

## [0.3.58] — 2026-08-19

La reparación automática podía desinstalar un OpenCode que andaba bien.

### Arreglado
- **Una notebook que funcionaba quedó sin OpenCode después de correr el instalador**: la reparación automática de la v0.3.50 hacía `scoop uninstall` antes de reinstalar, y era la única operación de todo el instalador capaz de dejar la máquina peor de como estaba — con un falso negativo de `Test-OpenCode` (ya documentadas dos formas de que pase) desinstalaba algo sano, y si la reinstalación fallaba por red, el docente se quedaba sin nada. Además era innecesario: `scoop install` ya purga solo las instalaciones fallidas, sólo cuando hace falta. Regla nueva, ahora escrita como test: el instalador puede fallar, pero no puede romper — ningún `scoop uninstall`, ningún `Remove-Item` sobre Scoop.

## [0.3.57] — 2026-08-19

Una regresión propia hacía abortar la instalación completa si sólo fallaba OpenCode.

### Arreglado
- **Encontrado por una pregunta del usuario**: "¿qué diferencia hay con la v0.3.19, que esa se instalaba sin problemas?". Tenía razón: la v0.3.19 nunca cortaba si OpenCode fallaba, y seguía instalando la capa educativa (copia pura de archivos, sin red, que no falla nunca). Los cuatro cortes agregados después con la idea de "un instalador que dice OK sin verificar es peor que uno que falla" convirtieron avisar en abandonar, y el corte de OpenCode quedó antes que la capa — el resultado real en una notebook fue una máquina sin agente, sin skills y sin fichas: dos problemas en vez de uno. Ahora el fallo de OpenCode se anota y se sigue instalando la capa; el aviso va al final, donde se lee. El test que debía cuidar esto estaba al revés (exigía que el instalador cortara) y se dio vuelta. De paso apareció un `\a` mal escapado que convertía una ruta en un carácter de campana invisible — no se ve en ningún editor, el script parsea, y falla en silencio. Se agregó un guard que prohíbe caracteres de control en `.ps1`/`.cmd`. Tests: 111.

## [0.3.56] — 2026-08-19

Un `auth.json` con BOM dejaba máquinas muertas para siempre, sin que ninguna reinstalación lo notara.

### Arreglado
- **El bug detrás de "andaba y ahora no"**: versiones anteriores a la v0.3.55 escribían las credenciales con `Set-Content -Encoding UTF8`, que en PowerShell 5.1 mete BOM. PowerShell lee ese archivo con `Get-Content -Raw` y le saca el BOM solo, así que al instalador el archivo le parecía perfecto; OpenCode lo lee con `JSON.parse`, que rechaza el BOM y se traga el error sin avisar nada — el bot abría con logo y agente y fallaba recién al primer mensaje. Arreglar sólo la escritura (v0.3.55) no alcanzaba: las máquinas ya infectadas seguían infectadas, porque el instalador concluía "ya está configurado" y no tocaba nada — reinstalar no servía, actualizar tampoco. Ahora se miran los bytes del archivo antes de decidir, que es lo único que ve OpenCode: si aparece la firma del BOM, se reescribe conservando la key del docente. Encontrado instalando de cero en una VM y notando que `auth.json` tenía fecha de una semana antes que el resto de los archivos: la instalación nueva lo había respetado, cortésmente, por séptima vez. Tests: 110.

## [0.3.55] — 2026-08-19

Cinco bloqueos silenciosos del instalador, encontrados por auditoría antes de una capacitación.

### Arreglado
- **Cinco causas de instalaciones fallidas en una notebook real**, con el paquete completo y verificado byte a byte (132 archivos) contra la metadata del `.exe`: la variable `SCOOP_ALLOW_ADMIN_INSTALL` sólo se seteaba si Scoop no estaba instalado, así que un reintento "como administrador" (lo natural después de un primer fallo) entraba en un bucle determinista que cada vez dejaba la máquina peor. Las credenciales se escribían con BOM y `JSON.parse` las rechazaba en silencio. `Test-OpenCode` daba falso negativo con cualquier aviso por stderr aunque el exit code fuera 0, disparando reinstalaciones sobre instalaciones sanas. En CPUs sin AVX2, el binario normal de OpenCode revienta con "Illegal instruction" y la reparación reinstalaba el mismo binario para siempre — ahora se distingue "no está" de "está y revienta" y se baja al build baseline. Y el lanzador usaba `where`, que sólo mira si el archivo existe: con el binario mutilado por el antivirus la ventana se cerraba sola sin decir nada, el mismo síntoma que se había reportado desde el aula. Tests: 109.

## [0.3.54] — 2026-08-19

Cinco de las diecisiete fichas ahora son HTML animado, y pesan menos.

### Nuevo
- **Fichas animadas**: la alterna, las señales, el LDR, el PIR y el relé pasan de PDF a HTML — hay conceptos de esa colección que sólo se entienden viéndolos moverse. De paso el payload de fichas baja de 5,6 a 4,5 MB comprimido (1,22 MB contra 1,75 del PDF, en esas cinco). Los PDF siguen en el repo para imprimir desde archivo.

### Arreglado
- **El fixture de test de fichas usaba una lista escrita a mano con extensión `.pdf`**: al pasar cinco fichas a HTML, la carpeta cambió pero la lista siguió mintiendo, y los 106 tests pasaban en verde describiendo un producto que ya no existía. Ahora lee la carpeta real. También faltaba un test que atara el tool al filtro real por extensión — con el filtro roto, el docente pedía la ficha del LDR y el bot contestaba que no había ninguna, sin tirar error. Tests: 107.

## [0.3.53] — 2026-08-18

Dos instalaciones a la vez se pisaban entre sí y rompían OpenCode para todos los intentos siguientes.

### Arreglado
- **Medido, no supuesto**: arrancar dos instaladores con dos segundos de diferencia dejaba dos `bootstrap.ps1` corriendo `scoop install opencode` en paralelo sobre los mismos archivos — de ahí salía el "ERROR 'opencode' isn't installed correctly" que después aparecía en TODOS los intentos siguientes, incluso en instalaciones limpias. Y era fácil de provocar: el lanzador, si se abría durante la instalación, invitaba a "volver a correr el instalador" — hacerle caso lo rompía. Ahora un `SetupMutex` bloquea la segunda instancia; verificado repitiendo el mismo ataque, de 2 bootstraps simultáneos a 1. Además, de una auditoría del instalador: se restringe a `x64compatible` (OpenCode no distribuye binario de 32 bits, y sin esto el error aparecía recién después de copiar toda la capa), se declara `MinVersion=10.0`, el desinstalador ahora borra la carpeta completa en vez de dejar restos, las descargas reintentan (3 intentos, con pausas de 2 y 4 s), se fuerza TLS 1.2 explícito, y se publica `SHA256SUMS.txt` con cada release — el `.exe` no está firmado, así que hoy es la única forma de comprobar que nadie lo tocó en el camino.

## [0.3.52] — 2026-08-18

La marca de "instalación en curso" se creaba demasiado tarde para proteger una actualización.

### Arreglado
- **El arreglo de la v0.3.51 no se protegía a sí mismo en su propia instalación**: la marca `.instalando` se creaba en `[Run]`, que cubre una instalación limpia pero no una actualización — que es el caso más común. En una máquina que ya tenía Tecnia Bot, el acceso directo anterior está vivo desde el segundo cero, y al instalar la v0.3.51 (la que traía el arreglo) el lanzador todavía en disco era el de la v0.3.50, que no sabía nada de marcas. Ahora la marca se crea en el instalador mismo, en `CurStepChanged(ssInstall)`: se dispara al apretar "Instalar" y antes de copiar un solo archivo.
- **Versionado invisible fuera de "Agregar o quitar programas"**: pedido del usuario, con razón — hubo que identificar la versión de un docente contando bytes del archivo contra el asset del release. Ahora el `.exe` declara `VersionInfoVersion`, `ProductName` y `Description`, y el lanzador muestra la versión en todas sus pantallas, incluida la de error. Tests: 106.

## [0.3.51] — 2026-08-18

El acceso directo se podía abrir antes de que la instalación terminara.

### Arreglado
- **Medido en una VM: el acceso directo queda clickeable a los 0,9 segundos**, cuando la instalación recién va a empezar a bajar los 57,7 MB de OpenCode — y en una notebook de escuela esa ventana son minutos, no segundos. Abrirlo mostraba "No se encontró OpenCode. Volvé a correr el instalador de Tecnia Bot" MIENTRAS el instalador seguía corriendo, empujando a arrancar una segunda instalación encima de la primera — le pasó a una persona real, que pensó que el problema era su máquina. Ahora el instalador deja una marca mientras trabaja y el lanzador espera a que desaparezca antes de abrir el bot, con techo de 20 minutos. De paso, el guard de caracteres no-ASCII se extendió a `.cmd`/`.bat` (mismo problema de codepage OEM que en los `.ps1`), y encontró dos archivos más con tildes, incluido `installer/compilar-en-windows.ps1`. Tests: 103.

## [0.3.50] — 2026-08-17

El instalador repara solo un OpenCode a medio instalar, en vez de mandarle comandos al docente.

### Nuevo
- **Reparación automática**: OpenCode puede quedar a medias por una descarga cortada, un hash que no da o un antivirus que pone el `.exe` en cuarentena — nada raro con internet flojo en una escuela. Antes el instalador cortaba y mostraba dos líneas de PowerShell para copiar y pegar; le pasó a una persona real, en una notebook real, que estuvo un rato largo creyendo que el problema era su máquina. Ahora intenta reparar una vez (no en loop) y vuelve a verificar, sin preguntarle nada al docente porque el instalador también corre en modo silencioso, donde un prompt cuelga para siempre. El cambio de fondo: se dejó de preguntar "¿existe el archivo?" y se pasó a "¿corre el programa?" (`opencode --version`) — un shim que apunta a una carpeta vacía existe igual, y el instalador decía OK sobre eso.

## [0.3.49] — 2026-08-17

El instalador de la v0.3.48 no parseaba en Windows y no instalaba nada.

### Arreglado
- **Regresión introducida por la v0.3.48**: los mensajes nuevos de verificación de errores trajeron tildes y una raya larga, y el `.ps1` sin BOM lo lee Windows PowerShell 5.1 como cp1252 — cada carácter multibyte de UTF-8 desalineaba el parser, y el script directamente no compilaba ("Falta la cadena en el terminador"). El instalador se veía normal, decía que había terminado, y no instalaba absolutamente nada: ni Scoop, ni OpenCode, ni PlatformIO, ni la capa educativa. Se sacó todo el no-ASCII de `bootstrap.ps1` e `install.ps1`, verificado con el tokenizador real de PowerShell (`PSParser::Tokenize`). Se agregó `tests/scripts-ps1.test.mjs`, que no existía: se probaba TypeScript, prompts y skills, pero el instalador —lo primero que toca un docente— no tenía una sola línea de verificación.

## [0.3.48] — 2026-08-17

El instalador decía "[OK] instalado" sin haber verificado nada.

### Arreglado
- **Encontrado instalando en una notebook Windows 10 real**: Scoop terminó con "ERROR 'opencode' isn't installed correctly" y el bootstrap igual imprimió "[OK] OpenCode instalado" arriba de ese error, siguió instalando PlatformIO y la capa educativa, y avisó que todo había terminado — el docente se enteró recién al abrir el acceso directo, sin ninguna pista de qué había pasado ni dónde mirar. Los tres pasos (Scoop, el instalador de OpenCode, PlatformIO) compartían el mismo defecto: ninguno miraba `$LASTEXITCODE` ni comprobaba que el binario existiera. Ahora Scoop corta si no quedó instalado (sin él, todo lo que sigue produce errores en cascada que no dicen cuál fue el primero), OpenCode corta con los dos comandos exactos para limpiar y reintentar, y PlatformIO avisa pero no corta — sin él el bot igual explica, dibuja circuitos y reparte fichas, sólo no compila. Tests: 94.

## [0.3.47] — 2026-08-17

Las 17 fichas pesan 2,2 MB menos, sin sacar ni cambiar nada.

### Cambiado
- **Se evaluó pasar los PDF a HTML para bajar peso, y medido resultó peor**: PDF 7,8 MB contra HTML 9,3 MB (el HTML lleva fuentes y fotos embebidas). El problema real no era el formato: el 92% del peso eran las imágenes, a 1900 px cuando el retrato se imprime en 93 mm — 1100 px a 300 dpi alcanza de sobra. Recomprimidas a lo necesario, las hojas bajan de 7,8 a 5,6 MB, verificado mirando el papel: el mismo detalle ampliado al 300% del tamaño impreso, antes y después, y los rótulos de la placa se leen igual. Las 17 siguen entrando en una hoja con los mismos márgenes al milímetro.

## [0.3.46] — 2026-08-17

El bot compilaba sin haber armado el proyecto de PlatformIO.

### Arreglado
- **Regresión abierta por la v0.3.44**: al agregar "compilá siempre antes de mostrar", el bot pasó a chocar en cada pedido de código en una carpeta nueva con `NotPlatformIOProjectError: Not a PlatformIO project` — sin traducir, en inglés crudo. PlatformIO no compila un archivo suelto: necesita `platformio.ini` con la placa y el código en `src/main.cpp`, y el prompt no lo mencionaba ni una vez pese a que los skills de Arduino y ESP32 ya tenían las plantillas. Ahora el prompt arma los dos archivos antes de compilar, y para escribir el `board` correcto mira primero el perfil del docente y, si no está, pregunta una vez y lo guarda — elegir mal el board no da un error claro, da uno de compilación que parece del código. Tests: 89.

## [0.3.45] — 2026-08-17

Una auditoría completa encontró datos eléctricos que podían quemar hardware.

### Arreglado
- **Datos que podían quemar hardware, todos corregidos**: el LCD I2C decía "SDA/SCL tolerante" a 5V en ESP32, y no lo son; "corriente máxima por pin: 40 mA" comparaba el máximo absoluto del UNO contra el umbral de aviso del ESP32; "GPIO32-39 solo entrada" era falso para el 32 y el 33; GPIO2, 12 y 15 figuraban como seguros para principiantes siendo strapping pins (GPIO12 en HIGH al arrancar impide el booteo); un display de siete segmentos estaba cableado en "GPIO 16..23" (ocho números para siete segmentos, y uno que no existe en la placa); y siete fichas dejaban el bus de alimentación sin decidir entre 5V y 3V3, con un LED sin resistencia y un buzzer directo al pin.
- **Cuatro callejones sin salida**: presets de protoboard que existían pero estaban apagados por una frase del prompt; el catálogo rechazaba componentes con tilde que el propio prompt enumera acentuados; faltaba la librería de MQTT que necesitan 13 de los 15 proyectos; y nadie reconocía el "Brownout detector was triggered" que aparece al conectar un servo.
- **El QA adversarial encontró una regresión propia**, más tres tests que pasaban con y sin el arreglo por hacer asserts sobre el texto fuente en vez de sobre el comportamiento — corregidos y verificados por mutación. Tests: 87 (34 al empezar el día).

## [0.3.44] — 2026-08-17

Detección real de placa conectada, y el código se compila siempre antes de mostrarlo.

### Arreglado
- **El diagnóstico dice qué hay conectado, no cuántos puertos ve**: antes contaba un COM1 de máquina virtual como "dispositivo conectado". `detectPort` ya no elige un puerto que no es placa, y si hay una placa enchufada sin driver, lo dice y da el link (CH340). El código ahora se compila SIEMPRE antes de mostrarlo; cargarlo a la placa lo sigue decidiendo el docente. De paso, `Cmd+P` en Mac, y el mensaje de la ficha ya no promete que la ventana se abrió cuando no se abrió. Tests: 73 (34 al empezar el día).

## [0.3.43] — 2026-08-17

El tool `ficha` estaba denegado por el agente, y por eso no andaba.

### Arreglado
- **El peor tipo de defecto: todo parecía bien**. El agente arranca con `"*": "deny"` y una lista blanca de tools permitidos, y `ficha` nunca entró en esa lista — el tool que se escribió, testeó, empaquetó y publicó en la v0.3.41 directamente no podía ejecutarse. Explica exactamente lo que se había visto probando: el modelo agarrando `read` sobre el PDF y después `webfetch` con `file://` no estaba improvisando, eran los dos únicos tools que sí tenía permitidos para eso. El archivo existía, los tests pasaban, el skill lo mencionaba, el `.exe` lo llevaba adentro — faltaba una sola línea de permiso, y nada la señalaba. Se agregó `tests/permisos.test.mjs`, que compara los `.ts` de tools reales contra los "allow" del frontmatter del agente y falla si falta alguno, o si sobra uno de un tool borrado. Verificado por mutación: sacar el permiso de `ficha` da fail 1, con el nombre en el mensaje. Tests: 54.

## [0.3.42] — 2026-08-17

El bot intentaba leer el PDF de la ficha en vez de abrirlo, y ahora abre siempre en el navegador.

### Arreglado
- **El modelo leía el PDF directamente**: sin el tool instalado, probó `read` sobre `09-ldr.pdf` (36 segundos parseando binario sin obtener nada) y después `webfetch` con `file://`, que también falló. La descripción del tool y el skill ahora lo prohíben explícitamente — decir qué hacer no alcanza si no se dice también qué no.
- **Las fichas ahora abren en el navegador, no en el lector de PDF asociado**: para que sea la misma experiencia que ya usa `imprimible`, y porque un navegador siempre está instalado, mientras que un lector de PDF dedicado puede no estarlo en una PC de escuela. Prueba primero con `file://` (fuerza el navegador) y si falla cae a la ruta pelada; en Windows la ruta se convierte (`C:\x\f.pdf` → `file:///C:/x/f.pdf`). Tests: 51, con dos nuevos: la conversión de ruta y un guard contra que la prohibición de leer el PDF se caiga de la descripción.

## [0.3.41] — 2026-08-17

El ejemplo del tool de fichas se sumó a donde el docente lo puede descubrir.

### Cambiado
- **Una capacidad que nadie sabe que existe no existe**: sin subir VERSION, el tool nuevo de la v0.3.40 no le llegaba a nadie — `/actualizar` compara contra el VERSION de main, así que el bot habría contestado "ya estás al día" y el docente se quedaba con el comportamiento viejo. Se agrega el ejemplo a la lista "Probá:" del README y al resumen que muestra `/ayuda` dentro del bot.

## [0.3.40] — 2026-08-17

Las 17 fichas de Tecnia Lab entran al instalador.

### Nuevo
- **Primer release con las 17 hojas A4 dentro del `.exe`**: el docente instala y ya tiene el material para imprimir, sin descargar nada aparte.

### Arreglado
- **El `.exe` se rotulaba con el tag y no con VERSION**: un tag desalineado producía un instalador que dice una versión y un release que dice otra, y como no rompe nada, nadie lo nota hasta que alguien reporta un bug de una versión que no existe. `tests/version.test.mjs` cuida los archivos del repo, pero el tag sólo se puede mirar en el workflow, cuando existe — ahora `build-installer.yml` compara `github.ref_name` contra VERSION y falla antes de compilar. Tests: 39.

## [0.3.39] — 2026-08-13

Nuevo skill: Diseño Curricular oficial de San Juan, como única fuente de verdad.

### Nuevo
- **Skill `diseno-curricular`**: contenido real del [Diseño Curricular Jurisdiccional oficial de San Juan](https://educacion.sanjuan.edu.ar/mesj/LinkClick.aspx?fileticket=pYa3KUrdkgo%3d&tabid=662&mid=1688) (Primer Ciclo de Educación Secundaria, Modalidad Técnico Profesional) — información pública del Ministerio de Educación. Extraído leyendo el PDF oficial completo (241 páginas), no resumido de memoria: `marco-general.md` (fundamentación, perfil del egresado, estructura curricular, carga horaria) + 45 fichas de espacios curriculares/talleres, organizadas por campo de formación (Formación General, Científico Tecnológica, Técnica Específica Industrial y Agrotécnica). Cada archivo cita la fuente oficial y define explícitamente qué es un "DC" — nada implícito. Donde el documento no aclaraba algo (ej. reparto de horas entre talleres del mismo año), se dejó anotado como nota de fidelidad en vez de inventarlo.
- **Regla crítica nueva en el agente**: el diseño curricular de una provincia cargada es su ÚNICA fuente de verdad — nunca completa con conocimiento general ni busca en internet. Diseñada para crecer: agregar otra provincia es sumar una carpeta nueva, sin tocar código.

## [0.3.38] — 2026-08-13

Arreglado: `/actualizar` podía quedarse trabado si algún archivo instalado tenía cambios locales.

### Arreglado
- **`/actualizar` (instalación por `git clone`) podía fallar sin avisar bien**: si algún archivo instalado (ej. `install/install.ps1`) tenía modificaciones locales por lo que sea, `git pull --ff-only` se rompía con un error crudo en inglés que la tool no traducía — el usuario veía respuestas confusas o "ya estabas al día" incorrecto. `install/update.ps1` e `install/update.sh` ahora descartan cualquier cambio local en los archivos instalados (`git reset --hard` + `git clean`) y se aseguran de seguir la rama `main` antes de tirar del pull — así nunca se rompe por esto. No afecta a instalaciones por `.exe` (esas no usan git, siempre sobreescriben directo).
- **Gotcha de PowerShell nuevo, mismo patrón que ya vimos con `Read-Host`/`Task.Wait`**: los mensajes puramente informativos de `git` (ej. `"Already on 'main'"`) van por stderr, y con `$ErrorActionPreference = "Stop"` (seteado en el script), PowerShell los toma como error fatal aunque el comando haya andado bien. Se baja la preferencia a `"Continue"` solo para los pasos de limpieza best-effort; el `pull` real sigue fallando fuerte si algo anda mal de verdad.

## [0.3.37] — 2026-08-12

Nueva página de la API key en el micro-sitio + aviso en el splash si falta o es la de respaldo.

### Nuevo
- **Página `api-key.html` en el micro-sitio de `/ayuda`**: guía completa de la API key de Google — por qué hace falta, cómo conseguirla (con botón directo a `aistudio.google.com/apikey`), cómo ponerla, y un acordeón de troubleshooting (Invalid API key, el instalador no la pidió, 429 Too Many Requests). Linkeada desde el menú de Inicio y Proyectos.
- **Aviso inteligente en el splash de OpenCode**: el plugin `tecnia-logo.tsx` ahora detecta el estado real de la key guardada (ninguna / la de respaldo compartida de la v0.3.36 / una propia) leyendo `auth.json` directamente. Si falta o es la compartida, el tip de abajo del splash **siempre** muestra la URL directa y el aviso (con la etiqueta "Importante" en vez de "Tip") — no hace falta que el usuario sepa buscarlo, se lo dice el bot apenas abre. Con key propia ya puesta, no molesta: vuelve al tip aleatorio de siempre. Probado en real (los 3 estados) contra el opencode local: ningún crash en ninguno.

## [0.3.36] — 2026-08-12

Key de respaldo hardcodeada en el instalador — decisión explícita del equipo, con el riesgo documentado.

### Cambiado
- **Si nadie pega su propia API key durante la instalación, ahora se usa una key de respaldo hardcodeada** en `install.ps1`/`install.sh`, para que la instalación quede usable sin fricción para el equipo. Esto fue pedido explícitamente después de que se explicara el riesgo (esta key queda pública en el repo, Google escanea repos públicos y puede revocarla — visto en la sesión de investigación de la v0.3.33). Cada persona sigue pudiendo pegar la suya propia en el mismo prompt para no depender de la de respaldo. No reemplaza la recomendación de que cada instalación real (fuera del equipo de prueba) use su propia key.

## [0.3.35] — 2026-08-12

El instalador ahora pide la API key de Google directo, sin pasar por `/connect`.

### Nuevo
- **El instalador (`install.ps1`/`install.sh`) pregunta por la API key de Google al final de la instalación**, en vez de dejarlo como un paso manual con `/connect` dentro de OpenCode. Motivo: repartir una única key propia entre varias personas/escuelas comparte cuota y arriesga que Google la revoque si termina en un repo público — con esto, cada instalación pone la suya, en 30 segundos, sin tocar el repo para nada. Detalles:
  - **Idempotente**: si ya hay una key de `google` guardada (de esta instalación o de un `/connect` manual previo), no se vuelve a preguntar en cada `/actualizar`.
  - **Opcional**: si no la tenés a mano, Enter y seguís — se puede agregar después con `/connect`.
  - **Con timeout de 60s**, pensado para que un deploy desatendido a varias PCs (con la consola visible pero nadie tipeando) no se quede colgado para siempre esperando una tecla.
  - La key se guarda **solo en el archivo local de credenciales de OpenCode** — nunca en este repo, nunca en git.

## [0.3.34] — 2026-08-12

Ajustes de prompt: reforzar "ejecutá la tool, no la describas" y prohibir `webfetch` con archivos locales.

### Cambiado
- **Refuerzo de "EJECUTÁ la tool, nunca la describas"** en `tecnia-bot.md`: en sesiones largas el agente a veces terminaba **narrándole** al usuario cómo usaría una tool ("podés usar el tool platformio con la acción...") en vez de **llamarla**, sobre todo con `platformio` — la única mención de esa tool en todo el prompt no tenía contraejemplo ni refuerzo, y quedaba en el medio del archivo (zona de menor adherencia por "lost in the middle"). Se agregó una **regla crítica nueva al principio** del prompt (efecto primacía) que prohíbe explícitamente narrar en vez de ejecutar, con ejemplos concretos de qué NO decir; se reforzaron puntualmente `platformio`, `memoria` y `perfil` en el lugar exacto donde el modelo decide; y se reescribió la sección `## Limitaciones` (el cierre del archivo, efecto recencia) en modo imperativo — antes usaba voz descriptiva ("usás el tool circuito", "guardás el perfil con..."), que sin querer modelaba el mismo estilo de la falla.

### Arreglado
- **`webfetch` con rutas `file://` locales** (issue [#2](https://github.com/programadores-obreros/Agente-editor-inet/issues/2)): el agente a veces intentaba reabrir un `.html`/`.pdf` ya generado (circuito, imprimible) llamando a `webfetch` con la ruta local del archivo, que solo acepta `http(s)://` y fallaba. Se agregó una instrucción explícita: para reabrir un archivo ya generado, decile al usuario la **ruta exacta** y pedile que haga **doble clic** para abrirlo con el navegador del sistema — `webfetch` con rutas locales/`file://` queda **explícitamente prohibido**.

## [0.3.33] — 2026-08-11

El modelo por defecto ahora es Google Gemini Flash-Lite, no DeepSeek vía OpenCode Zen.

### Cambiado
- **Modelo por defecto del agente**: `opencode/deepseek-v4-flash-free` (OpenCode Zen) → `google/gemini-flash-lite-latest` (Google AI Studio). DeepSeek Free tenía una cuota gratis anónima **no documentada** que fallaba de forma intermitente ("Cannot connect to API" y, agotada la cuota, "Invalid API key") — inaceptable para un producto que corre sin supervisión en aulas. Gemini tiene límites de free tier **públicamente documentados** (15 req/min, 1500 req/día), sin tarjeta. Se usa el alias `gemini-flash-lite-latest` (no `gemini-2.5-flash-lite`, que Google ya discontinuó para keys nuevas: *"is no longer available to new users"*) para no repetir el mismo problema con la próxima versión. Esto suma **un paso único post-instalación**: conseguir una API key gratis en [aistudio.google.com/apikey](https://aistudio.google.com/apikey) y conectarla con `/connect` dentro de OpenCode (se guarda para siempre).

## [0.3.32] — 2026-07-27

Micro-sitio nivel pro: íconos SVG, acordeón y accesibilidad.

### Mejorado
- **Rediseño UX/UI del micro-sitio de `/ayuda`** siguiendo el patrón "FAQ/Documentation" (con el skill ui-ux-pro-max): los ejemplos usan **íconos SVG** en vez de emoji (consistentes, nítidos, temáticos), "Si algo falla" pasó a ser un **acordeón** (progressive disclosure), y se sumó **accesibilidad**: focus visible para teclado, los ejemplos se copian con Enter/Espacio, `aria-expanded`/`role`/`aria-controls`, cursor-pointer y transiciones. Se **mantuvo la marca violeta y las fonts del sistema** — no se adoptó el dark-slate ni las Google Fonts que sugería el skill, porque romperían la marca y el offline (las fonts van por CDN).

## [0.3.31] — 2026-07-27

El link al sitio oficial abre en otra pestaña.

### Arreglado
- En el micro-sitio de `/ayuda`, el link **"Sitio ↗"** (y los del sitio oficial) ahora abren en una **pestaña nueva** en vez de reemplazar el manual — así no perdés dónde estabas. Los links internos (Inicio, Proyectos) siguen navegando en la misma ventana.

## [0.3.30] — 2026-07-27

Más vida en el micro-sitio: ojos que te siguen, glow y partículas.

### Mejorado
- **Más animación en el sitio de `/ayuda`**: el **robot te sigue con la mirada** (los ojos siguen el mouse), las **tarjetas tienen un glow que persigue el cursor**, y hay **partículas flotando** en el hero. Todo con **CSS/JS puro** (sin frameworks ni build step), offline, y respetando "reducir movimiento". Sin cambiar de stack — un solo bundle.

## [0.3.29] — 2026-07-27

El `/ayuda` ahora abre un micro-sitio: Inicio + catálogo de los 15 proyectos.

### Nuevo
- **Micro-sitio de onboarding** (reemplaza el manual de un solo archivo): `/ayuda` abre un **sitio multi-página** — **Inicio** (con el terminal animado y los ejemplos para copiar) + **Catálogo navegable de los 15 proyectos INET** (con badges UNO/ESP32/KIT) + navegación entre páginas y barra superior. Todo **offline y SIN servidor**: usa paths **relativos**, así funciona abriendo el `file://` directo (no depende de internet ni de un proceso corriendo). Se bundlea con la capa en `tecniabot-web/sitio/`. Probado: el mismo sitio con paths absolutos se rompe en `file://`, con relativos anda — por eso van relativos.

## [0.3.28] — 2026-07-27

Las animaciones del manual se ven aunque tengas "reducir movimiento".

### Arreglado
- **El manual se veía estático** si tu Windows o navegador tenía activado "reducir movimiento" (una opción de accesibilidad): yo apagaba TODA la animación por respetar esa preferencia. Ahora el **tipeo del terminal, el robot flotando y el cursor parpadeando siguen andando siempre** (son movimientos suaves, no invasivos); solo se suaviza la animación de entrada. Por eso no veías nada moverse.

## [0.3.27] — 2026-07-27

El manual ahora tiene una consola que teclea sola.

### Mejorado
- **Terminal animado en el manual de `/ayuda`**: arriba de todo, una consola estilo Tecnia Bot que **teclea sola** los ejemplos de prompts, uno por uno y en loop (con el cursor parpadeando) — para que el docente vea al toque cómo hablarle. On-brand: Tecnia Bot vive en la terminal. Respeta `prefers-reduced-motion`. Sigue siendo offline, un solo archivo.

## [0.3.26] — 2026-07-26

El manual de `/ayuda` ahora tiene logo, animaciones y ejemplos para copiar.

### Mejorado
- **Manual de ayuda mucho más rico**: el `/ayuda` ahora abre un manual con el **logo animado de Tecnia Bot**, marca institucional (Tecnia Lab · Programa INET), **tarjetas de ejemplo que copiás con un click** (para pegar el prompt en el chat), animaciones de entrada en cascada, y diseño pulido en **light y dark**. Sigue siendo **un solo archivo offline** (sin internet, sin Astro, sin subir nada) — funciona en cualquier PC de escuela. La animación de entrada es robusta: si el JS no corre, el contenido igual se ve.

## [0.3.25] — 2026-07-26

Manual de ayuda: `/ayuda` para arrancar sin saber nada.

### Nuevo
- **Comando `/ayuda` + manual (nuevo tool `ayuda`)**: `/ayuda` muestra un **resumen rápido** de cómo usar Tecnia Bot (con ejemplos de prompts que podés copiar) y **abre un manual completo en el navegador** — offline, self-contained, con diseño de marca (light + dark). Pensado para el docente que abre Tecnia Bot y no sabe por dónde empezar: qué le puede pedir, los comandos, y qué hacer si algo falla. El video queda para más adelante; por ahora, link al sitio oficial para quien tiene internet.

## [0.3.24] — 2026-07-26

Piloto de convergencia de pinouts: una sola fuente de verdad (semáforo).

### Nuevo / Arreglado
- **Fuente canónica de pinouts** (`opencode/tecniabot-web/pinouts.json`): arranca el trabajo de "una sola fuente de verdad" para los pines de cada proyecto, derivada del firmware `.ino` real. Piloto con el semáforo (ESP32 16/17/18, UNO 11/12/13).
- **Semáforo convergido**: la protoboard del semáforo ahora usa los pines de la verdad (**GPIO16/17/18**, = el `.ino` y el skill), no los 19/5/4 que tenía y que no coincidían con el código generado. Se re-etiquetó el diagrama (mismo dibujo lindo, pines correctos).
- **Test de convergencia** (`tests/pinouts.test.mjs`): valida que la plantilla del circuito y el skill coincidan con `pinouts.json`. **Si alguien vuelve a divergir, el CI falla** — el drift se caza solo. Al replicar a los 15 proyectos se agregan casos.

## [0.3.23] — 2026-07-26

Bug de aula: el código y el circuito ahora usan los MISMOS pines.

### Arreglado
- **Los pines del código ahora coinciden con el circuito**: en el flujo guiado, el bot mostraba el circuito visual con unos pines (ej: GPIO19/5/4) pero el código con otros (ej: GPIO13/12/14) → el alumno cableaba una cosa y el código apuntaba a otra, y **no prendía**. La regla ahora es explícita en el agente y en el skill `proyecto-guiado`: **el circuito es la fuente de verdad de los pines y el código los sigue exactamente, nunca inventa.** Encontrado validando el proyecto guiado en vivo en la VM.

## [0.3.22] — 2026-07-26

Hojas para el aula: materiales + conexiones + código, listas para imprimir.

### Nuevo
- **Hoja para imprimir (nuevo tool `imprimible`)**: pedile *"los materiales del semáforo para imprimir"* o *"una hoja para el aula"* y el bot arma una hoja limpia con **materiales + tabla de conexiones + código comentado** (y notas de seguridad), la abre en el navegador, y con **Ctrl+P** la guardás como PDF o la imprimís para repartir. Offline y sin instalar nada: **el navegador hace el PDF** (no traemos Typst ni Docker, así el `.exe` sigue siendo de un doble clic). Con smoke tests, incluido el **escape de HTML** del código (no rompe ni inyecta).

## [0.3.21] — 2026-07-26

Proyecto guiado paso a paso, que se retoma donde lo dejaste.

### Nuevo
- **Proyecto guiado (nuevo skill `proyecto-guiado`)**: cuando querés ARMAR un proyecto INET (no solo preguntar algo), el bot te lleva **paso a paso** — materiales → concepto → cableado (con el circuito visual) → código comentado → chequeo de seguridad → probar — **un paso a la vez**, sin abrumar. Y **recuerda en qué paso quedaste**: la memoria suma un campo "En curso", así la próxima sesión el bot ofrece retomar EXACTO donde dejaste ("quedamos armando el semáforo, en el paso de cablear, ¿seguimos?"). Al terminar, pasa a "proyectos hechos" y limpia el "en curso". Integra en un solo flujo la memoria, los 15 proyectos INET, el circuito visual y el checklist de seguridad. Con smoke tests del "en curso" (guardar avance y limpiarlo al terminar).

## [0.3.20] — 2026-07-26

Chequeo de seguridad antes de prender: que no se queme ninguna placa.

### Nuevo
- **Checklist de seguridad (nuevo skill `checklist-seguridad`)**: antes de dar corriente o cargar código, el bot te hace un chequeo **corto y a medida** de tu circuito — los **3.3V del ESP32** (el error que más quema placas), la polaridad del LED, la resistencia en serie, el GND común, cables pelados, señales de 5V entrando a un GPIO, los strapping pins. Es **preventivo** (la otra cara del skill `gotchas-hardware`, que es para cuando algo ya falló). Se activa cuando estás por prender, cargar código, o preguntás "¿puedo conectarlo?".

## [0.3.19] — 2026-07-26

El bot también pregunta el género en los perfiles que ya existían.

### Arreglado
- Si tu perfil se había creado antes de la función de género (v0.3.18), el bot ahora te **pregunta una vez** cómo preferís que te hable, **sin volver a preguntar el nombre**. Antes, como el nombre ya estaba guardado, nunca llegaba a preguntar el género. Aplica a los modos `personal` y `grupo`.

## [0.3.18] — 2026-07-26

Modo grupo (varias personas que rotan) + el bot te habla en tu género.

### Nuevo
- **Modo grupo (tercer modo)**: para una compu que usan **pocas personas conocidas** que rotan (una familia, un docente + ayudantes). Al arrancar, el bot pregunta *"¿quién sos?"* y **recuerda a cada persona** (nombre, rol, género, placa) en su propio renglón. Distinto del `aula` (muchos anónimos, no guarda nombres) y del `personal` (una sola). Cuando se elige, el bot **aclara que este modo guarda nombres**, para usarlo solo con grupos chicos y conocidos (privacidad).
- **Género y concordancia**: el bot pregunta cómo preferís que te hable (**varón, mujer o no binario**) y usa la **concordancia correcta** en español ("¡Bienvenida! ¿Estás lista?" / "¡Bienvenido! ¿Estás listo?" / "¡Bienvenide! ¿Estás liste?"). **No inventa el dato**: si no lo decís, usa masculino por defecto en el lenguaje, pero nunca guarda un género que no dijiste. En modo `aula` el género tampoco se persiste. Con smoke tests para los tres modos y la privacidad.

## [0.3.17] — 2026-07-26

La pregunta aula/personal también aparece en las instalaciones viejas.

### Arreglado
- El bot ahora pregunta **aula o personal** también cuando el perfil de una instalación previa **no tiene** todavía el campo `Modo` (antes solo lo hacía si el campo existía y decía "(sin definir)"). Así la migración de privacidad del nombre funciona en los installs anteriores a v0.3.16, no solo en los nuevos.

## [0.3.16] — 2026-07-26

En la compu del aula, el bot ya no guarda el nombre de los chicos.

### Nuevo / Cambiado
- **Modo aula / personal (privacidad del nombre)**: en el primer arranque, el bot pregunta si la computadora es **del aula (compartida)** o **personal**. En modo **aula** el nombre es efímero — se usa con calidez en la charla pero **NUNCA se guarda a disco** (Ley 25.326: no persistimos datos personales de menores en la cuenta compartida de la escuela); el rol y la placa, que no identifican a nadie, sí se conservan. En modo **personal** funciona como antes (recuerda el nombre, no vuelve a preguntar). Si una compu pasa a ser del aula, un nombre viejo que hubiera quedado guardado **se borra**. Migración automática: los installs existentes preguntan el modo una vez en el próximo arranque. Con **4 smoke tests** nuevos (incluidos los de privacidad).

## [0.3.15] — 2026-07-26

El bot recuerda por dónde va cada compu — sin guardar datos personales de ningún alumno.

### Nuevo
- **Memoria de progreso (de la compu/grupo, NO de una persona)**: nueva tool `memoria` que recuerda entre sesiones el **nivel**, los **proyectos hechos** (lista con tope de 8, sin duplicados) y el **último proyecto** de ESA computadora. Pensada para las PCs de escuela donde muchos alumnos comparten una cuenta: **NO guarda nombres ni nada que identifique a un menor** (Ley 25.326) — solo el avance pedagógico de la máquina. El bot la usa para retomar ("la última vez en esta compu quedó el semáforo, ¿seguimos?") y para adaptar el nivel. Todo el juicio (dedup, tope, orden) vive en **TypeScript**; el modelo solo pasa el nombre del proyecto al terminar (un único trigger de guardado). Archivo `~/.config/opencode/tecnia-memoria.md`, creado por el instalador y **sobrevive a los `/actualizar`** (nunca se pisa). Separado del perfil a propósito: lo personal y lo pedagógico no se mezclan. Con **6 smoke tests** nuevos (incluido uno que verifica que la memoria NO guarda datos personales).

## [0.3.14] — 2026-07-26

La resistencia en serie ahora se DIBUJA en el cable (no solo texto).

### Nuevo
- **Resistencia en serie dibujada** en el armador libre: cuando un pin va con su resistencia (`(con 330Ω)`), ahora se dibuja un **cuerpo de resistencia en el medio del cable** — el cable de color entra y sale de ella, así se **ve** que va en serie (antes era solo texto "(con 330Ω)" en la etiqueta, que un principiante no interpretaba). Sin bandas de colores a propósito: dibujar bandas incorrectas mentiría (un docente podría leerlas). Aplica al LED y al LED RGB (3 resistencias, una por canal). El display de 7 segmentos NO la dibuja (una sola R para 7 pines mentiría); mantiene el texto explicativo.

### Arreglado
- **CI en verde de nuevo** (venía rojo desde v0.3.8, 7 releases): `tests/actualizar.test.mjs` había quedado viejo — mockeaba las tags de git, pero el tool `actualizar` se refactorizó para leer la última versión con `fetch()` al archivo `VERSION`. El test ahora mockea `fetch` y la versión instalada del manifest, preservando la intención (comparación numérica de versiones) y sumando el caso "sin internet". Suite: 10/10.

## [0.3.13] — 2026-07-26

El bot abre los circuitos en el navegador, solo.

### Nuevo
- **Auto-open de circuitos**: cuando el bot genera un diagrama, ahora lo **ABRE en el navegador por defecto automáticamente** (Windows/Mac/Linux) — el docente no tiene que buscar el archivo ni hacer doble clic. Best-effort: si no puede, deja la ruta `file://` como fallback. Parámetro `abrir` opcional (default true).

## [0.3.12] — 2026-07-25

Diagramas de circuito con identidad de marca + cables más claros.

### Nuevo
- **Design system violeta** en TODOS los circuitos (armador libre + las 2 protoboards realistas): barra de marca, badge, caja "¿Cómo funciona?", header de tabla y tipografía, consistentes. Los colores de cable se mantienen estándar (rojo/verde/GND negro = corrección técnica).
- **Halo en los cables** de las protoboards realistas: donde se cruzan, cada cable "corta" al de abajo (técnica de mapa de subte) → se distinguen siempre, ningún cable se pierde. Clave para principiantes.

### Nuevo (skill)
- **Principios de diseño de esquemáticos** en el skill `circuitos-visuales`: sin cruces, resistencia en serie visible, colores estándar, claridad para principiantes.

## [0.3.11] — 2026-07-25

Tecnia Bot se acuerda de vos entre sesiones.

### Nuevo
- **Perfil persistente**: el bot pregunta tu nombre y rol (docente/alumno) UNA vez, los guarda, y en las próximas sesiones te **saluda por tu nombre** — sin volver a preguntar en cada arranque. Nueva tool `perfil` (`leer`/`guardar`); el perfil se carga en cada sesión vía `instructions` del `opencode.json`. El archivo (`~/.config/opencode/tecnia-perfil.md`) lo crea el instalador vacío y **sobrevive a los `/actualizar`** (nunca se pisa). El bot adapta el andamiaje según el rol y la placa preferida.

## [0.3.10] — 2026-07-25

El bot entiende y explica cómo se resuelven las librerías.

### Nuevo
- El skill `librerias` (y `docs/librerias.md`) ahora explica que PlatformIO busca las librerías **local primero** (caché `~/.platformio/`) y, si faltan, las baja del **registro oficial** (registry.platformio.org) — quedando cacheadas para andar offline tras la primera descarga. Regla para el bot: usar SIEMPRE nombres del registro oficial (`owner/nombre`), nunca URLs random ni pegar código de librerías a mano, y saber explicárselo al docente.

## [0.3.9] — 2026-07-25

Auditoría de librerías de los 15 proyectos: suma el LCD por I2C.

### Nuevo
- **`LiquidCrystal_I2C`** (`marcoschwartz/LiquidCrystal_I2C`) agregada a la referencia (`docs/librerias.md` + skill `librerias` + proyecto de test): 2 proyectos (invernadero y calefacción) usan el LCD por **I2C** en ESP32 — es otra librería, distinta del LCD paralelo. **Verificada compilando** en UNO y ESP32.

### Auditado
- Revisado el código de los **15 proyectos INET**: el resto de las librerías ya estaba cubierto. El RTC (proyecto 03) se lista en insumos pero el código no lo usa (`millis()`); el ultrasónico HC-SR04 se lee con `pulseIn` (core, sin librería). **Cobertura completa.**

## [0.3.8] — 2026-07-25

Referencia de librerías: qué `lib_deps` necesita cada componente.

### Nuevo
- **Doc `docs/librerias.md` + skill `librerias`** (12° skill): la línea exacta de `lib_deps` para cada componente (servo, DHT, OLED SSD1306, teclado matricial, motor paso a paso, NeoPixel, MPU6050, LCD, BMP085…), **verificada compilando** en UNO y ESP32. Así el bot genera `platformio.ini` correctos y nadie choca con *"fatal error: X.h: No such file"*. Incluye el proyecto de verificación `ejemplos/_test-librerias/` y desmiente el mito de que `LiquidCrystal`/`Stepper` vienen incluidas (NO vienen). Los únicos bundled en ambas placas: `Wire`, `SPI`, `EEPROM` (y `WiFi` solo en ESP32).

## [0.3.7] — 2026-07-25

Ejemplo listo para usar: mover un servo con el teclado.

### Nuevo
- **Ejemplos `servo-teclado-uno` y `servo-teclado-esp32`**: proyectos PlatformIO completos, **compilados y verificados** (UNO: RAM 14% / Flash 10%; ESP32: imagen creada OK), que mueven un servo con las teclas `a`/`d` desde el monitor serial. Es el caso práctico de comunicación serial de punta a punta — con README, cableado del servo y link a la [guía](docs/monitor-serial.md).

## [0.3.6] — 2026-07-25

Tecnia Bot ahora sabe de comunicación serial.

### Nuevo
- **Skill `comunicacion-serial`**: base de conocimiento para que el bot guíe sobre comunicación serial — leer datos de la placa, mandarle teclas, los baudios, el sketch de un servo controlado por teclado, y los errores comunes (caracteres raros = baudios que no coinciden, puerto ocupado). Así el bot enseña esto aunque no tenga internet. Ya son **11 skills**.

## [0.3.5] — 2026-07-25

`pio` en la terminal toma efecto al instante, sin reiniciar.

### Corregido
- **El PATH toma efecto sin reiniciar**: al agregar `pio` al PATH, el instalador ahora avisa a Windows (`WM_SETTINGCHANGE`), así `pio` funciona en terminales nuevas apenas termina la instalación — sin reiniciar ni cerrar sesión. (El bot nunca dependió del PATH: usa la ruta completa. Esto es solo para el uso manual de `pio` en la terminal.) En Linux/Mac ya tomaba efecto al abrir una terminal nueva.

## [0.3.4] — 2026-07-25

Monitor serial en una ventana + `pio` disponible en la terminal.

### Nuevo
- **Abrir el monitor serial desde el chat**: la acción `monitor` ahora ABRE una ventana de terminal aparte con `pio device monitor` ya corriendo (puerto y baudios detectados solos). El docente ve los datos de la placa y puede mandarle teclas (ej: comandar un servo con el teclado), sin escribir comandos ni saber qué es COM3. Parámetro `baud` opcional (default 9600). Windows nativo; Linux/Mac con fallback al comando listo para copiar.
- **`pio` en el PATH**: el instalador ahora agrega PlatformIO al PATH del usuario (sin admin, preservando el tipo de registro para no romper las variables `%VAR%` existentes), así `pio` funciona escrito pelado en cualquier terminal. Llega a todos en el próximo `/actualizar`.

### Corregido
- La descripción del tool le aclara al modelo que el monitor NO necesita un proyecto abierto, para que lo llame directo cuando se lo piden (antes daba vueltas pidiendo crear un proyecto).

## [0.3.3] — 2026-07-19

El splash ahora muestra la versión y da tips propios para docentes.

### Nuevo
- **Versión siempre visible** en el splash, bajo la marca (`un proyecto de Tecnia Lab · tecnialab.net.ar · v0.3.3`). Ayuda al docente y al soporte: la versión se ve de un vistazo, sin comandos.
- **Tips propios en español**: al iniciar, Tecnia Bot muestra un tip pensado para docentes que recién arrancan (cómo pedir un LED, armar un circuito, ver el protoboard, `/diagnostico`, `/actualizar`).

### Corregido
- **Se quita el tip confuso de OpenCode** (`Run /connect to add an AI provider...`). Aparecía SIEMPRE porque el modelo gratis de OpenCode Zen cuenta como "sin proveedor", y le pedía al docente conectar algo que Tecnia Bot ya trae listo. Ahora se desactiva y se reemplaza por los tips propios.

## [0.3.2] — 2026-07-19

Tecnia Bot ahora enlaza a la web en vivo de cada proyecto.

### Nuevo
- **Link a la web en vivo**: cuando el alumno o docente quiere **VER** un proyecto andando o armar el circuito, Tecnia Bot le pasa la URL pública del proyecto (`tecnialab.net.ar/proyectos/<slug>/`), donde está la **animación** y el **simulador interactivo** con los tres niveles. El bot sigue teniendo todo el conocimiento **offline** (pinouts, cableado, código, gotchas); el link es un extra para engancharse con el proyecto y verlo en vivo.

## [0.3.1] — 2026-07-18

`/actualizar` ahora trae versiones nuevas de verdad (sin re-descargar el `.exe`), y el splash avisa cuando hay una.

### Nuevo
- **Aviso al iniciar**: si hay una versión más nueva publicada, el splash lo muestra ("Hay una versión nueva (vX.Y.Z) — escribí /actualizar"). Es un chequeo suave: no bloquea el arranque y falla en silencio si no hay internet.

### Arreglado
- **`/actualizar` no traía nada en la instalación por `.exe`**: dependía de `git pull`, que en esa instalación no existe. Ahora **baja el fuente del último release desde GitHub** y reinstala la capa — sin re-descargar el `.exe` ni reinstalar OpenCode/PlatformIO. El chequeo de versión usa `raw.githubusercontent` (sin depender de que el docente tenga `git`).
- **El agente no podía usar el tool `actualizar`**: su lista de permisos negaba todo por defecto y no lo incluía, así que `/actualizar` "no encontraba" el tool. Agregado a los permisos.

## [0.3.0] — 2026-07-18

Identidad **Tecnia Bot** en el splash de OpenCode, y arranque directo en el agente.

### Nuevo
- **Marca en el splash de OpenCode**: al abrir, ya no aparece el logo genérico de OpenCode sino la identidad de Tecnia Bot — un robot y el wordmark **TECNIA BOT** en violeta, con la firma "un proyecto de Tecnia Lab · tecnialab.net.ar". Es un plugin de TUI liviano: no toca el binario de OpenCode ni su auto-actualización.
- **Tema violeta** de marca (`tecnia-violet`), aplicado a toda la interfaz.
- **Arranca en Tecnia Bot**: el asistente abre con el agente `tecnia-bot` ya seleccionado, sin tener que apretar Tab y elegirlo.

### Detalles
- El instalador publica el plugin y el tema y configura el agente por defecto **mergeando** con la config que ya tenga el docente (no pisa el proveedor/modelo conectado con `/connect`). Detecta `.json` o `.jsonc` y es idempotente: reinstalar o `/actualizar` no duplica nada.
- Validado de punta a punta en Windows 10 con OpenCode 1.18.3.

## [0.2.3] — 2026-07-18

Arreglo crítico: el instalador ahora funciona **aunque se ejecute como administrador**.

### Arreglado
- **Fallaba al ejecutar "como administrador"** (marcaba "error opencode" en rojo): Scoop se niega a correr como admin por defecto, así que OpenCode no llegaba a instalarse. Ahora el bootstrap **detecta la ejecución elevada** y le pasa `-RunAsAdmin` a Scoop (+ habilita instalar apps como admin), para que instale igual. Detectado por un docente en la primera prueba real. *(Igual, lo recomendado sigue siendo NO ejecutarlo como administrador — no hace falta.)*

## [0.2.2] — 2026-07-17

Presencia institucional **Tecnia Lab** en el instalador, con identidad visual violeta.

### Nuevo
- **Marca Tecnia Lab**: el banner del asistente lleva el logo oficial ("un proyecto de Tecnia Lab") y el isotipo aparece en las pantallas.
- **Tema violeta** (`#6d28d9`) que resalta el dorado de la marca (colores complementarios): banner, ícono del robot y **header de TODAS las páginas del asistente** (no solo Bienvenida/Final).
- **Firma institucional** al pie de cada pantalla: `Tecnia Lab • tecnialab.net.ar/tecnia-bot`.
- **Web oficial**: al terminar se ofrece **abrir [tecnialab.net.ar/tecnia-bot](https://tecnialab.net.ar/tecnia-bot/)** (primeros pasos). También figura como sitio del programa en "Agregar o quitar programas" y en el lanzador.

## [0.2.1] — 2026-07-17

Instalador `.exe` para Windows con identidad de marca, y correcciones al bootstrap encontradas **probando en una Windows 10 real**.

### Nuevo
- **Instalador `.exe` para Windows** (Siguiente-Siguiente-Finalizar): se descarga un archivo, doble clic, y listo — sin git, sin PowerShell, sin permisos de administrador. Crea accesos directos en el menú inicio y el escritorio. Pensado para docentes que no son desarrolladores.
- **Marca en el instalador**: ícono propio (robot), banner del asistente y textos de bienvenida, con el color institucional `#3498DB`.
- **CI que compila el `.exe`** en Windows (Inno Setup) y lo adjunta a cada release, con un smoke test que verifica la instalación.

### Arreglado
- **El bootstrap abortaba antes de instalar Scoop**: `Set-ExecutionPolicy` fallaba cuando el instalador lo lanzaba con `-ExecutionPolicy Bypass` (el ámbito de Proceso invalidaba el cambio). Ahora se tolera el override.
- **PlatformIO no se instalaba** por el *stub* de `python` de la Microsoft Store: ahora Python se instala con Scoop y se lo invoca por ruta, evitando el stub.

> Ambos bugs se detectaron validando el instalador end-to-end en una VM Windows 10 — el instalador ahora deja OpenCode + PlatformIO + la capa educativa funcionando de un solo doble clic.

## [0.2.0] — 2026-07-14

### Nuevo
- **Skill `proyectos-inet`**: el conocimiento completo de los 15 proyectos INET (pinouts exactos por plataforma, cableado, código clave y gotchas verificados), destilado del sitio de proyectos como fuente de verdad.

## [0.1.0] — 2026-07-08

Primera versión pública (MVP). Funciona de punta a punta en Linux.

### Nuevo
- **Agente educativo** `tecnia-bot`: habla en español, explica el porqué antes del código, comenta cada línea y traduce los errores de compilación.
- **Compilar y cargar a la placa** con PlatformIO desde el chat (Arduino UNO y ESP32), con detección automática del puerto.
- **Armador de circuitos visuales** (tool `circuito`): más de 30 componentes reales, cables de colores, animación e interacción, funciona sin internet. Incluye un **explicador interactivo de la protoboard**.
- **9 bases de conocimiento** (skills): arduino, esp32, sensores, actuadores, módulos avanzados, errores comunes, gotchas de hardware, diagramas de conexión y circuitos visuales.
- **Instalador de un comando** (`bootstrap`) para Linux y Windows: instala OpenCode + PlatformIO + Tecnia Bot. En Windows no necesita permisos de administrador (usa Scoop).
- **Ciclo de vida**: versión, manifest de archivos instalados, comando `/actualizar` dentro del agente, y desinstalador prolijo.
- Comando `/diagnostico` para verificar el entorno (ahora también muestra la versión).
- Smoke tests + CI (GitHub Actions).

[0.3.2]: https://github.com/programadores-obreros/Agente-editor-inet/releases/tag/v0.3.2
[0.3.1]: https://github.com/programadores-obreros/Agente-editor-inet/releases/tag/v0.3.1
[0.3.0]: https://github.com/programadores-obreros/Agente-editor-inet/releases/tag/v0.3.0
[0.2.3]: https://github.com/programadores-obreros/Agente-editor-inet/releases/tag/v0.2.3
[0.2.2]: https://github.com/programadores-obreros/Agente-editor-inet/releases/tag/v0.2.2
[0.2.1]: https://github.com/programadores-obreros/Agente-editor-inet/releases/tag/v0.2.1
[0.2.0]: https://github.com/programadores-obreros/Agente-editor-inet/releases/tag/v0.2.0
[0.1.0]: https://github.com/programadores-obreros/Agente-editor-inet/releases/tag/v0.1.0
