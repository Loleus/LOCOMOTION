# Stacje w oryginale: $7321, $78E5 i faza celu

## Co wywoluje $7321

`$7321` ma w obrazie dokladnie jednego wywolujacego: `JSR $7321` pod
`$693C`, czyli w sciezce `$6909` (pelna inicjalizacja poziomu). Kolejnosc
`$6909` jest nastepujaca:

```
6909: LDA $20 / BNE $6942     ; $20 != 0 -> reset ekranu, bez planszy
690D: LDA #$38 / STA $7834
6912: JSR $7D00                ; przygotowanie
6915: JSR $69D8                ; wyzerowanie stanu
6918: JSR $6A29                ; parametry poziomu ($785F, $3D, $6C18, $6C17)
691B: JSR $7856                ; kopia mapy kafli do $78E5
691E: JSR $7403                ; tabele kafli
6939: JSR $6998
693C: JSR $7321                ; ODNALEZIENIE STACJI
693F: JMP $6A76                ; losowanie licznikow stacji
```

`$6A29` czyta z rekordu parametrow bajt `w0` (indeks planszy) i przez
tabele `$6A6D` (`00 50 A0 0A 08 06 04 02 00 A2`) dostaje **offset wycinka
planszy w bajtach**; zapisuje go pod `$785F`. Dla A1 jest to `$A0` = 160,
dla A2 `$50` = 80, dla A3 `0`.

## Jak offset trafia do mapy: samomodyfikujacy sie operand

`$785F` nie jest zwykla zmienna. To **mlodszy bajt adresu w instrunkcji
`LDA $7B00,Y` pod `$785E`**:

```
785E: B9 00 7B   LDA $7B00,Y     ; mlodszy bajt operandu lezy w $785F
7861: 9D E5 78   STA $78E5,X
```

Operandy instrukcji zajmuja `$785F` (mlozszy bajt) i `$7860` (starszy
bajt `$7B`). `$6A29` robi `STA $785F`, czyli **wplata offset wycinka
w adres czytania**. Po `$6A29` instrukcja brzmi `LDA $7BA0,Y` dla A1,
`LDA $7B50,Y` dla A2, `LDA $7B00,Y` dla A3. `$6F5E` czyta `$785F` jeszcze
raz, ale juz jako offset danych sprite'ow (`$725C,X`, `$7266,Y`).

Dlatego `$7856` kopiuje **10 bajtow z `$7B00 + $785F`** do `$78E5` ze
stride'em **13 bajtow** na wiersz (`$7856`: `LDA $7B00,Y` / `STA $78E5,X`,
10 bajtow na wiersz, potem 3 bajty odstepu, 8 wierszy, `CPY #$50` konczy
przesuwanie `Y` na 80).

Sprawdzone bajt w bajt dla wszystkich 108 poziomow i wszystkich 12 grup
DATA: `$78E5 + wiersz*13 + kolumna` == `$7B00 + $785F + wiersz*10 + kolumna`.

## Czym jest $78E5

`$78E5` nie jest tabela stacji. To **kopia mapy kafli wycinka planszy**,
8 wierszy po 10 kolumn, zapisana ze stride'em 13 bajtow na wiersz. Trzy
bajty odstepu na wiersz zawieraja nie kafle, lecz smietki danych
sprite'ow (52..76), ktorego `LDA $7B00,Y` nie przepisuje. Dlatego stacje
zawsze mieszcza sie w kolumnach 0..9.

Zwykle bajty w `$78E5` to identyfikatory kafli. **Kody `$1E`..`$21` to
kafle stacji**, a ich maska portu jest w tabeli `$9A21`:

| kod | maska | kierunek |
|---|---|---|
| `$1E` | `$08` | lewo |
| `$1F` | `$04` | dol |
| `$20` | `$02` | prawo |
| `$21` | `$01` | gora |

## Co robi $7321

```
7321: LDX #$FF
7323: STX $6C23          ; $6C23 = 255
7326: INX                ; X = 0
7327: LDA $78E5,X        ; mapa kafli
732A: BNE $732F
732C: STX $71A5          ; zerowy kafelek -> zapamietaj indeks
732F: CMP #$1E
7331: BCC $7372          ; < $1E to nie stacja
7333: CMP #$22
7335: BCS $7372          ; >= $22 to nie stacja
7337: INC $6C23          ; kolejna stacja
733A: STA $60 / STX $61
733E: LDY $6C23
7341: LDA $61
7343: STA $6C92,Y        ; $6C92[stacja] = indeks w mapie kafli
7346: TAX
7347: TYA
7348: STA $6CA6,X        ; $6CA6[indeks w mapie] = numer stacji
734B: TAX
734C: LDY $61
734E: LDA $CE7D,Y        ; tablica pozycji (grafika)
7351: STA $6C42,X
7354: LDA $CEE5,Y
7358: ADC #$04
735A: STA $6C56,X
...
7376: INX
7379: JSR $7465          ; rysowanie kafla
737C: LDX $4C / CPX #$68 / BNE $7327   ; 104 pozycji = 8 wierszy x 13
```

