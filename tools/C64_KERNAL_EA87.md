# `JSR $EA87`, illegal opcody i raster — co jest w obrazie, a co w KERNAL-u

## 1. `unpacked_game.bin` nie zawiera ROM-ów

To nie jest zrzut pamięci 64 KB z podstawionym KERNAL-em i BASIC-em.
To 64 KB, w którym **każdy adres to pamięć programu** — również `$A000`
i `$E000`. Kontrola sygnatur:

| Adres | Prawdziwy C64 | `unpacked_game.bin` |
|-------|---------------|---------------------|
| `$A009` | `CBM BASIC` | `00 A7 00 00 00` |
| `$E000` | `9B D0` (reset KERNAL-a) | `00 FC FC FC F0 F0` |
| `$8004` | `CBM80` | `8E 18 03 8C 19` |
| `$EA87` | kod KERNAL-a | `04 FF AB 0A` (dane gry) |

`$E000` w obrazie to **dane**, nie kod: powtarzający się wzór
`00 FC FC FC F0 F0` to geometria kafli / bitmapa, a nie instrukcje
KERNAL-a. Obraz jest płaskim plikiem 64 KB bez rozróżnienia, co na
prawdziwej maszynie jest RAM-em, a co ROM-em — program gry zajmuje
fizycznie także `$A000`-`$FFFF`, ale na C64 jest tam ROM.

## 2. Co naprawdę robi `$6F1F: JSR $EA87`

Sekwencja jest jednoznaczna:

```
6F1B  A9 37     LDA #$37
6F1D  85 01     STA $01      ; LORAM=1 HIRAM=1 CHAREN=1 -> ROM-y widoczne
6F1F  20 87 EA  JSR $EA87    ; <- wejscie do KERNAL-a
6F22  A9 35     LDA #$35
6F24  85 01     STA $01      ; HIRAM=0 -> RAM pod $E000 z powrotem
```

Port `$01` jest więc **bankowany wokół wywołania**:

- `$37` = `%110111`: `$A000` = BASIC ROM, `$D000` = I/O, `$E000` = KERNAL ROM,
- `$35` = `%110101`: `$A000` i `$E000` = RAM (pod które gra podstawia własne dane).

Na prawdziwym C64 `JSR $EA87` trafia więc w **KERNAL**, a nie w bajty
obrazu. `$EA87` w KERNAL-u C64 to `JMP $E4CE` — wejście do
**`UDTIM`**, rutyny aktualizującej zegar systemowy (`TI`/`TI$`):
inkrementuje licznik `$A0`-`$A2` i woła `$E4D4` (obsługa `TI$`). Ta sama
rutyna jest wołana z IRQ KERNAL-a, więc gra korzysta z gotowego zegara
systemu zamiast liczyć go sama.

**Wniosek: to nie jest depacker kafli ani trick rastrowy.** To zwykłe
wywołanie KERNAL-a z poprawnym bankowaniem portu `$01`.

## 2a. Co robi nasz emulator — i dlaczego ślad się zatrzymywał

`tools/emu6502.py` **ma** pełne bankowanie portu `$01` i osobne tablice
`kernal`/`basic`/`char`. Ale `kernal` jest **stubem**:

```python
self.kernal = bytearray([0x60])*0x2000   # stub: RTS everywhere
```

Czyli 8 KiB bajtów `$60` (`RTS`) pod każdym adresem `$E000`-`$FFFF`.
Weryfikacja: przy `$01 = $37` odczyt `$EA87` daje `$60` (stub), a przy
`$01 = $35` daje `$04` (dane gry z obrazu).

Stub jest poprawny semantycznie dla `JSR $EA87` — `RTS` wraca od razu,
więc gra działa dalej. **Ale stub nie inkrementuje `TI`**, więc zegar
systemowy w emulatorze stoi. To jest właściwe ograniczenie: nie
„depacker”, nie „illegal opcode”, tylko **brak modelu `UDTIM`**.

Wniosek dla wcześniejszej diagnozy: to, że ślad IRQ kończył się na
`$EA87`, nie było dowodem na nietypowy kod gry — było **skutkiem
stuba**. Poprawne zachowanie oryginału to `UDTIM`, a nie `RTS`.

## 2b. Czy gra naprawdę zależy od `UDTIM`? Nie

Sprawdziłem wszystkie dostępy do `$A0`, `$A1`, `$A2` w osiągalnym kodzie:
**21 dostępy, wszystkie w trybie `zp,X`** (`$95`, `$B5`, `$B4`, `$F6`,
`$75`) i **ani jednego w zwykłym zeropage**. To nie jest zegar `TI` —
to **własna tablica trójelementowa per slot pociągu**, adresowana przez
`X` (numer slotu). Potwierdza to istniejący kod: `c64_startup_order.py`
czyta `c.mem[0x6CA6 + c.mem[0xA2 + 4 * slot]]`, czyli krok tablicy to
**4 bajty**, a trzy bajty `$A0,X`/`$A1,X`/`$A2,X` są jej częścią.

