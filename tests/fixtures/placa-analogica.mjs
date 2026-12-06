// La placa de mentira de la lectura analógica: traduce a JS el C++ que genera el backend del
// conversor y lo corre. Salió de `codegen-analogica.test.mjs` (corte 2, 2026-12-05) sin cambiar una
// línea, para que la LDR suelta (`ldr-suelta.test.mjs`) corra sus programas con el MISMO arnés: dos
// copias podrían estar probando dos placas distintas.

/**
 * Mismo arnés que `codegen-nivel`, con lo que usa un programa analógico. `analogRead` devuelve lo
 * que diga `placa.conversion(pin, i)` (la i-ésima conversión desde el arranque), el reloj lo mueve
 * el test, y cada `Serial.print`/`println` se junta en renglones. La división entera de C++ se
 * traduce a propósito: en JS `/` da decimales.
 */
export function ejecutar(mainCpp) {
  const js = mainCpp
    .split("\n")
    .filter((linea) => !linea.trimStart().startsWith("//") && !linea.startsWith("#include"))
    .map((linea) => linea.replace(/\s*\/\/.*$/, ""))
    .join("\n")
    .replace(/static const uint(?:8|16|32)_t /g, "const ")
    .replace(/static uint32_t (\w+) = /g, "let $1 = ")
    .replace(/static (?:void|uint32_t|float) (\w+)\(([^)]*)\) \{/g, (_, nombre, parametros) => `function ${nombre}(${parametros.replace(/\b(?:u?int(?:8|16|32|64)_t|bool|adc_attenuation_t) /g, "")}) {`)
    .replace(/\buint32_t suma = /g, "let suma = ")
    .replace(/for \((?:uint16_t|int32_t) /g, "for (let ")
    .replace(/void (setup|loop)\(\)/g, "function $1()")
    .replace(/const (?:float|bool|uint32_t|int64_t) /g, "const ")
    .replace(/\bint64_t (\w+) = /g, "let $1 = ")
    .replace(/\(int32_t\)/g, "")
    .replace(/\b(\d+)LL\b/g, "$1")
    // Corte 4: toda división del programa es entera (los enteros del ejemplo entran exactos en un double).
    .replace(/(\w+) \/= (\w+)/g, "$1 = Math.trunc($1 / $2)")
    .replace(/(\w+) \/ (\w+)/g, "Math.trunc($1 / $2)")
  const placa = { ahora: 0, conversiones: 0, conversion: () => 0, salidas: new Map(), llamadas: [], renglones: [], renglon: "" }
  const hw = {
    HIGH: 1,
    LOW: 0,
    OUTPUT: "OUTPUT",
    ADC_11db: "ADC_11db",
    ADC_2_5db: "ADC_2_5db",
    pinMode: (pin, modo) => placa.llamadas.push(["pinMode", pin, modo]),
    digitalWrite: (pin, nivel) => placa.salidas.set(pin, nivel),
    millis: () => placa.ahora,
    analogRead: (pin) => placa.conversion(pin, placa.conversiones++),
    // LM35 (2026-12-05): en milivoltios es la MISMA placa de mentira: `conversion` devuelve lo que el
    // test diga, sea una cuenta o un milivoltio. Lo que se prueba es el programa, no la calibración.
    analogReadMilliVolts: (pin) => placa.conversion(pin, placa.conversiones++),
    analogReadResolution: (bits) => placa.llamadas.push(["analogReadResolution", bits]),
    analogSetPinAttenuation: (pin, atenuacion) => placa.llamadas.push(["analogSetPinAttenuation", pin, atenuacion]),
    Serial: {
      begin: (baudios) => placa.llamadas.push(["Serial.begin", baudios]),
      print: (x) => (placa.renglon += String(x)),
      println: (x) => {
        placa.renglones.push(placa.renglon + String(x))
        placa.renglon = ""
      },
    },
  }
  const nombres = Object.keys(hw)
  const programa = new Function("hw", `const { ${nombres.join(", ")} } = hw;\n${js}\nreturn { setup, loop };`)(hw)
  return { ...programa, placa }
}
