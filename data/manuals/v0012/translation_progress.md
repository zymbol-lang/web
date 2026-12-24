# Translation Progress — Zymbol-Lang v0.0.12

**Referencia base:** `v0012/manual_en.md` · **Gates:** `bash gates.sh XX` desde este directorio.
La lista de los 18 cambios la aprobó el autor el 2026-12-21.

El método es el de v0.0.11 (`../v0011/translation_progress.md`): **copiar y mejorar, no
retraducir**. Cada idioma parte de su `v0011/manual_XX.md`, se le aplica esta lista en su lengua
y con la terminología que ya usa, y pasa los seis gates. Las reglas y lo que cada gate no ve
siguen en `../v009/translation_progress.md`.

**Medido antes de escribir la lista (2026-12-21, `zymbol 0.0.12`).** En los 51 manuales de
v0.0.11 todos los bloques compilan, y Gate C da **una** afirmación falsa, la misma en todos: el
cambio 3. Lo demás de la parte A está en prosa y en tablas, que ningún gate lee. Los bloques de
esta página se ejecutaron en los cuatro motores (`zytw`, `zyvm`, `zyjs`, `zyjsvm`) con la misma
salida; el de TUI, con `--keys`, en los dos Rust.

## A. Lo que hoy es falso o está incompleto

| # | Sección | Cambio | Por qué |
|--:|---------|--------|---------|
| 1 | cabecera | «Revised for v0.0.12 — *fecha*»; v0.0.12 · 747/753 | corpus de 2026-12-21 |
| 2 | cabecera | «three engines» → «four engines» | `zymbol_vm.js` es el cuarto |
| 3 | Modos numerales | `#\|'७'\|` → `#\|"७"\|` | D-25: un carácter da su código (`#\|'७'\|` es 2413); el dígito se lee del texto |
| 4 | Cadenas | la nota de `\{ \}` pasa a decir el juego entero de escapes | D-30: cualquier otro escape es un error |
| 5 | Errores | fila `##Memory` | D-35 |
| 6 | Correr un programa | `mem` en la lista de efectos | `std/mem` es el décimo |
| 7 | Operadores de datos | la nota de los literales de base: valen para **cualquier** código, no sólo ASCII | `0xE9` es `é` |
| 8 | Tabla de símbolos | la fila de `##'`, «code point to Char», se retira; entran `\|n\|` y `0x\|…\|` | D-24, D-25 |
| 9 | Registro | v0.0.11 deja de decir «_(unreleased)_» → «_(November 2026)_» | se publicó el 2026-11-01 |

## B. Lo nuevo que un lector necesita

| # | Sección | Cambio | Decisión |
|--:|---------|--------|----------|
| 10 | Variables | nota: un nombre se lee en NFC | D-20 |
| 11 | TUI | un bloque (cursor y modificadores) y tres líneas en la nota: teclas con glifo, `⤢`, fotogramas y `@~ 0` | D-09, D-13…D-17 |
| 12 | Bucles | una línea: `..` es más flojo que la aritmética | D-31 |
| 13 | Operadores de datos | las tres puertas: el bloque de `#\|'A'\|` se amplía | D-23, D-25 |
| 14 | Operadores de datos | un bloque: un búfer de bytes | D-22, D-26, D-27 |
| 15 | Biblioteca | `std/io` gana cuatro funciones; filas `std/text`, `std/bits`, `std/mem` | D-18, D-19, D-22, D-28, D-29, D-35, D-36 |
| 16 | Biblioteca | tres bloques: `std/text`, `std/io` por partes, `std/bits`; una línea en la nota | — |
| 17 | Correr un programa | `--max-memory` y un párrafo sobre la reserva | D-35 |
| 18 | Registro | entrada v0.0.12 | — |

**Estructura de referencia (bloqueada):** H1=3 · H2=30 · H3=12 · HR=33 · bloques `zymbol`=81
(76 + 5) · 86 fences abiertos = 86 cerrados.

## El texto de referencia, en inglés

**4 · Cadenas, la nota**

> The escapes are `\n \t \r \0 \\ \' \" \{ \}`, the same in a String and a Char. Any other is an
> error: a backslash meant for another program is written `\\`.

