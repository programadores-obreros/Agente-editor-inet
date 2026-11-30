// ============================================================================
// El semáforo de la cuenta de Tecnia Lab (opencode/plugins/logo/cuenta-semaforo.ts).
//
// Qué custodia. El cuadradito que se ve al lado del cuadro de escritura dice de
// un vistazo si el bot está vinculado. Un verde de más es un OK falso a la vista
// del docente todo el tiempo, así que acá se prueba sobre todo cuándo NO es verde:
//
//   - sin respuesta de la plataforma, nunca (un archivo en disco no prueba nada);
//   - con cualquier respuesta que no sea «ok», nunca;
//   - con una respuesta vieja, tampoco;
//   - con una respuesta que llegó para OTRA sesión (el docente cerró o vinculó
//     mientras se esperaba), tampoco.
//
// Y lo que no se muestra: el correo nunca, el nombre no en modo aula, el token
// en ningún lado.
//
// Se prueba la lógica de verdad, con reloj y plataforma de mentira. Lo que este
// archivo NO prueba: cómo se dibuja. Eso se miró corriendo OpenCode 1.18.18 en
// Linux con una plataforma falsa (inicio y charla, los tres colores, el cambio
// solo al escribir y borrar el archivo de sesión). En Windows no se vio.
//
// Verificado por mutación sobre una copia fuera del repo; al lado de cada caso
// va qué mutación lo pone rojo.
// ============================================================================
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..")
const S = await import(join(REPO, "opencode/plugins/logo/cuenta-semaforo.ts"))
const { direccionSegura } = await import(join(REPO, "opencode/plataforma/cuenta.ts"))
const { direccionesDe } = await import(join(REPO, "opencode/tool/cuenta.ts"))

const CORREO = "maria.gomez@escuela.edu.ar"
const OK = { estado: "ok", cuenta: { nombre: "María Gómez", email: CORREO } }
const T0 = 1_800_000_000_000

const decidir = (cambios = {}) =>
  S.decidirSemaforo({ haySesion: true, confirmacion: { respuesta: OK, cuando: T0 }, ahora: T0 + 1000, modoAula: false, ...cambios })

// ── La decisión ─────────────────────────────────────────────────────────────

test("1. los tres estados: gris sin sesión, amarillo sin confirmar, verde con la plataforma", () => {
  assert.deepEqual(decidir({ haySesion: false, confirmacion: null }), { color: "gris", texto: "sin cuenta" })
  assert.deepEqual(decidir({ confirmacion: null }), { color: "amarillo", texto: "cuenta sin comprobar" })
  assert.deepEqual(decidir(), { color: "verde", texto: "Tecnia Lab: María Gómez" })
})

// Mutación: en `decidirSemaforo`, sacar el `!confirmaAhora(...)` → rojo.
test("2. nunca verde sin confirmación: el archivo solo no alcanza", () => {
  assert.equal(decidir({ confirmacion: null }).color, "amarillo")
  // Ni con algo que parece una confirmación y no lo es.
  for (const confirmacion of [undefined, {}, { respuesta: null, cuando: T0 }, { respuesta: "ok", cuando: T0 }, { respuesta: OK }]) {
    assert.equal(decidir({ confirmacion }).color, "amarillo", JSON.stringify(confirmacion))
  }
})

// Mutación: `confirmacion.respuesta.estado !== "ok"` → `=== "sin-sesion"` → rojo.
test("3. un error cualquiera no da verde", () => {
  const fallas = [
    { estado: "sin-conexion", detalle: "no se pudo conectar" },
    { estado: "sesion-invalida" },
    { estado: "demasiados-pedidos" },
    { estado: "respuesta-invalida", detalle: "x" },
    { estado: "error", http: 500, detalle: "HTTP 500" },
    { estado: "no-pude-preguntar" },
    { estado: "OK", cuenta: OK.cuenta },
    // Dice «ok» pero no trae de quién es: no es la respuesta del contrato.
    { estado: "ok" },
    { estado: "ok", cuenta: "María" },
    { cuenta: OK.cuenta },
  ]
  for (const respuesta of fallas) {
    const s = decidir({ confirmacion: { respuesta, cuando: T0 } })
    assert.deepEqual(s, { color: "amarillo", texto: "cuenta sin comprobar" }, JSON.stringify(respuesta))
  }
})

