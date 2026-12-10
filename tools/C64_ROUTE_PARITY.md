# Zgodność tras source ↔ HD (regresja `npm run test:routes`)

## Problem

Oryginał (C64, Kingsoft 1992) **nie szuka trasy w grafie**. Pociąg prowadzi
*interpretator skryptów kafelka*: kod kafelka komórki decyduje, które ramiona
są połączone, a skrypt kafelka prowadzi pociąg do następnej komórki, gdzie
rekord `$FF` niesie delta indeksu mapy i nowy heading.

HD (remake w `game/`) buduje graf z maski portów z `$9A21` i modeluje każdą
komórkę trój- i czteroportową jako zwrotnicę z dwoma stanami. Pytanie brzmi:
**czy HD odtwarza trasy oryginału co do komórki, ramienia i długości?**

## Metoda

Trzy elementy:

1. **`tools/c64_route_export.py`** — eksporter. Uruchamia interpreter skryptów
   ROM-u (`$75CA`–`$7642`) dla każdej stacji każdego poziomu kampanii i
   zapisuje:
   * `grid` — siatkę kodów kafelków 10×8 poziomu,
   * `tiles` — opis każdego kodu w tym poziomie: maska portów z `$9A21`,
     **wiring** (które ramiona łączą skrypty kafelka), **partner** (drugi
     stan zwrotnicy z tabeli `$6D10`) i `partner_wiring`,
   * `stations` — dla każdej stacji: komórki trasy, **krok po kroku** ruch
     po oryginale (`entry` → `exit`, zdarzenie `next` / `arrive` / `blocked` /
     `wait`) oraz powód zakończenia (`final`).
2. **`game/tools/c64-route-parity-test.ts`** — regresja. Odtwarza każdą trasę
   na grafie HD zbudowanym przez `game/src/game/level.ts` i wymaga:
   * tych samych komórek w tej samej kolejności i tej samej długości,
   * tych samych ramion wejścia i wyjścia w każdym kroku,
   * tego samego powodu zakończenia trasy,
   * zgodności tabeli `TILE_PAIRS` z wiringiem, który wynika z ROM-u,
   * zgodności stanu każdej zwrotnicy HD z kodem kafelka w komórce.
3. **`game/package.json` → `npm run test:routes`** — jedno polecenie:
   ```bash
   cd game && npm run test:routes
   ```
   Test bundluje się przez `esbuild` (już jest w `devDependencies`, więc
   nic nie dochodzi z sieci) i kończy się **błędem przy każdej niezgodności**.

## Adresy w ROM-ie

| Adres | Znaczenie |
|---|---|
| `$78E5` | okno mapy: 8 wierszy × 10 kolumn, **stride 13 bajtów** |
| `$9A21` | maska portów kodu kafelka (N=1, E=2, S=4, W=8) |
| `$6D10` | tabela „drugiego stanu” kodu kafelka (zwrotnica ↔ zwrotnica) |
| `$C979` | tablica skryptów: 8 bajtów na kod, 4 sloty (heading 0/2/4/6) |
| `$C957`/`$C953` | skrypt startowy stacji (spawn) |
| `$75CA` | czytanie kodu kafelka i wybór skryptu według headingu |
| `$75F0` | interpreter skryptu: `$FE` = przyjazd, `$FD` = zwrotnica, `$FF` = następna komórka |
| `$75B6` | obsługa `$FF` (delta indeksu + nowy heading) |
| `$7559` | obsługa `$FE` (pociąg dojechał do stacji) |

## Rodzaje kafelków w kampanii

| Rodzaj | Kody | Znaczenie |
|---|---|---|
| `empty` | `$00`, `$22`–`$29` | brak portów, tło |
| `track` | `$13`–`$18`, `$1D` | prosty lub zakręt (dwa ramiona) |
| `switch` | `$01`–`$12` | trzy- lub czteroportowa zwrotnica, dwa stany |
| `signal` | `$19`/`$1A`, `$1B`/`$1C` | prosty semafor: zamknięty / otwarty |
| `station` | `$1E`–`$21` | platforma (odwrócenie pociągu) |

### Semafor: `$1B` to stan **zamknięty**, `$1C` — **otwarty**

