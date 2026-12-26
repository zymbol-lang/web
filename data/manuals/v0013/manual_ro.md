> **Declinare de responsabilitate:** Acest document a fost creat și tradus de inteligență artificială (AI).
>
> **Disclaimer:** This documentation was created with artificial intelligence (AI) assistance.
>
> Referința canonică este **[GUIDE.md](https://github.com/zymbol-lang/interpreter)** în depozitul interpretorului.

---

# Manual Zymbol-Lang

> **Revizuit pentru v0.0.13 — 2026-12-26**

**Zymbol-Lang** este un limbaj de programare simbolic. Niciun cuvânt în gramatica sa — fiecare construct este un semn. Funcționează identic în orice limbă umană.

- Fără `if`, `while`, `return` — doar `?`, `@`, `<~`
- Unicode complet — identificatori în orice limbă sau emoji
- Independent de limba umană — codul este același peste tot

**Versiunea interpretorului**: v0.0.13 | **Acoperirea testelor**: 764/770 (patru motoare de acord, 0 divergente)

---

## Variabile și Constante

```zymbol
x = 10              // variabilă mutabilă
PI := 3.14159       // constantă — reatribuirea este eroare la execuție
nume = "Ana"
activ = #1          // boolean adevărat
👋 := "Bună"
```

> O literă cu semnul ei este un singur nume, oricum ar fi fost tastată: `й` ca un punct de cod sau ca două. Literele care doar seamănă, `a` latin și `а` chirilic, sunt două nume.

```zymbol
x = 10    // 10
x += 5    // 15
x -= 3    // 12
x *= 2    // 24
x /= 3    // 8
x %= 3    // 2
x ^= 2    // 4
x++       // 5
x--       // 4
```

`°` (semn de grad, U+00B0) inițializează automat o variabilă la valoarea sa neutră la prima utilizare:

```zymbol
numere = [3, 1, 4, 1, 5]
@ n:numere {
    °sumă += n
}
>> sumă ¶              // → 14
```

> `°variabilă` (prefix) se ancorează deasupra buclei — rezultatul este citibil după `@`.
> `variabilă°` (sufix) se ancorează în interiorul buclei — moare când bucla se termină.

O instrucțiune care este doar un nume citește variabila și aruncă valoarea, deci avertizează:

```zymbol
contor = 5
contor
```

Compilatorul avertizează astfel (mesajele sale sunt întotdeauna în engleză):

```text
warning: this statement does nothing: 'contor' is read and discarded
  = help: remove it, or use it — `>> name ¶` to print it
```

Adică: *«această instrucțiune nu face nimic: 'contor' este citit și aruncat»*.

---

## Tipuri de Date

| Tip | Literal | Etichetă `#?` | Note |
|------|---------|----------|-------|
| Întreg | `42`, `-7` | `###` | Întreg pe 64 de biți: ±(2⁶³ − 1) |
| Real | `3.14`, `1.5e10` | `##.` | IEEE-754 dublu |
| Șir | `"text"` | `##"` | Interpolare: `"Bună {nume}"` |
| Caracter | `'A'` | `##'` | Un punct de cod Unicode |
| Boolean | `#1`, `#0` | `##?` | NU numeric — `#1 ≠ 1` |
| Tablou | `[1, 2, 3]` | `##]` | Un singur tip, verificat |
| Amestec declarat | `#[1, "doi"]` | `##[` | Același tip ca `[…]`, neverificat |
| Tuplu | `(a, b)` | `##)` | Pozițional, imutabil |
| Dicționar | `#(x: 1, y: 2)` | `##(` | Cu chei, mutabil |
| Funcție | referință la funcție numită | `##()` | Clasă întâi; afișează `<funct/N>` |
| Lambda | `x -> x * 2` | `##->` | Clasă întâi; afișează `<lambd/N>` |
| Unitate | `##_` | `##_` | Absență — nu există null |

```zymbol
>> 42#? ¶               // → (###, 2, 42)
>> [1, 2, 3]#? ¶        // → (##], 3, [1, 2, 3])
>> #(x: 1)#? ¶          // → (##(, 1, #(x: 1))
```

Un întreg care iese din intervalul său este o eroare prinsabilă, niciodată o depășire silențioasă:

```zymbol
!? {
    >> (9223372036854775807 + 1) ¶
} :! ##Range {
    >> "în afara intervalului" ¶ // → în afara intervalului
}
```

`##_` este modul în care un program întreabă dacă ceva este absent:

```zymbol
nimic() { }
valoare = nimic()
>> (valoare == ##_) ¶     // → #1
```

---

## Ieșire și Intrare

```zymbol
nume = "Ana"
sumă = 3
>> "Bună" ¶             // → Bună
>> "a=" nume " b=" sumă ¶ // → a=Ana b=3
>> sumă#? ¶            // → (###, 1, 3)
```

```zymbol
<< nume
<< "Introduceți numele dvs.: " nume
<< ###(4) "Vârsta: " vârstă
```

**Priviți forma celor două semne.** `>>` indică spre exterior: scoate date din program. `<<` indică spre interior: aduce date în program. Nu este nimic de memorat aici — săgeata arată direcția în care circulă informația, iar aceeași idee revine în fiecare semn care mută ceva.

> `¶` și `\\` sunt linii noi echivalente. `>>` nu adaugă niciodată una.
> Un specificator de tip înainte de prompt validează la citire și re-solicită până când valoarea este validă:
> `##.` Real · `##.(T,D)` zecimal · `###(N)` Întreg · `##"(N)"` text · `##'` un Caracter.

La nivelul superior al unui fișier, `<~` este codul de ieșire al programului:

```zymbol
>> "verificare" ¶      // → verificare
<~ 0
```

---

## Primitive TUI

Operatori de interfață terminal pentru programe interactive. Majoritatea necesită un bloc `>>| { }` (ecran alternativ + mod brut).

```zymbol
>>| {
    >>!
    >>~ (1, 1, 0, 10) > "Se execută"
    @~ 1000
    >>~ (2, 1) > "Terminat."
}
```

```zymbol
>>| {
    (linii, coloane) = >>?
    >>~ (1, 1) > "Terminal: " linii " x " coloane
    <<| tastă
    >>~ (2, 1) > "Apăsat: " tastă
}
```

```zymbol
>>| {
    @:taste {
        <<| tastă, modif
        ? tastă == 0d27 { @:taste! }
        >>~ (1, 1) > tastă " " modif "   "
        >>~ (1, 5)
    }
}
```

Aici puteți vedea de ce semnele se combină în loc să se înmulțească. Știți deja că `<<` este intrare și `?` întreabă fără angajament. Un singur semn este nou:

- `|` este **o singură unitate**, nu întregul flux.

Cu asta, ambii operatori de tastatură se citesc singuri:

```text
<<        |             ?
intrare   o unitate     fără angajament

<<|   ia O tastă și așteaptă până când există una
<<|?  verifică dacă EXISTĂ o tastă și continuă dacă nu există
```

La fel pe cealaltă parte: `>>` trimite, `>>!` trimite **cu forță** (șterge întregul ecran), în timp ce `>>?` **întreabă** în loc să scrie (cât de mare este terminalul). Semnul din dreapta este cel care schimbă modul și vine întotdeauna ultimul.

> `>>!` șterge ecranul. `>>?` returnează `(linii, coloane)`. `@~ N` doarme N milisecunde.
> `<<|` citește o apăsare de tastă (blocant); `<<|?` sondează fără blocare (`'\0'` dacă nu există).
> Tastele săgeți sosesc decodate ca `'↑' '↓' '←' '→'`; ESC este punctul de cod 27.
> Home, End, Page Up, Page Down, Delete și Shift+Tab sosesc ca `'⇱' '⇲' '⇞' '⇟' '⌦' '⇤'`, F1–F12 ca `'①'`–`'⑫'`, iar o schimbare a dimensiunii ferestrei ca `'⤢'`: atunci întreabă din nou `>>?`.
> `<<| tastă, modif` citește și modificatorii: Shift `1`, Alt `2`, Ctrl `4`, adunați.
> `>>~ (linie, coloană)` fără nimic de scris arată acolo cursorul; `>>~ (0, 0)` îl ascunde.
> Ceea ce este desenat ajunge întreg pe ecran, la următoarea așteptare. `@~ 0` îl arată imediat, înaintea unui calcul lung.
> Tuplu de ieșire poziționată: `(linie, coloană, BKS, față, spate)` — orice poziție poate fi omisă cu o virgulă (`>>~ (,,, 196) > "roșu"`).
> Mască BKS: `1`=Aldin, `2`=Cursiv, `4`=Subliniat. Paletă ANSI 256 culori (`0`=negru; un loc lăsat gol=culoarea proprie a terminalului).

---

## Operatori

```zymbol
a = 10
b = 3
r1 = a + b    // 13
r2 = a - b    // 7
r3 = a * b    // 30
r4 = a / b    // 3.3333333333333335
r5 = a /! b   // 3  (împărțire întreagă)
r6 = a % b    // 1
r7 = a ^ b    // 1000
```

> `/` dă întotdeauna un Real, chiar și când împărțirea este exactă: `6 / 2` scrie `3` și este un Real. `/!` împarte doi Întregi și taie spre zero; `%` este ce rămâne.

```zymbol
a = 10
b = 3
c1 = a == b    // #0
c2 = a <> b    // #1
c3 = a < b     // #0
c4 = a >= b    // #1
l1 = #1 && #0  // #0
l2 = !#1       // #0
```

> `==` nu forțează niciodată: `"5" == 5` este `#0`. Ordonarea forțează: `"5" > 4` este `#1`, și `"४२" > 5` de asemenea — textul numeric în oricare dintre cele 69 de scrieri se compară ca număr.
> O funcție este egală doar cu ea însăși, niciodată cu altă funcție având același corp.

---

## Șiruri

```zymbol
nume = "Ana"
n = 42
>> "Bună " nume " ai " n ¶ // → Bună Ana ai 42
descriere = "Bună {nume}, ai {n}"
>> descriere ¶              // → Bună Ana, ai 42
```

```zymbol
s = "Bună lume"
lungime = s$#                  // 9
subșir = s$[1..4]             // "Bună"
conține = s$? "lume"          // #1
părți = "a,b,c,d"$/ ','    // [a, b, c, d]
înlocuire = s$~~["ă":"a"]        // "Buna lume"
linie = "─" $* 20
```

> `+` este doar pentru numere. Pentru șiruri folosiți alăturarea sau interpolarea.
> `\{` și `\}` sunt acolade literale — escaparea este simetrică.
> Escapările sunt `\n \t \r \0 \\ \' \" \{ \}`, aceleași într-un Șir și într-un Caracter. Oricare alta este o eroare: o bară oblică inversă destinată altui program se scrie `\\`.

---

## Flux de Control

```zymbol
x = 7
? x > 100 {
    >> "mare" ¶
} _? x > 0 {
    >> "pozitiv" ¶     // → pozitiv
} _ {
    >> "negativ" ¶
}
```

Aici sunt două semne noi, iar al treilea vine din combinarea lor:

- `?` este **întrebare**: deschide o condiție.
- `_` este **ce nu a fost specificat**: ramura rămasă când nicio întrebare nu s-a potrivit.
- `_?` este ambele în șir: *dacă nimic nu s-a potrivit, întreabă din nou*.

De aceea `_?` este scris astfel. Nu este un simbol nou de învățat — este `_` urmat de `?`, și înseamnă exact ce înseamnă cele două părți ale sale, citite în ordine.

> Acoladele `{ }` sunt **obligatorii** chiar și pentru o singură instrucțiune.
> **O condiție este un Boolean**, și nimic altceva nu este citit ca o condiție: `? elemente { }` este respins înainte ca programul să ruleze. Întrebați ce vreți să spuneți — `? elemente$# > 0 { }`.

---

## Potrivire

```zymbol
punctaj = 85
notă = ?? punctaj {
    90..100 => 'A'
    80..89  => 'B'
    _       => 'F'
}
>> notă ¶              // → B
```

```zymbol
temperatură = -5
stare = ?? temperatură {
    < 0  => "gheață"
    < 20 => "frig"
    _    => "cald"
}
>> stare ¶              // → gheață
```

Știți deja că `?` este „a întreba". **`??` este a întreba de mai multe ori**: dublarea unui semn, oriunde în limbaj, este a face de mai multe ori ceea ce semnul face o dată. Un `?` testează o condiție; `??` testează împotriva unei liste de cazuri.

Alternativele se unesc cu `||`, și pot amesteca tipuri de șabloane:

```zymbol
tastă = 'P'
acțiune = ?? tastă {
    'p' || 'P' => "pauză"
    < 0 || > 100 => "în afara intervalului"
    _ => "ignorat"
}
>> acțiune ¶             // → pauză
```

---

## Bucle

```zymbol
@ i:1..4  { >> i " " }
>> ¶                    // → 1 2 3 4
@ i:1..9:2 { >> i " " }
>> ¶                    // → 1 3 5 7 9
@ i:5..1:1 { >> i " " }
>> ¶                    // → 5 4 3 2 1
@ i:1 + 1..2 * 3 { >> i " " }
>> ¶                    // → 2 3 4 5 6
```

> Fiecare capăt al unui interval poate fi un calcul complet: `@ i:a + 1..b - 1` merge de la `a + 1` la `b - 1`.

```zymbol
n = 1
@ n <= 64 { n *= 2 }
>> n ¶                  // → 128
```

```zymbol
fructe = ["măr", "pară", "strugure"]
@ f:fructe { >> f " " }
>> ¶                    // → măr pară strugure
@ c:"Bună" { >> c "-" }
>> ¶                    // → B-u-n-ă-
```

```zymbol
@ i:1..10 {
    ? i % 2 == 0 { @> }
    ? i > 7 { @! }
    >> i " "
}
>> ¶                    // → 1 3 5 7
```

```zymbol
contor = 0
@:exterior {
    contor++
    ? contor >= 3 { @:exterior! }
}
>> contor ¶             // → 3
```

`@` este semnul **timpului**: tot ce se repetă trăiește în el. Pentru a scurta acel timp adăugați un semn alături:

- `@!` — `!` este **forță**: părăsește bucla acum.
- `@>` — `>` împinge înainte: treci la următoarea iterație.
- `@:exterior!` — `:` **leagă un nume**, deci aceasta întrerupe bucla *numită* exterior, nu cea mai apropiată.

Trei operatori, și niciunul nu a trebuit memorat separat: sunt `@` plus un semn care spune deja ce face.

> **Un specificator este un număr sau o condiție.** Un `Întreg` este un număr, evaluat o dată — `@ 0` execută corpul de zero ori. Orice altceva este o condiție. Nu există veridicitate: `@ []` și `@ 3.5` sunt respinse. Pentru a parcurge o colecție folosiți `@ x:elemente`; pentru a o număra, `@ elemente$#`.

---

## Funcții

```zymbol
adună(a, b) { <~ a + b }
>> adună(3, 4) ¶        // → 7
```

```zymbol
factorial(n) {
    ? n <= 1 { <~ 1 }
    <~ n * factorial(n - 1)
}
>> factorial(5) ¶       // → 120
```

O funcție numită este **un spațiu de sine stătător**: vede doar propriii parametri și constantele fișierului, nimic altceva. O valoare de care are nevoie intră ca parametru:

```zymbol
limită_superioară := 100
înăuntru(n) { <~ n < limită_superioară }
>> înăuntru(42) ¶         // → #1
```

```zymbol
limită = 100
sub(n, plafon) { <~ n < plafon }
>> sub(42, limită) ¶ // → #1
```

> Citirea lui `limită` în corpul funcției este în schimb respinsă înainte ca programul să ruleze: *'limită' is read from outside this function* — «'limită' este citit din afara acestei funcții». O scriere în interiorul unui apel rămâne în interior.

Două semne schimbă asta, și ambele sunt scrise **în semnătură și la locul apelului**:

```zymbol
mărește(contor<~) { contor = contor + 1 }
sumă = 0
mărește(sumă<~)
>> sumă ¶              // → 1
```

> `p~` este o copie de lucru — corpul o poate reatribui iar apelantul rămâne neatins.
> `p<~` este un parametru de ieșire — schimbarea călătorește înapoi. `mărește(sumă)` fără semn este o eroare semantică: adnotarea și semnătura nu pot diverge.

---

## Lambda și Închideri

```zymbol
dublează = x -> x * 2
sumă = (a, b) -> a + b
>> dublează(5) ¶          // → 10
>> sumă(3, 7) ¶          // → 10
```

```zymbol
clasifică = x -> {
    ? x > 0 { <~ "pozitiv" }
    _? x < 0 { <~ "negativ" }
    <~ "zero"
}
>> clasifică(-4) ¶         // → negativ
```

```zymbol
factor = 3
triplează = x -> x * factor
>> triplează(7) ¶          // → 21
```

```zymbol
creează_adunator(n) { <~ x -> x + n }
adună10 = creează_adunator(10)
>> adună10(5) ¶           // → 15
```

O lambda poate să nu ia niciun parametru:

```zymbol
răspuns = () -> 42
>> răspuns() ¶           // → 42
```

> O lambda nu deschide o graniță proprie: vede ce are locul în care este scrisă — variabilele fișierului la nivel de fișier, parametrii și variabilele locale în interiorul unei funcții — și captează totul **când este creată**.

---

## Tablouri

```zymbol
arr = [1, 2, 3, 4, 5]
>> arr[1] ¶       // → 1   indexarea este bazată pe 1
>> arr[-1] ¶      // → 5   negativul numără de la sfârșit
>> arr$# ¶        // → 5   lungime
```

```zymbol
arr = [1, 2, 3]
>> (arr$+ 6) ¶          // → [1, 2, 3, 6]   adaugă
>> (arr$+[2] 99) ¶      // → [1, 99, 2, 3]  inserează la poziția 2
>> (arr$- 3) ¶          // → [1, 2]         elimină prima apariție
>> (arr$-[1]) ¶         // → [2, 3]         elimină la indexul 1
>> (arr$[1..2]) ¶       // → [1, 2]         felie, ambele capete incluse
>> (arr$[3..1]) ¶       // → [3, 2, 1]      de la mare la mic: construit invers
>> (arr$? 3) ¶          // → #1             conține
```

Toate încep cu `$`, semnul **colecției**, și continuă cu un semn care spune ce se face în ea: `#` câte, `+` adaugă, `-` elimină, `?` întreabă dacă există. Și ca la `??`, dublarea semnului înseamnă a face asta exhaustiv: `$?` întreabă *dacă* o valoare este prezentă, `$??` întreabă *în câte locuri* și le returnează pe toate.

```zymbol
arr = [3, 1, 2]
>> (arr$^+) ¶     // → [1, 2, 3]   crescător
>> (arr$^-) ¶     // → [3, 2, 1]   descrescător
```

**Regula rezultatului.** Un singur operator, iar ce face codul din jur cu el decide: folosit, **construiește** și lasă originalul neatins; aruncat, **modifică**.

```zymbol
arr = [1, 2, 3]
copie = arr[2]$~ 99
>> arr ¶                // → [1, 2, 3]
>> copie ¶              // → [1, 99, 3]
arr[2]$~ 99
>> arr ¶                // → [1, 99, 3]
```

> **`=` nu scrie niciodată într-o colecție.** `arr[2] = 99` nu este o formă a lui Zymbol — `=` dă o valoare unui **NUME**. Modificarea unei părți a unei colecții este `$~`, în fiecare colecție.

`[…]` conține un singur tip și este verificat; un amestec deliberat este **declarat** cu `#[…]`:

```zymbol
amestec = #[1, "doi", #1]
>> amestec ¶             // → [1, doi, #1]
>> ([1, 2] == #[1, 2]) ¶ // → #1
```

---

## Indexare Multidimensională

`>` coboară într-o structură imbricată. Un grup de paranteze adresează un element, oricât de adânc.

```zymbol
m = [[1,2,3], [4,5,6], [7,8,9]]
>> m[2>3] ¶        // → 6   rândul 2, coloana 3
>> m[-1>-1] ¶      // → 9   ultimul rând, ultima coloană
```

```zymbol
m = [[1,2,3], [4,5,6], [7,8,9]]
>> m[1>1 ; 2>2 ; 3>3] ¶          // → [1, 5, 9]          plat: diagonala
>> m[[1>1, 1>3] ; [3>1, 3>3]] ¶  // → [[1, 3], [7, 9]]   structurat: colțurile
```

```zymbol
m = [[1,2,3], [4,5,6]]
>> (m[1>2]$~ 99) ¶      // → [[1, 99, 3], [4, 5, 6]]
```

> `m[1][2]` **nu este** o formă a lui Zymbol. Indexul înlănțuit este respins atât pentru citire cât și pentru scriere — un grup de paranteze pentru fiecare acces, iar `>` este cel care merge între pași.

---

## Dicționare

Un tuplu cu câmpuri numite este un dicționar, iar din v0.0.9 este scris `#(…)`.

```zymbol
persoană = #(nume: "Ana", vârstă: 25)
>> persoană.nume ¶        // → Ana
>> persoană["vârstă"] ¶    // → 25
```

```zymbol
persoană = #(nume: "Ana", vârstă: 25)
câmp = "nume"
>> persoană[câmp] ¶     // → Ana
```

Este mutabil, se pot adăuga chei și poate fi parcurs:

```zymbol
stoc = #(pară: 4)
stoc["măr"]$~ 10
@ k:stoc { >> k "=" stoc[k] " " }
>> ¶                    // → pară=4 măr=10
```

```zymbol
stoc = #(pară: 4, măr: 10)
@ (k, v):stoc { >> k ":" v " " }
>> ¶                    // → pară:4 măr:10
```

> `#()` este dicționarul gol, ceea ce `()` nu putea fi — ar trebui să fie și tuplul gol. `(x: 1)` simplu este respins cu acest mesaj: *a dictionary is written `#(…)`* — «un dicționar este scris `#(…)`».
> Un dicționar este adresat prin cheie, niciodată prin poziție, deci `persoană[1]` este o eroare.
> Un literal care scrie aceeași cheie de două ori, `#(a: 1, a: 2)`, este respins înainte să ruleze.

---

## Tupluri

Tuplurile sunt containere ordonate **imutabile** care conțin valori de tipuri diferite.

```zymbol
punct = (10, 20)
>> punct[1] ¶           // → 10
date = (42, "Bună", #1, 3.14)
>> date[3] ¶            // → #1
```

```zymbol
t = (10, 20, 30)
t2 = t[2]$~ 999
>> t ¶                  // → (10, 20, 30)
>> t2 ¶                 // → (10, 999, 30)
```

> Orice încercare de a modifica un tuplu la locul lui este o eroare, indiferent de operator — imutabilitatea este o proprietate a valorii, nu o excepție în fiecare `$`.

---

## Destructurare

```zymbol
arr = [10, 20, 30, 40, 50]
[a, b, c] = arr
>> a " " b " " c ¶      // → 10 20 [30, 40, 50]
```

```zymbol
arr = [10, 20, 30, 40, 50]
[primul, *rest] = arr
>> primul ¶            // → 10
>> rest ¶              // → [20, 30, 40, 50]
```

```zymbol
punct = (100, 200)
(px, py) = punct
>> px " " py ¶          // → 100 200
```

```zymbol
persoană = #(nume: "Ioana", vârstă: 25)
#(nume: n, vârstă: v) = persoană
>> n " " v ¶            // → Ioana 25
```

> Forma parantezelor este tipizată: `[…]` ia un tablou, `(…)` un tuplu, `#(…)` un dicționar. Ultimul nume **absoarbe restul**, deci destructurarea nu eșuează niciodată din cauza lungimii — `(a, b, c) = (1,2,3,4,5)` dă `c = (3,4,5)`, iar `##_` când nu rămâne nimic.

---

## Funcții de Ordin Superior

```zymbol
numere = [1, 2, 3, 4, 5]
>> (numere$> (x -> x * 2)) ¶ // → [2, 4, 6, 8, 10]
>> (numere$| (x -> x % 2 == 0)) ¶ // → [2, 4]
>> (numere$< (0, (acc, x) -> acc + x)) ¶ // → 15
```

```zymbol
numere = [1, 2, 3, 4, 5, 6]
dublează(x) { <~ x * 2 }
mare(x) { <~ x > 3 }
>> (numere$> dublează) ¶    // → [2, 4, 6, 8, 10, 12]
>> (numere$| mare) ¶    // → [4, 5, 6]
```

```zymbol
bază = [#(nume: "Carla", vârstă: 28), #(nume: "Ioana", vârstă: 25)]
după_vârstă = bază$^ (a, b -> a.vârstă < b.vârstă)
>> după_vârstă[1].nume ¶     // → Ioana
```

> O funcție numită merge la HOF **fără paranteze**: `numere$> dublează`. Scrierea `numere$> (dublează)` este o eroare de parsare, deoarece `(` deschide o lambda.

---

## Operatorul Conductă

```zymbol
dublează = x -> x * 2
adună = (a, b) -> a + b
inc = x -> x + 1
>> (5 |> dublează(_)) ¶    // → 10
>> (10 |> adună(_, 5)) ¶  // → 15
>> (5 |> dublează(_) |> inc(_)) ¶ // → 11
```

---

## Tratarea Erorilor

```zymbol
!? {
    x = 10 / 0
} :! ##Div {
    >> "împărțire la zero" ¶  // → împărțire la zero
} :! {
    >> "altceva: " _err ¶
} :> {
    >> "rulează întotdeauna" ¶        // → rulează întotdeauna
}
```

| Tip | Când |
|------|------|
| `##Div` | Împărțire la zero |
| `##Index` | Index în afara limitelor |
| `##Key` | Cheie absentă din dicționar |
| `##Range` | În afara intervalului de întregi |
| `##Type` | Nepotrivire de tip |
| `##Parse` | Parsare date |
| `##IO` | Fișier / sistem |
| `##Network` | Erori de rețea |
| `##DB` | Bază de date |
| `##Time` | O dată care nu există |
| `##Depth` | Peste 10 000 de apeluri active simultan |
| `##Memory` | Programul ar lăsa sistemul, sau propria limită, fără memorie |
| `##_` | Orice eroare (prinde tot) |

`!` este semnul **erorii și forței**, și este citit la fel în ambele familii: `$!` întreabă o valoare dacă este o eroare; `$!!`, cu semnul dublat, o propagă mai sus fără să întrebe.

> Eșecurile bibliotecii standard se întorc ca **valori de eroare moi** pe care le testați cu `$!` sau le prindeți cu `!?`, în loc să abandoneze. `$!!` propagă una apelantului.

Un program construiește propria valoare de eroare cu `##Fel("mesaj")`, iar o ramură de potrivire `##Fel(m) =>` citește mesajul înapoi în `m`:

```zymbol
citește_regula(t) {
    ? t$# == 0 { <~ ##Parse("regulă goală") }
    <~ t
}
explică(r) {
    <~ ?? r {
        ##Parse(mesaj) => ("nu s-a putut citi: " mesaj)
        _               => ("regulă: " r)
    }
}
>> explică(citește_regula("")) ¶    // → nu s-a putut citi: regulă goală
>> explică(citește_regula("B3")) ¶  // → regulă: B3
```

> Scrierea care construiește o eroare este aceeași care o desface. Este singurul tipar care creează un nume și stă singur în ramura sa.

---

## Module

```zymbol
# calc {
    #> { adună, PI }

    PI := 3.14159
    adună(a, b) { <~ a + b }
}
```

```zymbol
<# ./calc => c

>> c::adună(5, 3) ¶
>> c.PI ¶
```

```zymbol
# biblioteca_mea {
    #> { adunare_internă => sumă }

    adunare_internă(a, b) { <~ a + b }
}
```

Cele două semne de modul sunt aceeași idee, acum aplicată fișierelor: `#` este nivelul **declarației** — ce *este* un lucru, nu cât valorează — iar săgeata spune în ce direcție călătorește codul:

```text
<#   săgeata intră: importă, adu din alt fișier
#>   săgeata iese: exportă, oferă altor fișiere
```

Un semn de direcție stă întotdeauna pe muchia orientată spre direcția în care indică. Este același motiv pentru care `<~` se întoarce la stânga (iese din funcție) iar `->` intră la dreapta (în corpul lambda-ului).

> **Un modul declară ce exportă.** Blocul `#>` este obligatoriu — omiterea lui este **E014**, iar `#> { }` este modul în care un modul spune că suprafața sa este goală. `::` apelează o funcție, `.` citește o constantă. Doar importurile, blocul de export, inițializatorii literali și definițiile de funcții pot apărea în corpul unui modul; orice este executabil este **E013**.

---

## Biblioteca Standard

Module native, importate ca oricare altele:

| Modul | Funcții |
|--------|-----------|
| `std/math` | `sqrt exp ln log pow abs ceil floor round min max sin cos tan asin acos atan atan2 sinh cosh tanh sigmoid` · `PI` `E` |
| `std/random` | `entero rango peso_f64 semilla` |
| `std/json` | `decode decode_map encode` |
| `std/io` | `read write append exists delete list mkdir read_bytes write_bytes read_lines read_bytes_at` |
| `std/net` | `get post post_json head timeout request request_bytes` |
| `std/db` | `connect exec query query_one tx commit rollback` … |
| `std/term` | `width pad_left pad_right center truncate` |
| `std/time` | `now today parts of format add diff` |
| `std/text` | `upper lower fold graphemes utf8 from_utf8` |
| `std/bits` | `and or xor shl shr not to_le to_be from_le from_be signed` |
| `std/mem` | `available reserve used total` |
| `std/proc` | `start write read read_err close_input wait stop` |
| `std/web` | `listen next reply reply_json reply_bytes body_bytes close` |

```zymbol
<# std/math => m

>> m::sqrt(16.0) ¶      // → 4
>> m.PI ¶               // → 3.141592653589793
```

```zymbol
<# std/term => t

>> t::width("手番") ¶            // → 4   două glife, patru coloane
>> "|" t::center("go", 8) "|" ¶ // → |   go   |
```

```zymbol
<# std/time => T

zi = T::of(2026, 1, 31)
>> T::format(zi, "%Y-%m-%d") ¶ // → 2026-01-31
>> T::format(T::add(zi, 1, "month"), "%Y-%m-%d") ¶ // → 2026-02-28
```

```zymbol
<# std/text => tx

familie = "👨‍👩‍👧"
>> tx::upper("straße") ¶        // → STRASSE
>> familie$# ¶                   // → 5
>> tx::graphemes(familie)$# ¶    // → 1
```

```zymbol
<# std/io => io

io::write("jurnal.txt", "unu\ndoi\ntrei\n")
următoarea = 0
@ următoarea <> -1 {
    (linii, următoarea) = io::read_lines("jurnal.txt", următoarea, 2)
    @ l:linii { >> l " " }
}
>> ¶                            // → unu doi trei
io::delete("jurnal.txt")
```

```zymbol
<# std/bits => b

>> b::and(12, 10) ¶             // → 8
>> b::shl(1, 10) ¶              // → 1024
>> b::from_be(b::to_be(258, 2)) ¶ // → 258
```

```zymbol
<# std/proc => p

p::start("numărare", "wc", ["-l"])
p::write("numărare", "a\nb\nc\n")
p::close_input("numărare")
>> p::read("numărare", 5000)       // → 3
p::stop("numărare")
```

```zymbol
<# std/web => w

w::listen("api", "127.0.0.1", 8080)
@ {
    r = w::next("api", 1000)
    ? r == ##_ { @> }
    ? r.path == "/salut" {
        w::reply("api", r, 200, "Salut!")
    } _ {
        w::reply("api", r, 404, "nu este aici")
    }
}
```

```zymbol
<# std/net => net

r = net::request("GET", "http://127.0.0.1:8080/salut")
>> r.status " " r.body ¶        // → 200 Salut!
r = net::request("GET", "http://127.0.0.1:8080/x")
>> r.status " " r.body ¶        // → 404 nu este aici
```

> `std/term` măsoară **coloane de afișare**, nu caractere: CJK și majoritatea emoji sunt 2 coloane, deci aranjați un tabel cu `t::width`, niciodată cu `$#`.
> În `std/time` un moment este milisecunde de la epocă. Sub o zi este durată, de la o zi în sus este calendar — deci o lună cade în aceeași zi a lunii, limitată. `diferență(a, b)` este `a - b`, deci momentul anterior dat primul dă un răspuns negativ.
> `random::semilla(n)` fixează secvența aleatoare de la acel punct, astfel încât o rulare poate fi repetată; `net::timeout(s)` stabilește cât poate dura o cerere, iar fiecare cerere își poate da propria limită.
> `io::read_lines(cale, de_unde, câte)` citește pe părți un fișier de orice dimensiune: returnează liniile și octetul de la care începe următoarea, `-1` la sfârșit. `tx::fold` servește la comparare fără a ține cont de majuscule. `std/mem` răspunde în octeți; în browser este un `##IO` blând, fiindcă o pagină nu îi poate citi.
> `std/proc` pornește alt program și vorbește cu el cât timp rulează. `read` așteaptă cel mult milisecundele date, iar celălalt program se încheie când se încheie al tău.
> `std/web` face din program un serviciu web. `next` dă următoarea cerere, sau `##_` dacă nu a venit niciuna în acel timp, iar `reply` îi răspunde. O cerere este un dicționar: `method`, `path`, `query`, `headers`, `body`.
> `net::request` dă răspunsul întreg — `status`, `headers`, `body` — iar un 404 este un răspuns, nu o eroare. Exemplul scrie ce răspunde serviciul de mai sus cât timp rulează.
> În browser nu există nici `std/proc`, nici `std/web`.

---

## Rularea unui Program

```bash
zymbol run program.zy                    # VM-ul cu registre, motorul implicit
zymbol run --tw program.zy               # interpretorul arborescent
zymbol check program.zy                  # erori și avertismente, fără a rula
zymbol check --effects program.zy        # + fiecare efect pe care îl poate atinge, cu fișier și linie
zymbol run --deny net,shell program.zy   # respins înainte să ruleze ceva dacă atinge unul
zymbol run --timeout 10 program.zy       # oprit după 10 secunde, stare de ieșire 124
zymbol run --max-memory 2GiB program.zy  # nu mai multă memorie decât atât
zymbol run --count program.zy            # cât a costat, în unități pe care nicio mașină nu le schimbă
```

> Efectele sunt `io` `net` `db` `time` `random` `mem` `shell` `sub` `stdin` `argv`, iar `--deny` se uită în fiecare modul pe care programul îl importă și în fiecare fișier pe care îl rulează. Asta face sigur de încercat un program scris de altcineva — sau de un agent: ce poate atinge este cunoscut înainte să ruleze vreo parte din el.
> **Memoria este mereu supravegheată.** Un program care ar lăsa sistemul fără rezerva lui — cea mai mare dintre 256 MiB și 10 % din RAM — primește un `##Memory` pe care `!?` îl prinde. Un administrator o stabilește în `/etc/zymbol/zymbol.toml`.
> `std/proc` este efectul `shell`, iar `std/web` este `net`.

---

## Pachete

Un `.zyp` împachetează un program cu mai multe fișiere într-un singur fișier portabil. Este o arhivă de **sursă**, nu un binar, deci rulează oriunde rulează un binar `zymbol`.

```bash
zymbol package proiectul_meu/ --script main.zy -o proiectul_meu.zyp
zymbol run proiectul_meu.zyp
```

> Arhiva conține un manifest (`zyp.toml`) care declară scripturile sale de intrare și versiunea de motor necesară. `zymbol run` îl extrage într-un director temporar și rulează de acolo, deci codul este de unică folosință în timp ce ceea ce scrie scriptul ajunge în directorul dvs. de lucru real. Locul de joacă încarcă și fișiere `.zyp`.

---

## Moduri Numerice

Zymbol poate scrie numere în **69 scrieri de cifre Unicode** — Devanagari, Arab-Indic, Thai, Klingon pIqaD, Mathematical Bold, segmente LCD și altele. Modul este global pentru proces și afectează ieșirea; aritmetica nu se schimbă.

```zymbol
#०९#    // Devanagari   (U+0966–U+096F)
#٠٩#    // Arab-Indic (U+0660–U+0669)
#๐๙#    // Thai         (U+0E50–U+0E59)
#09#    // resetare la ASCII
```

```zymbol
x = 42
>> x ¶                  // → 42
#०९#
>> x ¶                  // → ४२
>> 3.14 ¶               // → ३.१४
>> #1 ¶                 // → #१
#09#
```

Cifrele din orice scriere acceptată sunt literali valizi în sursă:

```zymbol
#०९#
@ i:१..५ { >> i " " }
>> ¶                    // → १ २ ३ ४ ५
#09#
```

Citirea este simetrică — o cifră este înțeleasă în orice scriere:

```zymbol
>> #|"४२"| ¶            // → 42
>> #|"७"| ¶             // → 7
```

> `#` este întotdeauna ASCII, deci `#0` rămâne vizual distinct de cifra zero în fiecare scriere.
> `#,` și `#^` scriu de asemenea cifrele lor în scrierea activă, iar separatoarele o urmează — dar perechea nu se inversează niciodată: `,` grupează iar `.` separă, în fiecare scriere.

---

## Operatori de Date

```zymbol
f = ##.42         // la Real
i = ###3.7        // la Întreg, rotunjit  → 4
t = ##!3.7        // la Întreg, trunchiat  → 3
>> f " " i " " t ¶      // → 42 4 3
>> f#? ¶                // → (##., 2, 42)
```

> Un Real este afișat ca cifre, niciodată ca exponent, și renunță la `.0` final — `##.42` scrie `42` și rămâne Real, așa cum arată `f#?`.

```zymbol
>> #|"42"| ¶       // → 42
>> #|"abc"| ¶      // → abc   sigur la eșec: returnează intrarea neschimbată
>> #|'A'| ¶       // → 65    punctul de cod al unui Caracter
>> |65| ¶        // → A     Caracter dintr-un punct de cod întreg
>> 0x|'A'| ¶       // → 0x41    codul lui scris în hexazecimal
>> 0b|65| ¶        // → 0b01000001
```

> Trei uși, câte una pentru fiecare rezultat: `#|…|` dă **numărul**, barele singure `|…|` **caracterul**, iar `0x|…|` `0d|…|` `0o|…|` `0b|…|` **textul** în acea bază. `#|'7'|` este `55`, codul caracterului; valoarea cifrei vine din text, `#|"7"|`.

```zymbol
pi = 3.14159265
>> #.2|pi| ¶       // → 3.14          rotunjește la 2 zecimale
>> #!2|pi| ¶       // → 3.14          trunchiază la 2 zecimale
>> #,|1234567| ¶   // → 1,234,567     separatori de mii
>> #^|12345.678| ¶ // → 1.2345678e4   notație științifică
```

```zymbol
>> 0x41 ¶        // → A   hexazecimal
>> 0b01000001 ¶  // → A   binar
>> 0o101 ¶       // → A   octal
>> 0d65 ¶        // → A   zecimal
```

> Un literal de bază este un **Caracter**, oricare ar fi codul lui: `0d65 == 'A'` este `#1`, iar `0d65 == 65` este `#0`. Toate cele patru baze scriu același caracter.

```zymbol
tampon = 0x00 $* 4
tampon[2]$~ 0xFF
@ octet:tampon { >> 0x|octet| " " }
>> ¶                    // → 0x00 0xFF 0x00 0x00
```

> Nu există un tip octet: un octet este Caracterul `0x00`–`0xFF`, iar un tampon este un Șir de astfel de caractere.

---

## Integrare Shell

```zymbol
astăzi = <\ "date +%Y-%m-%d" \>
>> "Astăzi: " astăzi
```

```zymbol
ieșire = </"./subscript.zy"/>
>> ieșire
```

> `<\ … \>` capturează stdout și stderr, cu linia nouă finală eliminată.
> Ce scrieți în comanda însăși ajunge la shell așa cum este; o **valoare** pusă în ea — `<\ "ls " dosar \>` — ajunge ca un singur cuvânt între ghilimele, deci nu devine niciodată sintaxă de shell. Un subscript își ia propriile argumente: `</ ./unealtă.zy --list />`.
> `>< args` capturează argumentele liniei de comandă ca un tablou de șiruri.

---

## Exemplu Complet: FizzBuzz

```zymbol
clasifică(număr) {
    ? număr % 15 == 0 { <~ "FizzBuzz" }
    _? număr % 3  == 0 { <~ "Fizz" }
    _? număr % 5  == 0 { <~ "Buzz" }
    <~ număr
}

@ i:1..20 { >> clasifică(i) ¶ }
// → 1 · 2 · Fizz · 4 · Buzz · Fizz · 7 · 8 · Fizz · Buzz · 11 · Fizz · 13 · 14 ·
//   FizzBuzz · 16 · 17 · Fizz · 19 · Buzz   (unul pe linie)
```

---

## Cum se Combină Semnele

Ați văzut același lucru de-a lungul acestui manual: **un operator nu este un desen de memorat, sunt mai multe semne la rând, iar fiecare își aduce contribuția la sens.** Acum că le știți pe toate, iată modelul complet.

Mai întâi vine **în ce lume ne aflăm**:

| Semn | Lume | L-ați văzut în |
|--------|-------|----------------------------|
| `$` | o colecție | `$#` `$+` `$?` `$^-` |
| `@` | timp, tot ce se repetă | `@!` `@>` `@~` |
| `#` | ce *este* un lucru, nu valoarea lui | `#?` `#(…)` `<#` `#>` |
| `>>` | din program | `>>` `>>!` `>>?` |
| `<<` | în program | `<<` `<<\|` `<<\|?` |
| `?` | a întreba, fără angajament | `?` `_?` `??` `$?` |
| `!` | forță sau eroare | `@!` `$!` `!?` |

Apoi vine **ce se face acolo**: `+` adaugă, `-` elimină, `^` ordonează, `~` modifică, `#` numără, `|` o unitate, `:` leagă un nume.

Și două reguli care nu eșuează niciodată:

**Dublarea unui semn îl face exhaustiv.** `?` întreabă o dată, `??` testează multe cazuri. `$?` întreabă dacă o valoare este prezentă, `$??` returnează fiecare loc unde se află. `!` semnalează o eroare, `!!` o propagă fără să întrebe.

**Semnul de mod vine întotdeauna ultimul.** Când `?` sau `!` apar pentru a spune *cum* se face ceva — ezitant sau forțat — ele sunt ultimul semn al operatorului: `$??`, `$!!`, `<<|?`, `@!`, `##!`, `>>!`, `>>?`, `@:exterior!`. Nu există niciodată o operație după ele.

Din asta decurge ceva practic: **o combinație pe care nu ați văzut-o niciodată are deja sens înainte să o căutați.** Dacă `$` este colecție și `^` este ordine și `-` este invers, atunci `$^-` sortează descrescător, și nimeni nu a trebuit să vă spună.

Nu întregul inventar funcționează așa, și să spui asta este mai bine decât să te prefaci. Majoritatea operatorilor se descompun curat. Șase se descompun dar înseamnă mai mult decât părțile lor: `!?` `:!` `:>` `|>` `::` `$++`. Și zece trebuie învățate pe de rost pentru că nu se descompun deloc: `¶` `><` `#1` `#0` `0x` `0b` `0o` `0d` `###` `°`.

> Numărarea celor opaci în loc să presupunem că sunt puțini este intenționat: ei sunt costul real de memorare al limbajului. Referința completă — inventarul, homografele declarate și regulile pe care un operator nou trebuie să le îndeplinească pentru a exista — este `SYMBOLS.md`, în depozitul interpretorului.

---

## Referință Simboluri

| Simbol | Operație | Simbol | Operație |
|--------|-----------|--------|-----------|
| `=` | variabilă | `$#` | lungime |
| `:=` | constantă | `$+` | adaugă |
| `>>` | ieșire | `$+[i]` | inserează la index (bazat pe 1) |
| `<<` | intrare | `$-` | elimină primul după valoare |
| `¶` / `\\` | linie nouă | `$--` | elimină toate după valoare |
| `?` | dacă | `$-[i]` | elimină la index (bazat pe 1) |
| `_?` | altfel-dacă | `$-[i..j]` | elimină interval (bazat pe 1) |
| `_` | altfel / wildcard | `$?` | conține |
| `??` | potrivire | `$??` | găsește toate indexurile (bazat pe 1) |
| `\|\|` | sau-șablon într-o ramură de potrivire | `$[s..e]` | felie (bazat pe 1) |
| `@` | buclă | `$>` | mapare |
| `@ N { }` | buclă N ori | `$\|` | filtrare |
| `@!` | întrerupe | `$<` | reducere |
| `@>` | continuă | `$/ separator` | împarte șirul |
| `@:nume { }` | buclă etichetată | `$++ a b c` | construiește prin concatenare |
| `@:nume!` | întrerupe eticheta | `$~~[p:r]` | înlocuiește în șir |
| `@:nume>` | continuă eticheta | `$*` | repetă șirul |
| `->` | lambda | `arr[i]$~ v` | SINGURA formă de actualizare |
| `<~` | returnare / parametru de ieșire | `~` | parametru copie de lucru |
| `arr[i>j]` | index de navigare | `arr[p ; q]` | extracție plată |
| `$^+` | sortare crescătoare | `$^-` | sortare descrescătoare |
| `$^` | sortare cu comparator | `\|>` | conductă |
| `!?` | încearcă | `:!` | prinde |
| `:>` | în final | `$!` | este eroare |
| `$!!` | propagă eroarea | `#1` / `#0` | adevărat / fals |
| `##_` | Unitate — absență | `[…]` | tablou, un tip |
| `#[…]` | tablou, amestec declarat | `#(…)` | dicționar |
| `(…)` | tuplu pozițional | `#()` | dicționar gol |
| `<#` | importă | `#>` | exportă |
| `#` | declară modul | `::` | apelează modul |
| `.` | acces câmp / constantă | `#?` | metadate tip |
| `#\|..\|` | parsează număr | `##.` | convertește la Real |
| `###` | convertește la Întreg (rotunjire) | `##!` | convertește la Întreg (trunchiere) |
| `#.N\|..\|` | rotunjește | `#!N\|..\|` | trunchiază |
| `#,\|..\|` | separatori de mii | `#^\|..\|` | științific |
| `#d0d9#` | comută modul numeric | `#09#` | resetare la ASCII |
| `<\ ..\>` | execută shell | `><` | argumente CLI |
| `\ var` | distruge variabila | `°x` / `x°` | definiție fierbinte |
| `>>\|` | bloc TUI (ecran alternativ) | `>>~` | ieșire poziționată |
| `>>!` | șterge ecranul | `>>?` | interoghează dimensiunea terminalului |
| `<<\|` | apăsare de tastă blocantă | `<<\|?` | apăsare de tastă neblocantă |
| `@~ N` | doarme N milisecunde | `0d` `0x` `0o` `0b` | literali de bază |
| `/` | împărțire, întotdeauna un Real | `/!` | împărțire întreagă |
| `\|n\|` | cod la Caracter | `0x\|..\|` | text în acea bază |
| `<<\| k, m` | apăsare de tastă și modificatorii ei | `##Fel("m")` | construiește o valoare de eroare |

---

## Jurnal Modificări Lansare

### v0.0.13 — Numere și Servicii

- **Ruptură** `/` dă întotdeauna un Real: `10 / 3` este `3.3333333333333335`. Împărțirea întreagă este `/!`: `10 /! 3` este `3`
- **Ruptură** `#.N` și `#!N` urmează cifrele așa cum sunt scrise: `#.2|1.005|` este `1.01`
- **Ruptură** O eroare din interiorul `:>` nu o mai ascunde pe cea care ieșea deja
- **Modificat** Un Întreg ajunge până la ±(2⁶³ − 1), exact în toate motoarele
- **Adăugat** `std/proc` — pornirea altui program și dialogul cu el cât timp rulează
- **Adăugat** `std/web` — un program care răspunde la cereri web
- **Adăugat** `net::request` — orice metodă, și răspunsul întreg: stare, antete și conținut
- **Motoare** 764 din 770 de fișiere corpus sunt de acord în toate cele patru motoare, 0 divergente

### v0.0.12 — Alfa Publică: Terminalul și Textul _(decembrie 2026)_

- **Ruptură** `##'n` și `##!` pe un Caracter sunt retrase: `|n|` dă caracterul, `#|c|` codul lui
- **Ruptură** `#|'7'|` este codul caracterului, `55`; cifra este `#|"7"|`
- **Ruptură** O escapare pe care limbajul nu o cunoaște este o eroare: o bară oblică inversă este `\\`
- **Ruptură** `..` leagă mai slab decât aritmetica: `@ i:a + 1..b - 1`
- **Modificat** Textele se ordonează pretutindeni după punctul de cod: `["10", "9"]$^+` este `[10, 9]`
- **Modificat** În `>>|` ecranul arată cadre întregi; `@~ 0` arată unul imediat
- **Adăugat** `<<| tastă, modif` citește modificatorii; Home, End, F1–F12 și o schimbare de dimensiune sosesc ca glife
- **Adăugat** `>>~ (linie, coloană)` singur arată cursorul
- **Adăugat** `std/text`, `std/bits`, `std/mem`; `std/io` citește și scrie octeți, și citește pe părți fișierele mari
- **Adăugat** `##Memory` și `--max-memory` — un program nu își mai poate doborî mașina
- **Motoare** 747 din 753 de fișiere corpus sunt de acord în toate cele patru motoare, 0 divergente

### v0.0.11 — Optimizare și Protecție _(noiembrie 2026)_

- **Modificat** `zymbol run` rulează VM-ul cu registre; `--tw` cere interpretorul arborescent
- **Ruptură** O valoare pusă în `<\ … \>` ajunge la shell ca un singur cuvânt între ghilimele
- **Ruptură** Un literal de dicționar care scrie o cheie de două ori este respins
- **Ruptură** Un operator unar se aplică operandului său împreună cu postfixul: `-v[1]` este `-(v[1])`
- **Adăugat** `zymbol run --deny` și `zymbol check --effects` — ce poate atinge un program este cunoscut înainte să ruleze
- **Adăugat** `zymbol run --timeout` — un program oprit după câteva secunde
- **Adăugat** `##Depth` — peste 10 000 de apeluri active este o eroare care poate fi prinsă, nu o prăbușire
- **Adăugat** `random::semilla(n)` repetă o rulare; `std/net` acceptă o limită de timp
- **Motoare** 708 din 714 de fișiere corpus sunt de acord în toate cele trei motoare, 0 divergente

### v0.0.10 — O Versiune de Măsurare _(octombrie 2026)_

- **Ruptură** O funcție numită vede doar propriii parametri și constantele fișierului — citirea variabilelor fișierului din v0.0.9 este retrasă
- **Ruptură** O condiție este un Boolean și nimic altceva — nu există veridicitate implicită nicăieri
- **Ruptură** Tiparul de dicționar se scrie `#(…)` pe ambele părți ale lui `=` și în antetul buclei
- **Ruptură** Un alias de modul nu este o valoare: `x = M` este respins
- **Adăugat** `##Fel("mesaj")` construiește o valoare de eroare; `##Fel(m) =>` o citește înapoi
- **Adăugat** `##'expr` — de la un punct de cod întreg la Caracterul său
- **Adăugat** O felie scrisă de la mare la mic este construită invers: `a$[3..1]`
- **Adăugat** Un subscript își ia propriile argumente: `</ app.zy --list />`
- **Adăugat** `zymbol run --count` — cât costă un program, la fel la fiecare rulare
- **Adăugat** `zymbol run --keys` — programe pe tot ecranul testate fără terminal

### v0.0.9 — Colecțiile au Decis _(septembrie 2026)_

- **Ruptură** Dicționarul are propria notație: `#(cheie: valoare)`. `(x: 1)` simplu este respins, iar `#()` este dicționarul gol — ceea ce `()` nu putea fi niciodată
- **Ruptură** Atribuirea indexată a fost retrasă: `arr[i] = v` și toate formele compuse. `=` dă o valoare unui **NUME**; modificarea unei părți a unei colecții este `$~`
- **Ruptură** Indexul înlănțuit `m[i][j]` este respins atât pentru citire cât și pentru scriere — `>` merge între pași
- **Ruptură** Un modul trebuie să declare ce exportă (**E014**); `#> { }` este modul în care un modul spune că suprafața sa este goală
- **Ruptură** Un specificator de buclă este un număr sau o condiție — fără veridicitate. `@ []` și `@ 3.5` sunt respinse
- **Adăugat** `##_` — literalul Unitate, și modul în care un program întreabă dacă ceva este absent
- **Adăugat** `#[…]` — un tablou a cărui amestec de tipuri de elemente este declarat
- **Adăugat** `#?` distinge cele patru colecții: `##]` `##[` `##)` `##(`
- **Adăugat** `std/time` — ceasul și calendarul civil, cu fusuri orare și aritmetică calendaristică
- **Adăugat** Un `<~>` la nivel superior este codul de ieșire al programului
- **Adăugat** `@ (k, v):perechi` — un șablon în antetul buclei
- **Adăugat** `#|c|` citește o cifră în oricare dintre cele 69 de scrieri; `#,` și `#^` scriu în cea activă
- **Modificat** `Întreg` este un întreg sigur, ±(2⁵³ − 1), fail-closed în fiecare motor
- **Modificat** O funcție numită citește variabilele fișierului la momentul apelului, prin valoare
- **Modificat** O instrucțiune care doar citește un nume avertizează în loc să treacă silențios
- **Motoare** 660 din 666 de fișiere corpus sunt de acord în toate cele trei motoare, 0 divergente

### v0.0.8 — Eliberare Automată, `std/term` și Pachete _(august 2026)_

- **Adăugat** Distrugere automată la ultima utilizare — invizibil; scade doar memoria de vârf
- **Adăugat** `std/term` — metrici de afișare în coloane de terminal
- **Adăugat** `##!` pe un `Caracter` — punctul său de cod Unicode
- **Adăugat** Șabloane sau în potrivire: `'p' || 'P' => …`, alternative de orice tip într-o ramură
- **Adăugat** Pachete Zymbol (`.zyp`) — `zymbol package` / `zymbol run pkg.zyp`
- **Adăugat** `<~>` la locul apelului este obligatoriu unde apelatul declară un parametru de ieșire
- **Reparat** Paritate sistem de module în VM-ul de registre

### v0.0.7 — Biblioteca Standard Nativă _(iulie 2026)_

- **Adăugat** `std/json`, `std/io`, `std/net`, `std/db` (ODBC) — toate cu valori de eroare moi
- **Adăugat** Intrare tipizată/validată: `<< ##.(5,2) "preț: " p`
- **Adăugat** Operatori postfixați direct în `>>` — fără paranteze
- **Modificat** Formator fail-closed: refuză să scrie ieșire pe care nu o poate reciti

### v0.0.6 — Rafinare și Stdlib Științific _(iunie 2026)_

- **Ruptură** `=>` înlocuiește `:` în ramurile de potrivire și `<=` în aliasurile de import/export
- **Adăugat** `std/math` și `std/random`
- **Adăugat** Actualizare dicționar după cheie: `d["k"]$~ valoare`

### v0.0.5 — Primitive TUI și Definiție Fierbinte _(mai 2026)_

- **Adăugat** Bloc TUI `>>| { }`, ieșire poziționată `>>~`, intrare tastă `<<|` și `<<|?`
- **Adăugat** `>>!` șterge ecranul, `>>?` dimensiune terminal, `@~ N` somn
- **Adăugat** Definiție fierbinte `°x` / `x°`, și repetare șir `$*`

### v0.0.4 — Indexare Bazată pe 1 și Funcții de Clasă Întâi _(aprilie 2026)_

- **Ruptură** Toată indexarea este **bazată pe 1** — `arr[1]` este primul element
- **Adăugat** Funcții numite ca valori de clasă întâi; sintaxă bloc modul `# nume { }`
- **Adăugat** Indexare multidimensională `arr[i>j>k]` și extracție plată `arr[p ; q]`

### v0.0.3 — Sisteme Numerice Unicode _(aprilie 2026)_

- **Adăugat** 69 blocuri de cifre Unicode cu token de comutare mod `#d0d9#`
- **Adăugat** Literali booleeni în orice scriere — `#१` / `#०`

### v0.0.2 — Reproiectare API Colecții _(martie 2026)_

- **Adăugat** Familia de operatori `$` pentru tablouri și șiruri
- **Adăugat** Atribuire prin destructurare și indici negativi

### v0.0.1 — Prima Lansare Publică _(martie 2026)_

- Interpretor cu parcurgere de arbore + VM de registre (`--vm`)
- Toate constructele de bază: `?` `@` `<~` `->` `>>` `<<` `¶` `??`
- Identificatori Unicode complet, sistem de module, lambda, închideri, tratarea erorilor
- REPL, LSP, extensie VS Code, formator (`zymbol fmt`)

---

_Zymbol-Lang — Simbolic. Universal. Imutabil._

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---

**Licență:** acest manual este licențiat sub [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) — © 2024-2026 Zymbol-Lang Team. Text complet: `LICENSE-CC-BY-SA-4.0` în <https://github.com/zymbol-lang/web>. Interpretorul și motorul de browser (`zymbol.js`) sunt lucrări separate, licențiate sub AGPL-3.0-only.
