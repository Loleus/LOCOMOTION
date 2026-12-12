# Niemiecka plansza Fairlight — naturalny ślad źródłowy

`game/public/gfx/c64/menu-original-screen.png` jest teraz odtworzonym ekranem głównego menu 320×200, nie samym tłem. Eksporter `tools/export_c64_german_menu_base.py` uruchamia post-depack obraz Fairlight FLT od `$8000`, nie zmienia wejściowego `$9E0C`, przepuszcza naturalny start przez IRQ, a następnie czeka na menu i zakończenie źródłowego wipe. Oryginalne `$80E2 → $8565 → $95F2` rysuje do bitmapy menu z niemieckimi napisami i grafiką przycisków. Eksporter odczytuje tryb VIC hires bitmap (`$D011/$D016/$D018`) i renderuje screen RAM/bitmapę z oryginalną paletą C64 `tools/extract_tiles.py`; nie kopiuje angielskiego screenshotu i nie dokleja HTML-owych napisów ani przycisków.

## Ślad wykonania

- Start: `$8000`, `$9E0C` pozostawione w wartości początkowej `$00`.
- Wykonanie naturalnie przechodzi do `$80E2`, `$8565` i dekodera menu `$95F2`; stan `$9E0C` zmienia się na `$01` przez kod gry.
- Do pierwszego oczekiwania menu: 5 173 736 instrukcji, 946 źródłowych raster IRQ.
- Po nim wykonano następne 23 IRQ, aż `$9A97=0`, `$9A98=$17`; source mask wipe z `$C000` zakończył się, a CPU wróciło do `$8130`.
- Zrzut obrazu: `$D011=$3B`, `$D016=$C8`, `$D018=$18`; VIC bank 0, screen RAM `$0400`, hires bitmapa `$2000`.
- Napisy `SPIEL` i `EDITOR` pochodzą z niemieckich rekordów pod `$8A94..$8AC0`; rysuje je oryginalny kod, nie podmiana tekstu na angielskim rasterze.

Dwa bajty `$D123/$D124` są ustawione na `$06/$80` na podstawie niezależnego śladu seeded loadera FLT (`c64_flt_prestige_source_compare.py`, `c64_intro_rle_bounds_audit.py`): późny snapshot `unpacked_game.bin` ma je zmienione na `$FF/$FF`, co uniemożliwia naturalne dojście przez kartę PRESTIGE. Jest to rekonstrukcja ścieżki FLT po depacku; **nie przenosi wniosków na PRG `[I]`** i nie twierdzi, że uruchomiono pełny power-on C64 emulator.

Odtworzenie można sprawdzić poleceniem:

```sh
python3 tools/export_c64_german_menu_base.py --check
```

Skrypt wykonuje ślad źródłowy od nowa i porównuje wynikowy PNG bajt-w-bajt. Wymiar obrazu pozostaje 320×200 (proporcje 1.6:1); CSS wyświetla go bez rozciągania, z czarnymi pasami, jeśli viewport ma inne proporcje.

## Granice

To jest ekran głównego menu Fairlight FLT, nie zrzut edytora, parametrów edytora ani hiscore. Ich niemieckie rekordy tekstowe są rozpoznane, lecz te osobne ekrany nadal wymagają odtworzenia ich właściwego naturalnego wejścia/stanu. Static PNG przedstawia końcową bitmapę menu po pełnym źródłowym wipe; nie próbuje sztucznie składać pośrednich klatek VIC.
