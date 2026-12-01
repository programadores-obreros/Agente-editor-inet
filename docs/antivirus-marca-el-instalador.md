# Cuando el antivirus marca el instalador publicado

Pasó de verdad, el día que se publicó la 0.5.0 (30 de noviembre de 2026). Está escrito
para que la próxima vez lleve diez minutos y no una hora.

> **Leé primero «Lo que pasó después».** La primera versión de este documento decía que
> cambiar el archivo de la release lo había arreglado. **No lo arregló**: una hora y media
> después el antivirus marcó también el reemplazo. Lo de abajo se deja como estaba escrito,
> porque así se entiende el error; la conclusión que vale es la del final.

## Qué pasó

El `.exe` no está firmado (ver [`publicar-release.md`](publicar-release.md)). Microsoft
Defender mira los instaladores sin firma con un modelo que adivina, y a veces adivina mal.

| Hora (de la notebook) | Qué pasó |
|---|---|
| 07:47 | Se baja `Instalar-Tecnia-Bot.exe` de tecnialab.net.ar, en una notebook real con Windows 10. Baja bien. |
| 07:48 | Se instala. Termina en «LISTO», versión 0.5.0. |
| 07:49 | Defender lo detecta como `Trojan:Win32/Bearfoos.B!ml` y lo saca de Descargas. |
| 07:54 | Se vuelve a bajar: el navegador dice «Virus detectado». Ya no se puede instalar. |

**Baja bien, se instala bien, y dos minutos después lo marca.** Si se hubiera mirado sólo
la primera pantalla, la versión salía «probada» y nadie más la podía instalar.

## Qué era, medido

Se copiaron tres instaladores a una carpeta aparte de la misma notebook y se leyeron:

| Instalador | sha256 | ¿Lo marcó? |
|---|---|---|
| El publicado en la release v0.5.0 (compilado por el workflow del tag) | `e24f5b94…` | **Sí**, aun sin venir de internet |
| El candidato (el mismo workflow, corrido a mano sobre el commit anterior al merge, **mismo árbol**) | `8119aa51…` | No, ni poniéndole a mano la marca de «bajado de internet» |
| El de prueba del día (otra rama) | `45a64a2d…` | No |
| El publicado de la 0.4.11 | `4e24859e…` | No |

O sea: el veredicto era **de ese archivo**, no del código ni de Tecnia Bot. Dos
compilaciones del mismo árbol dan dos archivos distintos (cambian las fechas de adentro),
y a una la marcó y a la otra no.

El `!ml` del final del nombre dice eso mismo: no reconoció un virus conocido, fue el
modelo. Es un falso positivo. Para el docente no cambia nada: ve «Virus detectado» y no
puede instalar, y hace bien en desconfiar.

**A quién le pega:** al que instala de cero con el `.exe`. El que actualiza desde el bot
(`/actualizar`) no baja el `.exe`: baja el fuente de la release.

## Cómo se arregló

Sin volver a mostrar la versión anterior (el dueño no quiso): se cambió el archivo de la
release por el candidato, que además era el que se había instalado y probado ese mismo día.

```bash
# El candidato tiene que salir del MISMO árbol que el tag. Si esto muestra algo, no sirve.
git diff <commit-del-candidato> vX.Y.Z

mkdir reemplazo && cp <candidato>/Instalar-Tecnia-Bot.exe reemplazo/
( cd reemplazo && sha256sum Instalar-Tecnia-Bot.exe > SHA256SUMS.txt )
gh release upload vX.Y.Z reemplazo/Instalar-Tecnia-Bot.exe reemplazo/SHA256SUMS.txt --clobber

# Y mirar que el enlace público entregue el nuevo, no confiar en el «upload=0»:
curl -sL -o bajado.exe https://github.com/programadores-obreros/Agente-editor-inet/releases/latest/download/Instalar-Tecnia-Bot.exe
sha256sum bajado.exe
```

El sitio no hay que republicarlo: el botón apunta a `releases/latest/download/…`.

Después se bajó de nuevo desde la página, en la notebook, se instaló, y se leyó el archivo
a los 1, 3 y 6 minutos mirando el registro del antivirus: ninguna detección nueva.

**Lo que eso NO prueba:** que Defender no lo marque más adelante, o en otra compu. Fue una
máquina y seis minutos. Mientras el `.exe` no esté firmado, esto puede volver a pasar con
cualquier versión.

