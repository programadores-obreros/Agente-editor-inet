// En Windows, `programa cargar` exige lo MISMO que en Linux, averiguado como Windows lo permite.
//
// POR QUÉ EXISTE ESTE ARCHIVO. El 2026-11-23 el owner instaló el build de la rama de intención
// en su notebook (Windows 10, venía con la 0.4.8 andando) y recorrió el camino nuevo como un
// docente: el bot armó el circuito, lo dibujó en el navegador, generó el programa y lo compiló.
// Cuando pidió cargarlo, contestó «sólo está habilitado en Linux». Y la carga de siempre no
// sirve de plan B: `platformio` se niega a tocar la carpeta del programa generado. Su pregunta
// fue la correcta: «si antes andaba, ¿por qué en esta versión no lo tiene?». Porque la carga
// nueva exige comprobar cómo se abrió OpenCode y esa comprobación estaba escrita sólo con
// `/proc`. No se aflojó: se escribió para Windows (`opencode/carga/procesos-windows.ts`).
//
// LO QUE SE PRUEBA ACÁ es la lógica, con la foto de procesos MEDIDA en esa notebook como dato
// de entrada. LO QUE ESTE ARCHIVO NO PRUEBA, y hay que decirlo: que PowerShell conteste de
// verdad esa foto, y que `abrir-tecnia-bot.cmd` deje la marca al correr en un Windows real.
// Eso no se puede correr en Linux: el `.cmd` se revisa acá sólo como texto. Las dos cosas se
// corrieron A MANO en la notebook del owner, en una carpeta aparte (ver el commit); adentro de
// OpenCode y con la placa, la prueba es la del owner.
//
// LA PRIMERA VERSIÓN DE ESTE ARCHIVO TENÍA HUECOS, y los encontró una revisión independiente
// mutando sobre una copia: un padre sin fecha de arranque no cortaba la cadena y nada lo
// notaba; comparar la ruta del lanzador con «termina en» en vez de «es igual» quedaba verde;
// el test del `.cmd` comprobaba que estuvieran las líneas esperadas y no que faltaran otras
// (una línea `set "REVISADO=1"` agregada al final dejaba la marca siempre, y verde). Por eso
// ahora el tramo del `.cmd` se compara ENTERO, línea por línea, y hay un caso por cada hueco.
//
// POR QUÉ LOS CASOS DE «NO PASA» IMPORTAN MÁS QUE EL DE «PASA». Esto es un control de
// seguridad: el cartel de «¿revisaste el circuito?» tiene que verlo una persona. Un test que
// sólo mostrara que la notebook del owner pasa quedaría verde también si la función devolviera
// siempre `null`. Cada rechazo de abajo es una forma concreta de abrir OpenCode sin la revisión
// previa, o con algo que aprueba el cartel solo.
//
//
// MUTACIONES. 35, corridas sobre una copia fuera del repo (reemplazo de texto + `node --test`),
// las 35 en rojo. Por grupo:
//   - el lanzador: no exigir la marca; no revisarlo; comparar la ruta con «termina en» o no
//     compararla; no mirar la imagen real, o aceptar la que termina en / empieza con `cmd`;
//     aceptar `/K`; admitir algo entre el programa y `/c`; aceptar sin comillas una ruta con
//     espacios o `&`; mirar sólo el padre directo;
//   - los ancestros: no cortar en un pid reusado; contar un padre sin fecha; ignorar un pid
//     duplicado; dejar pasar una foto que no se pudo sacar;
//   - la línea de OpenCode: dejar pasar una línea con opciones; tratar `\"` como escape en el
//     nombre del programa; no leer la línea en Windows;
//   - la foto: saltear una entrada mal formada; aceptar una ruta de otro tipo; PowerShell por
//     el PATH; usar la salida aunque terminó con error; `fotoDeWindows` siempre `null`;
//   - los mensajes: no nombrar la causa de la carpeta; no decir que falta Node; dar el consejo
//     de «Reparar» también con la marca falsificada;
//   - el `.cmd`: marcar sin mirar la revisión; no borrar la marca; no limpiar las OPENCODE_*;
//     una línea de más que marca siempre; otra que apaga la segunda capa; un `cd` después de
//     revisar; `node` a secas; `&&` por `&`; abrir con argumentos.
// UNA mutación quedó verde y sacó a la luz código muerto: un chequeo de «comillas adentro de
// la ruta» que no podía cambiar ningún resultado (esa ruta nunca es igual a la del lanzador).
// Se borró la línea en vez de inventarle un test.
// OJO: «no exigir la marca» NO pone rojo «abierto a mano, sin la marca», porque sin marca
// tampoco se saca la foto y el rechazo llega igual. La atrapa «la marca de Linux».
//
// HALLAZGO H8 (2026-12-06, 0.7.1, Windows 10 19045): ABIERTO DESDE EL ÍCONO, NO CARGABA. La foto
// de arriba (`""ruta""`) se tomó como «la medida» del acceso directo, y en esa Windows no lo es. En
// la sesión de placa se midió el padre de `opencode.exe` abierto desde el ícono del escritorio:
// `C:\Windows\system32\cmd.exe /c ""…\abrir-tecnia-bot.cmd" "`, con una comilla y un espacio de
// cola. Es el verbo de Windows para un `.cmd`, `"%1" %*`, con `%*` vacío. La función veía la ruta
// como `"…cmd" ` y decía «OpenCode no se abrió con el acceso directo»: fallaba cerrado (no había un
// OK falso), pero ningún docente podía cargar. Ningún test tenía esa línea porque nadie la había
// medido. Ahora está literal (con el usuario cambiado), junto con los rechazos de todo lo que
// podría colar un argumento entre la ruta y la última comilla.
// MUTACIONES de este tramo, corridas sobre el repo antes del commit: volver a la función vieja
// pone rojo «la línea medida desde el ícono»; aceptar cualquier cosa entre la ruta y la última
// comilla (`"[^]*"$` en vez de `"[ \t]*"$`) pone rojo «la cola del ícono con algo más».
//
// Corre con: node --test tests/carga-en-windows.test.mjs

