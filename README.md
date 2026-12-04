# LOCOMOTION → LOCO BOTS

Remake gry **Locomotion** (C64, Kingsoft 1992) jako gra przeglądarkowa.
Zamiast pociągów — **szalone, zdezelowane roboty**. Plansze, zasady i timing
odwzorowane z oryginalnego kodu C64 (dumpy + emulator w `tools/`).

## ▶️ Jak od razu zagrać / sprawdzić, że działa

**Opcja 1 — zbudowana wersja (root repo):**

```bash
python3 -m http.server 8000        # z katalogu głównego repo
# otwórz http://localhost:8000
```

Cała zbudowana gra leży **wprost w rootcie** (`index.html`, `assets/`, `icons/`,
`sw.js`, `manifest.webmanifest`) — żaden serwer statyczny z roota ją obsłuży.
Po pierwszym załadowaniu działa offline (PWA).

**Opcja 2 — dev (hot-reload):**

```bash
cd game && npm install && npm run dev   # http://localhost:5173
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
| `asm/`, `prg/` | oryginalne PRG C64 (DE/EN): main, 12× DATA (plansze), HIGH-SCORE, SHAPES |
| `tools/emu6502.py` | emulator 6510 z bankowaniem $01 — uruchamia oryginalny kod |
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
- [ ] Timing zwrotnic/spawnu 1:1 z asm (tabele parametrów w analizie)