## Lo que pasó después: el reemplazo no era un arreglo

Ese mismo día, hora de la notebook:

| Hora | Qué pasó |
|---|---|
| 08:06 | Se baja el reemplazo (`8119aa51…`) de la página y se instala. Sin alarma. |
| 08:07, 08:09, 08:12, 09:13 | Se lee el archivo cuatro veces. Sin detección. Con eso se escribió «arreglado». |
| 09:26 | Se desinstala Tecnia Bot, se baja otra vez de la página y se instala. Baja bien, instala bien («LISTO»). |
| 09:28 | Se lee el archivo: Defender lo detecta como `Trojan:Win32/Bearfoos.A!ml` y lo saca de Descargas. |

**El mismo archivo que a las 09:13 pasaba, a las 09:28 no.** No cambió el archivo: cambió
lo que el antivirus opina de él. El veredicto `!ml` sale de un modelo en la nube que se va
formando a medida que el archivo aparece en más descargas; un instalador nuevo y sin firma
puede pasar la primera hora y caer en la segunda.

Lo que se sostuvo las dos veces, con los dos archivos:

- **Bajar funciona e instalar funciona.** Tecnia Bot queda instalado y anda.
- La detección llega **después**, cuando algo vuelve a leer el `.exe`, y lo que se lleva es
  **el instalador de Descargas**. En las dos ocasiones lo que lo leyó fue un script de
  diagnóstico (`Get-FileHash`); no se sabe qué lo dispararía en la compu de un docente.
- **Lo instalado no fue detectado nunca** (cero detecciones fuera de Descargas).
- Después de una detección, **en esa compu** la descarga siguiente sale bloqueada
  («Virus detectado»).

Lo que NO se sabe: si a un docente, en una compu donde nunca saltó, le bloquea la descarga
o lo deja instalar. Se probó en una sola notebook.

**La conclusión que vale:** cambiar el archivo de la release no arregla nada, sólo corre el
problema una hora. Dos compilaciones del mismo código terminaron marcadas las dos. Lo único
que lo resuelve es lo de «Lo que falta»: **firmar el `.exe`**, y mientras tanto reportar el
falso positivo a Microsoft. Hasta entonces hay que decírselo al docente antes de que lo
vea: el instalador es nuevo y sin firma, Windows puede mostrar una advertencia de
antivirus, Tecnia Bot queda instalado igual, y si le bloquea la descarga que avise.

Y un error de método, para no repetirlo: **seis minutos sin detección no son «arreglado»**.
Se afirmó con eso, y era lo único que había; alcanzaba para decir «por ahora no lo marca»,
no para decir que estaba resuelto.

## Qué deja como regla

0. **Reemplazar el archivo no es un arreglo** (ver «Lo que pasó después»). Sirve, como
   mucho, para ganar una hora.
1. **Después de publicar, se baja el `.exe` publicado en una Windows real y se espera.**
   No el candidato: el publicado, que es otro archivo. Y no alcanza con verlo instalar: hay
   que volver a mirar la carpeta de Descargas y el antivirus **cinco minutos después**, y
   otra vez a la hora o dos: el veredicto cambia con el tiempo. Está
   agregado como paso 5 en [`publicar-release.md`](publicar-release.md).
2. **Guardar el candidato** (el `.exe` del workflow corrido a mano sobre la rama de la
   release) sirve para comparar: si al del tag lo marca y al candidato no, el veredicto es del
   archivo y no del código. No sirve como arreglo.
3. **Si un archivo «desaparece» de Descargas, no se le pregunta al usuario si lo borró: se
   mira el antivirus.** El día de la 0.5.0 se preguntó, el dueño contestó «puede ser», y se
   dio por bueno. Era Defender. Costó diez minutos y casi sale un correo a todos los
   docentes.

   ```powershell
   Get-MpThreatDetection | Sort-Object InitialDetectionTime | Select-Object -Last 5 |
     ForEach-Object { $_.InitialDetectionTime; (Get-MpThreat -ThreatID $_.ThreatID).ThreatName; $_.Resources }
   ```
4. **Leer el archivo con PowerShell dispara la revisión del antivirus.** Calcularle el hash
   fue lo que hizo saltar las detecciones. Sirve como prueba barata: copiar el `.exe` a
   una carpeta aparte, leerlo, esperar, y ver si sigue ahí. Pero tiene un costo: una vez que
   salta en una compu, esa compu bloquea las descargas siguientes. No hacerlo en la máquina
   con la que se va a mostrar la instalación.

