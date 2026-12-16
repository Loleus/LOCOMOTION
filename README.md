# LOCOMOTION — fanowski port z C64

Przeglądarkowy port gry **Locomotion** (Kingsoft, 1992), odtwarzający oryginalne
plansze, zasady i timing na podstawie kodu C64 (dumpy + emulator w `tools/`).

## ▶️ Jak uruchomić (wersja developerska = `game/`)

```bash
cd game && npm install && npm run dev   # http://localhost:5173
```

Wersja produkcyjna (do lokalnego sprawdzenia / PWA):

```bash
cd game && npm run build && npx vite preview   # albo:
bash tools/sync_root_build.sh && python3 -m http.server 8000
```

Build NIE jest commitowany do repo (gitignore) — repo trzyma tylko źródła.
Uruchomienie `game/` przez Vite korzysta ze źródeł **aktualnie pobranej
gałęzi**. Lokalny build w `dist/` lub w rootcie trzeba przebudować po zmianach;
nie aktualizuje się automatycznie po samym pobraniu commitów. Sprawdź gałąź i
commit przez `git status -sb` oraz `git log -1 --oneline`. Wypchnięcie zmian na
osobną gałąź nie aktualizuje `develop` ani osobno hostowanej strony. Jeżeli
korzystasz z zainstalowanej aplikacji PWA, może być potrzebne połączenie z siecią
oraz powrót do menu/odświeżenie, aby pobrała nowy build. Numer działającej
wersji widoczny jest w menu na dole; bieżący kod źródłowy ma build `50i91`.
Jeżeli widzisz inny identyfikator, to może być starszy albo nowszy build z
innego wdrożenia.

## 🎨 Kafle tła — źródło prawdy

Folder `kafle/` jest jedynym źródłem grafik tła. Zawiera 12 jednolitych
tekstur PNG 256×256; mapa poziomów jest stała:

| Poziom | Kafel źródłowy | Tekstura runtime |
|---|---|---|
| A | `kafle/00.png` | `game/public/gfx/ground-A.jpg` |
| B | `kafle/01.png` | `game/public/gfx/ground-B.jpg` |
| … | … | … |
| L | `kafle/11.png` | `game/public/gfx/ground-L.jpg` |

Wszystkie kafle źródłowe mają 256×256. Większe zamienniki generator skaluje
do tego rozmiaru (bez cropu), a mniejsze dopasowuje w górę. Renderer rysuje
je bez lustrzanych kopii — wszystkie komórki mają tę samą orientację.

Po podmianie plików w `kafle/` przebuduj cały zestaw grafik:

```bash
python3 -m pip install -r tools/requirements.txt
cd game && npm install && cd ..
python3 tools/generate_ground.py
# albo z katalogu game: npm run generate:assets
```

Generator nadpisuje 12 tekstur tła, przebudowuje z nich plansze oraz ikony
z palety (`tools/export_assets.ts`), synchronizuje kopię `gfx/` dla builda
roota i automatycznie zmienia wersję cache’a assetów. Samo tło, bez Node/npm:

```bash
python3 tools/generate_ground.py --ground-only
```


## 🧩 Model danych oryginału (zdekodowany)

- **PLANSZE = litery A–L** (12 sztuk, każda z własną teksturą/klimatem), **POZIOMY = cyfry 1–3** w każdej planszy → **36 leveli**.
- Plik `LOCOMOTION DATA?.PRG` = **3 PLANSZE (BRETT 1–3) po 80 B** (tabela offsetów `$6A6D` = `00 50 A0`) + konfiguracja (ogon). **Poziomów jest 9 na grę** (instrukcja: 108 poziomów = 12 gier × 9; hasło po 9. poziomie gry) — każdy poziom = BRETT 1–3 + parametry (AUFTRÄGE/ZEIT/UNFÄLLE/VERKEHR/GESCHWINDIGKEIT). Dokładna tabela parametrów per poziom (ogonki blobów) jeszcze nie rozkodowana — v11 używa rampy przybliżonej.
- Chunk → kopiowany (z rozrzutem 10+3) do nagłówka `$78E5` jako **siatka 8×13 kawałków**: kolumny 0–9 = dane poziomu, kolumny 10–12 = stałe ID kolumny prawej (`456/ABC/789/DEF/:;</GHI/=>?/JKL`).
- Kawałek (piece) = **3×3 znaki** ekranu (13×3+1=40, 8×3+HUD=25). Pełna tabela ID→wzorzec w `tools/pieces_rails.json`.
- Ekstrakcja: `tools/extract36.py` (emulacja per chunk) → `tools/levels36.json`; grafy: `tools/make_levels10.py` → `tools/boards36.json` (36 plansz); `game/src/data/levels.json` = v11 {boards: 36, levels: 108}.
- Ciekawostka: plansze gier **D i E mają identyczne dane** (także w oryginale). Hasła oryginału: tabela `$80F1` = `AYTB..AYTL`.