// Mutación: `edad <= VIGENCIA_MS` → `true`; y `edad >= 0` → `true`.
test("4. una confirmación vencida deja de ser verde", () => {
  assert.equal(decidir({ ahora: T0 + S.VIGENCIA_MS }).color, "verde")
  assert.equal(decidir({ ahora: T0 + S.VIGENCIA_MS + 1 }).color, "amarillo")
  assert.equal(decidir({ ahora: T0 + 24 * 3600_000 }).color, "amarillo")
  // El reloj de la compu se fue para atrás: no se sabe de cuándo es la respuesta.
  assert.equal(decidir({ ahora: T0 - 1 }).color, "amarillo")
  // Sin reloj, o sin fecha de la respuesta, tampoco.
  assert.equal(decidir({ ahora: Number.NaN }).color, "amarillo")
  assert.equal(decidir({ confirmacion: { respuesta: OK, cuando: Number.NaN } }).color, "amarillo")
  assert.equal(decidir({ confirmacion: { respuesta: OK, cuando: "ayer" } }).color, "amarillo")
  // La vigencia alcanza para que una repregunta perdida no apague el verde, y no más que eso.
  assert.ok(S.VIGENCIA_MS > S.REPREGUNTA_MS, "el verde se apagaría antes de volver a preguntar")
  assert.ok(S.VIGENCIA_MS <= 15 * 60_000, "una confirmación de hace más de un cuarto de hora no es «de recién»")
})

// Mutación: `e.modoAula ? "" : nombre...` → siempre el nombre.
test("5. en modo aula el verde no trae el nombre", () => {
  const s = decidir({ modoAula: true })
  assert.deepEqual(s, { color: "verde", texto: "Tecnia Lab: vinculada" })
  assert.doesNotMatch(s.texto, /Mar|G.mez/)
})

// Mutación: sacar el `crudo.includes("@")` de `nombreParaMostrar`; usar `cuenta.email` como nombre.
test("6. el correo no aparece nunca, ni entero ni en parte", () => {
  const sinCorreo = (s, donde) => {
    assert.doesNotMatch(s.texto, /@|escuela|edu\.ar|maria\.gomez/i, `${donde}: «${s.texto}»`)
  }
  for (const modoAula of [false, true]) {
    for (const nombre of ["María Gómez", "", "   ", CORREO, `María <${CORREO}>`, undefined, null, 7, { email: CORREO }]) {
      const respuesta = { estado: "ok", cuenta: { nombre, email: CORREO } }
      const s = decidir({ modoAula, confirmacion: { respuesta, cuando: T0 } })
      assert.equal(s.color, "verde")
      sinCorreo(s, `nombre=${JSON.stringify(nombre)} aula=${modoAula}`)
    }
    // Y en los otros dos estados, por las dudas.
    sinCorreo(decidir({ modoAula, confirmacion: null }), "amarillo")
    sinCorreo(decidir({ modoAula, haySesion: false }), "gris")
  }
  // Sin nombre usable, verde igual, pero sin inventar de quién es.
  const s = decidir({ confirmacion: { respuesta: { estado: "ok", cuenta: { nombre: CORREO, email: CORREO } }, cuando: T0 } })
  assert.deepEqual(s, { color: "verde", texto: "Tecnia Lab: vinculada" })
})

test("7. el nombre sale de lo que contestó la plataforma, entra en el renglón y la consola lo puede dibujar", () => {
  assert.equal(S.nombreParaMostrar("María Gómez"), "María Gómez")
  // Palabras enteras hasta el tope; nunca una cortada por la mitad si entra la primera.
  assert.equal(S.nombreParaMostrar("María Fernanda Gómez Rodríguez"), "María")
  assert.equal(S.nombreParaMostrar("Ana Paz De La Fuente"), "Ana Paz De")
  assert.equal(S.nombreParaMostrar("Wolfeschlegelsteinhausen"), "Wolfeschl...")
  // La Í mayúscula no está en CP437: se lleva a la letra sin tilde.
  assert.equal(S.nombreParaMostrar("MARÍA"), "MARIA")
  assert.equal(S.nombreParaMostrar("Zoë Łukasz 🙂"), "Zoe ukasz")
  assert.equal(S.nombreParaMostrar("  Ana\n\tPaz  "), "Ana Paz")
  assert.equal(S.nombreParaMostrar("\u001b[31mAna"), "[31mAna")
  for (const raro of [undefined, null, 3, {}, "", "   ", "🙂"]) assert.equal(S.nombreParaMostrar(raro), "")
  // Todo lo que el semáforo puede escribir entra en el renglón (ver MAX_NOMBRE) y
  // usa sólo caracteres que están en CP437 y CP850.
  const nombres = ["María Gómez", "Wolfeschlegelsteinhausen", "Ñandú Über Ángel", "José María Peñalba", "X".repeat(200), ""]
  const textos = [S.TEXTO_SIN_CUENTA, S.TEXTO_SIN_COMPROBAR, S.TEXTO_VINCULADA]
  for (const nombre of nombres) {
    textos.push(decidir({ confirmacion: { respuesta: { estado: "ok", cuenta: { nombre, email: CORREO } }, cuando: T0 } }).texto)
  }
  for (const texto of textos) {
    assert.ok(texto.length + 2 <= 26, `«${texto}» no entra al lado del nombre del modelo`)
    for (const ch of texto) {
      assert.ok(ch.codePointAt(0) <= 0x7e || "áéíóúñÑüÜ".includes(ch), `«${ch}» de «${texto}» puede salir como «?» en Windows`)
    }
  }
})

