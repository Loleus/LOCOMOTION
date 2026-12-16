# Zgodność tras source ↔ HD (regresja `npm run test:routes`)

## Problem

Oryginał (C64, Kingsoft 1992) **nie szuka trasy w grafie**. Pociąg prowadzi
*interpretator skryptów kafelka*: kod kafelka komórki decyduje, które ramiona
są połączone, a skrypt kafelka prowadzi pociąg do następnej komórki, gdzie
rekord `$FF` niesie delta indeksu mapy i nowy heading.

HD (remake w `game/`) buduje graf z maski portów z `$9A21` i modeluje każdą
komórkę trój- i czteroportową jako zwrotnicę z dwoma stanami. Pytanie brzmi:
**czy HD odtwarza trasy oryginału co do komórki, ramienia i długości — także
po przełączeniu zwrotnic przez gracza?**

## Stan zwrotnicy w oryginale: to **kod kafelka w mapie**

Przełącznik zwrotnicy w ROM-ie (`$718B`) nie ma własnej tablicy stanów:

```
718B: LDX $78E5,Y     ; kod kafelka klikniętej komórki mapy
718E: LDA $6D10,X     ; drugi stan tego kodu (0 = to nie zwrotnica)
7191: BEQ $71A0
7193: STA $4A
7195: STA $78E5,Y     ; przepisanie mapy: nowy kod = drugi stan
7198: LDX #$03 / STX $7D07   ; sygnalizacja zmiany
```

Czyli **stan zwrotnicy to bajt w oknie mapy `$78E5`**, a przełączenie
podstawia kod partnera z tabeli `$6D10`. HD trzyma oba wiringi w
`Junction.pairings` i przełącza indeks — modele są równoważne wtedy i tylko
wtedy, gdy oba stany łączą dokładnie te same ramiona.

To daje **dowód kompletny**: decyzja oryginału o tym, przez które ramię
pociąg wychodzi, jest **lokalna dla komórki** (skrypt kafelka). Jeśli dla
każdej komórki i dla każdego jej stanu HD łączy te same ramiona w ten sam
sposób, to trasy są równe w **każdej** konfiguracji zwrotnic — nie tylko w
tej początkowej.

## Metoda

Trzy elementy:

1. **`tools/c64_route_export.py`** — eksporter. Uruchamia interpreter skryptów
   ROM-u (`$75CA`–`$7642`) dla każdej stacji każdego poziomu kampanii i
   zapisuje:
   * `grid` — siatkę kodów kafelków 10×8 poziomu,
   * `tiles` — opis każdego kodu w tym poziomie: maska portów z `$9A21`,
     **wiring** (które ramiona łączą skrypty kafelka), **partner** (drugi
     stan zwrotnicy z tabeli `$6D10`) i `partner_wiring`,
   * `switches` — komórki ze zwrotnicami (i semaforami) poziomu,
   * `configs` — trasy w kilku konfiguracjach zwrotnic:
     * `initial` — stan początkowy,
     * `single` — po jednym przełączeniu (jedna konfiguracja na zwrotnicę),
     * `all` — wszystkie zwrotnice w drugim stanie,
     * `random` — deterministyczny podzbiór (LCG, ziarno = numer poziomu),
   * dla każdej stacji w każdej konfiguracji: komórki trasy, **krok po kroku**
     ruch po oryginale (`entry` → `exit`, zdarzenie `next` / `arrive` /
     `blocked` / `wait`) oraz powód zakończenia (`final`).
2. **`game/tools/c64-route-parity-test.ts`** — regresja, w dwóch warstwach:
   * **per komórka**: dla każdej komórki każdego poziomu ramiona połączone
     przez oryginał (ramię wejścia → ramię wyjścia) muszą być równie
     połączone przez HD — **dla obu stanów** zwrotnicy; to jest dowód
     kompletny, ważny dla każdej konfiguracji;
   * **per trasa**: każda trasa każdej konfiguracji jest odtwarzana na
     grafie HD i musi przejść przez te same komórki, tymi samymi ramionami i
     zakończyć się z tego samego powodu;
   * do tego zgodność tabeli `TILE_PAIRS` z wiringiem ROM-u i zgodność
     „drugiego stanu” z tabeli `$6D10`.
3. **`game/package.json` → `npm run test:routes`** — jedno polecenie:
   ```bash
   cd game && npm run test:routes
   ```
   Test bundluje się przez `esbuild` (już jest w `devDependencies`, więc
   nic nie dochodzi z sieci) i kończy się **błędem przy każdej niezgodności**.

## Łańcuch dowodu: ROM → interpreter → graf HD → silnik HD

Regresja z punktu 2 porównuje HD z **oracle'em** (`tools/c64_route_oracle.py`),
czyli z moją reimplementacją interpretera skryptów w Pythonie. Żeby domknąć
łańcuch, trzeba sprawdzić jeszcze dwa ogniwa:

| krok | narzędzie | co porównuje |
|---|---|---|
| 1 | `tools/c64_route_execution.py` | kod ROM-u vs oracle |
| 2 | `game/tools/c64-route-parity-test.ts` | oracle vs graf HD |
| 3 | `game/tools/c64-engine-route-test.ts` | kod ROM-u vs **silnik HD** |

**Krok 1** uruchamia oryginalny kod 6502: `$6AE5` materializuje pociąg na
stacji (argument X = indeks stacji, cel z `$6C22`), `$750E` przesuwa każdy
pociąg o jeden krok, a narzędzie zapisuje indeks mapy ($A2 + 4*slot), który
pociąg faktycznie odwiedza. Pociąg dostaje cel = stacja, na której kończy
się trasa oracle'a (żeby dostawa zgadzała się co do komórki); trasa
kończąca się na zamkniętej zwrotnicy dostaje cel, którego trasa nie
odwiedza. Oczekiwanie na zwrotnicy (`$FD` czeka na licznik `$77`) nie
zmienia trasy, więc w walidacji jest skracane do jednego kroku.

Wynik: **575 tras, 4060 komórek, 0 niezgodności** — kod oryginału prowadzi
pociąg dokładnie przez komórki, które podaje oracle. Regresja w repo:
```bash
cd game && npm run test:routes:execution     # ok. 1 min
```

To rozstrzyga też, że **bufor trasy** (`$0E45` + 64*slot, wypełniany z tablicy
`$C678` zależnie od celu) **nie wpływa na trasę** — oracle go w ogóle nie
modeluje, a mimo to zgadza się z wykonaniem oryginału dla każdej stacji.

**Krok 3** porównuje wykonanie oryginału z **silnikiem HD**: robot jest
materializowany na stacji (`spawnRobotAt`), a silnik prowadzi go przez
prawdziwy ruch, prawdziwą decyzję zwrotnicy (`Junction.pairings`), prawdziwą
dostawę i prawdziwe odwrócenie na złej stacji. Porównywane są komórki, nie
czasy. Jedyna różnica interpretacyjna: silnik HD zatrzymuje robota **przed**
zamkniętą zwrotnicą (na granicy komórki), a oryginał zmienia już indeks mapy
na tę komórkę — dlatego komórka, na którą patrzy zatrzymany robot, należy do
jego trasy.

Wynik: **575 tras, 4060 komórek, 0 niezgodności** — silnik HD prowadzi
każdego robota przez dokładnie te same komórki co oryginał. Regresja w repo:
```bash
cd game && npm run test:routes:engine     # ok. 1 min
```

## Przełączenie zwrotnicy w locie: oryginał, oracle i silnik HD

Rdzeniem gry nie jest trasa, tylko **zwrotnica**. Pociąg, który wjedzie na
zamknięte ramię, zatrzymuje się na granicy kafla i czeka, aż gracz przełączy
tę zwrotnicę. Oryginał czyta kod kafla ponownie, gdy pociąg stoi, więc
widzi nowy stan dokładnie wtedy, kiedy pociąg go potrzebuje (`$75CA` po
`$75F0`; przełączenie to `$7183`, które zapisuje kod partnera z `$6D10` do
`$78E5`).

Model ten odtworzono w trzech miejscach:

| model | narzędzie | co robi |
|---|---|---|
| oryginał | `tools/c64_route_execution.py --flip` | prawdziwy kod 6502: `$6AE5` + `$750E` + `$7183` |
| oracle | `reactive_route()` w `tools/c64_route_oracle.py` | interpreter skryptów z przełączeniem |
| silnik HD | `game/tools/c64-engine-flip-test.ts` | prawdziwy silnik HD z `toggleJunction()` |

Reguła porównania: pociąg startuje ze stacji, jedzie do pierwszego
zamkniętego ramienia, gracz przełączy tę zwrotnicę (jedna zmiana na trasę),
a porównanie obejmuje trasę do ramienia, samo przełączenie i **30 komórek
po** nim. Pociąg, który jedzie w kółko, jest ucinany w tej samej komórce w
obu modelach, żeby porównanie było dobrze określone.

Wynik: **575 tras, 9063 komórek, 407 przełączeń, 0 niezgodności** — kod
6502, oracle i silnik HD przełączają tę samą zwrotnicę w tym samym miejscu
i pociąg jedzie dalej tą samą drogą. Regresja w repo:
```bash
cd game && npm run test:routes:flip     # ok. 2 min
```

Sprawdzone negatywnie: gdy `toggleJunction()` nie wypuszcza robota, który
stoi przed zwrotnicą, trasa HD skraca się (30 komórek zamiast 39) i
regresja pada.

