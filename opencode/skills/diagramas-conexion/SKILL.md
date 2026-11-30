---
name: diagramas-conexion
description: Documentar conexiones de circuitos Arduino/ESP32 con dibujo ASCII, tabla de colores de cable y diagrama Mermaid. Para mostrar cómo se conecta cada componente sin necesidad de simulador ni hardware.
---

# Diagramas de conexión — cómo cablear sin equivocarse

Este skill le enseña a Tecnia Bot a documentar las conexiones de un circuito de forma clara y visual, usando **solo texto**. No necesita instalar nada.

El 80% de los errores de los alumnos son de **cableado**, no de código (polaridad del LED, GND sin conectar, 5V donde va 3.3V). Un buen diagrama de conexión evita esos errores ANTES de que pasen.

## Regla de oro: elegí el formato según DÓNDE se va a leer

| Formato | Cuándo usarlo |
|---------|---------------|
| **Dibujo ASCII** | SIEMPRE en el chat/terminal. Es lo que el alumno ve al instante, sin abrir nada. |
| **Tabla de colores de cable** | SIEMPRE, junto al dibujo. Se entiende hasta impresa en papel. |
| **Diagrama Mermaid** | SOLO cuando el docente te pide un archivo `.md`. Se renderiza en GitHub/VS Code, NO en la terminal. Una guía o un TP para los alumnos no es un `.md`: es una página del tool `pagina` (skill `paginas`), y ahí las conexiones van en una tabla. |

Para una respuesta normal en el chat: **dibujo ASCII + tabla de colores**. El Mermaid agregalo únicamente si estás escribiendo un archivo que se va a leer en GitHub o VS Code.

## Convención de colores de cable (estándar de la industria) — SIEMPRE

Usá SIEMPRE estos colores, tanto en el dibujo ASCII (nombrándolos) como en la tabla. El alumno aprende la convención real mientras arma:

| Color del cable | Para qué |
|-----------------|----------|
| Rojo | Positivo: 5V, 3.3V, VCC |
| Negro | Tierra: GND |
| Amarillo / Verde / Azul | Señales y datos (pines digitales/analógicos) |
| Naranja | PWM o señales especiales |

> Regla: rojo y negro NUNCA para señales. Se reservan para alimentación. Esto le salva la vida al alumno cuando el circuito crece.

## Formato 1: Dibujo ASCII (para el chat/terminal)

Dibujá el circuito con cajas y líneas. Marcá en cada cable su color y el pin. Indicá ánodo/cátodo, resistencias y notas al pie.

Ejemplo (LED + botón en Arduino UNO):

```
   Arduino UNO                    LED
  ┌───────────┐
  │      pin13├─amarillo─[220Ω]──►|── ánodo (pata larga)
  │           │                   │
  │       GND ├─negro─────────────┘  cátodo (pata corta)
  │           │
  │      pin 2├─verde──┐
  │           │        │  Botón
  │       GND ├─negro─[ /]── (al presionar, conecta pin2 a GND)
  └───────────┘
```

Reglas del dibujo ASCII:
- Poné el micro (Arduino/ESP32) como una caja a la izquierda con sus pines.
- En cada cable, escribí el color CON LA PALABRA (rojo, negro, amarillo, verde) para reforzar la convención. Nunca con un círculo de color ni con ningún emoji: la consola de Windows del docente no los dibuja y salen como un cuadradito con un signo de pregunta (visto en la notebook real, 2026-11-29).
- Marcá siempre ánodo (pata larga) y cátodo (pata corta) en los LED.
- Mostrá la resistencia en el lugar real (entre el pin y el LED).
- Agregá notas al pie para explicar comportamientos ("al presionar...").

## Formato 2: Tabla de conexiones con colores (SIEMPRE, junto al dibujo)

```markdown
### Conexiones

| Desde (componente)       | Pin | Cable        | Hacia    | Pin              |
|--------------------------|-----|--------------|----------|------------------|
| LED ánodo (pata larga)   | +   | amarillo  | Arduino  | pin 13 (con 220Ω)|
| LED cátodo (pata corta)  | -   | negro     | Arduino  | GND              |
| Botón terminal 1         |     | verde     | Arduino  | pin 2            |
| Botón terminal 2         |     | negro     | Arduino  | GND              |
```

## Formato 3: Diagrama Mermaid (SOLO para archivos .md)

Usalo únicamente cuando escribís un archivo `.md` que se va a leer en GitHub o VS Code, porque el docente lo pidió así. En la terminal NO se renderiza, así que ahí va el ASCII. Una guía o un TP para repartir se arma con el tool `pagina` (skill `paginas`): la página no dibuja Mermaid, las conexiones van en su tabla.

```mermaid
flowchart LR
    ARD[Arduino UNO]
    LED[LED]
    R[Resistencia 220Ω]
    BTN[Botón]

    ARD -->|pin 13| R
    R -->|ánodo +| LED
    LED -->|cátodo GND| ARD
    ARD -->|pin 2| BTN
    BTN -->|GND| ARD
```

Reglas del Mermaid:
- `flowchart LR` (izquierda a derecha).
- Cada componente es un nodo con nombre claro entre corchetes.
- Cada flecha lleva el color del cable y el pin en la etiqueta `-->|...|`.
- Para ESP32, usá `ESP[ESP32]` y aclarná el voltaje 3.3V en las etiquetas.

## Advertencias que SIEMPRE hay que incluir

Cuando el circuito lo amerite, agregá una nota de seguridad:

- **LED:** siempre con resistencia en serie, o se quema: **220Ω**, que es el valor de la casa en las dos placas — los 5V del UNO y los 3.3V del ESP32. Es el que viene en los kits. Respetar polaridad (pata larga = positivo).
- **ESP32:** trabaja a **3.3V**, no 5V. Conectar componentes de 5V a sus pines puede dañarlo. Y con los LED, **3.3V no es 5V con menos brillo**: un LED azul/blanco/verde InGaN (Vf ~3,2V) colgado de un GPIO de 3.3V **no prende con ninguna resistencia** — con 220Ω le llegan 0,45 mA — porque no queda tensión, no porque el valor esté mal elegido. Los rojos y amarillos (1,8-2,0V) andan bien con los mismos 220Ω. Medí el Vf con el téster (ver skill `esp32`), y en 3.3V nunca bajes de 100Ω.
- **Sensores de 5V en ESP32:** usar divisor de tensión o módulo adaptador.
- **Relay / 220V:** advertir SIEMPRE sobre el peligro de la tensión de red.

## Resumen del flujo

1. En el chat → **dibujo ASCII + tabla de colores** + advertencias.
2. En un archivo `.md` que el docente pidió → agregá también el **Mermaid**. Una guía o un TP para repartir → tool `pagina`, con las conexiones en tabla.
3. SIEMPRE los colores de cable (positivo, GND, colores = señal): el alumno aprende el estándar real.

## Por qué así y no con un simulador o una imagen

- Todo es **texto** → viaja dentro de la respuesta de Tecnia Bot, sin instalar nada.
- El ASCII se ve en la terminal; el Mermaid en GitHub/VS Code; la tabla en todos lados.
- El alumno aprende a **cablear** (donde más se equivoca), no solo a simular.