Przykłady: `$6B34 STA $A0,X` inicjalizuje rekord, `$75AD DEC $A0,X`
odlicza go, `$75F0 LDA $A0,X` czyta.

**Skutek: stub `UDTIM` w emulatorze nie wpływa na grę.** Gra nie czyta
`TI`; `JSR $EA87` jest wołane, ale żaden wynik tego wywołania nie jest
później odczytywany. Dla zgodności ruchu i gry stub jest wystarczający.

### Zakres indeksu `X` — sprawdzony

Dwa miejsca ustawiają `X` przed zapisem do tablicy: `$6A07 LDX $1B`
(pętla w dół do `$A0`) i `$6B2F LDA $69 / ASL / ASL / TAX` (zapis
`$A0+X`..`$A2+X`). Gdyby `X > $5F`, zapis wyszedłby poza zeropage do
strony stosu. W kampanii **oba źródła są zerowe po inicjalizacji**
(sprawdzone na poziomach 1, 2, 9, 79, 80, 88, 97, 107, 108), więc
pętle zapisują tylko `$A0`/`$A1`/`$A2`. Wzrost tych bajtów w trakcie gry
pochodzi z `$759D STA $1B` i ruchu, a nie z tych pętli.

## 2c. Pozostałe 4 wywołania KERNAL-a

| PC | Cel | Funkcja |
|----|-----|---------|
| `$6F1F` | `$EA87` | `UDTIM` — zegar systemu (wynik nieużywany przez grę) |
| `$78A4` | `$FFBD` | `SETNAM` — nazwa pliku |
| `$78AD` | `$FFBA` | `SETLFS` — numer urządzenia |
| `$CFB5` | `$FFBA` | `SETLFS` |
| `$CFBA` | `$FFD5` | `LOAD` — wczytanie SHAPES/DATA |

Wszystkie mieszczą się w fazie ładowania (`$7890`-`$78B0`, `$CFB5`), a
nie w pętli gry. To kolejny dowód, że pętla gry nie zależy od KERNAL-a.

## 3. Illegal opcody — nie występują

Dekoder `tools/dis6502.py` ma **151 opcodów, wyłącznie udokumentowane**;
żadna z nazw nieudokumentowanych (`SLO`, `RLA`, `LAX`, `SAX`, `DCP`,
`ISC`, …) nie jest w tabeli. Graf sterowania `tools/c64_cfg.py` dekoduje
**1912 instrukcji w 0 nieznanych skoków** — każda osiągalna instrukcja
ma udokumentowany opcode. Gdyby gra używała illegal opcodów, CFG
zgłosiłaby je jako `???` albo nieznany skok.

**Odpowiedź: nie, gra nie używa illegal opcodów.**

## 4. Raster — rekordowo prosty, jeden przeskok

W całym osiągalnym kodzie są tylko **pięć** dostępów do rejestrów VIC:

| Rejestr | PC | Rozkaz | Rola |
|---------|----|--------|------|
| `$D011` | — | brak | — |
| `$D012` | `$6E28` | `STA` | ustawia linię przerwania na stałą z `$EA` |
| `$D016` | `$6A21` | `STA` | inicjalizacja raz, na starcie poziomu |
| `$D018` | `$6A1C` | `STA` | inicjalizacja raz, na starcie poziomu |
| `$D019` | `$6E23` | `INC` | potwierdzenie przerwania (ack) |
| `$D01A` | `$7897` | `STA` | **wyłączenie** przerwania rastrowego (`LDA #$00`) |

To jest klasyczny, **jednopunktowy** raster: jedno przerwanie na klatkę
w linii `$EA`, zero modyfikacji `$D011` w trakcie wyświetlania. Nie ma
tutaj:

- zmiany trybu tekstowego/bitmapowego w trakcie klatki (`$D011`),
- przesuwania ekranu w poziomie (`$D016`) czy banku znaków (`$D018`)
  w środku klatki,
- „FLI”, „AFLI”, „border-lines” ani żadnej innej techniki wymagającej
  wielu przerwań na klatkę.

**Odpowiedź: nie, gra nie robi tricków rastrowych na border-lines ani
migających pasów. Jest jedno przerwanie na klatkę, w stałej linii.**

## 5. Skąd wzięło się podejrzenie „depacker kafli w KERNAL-u”?

Wyłącznie z ograniczenia emulatora, ale nie takiego, jak się wydawało.
`unpacked_game.bin` **nie jest** zrzutem z ROM-ami — plik 64 KB zawiera
dane gry także pod `$A000`-`$FFFF`. Kto czyta ten plik bez bankowania
portu `$01`, widzi pod `$EA87` bajty `04 FF AB 0A`, które dekodują się
jako `ORA $FF04`/`ASL`/`BRK` i wyglądają jak „dziwny kod w KERNAL-u”.