Wniosek z ROM-u: `$1B` (maska `$05`, osie N–S) nie ma **żadnego** skryptu,
a `$1C` ma skrypt N↔S. Para `$1B↔$1C` z tabeli `$6D10` to zatem para
„zamknięty / otwarty” tego samego semafora N–S — tak jak `$19` (zamknięty,
E–W) i `$1A` (otwarty, E–W). To wyjaśnia, dlaczego `J2 (5,3)` z kafelkiem
`$1B` nie jest skrzyżowaniem: to zamknięty semafor, a HD modeluje go jako
zwrotnicę z w pełni zamkniętym stanem (`pairings[0] = [-1,-1]`).

W kampanii występują **3** kafelki `$1B` (poziomy J2/J5/J8) i **0** kafelków
`$1A`. Żadna z 575 tras nie wchodzi na semafor, więc nie zmienia to tras —
ale regresja pilnuje stanu semafora w HD.

### Kody 3-portowe a 4-portowe

Wszystkie komórki 3-portowe kampanii mają kody `0x03, 0x05, 0x07, 0x09, 0x0B,
0x0D, 0x0F, 0x11` (łącznie 1911 wystąpień), a wszystkie 4-portowe — wyłącznie
`0x01` (75 wystąpień). To rozróżnienie jest jednoznaczne: kod `0x01` ma maskę
`$0F` (cztery ramiona), a kody 3-portowe maski `$07`/`$0D`/`$0E`/`$0B`.
Przy wejściu do komórki `$01` pojawiają się **wszystkie cztery** kierunki
(W=27, S=24, E=21, N=24), a trasa przechodzi przez nią wyłącznie wzdłuż osi
E–W — zgodnie z parą ROM `$01↔$02` (stan początkowy: E–W).

## Wynik

```
route parity ok: 575 station routes, 8640 cells, 4060 steps,
1986 switches, 3 signals, terminals 168 arrive / 407 blocked / 0 wait
```

* 108 poziomów kampanii (12 gier × 9 poziomów), 575 stacji,
* 8640 komórek mapy (108 × 80) — na każdej komórce z portami stoi wierzchołek
  HD o **tych samych ramionach** (nie tylko tej samej liczbie),
* 4060 kroków trasy — ten sam cel, to samo wejście, to samo wyjście,
* 1986 zwrotnic (1911 trójportowych + 75 czteroportowych) — stan HD = stan
  kodu kafelka w ROM-ie, drugi stan = wiring partnera z `$6D10`,
* 3 semafory — stan zamknięty zgodny z oryginałem,
* terminale: **168** dostaw (`arrive`), **407** zatrzymań na zamkniętej
  zwrotnicy (`blocked`), **0** `wait`.

## Co regresja wykrywa

Sprawdzone negatywnie (na produkcyjnej tabeli `TILE_PAIRS` i na obsłudze
semaforów) — regresja pada w każdym z tych przypadków:

| Wprowadzona zmiana | Co wypisuje test |
|---|---|
| `TILE_PAIRS[3] = ['E','S']` (zamiast `['N','S']`) | `TILE_PAIRS[3] is ES, the original wires NS` + `HD switch state 0 wires ES` + rozjazd trasy |
| `tile === 25` zamiast `tile === 25 \|\| tile === 27` | `J2 5,3: HD signal state is open, the original is closed` |
| zmiana danych źródłowych | `the exported routes changed — review the source data and update the digest` |

## Granice dowodu

Regresja dowodzi zgodności **modelu routingu**: komórek, ramion, stanów
zwrotnic i terminali. Nie dowodzi zgodności czasu ani animacji — te są
osobnym tematem (`tools/TIMING_C64.md`). Nie obejmuje też poziomów spoza
kampanii (36 planszów HD z `levels.json` ma inne pochodzenie niż 36 planszów
oryginału) oraz gry poza trybem „pociąg startuje ze stacji”: pociągi
materializowane w trakcie gry korzystają z tej samej tabeli skryptów, ale
ich trasa zależy od losowania celu i od przełączników ustawionych przez
gracza.

## Powiązane pliki

| Plik | Rola |
|---|---|
| `tools/c64_route_export.py` | eksporter tras + tabeli wiringu z ROM-u |
| `tools/c64_route_oracle.py` | oracle: interpreter skryptów, `source_wiring`, stacje |
| `tools/c64_tile_scripts.py` | dekoder skryptów kafelka (adresy ROM-u) |
| `tools/c64_hd_route_compare.py` | porównanie ścisłe source↔HD (python) |
| `tools/c64_route_trace.py` | tracer runtime do walidacji oracle'a |
| `game/tools/c64-route-parity-test.ts` | regresja w repozytorium |
| `game/src/game/level.ts` | model HD: `TILE_PAIRS`, `buildGraph` |
