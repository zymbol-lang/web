> **Sorumluluk Reddi:** Bu belge yapay zeka (AI) tarafından oluşturulmuş ve çevrilmiştir.
>
> **Disclaimer:** This documentation was created with artificial intelligence (AI) assistance.
>
> Kanonik referans, yorumlayıcı deposundaki **[GUIDE.md](https://github.com/zymbol-lang/interpreter)** adresindedir.

---

# Zymbol-Lang Kılavuzu

> **v0.0.13 için gözden geçirildi — 2026-12-26**

**Zymbol-Lang** sembolik bir programlama dilidir. Dilbilgisinde hiç kelime yoktur — her yapı bir semboldür. Her insan dilinde aynı şekilde çalışır.

- `if`, `while`, `return` yok — sadece `?`, `@`, `<~`
- Tam Unicode — herhangi bir dilde veya emojide tanımlayıcılar
- İnsan dilinden bağımsız — kod her yerde aynıdır

**Yorumlayıcı sürümü**: v0.0.13 | **Test kapsamı**: 764/770 (dört motor aynı fikirde, 0 ayrışıyor)

---

## Değişkenler ve Sabitler

```zymbol
x = 10              // değiştirilebilir değişken
PI := 3.14159       // sabit — yeniden atama çalışma zamanı hatasıdır
isim = "Ali"
etkin = #1          // boolean doğru
👋 := "Merhaba"
```

> İşaretiyle birlikte bir harf, nasıl yazılmış olursa olsun tek bir addır: `й` ister bir kod noktası ister iki olsun. Yalnızca birbirine benzeyen harfler, Latin `a` ile Kiril `а`, iki ayrı addır.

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

`°` (derece işareti, U+00B0) bir değişkeni ilk kullanımda nötr değerine otomatik olarak başlatır:

```zymbol
sayılar = [3, 1, 4, 1, 5]
@ n:sayılar {
    °toplam += n
}
>> toplam ¶              // → 14
```

> `°değişken` (önek) döngünün üzerine sabitlenir — sonuç `@`'dan sonra okunabilir.
> `değişken°` (sonek) döngünün içine sabitlenir — döngü bittiğinde ölür.

Yalnızca bir isimden oluşan bir ifade, değişkeni okur ve değeri atar, bu nedenle uyarır:

```zymbol
sayac = 5
sayac
```

Derleyici şu şekilde uyarır (mesajları her zaman İngilizcedir):

```text
warning: this statement does nothing: 'sayac' is read and discarded
  = help: remove it, or use it — `>> name ¶` to print it
```

Anlamı: *«bu ifade hiçbir şey yapmaz: 'sayac' okundu ve atıldı»*.

---

## Veri Tipleri

| Tip | Literal | `#?` Etiketi | Notlar |
|------|---------|--------------|--------|
| Tam sayı | `42`, `-7` | `###` | 64 bitlik tam sayı: ±(2⁶³ − 1) |
| Kayan nokta | `3.14`, `1.5e10` | `##.` | IEEE-754 çift |
| Dizi | `"metin"` | `##"` | Yerleştirme: `"Merhaba {isim}"` |
| Karakter | `'A'` | `##'` | Bir Unicode kod noktası |
| Boolean | `#1`, `#0` | `##?` | Sayısal DEĞİL — `#1 ≠ 1` |
| Dizi | `[1, 2, 3]` | `##]` | Tek tip, kontrol edildi |
| Bildirilmiş karışım | `#[1, "iki"]` | `##[` | `[…]` ile aynı tip, kontrol yok |
| Demet | `(a, b)` | `##)` | Konumsal, değişmez |
| Sözlük | `#(x: 1, y: 2)` | `##(` | Anahtarlı, değiştirilebilir |
| Fonksiyon | adlandırılmış fonksiyon referansı | `##()` | Birinci sınıf; gösterir `<funct/N>` |
| Lambda | `x -> x * 2` | `##->` | Birinci sınıf; gösterir `<lambd/N>` |
| Birim | `##_` | `##_` | Yokluk — null yoktur |

```zymbol
>> 42#? ¶               // → (###, 2, 42)
>> [1, 2, 3]#? ¶        // → (##], 3, [1, 2, 3])
>> #(x: 1)#? ¶          // → (##(, 1, #(x: 1))
```

Kendi aralığının dışına çıkan bir tam sayı, yakalanabilir bir hatadır, asla sessiz bir sarma değildir:

```zymbol
!? {
    >> (9223372036854775807 + 1) ¶
} :! ##Range {
    >> "aralık dışı" ¶ // → aralık dışı
}
```

`##_`, bir programın bir şeyin var olup olmadığını sorma şeklidir:

```zymbol
hiçbir_şey() { }
değer = hiçbir_şey()
>> (değer == ##_) ¶     // → #1
```

---

## Çıktı ve Girdi

```zymbol
isim = "Ali"
toplam = 3
>> "Merhaba" ¶             // → Merhaba
>> "a=" isim " b=" toplam ¶ // → a=Ali b=3
>> toplam#? ¶            // → (###, 1, 3)
```

```zymbol
<< isim
<< "Adınızı girin: " isim
<< ###(4) "Yaş: " yaş
```

**İki işaretin şekline bakın.** `>>` dışarıyı işaret eder: verileri programdan dışarı çıkarır. `<<` içeriyi işaret eder: verileri programa getirir. Orada hatırlanacak bir şey yok — ok, bilginin hangi yöne gittiğini gösterir ve aynı fikir, bir şeyi hareket ettiren her işarette geri gelir.

> `¶` ve `\\` eşdeğer yeni satırlardır. `>>` asla bir tane eklemez.
> İstemden önceki tip belirteci, okurken doğrular ve değer geçerli olana kadar tekrar ister:
> `##.` Kayan nokta · `##.(T,D)` ondalık · `###(N)` Tam sayı · `##"(N)` metin · `##'` bir Karakter.

Bir dosyanın en üst seviyesinde, `<~` programın çıkış durumudur:

```zymbol
>> "kontrol ediliyor" ¶      // → kontrol ediliyor
<~ 0
```

---

## TUI İlkelleri

Etkileşimli programlar için terminal UI operatörleri. Çoğu `>>| { }` bloğu gerektirir (alternatif ekran + ham mod).

```zymbol
>>| {
    >>!
    >>~ (1, 1, 0, 10) > "Çalışıyor"
    @~ 1000
    >>~ (2, 1) > "Tamamlandı."
}
```

```zymbol
>>| {
    (satırlar, sütunlar) = >>?
    >>~ (1, 1) > "Terminal: " satırlar " x " sütunlar
    <<| tuş
    >>~ (2, 1) > "Basıldı: " tuş
}
```

```zymbol
>>| {
    @:tuşlar {
        <<| tuş, değiştirici
        ? tuş == 0d27 { @:tuşlar! }
        >>~ (1, 1) > tuş " " değiştirici "   "
        >>~ (1, 5)
    }
}
```

İşte işaretlerin neden çarpılmak yerine birleştirildiğini görebilirsiniz. Zaten `<<`'in girdi olduğunu ve `?`'nin taahhüt etmeden sorduğunu biliyorsunuz. Sadece bir işaret yeni:

- `|` **tek bir birimdir**, tüm akış değil.

Bununla, her iki klavye operatörü de kendilerini okur:

```text
<<        |             ?
girdi     tek birim     taahhüt etmeden

<<|   BİR tuş alın ve bir tuş gelene kadar bekleyin
<<|?  BİR tuş var mı bakın ve yoksa devam edin
```

Diğer tarafta da aynı: `>>` gönderir, `>>!` **zorla** gönderir (tüm ekranı temizler), `>>?` ise yazmak yerine **sorar** (terminal ne kadar büyük). Sağdaki işaret, modu değiştiren işarettir ve her zaman sonra gelir.

> `>>!` ekranı temizler. `>>?` `(satırlar, sütunlar)` döndürür. `@~ N` N milisaniye uyur.
> `<<|` bir tuş vuruşu okur (engelleyici); `<<|?` engellemeden yoklar (`'\0'` yoksa).
> Ok tuşları `'↑' '↓' '←' '→'` olarak çözülür; ESC kod noktası 27'dir.
> Home, End, Page Up, Page Down, Delete ve Shift+Tab `'⇱' '⇲' '⇞' '⇟' '⌦' '⇤'` olarak, F1–F12 `'①'`–`'⑫'` olarak, pencere boyutundaki bir değişiklik de `'⤢'` olarak gelir: o zaman `>>?` ile yeniden sorun.
> `<<| tuş, değiştirici` değiştirici tuşları da okur: Shift `1`, Alt `2`, Ctrl `4`, toplanarak.
> Yazdıracak bir şeyi olmayan `>>~ (satır, sütun)` imleci orada gösterir; `>>~ (0, 0)` onu gizler.
> Çizilen şey ekrana bir bütün olarak, bir sonraki beklemede ulaşır. `@~ 0` onu hemen, uzun bir hesaplamadan önce gösterir.
> Konumlandırılmış çıktı demeti: `(satır, sütun, BKS, ön, arka)` — herhangi bir yuva virgülle atlanabilir (`>>~ (,,, 196) > "kırmızı"`).
> BKS bit maskesi: `1`=Kalın, `2`=İtalik, `4`=Altı çizili. ANSI 256 renk paleti (`0`=siyah; boş bırakılan yer=terminalin kendi rengi).

---

## Operatörler

```zymbol
a = 10
b = 3
s1 = a + b    // 13
s2 = a - b    // 7
s3 = a * b    // 30
s4 = a / b    // 3.3333333333333335
s5 = a /! b   // 3  (tam sayı bölmesi)
s6 = a % b    // 1
s7 = a ^ b    // 1000
```

> `/`, bölme tam çıksa bile her zaman Kayan nokta verir: `6 / 2` `3` yazdırır ve bir Kayan noktadır. `/!` iki Tam sayıyı böler ve sıfıra doğru keser; `%` ise geriye kalandır.

```zymbol
a = 10
b = 3
k1 = a == b    // #0
k2 = a <> b    // #1
k3 = a < b     // #0
k4 = a >= b    // #1
m1 = #1 && #0  // #0
m2 = !#1       // #0
```

> `==` asla zorlamaz: `"5" == 5` `#0`'dır. Sıralama zorlar: `"5" > 4` `#1`'dir ve `"४२" > 5` da öyle — 69 yazı sisteminden herhangi birindeki sayısal metin, sayı olarak karşılaştırılır.
> Bir fonksiyon yalnızca kendisine eşittir, asla aynı gövdeye sahip başka bir fonksiyona eşit değildir.

---

## Dizgiler

```zymbol
isim = "Ali"
n = 42
>> "Merhaba " isim " sizde " n " var" ¶ // → Merhaba Ali sizde 42 var
açıklama = "Merhaba {isim}, sizde {n} var"
>> açıklama ¶              // → Merhaba Ali, sizde 42 var
```

```zymbol
s = "Merhaba dünya"
uzunluk = s$#                  // 13
alt = s$[1..7]             // "Merhaba"
içerir = s$? "dünya"          // #1
parçalar = "a,b,c,d"$/ ','    // [a, b, c, d]
değiştir = s$~~["a":"e"]        // "Merhebe dünye"
çizgi = "─" $* 20
```

> `+` yalnızca sayılar içindir. Dizgiler için yan yana koyma veya yerleştirme kullanın.
> `\{` ve `\}` değişmez küme parantezleridir — kaçış simetriktir.
> Kaçışlar `\n \t \r \0 \\ \' \" \{ \}` şeklindedir ve Dizide de Karakterde de aynıdır. Başka her kaçış hatadır: başka bir program için yazılan ters eğik çizgi `\\` olarak yazılır.

---

## Kontrol Akışı

```zymbol
x = 7
? x > 100 {
    >> "büyük" ¶
} _? x > 0 {
    >> "pozitif" ¶     // → pozitif
} _ {
    >> "negatif" ¶
}
```

Burada iki yeni işaret var ve üçüncüsü onları bir araya getirmekten geliyor:

- `?` **sormaktır**: bir koşul açar.
- `_` **belirtilmeyen şeydir**: hiçbir soru eşleşmediğinde kalan dal.
- `_?` ikisi arka arkaya: *hiçbir şey eşleşmediyse, tekrar sor*.

`_?`'nin bu şekilde yazılmasının nedeni budur. Öğrenilecek yeni bir sembol değil — `_`'nin ardından `?` gelir ve iki parçasının sırayla okunduğunda anlamına geldiği şeyi tam olarak ifade eder.

> Süslü parantezler `{ }` tek bir ifade için bile **zorunludur**.
> **Bir koşul Boolean'dır** ve başka hiçbir şey Boolean olarak okunmaz: `? ögeler { }` program çalışmadan önce reddedilir. Ne demek istediğinizi sorun — `? ögeler$# > 0 { }`.

---

## Eşleştirme

```zymbol
puan = 85
not = ?? puan {
    90..100 => 'A'
    80..89  => 'B'
    _       => 'F'
}
>> not ¶              // → B
```

```zymbol
sıcaklık = -5
durum = ?? sıcaklık {
    < 0  => "buz"
    < 20 => "soğuk"
    _    => "sıcak"
}
>> durum ¶              // → buz
```

`?`'nin "sormak" olduğunu zaten biliyorsunuz. **`??` defalarca sormaktır**: bir işareti ikiye katlamak, dilin herhangi bir yerinde, işaretin bir kez yaptığını birkaç kez yapmaktır. Bir `?` bir koşulu test eder; `??` bir dizi duruma karşı test eder.

Alternatifler `||` ile birleşir ve desen türlerini karıştırabilirler:

```zymbol
tuş = 'P'
eylem = ?? tuş {
    'p' || 'P' => "duraklat"
    < 0 || > 100 => "aralık dışı"
    _ => "yoksayıldı"
}
>> eylem ¶             // → duraklat
```

---

## Döngüler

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

> Bir aralığın her ucu tam bir hesaplama olabilir: `@ i:a + 1..b - 1`, `a + 1` değerinden `b - 1` değerine kadar gider.

```zymbol
n = 1
@ n <= 64 { n *= 2 }
>> n ¶                  // → 128
```

```zymbol
meyveler = ["elma", "armut", "üzüm"]
@ m:meyveler { >> m " " }
>> ¶                    // → elma armut üzüm
@ c:"Merhaba" { >> c "-" }
>> ¶                    // → M-e-r-h-a-b-a-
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
sayac = 0
@:dış {
    sayac++
    ? sayac >= 3 { @:dış! }
}
>> sayac ¶             // → 3
```

`@` **zamanın** işaretidir: tekrarlanan her şey onun içinde yaşar. Bu zamanı kesmek için yanına bir işaret eklersiniz:

- `@!` — `!` **kuvvettir**: döngüyü şimdi terk et.
- `@>` — `>` ileri iter: sonraki tura geç.
- `@:dış!` — `:` **bir isim bağlar**, bu nedenle bu, *dış* adlı döngüyü keser, en yakın olanı değil.

Üç operatör ve hiçbirinin ayrıca ezberlenmesi gerekmedi: bunlar `@` artı ne yaptığını zaten söyleyen bir işarettir.

> **Bir belirteç bir sayı veya koşuldur.** Bir `Tam sayı` bir sayıdır, bir kez değerlendirilir — `@ 0` gövdeyi sıfır kez çalıştırır. Diğer her şey bir koşuldur. Doğruluk yoktur: `@ []` ve `@ 3.5` reddedilir. Bir koleksiyonu dolaşmak için `@ x:öğeler` kullanın; saymak için `@ öğeler$#`.

---

## Fonksiyonlar

```zymbol
topla(a, b) { <~ a + b }
>> topla(3, 4) ¶        // → 7
```

```zymbol
faktöriyel(n) {
    ? n <= 1 { <~ 1 }
    <~ n * faktöriyel(n - 1)
}
>> faktöriyel(5) ¶       // → 120
```

Adlandırılmış bir fonksiyon **kendi içine kapalı bir alandır**: yalnızca parametrelerini ve dosyanın sabitlerini görür, başka hiçbir şey görmez. Bir değer içeri parametre olarak girer:

```zymbol
TAVAN := 100
içinde(n) { <~ n < TAVAN }
>> içinde(42) ¶         // → #1
```

```zymbol
sınır = 100
altında(n, üst) { <~ n < üst }
>> altında(42, sınır) ¶ // → #1
```

> Bunun yerine gövdenin içinde `sınır` okumak, program çalışmadan önce reddedilir: *'sınır' is read from outside this function* — «'sınır' bu fonksiyonun dışından okunuyor». Çağrının içindeki bir yazma işlemi içeride kalır.

İki işaret bunu değiştirir ve her ikisi de **imzada ve çağrı sitesinde** yazılır:

```zymbol
arttır(sayaç<~) { sayaç = sayaç + 1 }
toplam = 0
arttır(toplam<~)
>> toplam ¶              // → 1
```

> `p~` bir çalışma kopyasıdır — gövde onu yeniden atayabilir ve çağıran etkilenmez.
> `p<~` bir çıktı parametresidir — değişiklik geri gider. İşaretsiz `arttır(toplam)` anlamsal bir hatadır: ek açıklama ve imza ayrılamaz.

---

## Lambda'lar ve Kapanışlar

```zymbol
iki_kat = x -> x * 2
topla = (a, b) -> a + b
>> iki_kat(5) ¶          // → 10
>> topla(3, 7) ¶          // → 10
```

```zymbol
sınıflandır = x -> {
    ? x > 0 { <~ "pozitif" }
    _? x < 0 { <~ "negatif" }
    <~ "sıfır"
}
>> sınıflandır(-4) ¶         // → negatif
```

```zymbol
çarpan = 3
üç_kat = x -> x * çarpan
>> üç_kat(7) ¶          // → 21
```

```zymbol
toplayıcı_oluştur(n) { <~ x -> x + n }
topla10 = toplayıcı_oluştur(10)
>> topla10(5) ¶           // → 15
```

Bir lambda hiç parametre almayabilir:

```zymbol
cevap = () -> 42
>> cevap() ¶           // → 42
```

> Bir lambda kendine ait bir sınır açmaz: yazıldığı yerin tuttuğunu görür — dosya düzeyinde dosyanın değişkenlerini, bir fonksiyonun içinde parametreleri ve yerel değişkenleri — ve onları **oluşturulduğunda** yakalar.

---

## Diziler

```zymbol
dizi = [1, 2, 3, 4, 5]
>> dizi[1] ¶       // → 1   indeksleme 1-tabanlıdır
>> dizi[-1] ¶      // → 5   negatif sondan sayar
>> dizi$# ¶        // → 5   uzunluk
```

```zymbol
dizi = [1, 2, 3]
>> (dizi$+ 6) ¶          // → [1, 2, 3, 6]   ekle
>> (dizi$+[2] 99) ¶      // → [1, 99, 2, 3]  2. konuma ekle
>> (dizi$- 3) ¶          // → [1, 2]         ilk oluşumu kaldır
>> (dizi$-[1]) ¶         // → [2, 3]         indeks 1'de kaldır
>> (dizi$[1..2]) ¶       // → [1, 2]         dilim, her iki uç dahil
>> (dizi$[3..1]) ¶       // → [3, 2, 1]      büyükten küçüğe: tersten oluşturulur
>> (dizi$? 3) ¶          // → #1             içerir
```

Bunların hepsi `$` ile başlar, bu **koleksiyon** işaretidir ve içinde ne yapıldığını söyleyen bir işaretle devam eder: `#` kaç tane, `+` ekle, `-` kaldır, `?` var mı diye sor. Ve `??`'de olduğu gibi, işareti ikiye katlamak, onu kapsamlı bir şekilde yapmak anlamına gelir: `$?` bir değerin *var olup olmadığını* sorar, `$??` *kaç yerde* olduğunu sorar ve hepsini döndürür.

```zymbol
dizi = [3, 1, 2]
>> (dizi$^+) ¶     // → [1, 2, 3]   artan
>> (dizi$^-) ¶     // → [3, 2, 1]   azalan
```

**Sonuç kuralı.** Bir operatör ve çevredeki kodun onunla ne yaptığı belirler: kullanılırsa, **inşa** eder ve orijinali olduğu gibi bırakır; atılırsa, **değiştirir**.

```zymbol
dizi = [1, 2, 3]
kopya = dizi[2]$~ 99
>> dizi ¶                // → [1, 2, 3]
>> kopya ¶              // → [1, 99, 3]
dizi[2]$~ 99
>> dizi ¶                // → [1, 99, 3]
```

> **`=` asla bir koleksiyona yazmaz.** `dizi[2] = 99` Zymbol'un bir biçimi değildir — `=` bir **İSME** değer verir. Bir koleksiyonun bir kısmını değiştirmek `$~`'dir, her koleksiyonda.

`[…]` tek bir tip içerir ve kontrol edilir; kasıtlı bir karışım `#[…]` ile **bildirilir**:

```zymbol
karışım = #[1, "iki", #1]
>> karışım ¶             // → [1, iki, #1]
>> ([1, 2] == #[1, 2]) ¶ // → #1
```

---

## Çok Boyutlu İndeksleme

`>` iç içe geçmiş bir yapıda aşağı iner. Bir köşeli parantez grubu, ne kadar derin olursa olsun bir öğeyi adresler.

```zymbol
m = [[1,2,3], [4,5,6], [7,8,9]]
>> m[2>3] ¶        // → 6   satır 2, sütun 3
>> m[-1>-1] ¶      // → 9   son satır, son sütun
```

```zymbol
m = [[1,2,3], [4,5,6], [7,8,9]]
>> m[1>1 ; 2>2 ; 3>3] ¶          // → [1, 5, 9]          düz: köşegen
>> m[[1>1, 1>3] ; [3>1, 3>3]] ¶  // → [[1, 3], [7, 9]]   yapılandırılmış: köşeler
```

```zymbol
m = [[1,2,3], [4,5,6]]
>> (m[1>2]$~ 99) ¶      // → [[1, 99, 3], [4, 5, 6]]
```

> `m[1][2]` Zymbol'un bir biçimi **değildir**. Zincirleme indeks, hem okuma hem de yazma için reddedilir — her erişim için bir köşeli parantez grubu ve `>` adımlar arasında gider.

---

## Sözlükler

Adlandırılmış alanlara sahip bir demet bir sözlüktür ve v0.0.9'dan itibaren `#(…)` olarak yazılır.

```zymbol
kişi = #(isim: "Ali", yaş: 25)
>> kişi.isim ¶        // → Ali
>> kişi["yaş"] ¶    // → 25
```

```zymbol
kişi = #(isim: "Ali", yaş: 25)
alan = "isim"
>> kişi[alan] ¶     // → Ali
```

Değiştirilebilirdir, anahtarlar eklenebilir ve dolaşılabilir:

```zymbol
stok = #(armut: 4)
stok["elma"]$~ 10
@ k:stok { >> k "=" stok[k] " " }
>> ¶                    // → armut=4 elma=10
```

```zymbol
stok = #(armut: 4, elma: 10)
@ (k, v):stok { >> k ":" v " " }
>> ¶                    // → armut:4 elma:10
```

> `#()` boş sözlüktür, `()` olamazdı — aynı zamanda boş demet olması gerekirdi. Çıplak `(x: 1)` bu mesajla reddedilir: *a dictionary is written `#(…)`* — «bir sözlük `#(…)` olarak yazılır».
> Bir sözlük anahtarla adreslenir, asla konumla değil, bu nedenle `kişi[1]` bir hatadır.
> Aynı anahtarı iki kez yazan bir sabit değer, `#(a: 1, a: 2)`, çalıştırmadan önce reddedilir.

---

## Demetler

Demetler, farklı türlerdeki değerleri tutan **değişmez** sıralı kaplardır.

```zymbol
nokta = (10, 20)
>> nokta[1] ¶           // → 10
veri = (42, "Merhaba", #1, 3.14)
>> veri[3] ¶            // → #1
```

```zymbol
t = (10, 20, 30)
t2 = t[2]$~ 999
>> t ¶                  // → (10, 20, 30)
>> t2 ¶                 // → (10, 999, 30)
```

> Bir demeti yerinde değiştirmeye çalışmak, operatör ne olursa olsun bir hatadır — değişmezlik, değerin bir özelliğidir, her `$`'nin içinde bir istisna değildir.

---

## Yapıbozum

```zymbol
dizi = [10, 20, 30, 40, 50]
[a, b, c] = dizi
>> a " " b " " c ¶      // → 10 20 [30, 40, 50]
```

```zymbol
dizi = [10, 20, 30, 40, 50]
[ilk, *kalan] = dizi
>> ilk ¶            // → 10
>> kalan ¶              // → [20, 30, 40, 50]
```

```zymbol
nokta = (100, 200)
(px, py) = nokta
>> px " " py ¶          // → 100 200
```

```zymbol
kişi = #(isim: "Ayşe", yaş: 25)
#(isim: n, yaş: y) = kişi
>> n " " y ¶            // → Ayşe 25
```

> Parantez şekli tiplidir: `[…]` bir dizi alır, `(…)` bir demet, `#(…)` bir sözlük. Son isim **kalanı emer**, bu nedenle yapıbozum asla uzunluk nedeniyle başarısız olmaz — `(a, b, c) = (1,2,3,4,5)` `c = (3,4,5)` verir ve hiçbir şey kalmadığında `##_`.

---

## Üst Düzey Fonksiyonlar

```zymbol
sayılar = [1, 2, 3, 4, 5]
>> (sayılar$> (x -> x * 2)) ¶ // → [2, 4, 6, 8, 10]
>> (sayılar$| (x -> x % 2 == 0)) ¶ // → [2, 4]
>> (sayılar$< (0, (birikim, x) -> birikim + x)) ¶ // → 15
```

```zymbol
sayılar = [1, 2, 3, 4, 5, 6]
iki_kat(x) { <~ x * 2 }
büyük(x) { <~ x > 3 }
>> (sayılar$> iki_kat) ¶    // → [2, 4, 6, 8, 10, 12]
>> (sayılar$| büyük) ¶    // → [4, 5, 6]
```

```zymbol
veritabanı = [#(isim: "Carla", yaş: 28), #(isim: "Ayşe", yaş: 25)]
yaşa_göre = veritabanı$^ (a, b -> a.yaş < b.yaş)
>> yaşa_göre[1].isim ¶     // → Ayşe
```

> Adlandırılmış bir fonksiyon, HOF'a **parantezsiz** gider: `sayılar$> iki_kat`. `sayılar$> (iki_kat)` yazmak bir ayrıştırma hatasıdır, çünkü `(` bir lambda açar.

---

## Boru Operatörü

```zymbol
iki_kat = x -> x * 2
topla = (a, b) -> a + b
arttır = x -> x + 1
>> (5 |> iki_kat(_)) ¶    // → 10
>> (10 |> topla(_, 5)) ¶  // → 15
>> (5 |> iki_kat(_) |> arttır(_)) ¶ // → 11
```

---

## Hata Yönetimi

```zymbol
!? {
    x = 10 / 0
} :! ##Div {
    >> "sıfıra bölme" ¶  // → sıfıra bölme
} :! {
    >> "diğer: " _err ¶
} :> {
    >> "her zaman çalışır" ¶        // → her zaman çalışır
}
```

| Tür | Ne zaman |
|------|---------|
| `##Div` | Sıfıra bölme |
| `##Index` | İndeks sınırların dışında |
| `##Key` | Sözlükte anahtar yok |
| `##Range` | Tam sayı aralığının dışında |
| `##Type` | Tür uyuşmazlığı |
| `##Parse` | Veri ayrıştırma |
| `##IO` | Dosya / sistem |
| `##Network` | Ağ hataları |
| `##DB` | Veritabanı |
| `##Time` | Var olmayan bir tarih |
| `##Depth` | Aynı anda 10 000'den fazla etkin çağrı |
| `##Memory` | Program sistemi ya da kendi sınırını belleksiz bırakacaktı |
| `##_` | Herhangi bir hata (hepsini yakalar) |

`!`, **hata ve kuvvet** işaretidir ve her iki ailede de aynı şekilde okunur: `$!` bir değere hata olup olmadığını sorar; `$!!`, işaret ikiye katlanarak, sormadan yukarı yayar.

> Standart kütüphane başarısızlıkları, durdurmak yerine `$!` ile test ettiğiniz veya `!?` ile yakaladığınız **yumuşak hata değerleri** olarak geri gelir. `$!!` birini çağırana yayar.

Bir program kendi hata değerini `##Tür("ileti")` ile oluşturur ve bir eşleştirme kolu `##Tür(m) =>` iletiyi `m` içine geri okur:

```zymbol
kuralı_oku(t) {
    ? t$# == 0 { <~ ##Parse("boş kural") }
    <~ t
}
açıkla(r) {
    <~ ?? r {
        ##Parse(ileti) => ("okunamadı: " ileti)
        _              => ("kural: " r)
    }
}
>> açıkla(kuralı_oku("")) ¶    // → okunamadı: boş kural
>> açıkla(kuralı_oku("B3")) ¶  // → kural: B3
```

> Bir hatayı oluşturan yazım, onu ayıran yazımla aynıdır. Bir ad oluşturan tek desendir ve kolunda tek başına durur.

---

## Modüller

```zymbol
# hesap {
    #> { topla, PI }

    PI := 3.14159
    topla(a, b) { <~ a + b }
}
```

```zymbol
<# ./hesap => h

>> h::topla(5, 3) ¶
>> h.PI ¶
```

```zymbol
# kütüphanem {
    #> { iç_topla => toplam }

    iç_topla(a, b) { <~ a + b }
}
```

İki modül işareti aynı fikirdir, şimdi dosyalara uygulanmıştır: `#` **bildirim** seviyesidir — bir şeyin *ne olduğu*, değeri değil — ve ok, kodun hangi yöne gittiğini söyler:

```text
<#   ok içeri girer: içe aktar, başka bir dosyadan getir
#>   ok dışarı çıkar: dışa aktar, diğer dosyalara sun
```

Bir yön işareti her zaman işaret ettiği yöne bakan kenarda oturur. Bu, `<~`'nin sola dönmesinin (fonksiyonun dışına) ve `->`'nin sağa girmesinin (lambda'nın gövdesine) aynı nedenidir.

> **Bir modül, ne dışa aktardığını bildirir.** `#>` bloğu zorunludur — atlanması **E014**'tür ve `#> { }`, bir modülün yüzeyinin boş olduğunu söyleme şeklidir. `::` bir fonksiyonu çağırır, `.` bir sabiti okur. Bir modül gövdesinde yalnızca içe aktarmalar, dışa aktarma bloğu, değişmez başlatıcılar ve fonksiyon tanımları görünebilir; yürütülebilir herhangi bir şey **E013**'tür.

---

## Standart Kütüphane

Yerel modüller, diğerleri gibi içe aktarılır:

| Modül | Fonksiyonlar |
|-------|--------------|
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

>> t::width("手番") ¶            // → 4   iki glif, dört sütun
>> "|" t::center("go", 8) "|" ¶ // → |   go   |
```

```zymbol
<# std/time => T

gün = T::of(2026, 1, 31)
>> T::format(gün, "%Y-%m-%d") ¶ // → 2026-01-31
>> T::format(T::add(gün, 1, "month"), "%Y-%m-%d") ¶ // → 2026-02-28
```

```zymbol
<# std/text => tx

aile = "👨‍👩‍👧"
>> tx::upper("straße") ¶        // → STRASSE
>> aile$# ¶                   // → 5
>> tx::graphemes(aile)$# ¶    // → 1
```

```zymbol
<# std/io => io

io::write("günlük.txt", "bir\niki\nüç\n")
sonraki = 0
@ sonraki <> -1 {
    (satırlar, sonraki) = io::read_lines("günlük.txt", sonraki, 2)
    @ satır:satırlar { >> satır " " }
}
>> ¶                            // → bir iki üç
io::delete("günlük.txt")
```

```zymbol
<# std/bits => b

>> b::and(12, 10) ¶             // → 8
>> b::shl(1, 10) ¶              // → 1024
>> b::from_be(b::to_be(258, 2)) ¶ // → 258
```

```zymbol
<# std/proc => p

p::start("sayaç", "wc", ["-l"])
p::write("sayaç", "a\nb\nc\n")
p::close_input("sayaç")
>> p::read("sayaç", 5000)       // → 3
p::stop("sayaç")
```

```zymbol
<# std/web => w

w::listen("api", "127.0.0.1", 8080)
@ {
    r = w::next("api", 1000)
    ? r == ##_ { @> }
    ? r.path == "/merhaba" {
        w::reply("api", r, 200, "Merhaba!")
    } _ {
        w::reply("api", r, 404, "burada yok")
    }
}
```

```zymbol
<# std/net => net

r = net::request("GET", "http://127.0.0.1:8080/merhaba")
>> r.status " " r.body ¶        // → 200 Merhaba!
r = net::request("GET", "http://127.0.0.1:8080/x")
>> r.status " " r.body ¶        // → 404 burada yok
```

> `std/term`, **görüntü sütunlarını** ölçer, karakterleri değil: CJK ve çoğu emoji 2 sütundur, bu nedenle bir tabloyu `t::width` ile düzenleyin, asla `$#` ile değil.
> `std/time`'da bir an, çağdan itibaren milisaniye cinsindendir. Bir günden az süre, bir günden itibaren takvimdir — bu nedenle bir ay, aynı güne denk gelir, kenetlenmiş. `fark(a, b)` `a - b`'dir, bu nedenle önceki an önce verilirse negatif cevap verir.
> `random::semilla(n)` rastgele diziyi o noktadan itibaren sabitler, böylece bir çalıştırma tekrarlanabilir; `net::timeout(s)` bir isteğin ne kadar sürebileceğini belirler ve her istek kendi sınırını da verebilir.
> `io::read_lines(yol, nereden, kaç)` her boyutta dosyayı parça parça okur: satırları ve sonrakinin başladığı baytı döndürür, sonda `-1`. `tx::fold` büyük-küçük harf ayrımı yapmadan karşılaştırmak içindir. `std/mem` bayt cinsinden yanıt verir; tarayıcıda yumuşak bir `##IO` olur, çünkü bir sayfa bunları okuyamaz.
> `std/proc` başka bir programı başlatır ve çalışırken onunla konuşur. `read` en fazla verilen milisaniye kadar bekler ve sizin programınız bitince diğeri de biter.
> `std/web` programı bir web hizmetine dönüştürür. `next` sıradaki isteği verir, o sürede istek gelmediyse `##_` verir; `reply` ise onu yanıtlar. İstek bir sözlüktür: `method`, `path`, `query`, `headers`, `body`.
> `net::request` yanıtın tamamını verir — `status`, `headers`, `body` — ve 404 bir hata değil, bir yanıttır. Örnek, yukarıdaki hizmetin çalışırken verdiği yanıtı yazdırır.
> Tarayıcıda ne `std/proc` vardır ne de `std/web`.

---

## Bir Programı Çalıştırma

```bash
zymbol run program.zy                    # yazmaç sanal makinesi, varsayılan motor
zymbol run --tw program.zy               # ağaç yürüyücü
zymbol check program.zy                  # çalıştırmadan hatalar ve uyarılar
zymbol check --effects program.zy        # + ulaşabileceği her etki, dosya ve satırla
zymbol run --deny net,shell program.zy   # birine ulaşırsa hiçbir şey çalışmadan önce reddedilir
zymbol run --timeout 10 program.zy       # 10 saniye sonra durdurulur, çıkış durumu 124
zymbol run --max-memory 2GiB program.zy  # bundan fazla bellek yok
zymbol run --count program.zy            # maliyeti, hiçbir makinenin değiştirmediği birimlerle
```

> Etkiler `io` `net` `db` `time` `random` `mem` `shell` `sub` `stdin` `argv` şeklindedir ve `--deny`, programın içe aktardığı her modüle ve çalıştırdığı her dosyaya bakar. Başkasının — ya da bir ajanın — yazdığı bir programı rahatça denemenizi sağlayan budur: neye dokunabileceği, hiçbir şey çalışmadan önce bilinir.
> **Bellek her zaman gözetim altındadır.** Sistemi yedek payından yoksun bırakacak bir program — bu pay, 256 MiB ile RAM'in % 10'undan büyük olanıdır — `!?` ile yakalanan bir `##Memory` alır. Yönetici bunu `/etc/zymbol/zymbol.toml` içinde belirler.
> `std/proc` `shell` etkisidir, `std/web` ise `net` etkisidir.

---

## Paketler

Bir `.zyp`, çok dosyalı bir programı tek bir taşınabilir dosyada toplar. Bu bir **kaynak** arşividir, ikili değil, bu nedenle `zymbol` ikilisinin çalıştığı her yerde çalışır.

```bash
zymbol package projem/ --script main.zy -o projem.zyp
zymbol run projem.zyp
```

> Arşiv, giriş betiklerini ve ihtiyaç duyduğu motor sürümünü bildiren bir bildirim (`zyp.toml`) içerir. `zymbol run`, onu geçici bir dizine çıkarır ve oradan çalıştırır, böylece kod tek kullanımlıktır, betiğin yazdıkları ise gerçek çalışma dizininize düşer. Oyun alanı ayrıca `.zyp` dosyalarını da yükler.

---

## Sayısal Modlar

Zymbol, sayıları **69 Unicode rakam yazısıyla** yazabilir — Devanagari, Arap-Hint, Tayca, Klingon pIqaD, Matematiksel Kalın, LCD segmentleri ve daha fazlası. Mod, işlem için küreseldir ve çıktıyı etkiler; aritmetik değişmez.

```zymbol
#०९#    // Devanagari   (U+0966–U+096F)
#٠٩#    // Arap-Hint (U+0660–U+0669)
#๐๙#    // Tayca         (U+0E50–U+0E59)
#09#    // ASCII'ye sıfırla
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

Desteklenen herhangi bir yazı sistemindeki rakamlar, kaynakta geçerli değişmezlerdir:

```zymbol
#०९#
@ i:१..५ { >> i " " }
>> ¶                    // → १ २ ३ ४ ५
#09#
```

Okuma simetriktir — bir rakam herhangi bir yazı sisteminde anlaşılır:

```zymbol
>> #|"४२"| ¶            // → 42
>> #|"७"| ¶             // → 7
```

> `#` her zaman ASCII'dir, bu nedenle `#0`, her yazı sisteminde sıfır rakamından görsel olarak ayrı kalır.
> `#,` ve `#^` de rakamlarını etkin yazı sisteminde yazar ve ayırıcılar onu takip eder — ancak çift asla tersine dönmez: `,` gruplar ve `.` böler, her yazı sisteminde.

---

## Veri Operatörleri

```zymbol
f = ##.42         // Kayan noktaya
i = ###3.7        // Tam sayıya, yuvarlanmış  → 4
t = ##!3.7        // Tam sayıya, kesilmiş  → 3
>> f " " i " " t ¶      // → 42 4 3
>> f#? ¶                // → (##., 2, 42)
```

> Bir Kayan nokta, rakam olarak yazdırılır, asla üs olarak değildir ve sondaki `.0`'ı düşürür — `##.42` `42` yazar ve yine de Kayan noktadır, `f#?`'nin gösterdiği gibi.

```zymbol
>> #|"42"| ¶       // → 42
>> #|"abc"| ¶      // → abc   güvenli: girdiyi olduğu gibi döndürür
>> #|'A'| ¶       // → 65    bir Karakterin kod noktası
>> |65| ¶        // → A     bir tamsayı kod noktasının Karakteri
>> 0x|'A'| ¶       // → 0x41    onaltılık yazılmış kodu
>> 0b|65| ¶        // → 0b01000001
```

> Üç kapı, her sonuç için bir tane: `#|…|` **sayıyı**, yalın çubuklar `|…|` **karakteri**, `0x|…|` `0d|…|` `0o|…|` `0b|…|` ise o tabandaki **metni** verir. `#|'7'|` `55`'tir, yani karakterin kodu; rakamın değeri metinden gelir, `#|"7"|`.

```zymbol
pi = 3.14159265
>> #.2|pi| ¶       // → 3.14          2 ondalık basamağa yuvarla
>> #!2|pi| ¶       // → 3.14          2 ondalık basamağa kes
>> #,|1234567| ¶   // → 1,234,567     binlik ayırıcılar
>> #^|12345.678| ¶ // → 1.2345678e4   bilimsel gösterim
```

```zymbol
>> 0x41 ¶        // → A   onaltılık
>> 0b01000001 ¶  // → A   ikili
>> 0o101 ¶       // → A   sekizlik
>> 0d65 ¶        // → A   ondalık
```

> Bir taban değişmezi, kodu ne olursa olsun, bir **Karakterdir**: `0d65 == 'A'` `#1`'dir ve `0d65 == 65` `#0`'dır. Dört taban da aynı karakteri heceler.

```zymbol
tampon = 0x00 $* 4
tampon[2]$~ 0xFF
@ bayt:tampon { >> 0x|bayt| " " }
>> ¶                    // → 0x00 0xFF 0x00 0x00
```

> Bayt diye bir tür yoktur: bir bayt `0x00`–`0xFF` Karakteridir, bir tampon da bunlardan oluşan bir Dizidir.

---

## Kabuk Tümleştirme

```zymbol
bugün = <\ "date +%Y-%m-%d" \>
>> "Bugün: " bugün
```

```zymbol
çıktı = </"./alt_betik.zy"/>
>> çıktı
```

> `<\ … \>` stdout ve stderr'i yakalar, sondaki yeni satırı kaldırır.
> Komutta yazılan şey kabuğa olduğu gibi gider; içine konan bir **değer** — `<\ "ls " klasör \>` — tırnak içinde tek bir sözcük olarak ulaşır, bu yüzden asla kabuk sözdizimi olamaz. Bir alt betik kendi argümanlarını alabilir: `</ ./araç.zy --list />`.
> `>< args` komut satırı argümanlarını bir dizi dizisi olarak yakalar.

---

## Tam Örnek: FizzBuzz

```zymbol
sınıflandır(sayı) {
    ? sayı % 15 == 0 { <~ "FizzBuzz" }
    _? sayı % 3  == 0 { <~ "Fizz" }
    _? sayı % 5  == 0 { <~ "Buzz" }
    <~ sayı
}

@ i:1..20 { >> sınıflandır(i) ¶ }
// → 1 · 2 · Fizz · 4 · Buzz · Fizz · 7 · 8 · Fizz · Buzz · 11 · Fizz · 13 · 14 ·
//   FizzBuzz · 16 · 17 · Fizz · 19 · Buzz   (satır başına bir)
```

---

## İşaretler Nasıl Birleştirilir

Bu kılavuz boyunca aynı şeyi görüyordunuz: **bir operatör ezberlenecek bir çizim değil, bir sıra halinde birden fazla işarettir ve her biri kendi anlamını katar.** Artık hepsini bildiğinize göre, işte tam kalıp.

İlk olarak **hangi dünyada olduğumuz** gelir:

| İşaret | Dünya | Nerede gördün |
|--------|-------|---------------|
| `$` | bir koleksiyon | `$#` `$+` `$?` `$^-` |
| `@` | zaman, tekrarlanan her şey | `@!` `@>` `@~` |
| `#` | bir şeyin *ne olduğu*, değeri değil | `#?` `#(…)` `<#` `#>` |
| `>>` | programdan dışarı | `>>` `>>!` `>>?` |
| `<<` | programa içeri | `<<` `<<\|` `<<\|?` |
| `?` | sormak, taahhüt etmeden | `?` `_?` `??` `$?` |
| `!` | kuvvet veya hata | `@!` `$!` `!?` |

Sonra **orada ne yapıldığı** gelir: `+` ekle, `-` kaldır, `^` sırala, `~` değiştir, `#` say, `|` tek bir birim, `:` isim bağla.

Ve asla başarısız olmayan iki kural:

**Bir işareti ikiye katlamak onu kapsamlı yapar.** `?` bir kez sorar, `??` birçok durumu test eder. `$?` bir değerin var olup olmadığını sorar, `$??` bulunduğu her yeri döndürür. `!` bir hatayı işaretler, `!!` sormadan yayar.

**Mod işareti her zaman sonra gelir.** `?` veya `!` bir şeyin *nasıl* yapıldığını söylemek için göründüğünde — tereddütle veya zorla — operatörün son işaretleridir: `$??`, `$!!`, `<<|?`, `@!`, `##!`, `>>!`, `>>?`, `@:dış!`. Onlardan sonra asla bir işlem gelmez.

Bundan pratik bir şey çıkar: **hiç görmediğiniz bir kombinasyon, bakmadan önce zaten anlamlıdır.** `$` koleksiyon, `^` sıralama ve `-` ters ise, `$^-` azalan sıralar ve kimsenin size söylemesi gerekmedi.

Tüm envanter bu şekilde çalışmaz ve bunu söylemek, numara yapmaktan daha iyidir. Çoğu operatör temiz bir şekilde ayrışır. Altı tanesi ayrışır ancak parçalarından daha fazlasını ifade eder: `!?` `:!` `:>` `|>` `::` `$++`. Ve on tanesi ezberlenmelidir çünkü hiç ayrışmazlar: `¶` `><` `#1` `#0` `0x` `0b` `0o` `0d` `###` `°`.

> Opak olanları saymak, az olduklarını varsaymak yerine kasıtlıdır: bunlar dilin gerçek ezberleme maliyetidir. Tam referans — envanter, bildirilen eşsesliler ve yeni bir operatörün var olmak için karşılaması gereken kurallar — yorumlayıcı deposunda `SYMBOLS.md`'dedir.

---

## İşaret Referansı

| İşaret | İşlem | İşaret | İşlem |
|--------|-------|--------|-------|
| `=` | değişken | `$#` | uzunluk |
| `:=` | sabit | `$+` | ekle |
| `>>` | çıktı | `$+[i]` | indekse ekle (1-tabanlı) |
| `<<` | girdi | `$-` | değere göre ilkini kaldır |
| `¶` / `\\` | yeni satır | `$--` | değere göre hepsini kaldır |
| `?` | eğer | `$-[i]` | indekste kaldır (1-tabanlı) |
| `_?` | değilse-eğer | `$-[i..j]` | aralığı kaldır (1-tabanlı) |
| `_` | değilse / joker | `$?` | içerir |
| `??` | eşleştirme | `$??` | tüm indeksleri bul (1-tabanlı) |
| `\|\|` | eşleştirme dalında veya-deseni | `$[s..e]` | dilim (1-tabanlı) |
| `@` | döngü | `$>` | haritala |
| `@ N { }` | N kez döngü | `$\|` | filtrele |
| `@!` | kır | `$<` | azalt |
| `@>` | devam et | `$/ ayraç` | dizgiyi böl |
| `@:isim { }` | etiketli döngü | `$++ a b c` | birleştirerek inşa et |
| `@:isim!` | etiketi kır | `$~~[p:r]` | dizgiyi değiştir |
| `@:isim>` | etiketi devam ettir | `$*` | dizgiyi tekrarla |
| `->` | lambda | `dizi[i]$~ v` | TEK güncelleme biçimi |
| `<~` | dönüş / çıktı parametresi | `~` | çalışma kopyası parametresi |
| `dizi[i>j]` | gezinme indeksi | `dizi[p ; q]` | düz çıkarma |
| `$^+` | artan sırala | `$^-` | azalan sırala |
| `$^` | karşılaştırıcıyla sırala | `\|>` | boru |
| `!?` | dene | `:!` | yakala |
| `:>` | sonunda | `$!` | hata mı |
| `$!!` | hatayı yay | `#1` / `#0` | doğru / yanlış |
| `##_` | Birim — yokluk | `[…]` | dizi, tek tip |
| `#[…]` | dizi, bildirilmiş karışım | `#(…)` | sözlük |
| `(…)` | konumsal demet | `#()` | boş sözlük |
| `<#` | içe aktar | `#>` | dışa aktar |
| `#` | modül bildir | `::` | modül çağır |
| `.` | alan / sabit erişimi | `#?` | tip meta verisi |
| `#\|..\|` | sayı ayrıştır | `##.` | Kayan noktaya dönüştür |
| `###` | Tam sayıya dönüştür (yuvarla) | `##!` | Tam sayıya dönüştür (kes) |
| `#.N\|..\|` | yuvarla | `#!N\|..\|` | kes |
| `#,\|..\|` | binlik ayırıcılar | `#^\|..\|` | bilimsel |
| `#d0d9#` | sayısal modu değiştir | `#09#` | ASCII'ye sıfırla |
| `<\ ..\>` | kabuğu çalıştır | `><` | CLI argümanları |
| `\ var` | değişkeni yok et | `°x` / `x°` | sıcak tanım |
| `>>\|` | TUI bloğu (alternatif ekran) | `>>~` | konumlandırılmış çıktı |
| `>>!` | ekranı temizle | `>>?` | terminal boyutunu sorgula |
| `<<\|` | engelleyici tuş vuruşu | `<<\|?` | engelleyici olmayan tuş vuruşu |
| `@~ N` | N milisaniye uyu | `0d` `0x` `0o` `0b` | taban değişmezleri |
| `/` | bölme, her zaman Kayan nokta | `/!` | tam sayı bölmesi |
| `\|n\|` | koddan Karaktere | `0x\|..\|` | o tabandaki metin |
| `<<\| k, m` | tuş vuruşu ve değiştiricileri | `##Tür("m")` | bir hata değeri oluştur |

---

## Sürüm Değişiklik Günlüğü

### v0.0.13 — Sayılar ve Hizmetler

- **Kırılan** `/` her zaman Kayan nokta verir: `10 / 3` sonucu `3.3333333333333335` olur. Tam sayı bölmesi `/!` ile yazılır: `10 /! 3` sonucu `3` olur
- **Kırılan** `#.N` ve `#!N` rakamları yazıldıkları gibi alır: `#.2|1.005|` sonucu `1.01` olur
- **Kırılan** `:>` içindeki bir hata, zaten dışarı çıkmakta olan hatayı artık gizlemez
- **Değiştirildi** Tam sayı ±(2⁶³ − 1) değerine kadar gider, her motorda kesin olarak
- **Eklendi** `std/proc` — başka bir programı başlatmak ve çalışırken onunla konuşmak
- **Eklendi** `std/web` — web isteklerini yanıtlayan bir program
- **Eklendi** `net::request` — herhangi bir yöntem ve yanıtın tamamı: durum, başlıklar ve gövde
- **Motorlar** 770 külliyat dosyasından 764'ü dört motorda da uyuşuyor, 0 ayrışıyor

### v0.0.12 — Herkese Açık Alfa: Terminal ve Metin _(Aralık 2026)_

- **Kırılan** Karakter üzerinde `##'n` ve `##!` kaldırıldı: `|n|` karakteri, `#|c|` kodunu verir
- **Kırılan** `#|'7'|` karakterin kodudur, `55`; rakam `#|"7"|` olur
- **Kırılan** Dilin bilmediği bir kaçış hatadır: ters eğik çizgi `\\` yazılır
- **Kırılan** `..` aritmetikten daha gevşek bağlar: `@ i:a + 1..b - 1`
- **Değiştirildi** Metinler her yerde kod noktasına göre sıralanır: `["10", "9"]$^+` sonucu `[10, 9]` olur
- **Değiştirildi** `>>|` içinde ekran bütün kareler gösterir; `@~ 0` bir kareyi hemen gösterir
- **Eklendi** `<<| tuş, değiştirici` değiştiricileri okur; Home, End, F1–F12 ve boyut değişikliği glif olarak gelir
- **Eklendi** Tek başına `>>~ (satır, sütun)` imleci gösterir
- **Eklendi** `std/text`, `std/bits`, `std/mem`; `std/io` bayt okur ve yazar, büyük dosyaları parça parça okur
- **Eklendi** `##Memory` ve `--max-memory` — bir program artık makinesini çökertemez
- **Motorlar** 753 külliyat dosyasından 747'si dört motorda da uyuşuyor, 0 ayrışıyor

### v0.0.11 — Optimizasyon ve Güvenceler _(Kasım 2026)_

- **Değiştirildi** `zymbol run` yazmaç sanal makinesini çalıştırır; `--tw` ağaç yürüyücüyü ister
- **Kırılan** `<\ … \>` içine konan bir değer kabuğa tırnak içinde tek bir sözcük olarak ulaşır
- **Kırılan** Bir anahtarı iki kez yazan sözlük değişmezi reddedilir
- **Kırılan** Tekli bir işleç, işleneğine sonekiyle birlikte uygulanır: `-v[1]`, `-(v[1])` demektir
- **Eklendi** `zymbol run --deny` ve `zymbol check --effects` — bir programın neye ulaşabileceği, çalıştırmadan önce bilinir
- **Eklendi** `zymbol run --timeout` — belirli saniye sonra durdurulan bir program
- **Eklendi** `##Depth` — 10 000'den fazla etkin çağrı, çökme değil yakalanabilir bir hatadır
- **Eklendi** `random::semilla(n)` bir çalıştırmayı tekrarlar; `std/net` bir zaman sınırı alır
- **Motorlar** 714 külliyat dosyasından 708'i üç motorda da uyuşuyor, 0 ayrışıyor

### v0.0.10 — Bir Ölçüm Sürümü _(Ekim 2026)_

- **Kırılan** Adlandırılmış bir fonksiyon yalnızca parametrelerini ve dosyanın sabitlerini görür — v0.0.9'daki dosya değişkenlerini okuma geri alındı
- **Kırılan** Bir koşul Boolean'dır ve başka bir şey değildir — artık hiçbir yerde örtük doğruluk yok
- **Kırılan** Sözlük deseni `=` işaretinin iki yanında ve döngü başlığında `#(…)` olarak yazılır
- **Kırılan** Bir modül takma adı bir değer değildir: `x = M` reddedilir
- **Eklendi** `##Tür("ileti")` bir hata değeri oluşturur; `##Tür(m) =>` onu geri okur
- **Eklendi** `##'expr` — bir tamsayı kod noktasından karakterine
- **Eklendi** Büyükten küçüğe yazılan bir dilim tersten oluşturulur: `a$[3..1]`
- **Eklendi** Bir alt betik kendi argümanlarını alır: `</ app.zy --list />`
- **Eklendi** `zymbol run --count` — bir programın maliyeti, her çalıştırmada aynı
- **Eklendi** `zymbol run --keys` — terminal olmadan sınanan tam ekran program

### v0.0.9 — Koleksiyonlar Karar Verdi _(Eylül 2026)_

- **Kırılan** Sözlüğün kendi gösterimi var: `#(anahtar: değer)`. Çıplak `(x: 1)` reddedildi ve `#()` boş sözlük — `()` asla olamazdı
- **Kırılan** Dizinli atama kaldırıldı: `dizi[i] = v` ve tüm bileşik biçimler. `=` bir **İSME** değer verir; bir koleksiyonun bir kısmını değiştirmek `$~`'dir
- **Kırılan** Zincirleme indeks `m[i][j]` hem okuma hem yazma için reddedildi — `>` adımlar arasında gider
- **Kırılan** Bir modül ne dışa aktardığını bildirmelidir (**E014**); `#> { }`, bir modülün yüzeyinin boş olduğunu söyleme şeklidir
- **Kırılan** Bir döngü belirteci bir sayı veya koşuldur — doğruluk yok. `@ []` ve `@ 3.5` reddedildi
- **Eklendi** `##_` — Birim değişmezi ve bir programın bir şeyin var olup olmadığını sorma şekli
- **Eklendi** `#[…]` — öğe türlerinin karışımı bildirilmiş bir dizi
- **Eklendi** `#?` dört koleksiyonu ayırt eder: `##]` `##[` `##)` `##(`
- **Eklendi** `std/time` — saat ve sivil takvim, dilimler ve takvim aritmetiği ile
- **Eklendi** Üst düzey `<~>` programın çıkış durumudur
- **Eklendi** `@ (k, v):çiftler` — döngü başlığında bir desen
- **Eklendi** `#|c|` 69 yazı sisteminden herhangi birinde bir rakam okur; `#,` ve `#^` etkin yazı sisteminde rakamlarını yazar
- **Değiştirildi** `Tam sayı` güvenli bir tam sayıdır, ±(2⁵³ − 1), her motorda hatada kapanır
- **Değiştirildi** Adlandırılmış bir fonksiyon, dosyanın değişkenlerini çağrı zamanında değerle okur
- **Değiştirildi** Yalnızca bir isim okuyan bir ifade, sessizce geçmek yerine uyarır
- **Motorlar** 666 derlem dosyasından 660'ı üç motorda aynı fikirde, 0 ayrışıyor

### v0.0.8 — Otomatik Serbest Bırakma, `std/term` ve Paketler _(Ağustos 2026)_

- **Eklendi** Son kullanımda otomatik imha — görünmez; yalnızca tepe belleği düşürür
- **Eklendi** `std/term` — terminal sütunlarında görüntü metrikleri
- **Eklendi** Bir `Karakter` üzerinde `##!` — Unicode kod noktası
- **Eklendi** Eşleştirmede veya-deseni: `'p' || 'P' => …`, her türden alternatifler tek bir dald
- **Eklendi** Zymbol Paketleri (`.zyp`) — `zymbol package` / `zymbol run pkg.zyp`
- **Eklendi** Çağrı sitesinde `<~>` zorunludur; çağrılan bir çıktı parametresi bildirirse
- **Düzeltildi** Kayıt VM'de modül sistemi eşliği

### v0.0.7 — Yerel Standart Kütüphane _(Temmuz 2026)_

- **Eklendi** `std/json`, `std/io`, `std/net`, `std/db` (ODBC) — hepsi yumuşak hata değerleriyle
- **Eklendi** Tipli/doğrulanmış girdi: `<< ##.(5,2) "fiyat: " p`
- **Eklendi** `>>` içinde doğrudan sonek operatörleri — parantez gerekmez
- **Değiştirildi** Hatada kapanan biçimlendirici: yeniden okuyamadığı çıktıyı yazmayı reddeder

### v0.0.6 — İyileştirme ve Bilimsel Stdlib _(Haziran 2026)_

- **Kırılan** `=>`, eşleştirme dallarındaki `:` ve içe/dışa aktarma takma adlarındaki `<=`'nin yerini alır
- **Eklendi** `std/math` ve `std/random`
- **Eklendi** Anahtarla sözlük güncellemesi: `d["k"]$~ değer`

### v0.0.5 — TUI İlkelleri ve Sıcak Tanım _(Mayıs 2026)_

- **Eklendi** TUI bloğu `>>| { }`, konumlandırılmış çıktı `>>~`, tuş girdisi `<<|` ve `<<|?`
- **Eklendi** `>>!` ekranı temizle, `>>?` terminal boyutu, `@~ N` uyu
- **Eklendi** Sıcak tanım `°x` / `x°` ve dizgi tekrarı `$*`

### v0.0.4 — 1-Tabanlı İndeksleme ve Birinci Sınıf Fonksiyonlar _(Nisan 2026)_

- **Kırılan** Tüm indeksleme **1-tabanlıdır** — `dizi[1]` ilk öğedir
- **Eklendi** Adlandırılmış fonksiyonlar birinci sınıf değerler olarak; modül bloğu sözdizimi `# isim { }`
- **Eklendi** Çok boyutlu indeksleme `dizi[i>j>k]` ve düz çıkarma `dizi[p ; q]`

### v0.0.3 — Unicode Sayısal Sistemleri _(Nisan 2026)_

- **Eklendi** 69 Unicode rakam bloğu, mod değiştirme jetonu `#d0d9#` ile
- **Eklendi** Herhangi bir yazı sisteminde boolean değişmezleri — `#१` / `#०`

### v0.0.2 — Koleksiyon API'si Yeniden Tasarımı _(Mart 2026)_

- **Eklendi** Diziler ve dizgiler için `$` operatör ailesi
- **Eklendi** Yapıbozum ataması ve negatif indeksler

### v0.0.1 — İlk Genel Sürüm _(Mart 2026)_

- Ağaç yürüyücü yorumlayıcı + kayıt VM (`--vm`)
- Tüm temel yapılar: `?` `@` `<~` `->` `>>` `<<` `¶` `??`
- Tam Unicode tanımlayıcılar, modül sistemi, lambdalar, kapanışlar, hata yönetimi
- REPL, LSP, VS Code uzantısı, biçimlendirici (`zymbol fmt`)

---

_Zymbol-Lang — Sembolik. Evrensel. Değişmez._

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->

---

**Lisans:** Bu kılavuz, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) lisansı altında lisanslanmıştır — © 2024-2026 Zymbol-Lang Ekibi. Tam metin: `LICENSE-CC-BY-SA-4.0` <https://github.com/zymbol-lang/web> adresinde. Yorumlayıcı ve tarayıcı motoru (`zymbol.js`) ayrı çalışmalardır ve AGPL-3.0-only lisansı altında lisanslanmıştır.
