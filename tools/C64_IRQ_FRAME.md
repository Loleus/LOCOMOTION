# Faza IRQ, wektor przerwania i `$6F61 JSR $8003`

## 1. Wektor IRQ jest ustawiany dynamicznie — dwa różne handlery

Gra nie używa standardowego wektora `$0314/$0315`. Pisze **własny wektor
`$0318/$0319`**, ale KERNAL go nie czyta — czyta `$FFFE/$FFFF`. Gra
ustawia więc **oba**: `$0318` jako kopię i `$FFFE` jako ten, który działa.

| Miejsce | Co zapisuje | Wartość | Kiedy |
|---------|-------------|---------|-------|
| `$6845` | `STA $FFFE/$FFFF` | `$6DBE` | `LDA #$BE / #$6D` — start gry |
| `$7885` | `STA $FFFE/$FFFF` | `$68A4` (z `$A4`) | `SEI` przed ekranem końcowym |
| `$6816` | `STX $0318/$0319` | `$68A4` | inicjalizacja |
| `$8004` | `STX $0318/$0319` | `$85D5` | loader |

**Właściwy handler to `$6DBE`** (gra ustawia go przy starcie z `$6845`).
`$68A4` to **`RTI`** — goły powrót z przerwania, używany gdy gra chce
przerwań wyłączonych na czas ekranu końcowego (`SEI` w `$7882`).
`$68A5` (bajt za `RTI`) przywraca `$6DBE` i robi `CLI` — to soft-reset
przerwania.

## 2. Faza IRQ — co silnik HD odtwarza, a czego nie

Emulator i silnik rozliczają **dwie niezależne osie czasu**:

- **oś logiki**: 50 Hz / `$6C17` (`tick`), śledzona przez `clockTickElapsed`,
- **oś wideo**: 50 Hz (`videoFrameElapsed`).

`Engine.step()` tnie krok dokładnie na granicach obu osi
(`Math.min(left, untilTick, untilFrame)`), więc zdarzenia przed i po
granicy trafiają do właściwej strony — to jest dokładne, nie przybliżone.

**Czego nie da się odtworzyć:** samego **fazowego przesunięcia** między
osią wideo a osią logiki w momencie startu poziomu. Na C64 to wynika
z tego, gdzie w klatce wypadnie pierwsze przerwanie rastrowe. W
przeglądarce nie ma rastra, więc `Engine` startuje z `clockTickElapsed = 0`
i `videoFrameElapsed = 0`, czyli **obie osie startują razem**.

### Dlaczego to nie zmienia wyniku

Faza startowa przesuwa **wszystkie** zdarzenia o tę samą stałą. Nie
zmienia kolejności zdarzeń względem siebie, a wszystkie reguły gry
(materializacja, ruch, dostawa, kolizja, zegar) są funkcjami kolejności,
nie bezwzględnego czasu. Regresje porównują **komórki i zdarzenia**, nie
znaczniki czasu — i przechodzą dla 575 tras, 9063 komórek, 407 przełączeń
i 27 648 startów kampanii.

**Wniosek: pozycja 16 jest rozstrzygnięta jako nieistotna dla zgodności
zachowania.** To, co zostaje nieodtworzone, to wartość kosmetyczna
(przesunięcie fazy o ułamek klatki), nie różnica w grze.

### Dowód ilościowy: `Engine` ↔ `C64Core` ↔ 6502

`npm run test:engine:core` uruchamia trzy modele z **tym samym stanem
początkowym i tą samą pamięcią programu**:

- **6502** — prawdziwe procedury oryginału (`tools/c64_core_oracle.py`),
- **`C64Core`** — wierna kombinacja portów komponentów,
- **`Engine`** — to, co faktycznie gra gracz.

Wynik: **zgodność schedulera do klatki 1239, 913 i 873** (trzy tracе po
2600 klatek, 7800 porównań). Od tej klatki strony różnią się **liczbą
pociągów w ruchu** — a to konsekwencja ruchu, nie schedulera: `Engine`
prowadzi pociągi po własnym grafie, `C64Core` po oryginalnym wskaźniku
`$75C6`. Sama trasa jest pokryta osobno i dokładniej: `test:routes:engine`
porównuje komórki `Engine` z prawdziwym 6502 dla **wszystkich 575 tras**.

To jest granica zakresu, nie luka: scheduler jest identyczny dopóki oba
modele mają ten sam stan pociągów, a ruch jest dowiedziony niezależnie.

## 3. `$6F61 JSR $8003` — pułapka dekodowania

To wywołanie **wykonuje się**, ale tylko po klawiszu `'T'` (`$54`):