**5 · Errores, la fila**

| Kind | When |
|------|------|
| `##Memory` | The program would leave the system, or its own limit, without memory |

**7 · Literales de base, la nota**

> A base literal is a **character**, whatever its code: `0d65 == 'A'` is `#1`, and
> `0d65 == 65` is `#0`. All four bases spell the same character.

**10 · Variables, la nota**

> A letter with its mark is one name however it was typed: `й` as one code point or as two.
> Letters that only look alike, Latin `a` and Cyrillic `а`, are two names.

**11 · TUI**

```zymbol
>>| {
    @:keys {
        <<| key, held
        ? key == 0d27 { @:keys! }
        >>~ (1, 1) > key " " held "   "
        >>~ (1, 5)
    }
}
```

> `<<| key, held` also reads the modifiers: Shift `1`, Alt `2`, Ctrl `4`, added together.
> `>>~ (row, col)` with nothing to print shows the cursor there; `>>~ (0, 0)` hides it.
> Home, End, Page Up, Page Down, Delete and Shift+Tab arrive as `'⇱' '⇲' '⇞' '⇟' '⌦' '⇤'`,
> F1–F12 as `'①'`–`'⑫'`, and a change of the window's size as `'⤢'`: ask `>>?` again.
> What is drawn reaches the screen whole, at the next wait. `@~ 0` shows it now, before a long
> computation.

**12 · Bucles, dentro del primer bloque**

```zymbol
@ i:1 + 1..2 * 3 { >> i " " }
>> ¶                    // → 2 3 4 5 6
```

> Each end of a range may be a whole calculation: `@ i:a + 1..b - 1` runs from `a + 1` to `b - 1`.

**3 y 13 · Las tres puertas**

```zymbol
>> #|"७"| ¶             // → 7
```

```zymbol
>> #|"42"| ¶       // → 42
>> #|"abc"| ¶      // → abc
>> #|'A'| ¶        // → 65
>> |65| ¶          // → A
>> 0x|'A'| ¶       // → 0x41
>> 0b|65| ¶        // → 0b01000001
```

> Three doors, one per result: `#|…|` gives the **number**, the bare bars `|…|` the
> **character**, and `0x|…|` `0d|…|` `0o|…|` `0b|…|` the **text** in that base.
> `#|'7'|` is `55`, the character's code; the digit's value is the text's, `#|"7"|`.

**14 · Un búfer de bytes**

```zymbol
buffer = 0x00 $* 4
buffer[2]$~ 0xFF
@ b:buffer { >> 0x|b| " " }
>> ¶                    // → 0x00 0xFF 0x00 0x00
```

> There is no byte type: a byte is the Char `0x00`–`0xFF`, and a buffer is a String of them.

**15 · Biblioteca, las filas**

| Module | Functions |
|--------|-----------|
| `std/io` | `read write append exists delete list mkdir read_bytes write_bytes read_lines read_bytes_at` |
| `std/text` | `upper lower fold graphemes utf8 from_utf8` |
| `std/bits` | `and or xor shl shr not to_le to_be from_le from_be signed` |
| `std/mem` | `available reserve used total` |

**16 · Biblioteca, los bloques**

```zymbol
<# std/text => tx

family = "👨‍👩‍👧"
>> tx::upper("straße") ¶        // → STRASSE
>> family$# ¶                   // → 5
>> tx::graphemes(family)$# ¶    // → 1
```

```zymbol
<# std/io => io

io::write("log.txt", "one\ntwo\nthree\n")
next = 0
@ next <> -1 {
    (lines, next) = io::read_lines("log.txt", next, 2)
    @ l:lines { >> l " " }
}
>> ¶                            // → one two three
io::delete("log.txt")
```

```zymbol
<# std/bits => b

>> b::and(12, 10) ¶             // → 8
>> b::shl(1, 10) ¶              // → 1024
>> b::from_be(b::to_be(258, 2)) ¶ // → 258
```

> `io::read_lines(path, from, count)` reads a file of any size by parts: it answers the lines and
> the byte where the next one starts, `-1` at the end. `tx::fold` compares without case.
> `std/mem` answers in bytes; in the browser it is a soft `##IO`, since a page cannot read them.

**17 · Correr un programa**

