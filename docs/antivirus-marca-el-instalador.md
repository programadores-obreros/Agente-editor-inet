# Cuando el antivirus marca el instalador publicado

Pasó de verdad, el día que se publicó la 0.5.0 (30 de noviembre de 2026). Está escrito
para que la próxima vez lleve diez minutos y no una hora.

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

## Qué deja como regla

1. **Después de publicar, se baja el `.exe` publicado en una Windows real y se espera.**
   No el candidato: el publicado, que es otro archivo. Y no alcanza con verlo instalar: hay
   que volver a mirar la carpeta de Descargas y el antivirus **cinco minutos después**. Está
   agregado como paso 5 en [`publicar-release.md`](publicar-release.md).
2. **Antes de taguear, conviene guardar el candidato** (el `.exe` del workflow corrido a
   mano sobre la rama de la release): si el del tag sale marcado, es el reemplazo.
3. **Si un archivo «desaparece» de Descargas, no se le pregunta al usuario si lo borró: se
   mira el antivirus.** El día de la 0.5.0 se preguntó, el dueño contestó «puede ser», y se
   dio por bueno. Era Defender. Costó diez minutos y casi sale un correo a todos los
   docentes.

   ```powershell
   Get-MpThreatDetection | Sort-Object InitialDetectionTime | Select-Object -Last 5 |
     ForEach-Object { $_.InitialDetectionTime; (Get-MpThreat -ThreatID $_.ThreatID).ThreatName; $_.Resources }
   ```
4. **Leer el archivo con PowerShell dispara la revisión del antivirus.** Calcularle el hash
   fue lo que hizo saltar la primera detección. Sirve como prueba barata: copiar el `.exe` a
   una carpeta aparte, leerlo, esperar, y ver si sigue ahí.

## Lo que falta

- **Firmar el `.exe`.** Es la solución de fondo; el trámite con SignPath Foundation está
  abierto.
- **Reportar el falso positivo a Microsoft** (`https://www.microsoft.com/wdsi/filesubmission`,
  como desarrollador de software), con el archivo marcado y su sha256. No se hizo el día
  de la publicación.
- No se sabe si otros antivirus marcan alguno de los dos archivos: sólo se miró Defender,
  en una notebook.