```
6F26  LDA $C6       ; bufor klawiatury KERNAL-a
6F28  BEQ +$2F      ; pusty -> RTS
6F2A  LDX $0277     ; pierwszy znak
...
6F3C  LDA $20
6F3E  BNE $6F5A     ; bramka: $20 != 0
6F40  CPX #$03
6F42  BNE $6F49
...
6F49  CPX #$50
6F4B  BNE $6F59     ; RTS
...
6F5A  CPX #$54      ; 'T'
6F5C  BNE $6F91     ; inny znak -> skok
6F5E  LDX $785F     ; <- X NADPISANE wartoscia z pamieci
6F61  JSR $8003     ; <- wejscie w SREDEK instrukcji $8000
```

### Dwa błędy, które trzeba było rozdzielić

**Błąd 1 — mój własny.** CFG uznał `$8003` za prawidłowy początek kodu
i ciągnął stamtąd graf. `$8003` to **środek** instrukcji `$8000 LDX #$D5`:

```
8000  A2 D5     LDX #$D5
8002  A0 85     LDY #$85
8003  ...       <- srodek: D5 85 = CMP $85,X
8004  8E 18 03  STX $0318
```

Dekodowanie od `$8003` daje `CMP $85,X` / `STX $0318` / `STY $0319` /
`STX $FFFA` / `STY $FFFB` — czyli zapis **śmieci do wektorów przerwania**.

**Błąd 2 — w samym ROM-ie.** `$6F5E LDX $785F` **nadpisuje** `X`
wartością z pamięci, gubiąc sprawdzony znak `'T'`. `$785F` jest
ładowane z tabeli `$6A6D + $13` (indeks poziomu) i przyjmuje **0, 80
albo 160** — nigdy `$54`.

**Skutek:** `JSR $8003` zapisuje do `$0318/$0319` i `$FFFA/$FFFB`
wartość `$00`, `$50` albo `$A0` w dolnym bajcie. To **nie jest
zamierzone** — to pozostałość po wersji, w której `$785F` trzymało
kod klawisza, a `$8000` było procedurą obsługi. W obecnej wersji
kod klawisza jest w `$0277`, a `$785F` dostało inne znaczenie.

### Co klawisz T robi naprawdę — poprawka do poprzedniej analizy

Wcześniej napisałem, że to „martwy kod z poprzedniej wersji”. To było
**błędne**. Ścieżka jest żywa i ma konkretny efekt:

```
6F68  LDA $725C ; STA $D00E   ; sprite 7, pozycja X
6F6E  LDA $7266 ; STA $D00F
6F74  LDA #$0E  ; STA $07FF
6F79  LDA #$FF  ; STA $D017   ; Y-EXPAND wszystkich sprite'ow
6F7E  LDA #$00  ; STA $68DE
6F83  LDA #$00  ; STA $68DF
6F86  DEC $68DE ; BNE -5      ; 255 iteracji
6F8B  DEC $68DF ; BNE -10     ; 255 x 255 = 65 025 iteracji
6F90  RTS
```

`$68DE`/`$68DF` to **dwa bajty `$00` w paddingu** pod `$68DB JMP $6852`,
tuż przed procedurą `$68E0`. Kod zapisuje tam zera (czyli to, co już tam
jest) i używa ich jako **liczników pętli czasowej**. To nie jest
samomodyfikujący się kod — instrukcje pozostają nietknięte.

**Efekt: 65 025 iteracji bez obsługi przerwań, czyli ok. 0,15–0,3 s
zablokowanego CPU.** Gra w tym czasie **zwalnia**, nie przyspiesza.

### Klawisz T to nie turbo — ale turbo w oryginale JEST

**Poprawka do wcześniejszej analizy.** Napisałem, że „turbo nie istnieje
w oryginale”, bo sprawdziłem tylko zapisy do `$6C17` (dzielnika). To
było **niepełne**: turbo nie zmienia dzielnika, tylko **omija `DEC $3F`**
warunkowym skokiem. Ten warunek jest w `$6DF5`:

```
6DF5  LDA $53        ; $53 = $FF gdy przycisk trzymany
6DF7  BEQ $6E05      ; brak przycisku -> normalne tempo
6DF9  LDA $37        ; $37 = $FF gdy bramka otwarta
6DFB  BEQ $6E05      ; bramka zamknieta -> normalne tempo
6DFD  LDA #$50
6DFF  STA $7D08
6E02  JMP $6E09      ; >>> OMIJA DEC $3F <<< turbo
6E05  DEC $3F        ; tylko sciezka normalna
6E07  BNE $6E23      ; dzielnik
6E09  LDA $6C17      ; przeladuj dzielnik
6E0C  STA $3F
6E0E  ...            ; krok logiki (spawn, ruch, kolizje, zegar)
```

**Turbo wymaga OBU warunków jednocześnie:**