```bash
zymbol run --max-memory 2GiB program.zy  # no more than this for the program
```

> Memory is always watched. A program that would leave the system without its reserve — the
> larger of 256 MiB and 10 % of the RAM — meets a `##Memory` that `!?` catches. An
> administrator sets it in `/etc/zymbol/zymbol.toml`.

**8 · Tabla de símbolos, las filas**

| Symbol | Operation | Symbol | Operation |
|--------|-----------|--------|-----------|
| `\|n\|` | code to character | `0x\|..\|` | text in that base |
| `<<\| k, m` | keypress and its modifiers | `##Kind("m")` | build an error value |

**18 · Registro**

> ### v0.0.12 — Public Alpha: the Terminal and Text _(fecha)_
>
> - **Breaking** `##'n` and `##!` on a Char are withdrawn: `|n|` gives the character, `#|c|` its code
> - **Breaking** `#|'7'|` is the character's code, `55`; the digit is `#|"7"|`
> - **Breaking** An escape the language does not know is an error: a backslash is `\\`
> - **Breaking** `..` binds looser than arithmetic: `@ i:a + 1..b - 1`
> - **Changed** Texts sort by code point everywhere: `["10", "9"]$^+` is `[10, 9]`
> - **Changed** Inside `>>|` the screen shows whole frames; `@~ 0` shows one now
> - **Added** `<<| key, held` reads the modifiers; Home, End, F1–F12 and a resize arrive as glyphs
> - **Added** `>>~ (row, col)` alone shows the cursor
> - **Added** `std/text`, `std/bits`, `std/mem`; `std/io` reads and writes bytes, and large files by parts
> - **Added** `##Memory` and `--max-memory` — a program can no longer take its machine down
> - **Engines** 747 of 753 corpus files agree across all four engines, 0 diverging

## Lo que se deja fuera, y por qué

- **El archivo del administrador entero** (`reserve_min`, `swap`, `max`) y las variables
  `ZYMBOL_MEMORY_*`: son de quien administra una máquina. Están en GUIDE.md.
- **El aviso de nombres que se parecen** (D-21): lo da el editor, no el lenguaje.
- **`tx::utf8`/`from_utf8`, `b::signed`, `io::read_bytes_at`** salen en la tabla, sin bloque.
- **Las mejoras de coste y los arreglos** (copias, desbordes al liberar, `fmt`, el servidor de
  lenguaje): no cambian nada que un lector escriba.
- **`std/mem` sin bloque**: el manual se ejecuta en el navegador, y ahí es un `##IO` por diseño.

## Lo que pide cuidado en cada idioma

- **`held`, `next`, `buffer`, `family` son nombres de variable: se traducen.** Los de `std/`,
  `--max-memory` y los efectos, no.
- **Los idiomas con cifras propias** escriben las suyas en los literales (`|६५|`); lo que el
  programa imprime en `// →` se queda en ASCII. En el bloque 3 basta cambiar las comillas:
  47 manuales usan `'७'`, 3 `'٧'` y 1 `'７'`.
- **Las anclas se leen del propio manual**, nunca por número de línea (japonés y quechua no
  tienen el mismo diseño que el resto).

## Cola

El orden de v0.0.11, por hablantes: `en es` · `zh hi ar fr` · `bn pt ru ur` · `sw id de pa` ·
`ja te tr vi` · `ta mr ko jv` · `ha fa it th` · `gu kn yo tl` · `my uk ps pl` · `ml ms su ne` ·
`lo ku ig az` · `zu nl ro si` · `km af el cs qu`.

**Lote 1 (`en`, `es`, 2026-12-21).** ✅ Las dos referencias, dadas por buenas por el autor. Los
seis gates en verde; los 81 bloques con la misma salida en los cuatro motores, los de TUI con
`--keys` en los dos Rust. La entrada v0.0.12 del registro va **sin fecha** hasta que el autor
ponga la de salida: v0.0.11 dijo «unreleased» en los 51 idiomas y se quedó falso.

**Lote 2 (`zh`, `hi`, `ar`, `fr`, 2026-12-21).** ✅ Seis gates en verde; los 81 bloques con la misma
salida en los cuatro motores, los de TUI en los dos Rust. Gate D da dos líneas en cada uno, las dos
de código (`b::and`, `b::from_be`).