## Adresy w ROM-ie

| Adres | Znaczenie |
|---|---|
| `$78E5` | okno mapy: 8 wierszy × 10 kolumn, **stride 13 bajtów** |
| `$9A21` | maska portów kodu kafelka (N=1, E=2, S=4, W=8) |
| `$6D10` | tabela „drugiego stanu” kodu kafelka (zwrotnica ↔ zwrotnica) |
| `$718B` | **przełączenie zwrotnicy**: zapisuje kod partnera do `$78E5` |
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
route parity ok: 13050 routes in 2313 switch configurations,
8640 cells, 88530 steps, 1986 switches, 3 signals,
terminals 3050 arrive / 10000 blocked
```

* 108 poziomów kampanii (12 gier × 9 poziomów), 575 stacji,
* **2313 konfiguracji zwrotnic**: 108 początkowych, 1989 z pojedynczym
  przełączeniem (jedna na zwrotnicę), 108 ze wszystkimi zwrotnicami
  przełączonymi i 108 deterministycznych losowych,
* **13 050 tras** odtworzonych na grafie HD — te same komórki, te same
  ramiona wejścia i wyjścia, ten sam powód zakończenia,
* 88 530 kroków trasy,
* 8640 komórek mapy (108 × 80) — na każdej komórce z portami stoi wierzchołek
  HD o **tych samych ramionach** (nie tylko tej samej liczbie),
* 1986 zwrotnic (1911 trójportowych + 75 czteroportowych) — **oba stany**
  każdej łączą dokładnie te same ramiona co oryginał,
* 3 semafory — stan zamknięty/otwarty zgodny z oryginałem w obu stanach,
* terminale: **3050** dostaw (`arrive`), **10 000** zatrzymań na zamkniętej
  zwrotnicy (`blocked`), **0** `wait`, **0** pętli.

W konfiguracji początkowej: 168 dostaw i 407 zatrzymań (dokładnie jak
w etapie poprzednim).

## Co regresja wykrywa

Sprawdzone negatywnie — regresja pada w każdym z tych przypadków:

| Wprowadzona zmiana | Co wypisuje test |
|---|---|
| `TILE_PAIRS[3] = ['E','S']` (zamiast `['N','S']`) | `TILE_PAIRS[3] is ES, the original wires NS` + `state 0 wires {...}` + rozjazd trasy |
| `alternate = TILE_PAIRS[tile]` (zamiast partnera z `$6D10`) | 174× `state 1 wires {...}, the HD {...}` |
| `tile === 25` zamiast `tile === 25 \|\| tile === 27` | `J2 5,3: state 0 wires {}, the HD {"N":"S","S":"N"}` |
| konfiguracja nie trafia do stanów HD (błąd w teście) | `the original leaves through null, the HD through E` + rozjazd trasy |
| zmiana danych źródłowych | `the exported routes changed — review the source data and update the digest` |

## Granice dowodu

Regresja dowodzi zgodności **modelu routingu**: komórek, ramion, stanów
zwrotnic i terminali — w tym w obu stanach każdej zwrotnicy, a dzięki
lokalności decyzji oryginału **w każdej konfiguracji zwrotnic**.

Nie dowodzi zgodności czasu ani animacji — te są osobnym tematem
(`tools/TIMING_C64.md`). Nie obejmuje poziomów spoza kampanii (36 planszów HD
z `levels.json` ma inne pochodzenie niż 36 planszów oryginału) oraz gry poza
trybem „pociąg startuje ze stacji”: pociągi materializowane w trakcie gry
korzystają z tej samej tabeli skryptów, ale ich trasa zależy od losowania
celu i od przełączników ustawionych przez gracza.

## Powiązane pliki

| Plik | Rola |
|---|---|
| `tools/c64_route_export.py` | eksporter tras + tabeli wiringu z ROM-u |
| `tools/c64_route_oracle.py` | oracle: interpreter skryptów, `source_wiring`, stacje |
| `tools/c64_route_execution.py` | **walidacja oracle'a na prawdziwym kodzie 6502** |
| `tools/c64_tile_scripts.py` | dekoder skryptów kafelka (adresy ROM-u) |
| `tools/c64_hd_route_compare.py` | porównanie ścisłe source↔HD (python) |
| `tools/c64_route_trace.py` | tracer runtime do walidacji oracle'a |
| `game/tools/c64-route-parity-test.ts` | regresja w repozytorium (oracle ↔ HD) |
| `game/tools/c64-route-execution-test.ts` | regresja w repozytorium (ROM ↔ oracle) |
| `game/tools/c64-engine-route-test.ts` | regresja w repozytorium (ROM ↔ silnik HD) |
| `game/src/game/level.ts` | model HD: `TILE_PAIRS`, `buildGraph` |