## 🎮 Sterowanie

| Akcja | Mysz | Dotyk | Klawiatura |
|---|---|---|---|
| Przełącz zwrotnicę | klik | tap | spacja/Enter przy kursorze |
| Ruch kursora | — | D-pad | strzałki |
| Pauza | przycisk ❚❚ | — | P |

Cel: dostarcz wymagane roboty do stacji o pasującej literze, zanim skończy się
czas. Zderzenie = −50 pkt. Żółty pakunek = podwójne punkty. Hasła odblokowują
gry B–L (oryginalne kody z kodu C64: AYTB–AYTL).

## 📁 Mapa repo

| Ścieżka | Co jest inside |
|---|---|
| `index.html`, `assets/`, `icons/`, `sw.js`, `manifest.webmanifest` | **zbudowana gra (root = playable build)** |
| `game/` | źródła: Vite + React + TS, silnik `src/game/`, UI `src/components/`, dane `src/data/levels.json` |
| `game/tools/smoke.ts` | testy dymne silnika (wszystkie 108 poziomów): `npx esbuild tools/smoke.ts --bundle --platform=node --outfile=/tmp/s.mjs && node /tmp/s.mjs` |
| `game/tools/c64-route-parity-test.ts` | regresja tras oryginał↔HD (575 stacji kampanii × 2313 konfiguracji zwrotnic = 13 050 tras): `cd game && npm run test:routes` — opis w `tools/C64_ROUTE_PARITY.md` |
| `game/tools/c64-route-execution-test.ts` | regresja interpretera tras na **prawdziwym kodzie 6502** (575 tras): `cd game && npm run test:routes:execution` |
| `game/tools/c64-engine-route-test.ts` | regresja **silnika HD** wobec kodu 6502 (575 tras, 4060 komórek): `cd game && npm run test:routes:engine` |
| `game/tools/c64-engine-flip-test.ts` | regresja **przełączania zwrotnicy w locie** (575 tras, 9063 komórek, 407 przełączeń): `cd game && npm run test:routes:flip` |
| `game/tools/c64-tile-table-test.ts` | regresja **pełnej tabeli kafli**: produkcyjne `TILE_PAIRS` wobec dekodowanego ROM-u (256 kodów): `cd game && npm run test:tiles` |
| `game/tools/c64-campaign-startup-test.ts` | regresja **startu poziomu w całej kampanii**: 108 poziomów × 256 bajtów rastra wobec oryginalnego `$6802`/`$6A76`/`$6AB3` (liczniki, stan RNG, bajty programu, pierwsze losowanie) + przejścia między poziomami: `cd game && npm run test:startup` |
| `asm/`, `prg/` | oryginalne PRG C64 (DE/EN): main, 12× DATA (plansze), HIGH-SCORE, SHAPES |
| `tools/emu6502.py` | emulator 6510 z bankowaniem $01 — uruchamia oryginalny kod |
| `tools/C64_GRAPHICS_CATALOG.md` | galeria wszystkich 177 wyeksportowanych PNG C64: referencje, plansze, kafle, zwrotnice, fonty i intro |
| `tools/C64_INTRO_PLAYBACK_AUDIT.md` | odtwarzanie kart intra, zmierzone odstępy PAL, działające menu i granice dowodów FLT kontra `[I]` |
| `tools/C64_TITLE_CARD_SOURCE_AUDIT.md` | źródła bitmap LOCOMOTION/PRESTIGE; poprawka dwóch skażonych bajtów `$D123/$D124` w późnym snapshotcie |
| `tools/c64_flt_prestige_source_compare.py` | odtwarza loaded-state FLT i potwierdza właściwy run PRESTIGE wobec snapshotu po grze |
| `tools/visuals/` | rastry źródłowe i ekstrakty referencyjne (w tym pełna kompozycja menu 320×200) |
| `game/public/gfx/c64/` | grafiki runtime C64: 36 plansz, 36 atlasów zwrotnic, kafle, fonty, kandydatki intro i pełny raster menu |
| `tools/boards.json` | wyrenderowane plansze wszystkich 12 poziomów (ekran $0400, nagłówki, mapa) |
| `tools/make_levels9.py` | ekstrakcja geometrii torów → `game/src/data/levels.json` (runy pikselowe → linie środkowe) |
| `tools/validate9_*.png` | walidacja wizualna: graf nałożony na bitmapę planszy |
| `tools/run_level.py`, `tools/extract_boards.py` | inicjalizacja poziomu w emuatorze (blob → ekran $0400) |
| `tools/unpacked_game.bin` | odszyfrowany obraz gry (źródło truth do disasm) |
| `tools/sync_root_build.sh` | rebuild + synchronizacja builda do roota |