import { test } from "node:test"
import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import os from "node:os"
import { join, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const W = await import(join(REPO, "opencode/carga/procesos-windows.ts"))
const { porQueNoSePuedeCargar, lineaDeComandoEnWindows } = await import(join(REPO, "opencode/carga/cargar-programa.ts"))
const { fotoDeWindows, sistemaReal } = await import(join(REPO, "opencode/carga/arbol.ts"))

// ── La foto MEDIDA (notebook del owner, 2026-11-23), con el usuario cambiado ──────────────
const ENTORNO = { SystemRoot: String.raw`C:\Windows` }
const CMD = String.raw`C:\Windows\System32\cmd.exe`
const LANZADOR = String.raw`C:\Users\docente\AppData\Local\TecniaBot\abrir-tecnia-bot.cmd`
const LINEA_CMD = String.raw`"C:\Windows\system32\cmd.exe" /C ""C:\Users\docente\AppData\Local\TecniaBot\abrir-tecnia-bot.cmd""`
const OPENCODE = String.raw`C:\Users\docente\scoop\apps\opencode\current\opencode.exe`
const LINEA_OPENCODE = `"${OPENCODE}"`
const PID_OPENCODE = 10680
const PID_CMD = 9240
const PID_EXPLORER = 5232

/** La foto de la notebook: explorer → cmd (el lanzador) → opencode. Cada caso cambia una cosa. */
function foto(cambios = {}) {
  const base = {
    explorer: { pid: PID_EXPLORER, ppid: 700, nombre: "explorer.exe", ruta: String.raw`C:\Windows\explorer.exe`, linea: String.raw`C:\Windows\Explorer.EXE`, creado: 1000n },
    cmd: { pid: PID_CMD, ppid: PID_EXPLORER, nombre: "cmd.exe", ruta: CMD, linea: LINEA_CMD, creado: 2000n },
    opencode: { pid: PID_OPENCODE, ppid: PID_CMD, nombre: "opencode.exe", ruta: OPENCODE, linea: LINEA_OPENCODE, creado: 3000n },
    otro: { pid: 4, ppid: 0, nombre: "System", ruta: null, linea: null, creado: null },
  }
  for (const [k, v] of Object.entries(cambios)) base[k] = v === null ? undefined : { ...base[k], ...v }
  return Object.values(base).filter(Boolean)
}

/** Una falla al sacar la foto, como la arma `leerProcesosDeWindowsConMotivo` cuando PowerShell no está. */
const FALLA_ENOENT = { etapa: "no-arranco", codigo: "ENOENT", status: null, senal: null, ms: 7, stderr: "" }

const VACIA = mkdtempSync(join(os.tmpdir(), "tecniabot-carga-windows-"))
const ctx = { directory: VACIA, agent: "tecnia-bot" }

/** El gate como corre en Windows: sin inyectar la línea de comando (sale de la foto). */
function herramientas(opciones = {}) {
  // `marca: undefined` y `procesos: null` son CASOS, no "usá el valor por defecto": por eso se
  // mira si la clave está, y no se usan valores por defecto en la firma (la primera versión de
  // este helper los usaba y el caso «sin la marca» corría, sin avisar, CON la marca).
  const marca = "marca" in opciones ? opciones.marca : W.MARCA_DEL_LANZADOR_EN_WINDOWS
  const procesos = "procesos" in opciones ? opciones.procesos : foto()
  const { carpeta = VACIA, espia, sinMarcaPor, falla = FALLA_ENOENT } = opciones
  return {
    plataforma: "win32",
    agenteQueNoPuedeCargar: () => null,
    configuracion: { cwd: () => carpeta, home: VACIA, entorno: {} },
    lanzador: { marca, pid: PID_OPENCODE, ancestros: () => null, marcaCon: () => null },
    // `procesos: null` es «la foto no se pudo sacar», con el motivo `falla`.
    procesosDeWindows: () => {
      if (espia) espia.veces++
      return procesos === null ? { ok: false, falla } : { ok: true, procesos }
    },
    rutaDelLanzadorEnWindows: LANZADOR,
    entornoDelLanzador: { ...ENTORNO, ...(sinMarcaPor ? { TECNIA_SIN_MARCA: sinMarcaPor } : {}) },
  }
}
const esLanzador = (linea, { nombre = "cmd.exe", ruta = CMD, lanzador = LANZADOR } = {}) => W.esElLanzadorInstalado({ nombre, ruta, linea }, lanzador, ENTORNO)

// ── El caso que tiene que andar ───────────────────────────────────────────────────────────

test("la notebook del owner, abierta desde el ícono y con la carpeta limpia: el gate deja seguir", async () => {
  assert.equal(await porQueNoSePuedeCargar(ctx, herramientas()), null)
})

test("con el shim de Scoop en el medio (opencode ← shim ← lanzador) también: se miran todos los ancestros, no sólo el padre", async () => {
  // Es el plan B real de abrir-tecnia-bot.cmd cuando no encuentra el binario: `scoop\shims\opencode.exe`.
  const procesos = [
    ...foto({ opencode: { ppid: 777 } }),
    { pid: 777, ppid: PID_CMD, nombre: "opencode.exe", ruta: String.raw`C:\Users\docente\scoop\shims\opencode.exe`, linea: String.raw`"C:\Users\docente\scoop\shims\opencode.exe"`, creado: 2500n },
  ]
  assert.equal(await porQueNoSePuedeCargar(ctx, herramientas({ procesos })), null)
})

// ── Las formas de abrir que NO pasan ──────────────────────────────────────────────────────

test("abierto a mano, sin la marca: no carga, manda al acceso directo y ni siquiera arranca PowerShell", async () => {
  const espia = { veces: 0 }
  const r = await porQueNoSePuedeCargar(ctx, herramientas({ marca: undefined, espia }))
  assert.equal(r?.codigo, "SIN_LANZADOR", r?.resultado)
  assert.match(r.resultado, /^NO SE CARGÓ/)
  assert.match(r.resultado, /acceso directo/)
  // En Windows no existe el comando `tecnia-bot`: no se manda a escribirlo.
  assert.doesNotMatch(r.resultado, /escribiendo `tecnia-bot`/)
  assert.equal(espia.veces, 0, "sin marca no hace falta sacar la foto de procesos")
})

test("la marca de Linux (un pid) no vale en Windows", async () => {
  assert.equal((await porQueNoSePuedeCargar(ctx, herramientas({ marca: String(PID_CMD) })))?.codigo, "SIN_LANZADOR")
  assert.equal((await porQueNoSePuedeCargar(ctx, herramientas({ marca: "" })))?.codigo, "SIN_LANZADOR")
})

test("abierto a mano con la marca escrita: sin el lanzador entre los ancestros, no carga", async () => {
  // Alguien escribió `set TECNIA_LANZADOR=lanzador-cmd` y después `opencode` en una consola.
  const procesos = foto({ cmd: { linea: String.raw`"C:\Windows\system32\cmd.exe"` } })
  assert.equal((await porQueNoSePuedeCargar(ctx, herramientas({ procesos })))?.codigo, "SIN_LANZADOR")
})

test("otro .cmd, aunque se llame igual, parecido o esté en otra carpeta: no es el lanzador instalado", async () => {
  for (const linea of [
    String.raw`"C:\Windows\system32\cmd.exe" /C ""C:\Users\docente\Desktop\abrir-tecnia-bot.cmd""`,
    String.raw`"C:\Windows\system32\cmd.exe" /C ""C:\Users\docente\AppData\Local\TecniaBot\abrir-tecnia-bot.cmd.bak""`,
    String.raw`"C:\Windows\system32\cmd.exe" /C ""C:\Users\docente\AppData\Local\TecniaBot\otro.cmd""`,
    // Termina igual que el lanzador, pero es otra carpeta: «es igual», no «termina en».
    String.raw`"C:\Windows\system32\cmd.exe" /C ""D:\x\C:\Users\docente\AppData\Local\TecniaBot\abrir-tecnia-bot.cmd""`,
    String.raw`"C:\Windows\system32\cmd.exe" /C ""C:\Otra\Users\docente\AppData\Local\TecniaBot\abrir-tecnia-bot.cmd""`,
  ]) {
    assert.equal(esLanzador(linea), false, linea)
    assert.equal((await porQueNoSePuedeCargar(ctx, herramientas({ procesos: foto({ cmd: { linea } }) })))?.codigo, "SIN_LANZADOR", linea)
  }
})

test("el lanzador con algo más en la línea (antes, en el medio o después): no pasa", async () => {
  const L = LANZADOR
  for (const linea of [
    String.raw`"C:\Windows\system32\cmd.exe" /C ""${L}" & calc"`,
    String.raw`"C:\Windows\system32\cmd.exe" /C ""${L}" --algo"`,
    String.raw`"C:\Windows\system32\cmd.exe" /C ""${L}"" & calc`,
    String.raw`"C:\Windows\system32\cmd.exe" /K ""${L}""`,
    String.raw`"C:\Windows\system32\cmd.exe" /V:ON /C ""${L}""`,
    String.raw`"C:\Windows\system32\cmd.exe" /D /C ""${L}""`,
    // Algo entre el /c y la ruta: con «termina en» estas pasaban.
    String.raw`"C:\Windows\system32\cmd.exe" /C calc & "${L}"`,
    String.raw`"C:\Windows\system32\cmd.exe" /C start "" "${L}"`,
    String.raw`"C:\Windows\system32\cmd.exe" /C call "${L}"`,
    // Algo entre el programa y el /c (encontrado por la revisión: pasaba al sacar todas las comillas).
    String.raw`C:\Windows\system32\cmd.exe -x \cmd /c ${L}`,
    String.raw`"C:\Windows\system32\cmd.exe" x /c ""${L}""`,
  ]) {
    assert.equal(esLanzador(linea), false, linea)
  }
})

test("sin comillas sólo vale si la ruta no tiene nada que cmd interprete: con «Juan Perez» o «Tom&Jerry» cmd correría otra cosa", async () => {
  const juan = String.raw`C:\Users\Juan Perez\AppData\Local\TecniaBot\abrir-tecnia-bot.cmd`
  const tom = String.raw`C:\Users\Tom&Jerry\AppData\Local\TecniaBot\abrir-tecnia-bot.cmd`
  assert.equal(esLanzador(String.raw`C:\Windows\system32\cmd.exe /c ${juan}`, { lanzador: juan }), false)
  assert.equal(esLanzador(String.raw`C:\Windows\system32\cmd.exe /c ${tom}`, { lanzador: tom }), false)
  // Con comillas, las mismas rutas SÍ son el lanzador: es como las abre el acceso directo.
  assert.equal(esLanzador(String.raw`"C:\Windows\system32\cmd.exe" /C ""${juan}""`, { lanzador: juan }), true)
  assert.equal(esLanzador(String.raw`"C:\Windows\system32\cmd.exe" /C ""${tom}""`, { lanzador: tom }), true)
  assert.equal(esLanzador(String.raw`C:\Windows\system32\cmd.exe /c "${juan}"`, { lanzador: juan }), true)
})

test("tiene que ser el cmd.exe de Windows por su ruta REAL, no por lo que diga la línea ni por el nombre", async () => {
  // Un cmd.exe de otra carpeta con la línea perfecta.
  assert.equal(esLanzador(LINEA_CMD, { ruta: String.raw`C:\Temp\cmd.exe` }), false)
  assert.equal(esLanzador(LINEA_CMD, { ruta: String.raw`C:\Windows\System32\cmdx.exe`, nombre: "cmdx.exe" }), false)
  assert.equal(esLanzador(LINEA_CMD, { ruta: String.raw`C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`, nombre: "powershell.exe" }), false)
  // Windows no entregó la ruta o la línea: no se sabe qué es, no cuenta.
  assert.equal(esLanzador(LINEA_CMD, { ruta: null }), false)
  assert.equal(esLanzador(null), false)
  // La línea puede decir cualquier cosa de sí misma; lo que vale es la imagen real.
  assert.equal(esLanzador(String.raw`"C:\Temp\cmd.exe" /C ""${LANZADOR}""`), true, "la imagen real es el cmd de Windows")
  // El cmd de 32 bits es el mismo cmd de Windows; con otra carpeta de Windows, se sigue a SystemRoot.
  assert.equal(esLanzador(LINEA_CMD, { ruta: String.raw`C:\WINDOWS\SysWOW64\cmd.exe` }), true)
  assert.equal(W.esElLanzadorInstalado({ nombre: "cmd.exe", ruta: String.raw`D:\Win\System32\cmd.exe`, linea: LINEA_CMD }, LANZADOR, { SystemRoot: String.raw`D:\Win` }), true)
  assert.equal(W.esElLanzadorInstalado({ nombre: "cmd.exe", ruta: CMD, linea: LINEA_CMD }, LANZADOR, { SystemRoot: String.raw`D:\Win` }), false)
})

test("las formas reales del lanzador sí se reconocen: la medida, la de PowerShell, mayúsculas distintas", async () => {
  assert.equal(esLanzador(LINEA_CMD), true)
  // Así lo lanza PowerShell (`& "…\abrir-tecnia-bot.cmd"`), y Windows no distingue mayúsculas.
  assert.equal(esLanzador(String.raw`C:\WINDOWS\system32\cmd.exe /c ""C:\USERS\DOCENTE\appdata\local\tecniabot\ABRIR-TECNIA-BOT.CMD""`, { ruta: String.raw`C:\WINDOWS\system32\cmd.exe` }), true)
  assert.equal(esLanzador(String.raw`cmd /c ${LANZADOR}`), true, "sin comillas y sin nada raro en la ruta")
})

// ── H8: la línea que deja el ícono del escritorio (`"%1" %*` con `%*` vacío) ──────────────

const LINEA_DEL_ICONO = String.raw`C:\Windows\system32\cmd.exe /c ""C:\Users\docente\AppData\Local\TecniaBot\abrir-tecnia-bot.cmd" "`

test("la línea medida desde el ícono (H8): es el lanzador, y el gate deja seguir", async () => {
  assert.equal(esLanzador(LINEA_DEL_ICONO), true)
  assert.equal(await porQueNoSePuedeCargar(ctx, herramientas({ procesos: foto({ cmd: { linea: LINEA_DEL_ICONO } }) })), null)
})

test("la cola del ícono con tab o con varios blancos entre las comillas: también es el lanzador", () => {
  const L = LANZADOR
  for (const linea of [
    String.raw`C:\Windows\system32\cmd.exe /c ""${L}"` + "\t" + `"`,
    String.raw`C:\Windows\system32\cmd.exe /c ""${L}"   "`,
    String.raw`C:\Windows\system32\cmd.exe /c ""${L}" ` + "\t " + `"`,
    String.raw`"C:\Windows\system32\cmd.exe" /C ""${L}" "`,
    // Blancos al final de la línea no son un argumento, como en las otras formas.
    String.raw`C:\Windows\system32\cmd.exe /c ""${L}" "  `,
  ]) {
    assert.equal(esLanzador(linea), true, linea)
  }
})

test("la cola del ícono con algo más: cualquier cosa que no sea un blanco entre la ruta y la última comilla, o después, no pasa", () => {
  const L = LANZADOR
  const P = String.raw`C:\Windows\system32\cmd.exe /c `
  for (const cola of [
    // Un argumento adentro de las comillas de afuera.
    String.raw`""${L}" x"`,
    String.raw`""${L}" /k"`,
    String.raw`""${L}"x"`,
    String.raw`""${L}" & calc"`,
    String.raw`""${L}" ^& calc"`,
    String.raw`""${L}" ""`,
    String.raw`""${L}" "" "`,
    String.raw`""${L}"""`,
    String.raw`""${L}" " "`,
    // Algo después de la última comilla.
    String.raw`""${L}" "x`,
    String.raw`""${L}" " x`,
    String.raw`""${L}" "& calc`,
    // Otras formas con comillas sueltas.
    String.raw`""${L}" `,
    String.raw`""${L} "`,
    String.raw`"${L}" "`,
    String.raw`"""${L}" "`,
    String.raw`""${L}"` + "\n" + `"`,
    String.raw`""${L}"` + "\r" + `"`,
  ]) {
    assert.equal(esLanzador(P + cola), false, cola)
  }
})

test("pid reusado: un 'padre' que arrancó después que su hijo no es su padre", async () => {
  // El lanzador verdadero murió y su pid le tocó a otro cmd que corre el lanzador para OTRA ventana.
  const procesos = foto({ cmd: { creado: 9000n } })
  assert.deepEqual(W.ancestrosEnWindows(PID_OPENCODE, procesos), [])
  assert.equal((await porQueNoSePuedeCargar(ctx, herramientas({ procesos })))?.codigo, "SIN_LANZADOR")
})

test("un 'padre' del que no se sabe cuándo arrancó tampoco cuenta: sin la fecha no se lo distingue de un pid reusado", async () => {
  const procesos = foto({ cmd: { creado: null } })
  assert.deepEqual(W.ancestrosEnWindows(PID_OPENCODE, procesos), [])
  assert.equal((await porQueNoSePuedeCargar(ctx, herramientas({ procesos })))?.codigo, "SIN_LANZADOR")
})

test("la cadena de ancestros: en orden, se corta donde el padre no está, y no se queda girando en un ciclo", async () => {
  assert.deepEqual(W.ancestrosEnWindows(PID_OPENCODE, foto()).map((p) => p.pid), [PID_CMD, PID_EXPLORER])
  assert.deepEqual(W.ancestrosEnWindows(PID_OPENCODE, foto({ explorer: null })).map((p) => p.pid), [PID_CMD])
  // Un ciclo no puede pasar con fechas coherentes; con fechas iguales sí se podría armar uno.
  const ciclo = [
    { pid: 1, ppid: 2, nombre: "a.exe", ruta: "a", linea: "a", creado: 5n },
    { pid: 2, ppid: 1, nombre: "b.exe", ruta: "b", linea: "b", creado: 5n },
  ]
  assert.deepEqual(W.ancestrosEnWindows(1, ciclo).map((p) => p.pid), [2])
})

test("la foto no trae este proceso, no dice cuándo arrancó o repite un pid: no se pudo comprobar, no carga", async () => {
  for (const procesos of [foto({ opencode: null }), foto({ opencode: { creado: null } }), [...foto(), ...foto().slice(0, 1)]]) {
    const r = await porQueNoSePuedeCargar(ctx, herramientas({ procesos }))
    assert.equal(r?.codigo, "SIN_LANZADOR")
    assert.match(r.resultado, /no pude comprobar cómo se abrió OpenCode/)
    assert.equal(r.lecturaDeProcesos, undefined, "la foto se leyó bien: no hay falla de lectura que contar")
  }
})

// ── La foto que no se pudo LEER (H5, prueba en placa del 2026-12-06) ─────────────────────
//
// POR QUÉ. En Windows 10, en la misma sesión de OpenCode, la primera carga anduvo y unos 20
// minutos después dos intentos dieron «no pude comprobar cómo se abrió OpenCode» en 7 ms: el
// PowerShell que saca la foto falló al instante y `leerProcesosDeWindows` devolvía `null` sin
// decir por qué. Dos huecos: no se podía diagnosticar (corrida por fuera, la consulta tardaba
// 379 ms y daba bien), y el texto mandaba al docente a «abrir desde el acceso directo», que es
// de donde lo había abierto. Estos casos piden: el motivo en el rechazo, un texto que diga lo
// que pasó, ningún OK, y que los otros rechazos (marca, ancestro, lanzador) no cambien. Los
// de la lectura misma (`leerProcesosDeWindowsConMotivo`) están más abajo, en «Leer la foto».
// MUTACIONES del H5: 27, sobre una copia fuera del repo, las 27 en rojo — sacar la rama nueva,
// no mirar la marca, no pasar el motivo (al texto o al resultado), convertir la falla en una
// foto vacía, no tomar el código / la señal / el tiempo / el error, aceptar salida con error o
// respuesta ilegible, no tapar cada dato personal, no recortar stderr, y cada pieza del texto.

test("H5: la foto no se pudo leer (ENOENT o EPERM): no carga, dice que no pudo LEER la lista y por qué, y no manda al acceso directo", async () => {
  for (const falla of [FALLA_ENOENT, { etapa: "no-arranco", codigo: "EPERM", status: null, senal: null, ms: 3, stderr: "" }]) {
    const r = await porQueNoSePuedeCargar(ctx, herramientas({ procesos: null, falla }))
    assert.equal(r?.ok, false)
    assert.equal(r.codigo, "PROCESOS_ILEGIBLES")
    assert.match(r.resultado, /^NO SE CARGÓ — No pude leer la lista de procesos de Windows \(motivo: PowerShell no arrancó o lo cortaron, /)
    assert.ok(r.resultado.includes(falla.codigo), `el código ${falla.codigo} está en el texto`)
    assert.ok(r.resultado.includes(`a los ${falla.ms} ms`), "cuánto tardó está en el texto")
    assert.match(r.resultado, /así que no puedo comprobar cómo se abrió Tecnia Bot\. No cargué nada\. Probá de nuevo; si se repite, cerrá Tecnia Bot y abrilo desde el ícono\./)
    assert.doesNotMatch(r.resultado, /acceso directo/, "no repite la instrucción falsa del H5")
    // El motivo viaja entero en el resultado de la tool, para diagnosticar después.
    assert.deepEqual(r.lecturaDeProcesos, falla)
  }
})

test("H5: con la foto ilegible, la marca falsa o ausente se rechaza como antes, y la configuración de la carpeta sigue mandando", async () => {
  // Marca con otro valor: el rechazo es por la marca, no por la foto (aunque la foto falle).
  const otra = await porQueNoSePuedeCargar(ctx, herramientas({ marca: "1", procesos: null }))
  assert.equal(otra?.codigo, "SIN_LANZADOR")
  assert.match(otra.resultado, /OpenCode no se abrió con el acceso directo de Tecnia Bot, o la revisión de la carpeta no dio limpio/)
  assert.equal(otra.lecturaDeProcesos, undefined)
  // Sin marca: ni siquiera se saca la foto.
  const espia = { veces: 0 }
  const sin = await porQueNoSePuedeCargar(ctx, herramientas({ marca: undefined, procesos: null, espia }))
  assert.equal(sin?.codigo, "SIN_LANZADOR")
  assert.equal(espia.veces, 0)
  // Una configuración en la carpeta que podría aprobar sola: ese texto tiene prioridad, igual que antes.
  const carpeta = mkdtempSync(join(os.tmpdir(), "tecniabot-carga-windows-h5-"))
  writeFileSync(join(carpeta, "opencode.json"), "{}")
  assert.equal((await porQueNoSePuedeCargar({ directory: carpeta, agent: "tecnia-bot" }, herramientas({ procesos: null, carpeta })))?.codigo, "CONFIGURACION_DE_PROYECTO")
})

// ── La línea de comando de OpenCode ───────────────────────────────────────────────────────

test("desde el lanzador pero con CUALQUIER cosa después del programa: no carga. En Windows la línea no se interpreta", async () => {
  for (const cola of [
    " --port 4096",
    " --hostname=0.0.0.0",
    " --dangerously-skip-permissions",
    " run hola",
    " serve",
    // En Linux estas dos se admiten; acá no, porque el lanzador nunca las pasa.
    " --agent tecnia-bot",
    " --continue",
    // El escondite que encontró la revisión: según quién parta la línea, `--port` es un
    // argumento aparte o es parte del valor de `--prompt`. No se adivina: se rechaza.
    String.raw` --prompt "a"" --port=4096"`,
    String.raw` "--po"rt=1`,
    ' ""',
    " x",
  ]) {
    const r = await porQueNoSePuedeCargar(ctx, herramientas({ procesos: foto({ opencode: { linea: LINEA_OPENCODE + cola } }) }))
    assert.equal(r?.codigo, "LINEA_CON_OPCIONES", `${cola} → ${r?.codigo}: ${r?.resultado}`)
    assert.match(r.resultado, /^NO SE CARGÓ/)
  }
})

test("el programa solo, con o sin comillas y con espacios alrededor, es lo único que pasa", async () => {
  assert.equal(W.soloElPrograma(LINEA_OPENCODE), OPENCODE)
  assert.equal(W.soloElPrograma(`  ${LINEA_OPENCODE} \t `), OPENCODE)
  assert.equal(W.soloElPrograma("opencode"), "opencode")
  assert.equal(W.soloElPrograma(String.raw`"C:\con espacio\opencode.exe"`), String.raw`C:\con espacio\opencode.exe`)
  // Sin comillas, un espacio corta el programa: lo que sigue es "algo más".
  assert.equal(W.soloElPrograma(String.raw`C:\con espacio\opencode.exe`), null)
  // Una barra antes de la comilla que cierra NO la escapa en el nombre del programa: `--port`
  // queda afuera, a la vista. (Tratándola como escape, quedaría escondido adentro del nombre.)
  assert.equal(W.soloElPrograma(String.raw`"C:\x\" --port 1`), null)
  assert.deepEqual(W.programaYResto(String.raw`"C:\x\" --port 1`), { programa: String.raw`C:\x` + "\\", resto: " --port 1" })
  assert.equal(W.soloElPrograma(""), null)
  assert.equal(W.soloElPrograma("   "), null)
  assert.equal(W.soloElPrograma('""'), null)
})

test("Windows no entrega la línea de este proceso: no se pudo comprobar, no carga", async () => {
  const r = await porQueNoSePuedeCargar(ctx, herramientas({ procesos: foto({ opencode: { linea: null } }) }))
  assert.equal(r?.codigo, "LINEA_DE_COMANDO_ILEGIBLE", r?.resultado)
  assert.equal(lineaDeComandoEnWindows(null, 1).ok, false)
  assert.equal(lineaDeComandoEnWindows(foto({ opencode: { linea: "   " } }), PID_OPENCODE).ok, false)
  assert.deepEqual(lineaDeComandoEnWindows(foto(), PID_OPENCODE), { ok: true, argv: [OPENCODE] })
})

// ── La carpeta, y por qué no hay marca ────────────────────────────────────────────────────

test("carpeta con configuración de OpenCode: sin la marca nombra la causa, en vez de mandar a abrir de nuevo desde el ícono", async () => {
  const sucia = mkdtempSync(join(os.tmpdir(), "tecniabot-carga-windows-sucia-"))
  writeFileSync(join(sucia, "opencode.json"), "{}")
  const r = await porQueNoSePuedeCargar({ directory: sucia, agent: "tecnia-bot" }, herramientas({ marca: undefined, carpeta: sucia, sinMarcaPor: "carpeta" }))
  assert.equal(r?.codigo, "CONFIGURACION_DE_PROYECTO", r?.resultado)
  assert.match(r.resultado, /opencode\.json/)
  // Segunda capa: aunque la marca y el lanzador estén bien, esa carpeta no carga.
  const r2 = await porQueNoSePuedeCargar({ directory: sucia, agent: "tecnia-bot" }, herramientas({ carpeta: sucia }))
  assert.equal(r2?.codigo, "CONFIGURACION_DE_PROYECTO", r2?.resultado)
})

test("el lanzador no pudo revisar porque falta Node o falta el archivo: se dice ESO, y se manda a Reparar, no a abrir de nuevo", async () => {
  for (const [motivo, palabra] of [["sin-node", /Node/], ["sin-revision", /archivo/]]) {
    const r = await porQueNoSePuedeCargar(ctx, herramientas({ marca: undefined, sinMarcaPor: motivo }))
    assert.equal(r?.codigo, "SIN_LANZADOR", r?.resultado)
    assert.match(r.resultado, /^NO SE CARGÓ/)
    assert.match(r.resultado, palabra, r.resultado)
    assert.match(r.resultado, /Reparar Tecnia Bot/, r.resultado)
    assert.doesNotMatch(r.resultado, /abrí Tecnia Bot desde su acceso directo/, `lo abrió desde ahí:\n${r.resultado}`)
  }
})

test("TECNIA_SIN_MARCA es sólo un texto: no habilita nada, y un valor que no se conoce se ignora", async () => {
  // Con la marca falsificada y sin lanzador, decir «sin-node» no cambia el veredicto ni el consejo.
  const sinLanzador = foto({ cmd: { linea: String.raw`"C:\Windows\system32\cmd.exe"` } })
  const r = await porQueNoSePuedeCargar(ctx, herramientas({ procesos: sinLanzador, sinMarcaPor: "sin-node" }))
  assert.equal(r?.codigo, "SIN_LANZADOR")
  assert.match(r.resultado, /acceso directo/)
  assert.equal(W.consejoSegunElLanzador("cualquier cosa"), null)
  assert.equal(W.consejoSegunElLanzador(undefined), null)
  assert.equal(W.consejoSegunElLanzador("carpeta"), null)
  const r2 = await porQueNoSePuedeCargar(ctx, herramientas({ marca: undefined, sinMarcaPor: "permitido" }))
  assert.equal(r2?.codigo, "SIN_LANZADOR")
  assert.match(r2.resultado, /acceso directo/)
})

// ── Leer la foto ──────────────────────────────────────────────────────────────────────────

const JSON_BUENO = JSON.stringify([
  { pid: "10680", ppid: "9240", nombre: "opencode.exe", ruta: OPENCODE, linea: LINEA_OPENCODE, creado: "134084927400000000" },
  { pid: "4", ppid: "0", nombre: "System", ruta: null, linea: null, creado: null },
])

test("interpretar la foto: la fecha no pierde precisión, el BOM no molesta", async () => {
  const r = W.interpretarProcesos("\uFEFF" + JSON_BUENO)
  assert.equal(r.length, 2)
  assert.deepEqual(r[0], { pid: 10680, ppid: 9240, nombre: "opencode.exe", ruta: OPENCODE, linea: LINEA_OPENCODE, creado: 134084927400000000n })
  assert.deepEqual(r[1], { pid: 4, ppid: 0, nombre: "System", ruta: null, linea: null, creado: null })
})

test("una foto con una entrada mal formada no se usa a medias: es como no tener foto", async () => {
  const buena = JSON.parse(JSON_BUENO)
  for (const mala of [{ ...buena[0], pid: "-1" }, { ...buena[0], pid: 10680 }, { ...buena[0], ppid: "abc" }, { ...buena[0], nombre: 7 }, { ...buena[0], linea: 5 }, { ...buena[0], ruta: 5 }, { ...buena[0], creado: "ayer" }, null, "texto"]) {
    assert.equal(W.interpretarProcesos(JSON.stringify([buena[1], mala])), null, JSON.stringify(mala))
  }
  for (const texto of ["", "no es json", "{}", "[]", '{"pid":"1"}']) assert.equal(W.interpretarProcesos(texto), null, texto)
})

test("la consulta: PowerShell por su ruta entera, no por el PATH, y lo que no salió bien es `null`", async () => {
  const llamadas = []
  const correr = (ejecutable, args) => {
    llamadas.push({ ejecutable, args })
    return { status: 0, stdout: JSON_BUENO }
  }
  const r = await W.leerProcesosDeWindows(correr, { SystemRoot: String.raw`D:\Win` })
  assert.equal(r.length, 2)
  assert.equal(llamadas[0].ejecutable, String.raw`D:\Win\System32\WindowsPowerShell\v1.0\powershell.exe`)
  // Lo que se le manda es la consulta, entera, codificada como la espera `-EncodedCommand`.
  const i = llamadas[0].args.indexOf("-EncodedCommand")
  assert.ok(i >= 0)
  assert.equal(Buffer.from(llamadas[0].args[i + 1], "base64").toString("utf16le"), W.CONSULTA_DE_PROCESOS)
  assert.ok(llamadas[0].args.includes("-NoProfile") && llamadas[0].args.includes("-NonInteractive"))
  // Sin SystemRoot, o con uno que no es una ruta: la carpeta de Windows de siempre, nunca un nombre suelto.
  assert.equal(W.rutaDePowerShell({}), String.raw`C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`)
  assert.equal(W.rutaDePowerShell({ SystemRoot: "relativa" }), String.raw`C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`)

  assert.equal(await W.leerProcesosDeWindows(() => ({ status: 1, stdout: JSON_BUENO }), {}), null, "salió con error")
  assert.equal(await W.leerProcesosDeWindows(() => ({ status: null, stdout: JSON_BUENO }), {}), null, "lo cortó el tiempo")
  assert.equal(await W.leerProcesosDeWindows(() => ({ status: 0, stdout: "basura" }), {}), null, "contestó otra cosa")
  assert.equal(
    await W.leerProcesosDeWindows(() => {
      throw new Error("no arrancó")
    }, {}),
    null,
    "no arrancó",
  )
})

test("H5: la lectura con motivo — ENOENT, EPERM, tiempo agotado, código de salida, respuesta ilegible — nunca da una foto", async () => {
  let t = 0
  const reloj = () => (t += 5)
  const casos = [
    [{ status: null, stdout: "", error: { code: "ENOENT" } }, { etapa: "no-arranco", codigo: "ENOENT", status: null, senal: null }],
    [{ status: null, stdout: "", error: { code: "EPERM" } }, { etapa: "no-arranco", codigo: "EPERM", status: null, senal: null }],
    [{ status: null, stdout: JSON_BUENO, signal: "SIGTERM", error: { code: "ETIMEDOUT" } }, { etapa: "no-arranco", codigo: "ETIMEDOUT", status: null, senal: "SIGTERM" }],
    [
      { status: 1, stdout: JSON_BUENO, stderr: "Get-CimInstance : Access denied\r\nAt line:4 char:9\r\n+ tercera\r\n+ cuarta" },
      { etapa: "salio-con-error", codigo: null, status: 1, senal: null, stderr: "Get-CimInstance : Access denied | At line:4 char:9 | + tercera" },
    ],
    [{ status: null, stdout: JSON_BUENO, signal: "SIGKILL" }, { etapa: "salio-con-error", codigo: null, status: null, senal: "SIGKILL" }],
    [{ status: null, stdout: JSON_BUENO }, { etapa: "no-arranco", codigo: null, status: null, senal: null }],
    [{ status: 0, stdout: "basura" }, { etapa: "respuesta-ilegible", codigo: null, status: 0, senal: null }],
  ]
  for (const [respuesta, esperado] of casos) {
    t = 0
    const l = await W.leerProcesosDeWindowsConMotivo(() => respuesta, {}, reloj)
    assert.equal(l.ok, false, JSON.stringify(respuesta))
    assert.equal(l.procesos, undefined)
    assert.deepEqual(l.falla, { stderr: "", ms: 5, ...esperado }, JSON.stringify(respuesta))
  }
  // Si `correr` mismo tira (spawn que no arranca), también: con el código si lo hay, y sin el mensaje (trae rutas).
  t = 0
  const tira = await W.leerProcesosDeWindowsConMotivo(() => {
    throw Object.assign(new Error(String.raw`spawn C:\Users\Juan Perez\algo EAGAIN`), { code: "EAGAIN" })
  }, {}, reloj)
  assert.deepEqual(tira, { ok: false, falla: { etapa: "no-arranco", codigo: "EAGAIN", status: null, senal: null, ms: 5, stderr: "" } })
  // Un `code` que no tiene forma de código no se repite.
  assert.equal((await W.leerProcesosDeWindowsConMotivo(() => ({ status: null, stdout: "", error: { code: String.raw`C:\Users\Juan` } }), {}, reloj)).falla.codigo, null)
  // Y la que sale bien sale bien.
  assert.equal((await W.leerProcesosDeWindowsConMotivo(() => ({ status: 0, stdout: JSON_BUENO }), {}, reloj)).procesos.length, 2)
})

test("H5: el motivo no lleva datos personales — ni el usuario, ni la carpeta personal, ni el nombre de la compu", async () => {
  const entorno = { USERNAME: "jperez", USERPROFILE: String.raw`C:\Users\jperez`, COMPUTERNAME: "AULA-07" }
  const stderr = String.raw`No se encuentra C:\Users\jperez\AppData\x.ps1 en AULA-07 (usuario AULA-07\jperez); también D:\Users\OtraPersona\y y /home/alguien/z`
  const r = W.recortarStderr(stderr, entorno, "/home/nadie")
  for (const dato of ["jperez", "AULA-07", "OtraPersona", "alguien"]) assert.ok(!r.includes(dato), `${dato} quedó en «${r}»`)
  assert.ok(r.includes("<carpeta-personal>") && r.includes("<pc>"), r)
  // Recortado: tres líneas como mucho, cada una de 160 caracteres como mucho.
  assert.equal(W.recortarStderr(["a".repeat(500), "b", "c", "d"].join("\n"), {}, "/home/nadie"), `${"a".repeat(160)}… | b | c`)
  // Y la lectura lo aplica: el stderr que llega al motivo ya viene tapado.
  const l = await W.leerProcesosDeWindowsConMotivo(() => ({ status: 1, stdout: "", stderr }), entorno, () => 0)
  assert.ok(!l.falla.stderr.includes("jperez"), l.falla.stderr)
})

test("H5: el texto del motivo nombra el código, la salida, la señal, el tiempo y lo que dijo PowerShell", async () => {
  assert.equal(W.describirFallaDeProcesos(FALLA_ENOENT), "PowerShell no arrancó o lo cortaron, ENOENT, a los 7 ms")
  assert.equal(
    W.describirFallaDeProcesos({ etapa: "salio-con-error", codigo: null, status: 1, senal: null, ms: 350, stderr: "Access denied" }),
    "PowerShell terminó con error, código de salida 1, a los 350 ms; dijo: «Access denied»",
  )
  assert.equal(
    W.describirFallaDeProcesos({ etapa: "no-arranco", codigo: "ETIMEDOUT", status: null, senal: "SIGTERM", ms: 20000, stderr: "" }),
    "PowerShell no arrancó o lo cortaron, ETIMEDOUT, señal SIGTERM, a los 20000 ms",
  )
  assert.equal(W.describirFallaDeProcesos({ etapa: "respuesta-ilegible", codigo: null, status: 0, senal: null, ms: 400, stderr: "" }), "PowerShell contestó algo que no es la lista de procesos, a los 400 ms")
})

test("la consulta pide lo que se usa: pid, padre, nombre, ruta real, línea y fecha como texto", async () => {
  for (const pedazo of ["Win32_Process", "ProcessId", "ParentProcessId", "ExecutablePath", "CommandLine", "ToFileTimeUtc", "ConvertTo-Json", "UTF8"]) assert.ok(W.CONSULTA_DE_PROCESOS.includes(pedazo), pedazo)
})

test("dónde está el lanzador: en LOCALAPPDATA si es una ruta, si no en el perfil", async () => {
  assert.equal(W.rutaDelLanzadorEnWindows({ LOCALAPPDATA: String.raw`C:\Users\docente\AppData\Local` }, "x"), LANZADOR)
  assert.equal(W.rutaDelLanzadorEnWindows({}, String.raw`C:\Users\docente`), LANZADOR)
  assert.equal(W.rutaDelLanzadorEnWindows({ LOCALAPPDATA: "relativa" }, String.raw`C:\Users\docente`), LANZADOR)
})

test("cancelar una carga en Windows: la foto sale de la misma consulta, y si no se puede sacar es `null`", async () => {
  // Con «siempre null» (como era antes: se pedía con `ps`) una carga cancelada no se confirmaba nunca.
  assert.deepEqual(
    (await fotoDeWindows(() => foto())).map((p) => [p.pid, p.ppid, p.zombi]),
    foto().map((p) => [p.pid, p.ppid, false]),
  )
  assert.equal(await fotoDeWindows(() => null), null)
  // En esta máquina (Linux) no hay PowerShell de Windows: es el caso real de «no se pudo».
  if (process.platform !== "win32") assert.equal(await sistemaReal("win32").foto(), null)
})

// ── El lanzador, como texto ───────────────────────────────────────────────────────────────

test("el .cmd: el tramo de la revisión previa es EXACTAMENTE éste, línea por línea", async () => {
  const cmd = readFileSync(join(REPO, "installer/abrir-tecnia-bot.cmd"), "latin1")
  const desde = cmd.indexOf("rem -- LA REVISION PREVIA A LA CARGA A LA PLACA")
  const hasta = cmd.indexOf("echo   Abriendo...")
  assert.ok(desde > 0 && hasta > desde, "no encontré el tramo de la revisión previa antes de abrir")
  const tramo = cmd
    .slice(desde, hasta)
    .split("\r\n")
    .filter((l) => l !== "" && !/^rem\b/i.test(l))

  // Se compara ENTERO. La primera versión de este test buscaba las líneas esperadas y su orden;
  // una línea de más (`set "REVISADO=1"` al final, un `cd`, un `set OPENCODE_PERMISSION=…`)
  // quedaba verde y dejaba la marca siempre. Cada línea tiene su porqué:
  const esperado = [
    // 1. Nada heredado vale: ni la marca, ni el motivo, ni variables de OpenCode.
    String.raw`set "TECNIA_LANZADOR="`,
    String.raw`set "TECNIA_SIN_MARCA="`,
    String.raw`for /f "tokens=1 delims==" %%V in ('set OPENCODE_ 2^>nul') do if /i not "%%V"=="OPENCODE_DISABLE_CLAUDE_CODE" set "%%V="`,
    String.raw`set "OPENCODE_DISABLE_PROJECT_CONFIG=1"`,
    // 2. La revisión es la del producto instalado; Node, por su ruta y nunca por su nombre a secas.
    String.raw`set "REVISION=%OCCFG%\carga\revisar-lanzamiento.ts"`,
    String.raw`set "NODO="`,
    String.raw`if exist "%USERPROFILE%\scoop\apps\nodejs-lts\current\node.exe" set "NODO=%USERPROFILE%\scoop\apps\nodejs-lts\current\node.exe"`,
    String.raw`if not defined NODO for %%I in (node.exe) do set "NODO=%%~$PATH:I"`,
    String.raw`set "REVISADO="`,
    String.raw`set "NODE_NO_WARNINGS=1"`,
    String.raw`if defined NODO if exist "%REVISION%" "%NODO%" "%REVISION%" >nul 2>nul && set "REVISADO=1"`,
    String.raw`set "NODE_NO_WARNINGS="`,
    // 3. La marca, sólo si la revisión corrió y dio limpio. Si no, el motivo (el más grave gana).
    `if defined REVISADO set "TECNIA_LANZADOR=${W.MARCA_DEL_LANZADOR_EN_WINDOWS}"`,
    String.raw`if not defined REVISADO set "TECNIA_SIN_MARCA=carpeta"`,
    String.raw`if not exist "%REVISION%" set "TECNIA_SIN_MARCA=sin-revision"`,
    String.raw`if not defined NODO set "TECNIA_SIN_MARCA=sin-node"`,
    String.raw`if "%TECNIA_SIN_MARCA%"=="carpeta" echo   Aviso: en esta carpeta la carga a la placa queda deshabilitada. El resto funciona.`,
    String.raw`if "%TECNIA_SIN_MARCA%"=="sin-revision" echo   Aviso: falta un archivo de Tecnia Bot y la carga a la placa queda deshabilitada. Abri "Reparar Tecnia Bot" en el menu inicio.`,
    String.raw`if "%TECNIA_SIN_MARCA%"=="sin-node" echo   Aviso: no se encontro Node y la carga a la placa queda deshabilitada. Abri "Reparar Tecnia Bot" en el menu inicio.`,
  ]
  assert.deepEqual(tramo, esperado)
  // Los motivos que escribe el lanzador son los que la tool sabe leer.
  assert.ok(W.consejoSegunElLanzador("sin-node") && W.consejoSegunElLanzador("sin-revision"))
  // Está DESPUÉS de entrar a la carpeta de proyectos (la revisión mira la carpeta actual)…
  assert.ok(cmd.indexOf(":enproyectos") < desde)
  // …y de ahí a abrir no hay nada más que el cartel: ni otro `set`, ni un `cd`, ni un salto.
  const final = cmd.slice(hasta).split("\r\n")
  assert.deepEqual(final.slice(0, 3), ["echo   Abriendo... (cuando cargue, elegi el agente 'tecnia-bot' con Tab si no aparece solo)", "echo.", '"%OC%"'])
})
