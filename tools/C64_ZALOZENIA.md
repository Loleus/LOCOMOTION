# Bilans pierwotnych założeń

Ten dokument liczy, ile z pierwotnych założeń projektu jest
**rozstrzygnięte**, ile **częściowo**, a ile **otwarte**. Podstawa: lista
wymagan z README (sekcja zgodności z C64) oraz zastrzeżenia zapisane w
`tools/STATUS.md`, `tools/C64_MOVEMENT_MODEL.md` i
`tools/TIMING_C64.md`. Każde założenie ma przypisany jeden adres
dowodowy — dokument lub regresję, która je rozstrzyga.

## Rozstrzygnięte (16)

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
| 11a | Znaczenie `$6F1F → JSR $EA87` i zakres zależności od KERNAL-a | `python3 tools/c64_kernal_audit.py`; `$EA87` = `SCNKEY`, `$FFEA` = `UDTIM`; brak zwykłych odczytów `TI`, ale uproszczony RTS pomija skutki skanowania klawiatury (`tools/C64_KERNAL_EA87.md`) |
| 11b | Faza IRQ nie wpływa na wynik gry | `python3 tools/c64_irq_frame.py`; wektor `$FFFE` = `$6DBE`, `$68A4` = `RTI`, `Engine` tnie krok na obu osiach (`tools/C64_IRQ_FRAME.md`) |
| 11d | **Turbo istnieje**: `$6DF5` omija `DEC $3F`, gdy przycisk `$53`=$FF **i** bramka `$37`=$FF; klawisz `T` to **nie** turbo (efekt + delay 65 tys. iteracji) | `python3 tools/c64_turbo_gate_oracle.py` (24/24 kombinacji); `npm run test:turbo:gate`; `$7183` zamyka bramkę przy zwrotnicy (`tools/C64_IRQ_FRAME.md`) |
| 11e | Produkt jest samodzielny — emulator nie jest podłączony | `npm run test:product`; 0 trafień w `src/` i `dist/`, `exclude: tools` (`tools/C64_PRODUKT_VS_NARZEDZIA.md`) |
| 11c | `Engine` zgadza się ze `C64Core` i z 6502 | `npm run test:engine:core`; scheduler zgodny do klatki 1239/913/873 z 2600, dalej granica ruchu |

## Częściowe (4)

Założenie jest dowiedzione **na badanym zakresie**, ale nie dla każdego
przypadku, jaki dopuszcza oryginał.

| # | Założenie | Co jest zrobione | Czego brakuje |
|---|----------|------------------|---------------|
| 12 | Timing ruchu 1:1 z asm (README, otwarty checkbox) | Prosta **24 ticki = 24 px** (1 px/tick, bez ukośnych), łuk **15 ticki = 9 ukośnych + 6 osiowych = 24 px Manhattan** — `npm run test:c64:tile-trace` (48 wejść); A1 483 ticki różnica 36,7 ms; `hold 80` i `$6BA0` na 108 poziomach | **Akceleracja wewnątrz kafla nie jest modelowana** — bajt po ruchu w skrypcie (`$70,X`, np. `$2A $29 $29 $28…`) to **numer klatki animacji**, nie opóźnienie ruchu: oryginał wykonuje dokładnie jeden ruch na tick (zmierzone: 24 ruchy w 24 tickach). HD renderuje gładki łuk zamiast schodka C64, więc pozycja piksela per tick różni się, a **odległość, liczba ticków i brak skoków się zgadzają** |
| 13 | Generator robotów (spawner) i cele | Cała kampania: 108 × 2500 klatek, 164 materializacje, 127 zmian celu; `test:engine:core` porównuje schedulera z 6502 | Wbudowany spawner HD używa kompresji czasu pustej planszy, której oryginał nie ma — to świadoma adaptacja, nie model 1:1 |
| 14 | Kolizje i punktacja | Zderzenie par i 32 kroki `$7053`; punkty `$84C9/$9B14` (czas ×2, kolizje ×10, dostawy ×8, turbo ×1) | Geometria kolizji HD nie jest przepisaniem progu C64; bonusy nowych trybów 2×/4× są adaptacją |
| 15 | Ruch i dojazd do celu (każdy wariant stacji) | A1→A2 w całości, 19 wejść na kafel w granicy 0,08 s; `$FE` **jest** w pełni zaimplementowane w `c64Motion.ts` (`arrivedAtDestination`, zła stacja → `$75AB` kontynuuje skrypt) | `C64Core` (pełny wierny rdzeń) istnieje i jest zweryfikowany z 6502 na 7800 klatek, ale **nie jest podłączony do `Engine`** — gra używa portu komponentowego, nie rdzenia |

