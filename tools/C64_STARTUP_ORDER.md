# Kolejnosc startu A1: obsluga przerwania, bramka planisty i pierwszy pociag

## Obiekt przerwania, nie petla glowna

Adres `$6DC0` nie jest petla glowna: zakonczony jest `RTI` pod `$6E34`, wiec
to obsluga przerwania rastera. Wywolywana raz na klatke PAL ( `$D012=$EA`
na poczatku i koncu obslugi ). Kolejnosc wywolan w jednym wejsciu:

| adres | rutyna | czestotliwosc |
|---|---|---|
| `$6DED` | `$6BAF` materializacja | kazda klatka |
| `$6E0E` | `$6AB3` planista | co `$6C17` klatek |
| `$6E11` | `$750E` ruch i dostawa | co `$6C17` klatek |
| `$6E14` | `$70CF` kolizje | co `$6C17` klatek |
| `$6E17` | `$7053` awarie | co `$6C17` klatek |
| `$6E1A` | `$7002` zegar | co `$6C17` klatek |
| `$6E1D` | `$6BA0` odliczanie ostrzezenia | co `$6C17` klatek |

Bramka jest w `$6E05–$6E0C`: `DEC $3F`, a po zerze `$3F` ladowany jest
wartoscia `$6C17`. Sciezka `$6DF5–$6E02` (przy aktywnym turbo i przełączniku)
pomija odliczanie i wywoluje caly lancuch co klatke. W A1 `$6C17=2`, wiec
lanciuch planisty i ruchu dziala co 2 klatki PAL.

Potwierdzenie dynamiczne: `tools/c64_startup_order.py` uruchamia prawdziwa
obsluge `$6DC0` raz na klatke po pelnej inicjalizacji `$6909` i zapisuje
kolejnosc wywolan. Dla A1 daje to dokladnie powyzsza kolejnosc, a `$71E0`
(przesuniecie celu) pojawia sie w srodku lancucha co 5 wywolan `$6AB3`.

## Czestotliwosc planisty i przesuwanie celu

`$6AB3` na poczatku zmniejsza `$3C`; gdy `$3C` przejdzie przez zero, `$3C`
ladowane jest `$3D` i dopiero wtedy wykonywana jest rescia:

```
6AB3: DEC $3C      6AC5: JSR $71E0   ; przesuniecie $6C22
6AB5: LDA $3C      6AC8: LDX $6C23   ; skan licznikow $6C7E
6AB7: BPL $6AE4    6ACB: DEC $6C7E,X
6AB9: LDA $3D      6ACE: BEQ $6AD4   ; zerowy licznik -> uzupelnienie
6ABB: STA $3C
```

Czyli jedno „cialo” planisty, a z nim jedno przesuniecie celu przez `$71E0`,
zdarza sie co `$3D+1` wywolan `$6AB3`, czyli co `($3D+1)*$6C17` klatek.
Dla A1 (`$3D=4`, `$6C17=2`) co 10 klatek. `$71E0` zwija `$6C22` wzgledem
`$6C23`, ktory jest najwyzszym indeksem stacji (`$7321`).

Skan licznikow idzie kaskadowo: kazde cialo planisty zmniejsza licznik
stacji o najwyzszym indeksie (`$6C23` w `$6C7E,X`), a gdy ten nie osiagnal
zera, zmniejsza nastepny o nizszym indeksie, az do `$6ACB`/`$6AD1`. Stacja,
ktorej licznik osiagnal zero, odchodzi: jej licznik dostaje nowa wartosc
`$71F1 | $80` i ostrzezenie 100 (`$6C6A`), a `$6C24` zwieksza sie o jeden.
Poniewaz do pierwszego odjscia wszystkie liczniki maleja raz na cialo
planisty, pierwszy pociag odchodzi ze stacji z najmniejszym licznikiem
(przy remisie o najwyzszym indeksie), a jego cel to liczba przesuniec
`$71E0` modulo liczba stacji.

## Ile pociagow moze byc w lotie

`$6AB3` najpierw porownuje `$6C24` z `$6C18` (`$6ABD–$6AC3`) i przy rownosci
konczy bez przesuniecia celu i bez skanu. `$6C24` zwieksza sie przy
zapowiedzi (`$6ADC`), a zmniejsza przy dostawie (`$7570`) i po koncu animacji
awarii (`$70AF`). `$6C18` to wiec limit pociagow w locie, a nie limit slotow
na planszy (slotow jest siedem, `$6C26–$6C2C`).

Porownanie wszystkich 108 poziomow potwierdza przeniesienie parametrow:
`maxRobots` w HD to dokladnie `$6C18`, `orders` to `$6C19`, `crashes` to
`$6C1A`, `tick*100` to `$6C17`, a `spawnInterval` to `$3D`. Dla A1: `$6C18=3`,
`$6C19=5`, `$6C1A=10`, `$6C17=2`, `$3D=4`. HD nie pozwala wiec miec wiecej
pociagow w locie niz oryginal.

## Start A1