## Lo que falta

- **Firmar el `.exe`.** Sigue siendo lo que más ayuda, pero **hoy no hay ninguna firma en
  trámite**. Este documento decía «el trámite con SignPath Foundation está abierto», y era
  falso desde hacía tres meses:

  | Fecha | Qué pasó |
  |---|---|
  | 12 de agosto de 2026 | Se pide la firma gratuita a SignPath Foundation (issue #4). |
  | 1 de septiembre de 2026 | SignPath contesta por correo: **rechazada**. |
  | 30 de noviembre de 2026 | Recién ese día se busca el correo y se lee la respuesta. |

  El motivo, según el correo: el programa gratuito es para proyectos que ya tienen confianza
  y visibilidad pública (estrellas, forks y contribuidores en GitHub, notas o videos de
  terceros, respaldo de una institución, actividad sostenida). Aclaran que no es un juicio
  sobre el programa y que se puede volver a pedir cuando el proyecto sea más conocido. En el
  formulario se había declarado «proyecto independiente, sin organización formal».

  Lo que se averiguó ese día sobre las alternativas (precios y condiciones leídos en las
  páginas de cada proveedor el 30 de noviembre de 2026; cambian):

  - **Azure Artifact Signing** (la firma de Microsoft): no se puede contratar desde
    Argentina, ni como persona ni como organización.
  - **Certum Open Source Code Signing, en la nube**: 49 euros, válido un año. Se emite a una
    persona, no al proyecto: Windows mostraría «Open Source Developer, Nombre Apellido».
    Sin confirmar: que acepten documentación argentina, y cuánto cuesta renovarlo.
  - **Volver a pedirle a SignPath** con respaldo institucional por escrito.

  Y un límite que hay que tener presente antes de pagar: **firmar no garantiza que el
  antivirus deje de marcarlo.** La firma destraba el Control Inteligente de Aplicaciones de
  Windows 11 y hace que la reputación pase de una versión a la siguiente (sin firma, cada
  versión arranca de cero). Pero hay instaladores firmados que Defender marcó igual con un
  veredicto `!ml`. Donde este documento dice más arriba que firmar es «lo único que lo
  resuelve», léase «lo que más ayuda»: no se midió.
- **Saber si la detección vuelve.** Microsoft contestó el mismo 1 de diciembre que sus
  escáneres no marcan el archivo, y ese día la notebook dejó de marcarlo (ver «Qué contestó
  Microsoft», abajo). Pero el veredicto ya había cambiado una vez con las horas, y se miró
  una sola máquina.
- **La respuesta de Certum.** Ese mismo día se les escribió a `infolinia@certum.pl` para
  preguntar, antes de pagar, si emiten el certificado a una persona que vive en Argentina,
  qué documentos aceptan, el precio final y cómo se renueva. No hay respuesta, y no se
  compra hasta tenerla.
- No se sabe si otros antivirus marcan alguno de los dos archivos: sólo se miró Defender,
  en una notebook.

## Cómo se le reporta a Microsoft

Se hizo el 1 de diciembre de 2026, un día después de la publicación, con el instalador
publicado de la 0.5.0 (`8119aa51…`). Es gratis y lleva diez minutos. Lo de abajo es lo que
se vio en el formulario ese día; Microsoft lo puede cambiar.

**Lo que este reporte puede arreglar:** que Defender deje de marcar **ese archivo**. No
hay lista blanca del proyecto: la versión siguiente es otro archivo y arranca de cero.

1. **El archivo se prepara en una compu sin Defender.** En una Windows, el antivirus borra
   el `.exe` antes de que se llegue a subir. Se baja el publicado, se comprueba contra el
   `SHA256SUMS.txt` de la release y se mete en un zip con la contraseña `infected`, que es
   la que pide el propio formulario:

   ```bash
   curl -sSL -O https://github.com/programadores-obreros/Agente-editor-inet/releases/latest/download/Instalar-Tecnia-Bot.exe
   curl -sSL -O https://github.com/programadores-obreros/Agente-editor-inet/releases/latest/download/SHA256SUMS.txt
   sha256sum -c SHA256SUMS.txt
   zip -P infected tecnia-bot-para-microsoft.zip Instalar-Tecnia-Bot.exe
   ```

   El zip sí se puede copiar a una Windows y subir desde ahí: Defender no lo tocó (se miró
   al copiarlo y a los pocos minutos, nada más).
2. Entrar a `https://www.microsoft.com/wdsi/filesubmission` con una cuenta de Microsoft.
   **Una cuenta personal alcanza** (se hizo con una de Hotmail).
3. Elegir «Software developer».
4. Producto: «Microsoft Defender Antivirus (Windows 10)» o «(Windows 11)», el de la compu
   donde saltó. Vienen separados.
5. «Company Name»: el nombre del proyecto. Número de caso de soporte: «No».
6. «Select the file»: **el zip**, no un `.exe` suelto que haya quedado en el Escritorio.
   Si se manda un archivo al que el antivirus no marcó, contestan que está limpio y no se
   arregló nada.
7. «What do you believe this file is?»: «Incorrectly detected as malware/malicious».
8. «Detection name»: el nombre exacto que dio el antivirus (ese día,
   `Trojan:Win32/Bearfoos.A!ml`). Sale de `Get-MpThreatDetection`, ver la regla 3.
9. «Definition version»: la de la compu, con
   `(Get-MpComputerStatus).AntivirusSignatureVersion`. Es la del momento del reporte, no
   la del día de la detección; no hay forma de recuperar aquélla.
10. «Additional information», en inglés: qué es el programa, el sha256 del `.exe` de
    adentro del zip, la contraseña, el enlace al código y a la descarga pública, y qué
    pasó (cuándo lo marcó, que no está firmado). Entran 1900 caracteres.
11. **«Continue» envía.** No hay pantalla de revisión: hay que revisar antes de apretarlo.

Queda un «Submission ID» y el estado se sigue en
`https://www.microsoft.com/wdsi/submissionhistory`, con la misma cuenta. Microsoft guarda
el detalle 30 días: anotar el número y lo que se mandó.

## Qué contestó Microsoft

Contestaron el mismo día, a las pocas horas (se envió 9:55; a las 12 ya figuraba contestado). El envío quedó «Completed» con este comentario:

> Our scanners show no positive detection, and we have no telemetry indicators for the
> file(s) submitted either. As such, this submission will be closed with no further action
> pending.

O sea: para Microsoft, ese día, el archivo estaba limpio, y cerraron el caso. No dice que
la detección del 30 de noviembre no haya existido: está en el registro del antivirus de la
notebook.

Para seguir piden reproducir la detección con las definiciones al día y mandarles el
diagnóstico de la máquina (`mpcmdrun.exe -GetFiles`, que deja `MPSupportFiles.cab` en
`C:\ProgramData\Microsoft\Windows Defender\Support\`). Ese archivo lleva datos de la compu
de quien lo manda: es decisión de esa persona.

Se intentó reproducir, en la misma notebook y el mismo día:

| Hora | Qué se hizo | Resultado |
|---|---|---|
| 12:02 a 12:09 | El instalador publicado (`8119aa51…`), copiado a una carpeta aparte con la marca de «bajado de internet», leído entero cada 20 segundos (21 lecturas). | Sigue ahí. Ninguna detección. |
| 12:14 | El dueño lo baja de tecnialab.net.ar con el navegador y lo instala. | Baja sin cartel, instala, queda en Descargas. Ninguna detección en todo el día. |

El 30 de noviembre, en esa misma máquina, alcanzaba con leerlo una vez para que saltara, y
la descarga salía bloqueada.

**No se mandó el diagnóstico**, porque no hubo detección que reproducir.

**Lo que esto prueba:** que el 1 de diciembre de 2026, en esa notebook, el instalador de la
0.5.0 se baja y se instala sin que el antivirus diga nada.

**Lo que NO prueba:**

- Que no vuelva. El 30 de noviembre el mismo archivo pasó limpio una hora y cayó después.
  Esta vez se miró minutos, no días.
- Qué pasa en otra compu. Sigue siendo una sola notebook.
- Por qué cambió. Puede ser el reporte, o que el archivo juntó descargas y reputación solo.
  No hay forma de distinguirlo con lo que se midió.
- Nada sobre la versión siguiente: es otro archivo, sin firma, y arranca de cero. **Lo de
  «Lo que falta» sigue en pie.**