// ── El modo aula ────────────────────────────────────────────────────────────

// Mutación: `typeof textoPerfil !== "string"` → `return false`; `=== "aula"` → `=== "Aula"`.
test("8. el modo aula se lee igual que en el resto del bot, y ante la duda no hay nombre", () => {
  const perfil = (modo) => `# Perfil\n\n- Modo: ${modo}\n- Nombre: (sin definir)\n`
  for (const modo of ["aula", "Aula", "AULA", "aula (compartida)"]) assert.equal(S.esModoAula(perfil(modo)), true, modo)
  for (const modo of ["personal", "grupo", "(sin definir)", "aulas", "jaula", ""]) assert.equal(S.esModoAula(perfil(modo)), false, modo)
  assert.equal(S.esModoAula("# Perfil sin renglón de modo\n"), false)
  // No hay perfil: no es aula. No se pudo leer: se trata como aula.
  assert.equal(S.esModoAula(null), false)
  assert.equal(S.esModoAula(undefined), true)
  assert.equal(S.esModoAula(new Error("EACCES")), true)
})

test("9. normalizarModo es la misma, letra por letra, que la de perfil.ts", () => {
  const cuerpo = (ruta) => {
    const m = [...readFileSync(join(REPO, ruta), "utf8").matchAll(/^(?:export )?function normalizarModo\(crudo: string\): string \{\n([\s\S]*?)\n\}$/gm)]
    assert.equal(m.length, 1, `${ruta}: esperaba una sola normalizarModo y hay ${m.length}`)
    return m[0][1]
  }
  const dePerfil = cuerpo("opencode/tool/perfil.ts")
  assert.match(dePerfil, /aula\|grupo\|personal/)
  assert.equal(cuerpo("opencode/plugins/logo/cuenta-semaforo.ts"), dePerfil, "el semáforo normaliza el modo distinto que perfil.ts")
})

// ── A quién se le pregunta ──────────────────────────────────────────────────

