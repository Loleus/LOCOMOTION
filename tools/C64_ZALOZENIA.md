# Bilans pierwotnych założeń

Ten dokument liczy, ile z pierwotnych założeń projektu jest
**rozstrzygnięte**, ile **częściowo**, a ile **otwarte**. Podstawa: lista
wymagan z README (sekcja zgodności z C64) oraz zastrzeżenia zapisane w
`tools/STATUS.md`, `tools/C64_MOVEMENT_MODEL.md` i
`tools/TIMING_C64.md`. Każde założenie ma przypisany jeden adres
dowodowy — dokument lub regresję, która je rozstrzyga.

## Rozstrzygnięte (11)

| # | Założenie | Dowód |
|---|----------|-------|
| 1 | Kampania: 108 poziomów (12 gier × 9) z oryginału, nie kopiowana | `tools/c64_startup_order.py`, `game/tools/c64-station-discovery-test.ts` |
| 2 | Graf torowy, zwrotnice i komórki planszy | `npm run test:routes` — 13 050 tras, 2313 konfiguracji, 88 530 kroków |
| 3 | Tabela kafli — wszystkie 256 kodów | `npm run test:tiles`, `tools/C64_TILE_TABLE.md` |
| 4 | Trasy stacji zgodne co do komórki z oryginałem | `npm run test:routes:execution` — 575 tras, 4060 komórek, 0 niezgodności |
| 5 | Silnik HD prowadzi robota tymi samymi komórkami | `npm run test:routes:engine` — 575 tras, 0 niezgodności |
| 6 | Przełączenie zwrotnicy w locie (HC ↔ oryginał) | `npm run test:routes:flip` — 575 tras, 9063 komórki, 407 przełączeń |
| 7 | Semafory `$1B`/`$1C` i brak skrzyżowań w kampanii | `tools/C64_ROUTE_PARITY.md`; w kampanii są 3 semafory i 0 skrzyżowań |
| 8 | Start poziomu i generator losujący — cała kampania | `npm run test:startup` — 27 648 przypadków, 108 poziomów × 256 bajtów rastra |
| 9 | Zrzut RNG pokrywa całą ścieżkę odczytu kampanii | `tools/C64_RASTER_MEMORY_AUDIT.md`; wskaźnik nie przekracza `$6943` |
| 10 | Bufor trasy nie wpływa na trasę i nie jest nigdzie czytany | `npm run test:buffer` — 575 tras, 35 526 zapisów, 0 odczytów |
| 11 | Znaczenie flagi `$3E` (jedno miejsce odczytu) | `npm run test:buffer`; `$6A6A` zapis, `$753A` odczyt, 98/10 poziomów |
| 11a | `$6F1F → JSR $EA87` i brak zależności od KERNAL-a | `python3 tools/c64_kernal_audit.py`; `$EA87` = `UDTIM`, 0 odczytów `TI`, 0 illegal opcodów, 0 raster-splitów (`tools/C64_KERNAL_EA87.md`) |

## Częściowe (4)

Założenie jest dowiedzione **na badanym zakresie**, ale nie dla każdego
przypadku, jaki dopuszcza oryginał.

| # | Założenie | Co jest zrobione | Czego brakuje |
|---|----------|------------------|---------------|
| 12 | Timing ruchu 1:1 z asm (README, otwarty checkbox) | Przejazd prosty 24 kroki, łuk 15/24, A1 483 kroki (różnica 36,7 ms) | Faza PAL 50 Hz liniowa zamiast rzeczywistej fazy IRQ; spawner i zegar przybliżone |
| 13 | Generator robotów (spawner) i cele | Cała kampania: 108 × 2500 klatek, 164 materializacje, 127 zmian celu; produkcja zgodna na 3456 ostrzeżeniach | Wbudowany spawner HD nadal opiera się na uproszczonym harmonogramie; nie udowodniono pełnej sekwencji zamówień |
| 14 | Kolizje i punktacja | Zderzenie par i 32 kroki `$7053`; punkty `$84C9/$9B14` (czas ×2, kolizje ×10, dostawy ×8, turbo ×1) | Geometria kolizji HD nie jest przepisaniem progu C64; bonusy nowych trybów 2×/4× są adaptacją |
| 15 | Ruch i dojazd do celu (każdy wariant stacji) | A1→A2 w całości, 19 wejść na kafel w granicy 0,08 s | Nie każda stacja i nie każdy wariant trasy; `$FE` w `c64Motion` jest zaimplementowane tylko częściowo |

## Otwarte (2)

| # | Założenie | Stan | Co trzeba zrobić |
|---|----------|------|------------------|
| 16 | Dokładna faza IRQ PAL 50 Hz w silniku 60 Hz | Zdarzenia rozliczane po obu stronach granicy kroku (`50i15`), ale faza jest interpolowana, nie odtwarzana | Wpiąć rzeczywistą fazę IRQ albo udowodnić, że różnica nie zmienia wyniku żadnej trasy |
| 18 | Pełna zgodność pamięci obrazu gry z `depack(0)` | 138 różnic w 14 zakresach — **wszystkie sklasyfikowane** (`tools/C64_IMAGE_DIFF.md`) | Żadna różnica nie jest nieznana; pozycja zostaje otwarta tylko dlatego, że nie da się odtworzyć pełnego bootu z dysku, by potwierdzić każdy zapis |

## Podsumowanie

**12 rozstrzygniętych, 4 częściowe, 2 otwarte — razem 18 pierwotnych
założeń.** Z 18 pozycji 16 ma dowód w postaci regresji uruchamianej
jednym poleceniem `npm run test:*` albo `python3 tools/c64_*_audit.py`,
a pozostałe 2 mają dowód w dokumentach (`C64_IMAGE_DIFF.md`,
`C64_RASTER_MEMORY_AUDIT.md`).

Pozycja 17 z poprzedniego bilansu (`$6F1F → JSR $EA87`) jest
**rozstrzygnięta jako 11a**: `$EA87` to `UDTIM`, gra nie czyta wyniku,
nie ma illegal opcodów ani raster-splitów (`tools/C64_KERNAL_EA87.md`).

Jedyny otwarty checkbox w README („Timing zwrotnic/spawnu 1:1 z asm”)
odpowiada pozycji **12**, a nie całej liście — pozostałe zastrzeżenia
dokumentów są albo rozstrzygnięte (pozycje 1–11), albo świadomie
odłożone (13–18).
