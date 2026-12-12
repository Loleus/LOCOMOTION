# Odtwarzanie intra i działające menu C64

## Co jest dostępne w aplikacji

Z głównego menu można teraz otworzyć `INTRO C64` albo bezpośrednio `ORIGINAL MENU C64`. Odtwarzanie intra prowadzi przez cztery źródłowe etapy i kończy się menu 320×200; `SKIP TO C64 MENU` skraca przejście. Na odtworzonym menu:

- `GAME` uruchamia bieżący poziom kampanii (kontynuację zapisanego postępu),
- `EDITOR` otwiera produkcyjny edytor plansz; wyjście wraca do oryginalnego menu,
- `REPLAY INTRO` ponawia sekwencję, a `BACK TO MAIN MENU` wraca do współczesnego menu aplikacji,
- obszary przycisków działają dotykiem/myszą i są dostępne z klawiatury.

Tło menu to pełny raster referencyjny 320×200 `game/public/gfx/c64/menu-original-screen.png`, nie crop wordmarka. To **angielska** referencja z `GAME`; niemiecka wersja Fairlight ma `SPIEL`, a druga pozycja pozostaje `EDITOR`. Wipem przy wejściu jest 23-klatkowa maska sprite’ów wyeksportowana ze źródłowych bajtów `$C000`; bezpośrednie otwarcie menu pokazuje końcowy raster od razu.

## Pomiar oryginalnych odstępów

`python3 tools/c64_intro_timing_audit.py` wykonuje kod z `tools/unpacked_game.bin` od `$8000` przez oryginalny `$9F14`/IRQ i sprawdza zdarzenia zapisu. Jest to **post-depack snapshot Fairlight FLT**, nie pełny boot ani PRG `[I]`.

| Etap źródłowy | Pomiar z kodu | Odtwarzanie |
|---|---:|---:|
| `KINGSOFT PRESENTS` | 208 raster IRQ | 208 PAL frame ticks |
| przerwa pomiędzy dwoma kartami tekstowymi | 6 IRQ | 6 PAL frame ticks |
| `A GAME BY` | 208 raster IRQ | 208 PAL frame ticks |
| tekst: zmiany Screen RAM | offsety 1, 52, 55, 58, 61, 148, 151, 154, 157 IRQ | źródłowa sekwencja `$00,$B0,$C0,$F0,$10,$F0,$C0,$B0,$00` odtworzona jako zmiana koloru pasa pod tekstem |
| karta `$D000` / PRESTIGE | `$857F`, `X=$0A`: 2 882 313 cykli ≈ 2,925 s | czas oczekiwany po pokazaniu karty |
| karta `$D800` / LOCOMOTION, przed włączeniem obrazu | `$857F`, `X=$02`: 786 089 cykli ≈ 0,798 s | czarny interwał przygotowania |
| karta LOCOMOTION widoczna | `$857F`, `X=$0E`: 3 930 425 cykli ≈ 3,990 s | widoczny hold |
| wygaszenie po karcie | `$857F`, `X=$03`: 1 048 117 cykli ≈ 1,064 s | czarny interwał przed menu |
| kopiowanie finalnego RLE i Screen/Color pages | `$9F88`: 323 698 cykli; `$9EDE`: 19 974 cykle | uwzględnione w czarnym przygotowaniu ekranu |
| odsłonięcie menu | 23 kroki maski, jeden na raster IRQ | 23 PAL frame ticks, około 0,46 s |

Cykle zostały przeliczone z PAL 985 248 Hz; IRQ/frame jest osobnym zegarem i zachowuje całkowitą liczbę ticków źródłowych. Test przypina wartości cykli pętli `$857F`, kolejność wpisów tabeli `$9F43`, 208-tickowe okresy i sześciotickową przerwę.

## Granice rekonstrukcji

Kolejność z bloku `$9E0D` w snapshotcie FLT to `KINGSOFT PRESENTS` → `A GAME BY` → bitmapa `$D000` (PRESTIGE) → bitmapa `$D800` (LOCOMOTION). Dwa pierwsze teksty są maskami pobranymi z wykonania `$8867/$9699`; player odtwarza również źródłowe zmiany kolorów ich pasa. Bitmapa końcowa `$D800` przechodzi oryginalny `$9F88` i kopię `$9EDE` bez przekroczenia 8000 bajtów.

**Nie należy traktować odtwarzacza jako dowodu na pełny naturalny boot.** `$D000` kończy się nadmiarowym runem `$19 $FF $FF`: widoczny fragment 8000 bajtów pasuje do eksportowanej, przesuniętej kandydatki PRESTIGE, ale źródłowy dekoder zapisuje jeszcze 180 bajtów poza bitmapą, zanim sprawdzi granicę. W diagnostycznym przebiegu nie dochodzi do helpera kopiującego strony ani do następnego etapu. UI zachowuje osobną kandydatkę PRESTIGE i używa zmierzonego po nim waitu jako zamierzonego czasu karty; ten element jest jawnie **rekonstrukcją intencji**, a nie potwierdzoną prezentacją pełnego oryginalnego bootu. Nie używa jej jako logo menu.

Menu jest oparte na potwierdzonym rastrze użytkownika, a jego funkcje są podłączone do aktualnych callbacków gry i edytora. Sam raster referencyjny i audyt sprite-wipe pochodzą z materiału FLT. Nie przenosić tych ustaleń na PRG `[I]` bez oddzielnego śladu. Nadal otwarte: wiarygodny pełny boot/runtime VIC, poprawny powrót z `$D000` oraz osobna rekonstrukcja menu i intro wariantu `[I]`.

## Reprodukcja i testy

```sh
python3 tools/c64_intro_timing_audit.py
python3 tools/export_c64_intro_text_screens.py --check
python3 tools/export_c64_menu_wipe.py --check
python3 tools/c64_menu_transition_sprite_audit.py
```

Regresje intro timing i eksportu wipe są również uruchamiane przez `python3 tools/run_all_regressions.py`.
