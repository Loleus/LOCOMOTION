# Odtwarzanie intra i działające menu C64

## Aktualny stan aplikacji

W `USTAWIENIA → GRAFIKA` przełączenie na `C64 AUTHENTIC` domyślnie włącza CRT, a `HD` domyślnie go wyłącza. CRT można też ręcznie włączyć w HD; shader działa w obu trybach. Po włączeniu CRT pokazują się ustawienia antyaliasingu, szerokości rastra, intensywności i trybu wyświetlania `COLOR` / `B/W` / `GREEN` — nie są one paletą C64. Presety ustawiają tryb CRT oraz odpowiadające mu parametry zgodnie z Wozzle. Adapter WebGL z krzywizną jest podłączony do gry, planszy pod menu, menu C64 i kart intra; fallback bez WebGL nie ma pełnej krzywizny, więc wynik należy jeszcze potwierdzić wizualnie.

Intro i menu zachowują natywną proporcję źródłowego rastra 320×200 (1.6:1); canvas jest wyśrodkowany i nie rozciąga ani nie przycina obrazu. Viewport może mieć czarne pasy. Nie dodaję widocznych przycisków/napisów HTML do planszy; działające obszary interakcji gry i edytora pozostają niewidzialne nad ich oryginalnymi odpowiednikami w rastrze. Escape wraca.

`game/public/gfx/c64/menu-original-screen.png` jest teraz pełną bitmapą niemieckiego menu głównego Fairlight: naturalna ścieżka FLT od `$8000` przez `$80E2/$8565/$95F2` rysuje tło, panel z logo, zielone przyciski oraz `SPIEL` i `EDITOR`; eksport przechodzi też źródłowe IRQ odsłaniania. Nie używa angielskiego screenshotu. Odtworzenie dotyczy post-depack FLT i nie jest dowodem dla PRG `[I]`. Osobne ekrany edytora, jego parametrów i hiscore pozostają do odtworzenia. Szczegóły śladu i ograniczenia: `C64_GERMAN_MENU_SOURCE_AUDIT.md`.

Menu zostaje na końcowej bitmapie po 23-klatkowej masce sprite’ów `$C000`; pośrednie klatki wipe nie są spłaszczane do statycznego obrazu.

## Pomiar oryginalnych odstępów

`python3 tools/c64_intro_timing_audit.py` wykonuje kod z `tools/unpacked_game.bin` od `$8000` przez oryginalny `$9F14`/IRQ i sprawdza zdarzenia zapisu. Jest to **post-depack snapshot Fairlight FLT**, nie pełny boot ani PRG `[I]`.

| Etap źródłowy | Pomiar z kodu | Odtwarzanie |
|---|---:|---:|
| `KINGSOFT PRESENTS` | 208 raster IRQ | 208 PAL frame ticks |
| przerwa pomiędzy dwoma kartami tekstowymi | 6 IRQ | 6 PAL frame ticks |
| `A GAME BY` | 208 raster IRQ | 208 PAL frame ticks |
| tekst: zmiany Screen RAM | offsety 1, 52, 55, 58, 61, 148, 151, 154, 157 IRQ | źródłowa sekwencja `$00,$B0,$C0,$F0,$10,$F0,$C0,$B0,$00` steruje jasnością białych liter; tło pozostaje czarne |
| bitmapa PRESTIGE `$D000` | `$9F88`: 204 694 cykle; `$9EA8`: 19 719 cykli | dekoder wraca z poprawionym runem, raster 320×200 |
| hold PRESTIGE | `$857F`, `X=$0A`: 2 882 313 cykli ≈ 2,925 s | widoczna karta przez źródłowy wait |
| karta `$D800` / LOCOMOTION, przed włączeniem obrazu | `$857F`, `X=$02`: 786 089 cykli ≈ 0,798 s | czarny interwał przygotowania |
| karta LOCOMOTION widoczna | `$857F`, `X=$0E`: 3 930 425 cykli ≈ 3,990 s | widoczny hold |
| wygaszenie po karcie | `$857F`, `X=$03`: 1 048 117 cykli ≈ 1,064 s | czarny interwał przed menu |
| kopiowanie finalnego RLE i Screen/Color pages | `$9F88`: 323 698 cykli; `$9EDE`: 19 974 cykle | uwzględnione w czarnym przygotowaniu ekranu |
| odsłonięcie menu | 23 kroki maski, jeden na raster IRQ | 23 PAL frame ticks, około 0,46 s |

Cykle zostały przeliczone z PAL 985 248 Hz; IRQ/frame jest osobnym zegarem i zachowuje całkowitą liczbę ticków źródłowych. Test przypina wartości cykli pętli `$857F`, kolejność wpisów tabeli `$9F43`, 208-tickowe okresy i sześciotickową przerwę.

## Granice rekonstrukcji

Kolejność z bloku `$9E0D` w snapshotcie FLT to `KINGSOFT PRESENTS` → `A GAME BY` → bitmapa `$D000` (PRESTIGE) → bitmapa `$D800` (LOCOMOTION). Dwa pierwsze teksty są maskami pobranymi z wykonania `$8867/$9699`; player pokazuje jasny tekst na czarnym tle i odwzorowuje zmiany źródłowej jasności samych liter — bez białych ramek/pasa. Bitmapa końcowa `$D800` przechodzi oryginalny `$9F88` i kopię `$9EDE` bez przekroczenia 8000 bajtów.

**Nie należy traktować odtwarzacza jako dowodu na pełny naturalny boot ani przenosić ustaleń na `[I]`.** Zlokalizowano dwubajtowe skażenie późniejszego snapshotu: w `unpacked_game.bin` `$D123/$D124=$FF/$FF`, ale seeded loader FLT po SPACE ma tam `$06/$80`. Różnica zamienia 6 bajtów `$80` w 255 bajtów `$FF`, co powodowało wcześniejsze przesunięcie/artefakty i przekroczenie granicy o 180 bajtów. Eksporter koryguje tylko te dwa bajty na kopii wejścia; potwierdzony `$9F88` wraca przy `$D7DF` po dokładnie 8000 bajtach, a naturalny ślad z poprawionym buforem osiąga `$9EA8` i `$D016=$D8`. W UI jest teraz odzyskana bitmapa PRESTIGE, nie uszkodzony prefix. Potwierdzono ten loaded-state wariantu FLT, lecz nie pełny boot na rzeczywistym VIC ani PRG `[I]`.

Menu jest oparte na potwierdzonym rastrze użytkownika, a jego funkcje są podłączone do aktualnych callbacków gry i edytora. Sam raster referencyjny i audyt sprite-wipe pochodzą z materiału FLT. Nie przenosić tych ustaleń na PRG `[I]` bez oddzielnego śladu. Nadal otwarte: wiarygodny pełny boot/runtime VIC, poprawny powrót z `$D000` oraz osobna rekonstrukcja menu i intro wariantu `[I]`.

## Reprodukcja i testy

```sh
python3 tools/c64_intro_timing_audit.py
python3 tools/export_c64_intro_text_screens.py --check
python3 tools/export_c64_menu_wipe.py --check
python3 tools/c64_menu_transition_sprite_audit.py
```

Regresje intro timing i eksportu wipe są również uruchamiane przez `python3 tools/run_all_regressions.py`.