// Mutación: cambiar una letra de `API_POR_DEFECTO`; devolver la API con una sola variable.
test("10. la dirección es la misma que usa la tool cuenta, caso por caso", () => {
  const casos = [
    {},
    { TECNIA_PLATAFORMA_API: "http://127.0.0.1:9", TECNIA_PLATAFORMA_WEB: "http://localhost:9" },
    { TECNIA_PLATAFORMA_API: "http://127.0.0.1:9" },
    { TECNIA_PLATAFORMA_WEB: "http://localhost:9" },
    { TECNIA_PLATAFORMA_API: "   ", TECNIA_PLATAFORMA_WEB: "" },
    { TECNIA_PLATAFORMA_API: " http://127.0.0.1:9 ", TECNIA_PLATAFORMA_WEB: "   " },
    { TECNIA_PLATAFORMA_API: " https://x.ar/api ", TECNIA_PLATAFORMA_WEB: " https://x.ar " },
  ]
  let conApi = 0
  let aMedias = 0
  for (const env of casos) {
    const deLaTool = direccionesDe(env)
    const esperado = deLaTool.estado === "ok" ? deLaTool.api : null
    assert.equal(S.apiConfigurada(env), esperado, JSON.stringify(env))
    if (esperado) conApi++
    else aMedias++
  }
  // El guardián se prueba a sí mismo: la tabla tiene de los dos.
  assert.ok(conApi >= 3 && aMedias >= 3, "la tabla no cubre los dos resultados")
  assert.match(S.apiConfigurada({}), /^https:\/\//)
})

const SESION = { token: "tok-secreto-123", cuenta: { nombre: "Del Archivo", email: CORREO }, base: "https://api.ejemplo.ar/bot" }

// Mutación: `sesion.base !== segura` → `false`; sacar el `direccionSegura(api)`.
test("11. el token sólo se le manda a la dirección configurada, y sólo si es segura", () => {
  const leer = (leido, api) => S.prepararLectura(leido, api, direccionSegura)
  assert.deepEqual(leer({ estado: "sin-sesion" }, SESION.base), { haySesion: false, firma: "sin-sesion", consulta: null })
  assert.deepEqual(leer({ estado: "ok", sesion: SESION }, SESION.base).consulta, { base: SESION.base, token: SESION.token })
  // Sesión de otra dirección: hay sesión, pero no se consulta (la tool tampoco la usa).
  const otra = leer({ estado: "ok", sesion: SESION }, "https://otra.ejemplo.ar/bot")
  assert.equal(otra.haySesion, true)
  assert.equal(otra.consulta, null)
  // Configuración a medias (api null): no se pregunta.
  assert.equal(leer({ estado: "ok", sesion: SESION }, null).consulta, null)
  // Por http a otra máquina el token viajaría sin cifrar: no se manda.
  const insegura = { ...SESION, base: "http://api.ejemplo.ar/bot" }
  assert.equal(leer({ estado: "ok", sesion: insegura }, insegura.base).consulta, null)
  // Contra esta misma compu (el emulador) sí.
  const local = { ...SESION, base: "http://127.0.0.1:8871" }
  assert.ok(leer({ estado: "ok", sesion: local }, local.base).consulta)
  // Si el chequeo de dirección tira, no se pregunta.
  const tira = S.prepararLectura({ estado: "ok", sesion: SESION }, SESION.base, () => {
    throw new Error("boom")
  })
  assert.equal(tira.haySesion, true)
  assert.equal(tira.consulta, null)
})

// Mutación: tratar lo ilegible como `haySesion: false`.
test("12. un archivo que no se entiende no es «sin cuenta»: es amarillo", () => {
  for (const leido of [{ estado: "ilegible", ruta: "/x" }, { estado: "ok" }, { estado: "ok", sesion: { token: "", base: "x" } }, null, undefined, "sin-sesion", {}]) {
    const l = S.prepararLectura(leido, SESION.base, direccionSegura)
    assert.equal(l.haySesion, true, JSON.stringify(leido))
    assert.equal(l.consulta, null, JSON.stringify(leido))
    assert.deepEqual(S.decidirSemaforo({ haySesion: l.haySesion, confirmacion: null, ahora: T0, modoAula: false }), {
      color: "amarillo",
      texto: "cuenta sin comprobar",
    })
  }
  // La firma cambia cuando cambia lo guardado: es lo que hace olvidar la confirmación vieja.
  const firma = (sesion) => S.prepararLectura({ estado: "ok", sesion }, SESION.base, direccionSegura).firma
  assert.notEqual(firma(SESION), firma({ ...SESION, token: "tok-otro" }))
  assert.notEqual(firma(SESION), firma({ ...SESION, base: "https://otra.ar" }))
  assert.equal(firma(SESION), firma({ ...SESION }))
})

// ── El vigía: cuándo pregunta y cuándo olvida ───────────────────────────────

/** Un mundo de mentira: disco, plataforma y reloj que maneja el test. */
function mundo(inicial = {}) {
  const m = {
    leido: { estado: "sin-sesion" },
    api: SESION.base,
    perfil: null,
    ahora: T0,
    respuesta: OK,
    pedidos: [],
    avisos: 0,
    /** Si se pone, `preguntar` queda esperando hasta que el test la resuelva. */
    pendiente: null,
    ...inicial,
  }
  m.vigia = S.crearVigia({
    leer: () => {
      if (m.leido instanceof Error) throw m.leido
      return S.prepararLectura(m.leido, m.api, direccionSegura)
    },
    preguntar: (consulta) => {
      m.pedidos.push({ ...consulta, cuando: m.ahora })
      if (m.pendiente) return m.pendiente.promesa
      if (m.respuesta instanceof Error) return Promise.reject(m.respuesta)
      return Promise.resolve(m.respuesta)
    },
    modoAula: () => {
      if (m.perfil instanceof Error) throw m.perfil
      return S.esModoAula(m.perfil)
    },
    ahora: () => m.ahora,
    avisar: () => {
      m.avisos++
    },
  })
  m.colgar = () => {
    let soltar
    const promesa = new Promise((r) => {
      soltar = r
    })
    m.pendiente = { promesa, soltar }
    return soltar
  }
  return m
}

const CON_SESION = { estado: "ok", sesion: SESION }

test("13. antes de mirar el disco no se afirma nada: amarillo, ni gris ni verde", () => {
  const m = mundo({ leido: CON_SESION })
  assert.deepEqual(m.vigia.actual(), { color: "amarillo", texto: "cuenta sin comprobar" })
  assert.deepEqual(m.pedidos, [])
})

test("14. sin sesión guardada: gris, y no sale ningún pedido", async () => {
  const m = mundo()
  for (let i = 0; i < 5; i++) {
    await m.vigia.latido()
    m.ahora += S.REPREGUNTA_MS
  }
  assert.deepEqual(m.vigia.actual(), { color: "gris", texto: "sin cuenta" })
  assert.deepEqual(m.pedidos, [])
})

// Mutación: en `latido`, poner `confirmacion` antes de esperar la respuesta.
test("15. con sesión: amarillo mientras se pregunta, verde recién cuando la plataforma contesta", async () => {
  const m = mundo({ leido: CON_SESION })
  const soltar = m.colgar()
  const latido = m.vigia.latido()
  await Promise.resolve()
  assert.equal(m.pedidos.length, 1)
  assert.deepEqual(m.pedidos[0], { base: SESION.base, token: SESION.token, cuando: T0 })
  assert.equal(m.vigia.actual().color, "amarillo", "se pintó verde antes de que la plataforma contestara")
  soltar(OK)
  await latido
  // El nombre es el que contestó la plataforma, no el del archivo.
  assert.deepEqual(m.vigia.actual(), { color: "verde", texto: "Tecnia Lab: María Gómez" })
  assert.ok(m.avisos >= 1, "el dibujo no se enteró del cambio")
})

// Mutación: sacar el `enVuelo` de `tocaPreguntar`; `pasaron >= espera` → `true`.
test("16. no se pregunta en cada latido: una vez, y después cada tanto", async () => {
  const m = mundo({ leido: CON_SESION })
  await m.vigia.latido()
  for (let i = 0; i < 100; i++) {
    m.ahora += 2000
    await m.vigia.latido()
  }
  // 200 segundos de latidos: todavía no pasó REPREGUNTA_MS.
  assert.equal(m.pedidos.length, 1)
  m.ahora = T0 + S.REPREGUNTA_MS
  await m.vigia.latido()
  assert.equal(m.pedidos.length, 2)
  // Y mientras hay un pedido en vuelo no sale otro.
  const m2 = mundo({ leido: CON_SESION })
  const soltar = m2.colgar()
  const primero = m2.vigia.latido()
  for (let i = 0; i < 10; i++) {
    m2.ahora += S.REPREGUNTA_MS
    void m2.vigia.latido()
  }
  await Promise.resolve()
  assert.equal(m2.pedidos.length, 1)
  soltar(OK)
  await primero
})

// Mutación: en `tocaPreguntar`, usar siempre `REPREGUNTA_MS`.
test("17. si no se pudo confirmar, se reintenta antes; y un pedido que tira no da verde ni rompe", async () => {
  const m = mundo({ leido: CON_SESION, respuesta: new Error("sin red") })
  await m.vigia.latido()
  assert.equal(m.vigia.actual().color, "amarillo")
  m.ahora += S.REINTENTO_MS - 1
  await m.vigia.latido()
  assert.equal(m.pedidos.length, 1)
  m.ahora += 1
  m.respuesta = { estado: "sin-conexion", detalle: "no se pudo conectar" }
  await m.vigia.latido()
  assert.equal(m.pedidos.length, 2)
  assert.equal(m.vigia.actual().color, "amarillo")
  // Vuelve la red: al próximo reintento pasa a verde.
  m.ahora += S.REINTENTO_MS
  m.respuesta = OK
  await m.vigia.latido()
  assert.equal(m.vigia.actual().color, "verde")
})

// Mutación: sacar el `confirmacion = null` cuando cambia la firma.
test("18. el docente cierra sesión a mitad de la charla: deja de estar verde en el latido siguiente", async () => {
  const m = mundo({ leido: CON_SESION })
  await m.vigia.latido()
  assert.equal(m.vigia.actual().color, "verde")
  m.leido = { estado: "sin-sesion" }
  m.ahora += 2000
  await m.vigia.latido()
  assert.deepEqual(m.vigia.actual(), { color: "gris", texto: "sin cuenta" })
  assert.equal(m.pedidos.length, 1, "se le preguntó a la plataforma sin tener sesión")
})

test("19. el docente vincula a mitad de la charla: se pregunta en el acto y pasa a verde", async () => {
  const m = mundo()
  await m.vigia.latido()
  assert.equal(m.vigia.actual().color, "gris")
  m.leido = CON_SESION
  m.ahora += 2000
  await m.vigia.latido()
  assert.equal(m.pedidos.length, 1)
  assert.equal(m.vigia.actual().color, "verde")
})

// Mutación: sacar el `confirmacion = null` cuando cambia la firma.
test("20. cambia la sesión guardada por otra: el verde de la anterior no se hereda", async () => {
  const m = mundo({ leido: CON_SESION })
  await m.vigia.latido()
  assert.equal(m.vigia.actual().color, "verde")
  // Otra cuenta, y la plataforma no contesta todavía.
  m.leido = { estado: "ok", sesion: { ...SESION, token: "tok-de-otra-cuenta" } }
  const soltar = m.colgar()
  m.ahora += 2000
  const latido = m.vigia.latido()
  await Promise.resolve()
  assert.equal(m.vigia.actual().color, "amarillo", "quedó verde con la confirmación de la sesión anterior")
  assert.equal(m.pedidos.at(-1).token, "tok-de-otra-cuenta")
  soltar({ estado: "sesion-invalida" })
  await latido
  assert.equal(m.vigia.actual().color, "amarillo")
})

// Mutación: sacar el `if (lectura.firma !== firmaDelPedido) return`.
test("21. una respuesta que llega cuando la sesión ya cambió se descarta", async () => {
  const m = mundo({ leido: CON_SESION })
  const soltar = m.colgar()
  const primero = m.vigia.latido()
  await Promise.resolve()
  // Mientras se esperaba, el docente vinculó otra cuenta (la tool reescribió el archivo).
  m.leido = { estado: "ok", sesion: { ...SESION, token: "tok-de-otra-cuenta" } }
  m.ahora += 2000
  await m.vigia.latido()
  // Recién ahora llega el «ok»... de la sesión vieja.
  soltar(OK)
  await primero
  assert.equal(m.vigia.actual().color, "amarillo", "se pintó verde con la respuesta de otra sesión")
  // Lo mismo si lo que pasó fue que cerró sesión.
  const m2 = mundo({ leido: CON_SESION })
  const soltar2 = m2.colgar()
  const p2 = m2.vigia.latido()
  await Promise.resolve()
  m2.leido = { estado: "sin-sesion" }
  await m2.vigia.latido()
  soltar2(OK)
  await p2
  assert.deepEqual(m2.vigia.actual(), { color: "gris", texto: "sin cuenta" })
})

// Mutación: sacar el `redibujar()` del principio de `latido`.
test("22. el verde se apaga solo si la confirmación envejece, y vuelve a preguntar", async () => {
  const m = mundo({ leido: CON_SESION })
  await m.vigia.latido()
  assert.equal(m.vigia.actual().color, "verde")
  // La compu estuvo suspendida una hora y la plataforma ya no contesta.
  const soltar = m.colgar()
  m.ahora += 3600_000
  const avisosAntes = m.avisos
  const latido = m.vigia.latido()
  await Promise.resolve()
  assert.equal(m.vigia.actual().color, "amarillo", "siguió verde con una confirmación de hace una hora")
  assert.ok(m.avisos > avisosAntes, "el dibujo no se enteró de que se apagó")
  assert.equal(m.pedidos.length, 2)
  soltar({ estado: "sin-conexion", detalle: "x" })
  await latido
  assert.equal(m.vigia.actual().color, "amarillo")
})

// Mutación: en `latido`, `aula = true` en el catch → `aula = false`.
test("23. el modo aula se mira en cada latido, y si el perfil no se puede leer no hay nombre", async () => {
  const m = mundo({ leido: CON_SESION })
  await m.vigia.latido()
  assert.equal(m.vigia.actual().texto, "Tecnia Lab: María Gómez")
  m.perfil = "- Modo: Aula\n"
  m.ahora += 2000
  await m.vigia.latido()
  assert.deepEqual(m.vigia.actual(), { color: "verde", texto: "Tecnia Lab: vinculada" })
  m.perfil = new Error("EACCES")
  m.ahora += 2000
  await m.vigia.latido()
  assert.deepEqual(m.vigia.actual(), { color: "verde", texto: "Tecnia Lab: vinculada" })
  m.perfil = "- Modo: personal\n"
  m.ahora += 2000
  await m.vigia.latido()
  assert.equal(m.vigia.actual().texto, "Tecnia Lab: María Gómez")
  assert.equal(m.pedidos.length, 1, "cambiar el perfil no tiene por qué salir a la red")
})

// Mutación: en `latido`, `nueva = ILEGIBLE` en el catch → `{ haySesion: false, ... }`.
test("24. nada rompe: si leer el disco tira, queda amarillo y el vigía sigue", async () => {
  const m = mundo({ leido: new Error("EIO") })
  await m.vigia.latido()
  assert.deepEqual(m.vigia.actual(), { color: "amarillo", texto: "cuenta sin comprobar" })
  assert.deepEqual(m.pedidos, [])
  m.leido = CON_SESION
  m.ahora += 2000
  await m.vigia.latido()
  assert.equal(m.vigia.actual().color, "verde")
  // Y si lo que tira es el aviso al dibujo o el reloj, tampoco sale una excepción.
  const roto = S.crearVigia({
    leer: () => S.prepararLectura(CON_SESION, SESION.base, direccionSegura),
    preguntar: async () => OK,
    modoAula: () => false,
    ahora: () => {
      throw new Error("sin reloj")
    },
    avisar: () => {
      throw new Error("sin pantalla")
    },
  })
  await roto.latido()
  assert.notEqual(roto.actual().color, "verde")
})

test("25. el token no sale en nada de lo que se dibuja", async () => {
  const m = mundo({ leido: CON_SESION })
  await m.vigia.latido()
  for (const respuesta of [OK, { estado: "sesion-invalida" }, new Error(SESION.token)]) {
    m.respuesta = respuesta
    m.ahora += S.REPREGUNTA_MS
    await m.vigia.latido()
    assert.doesNotMatch(JSON.stringify(m.vigia.actual()), /tok-secreto/)
  }
})

// ── Lo que encontró la auditoría independiente del 2026-11-30 ─────────────────────────────────
//
// POR QUÉ FALTABAN. El test 25 recorre justo «ok → sesión inválida → error» y sólo miraba que el
// token no saliera dibujado: nunca afirmaba que el verde se apagaba. El auditor hizo que una
// falla NO pisara una confirmación buena y las 25 pruebas siguieron verdes: tras un 401 el
// cuadradito seguía en verde hasta los 12 minutos.

test("26. una respuesta mala APAGA el verde en el acto: sesión inválida, error y sin respuesta", async () => {
  for (const mala of [{ estado: "sesion-invalida" }, new Error("sin red"), { estado: "no-se-pudo-confirmar" }]) {
    const m = mundo({ leido: CON_SESION })
    await m.vigia.latido()
    assert.equal(m.vigia.actual().color, "verde", "precondición: arranca en verde")
    m.respuesta = mala
    m.ahora += S.REPREGUNTA_MS
    await m.vigia.latido()
    assert.deepEqual(m.vigia.actual(), { color: "amarillo", texto: S.TEXTO_SIN_COMPROBAR }, JSON.stringify(mala))
    // Y no vuelve a verde solo: sigue amarillo mientras la plataforma no confirme de nuevo.
    m.ahora += 2000
    await m.vigia.latido()
    assert.equal(m.vigia.actual().color, "amarillo")
  }
})

test("27. un nombre con CUALQUIER arroba es un correo y no se muestra (también ＠ y ﹫)", () => {
  for (const correo of ["juan.perez@gmail.com", "juan.perez＠gmail.com", "juan.perez﹫gmail.com", "@", "a＠b"]) {
    assert.equal(S.nombreParaMostrar(correo), "", correo)
  }
  // Precondición del guardián: un nombre común sí pasa.
  assert.equal(S.nombreParaMostrar("María Gómez"), "María Gómez")
})
