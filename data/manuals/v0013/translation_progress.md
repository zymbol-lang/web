# Translation Progress — Zymbol-Lang v0.0.13

**Referencia base:** `v0013/manual_en.md` · **Gates:** `bash gates.sh XX` desde este directorio.

El método es el de v0.0.12 (`../v0012/translation_progress.md`): **copiar y mejorar, no
retraducir**. Cada idioma parte de su `v0012/manual_XX.md`, se le aplica esta lista en su lengua
y con la terminología que ya usa, y pasa los siete gates.

**Medido antes de escribir la lista (2026-12-26, `zymbol 0.0.13`).** En los 51 manuales de
v0.0.12 todos los bloques compilan. Gate C da **una** afirmación falsa, la misma en todos:
`9007199254740991 + 1` ya no se sale. Había **otra** que ningún gate vio: `10 / 3` decía `3`
(abajo, «Los gates»).

## A. Lo que hoy es falso o está incompleto

| # | Sección | Cambio | Por qué |
|--:|---------|--------|---------|
| 1 | cabecera | «Revised for v0.0.13 — *fecha*»; 764/770 | corpus de 2026-12-25 |
| 2 | Tipos | la fila de Int: 64 bits, ±(2⁶³ − 1) | era ±(2⁵³ − 1) |
| 3 | Tipos | el bloque de desborde usa `9223372036854775807`; la frase pierde «seguro» | mismo cambio |
| 4 | Errores | fila `##Range` | nombraba el límite anterior |
| 5 | Operadores | `10 / 3` es `3.3333333333333335`; entra `/!`, con una nota | `/` da siempre un Float |
| 6 | TUI | color `0` = negro; la casilla vacía, el color del terminal | decía que `0` era el del terminal |
| 7 | Biblioteca | `std/net` gana `request` y `request_bytes` | — |
| 8 | Correr un programa | los efectos de `std/proc` (`shell`) y `std/web` (`net`) | — |

## B. Lo nuevo que un lector necesita

| # | Sección | Cambio |
|--:|---------|--------|
| 9 | Biblioteca | filas `std/proc` y `std/web` |
| 10 | Biblioteca | tres bloques: otro programa, un servicio web y el cliente que le pregunta |
| 11 | Biblioteca | cuatro notas; la última dice que el navegador no tiene `std/proc` ni `std/web` |
| 12 | Tabla de símbolos | fila `/` y `/!` |
| 13 | Registro | entrada v0.0.13, **sin fecha** hasta que el autor ponga la de salida |

**Estructura de referencia (bloqueada):** H2=30 · bloques `zymbol`=84 (79 + 5) · 89 fences ·
123 salidas · 27 comentarios · 8 respuestas del servicio.

## Los gates

- **Gate F comprueba también el inglés.** Un idioma se compara con la referencia, y el comentario
  de la referencia que ya no era cierto apagaba la comprobación en los 51 sin decirlo. Ahora un
  comentario inglés con forma de valor que no es el valor es un fallo.
- **Gate C usa `ZYMBOL_BIN`** o el binario del árbol. Antes usaba el `zymbol` instalado.
- **Gate E separa los alias por bloque.** El `m` de un ejemplo puede ser `std/math` en otro: el
  falso positivo de `ig`, heredado de v0.0.11, ya no sale.
- **Gate G, nuevo:** arranca el servicio del manual en un puerto libre y ejecuta el cliente en los
  cuatro motores, contra lo que dice el propio manual.

## Lo que encontró

- **GLB-170**, un fallo del lenguaje: `net::request` con una dirección que no fuera ASCII
  (`/你好`) no salía de los dos motores Rust, y sí del navegador. Lo dio Gate G en el primer
  idioma con otra escritura. Corregido. Queda abierto GLB-171: el **nombre del servidor** en otra
  escritura.
- **En kurdo**, la fila de Float decía «ژمارەی ئەشکەوت», «número de cueva». Es «ژمارەی دەیی».

## Cola

Los 51, el **2026-12-26**, en verde en los siete gates: `en es` · `zh hi ar fr bn pt ru ur sw id de
pa` · `ja te tr vi ta mr ko jv ha fa it th gu kn yo tl` · `my uk ps pl ml ms su ne lo ku ig az zu
nl ro si km af el cs qu`. De los cinco bloques que cambian o son nuevos, el de aritmética y el de
desborde dan la misma salida en los cuatro motores; el de `std/proc`, en los dos Rust, que son los
que lo tienen; los dos de red los ejecuta Gate G.

**Ningún hablante ha revisado estas lenguas.** Los gates ven estructura, sintaxis y afirmaciones,
no si una frase está bien dicha.

## Publicarlo

**Registrado el 2026-12-26.** `V0013_CODES` en `src/site/manual.js`, con las tres revisiones
anteriores en el **mismo idioma** detrás; `tests/test_manual_v0013.mjs`, en `zyquality/web/run.sh`
y en el CI de la web; `llms.txt`, `index.md` y el README. Comprobado en Chrome: la portada pide
`v0013/` en los 51 idiomas, pinta 30 secciones y 89 bloques en cada uno, y no enseña nada a quien
no tiene manual.

Llega a los lectores cuando `web` se fusione a `main`, la última de la release. Quedan para ese
momento la fecha del registro y el enlace de `.well-known/agent-skills/write-zymbol/SKILL.md`.