- `$6C22` startuje od zera (`$69F0`), `$6C23` numeruje stacje (`$7321`).
- `$6A76` losuje liczniki stacji kolejno od najwyzszego indeksu w dol.
- `$6A76` wycztuje kolejno bajt `$10`, `$11`, `$12` z rekordu poziomu;
  bajt `$16` przez tabele `$6A70` daje `$3D`, bajt `$18` przez tabele `$6C11`
  daje `$6C17`. Dla A1 rekord daje `($16=3, $18=10)`, czyli `$3D=4`,
  `$6C17=2`.
- Pierwsze ostrzezenie pojawia sie po `min(liczniki)` cialach planisty, a
  materializacja po kolejnych 99 odliczeniach `$6BA0`, czyli 99 bramkow
  `$6C17` klatek pozniej. Dla A1 pierwszy pociag wypada w klatce
  `10*min(liczniki)+197`.

## Mapa stacji: $7321, $78E5 i numeracja

`$7321` ma jedynego wywolujacego: `JSR $7321` pod `$693C`, w sciezce
`$6909`, tuz przed `JMP $6A76`. `$7321` skanuje mape kafli w `$78E5`
dokladnie 104 pozycji (8 wierszy x 13 kolumn) i traktuje kody `$1E..$21`
jako stacje:

- `$6C23` = liczba stacji **minus jeden**. To modulo, wzgledem ktorego
  `$71E0` zawija indeks celu `$6C22`.
- `$6C92[numer stacji]` = indeks w mapie kafli. `$6AE5` (materializacja)
  i `$73B5` uzywaja go, aby odczytac kod kafla stacji i kierunek wyjazdu.
- `$6CA6[indeks w mapie]` = numer stacji (odwrotna tablica).

Mapa w `$78E5` to kopia wycinka planszy zrobiona przez `$7856` ze stride'em
13 bajtow na wiersz (10 kolumn kafli plus 3 bajty odstepu). Offset wycinka
bierze `$6A29` z rekordu parametrow przez tabele `$6A6D` i zapisuje pod
`$785F`. `$785F` to **mlodszy bajt adresu w instrunkcji `LDA $7B00,Y` pod
`$785E`**, wiec `$6A29` samomodyfikuje adres czytania i `$7856` kopiuje
`$7B00 + $785F` do `$78E5`. Sprawdzone bajt w bajt dla wszystkich 108
poziomow.

Geometria oryginalu potwierdza stride 13: `$6AFD` czyta pozycje pikseli
stacji z tabel `$C768` (x) i `$C7D0` (y), indeksowanych indeksem mapy.
Kolumna `c` ma `x = 24 + 24*c`, wiersz `r` ma `y = 50 + 24*r`, czyli siatka
13 kolumn x 8 wierszy z widocznymi 10 kolumnami (kolumny 10..12 sa
zawiniete poza ekran). Dla wszystkich 575 stacji 108 poziomow
`indeks % 13` mieści sie w `0..9`, `indeks // 13` w `0..7`, a najwiekszy
indeks to 100 = ostatnia komorka widocznej planszy.

Masy portow stacji sa w tabeli `$9A21`: `$1E`=$08 (lewo), `$1F`=$04 (dol),
`$20`=$02 (prawo), `$21`=$01 (gora). Dla A1 stacje A, B, C maja kody
`$1F`, `$21`, `$20`, czyli A jedzie w dol, B w gore, C w prawo.

Numeracja stacji jest wiec kolejnoscia skanu mapy kafli: od gory do dolu,
od lewej do prawej. W A1 `$6C92` = `[9, 54, 56]`, a pozycje to
A `(9,0)`, B `(2,4)`, C `(4,4)`. Szczegoly w `tools/C64_STATION_DISCOVERY.md`.

## Zgodnosci HD

- `game/tools/c64-startup-order-test.ts` porownuje HD z trace'em prawdziwej
  obslugi `$6DC0`: kolejnosc wywolan, bramka `$6C17`, czestotliwosc
  `$71E0`, liczniki `$6A76`, stacja i cel pierwszego pociagu, oraz fakt, ze
  HD materializuje przed planistą (wartosc celu sprzed `$71E0`).
- `game/tools/c64-production-startup-test.ts` uruchamia produkcyjny start dla
  wszystkich 256 nasion entropii i zapisuje pominiete proby, znaczniki
  czasu, trasy i maksymalna liczbe pociagow w locie. Rozklad pierwszych
  tras jest identyczny jak w zrodle: A→A 24, A→B 25, A→C 27, B→A 34, B→B 30,
  B→C 29, C→A 26, C→B 35, C→C 26.
- `game/tools/c64-a1-first-route-audit-test.ts` porownuje 312 kontrolowanych
  startow z oryginalem i wymaga wystapienia wszystkich dziewieciu tras.
  A→A jest legalna trasa pierwszego pociagu i pozostaje legalna.
- `game/tools/c64-station-discovery-test.ts` uruchamia oryginal dla wszystkich
  108 poziomow kampanii (`tools/c64_station_audit.py`) i porownuje liczbe
  stacji, pozycje odczytane z oryginalnych tabel `$C768`/`$C7D0`, kolejnosc
  stacji, kody `$1E..$21`, maski portow `$9A21` i parametry poziomu.
  108 poziomow i 575 stacji bez rozbieznosci.

Nie dodano zadnej blokady trasy. Nie udowodniono tezy, ze oryginal zawsze
wybiera B→A; w 256 kontrolowanych fazach B→A pada 34 razy, a A→A 24 razy.