- Desde este lote, la estructura la pone un solo script con anclas comunes y cada idioma aporta
  sólo sus frases; las etiquetas del registro, las variables de bucle y las cifras se leen del
  propio manual. Si un ancla no aparece exactamente una vez, ese idioma no se escribe.
- **Lo que sólo se vio al releer:** «suma entera» se lee también como «suma de enteros» (corregido
  en `en`, `es` y `fr`); la nota china citaba `tx::` e `io::` y su bloque usa `文` y `档`; en árabe,
  la palabra elegida para «modificadores» era la de «promedios».
- Ningún hablante revisó estas lenguas: los gates validan estructura, sintaxis y afirmaciones.
**Lote 3 (`bn`, `pt`, `ru`, `ur`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.
**Lote 4 (`sw`, `id`, `de`, `pa`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.
**Lote 5 (`ja`, `te`, `tr`, `vi`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.
**Lote 6 (`ta`, `mr`, `ko`, `jv`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.
**Lote 7 (`ha`, `fa`, `it`, `th`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.
**Lote 8 (`gu`, `kn`, `yo`, `tl`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.
**Lote 9 (`my`, `uk`, `ps`, `pl`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.
**Lote 10 (`ml`, `ms`, `su`, `ne`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.
**Lote 11 (`lo`, `ku`, `ig`, `az`, 2026-12-21).** ✅ Seis gates en verde, salvo un falso positivo de E en `ig` (abajo); 81/81 bloques con la misma salida.
**Lote 12 (`zu`, `nl`, `ro`, `si`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.

**Lote 13 (`km`, `af`, `el`, `cs`, `qu`, 2026-12-21).** ✅ Seis gates en verde; 81/81 bloques con la misma salida.

**Lo que ningún gate vio en los lotes 3–13**, y salió al releer:

- **El nombre de los tipos es el de cada manual.** En alemán la cadena es «Zeichenkette», no
  «String»; en panyabí «ਸਤਰ» es la cadena, así que la línea pasa a «ਲਾਈਨ».
- **El sufijo de una cifra depende de cómo se lee**: en turco y azerí 708 y 747 no llevan el mismo.
- **Una comilla invertida sin cerrar** rompía una línea en `jv ko mr ta te` (`##"(N)"`) y otra en
  `si`, desde v0.0.11. Corregido aquí; en `v0011/` sigue. Contar las comillas por línea lo encuentra.
- **Palabras equivocadas:** en checo «zásobník» es una pila; en zulú, «isiphiwo» es un regalo; en
  kurdo, v0.0.11 llamaba «ingenieros» a los motores en todo el manual (`ئەندازیار` → `بزوێنەر`).
- **Gate E, un falso positivo en `ig`** (`m::sqrt`), heredado de v0.0.11: el alias local `m` de un
  ejemplo coincide con el de `std/math` en otro.

Ningún hablante ha revisado estas lenguas.

## La fecha

**2026-12-22.** El autor fijó la salida el **2026-12-24**. La entrada de v0.0.12 del registro de
cambios lleva ahora `_(diciembre 2026)_` en los 51, escrita como cada manual escribe la de v0.0.11
(mismo orden, mismas cifras: `2026年12月`, `ডিসেম্বর ২০২৬`, `2026 ဒီဇင်ဘာ`, `کانوونی یەکەمی 2026`).

## Publicarlo

**Registrado el 2026-12-21.** `V0012_CODES` en `src/site/manual.js`, con v0.0.11 en el **mismo
idioma** detrás; `tests/test_manual_v0012.mjs`, en `zyquality/web/run.sh` y en el CI de la web;
`llms.txt` e `index.md`. Comprobado en Chrome: la portada pide `v0012/` en los 51 idiomas, pinta
30 secciones y 86 bloques en cada uno, y no enseña nada a quien no tiene manual.

Llega a los lectores cuando `web` se fusione a `main`, la última de la release: publicarlo antes
documentaría lo que nadie puede instalar. Queda para ese momento el enlace al manual de
`.well-known/agent-skills/write-zymbol/SKILL.md`, que sube de versión con la skill entera.