Emulator (`tools/emu6502.py`) robi to **poprawnie**: przy `$37` widzi
ROM, przy `$35` widzi RAM. Problem jest tylko w treści tego ROM:
stub `$60` zamiast prawdziwego KERNAL-a. Więc:

- **nie ma** depackera kafli w `$EA87`,
- **nie ma** illegal opcodów (sekcja 3),
- **nie ma** tricku rastrowego (sekcja 4),
- **jest** niepełny KERNAL: `UDTIM` nie inkrementuje `TI`,
- **prawdziwy depacker kafli** to `$B500`-`$B680`, którego entry
  `$B500`-`$B53F` jest skasowane w dumpach
  (`tools/C64_IMAGE_DIFF.md`, zakresy 10-12).

## 6. Regresja

`python3 tools/c64_kernal_audit.py` sprawdza cztery rzeczy i kończy się
błędem przy każdej niezgodności:

1. **ani jednego** dostępu do `$A0-$A2` w zwykłym zeropage (21 dostępy
   indeksowane to dozwolona tablica per-slot),
2. dekoder ma 151 udokumentowanych opcodów, a graf dekoduje 1912
   instrukcji w 0 nieznanych skoków — czyli **żadnych illegal opcodów**,
3. wywołania KERNAL-a to dokładnie `$6F1F→$EA87`, `$78A4→$FFBD`,
   `$78AD→$FFBA`, `$CFB5→$FFBA`, `$CFBA→$FFD5` i nic więcej,
4. **zero** dostępów do `$D011` i dokładnie 5 dostępów do VIC ogółem
   (`$D018`, `$D016`, `$D019`, `$D012`, `$D01A`).

Sprawdzone negatywnie: dopisanie `$B4` do listy trybów zwykłych wykrywa
`$755B`/`$75CA` jako rzekomy odczyt zegara; dopisanie zapisu `$D011`
wykrywa rzekomy raster-split. Oba błędy są zgłaszane i zatrzymują test.

## 7. IRQ dispatch w KERNAL-u: wyjaśnienie pętli `$FF48` / `$EA31`

Porównanie śladu z disassembly KERNAL-u C64 (`Dotneteer/kliveide`,
`dev/research/c64-rom.txt`, adresy ROM `$FF48` i `$EA31-$EA86`)
rozstrzyga ważne ograniczenie eksperymentalnego mostka z
`c64_prg_boot_irq_trace.py`:

- sprzętowy wektor `$FFFE` wchodzi do `$FF48`; KERNAL odkłada A/X/Y,
  sprawdza bit B ze sprzętowej ramki i wykonuje `JMP ($0314)` (albo
  `JMP ($0316)` dla BRK),
- domyślny wektor `$0314` wskazuje obsługę KERNAL-a od `$EA31`; ta woła
  `$FFEA`/`UDTIM`, aktualizuje kursor i skanuje klawiaturę,
- `$EA7E` odczytuje `$DC0D` (potwierdza źródła CIA1), po czym `$EA81-$EA86`
  odtwarza rejestry i wykonuje `RTI`.

Ten domyślny epilog **nie kasuje flagi rasterowej VIC w `$D019`**.
Jeżeli `$D019` nadal zgłasza włączone IRQ rastrowe, `RTI` pozwala CPU
natychmiast wejść ponownie przez `$FFFE->$FF48`; powtarzające się
`$FF48/$EA31` jest więc zgodne z niepotwierdzonym IRQ VIC, a nie samo w
sobie dowodem wadliwego stosu lub błędu gry. Obsługa własna musi potwierdzić
źródło VIC przed powrotem do KERNAL-a / `RTI`: bootstrap IRQ ma `INC
$D019` pod `$0C97`, a późniejszy handler gry wykonuje `INC $D019` pod
`$6E23`.

Dotychczasowy mostek w `c64_prg_boot_irq_trace.py` jest tylko uproszczonym
A/X/Y + `$0314` dispatch + restore/RTI. Nie emuluje testu BRK ani KERNAL-owej
obsługi UDTIM/kursora/klawiatury/CIA1. Zatem eksperymenty, które usunęły
strażnik IRQ albo zastąpiły bajty mostka, **nie** stanowią wiarygodnego
odtworzenia oryginalnego IRQ. To ustala przyczynę pętli przy niepotwierdzonym
VIC, ale nie rozstrzyga jeszcze pełnego przebiegu bootu ani ekranu widzianego
na C64. Referencyjne listingi: <https://github.com/Dotneteer/kliveide/blob/aadb8fa8f769ecd2ae97c17d46a42308d1310041/dev/research/c64-rom.txt>.