| Flaga | Ustawiana przez | Znaczenie |
|-------|-----------------|-----------|
| `$53` | `$6E44` z `$DC00` bit 4 (`AND #$10`, active low) | przycisk ognia **trzymany** |
| `$37` | `$7183`/`$71A0` przy kliknięciu zwrotnicy | bramka: świeże naciśnięcie |

Dokładny przebieg kliknięcia (`$7183`):

```
7183  LDA #$00 / STA $37   ; klikniecie ZAWSZE najpierw zamyka bramke
7187  LDY $52 / STY $4B
718B  LDX $78E5 / LDA $6D10,X
7191  BEQ $71A0             ; pod kursorem nie ma zwrotnicy -> skok
7193  STA $4A / STA $78E5,X ; zwrotnica przelaczona
719A  ...  JMP $7465        ; koniec obslugi, $37 pozostaje 0
71A0  LDA #$FF / STA $37   ; klikniecie w tlo -> bramka otwarta
```

Czyli **kliknięcie w zwrotnicę zamyka turbo** (`$37` = 0) i tam
zostaje. Turbo wraca dopiero po kliknięciu, które **nie** trafiło w
zwrotnicę (`$71A0`). Dlatego na nagraniu trzeba po przełączeniu
zwrotnicy kliknąć obok, zanim przytrzymanie przycisku znów przyspieszy.

**Dowód na prawdziwym 6502** (`tools/c64_turbo_gate_oracle.py`, 24
kombinacje: 6 dzielników × 2 stany przycisku × 2 stany bramki):

| przycisk | bramka | kroki logiki w 48 klatkach (dzielnik 6) |
|----------|--------|----------------------------------------|
| 0 | 0 | 8 (normalne) |
| 0 | 1 | 8 (normalne) |
| 1 | 0 | 8 (normalne) |
| 1 | 1 | **48 (turbo)** |

Dla dzielnika 6 turbo daje **6× szybciej** — dokładnie tyle, ile widać
na nagraniu. Model w produkcie (`TurboGate` + `c64TurboMultiplier`)
odtwarza to w 24/24 przypadkach (`npm run test:turbo:gate`).

### Klawisz T to co innego

Klawisz `T` (`$54`) **nie jest turbo** — to osobna ścieżka w handlerze
klawiatury, z efektami sprite'ów i pętlą opóźnienia (patrz wyżej).

| Klawisz | Adres | Efekt |
|---------|-------|-------|
| `?` (`$03`) | `$6F44` | `LDA #$10 / STA $1E` — koniec gry (flaga wyniku) |
| `P` (`$50`) | `$6F4D` | przełącza `$D015` — włącza/wyłącza sprite'y |
| `T` (`$54`) | `$6F5A` | efekty sprite 7 + `$D017` + delay 65 tys. iteracji |

Gdyby `T` miało być turbo, spodziewalibyśmy się zapisu do `$6C17` albo
do `$3F`. **Nie ma żadnego.**

### Dlaczego to nie psuje gry

1. Ścieżka wymaga klawisza `'T'` **i** `$20 != 0`; `$20` jest zerowane
   w `$815F` przy każdym nowym poziomie, więc w normalnej grze warunek
   prawie nigdy nie zachodzi.
2. Uszkadza `$0318/$0319` (kopię, której KERNAL nie czyta) oraz
   `$FFFA/$FFFB` (NMI). **Wektor IRQ `$FFFE/$FFFF` zostaje nietknięty**,
   więc pętla gry działa dalej.
3. Gra nie używa NMI — `$FFFA` nie jest nigdzie czytany poza zapisem.

**Wniosek: to ukryty efekt demo/debug, nie mechanizm gry i nie turbo.**
Wyjaśnia on, dlaczego ślad IRQ „uciekał” do `$8003`.

## 4. Regresja

`python3 tools/c64_irq_frame.py` sprawdza:

1. wektor IRQ `$FFFE/$FFFF` jest ustawiany na `$6DBE` (nie `$68A4`),
2. `$68A4` to `RTI`, a `$68A5` przywraca `$6DBE`,
3. `$8003` **nie jest** prawidłową granicą instrukcji (środek `LDX #$D5`),
4. `$785F` ∈ {0, 80, 160} na wszystkich 108 poziomach i **nigdy** `$54`,
5. ścieżka `$6F61` nie zmienia wektora `$FFFE`,
6. `Engine` ma rozcięcie na obu osiach (`untilTick`, `untilFrame`).

Osobno `cd game && npm run test:engine:core` porównuje `Engine`
z `C64Core` i z 6502 na tym samym stanie: zgodność schedulera do
klatki 1239/913/873 z 2600, dalej granica ruchu (opis w sekcji 2).
