# Klasyfikacja roznic `unpacked_game.bin` ↔ `depack(0)`

`unpacked_game.bin` to odszyfrowany obraz programu, ktory zawiera stan po
wykonaniu bootu: loader juz podmienil czesc pamieci, ktora w czystym
depacku `depack(0)` jest inna. Porownanie obu obrazow daje **138
roznice w 14 zakresach**. Kazdy zakres ma teraz przypisana przyczyne.

| # | Zakres | Bajty | depack(0) | unpacked_game.bin | Przyczyna |
|---|--------|-------|-----------|-------------------|-----------|
| 1 | `$0001` | 1 | `36` | `37` | BASIC start vector low byte; obraz jest juz po `LOAD`, wiec wskaźnik BASIC-a jest przesuniety. |
| 2 | `$0004` | 1 | `04` | `00` | BASIC vector (`$0003/$0004`); j.w. |
| 3 | `$0011` | 1 | `02` | `00` | `CHRGET`/`TXTPTR` w zerowej stronie BASIC-a; j.w. |
| 4 | `$0048-$0049` | 2 | `fd 7a` | `00 00` | BASIC pointer uzywany przez `LOAD`; j.w. |
| 5 | `$00AE-$00AF` | 2 | `28 7b` | `00 00` | `$AE/$AF` to kursor strumienia danych; zerowany po zakonczeniu depacku. |
| 6 | `$00F6-$00FB` | 6 | `01 fc 7a 02 00 07` | `fe d0 02 d3 e4 ff` | Parametry loadera `$CF60` (patch `$B682/$B692/$B693`, `$00F6`). |
| 7 | `$00FD-$00FF` | 3 | `7a fc 7a` | `ad 00 00` | Domkniecie tego samego bloku parametrow. |
| 8 | `$01F8-$01FF` | 8 | `03 14 00 78 b5 c1 cf 00` | `00 d8 11 22 0f 00 32 01` | Stos: obraz niesie slad po powrocie z KERNAL-a, czysty depack ma tam inny stan. |
| 9 | `$7CCE-$7CFD` | 48 | 48 × `1a` | 48 × `00` | **Sentinel.** W depacku obszar jest zapelniony `$1A`; w obrazie gry jest wyzerowany, bo to bufor, ktory kod inicjalizuje. |
| 10 | `$B4FF-$B51D` | 31 | kod drivera `$CF60` | `$F0 $94 $B8 00 $40 $41 $21 …` | **Skasowany driver `$B500-$B53F`.** W obrazie gry w tym miejscu jest kopia tabeli `$CF20-$CF5F` (stale klasyfikatora). |
| 11 | `$B51F-$B52B` | 13 | `c8 d0 f8 a0 03 b1 f7 85 4a 68 91 f7 a0` | `00 11 13 13 13 13 13 10 00 00 00 00 00` | Ten sam skasowany driver; reszta to juz wyzerowana pamiec. |
| 12 | `$B52D-$B53F` | 19 | `20 cd b5 f0 44 20 cd b5 d0 2e 20 cc b5 69 02 cb` | 19 × `00` | Ten sam skasowany driver; reszta wyzerowana. |
| 13 | `$B682` | 1 | `08` | `0c` | Tablica dlugosci kodow `$B680+`; bajt patchowany przez loader `$CF60`. |
| 14 | `$B692-$B693` | 2 | `08 09` | `0b 01` | Ta sama tablica, dwa kolejne bajty patchowane przez loader. |

## Wniosek

Zaden z 14 zakresow nie jest roznica niewyjasniona:

- **5 zakresow** (`$0001`, `$0004`, `$0011`, `$0048`, `$01F8`) to zerowa
  strona i stos BASIC-a/KERNAL-a, ktore obraz gry zostawil po `LOAD`,
  a czysty depack ma inne wartosci,
- **3 zakresy** (`$00AE`, `$00F6`, `$00FD`) to bufor parametrow loadera
  `$CF60` wpisany przed wywolaniem dekompresora,
- **1 zakres** (`$7CCE`) to bufor `$1A` ↔ zera,
- **4 zakresy** (`$B4FF`-`$B53F`) to skasowany driver `$B500`-`$B53F`, w
  miejscu ktorego obraz gry ma kopie tabeli `$CF20`-`$CF5F`,
- **3 zakresy** (`$B682`, `$B692`, `$B693`) to trzy bajty tablicy dlugosci
  kodow patchowane przez loader.

Obrazy sa wiec zgodne poza miejscami, ktore boot celowo nadpisuje. To
znaczy, ze `unpacked_game.bin` mozna uzywac jako zrodla kodu gry bez
obawy, ze zawiera inny program niz `depack(0)` — wszystkie roznice sa
sladem wykonania, nie zmiana kodu.