## 🧪 Status

- [x] 12 gier (A–L) × 9 poziomów = 108 (każdy poziom gra na jednej z 3 plansz-torów gry, BRETT 1–3) wyekstrahowanych z oryginału (graf torowy + zwrotnice + skrzyżowania)
- [x] Silnik: stały krok 60 Hz, interpolacja renderu (60–240 Hz), Canvas 2D
- [x] Roboty, zwrotnice, zderzenia, dostawy, EXTRA, punkty, pauza
- [x] 64-taktowa pętla country (Web Audio), domyślnie WYŁ.
- [x] Zapis wyników/postępu/ustawień (localStorage), PWA offline
- [x] Testy dymne: `SMOKE OK` (dostawy + punktacja zweryfikowane)
- [x] Zgodność tras z oryginałem: 575 tras stacji kampanii odtwarzanych przez
      HD co do komórki, ramienia, stanu zwrotnicy i terminala — w tym 13 050
      tras w 2313 konfiguracjach zwrotnic — `cd game && npm run test:routes`
- [x] Interpreter tras sprawdzony na **prawdziwym kodzie 6502** oryginału
      (575 tras, 0 niezgodności) — `cd game && npm run test:routes:execution`
- [x] **Silnik HD** prowadzi robota przez te same komórki co oryginał
      (575 tras, 4060 komórek) — `cd game && npm run test:routes:engine`
- [x] **Przełączenie zwrotnicy w locie** działa tak samo w HD i w oryginale
      (575 tras, 9063 komórek, 407 przełączeń) — `cd game && npm run test:routes:flip`
- [x] **Pełna tabela kafli** oryginału (256 kodów) odtworzona z ROM-u;
      produkcyjne `TILE_PAIRS` zgadza się z nią dla każdego kodu —
      `cd game && npm run test:tiles`
- [x] **Start poziomu w całej kampanii** zgodny z oryginałem: 108 poziomów ×
      256 bajtów rastra → liczniki stacji, wskaźnik/$5A/$5B generatora, bajty
      programu i pierwsze losowanie; produkcyjny `Engine` też —
      `cd game && npm run test:startup`
- [x] **Timing ruchu i zwrotnic** z oryginału: kafel prosty **24 ticki =
      24 px** (1 px/tick), łuk **15 ticki** przez 9 kroków ukośnych (ta sama
      odległość 24 px Manhattan) — pełny ślad pozycji per tick dla 48 wejść
      kafli; `hold 80`, `$6BA0`, `$6CA6` i fazy zegara na 108 poziomach —
      `cd game && npm run test:c64:tile-trace`
- [x] **Turbo** z oryginału: `$6DF5` omija `DEC $3F`, gdy przycisk `$53`=$FF
      i bramka `$37`=$FF; zmiana zwrotnicy zamyka turbo do następnego
      naciśnięcia — `npm run test:turbo:gate` (24/24 kombinacje 6502)
- [x] **Wszystkie 92 regresje** wierności uruchamiane jednym poleceniem —
      `cd game && npm run test:all`; orakle 6502 — `python3 tools/run_all_regressions.py`
