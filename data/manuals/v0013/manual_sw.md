> **Kanusho:** Hati hii imeundwa na kutafsiriwa na akili bandia (AI).
>
> **Disclaimer:** This documentation was created with artificial intelligence (AI) assistance.
>
> Marejeo ya kisheria ni **[GUIDE.md](https://github.com/zymbol-lang/interpreter)** kwenye hazina ya mkalimani.

---

# Mwongozo wa Zymbol-Lang

> **Imehaririwa kwa v0.0.13 — 2026-12-26**

**Zymbol-Lang** ni lugha ya programu ya ishara. Hakuna maneno katika sarufi yake — kila muundo ni ishara. Inafanya kazi sawa katika lugha yoyote ya binadamu.

- Hakuna `if`, `while`, `return` — tu `?`, `@`, `<~`
- Unicode kamili — vitambulishi katika lugha yoyote au emoji
- Haina tegemezi kwa lugha ya binadamu — msimbo ni sawa kila mahali

**Toleo la mkalimani**: v0.0.13 | **Ufikiaji wa majaribio**: 764/770 (injini nne zinakubaliana, 0 zinatofautiana)

---

## Vigezo na Viwianishi

```zymbol
x = 10              // kigezo kinachobadilika
PI := 3.14159       // kiwiashiria — kukipa tena thamani ni kosa la wakati wa utekelezaji
jina = "Aisha"
anafanya = #1       // mantiki kweli
👋 := "Habari"
```

> Herufi pamoja na alama yake ni jina moja, vyovyote ilivyochapwa: `й` kama nukta moja ya msimbo au mbili. Herufi zinazofanana kwa macho tu, `a` ya Kilatini na `а` ya Kisirili, ni majina mawili.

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

`°` (ishara ya digrii, U+00B0) huanzisha kigezo kiotomatiki kwa thamani yake isiyo na upande wakati wa matumizi ya kwanza:

```zymbol
nambari = [3, 1, 4, 1, 5]
@ n:nambari {
    °jumla += n
}
>> jumla ¶              // → 14
```

> `°kigezo` (kiambishi awali) huegesha juu ya kitanzi — matokeo yanasomeka baada ya `@`.
> `kigezo°` (kiambishi tamati) huegesha ndani ya kitanzi — hufa kitanzi kinapoisha.

Taarifa ambayo ni jina tu inasoma kigezo na kutupa thamani, kwa hivyo inaonya:

```zymbol
hesabu = 5
hesabu
```

Mkusanyaji anaonya hivi (ujumbe wake daima ni kwa Kiingereza):

```text
warning: this statement does nothing: 'hesabu' is read and discarded
  = help: remove it, or use it — `>> name ¶` to print it
```

Yaani: *«taarifa hii haifanyi chochote: 'hesabu' imesomwa na kutupwa»*.

---

## Aina za Data

| Aina | Herufi halisi | Lebo `#?` | Maelezo |
|------|---------------|-----------|---------|
| Nambari kamili | `42`, `-7` | `###` | Nambari kamili ya biti 64: ±(2⁶³ − 1) |
| Nambari sehemu | `3.14`, `1.5e10` | `##.` | IEEE-754 maradufu |
| Mfuatano | `"maandishi"` | `##"` | Uingizaji: `"Habari {jina}"` |
| Herufi | `'A'` | `##'` | Nukta moja ya msimbo ya Unicode |
| Mantiki | `#1`, `#0` | `##?` | SI nambari — `#1 ≠ 1` |
| Safu | `[1, 2, 3]` | `##]` | Aina moja, imechunguzwa |
| Mchanganyo uliotangazwa | `#[1, "mbili"]` | `##[` | Aina sawa na `[…]`, haichunguzwi |
| Tupeli | `(a, b)` | `##)` | Ya mahali, isiyobadilika |
| Kamusi | `#(x: 1, y: 2)` | `##(` | Ya ufunguo, inayobadilika |
| Kazi | rejeleo la kazi iliyopewa jina | `##()` | Daraja la kwanza; inaonyesha `<funct/N>` |
| Lambda | `x -> x * 2` | `##->` | Daraja la kwanza; inaonyesha `<lambd/N>` |
| Kitengo | `##_` | `##_` | Kutokuwepo — hakuna null |

```zymbol
>> 42#? ¶               // → (###, 2, 42)
>> [1, 2, 3]#? ¶        // → (##], 3, [1, 2, 3])
>> #(x: 1)#? ¶          // → (##(, 1, #(x: 1))
```

Nambari kamili inayotoka nje ya safu yake ni kosa linaloweza kukamatwa, kamwe sio kufunikwa kimya:

```zymbol
!? {
    >> (9223372036854775807 + 1) ¶
} :! ##Range {
    >> "nje ya safu" ¶ // → nje ya safu
}
```

`##_` ni jinsi programu inavyouliza ikiwa kitu hakipo:

```zymbol
hachocho() { }
thamani = hachocho()
>> (thamani == ##_) ¶     // → #1
```

---

## Pato na Ingizo

```zymbol
jina = "Aisha"
jumla = 3
>> "Habari" ¶             // → Habari
>> "a=" jina " b=" jumla ¶ // → a=Aisha b=3
>> jumla#? ¶            // → (###, 1, 3)
```

```zymbol
<< jina
<< "Ingiza jina lako: " jina
<< ###(4) "Umri: " umri
```

**Angalia umbo la ishara mbili.** `>>` inaelekeza nje: inatoa data kutoka kwenye programu. `<<` inaelekeza ndani: inaleta data ndani ya programu. Hakuna cha kukariri hapo — mshale unaonyesha mwelekeo ambao habari inasafiri, na wazo lile lile linarejea katika kila ishara inayosonga kitu.

> `¶` na `\\` ni mistari mipya sawa. `>>` haiongezi kamwe.
> Kibainishi cha aina kabla ya kichocheo kinathibitisha wakati wa kusoma na kuomba tena hadi thamani iwe halali:
> `##.` Nambari sehemu · `##.(T,D)` desimali · `###(N)` Nambari kamili · `##"(N)` maandishi · `##'` Herufi moja.

Katika kiwango cha juu cha faili, `<~` ni hali ya kutoka kwa programu:

```zymbol
>> "inaangalia" ¶      // → inaangalia
<~ 0
```

---

## Primitive za TUI

Viendeshaji vya kiolesura cha terminal kwa programu shirikishi. Nyingi zinahitaji kizuizi `>>| { }` (skrini mbadala + hali ghafi).

```zymbol
>>| {
    >>!
    >>~ (1, 1, 0, 10) > "Inaendesha"
    @~ 1000
    >>~ (2, 1) > "Imekamilika."
}
```

```zymbol
>>| {
    (safu, nguzo) = >>?
    >>~ (1, 1) > "Terminal: " safu " x " nguzo
    <<| kitufe
    >>~ (2, 1) > "Umebonyeza: " kitufe
}
```

```zymbol
>>| {
    @:vitufe {
        <<| kitufe, vibadili
        ? kitufe == 0d27 { @:vitufe! }
        >>~ (1, 1) > kitufe " " vibadili "   "
        >>~ (1, 5)
    }
}
```

Hapa unaweza kuona kwa nini ishara zinajumuishwa badala ya kuzidishwa. Tayari unajua kwamba `<<` ni ingizo na `?` inauliza bila kujitolea. Ishara moja tu ni mpya:

- `|` ni **kitengo kimoja**, si mkondo mzima.

Kwa hiyo, viendeshaji vyote viwili vya kibodi vinajisoma vyenyewe:

```text
<<        |             ?
ingizo    kitengo kimoja  bila kujitolea

<<|   chukua kitufe KIMOJA, na subiri hadi kiwe kipo
<<|?  angalia ikiwa kuna kitufe, na endelea ikiwa hakuna
```

Vivyo hivyo upande mwingine: `>>` inatuma, `>>!` inatuma **kwa nguvu** (inafuta skrini nzima), wakati `>>?` **inauliza** badala ya kuandika (terminal ni kubwa kiasi gani). Ishara iliyo upande wa kulia ndiyo inayobadilisha hali, na daima inakuja mwisho.

> `>>!` inafuta skrini. `>>?` inarudisha `(safu, nguzo)`. `@~ N` inalala kwa N millisecondi.
> `<<|` inasoma mbondezo mmoja (inazuia); `<<|?` inachunguza bila kuzuia (`'\0'` ikiwa hakuna).
> Vitufe vya mishale huja vimebainishwa kama `'↑' '↓' '←' '→'`; ESC ni nukta ya msimbo 27.
> Home, End, Page Up, Page Down, Delete na Shift+Tab huja kama `'⇱' '⇲' '⇞' '⇟' '⌦' '⇤'`, F1–F12 kama `'①'`–`'⑫'`, na mabadiliko ya ukubwa wa dirisha kama `'⤢'`: hapo uliza `>>?` tena.
> `<<| kitufe, vibadili` husoma pia vitufe vya kubadili: Shift `1`, Alt `2`, Ctrl `4`, vikijumlishwa.
> `>>~ (safu, nguzo)` isiyo na cha kuchapisha huonyesha kishale hapo; `>>~ (0, 0)` hukificha.
> Kinachochorwa hufika kwenye skrini kikiwa kizima, kwenye kusubiri kunakofuata. `@~ 0` hukionyesha sasa hivi, kabla ya hesabu ndefu.
> Tupeli ya pato lililowekwa mahali: `(safu, nguzo, BKS, mbele, nyuma)` — sehemu yoyote inaweza kuachwa kwa koma (`>>~ (,,, 196) > "nyekundu"`).
> Mask ya BKS: `1`=Nzito, `2`=Mlazo, `4`=Mstari chini. Paleti ya rangi 256 ya ANSI (`0`=nyeusi; nafasi iliyoachwa wazi=rangi ya terminal yenyewe).

---

## Viendeshaji

```zymbol
a = 10
b = 3
r1 = a + b    // 13
r2 = a - b    // 7
r3 = a * b    // 30
r4 = a / b    // 3.3333333333333335
r5 = a /! b   // 3  (mgawanyiko kamili)
r6 = a % b    // 1
r7 = a ^ b    // 1000
```

> `/` hutoa Nambari sehemu daima, hata mgawanyiko unapokuwa kamili: `6 / 2` huandika `3` nayo ni Nambari sehemu. `/!` hugawanya Nambari kamili mbili na kukata kuelekea sifuri; `%` ni kinachobaki.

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

> `==` haibadilishi kamwe: `"5" == 5` ni `#0`. Upangaji unabadilisha: `"5" > 4` ni `#1`, na `"४२" > 5` pia — maandishi ya nambari katika mwandiko wowote kati ya 69 yanalinganishwa kama nambari.
> Kazi ni sawa na yenyewe tu, kamwe si sawa na kazi nyingine yenye mwili sawa.

---

## Mifuatano

```zymbol
jina = "Aisha"
n = 42
>> "Habari " jina " una " n ¶ // → Habari Aisha una 42
maelezo = "Habari {jina}, una {n}"
>> maelezo ¶              // → Habari Aisha, una 42
```

```zymbol
s = "Habari dunia"
urefu = s$#                  // 12
kitabu = s$[1..6]             // "Habari"
ina = s$? "dunia"          // #1
sehemu = "a,b,c,d"$/ ','    // [a, b, c, d]
badilisha = s$~~["a":"o"]     // "Hobori dunio"
mstari = "─" $* 20
```

> `+` ni kwa nambari tu. Kwa mifuatano tumia ukaribu au uingizaji.
> `\{` na `\}` ni mabano halisi — kutoroka ni linganifu.
> Vikwepo ni `\n \t \r \0 \\ \' \" \{ \}`, vilevile katika Mfuatano na katika Herufi. Kingine chochote ni kosa: mkwaju wa nyuma unaokusudiwa programu nyingine huandikwa `\\`.

---

## Mtiririko wa Udhibiti

```zymbol
x = 7
? x > 100 {
    >> "kubwa" ¶
} _? x > 0 {
    >> "chanya" ¶     // → chanya
} _ {
    >> "hasi" ¶
}
```

Hapa kuna ishara mbili mpya, na ya tatu inayotokana na kuziweka pamoja:

- `?` ni **kuuliza**: inafungua sharti.
- `_` ni **kile ambacho hakijabainishwa**: tawi lililoachwa wakati hakuna swali lililolingana.
- `_?` ni zote mbili mfululizo: *ikiwa hakuna kilicholingana, uliza tena*.

Ndiyo sababu `_?` imeandikwa vile. Si ishara mpya ya kujifunza — ni `_` ikifuatiwa na `?`, na inamaanisha hasa kile ambavyo sehemu zake mbili zinamaanisha, zikisomwa kwa mpangilio.

> Mabano `{ }` ni **lazima** hata kwa taarifa moja.
> **Sharti ni Mantiki**, na hakuna kingine kinachosomwa kama hivyo: `? vitu { }` inakataliwa kabla programu haijaendeshwa. Uliza unachomaanisha — `? vitu$# > 0 { }`.

---

## Kulinganisha

```zymbol
alama = 85
daraja = ?? alama {
    90..100 => 'A'
    80..89  => 'B'
    _       => 'F'
}
>> daraja ¶              // → B
```

```zymbol
joto = -5
hali = ?? joto {
    < 0  => "barafu"
    < 20 => "baridi"
    _    => "moto"
}
>> hali ¶              // → barafu
```

Tayari unajua kwamba `?` ni "kuuliza". **`??` ni kuuliza mara nyingi**: kurudisha ishara, mahali popote katika lugha, ni kufanya mara nyingi kile ishara inafanya mara moja. `?` moja inajaribu sharti; `??` inajaribu dhidi ya orodha ya kesi.

Vibadala vinaunganishwa na `||`, na vinaweza kuchanganya aina za muundo:

```zymbol
kitufe = 'P'
kitendo = ?? kitufe {
    'p' || 'P' => "simamisha"
    < 0 || > 100 => "nje ya safu"
    _ => "imepuuzwa"
}
>> kitendo ¶             // → simamisha
```

---

## Vitanzi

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

> Kila mwisho wa masafa unaweza kuwa hesabu kamili: `@ i:a + 1..b - 1` huenda kutoka `a + 1` hadi `b - 1`.

```zymbol
n = 1
@ n <= 64 { n *= 2 }
>> n ¶                  // → 128
```

```zymbol
matunda = ["tufaha", "pea", "zabibu"]
@ t:matunda { >> t " " }
>> ¶                    // → tufaha pea zabibu
@ c:"Habari" { >> c "-" }
>> ¶                    // → H-a-b-a-r-i-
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
hesabu = 0
@:nje {
    hesabu++
    ? hesabu >= 3 { @:nje! }
}
>> hesabu ¶             // → 3
```

`@` ni ishara ya **wakati**: kila kitu kinachojirudia kinaishi ndani yake. Ili kukata wakati huo unaongeza ishara karibu nayo:

- `@!` — `!` ni **nguvu**: ondoka kwenye kitanzi sasa.
- `@>` — `>` inasukuma mbele: nenda kwenye zamu inayofuata.
- `@:nje!` — `:` **inafunga jina**, kwa hivyo hii inakata kitanzi *kinachoitwa* nje, si cha karibu zaidi.

Viendeshaji vitatu, na hakuna kilihitaji kukaririwa tofauti: ni `@` pamoja na ishara ambayo tayari inasema inachofanya.

> **Kibainishi ni hesabu au sharti.** `Nambari kamili` ni hesabu, inatathminiwa mara moja — `@ 0` inaendesha mwili mara sifuri. Kitu kingine chochote ni sharti. Hakuna ukweli: `@ []` na `@ 3.5` zinakataliwa. Ili kupitia mkusanyiko tumia `@ x:vitu`; kuhesabu, `@ vitu$#`.

---

## Kazi

```zymbol
ongeza(a, b) { <~ a + b }
>> ongeza(3, 4) ¶        // → 7
```

```zymbol
kipaguzi(n) {
    ? n <= 1 { <~ 1 }
    <~ n * kipaguzi(n - 1)
}
>> kipaguzi(5) ¶       // → 120
```

Kazi iliyopewa jina ni **nafasi inayojitosheleza**: inaona vigezo vyake na viwango vya kudumu vya faili, hakuna kingine. Thamani huingia ndani yake kama kigezo:

```zymbol
KIKOMO := 100
ndani(n) { <~ n < KIKOMO }
>> ndani(42) ¶         // → #1
```

```zymbol
kikomo = 100
chini(n, dari) { <~ n < dari }
>> chini(42, kikomo) ¶  // → #1
```

> Kusoma `kikomo` ndani ya mwili badala yake kunakataliwa kabla programu haijaendeshwa: *'kikomo' is read from outside this function* — «'kikomo' inasomwa kutoka nje ya kazi hii». Uandishi ndani ya mwito unabaki ndani.

Ishara mbili zinabadilisha hilo, na zote mbili zimeandikwa **katika sahihi na mahali pa kuuita**:

```zymbol
ongeza_hesabu(hesabu<~) { hesabu = hesabu + 1 }
jumla = 0
ongeza_hesabu(jumla<~)
>> jumla ¶              // → 1
```

> `p~` ni nakala ya kazi — mwili unaweza kuipa tena thamani na mwita anaendelea kuwa sawa.
> `p<~` ni kigezo cha pato — mabadiliko yanarudi. `ongeza_hesabu(jumla)` bila ishara ni kosa la maana: ufafanuzi na sahihi haziwezi kutengana.

---

## Lambda na Vifungo

```zymbol
mara_mbili = x -> x * 2
jumlisha = (a, b) -> a + b
>> mara_mbili(5) ¶          // → 10
>> jumlisha(3, 7) ¶          // → 10
```

```zymbol
ainisha = x -> {
    ? x > 0 { <~ "chanya" }
    _? x < 0 { <~ "hasi" }
    <~ "sifuri"
}
>> ainisha(-4) ¶         // → hasi
```

```zymbol
kipengele = 3
mara_tatu = x -> x * kipengele
>> mara_tatu(7) ¶          // → 21
```

```zymbol
unda_kiongeza(n) { <~ x -> x + n }
ongeza10 = unda_kiongeza(10)
>> ongeza10(5) ¶           // → 15
```

Lambda inaweza kuchukua hakuna vigezo kabisa:

```zymbol
jibu = () -> 42
>> jibu() ¶           // → 42
```

> Lambda haifungui mpaka wake yenyewe: inaona kile kilichopo mahali ilipoandikwa — vigezo vya faili katika kiwango cha faili, vigezo na vya ndani ndani ya kazi — na inavikamata **wakati inaundwa**.

---

## Safu

```zymbol
safu = [1, 2, 3, 4, 5]
>> safu[1] ¶       // → 1   kuorodhesha ni kwa msingi wa 1
>> safu[-1] ¶      // → 5   hasi inahesabu kutoka mwisho
>> safu$# ¶        // → 5   urefu
```

```zymbol
safu = [1, 2, 3]
>> (safu$+ 6) ¶          // → [1, 2, 3, 6]   ongeza
>> (safu$+[2] 99) ¶      // → [1, 99, 2, 3]  ingiza kwenye nafasi ya 2
>> (safu$- 3) ¶          // → [1, 2]         ondoa tukio la kwanza
>> (safu$-[1]) ¶         // → [2, 3]         ondoa kwenye faharasa 1
>> (safu$[1..2]) ¶       // → [1, 2]         kipande, ncha zote mbili zimeshirikishwa
>> (safu$[3..1]) ¶       // → [3, 2, 1]      kutoka juu hadi chini: inajengwa kinyume
>> (safu$? 3) ¶          // → #1             ina
```

Zote zinaanza na `$`, ishara ya **mkusanyiko**, na kuendelea na ishara inayosema kinachofanywa ndani yake: `#` ngapi, `+` ongeza, `-` ondoa, `?` uliza kama ipo. Na kama ilivyo kwa `??`, kurudisha ishara inamaanisha kuifanya kikamilifu: `$?` inauliza *kama* thamani ipo, `$??` inauliza *katika sehemu ngapi* na kuzirudisha zote.

```zymbol
safu = [3, 1, 2]
>> (safu$^+) ¶     // → [1, 2, 3]   kupanda
>> (safu$^-) ¶     // → [3, 2, 1]   kushuka
```

**Kanuni ya matokeo.** Kiendeshaji kimoja, na kile msimbo unaozunguka unachofanya nacho kinaamua: kikitumiwa, **kinajenga** na kuacha asili sawa; kikitupwa, **kinabadilisha**.

```zymbol
safu = [1, 2, 3]
nakala = safu[2]$~ 99
>> safu ¶                // → [1, 2, 3]
>> nakala ¶              // → [1, 99, 3]
safu[2]$~ 99
>> safu ¶                // → [1, 99, 3]
```

> **`=` kamwe haiandiki ndani ya mkusanyiko.** `safu[2] = 99` si umbo la Zymbol — `=` inatoa thamani kwa **JINA**. Kubadilisha sehemu ya mkusanyiko ni `$~`, katika kila mkusanyiko.

`[…]` ina aina moja na inachunguzwa; mchanganyo wa makusudi **unatangazwa** kwa `#[…]`:

```zymbol
mchanganyo = #[1, "mbili", #1]
>> mchanganyo ¶             // → [1, mbili, #1]
>> ([1, 2] == #[1, 2]) ¶ // → #1
```

---

## Uorodheshaji wa Vipimo Vingi

`>` inashuka kwenye muundo uliowekwa ndani. Kikundi kimoja cha mabano kinashughulikia kipengele kimoja, iwe kirefu kiasi gani.

```zymbol
m = [[1,2,3], [4,5,6], [7,8,9]]
>> m[2>3] ¶        // → 6   safu 2, nguzo 3
>> m[-1>-1] ¶      // → 9   safu ya mwisho, nguzo ya mwisho
```

```zymbol
m = [[1,2,3], [4,5,6], [7,8,9]]
>> m[1>1 ; 2>2 ; 3>3] ¶          // → [1, 5, 9]          bapa: mlalo
>> m[[1>1, 1>3] ; [3>1, 3>3]] ¶  // → [[1, 3], [7, 9]]   muundo: pembe
```

```zymbol
m = [[1,2,3], [4,5,6]]
>> (m[1>2]$~ 99) ¶      // → [[1, 99, 3], [4, 5, 6]]
```

> `m[1][2]` **si** umbo la Zymbol. Faharasa iliyounganishwa inakataliwa kwa kusoma na kuandika — kikundi kimoja cha mabano kwa kila ufikiaji, na `>` ndio kinachoenda kati ya hatua.

---

## Kamusi

Tupeli yenye sehemu zilizopewa majina ni kamusi, na tangu v0.0.9 imeandikwa `#(…)`.

```zymbol
mtu = #(jina: "Aisha", umri: 25)
>> mtu.jina ¶        // → Aisha
>> mtu["umri"] ¶    // → 25
```

```zymbol
mtu = #(jina: "Aisha", umri: 25)
sehemu = "jina"
>> mtu[sehemu] ¶     // → Aisha
```

Inabadilika, vifunguo vinaweza kuongezwa, na inaweza kupitiwa:

```zymbol
hisani = #(pea: 4)
hisani["tufaha"]$~ 10
@ k:hisani { >> k "=" hisani[k] " " }
>> ¶                    // → pea=4 tufaha=10
```

```zymbol
hisani = #(pea: 4, tufaha: 10)
@ (k, v):hisani { >> k ":" v " " }
>> ¶                    // → pea:4 tufaha:10
```

> `#()` ni kamusi tupu, ambayo `()` haikuweza kuwa — ingelazimika kuwa tupeli tupu pia. `(x: 1)` tupu inakataliwa kwa ujumbe huu: *a dictionary is written `#(…)`* — «kamusi imeandikwa `#(…)`».
> Kamusi inashughulikiwa kwa ufunguo, kamwe kwa nafasi, kwa hivyo `mtu[1]` ni kosa.
> Herufi halisi inayoandika ufunguo ule ule mara mbili, `#(a: 1, a: 2)`, inakataliwa kabla ya kuendeshwa.

---

## Tupeli

Tupeli ni vyombo vilivyopangwa **visivyobadilika** vinavyoshikilia thamani za aina tofauti.

```zymbol
nukta = (10, 20)
>> nukta[1] ¶           // → 10
data = (42, "Habari", #1, 3.14)
>> data[3] ¶            // → #1
```

```zymbol
t = (10, 20, 30)
t2 = t[2]$~ 999
>> t ¶                  // → (10, 20, 30)
>> t2 ¶                 // → (10, 999, 30)
```

> Jaribio lolote la kubadilisha tupeli mahali pake ni kosa, iwe kiendeshaji ni kipi — kutobadilika ni sifa ya thamani, si ubaguzi ndani ya kila `$`.

---

## Utenganishaji

```zymbol
safu = [10, 20, 30, 40, 50]
[a, b, c] = safu
>> a " " b " " c ¶      // → 10 20 [30, 40, 50]
```

```zymbol
safu = [10, 20, 30, 40, 50]
[kwanza, *baki] = safu
>> kwanza ¶            // → 10
>> baki ¶              // → [20, 30, 40, 50]
```

```zymbol
nukta = (100, 200)
(px, py) = nukta
>> px " " py ¶          // → 100 200
```

```zymbol
mtu = #(jina: "Ana", umri: 25)
#(jina: j, umri: u) = mtu
>> j " " u ¶            // → Ana 25
```

> Umbo la mabano limepigwa chapa: `[…]` inachukua safu, `(…)` tupeli, `#(…)` kamusi. Jina la mwisho **linachukua salio**, kwa hivyo utenganishaji haushindwi kamwe kwa urefu — `(a, b, c) = (1,2,3,4,5)` inatoa `c = (3,4,5)`, na `##_` wakati hakuna kilichobaki.

---

## Kazi za Daraja la Juu

```zymbol
nambari = [1, 2, 3, 4, 5]
>> (nambari$> (x -> x * 2)) ¶ // → [2, 4, 6, 8, 10]
>> (nambari$| (x -> x % 2 == 0)) ¶ // → [2, 4]
>> (nambari$< (0, (jumlisha, x) -> jumlisha + x)) ¶ // → 15
```

```zymbol
nambari = [1, 2, 3, 4, 5, 6]
mara_mbili(x) { <~ x * 2 }
kubwa(x) { <~ x > 3 }
>> (nambari$> mara_mbili) ¶    // → [2, 4, 6, 8, 10, 12]
>> (nambari$| kubwa) ¶    // → [4, 5, 6]
```

```zymbol
msingi = [#(jina: "Carla", umri: 28), #(jina: "Ana", umri: 25)]
kwa_umri = msingi$^ (a, b -> a.umri < b.umri)
>> kwa_umri[1].jina ¶     // → Ana
```

> Kazi iliyopewa jina inakwenda kwa HOF **bila mabano**: `nambari$> mara_mbili`. Kuandika `nambari$> (mara_mbili)` ni kosa la kuchanganua, kwa sababu `(` inafungua lambda.

---

## Kiendeshaji cha Bomba

```zymbol
mara_mbili = x -> x * 2
ongeza = (a, b) -> a + b
ongeza_moja = x -> x + 1
>> (5 |> mara_mbili(_)) ¶    // → 10
>> (10 |> ongeza(_, 5)) ¶  // → 15
>> (5 |> mara_mbili(_) |> ongeza_moja(_)) ¶ // → 11
```

---

## Kushughulikia Makosa

```zymbol
!? {
    x = 10 / 0
} :! ##Div {
    >> "kugawanya kwa sifuri" ¶  // → kugawanya kwa sifuri
} :! {
    >> "nyingine: " _err ¶
} :> {
    >> "inakimbia kila wakati" ¶        // → inakimbia kila wakati
}
```

| Aina | Wakati |
|------|--------|
| `##Div` | Kugawanya kwa sifuri |
| `##Index` | Faharasa nje ya mipaka |
| `##Key` | Ufunguo haupo kwenye kamusi |
| `##Range` | Nje ya safu ya nambari kamili |
| `##Type` | Kutolingana kwa aina |
| `##Parse` | Kuchanganua data |
| `##IO` | Faili / mfumo |
| `##Network` | Makosa ya mtandao |
| `##DB` | Hifadhidata |
| `##Time` | Tarehe ambayo haipo |
| `##Depth` | Zaidi ya miito 10 000 hai kwa wakati mmoja |
| `##Memory` | Programu ingeacha mfumo, au kikomo chake yenyewe, bila kumbukumbu |
| `##_` | Kosa lolote (linakamata yote) |

`!` ni ishara ya **kosa na nguvu**, na inasomwa sawa katika familia zote mbili: `$!` inauliza thamani ikiwa ni kosa; `$!!`, ikiwa ishara imerudishwa, inaeneza juu bila kuuliza.

> Kushindwa kwa maktaba ya kawaida kunarudi kama **thamani za makosa laini** ambazo unajaribu kwa `$!` au unakamata kwa `!?`, badala ya kukatisha. `$!!` inaeneza moja kwa mwita.

Programu hujenga thamani yake ya kosa kwa `##Aina("ujumbe")`, na tawi la ulinganifu `##Aina(m) =>` husoma ujumbe tena ndani ya `m`:

```zymbol
soma_kanuni(t) {
    ? t$# == 0 { <~ ##Parse("kanuni tupu") }
    <~ t
}
eleza(r) {
    <~ ?? r {
        ##Parse(ujumbe) => ("haikuweza kusomwa: " ujumbe)
        _               => ("kanuni: " r)
    }
}
>> eleza(soma_kanuni("")) ¶    // → haikuweza kusomwa: kanuni tupu
>> eleza(soma_kanuni("B3")) ¶  // → kanuni: B3
```

> Uandishi unaojenga kosa ndio huo huo unaolifungua. Ndio mchoro pekee unaounda jina, na unasimama peke yake katika tawi lake.

---

## Moduli

```zymbol
# hesabu {
    #> { ongeza, PI }

    PI := 3.14159
    ongeza(a, b) { <~ a + b }
}
```

```zymbol
<# ./hesabu => h

>> h::ongeza(5, 3) ¶
>> h.PI ¶
```

```zymbol
# maktaba_yangu {
    #> { ongeza_ndani => jumlisha }

    ongeza_ndani(a, b) { <~ a + b }
}
```

Ishara mbili za moduli ni wazo lile lile, sasa likitumika kwa faili: `#` ni kiwango cha **tamko** — kitu *ni nini*, si thamani yake — na mshale unasema mwelekeo ambao msimbo unasafiri:

```text
<#   mshale unaingia: ingiza, leta kutoka faili nyingine
#>   mshale unatoka: toa, toa kwa faili nyingine
```

Ishara ya mwelekeo daima inakaa kwenye ukingo unaoelekea mwelekeo inaonyesha. Ni sababu ile ile kwa nini `<~` inarudi kushoto (kutoka kwenye kazi) na `->` inaingia kulia (ndani ya mwili wa lambda).

> **Moduli inatangaza kile inachotoa.** Kizuizi `#>` ni lazima — kuiacha ni **E014**, na `#> { }` ni jinsi moduli inavyosema kwamba uso wake ni tupu. `::` inaita kazi, `.` inasoma kiwiashiria. Tu uingizaji, kizuizi cha kutoa, vianzilishi halisi na ufafanuzi wa kazi vinaweza kuonekana kwenye mwili wa moduli; kitu chochote kinachotekelezeka ni **E013**.

---

## Maktaba ya Kawaida

Moduli asili, zinazoingizwa kama nyingine yoyote:

| Moduli | Kazi |
|--------|------|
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

>> t::width("手番") ¶            // → 4   herufi mbili, nguzo nne
>> "|" t::center("go", 8) "|" ¶ // → |   go   |
```

```zymbol
<# std/time => T

siku = T::of(2026, 1, 31)
>> T::format(siku, "%Y-%m-%d") ¶ // → 2026-01-31
>> T::format(T::add(siku, 1, "month"), "%Y-%m-%d") ¶ // → 2026-02-28
```

```zymbol
<# std/text => tx

familia = "👨‍👩‍👧"
>> tx::upper("straße") ¶        // → STRASSE
>> familia$# ¶                   // → 5
>> tx::graphemes(familia)$# ¶    // → 1
```

```zymbol
<# std/io => io

io::write("kumbukumbu.txt", "moja\nmbili\ntatu\n")
ifuatayo = 0
@ ifuatayo <> -1 {
    (mistari, ifuatayo) = io::read_lines("kumbukumbu.txt", ifuatayo, 2)
    @ mstari:mistari { >> mstari " " }
}
>> ¶                            // → moja mbili tatu
io::delete("kumbukumbu.txt")
```

```zymbol
<# std/bits => b

>> b::and(12, 10) ¶             // → 8
>> b::shl(1, 10) ¶              // → 1024
>> b::from_be(b::to_be(258, 2)) ¶ // → 258
```

```zymbol
<# std/proc => p

p::start("hesabu", "wc", ["-l"])
p::write("hesabu", "a\nb\nc\n")
p::close_input("hesabu")
>> p::read("hesabu", 5000)       // → 3
p::stop("hesabu")
```

```zymbol
<# std/web => w

w::listen("api", "127.0.0.1", 8080)
@ {
    r = w::next("api", 1000)
    ? r == ##_ { @> }
    ? r.path == "/habari" {
        w::reply("api", r, 200, "Habari!")
    } _ {
        w::reply("api", r, 404, "hakuna hapa")
    }
}
```

```zymbol
<# std/net => net

r = net::request("GET", "http://127.0.0.1:8080/habari")
>> r.status " " r.body ¶        // → 200 Habari!
r = net::request("GET", "http://127.0.0.1:8080/x")
>> r.status " " r.body ¶        // → 404 hakuna hapa
```

> `std/term` inapima **nguzo za onyesho**, si herufi: CJK na emoji nyingi ni nguzo 2, kwa hivyo weka jedwali kwa `t::width`, kamwe `$#`.
> Katika `std/time` wakati ni millisecondi tangu enzi. Chini ya siku ni muda, kutoka siku na juu ni kalenda — kwa hivyo mwezi unaangukia siku ile ile ya mwezi, iliyobanwa. `tofauti(a, b)` ni `a - b`, kwa hivyo wakati wa mapema kwanza unatoa jibu hasi.
> `random::semilla(n)` hurekebisha mfuatano wa nasibu kuanzia hapo, ili uendeshaji urudiwe; `net::timeout(s)` huweka muda ambao ombi linaweza kuchukua, na kila ombi linaweza kutoa kikomo chake.
> `io::read_lines(njia, kuanzia, ngapi)` husoma faili ya ukubwa wowote kwa sehemu: hurudisha mistari na baiti ambapo unaofuata unaanzia, `-1` mwishoni. `tx::fold` ni ya kulinganisha bila kujali herufi kubwa au ndogo. `std/mem` hujibu kwa baiti; kwenye kivinjari ni `##IO` laini, kwa sababu ukurasa hauwezi kuzisoma.
> `std/proc` huanzisha programu nyingine na kuzungumza nayo inapoendeshwa. `read` husubiri si zaidi ya milisekunde ilizopewa, na programu hiyo nyingine huisha yako inapoisha.
> `std/web` huifanya programu kuwa huduma ya wavuti. `next` hutoa ombi linalofuata, au `##_` ikiwa hakuna lililofika katika muda huo, na `reply` hulijibu. Ombi ni kamusi: `method`, `path`, `query`, `headers`, `body`.
> `net::request` hutoa jibu zima — `status`, `headers`, `body` — na 404 ni jibu, si kosa. Mfano huandika kile ambacho huduma iliyo hapo juu hujibu inapoendeshwa.
> `std/proc` na `std/web` hazipo kwenye kivinjari.

---

## Kuendesha Programu

```bash
zymbol run programu.zy                    # VM ya rejista, injini chaguomsingi
zymbol run --tw programu.zy               # mkalimani wa mti
zymbol check programu.zy                  # makosa na maonyo, bila kuendesha
zymbol check --effects programu.zy        # + kila athari inayoweza kufikia, na faili na mstari
zymbol run --deny net,shell programu.zy   # inakataliwa kabla ya kuendesha chochote ikifikia mojawapo
zymbol run --timeout 10 programu.zy       # inasimamishwa baada ya sekunde 10, hali ya kutoka 124
zymbol run --max-memory 2GiB programu.zy  # si zaidi ya kumbukumbu hii
zymbol run --count programu.zy            # iligharimu kiasi gani, kwa vipimo ambavyo hakuna mashine inavyovibadilisha
```

> Athari ni `io` `net` `db` `time` `random` `mem` `shell` `sub` `stdin` `argv`, na `--deny` huangalia kila moduli ambayo programu inaagiza na kila faili inayoendesha. Ndiyo maana programu iliyoandikwa na mtu mwingine — au na wakala — inaweza kujaribiwa bila hofu: kile inachoweza kugusa kinajulikana kabla chochote hakijaendeshwa.
> **Kumbukumbu huangaliwa daima.** Programu ambayo ingeacha mfumo bila akiba yake — kubwa zaidi kati ya 256 MiB na 10 % ya RAM — hupata `##Memory` ambayo `!?` huinasa. Msimamizi huiweka katika `/etc/zymbol/zymbol.toml`.
> `std/proc` ni athari ya `shell`, na `std/web` ni `net`.

---

## Vifurushi

`.zyp` inaweka programu ya faili nyingi kwenye faili moja inayobebeka. Ni kumbukumbu ya **chanzo**, si binary, kwa hivyo inaendesha popote binary ya `zymbol` inapoendesha.

```bash
zymbol package mradi_wangu/ --script main.zy -o mradi_wangu.zyp
zymbol run mradi_wangu.zyp
```

> Kumbukumbu ina manifesto (`zyp.toml`) inayotangaza script zake za kuingia na toleo la injini inayohitaji. `zymbol run` inaiondoa kwenye saraka ya muda na kuiendesha kutoka hapo, kwa hivyo msimbo ni wa kutupwa wakati kile script inachoandika kinaanguka kwenye saraka yako halisi ya kazi. Sehemu ya kuchezea pia inapakia faili za `.zyp`.

---

## Aina za Nambari

Zymbol inaweza kuandika nambari katika **mwandiko 69 wa nambari za Unicode** — Devanagari, Kiarabu-Kihindi, Kithai, Kiklingoni pIqaD, nzito za hisabati, sehemu za LCD, na zaidi. Hali ni ya kimataifa kwa mchakato na inaathiri pato; hesabu haibadiliki.

```zymbol
#०९#    // Devanagari   (U+0966–U+096F)
#٠٩#    // Kiarabu-Kihindi (U+0660–U+0669)
#๐๙#    // Kithai         (U+0E50–U+0E59)
#09#    // weka upya kwa ASCII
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

Nambari kutoka mwandiko wowote unaoungwa mkono ni halali katika chanzo:

```zymbol
#०९#
@ i:१..५ { >> i " " }
>> ¶                    // → १ २ ३ ४ ५
#09#
```

Usomaji ni linganifu — nambari inaeleweka katika mwandiko wowote:

```zymbol
>> #|"४२"| ¶            // → 42
>> #|"७"| ¶             // → 7
```

> `#` daima ni ASCII, kwa hivyo `#0` inabaki tofauti kwa kuonekana kutoka kwa nambari sifuri katika kila mwandiko.
> `#,` na `#^` pia zinaandika nambari zao katika mwandiko amilifu, na vitenganishi vinafuata — lakini jozi haibadiliki kamwe: `,` inakusanya na `.` inagawanya, katika kila mwandiko.

---

## Viendeshaji vya Data

```zymbol
f = ##.42         // kwa Nambari sehemu
i = ###3.7        // kwa Nambari kamili, imezungushwa  → 4
t = ##!3.7        // kwa Nambari kamili, imekatwa  → 3
>> f " " i " " t ¶      // → 42 4 3
>> f#? ¶                // → (##., 2, 42)
```

> Nambari sehemu inachapishwa kama nambari, kamwe kama kipeo, na inatupa `.0` ya mwisho — `##.42` inaandika `42` na bado ni Nambari sehemu, kama `f#?` inavyoonyesha.

```zymbol
>> #|"42"| ¶       // → 42
>> #|"abc"| ¶      // → abc   salama: inarudisha ingizo bila kubadilika
>> #|'A'| ¶       // → 65    nukta ya msimbo ya Herufi
>> |65| ¶        // → A     Herufi ya nukta ya msimbo kamili
>> 0x|'A'| ¶       // → 0x41    msimbo wake ulioandikwa kwa heksi
>> 0b|65| ¶        // → 0b01000001
```

> Milango mitatu, mmoja kwa kila tokeo: `#|…|` hutoa **nambari**, mistari mitupu `|…|` hutoa **herufi**, na `0x|…|` `0d|…|` `0o|…|` `0b|…|` hutoa **maandishi** katika msingi huo. `#|'7'|` ni `55`, msimbo wa herufi; thamani ya tarakimu ni ya maandishi, `#|"7"|`.

```zymbol
pi = 3.14159265
>> #.2|pi| ¶       // → 3.14          zungusha hadi sehemu 2 za desimali
>> #!2|pi| ¶       // → 3.14          kata hadi sehemu 2 za desimali
>> #,|1234567| ¶   // → 1,234,567     vitenganishi vya maelfu
>> #^|12345.678| ¶ // → 1.2345678e4   nukuu ya kisayansi
```

```zymbol
>> 0x41 ¶        // → A   heksadesimali
>> 0b01000001 ¶  // → A   binary
>> 0o101 ¶       // → A   oktali
>> 0d65 ¶        // → A   desimali
```

> Herufi halisi ya msingi, msimbo wake uwe wowote, ni **herufi**: `0d65 == 'A'` ni `#1`, na `0d65 == 65` ni `#0`. Misingi yote minne inaandika herufi moja.

```zymbol
bafa = 0x00 $* 4
bafa[2]$~ 0xFF
@ baiti:bafa { >> 0x|baiti| " " }
>> ¶                    // → 0x00 0xFF 0x00 0x00
```

> Hakuna aina ya baiti: baiti ni Herufi `0x00`–`0xFF`, na bafa ni Mfuatano wa hizo.

---

## Ujumuishaji wa Shell

```zymbol
leo = <\ "date +%Y-%m-%d" \>
>> "Leo: " leo
```

```zymbol
pato = </"./kifaili_ndogo.zy"/>
>> pato
```

> `<\ … \>` inakamata stdout na stderr, ikiondoa mstari mpya wa mwisho.
> Kinachoandikwa katika amri kinafika kwenye shell kama kilivyo; **thamani** iliyowekwa ndani yake — `<\ "ls " folda \>` — inafika kama neno moja ndani ya alama za nukuu, kwa hivyo haiwezi kamwe kuwa sintaksia ya shell. Hati ndogo inapokea hoja zake yenyewe: `</ ./zana.zy --list />`.
> `>< args` inakamata hoja za mstari wa amri kama safu ya mifuatano.

---

## Mfano Kamili: FizzBuzz

```zymbol
ainisha(nambari) {
    ? nambari % 15 == 0 { <~ "FizzBuzz" }
    _? nambari % 3  == 0 { <~ "Fizz" }
    _? nambari % 5  == 0 { <~ "Buzz" }
    <~ nambari
}

@ i:1..20 { >> ainisha(i) ¶ }
// → 1 · 2 · Fizz · 4 · Buzz · Fizz · 7 · 8 · Fizz · Buzz · 11 · Fizz · 13 · 14 ·
//   FizzBuzz · 16 · 17 · Fizz · 19 · Buzz   (moja kwa kila mstari)
```

---

## Jinsi Ishara Zinavyojumuishwa

Umekuwa ukiona kitu kile kile katika mwongozo huu wote: **kiendeshaji si mchoro wa kukariri, ni ishara kadhaa mfululizo, na kila moja inachangia maana yake.** Sasa kwa kuwa unazijua zote, hapa ni muundo kamili.

Kwanza inakuja **tuko katika ulimwengu upi**:

| Ishara | Ulimwengu | Umeiona wapi |
|--------|-----------|--------------|
| `$` | mkusanyiko | `$#` `$+` `$?` `$^-` |
| `@` | wakati, kitu chochote kinachojirudia | `@!` `@>` `@~` |
| `#` | kitu *ni nini*, si thamani yake | `#?` `#(…)` `<#` `#>` |
| `>>` | nje ya programu | `>>` `>>!` `>>?` |
| `<<` | ndani ya programu | `<<` `<<\|` `<<\|?` |
| `?` | kuuliza, bila kujitolea | `?` `_?` `??` `$?` |
| `!` | nguvu, au kosa | `@!` `$!` `!?` |

Kisha inakuja **kinachofanywa hapo**: `+` ongeza, `-` ondoa, `^` panga, `~` badilisha, `#` hesabu, `|` kitengo kimoja, `:` funga jina.

Na kanuni mbili ambazo hazishindwi kamwe:

**Kurudisha ishara kunafanya iwe kamili.** `?` inauliza mara moja, `??` inajaribu kesi nyingi. `$?` inauliza ikiwa thamani ipo, `$??` inarudisha kila mahali ilipo. `!` inaashiria kosa, `!!` inaeneza bila kuuliza.

**Ishara ya hali daima inakuja mwisho.** Wakati `?` au `!` inaonekana kusema *jinsi* kitu kinavyofanywa — kwa kusita au kwa nguvu — ni ishara ya mwisho ya kiendeshaji: `$??`, `$!!`, `<<|?`, `@!`, `##!`, `>>!`, `>>?`, `@:nje!`. Hakuna kamwe operesheni baada yao.

Kitu cha vitendo kinatoka katika hilo: **mchanganyo ambao hujawahi kuona tayari una maana kabla ya kuiangalia.** Ikiwa `$` ni mkusanyiko na `^` ni mpangilio na `-` ni kinyume, basi `$^-` inapanga kushuka, na hakuna mtu aliyelazimika kukuambia.

Orodha nzima haifanyi kazi hivyo, na kusema hivyo ni bora kuliko kujifanya. Viendeshaji vingi vinajitenga vizuri. Sita vinajitenga lakini vinamaanisha zaidi ya sehemu zake: `!?` `:!` `:>` `|>` `::` `$++`. Na kumi lazima vikaririwe kwa kuwa havitengani kabisa: `¶` `><` `#1` `#0` `0x` `0b` `0o` `0d` `###` `°`.

> Kuhesabu zisizo wazi badala ya kudhani ni chache ni kwa makusudi: ndizo gharama halisi ya kukariri kwa lugha. Marejeo kamili — orodha, homografu zilizotangazwa, na kanuni ambazo kiendeshaji kipya lazima kitimize ili kuwepo — ni `SYMBOLS.md`, kwenye hazina ya mkalimani.

---

## Marejeo ya Ishara

| Ishara | Operesheni | Ishara | Operesheni |
|--------|------------|--------|------------|
| `=` | kigezo | `$#` | urefu |
| `:=` | kiwiashiria | `$+` | ongeza |
| `>>` | pato | `$+[i]` | ingiza kwenye faharasa (msingi 1) |
| `<<` | ingizo | `$-` | ondoa la kwanza kwa thamani |
| `¶` / `\\` | mstari mpya | `$--` | ondoa zote kwa thamani |
| `?` | ikiwa | `$-[i]` | ondoa kwenye faharasa (msingi 1) |
| `_?` | vinginevyo-ikiwa | `$-[i..j]` | ondoa masafa (msingi 1) |
| `_` | vinginevyo / mbadala | `$?` | ina |
| `??` | kulinganisha | `$??` | pata faharasa zote (msingi 1) |
| `\|\|` | muundo-au kwenye tawi la match | `$[s..e]` | kipande (msingi 1) |
| `@` | kitanzi | `$>` | ramani |
| `@ N { }` | kitanzi N mara | `$\|` | chuja |
| `@!` | vunja | `$<` | punguza |
| `@>` | endelea | `$/ kitenganishi` | gawanya mfuatano |
| `@:jina { }` | kitanzi chenye lebo | `$++ a b c` | jenga kwa kuunganisha |
| `@:jina!` | vunja lebo | `$~~[p:r]` | badilisha mfuatano |
| `@:jina>` | endelea lebo | `$*` | rudia mfuatano |
| `->` | lambda | `safu[i]$~ v` | UMBO PEKEE la kusasisha |
| `<~` | rudisha / kigezo cha pato | `~` | kigezo cha nakala ya kazi |
| `safu[i>j]` | faharasa ya urambazaji | `safu[p ; q]` | uchimbaji bapa |
| `$^+` | panga kupanda | `$^-` | panga kushuka |
| `$^` | panga kwa kilinganishi | `\|>` | bomba |
| `!?` | jaribu | `:!` | kamata |
| `:>` | hatimaye | `$!` | ni kosa |
| `$!!` | eneza kosa | `#1` / `#0` | kweli / si kweli |
| `##_` | Kitengo — kutokuwepo | `[…]` | safu, aina moja |
| `#[…]` | safu, mchanganyo uliotangazwa | `#(…)` | kamusi |
| `(…)` | tupeli ya mahali | `#()` | kamusi tupu |
| `<#` | ingiza | `#>` | toa |
| `#` | tangaza moduli | `::` | ita moduli |
| `.` | ufikiaji wa sehemu / kiwiashiria | `#?` | metadata ya aina |
| `#\|..\|` | changanua nambari | `##.` | badilisha kuwa Nambari sehemu |
| `###` | badilisha kuwa Nambari kamili (zungusha) | `##!` | badilisha kuwa Nambari kamili (kata) |
| `#.N\|..\|` | zungusha | `#!N\|..\|` | kata |
| `#,\|..\|` | vitenganishi vya maelfu | `#^\|..\|` | kisayansi |
| `#d0d9#` | badilisha hali ya nambari | `#09#` | weka upya kwa ASCII |
| `<\ ..\>` | tekeleza shell | `><` | hoja za CLI |
| `\ var` | haribu kigezo | `°x` / `x°` | ufafanuzi moto |
| `>>\|` | kizuizi cha TUI (skrini mbadala) | `>>~` | pato lililowekwa mahali |
| `>>!` | futa skrini | `>>?` | uliza ukubwa wa terminal |
| `<<\|` | mbondezo inayozuia | `<<\|?` | mbondezo isiyozuia |
| `@~ N` | lala N millisecondi | `0d` `0x` `0o` `0b` | herufi halisi za msingi |
| `/` | mgawanyiko, daima Nambari sehemu | `/!` | mgawanyiko kamili |
| `\|n\|` | msimbo hadi Herufi | `0x\|..\|` | maandishi katika msingi huo |
| `<<\| k, m` | mbondezo na vibadili vyake | `##Aina("m")` | jenga thamani ya kosa |

---

## Historia ya Mabadiliko

### v0.0.13 — Nambari na Huduma

- **Uvunjaji** `/` hutoa Nambari sehemu daima: `10 / 3` ni `3.3333333333333335`. Mgawanyiko kamili ni `/!`: `10 /! 3` ni `3`
- **Uvunjaji** `#.N` na `#!N` hufuata tarakimu kama zilivyoandikwa: `#.2|1.005|` ni `1.01`
- **Uvunjaji** Kosa ndani ya `:>` halifichi tena lile lililokuwa tayari linatoka
- **Ilibadilishwa** Nambari kamili hufika hadi ±(2⁶³ − 1), sahihi kabisa katika kila injini
- **Imeongezwa** `std/proc` — kuanzisha programu nyingine na kuzungumza nayo inapoendeshwa
- **Imeongezwa** `std/web` — programu inayojibu maombi ya wavuti
- **Imeongezwa** `net::request` — mbinu yoyote, na jibu zima: hali, vichwa na mwili
- **Injini** faili 764 kati ya 770 za mkusanyiko zinakubaliana kwenye injini zote nne, 0 zinatofautiana

### v0.0.12 — Alfa ya Umma: Terminal na Maandishi _(Desemba 2026)_

- **Uvunjaji** `##'n` na `##!` juu ya Herufi zimeondolewa: `|n|` hutoa herufi, `#|c|` msimbo wake
- **Uvunjaji** `#|'7'|` ni msimbo wa herufi, `55`; tarakimu ni `#|"7"|`
- **Uvunjaji** Kikwepo ambacho lugha haikijui ni kosa: mkwaju wa nyuma ni `\\`
- **Uvunjaji** `..` hufunga kwa ulegevu kuliko hesabu: `@ i:a + 1..b - 1`
- **Ilibadilishwa** Maandishi hupangwa kwa nukta ya msimbo kila mahali: `["10", "9"]$^+` ni `[10, 9]`
- **Ilibadilishwa** Ndani ya `>>|` skrini huonyesha fremu nzima; `@~ 0` huonyesha moja sasa hivi
- **Imeongezwa** `<<| kitufe, vibadili` husoma vibadili; Home, End, F1–F12 na mabadiliko ya ukubwa huja kama glifu
- **Imeongezwa** `>>~ (safu, nguzo)` pekee huonyesha kishale
- **Imeongezwa** `std/text`, `std/bits`, `std/mem`; `std/io` husoma na kuandika baiti, na husoma faili kubwa kwa sehemu
- **Imeongezwa** `##Memory` na `--max-memory` — programu haiwezi tena kuangusha mashine yake
- **Injini** faili 747 kati ya 753 za mkusanyiko zinakubaliana kwenye injini zote nne, 0 zinatofautiana

### v0.0.11 — Uboreshaji na Kinga _(Novemba 2026)_

- **Ilibadilishwa** `zymbol run` huendesha VM ya rejista; `--tw` huomba mkalimani wa mti
- **Uvunjaji** Thamani iliyowekwa katika `<\ … \>` hufika kwenye shell kama neno moja ndani ya alama za nukuu
- **Uvunjaji** Herufi halisi ya kamusi inayoandika ufunguo mara mbili inakataliwa
- **Uvunjaji** Opereta moja inatumika kwa operandi yake pamoja na kiambishi chake: `-v[1]` ni `-(v[1])`
- **Imeongezwa** `zymbol run --deny` na `zymbol check --effects` — kile ambacho programu inaweza kufikia, kinajulikana kabla ya kuendeshwa
- **Imeongezwa** `zymbol run --timeout` — programu inayosimamishwa baada ya sekunde zilizowekwa
- **Imeongezwa** `##Depth` — zaidi ya miito 10 000 hai ni kosa linaloweza kunaswa, si ajali
- **Imeongezwa** `random::semilla(n)` hurudia uendeshaji; `std/net` inakubali kikomo cha muda
- **Injini** faili 708 kati ya 714 za mkusanyiko zinakubaliana kwenye injini zote tatu, 0 zinatofautiana

### v0.0.10 — Toleo la Upimaji _(Oktoba 2026)_

- **Uvunjaji** Kazi iliyopewa jina huona vigezo vyake tu na viwango vya kudumu vya faili — usomaji wa vigezo vya faili wa v0.0.9 umeondolewa
- **Uvunjaji** Sharti ni Mantiki na si kingine — hakuna tena ukweli fiche popote
- **Uvunjaji** Mchoro wa kamusi unaandikwa `#(…)` pande zote mbili za `=` na katika kichwa cha kitanzi
- **Uvunjaji** Lakabu ya moduli si thamani: `x = M` inakataliwa
- **Imeongezwa** `##Aina("ujumbe")` hujenga thamani ya kosa; `##Aina(m) =>` huisoma tena
- **Imeongezwa** `##'expr` — kutoka nukta ya msimbo kamili hadi herufi yake
- **Imeongezwa** Kipande kilichoandikwa kutoka juu hadi chini kinajengwa kinyume: `a$[3..1]`
- **Imeongezwa** Hati ndogo inapokea hoja zake yenyewe: `</ app.zy --list />`
- **Imeongezwa** `zymbol run --count` — programu iligharimu kiasi gani, sawa kila uendeshaji
- **Imeongezwa** `zymbol run --keys` — programu ya skrini nzima iliyojaribiwa bila terminal

### v0.0.9 — Mikusanyiko Imeamua _(Septemba 2026)_

- **Uvunjaji** Kamusi ina nukuu yake mwenyewe: `#(ufunguo: thamani)`. `(x: 1)` tupu inakataliwa, na `#()` ni kamusi tupu — ambayo `()` haikuweza kamwe kuwa
- **Uvunjaji** Ugawaji wa faharasa umeondolewa: `safu[i] = v` na aina zote za mchanganyiko. `=` inatoa thamani kwa **JINA**; kubadilisha sehemu ya mkusanyiko ni `$~`
- **Uvunjaji** Faharasa iliyounganishwa `m[i][j]` inakataliwa kwa kusoma na kuandika — `>` ndio kinachoenda kati ya hatua
- **Uvunjaji** Moduli lazima itangaze kile inachotoa (**E014**); `#> { }` ni jinsi moduli inavyosema uso wake ni tupu
- **Uvunjaji** Kibainishi cha kitanzi ni hesabu au sharti — hakuna ukweli. `@ []` na `@ 3.5` zinakataliwa
- **Imeongezwa** `##_` — herufi halisi ya Kitengo, na jinsi programu inavyouliza ikiwa kitu hakipo
- **Imeongezwa** `#[…]` — safu ambayo mchanganyiko wa aina za vipengele umetangazwa
- **Imeongezwa** `#?` inatofautisha mikusanyiko minne: `##]` `##[` `##)` `##(`
- **Imeongezwa** `std/time` — saa na kalenda ya kiraia, na maeneo ya saa na hesabu ya kalenda
- **Imeongezwa** `<~>` katika kiwango cha juu ni hali ya kutoka kwa programu
- **Imeongezwa** `@ (k, v):jozi` — muundo katika kichwa cha kitanzi
- **Imeongezwa** `#|c|` inasoma nambari katika mwandiko wowote kati ya 69; `#,` na `#^` zinaandika katika amilifu
- **Ilibadilishwa** `Nambari kamili` ni nambari kamili salama, ±(2⁵³ − 1), inafungwa wakati wa kushindwa katika kila injini
- **Ilibadilishwa** Kazi iliyopewa jina inasoma vigezo vya faili wakati wa kuitwa, kwa thamani
- **Ilibadilishwa** Taarifa inayosoma jina tu inaonya badala ya kupita kimya
- **Injini** 660 kati ya faili 666 za mkusanyiko zinakubaliana kwenye injini zote tatu, 0 zinatofautiana

### v0.0.8 — Kujiachilia, `std/term` na Vifurushi _(Agosti 2026)_

- **Imeongezwa** Uharibifu wa kiotomatiki wakati wa matumizi ya mwisho — usioonekana; unapunguza tu kumbukumbu ya kilele
- **Imeongezwa** `std/term` — vipimo vya onyesho katika nguzo za terminal
- **Imeongezwa** `##!` kwenye `Herufi` — nukta yake ya msimbo ya Unicode
- **Imeongezwa** Muundo-au katika match: `'p' || 'P' => …`, vibadala vya aina yoyote katika tawi moja
- **Imeongezwa** Vifurushi vya Zymbol (`.zyp`) — `zymbol package` / `zymbol run pkg.zyp`
- **Imeongezwa** `<~>` kwenye mahali pa kuuita ni lazima pale mwita anapotangaza kigezo cha pato
- **Imerekebishwa** Usawa wa mfumo wa moduli kwenye VM ya rejista

### v0.0.7 — Maktaba ya Kawaida Asili _(Julai 2026)_

- **Imeongezwa** `std/json`, `std/io`, `std/net`, `std/db` (ODBC) — zote zikiwa na thamani za makosa laini
- **Imeongezwa** Ingizo lililopigwa chapa/kuthibitishwa: `<< ##.(5,2) "bei: " b`
- **Imeongezwa** Viendeshaji vya kiambishi tamati moja kwa moja kwenye `>>` — hakuna mabano yanayohitajika
- **Ilibadilishwa** Kiumbizi kinachofunga wakati wa kushindwa: kinakataa kuandika pato ambalo haliwezi kusoma tena

### v0.0.6 — Uboreshaji na Maktaba ya Kisayansi _(Juni 2026)_

- **Uvunjaji** `=>` inachukua nafasi ya `:` kwenye matawi ya match na `<=` kwenye majina mbadala ya uingizaji/utoaji
- **Imeongezwa** `std/math` na `std/random`
- **Imeongezwa** Kusasisha kamusi kwa ufunguo: `d["k"]$~ thamani`

### v0.0.5 — Primitive za TUI na Ufafanuzi Moto _(Mei 2026)_

- **Imeongezwa** Kizuizi cha TUI `>>| { }`, pato lililowekwa mahali `>>~`, ingizo la kitufe `<<|` na `<<|?`
- **Imeongezwa** `>>!` futa skrini, `>>?` ukubwa wa terminal, `@~ N` lala
- **Imeongezwa** Ufafanuzi moto `°x` / `x°`, na kurudia mfuatano `$*`

### v0.0.4 — Uorodheshaji wa Msingi 1 na Kazi za Daraja la Kwanza _(Aprili 2026)_

- **Uvunjaji** Uorodheshaji wote ni **wa msingi 1** — `safu[1]` ni kipengele cha kwanza
- **Imeongezwa** Kazi zilizopewa jina kama thamani za daraja la kwanza; sintaksia ya kizuizi cha moduli `# jina { }`
- **Imeongezwa** Uorodheshaji wa vipimo vingi `safu[i>j>k]` na uchimbaji bapa `safu[p ; q]`

### v0.0.3 — Mifumo ya Nambari za Unicode _(Aprili 2026)_

- **Imeongezwa** Vizuizi 69 vya nambari za Unicode na ishara ya kubadili hali `#d0d9#`
- **Imeongezwa** Herufi halisi za mantiki katika mwandiko wowote — `#१` / `#०`

### v0.0.2 — Usanifu Upya wa API ya Mikusanyiko _(Machi 2026)_

- **Imeongezwa** Familia ya viendeshaji `$` kwa safu na mifuatano
- **Imeongezwa** Ugawaji wa utenganishaji, na faharasa hasi

### v0.0.1 — Toleo la Kwanza la Umma _(Machi 2026)_

- Mkalimani wa kutembea mti + VM ya rejista (`--vm`)
- Miundo yote ya msingi: `?` `@` `<~` `->` `>>` `<<` `¶` `??`
- Vitambulishi kamili vya Unicode, mfumo wa moduli, lambda, vifungo, kushughulikia makosa
- REPL, LSP, kiendelezi cha VS Code, kiumbizi (`zymbol fmt`)

---

_Zymbol-Lang — Ishara. Ulimwenguni. Isiyobadilika._

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---

**Leseni:** mwongozo huu una leseni chini ya [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) — © 2024-2026 Zymbol-Lang Team. Maandishi kamili: `LICENSE-CC-BY-SA-4.0` kwenye <https://github.com/zymbol-lang/web>. Mkalimani na injini ya kivinjari (`zymbol.js`) ni kazi tofauti, zilizo na leseni ya AGPL-3.0-only.