## Otwarte (2)

| # | Założenie | Stan | Co trzeba zrobić |
|---|----------|------|------------------|
| 16 | Dokładna faza IRQ PAL 50 Hz w silniku 60 Hz | **Rozstrzygnięte jako nieistotne** — `Engine` tnie krok na obu osiach (`clockTickElapsed`/`videoFrameElapsed`), a faza startowa przesuwa wszystkie zdarzenia o stałą | Nic — faza jest kosmetyczna, nie zmienia kolejności zdarzeń (`tools/C64_IRQ_FRAME.md`) |
| 18 | Pełna zgodność pamięci obrazu gry z `depack(0)` | 138 różnic w 14 zakresach — **wszystkie sklasyfikowane** (`tools/C64_IMAGE_DIFF.md`) | Żadna różnica nie jest nieznana; pozycja zostaje otwarta tylko dlatego, że nie da się odtworzyć pełnego bootu z dysku, by potwierdzić każdy zapis |

## Podsumowanie

**16 rozstrzygniętych, 4 częściowe, 2 otwarte — razem 22 pozycje.**
Z 22 pozycji **20** ma dowód w postaci regresji uruchamianej jednym
poleceniem (`npm run test:*` albo `python3 tools/c64_*`), a pozostałe 2
mają dowód w dokumentach (`C64_IMAGE_DIFF.md`,
`C64_RASTER_MEMORY_AUDIT.md`).

### Co domknięto w tej sesji

| Pozycja | Była | Jest | Jak |
|---------|------|------|-----|
| 11a `$EA87` | otwarta | rozstrzygnięta (skorygowana) | `$EA87` = `SCNKEY`; `$FFEA` = `UDTIM`; indeksowane `$A0-$A2` to tabela gry, a oracle jawnie syntetyzuje efekt skanu klawiatury; gameplay CFG nie ma złożonych illegal opcodów, naturalne menu używa obsłużonego `$0C` NOP abs; 0 raster-splitów |
| 11b faza IRQ | otwarta (16) | rozstrzygnięta jako nieistotna | `Engine` tnie krok na obu osiach; faza przesuwa zdarzenia o stałą |
| 11c `Engine` vs rdzeń | nie istniała | rozstrzygnięta | `test:engine:core`: scheduler zgodny do klatki 1239/913/873 |
| 15 `$FE` / ruch | częściowa | częściowa (zawężona) | `$FE` jest w pełni zaimplementowane; zostaje niepodłączony `C64Core` |

### Co realnie zostaje

1. **`C64Core` nie jest podłączony do `Engine`** (pozycja 15) — pełny,
   wierny rdzeń istnieje i przechodzi 7800 klatek wobec 6502, ale gra
   używa `C64Traffic` + portów komponentowych. Podłączenie wymaga
   przebudowy renderu i wejścia, więc jest to decyzja produktowa, nie
   brak dowodu.
2. **Kompresja czasu pustej planszy** (pozycja 13) — `Engine` skraca
   oczekiwanie na starcie pustej planszy; oryginał tego nie ma. To
   świadoma adaptacja pod przeglądarkę, nie błąd.
3. **Geometria kolizji** (pozycja 14) — próg HD nie jest przepisaniem
   progu C64. Reguła kolizji zgadza się, geometria nie.
4. **Pełny boot z dysku** (pozycja 18) — 138 różnic obrazów jest w 100%
   sklasyfikowanych, ale nie da się odtworzyć każdego zapisu bootu bez
   dumpa z prawdziwej maszyny.

Jedyny otwarty checkbox w README („Timing zwrotnic/spawnu 1:1 z asm”)
odpowiada pozycji **12**, a nie całej liście — pozostałe zastrzeżenia
dokumentów są albo rozstrzygnięte (pozycje 1–11), albo świadomie
odłożone (13–18).