Czyli:

- `$6C23` to **liczba stacji minus jeden**. To modulo, wzgledem ktorego
  `$71E0` zawija indeks celu: `LDA $6C22 / CMP $6C23 / BNE / LDA #$FF /
  STA $6C22 / INC $6C22`. Przy trzech stacjach cel cykli 0,1,2,0,1,2.
- `$6C92[numer stacji]` to indeks w mapie kafli. Z niego `$6AE5`
  (materializacja) i `$73B5` czytaja kod kafla stacji, a z kodu - kierunek
  wyjazdu.
- `$71A5` to indeks ostatniego pustego kafelka (wartosc 0). W obrazie nie
  ma innego odczytu `$71A5` niz `STX $71A5` pod `$732C`.

## Stride 13 potwierdzony geometria oryginalu

`$7321` skanuje **dokladnie 104 pozycji** (`CPX #$68`), czyli 8 wierszy po
13 kolumn. Szerokosc 13 wynika ze skopiowanej mapy: 10 kolumn kafli plus 3
bajty odstepu na wiersz.

Niezalezne potwierdzenie daje oryginalna geometria pikselowa. `$6AFD`
materializujacy pociag czyta:

```
6AFD: LDX $6C92,Y        ; indeks mapy stacji
6B00: LDY $78E5,X       ; kod kafla stacji
6B03: LDA $C768,X       ; x piksela
6B07: ADC #$04
6B0B: LDA $C7D0,X       ; y piksela
6B0F: ADC #$FF
```

Tabele `$C768` i `$C7D0` maja po 104 wpisy, indeksowane indeksem mapy:

```
C768: 24 48 72 96 120 144 168 192 216 240  8 32 56   <- powtarza sie co 13
C7D0: 50 (wiersz 0) / 74 / 98 / 122 / 146 / 170 / 194 / 218
```

Czyli kolumna `c` ma `x = 24 + 24*c` (kolumny 10..12 sa zawinietem poza
ekran: `x = 8, 32, 56`), a wiersz `r` ma `y = 50 + 24*r`. To jest
jednoznacznie siatka **13 kolumn x 8 wierszy**, z czego widocznych jest
10 kolumn.

Wlasna geometria oryginalu daje wiec kolumne i wiersze identyczne jak
`indeks % 13` i `indeks // 13`. Sprawdzone na wszystkich stacjach
kampanii (575 stacji, 108 poziomow):

- `indeks % 13` mieści sie zawsze w `0..9` (kolumny widoczne),
- `indeks // 13` mieści sie zawsze w `0..7` (wiersze mapy),
- najwiekszy indeks stacji to 100 = wiersz 7, kolumna 9, czyli ostatnia
  komorka widocznej planszy,
- przy stride 10 pojawiłby sie wiersz 10, ktorego w 8-wierszowej mapie nie ma.

## Faza celu w A1

Dla A1 mapa `$78E5` ma stacje pod indeksami 9, 54, 56, czyli
(kolumna 9, wiersz 0), (2, 4) i (4, 4) - dokladnie pozycje HD
`[[9.5,0.5],[2.5,4.5],[4.5,4.5]]`. Kody stacji to `$1F` (dol), `$21` (gora)
i `$20` (prawo), czyli A jedzie w dol, B w gore, C w prawo.

`$6C23` = 2, wiec indeks celu `$6C22` cykluje przez 0, 1, 2. `$71E0`
przesuwa go o jeden przy kazdym ciele planisty `$6AB3`, czyli co
`($3D+1)*$6C17` = 10 klatek A1. Pierwszy pociag startuje z tej stacji,
ktorej licznik `$6C7E` jest najmniejszy, a jego cel to liczba przesuniec
`$71E0` modulo 3.

## Zgodnosci HD

`game/tools/c64-station-discovery-test.ts` uruchamia oryginal dla wszystkich
108 poziomow kampanii (`tools/c64_station_audit.py`) i porownuje:

- liczbe stacji (`$6C23` + 1) z tablica stacji planszy HD,
- pozycje stacji odczytane z oryginalnych tabel `$C768`/`$C7D0` z pozycjami
  HD, oraz z geometria wyliczona ze stride'u 13,
- **kolejnosc** stacji (kolejnosc skanu mapy kafli: od gory do dolu, od
  lewej do prawej) z kolejnoscja stacji w HD,
- kody stacji z zakresu `$1E..$21` i maski portow z `$9A21`,
- parametry poziomu: `$6C18` = `maxRobots`, `$3D` = `spawnInterval`,
  `$6C17` = dzielnik ticka.

Wynik: 108 poziomow, 575 stacji, zero rozbieznosci.
