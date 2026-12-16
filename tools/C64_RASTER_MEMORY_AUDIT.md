# Seed rastra i żywa pamięć generatora — audyt źródła

Kontynuacja `C64_FIRST_TRAINS_INVESTIGATION.md`. Wyniki są oparte na instrukcjach oryginału; kontrolowane wejścia testów nie są pomiarem rozkładu rzeczywistego sprzętu.

## Dziewiąty bit — zamknięty

`$6802 LDA $D012`, dwa zapisy do `$5A/$58`, następnie `$6809 LDA $D011` i zapis do `$5B`. `$D011` zwraca w bicie 7 aktualny dziewiąty bit numeru linii rastra, pozostałe bity pochodzą z ustawień VIC. Odczyty są oddzielone instrukcjami: mogą przypaść po dwóch stronach granicy linii.

**Bajt kontrolny w oryginale jest zawsze zerowy.** Wszystkie trzy miejsca wywołania `$6800` (`$8271`, `$83F2`, `$84B2`) wywołują najpierw `$8591`, które zeruje `$8626` i zapisuje `LDA #$00` do `$D011` (`$85A0`). Pomiędzy `$8591` a odczytem `$6809` nie ma żadnego zapisu do `$D011`; `$3B` trafia do `$D011` dopiero w `$6836`, już po pobraniu seeda, a IRQ przepisuje `$8626` (również 0). Dowód: `python3 tools/c64_control_byte_oracle.py` — dekoduje oryginał, sprawdza trzy miejsca wywołania, zapis `LDA #$00 / STA $D011` w `$8591` oraz brak zapisu do `$D011` między `$8591` a `$6809`. Wniosek: **dziewiąty bit rastra nigdy nie trafia do generatora**; HD nie może używać `$80` dla linii 256–311 jako „bitu 8".

Test `game/tools/c64-random-memory-test.ts` uruchamia ten oracle i sprawdza, że produkcyjny start HD używa bajtu kontrolnego 0 po obu stronach linii 256, a niezależne wstrzyknięcie `trafficRaster` nadal pozwala testować dowolną parę bajtów.

`python3 tools/c64_raster_memory_audit.py`: dla wszystkich 256 wartości dolnego bajtu, przy tej samej kontrolowanej pamięci i dwóch wartościach `$D011` równych `$00` i `$80`, oryginalne `$6A76` tworzy trzy liczniki A1 różniące się każdy o XOR `$80`. Jest to konsekwencja XOR w `$71F1` i inkrementacji `$5B` modulo 256. Nie oznacza jednak zawsze tylko przesunięcia czasu: liczniki pracują modulo 256, a faza celu postępuje podczas prób, więc zmienić się mogą także stacja i cel.

Kontrolowane uruchomienie oryginalnych procedur pierwszych trzech narodzin dla dolnych bajtów 0–55 (56 przypadków na wariant; nie uwzględnia przejścia między liniami):

| poziom | `$D011` | pierwszy ma cel własny | oba pierwsze mają cel własny |
|---|---:|---:|---:|
| A1 | $00 | 13/56 | 4/56 |
| A1 | $80 | 21/56 | 8/56 |
| A2 | $00 | 13/56 | 4/56 |
| A2 | $80 | 14/56 | 2/56 |

Reprodukcja: `python3 tools/c64_first_trains_oracle.py --seeds 56 --control 0x00` oraz `--control 0x80`. To porównanie wpływu bitu, a nie częstości na C64. Nie znamy rozkładu czasu wejścia do `$6800` ani wpływu przejścia przez granicę linii. Zestaw 0–55 odpowiada zakresowi dolnych bajtów linii 256–311 w PAL, gdy odczyty zachodzą w tej samej linii. Starszy pomocniczy emulator w `emu6502.py` używa umownego licznika modulo 313 i stałego `$D011`; nie jest modelem czasu VIC i nie stanowi dowodu na rozkład rastra.

## Żywa pamięć

`$71F1` czyta bajt spod wskaźnika `$58/$59`, potem zwiększa wskaźnik. To może być kod, dane gry, pamięć zmodyfikowana w trakcie gry lub obszar zależny od mapowania pamięci. HD używa statycznego zrzutu `$6800–$71FF` i losowego fallbacku poza nim; arytmetyka jest przeniesiona, ale pamięć nie jest żywą pamięcią C64.

### Co oryginał zmienia na ścieżce wskaźnika

Wskaźnik startuje w `$68xx` (`$69D8` ustawia `$59 = $68`, a `$6802` ustawia dolny bajt z rastra), więc wskaźnik przechodzi przez `$68xx–$6Bxx`. `python3 tools/c64_rng_pointer_writes.py` dekoduje oryginał **na granicach instrukcji** i wymienia wszystkie zapisy absolutne w tym zakresie. Wynik: tylko cztery bajty są zmienne:

- `$68DE` i `$68DF` — liczniki opóźnienia startu; `$6862/$6865` zapisują `$60`, pętla `$6868–$6870` zeruje je, a `$6F80/$6F83` zapisuje znowu `$00`. W czasie gry mają wartość 0, czyli zgodnie ze zrzutem.
- `$6B93–$6B9F` — **pierścień wartości robota**. Procedura materializacji `$6AE5` czyta głowę pierścienia (`$6B93`) dla nowego pociągu (`$6B4A`) i na końcu przesuwa pierścień o jeden (`$6B73–$6B84`: `LDA $6B93,X / STA $6B94,X`, nowa głowa = stary ogon). Początkowa zawartość to bajty obrazu programu: `01 02 03 04 05 06 07 08 09 0A 0D 0E 0F`.

HD czyta teraz pierścień jako żywą wartość: `sourceRobotRingByte()` w `c64RandomMemory.ts` obraca zawartość o jeden na każdą materializację. Ważne: start kolejnego poziomu nie przywraca bajtów `$6B93-$6B9F`, więc licznik materializacji musi obejmować całą sesję C64, a nie zerować się wraz z nowym `Engine`. `tools/c64_palette_ring_transition_oracle.py` ustawia każdy z 13 osiągalnych obrotów i wykonuje na tym samym CPU oryginalne `$69D8/$6A29/$7856/$7321` dla wszystkich 107 przejść; żadne nie resetuje pierścienia. `game/tools/c64-source-palette-ring-test.ts` łączy tę regresję z testem przeniesienia offsetu pomiędzy instancjami Engine i obrotu co 13 pociągów. `App` zachowuje teraz liczbę materializacji przez kolejne plansze.

Nowe rozróżnienie obrazu: tabela `$6B93-$6B9F` zawiera początkową zawartość `01 02 03 04 05 06 07 08 09 0A 0D 0E 0F`, ale to nie jest kolejność kolejnych kolorów pociągów. `$6AE5` czyta bieżącą głowę, a następnie przesuwa ring tak, że stara głowa wypada, a stary ogon staje się nową głową. Sekwencja głów dla kolejnych narodzin to zatem `01, 0F, 0E, 0D, 0A, 09, ...`, nie `01, 02, 03, ...`. Renderer wcześniej wybierał statycznie `C64_TRAIN_PALETTE[spawnOrder]`; teraz `c64TrainColor()` używa wartości źródłowej po obrocie, zarówno dla aktywnego pociągu, jak i sprite’a zderzenia. `game/tools/c64-source-palette-ring-test.ts` przypina obie pierwsze wartości, kontynuację na następnej planszy i pełny cykl 13 kolorów. `game/tools/c64-random-memory-test.ts` dodatkowo potwierdza, że po jednym narodzeniu bieżąca głowa `$6B93` wynosi `$0F`.

Pozostałe bajty ścieżki `$6800–$6BFF` to kod programu — kod i dane są w RAM pod tymi samymi adresami, więc zrzut jest dla nich wierny. To zamyka ścieżkę wskaźnika: wszystkie bajty, które oryginał tam zmienia, są teraz w HD żywe.

W kontrolowanych testach A1/A2, 256 seedów `$D011=$00`, przy inicjalizacji oryginalnego DATAA i do trzecich narodzin bez ruchu i kolizji: wszystkie 1536 odczytów A1 i 1866 odczytów A2 były identyczne z bajtami zrzutu. Adresy mieściły się odpowiednio w `$6800–$6904` i `$6800–$6906`. W tym kontrolowanym zakresie statyczna pamięć **nie tłumaczy** różnic pierwszych pociągów. Odtworzenie: `python3 tools/c64_first_trains_oracle.py --seeds 256 --control 0 --trace-rng`; wpisy `draws` zawierają adres, faktycznie odczytany bajt i bajt zrzutu. Nie uwzględnia to wszystkich możliwych historii wcześniejszej gry i przerwań.

Dowód na późniejszą istotność zmiennej pamięci: oryginalne `$71E0` zmienia indeks celu `$6C22` z 0 na 1. Po kontrolowanym ustawieniu wskaźnika na `$6C22` oryginalne `$71F1` odczytuje 1, podczas gdy zrzut ma 0. `c64_raster_memory_audit.py` wykonuje obie oryginalne procedury i sprawdza wynik. Wskaźnik jest tu ustawiony sztucznie, aby wyizolować różnicę; test nie twierdzi, że w zwykłym poziomie ta konkretna sytuacja na pewno wystąpi. Po sekwencyjnych odczytach wymagane byłoby osiągnięcie tego adresu, a wynik może być wcześniej zmieniony przez przebieg gry.

## Decyzja implementacyjna

Aktualizacja: produkcyjny start nie używa już zawsze `$1B`. Przeglądarka wybiera umowną linię 0–311 z własnej entropii, a model przekazuje jej dolny bajt; **bajt kontrolny jest zawsze `$00`**, bo oryginał czyta `$D011` po tym jak `$8591` je zeruje. Jednostajny wybór linii jest **przybliżeniem HD**, nie źródłowym ani sprzętowym rozkładem; nie modeluje przejścia linii między odczytami i nie zna fazy wejścia do `$6800` (w oryginale zależy ona od opóźnień `$86BA` i parametrów poziomu, więc na C64 jest zasadniczo stała dla danego poziomu). Testy mogą niezależnie podać oba bajty przez `trafficRaster`, w tym pary graniczne. `c64-raster-control-test.ts` sprawdza 12 288 wycinków liczników (256 seedów × 4 wartości kontrolne × 12 rozmiarów) względem oryginalnego `$6A76` oraz pierwsze trzy narodziny w 256 kontrolowanych startach A1/A2 przy `$00/$80`, wraz ze skróceniem oczekiwania.

Ponadto RNG HD odczytuje z bieżącego stanu planisty pola `$6C17/$6C18/$6C22–$6C24`, aktywne bajty ostrzeżeń `$6C6A...` i liczników `$6C7E...`. Test `c64-live-rng-scheduler-test.ts` porównuje 11 kontrolowanych odczytów podczas rzeczywistego `$6AB3 → $71F1`, w tym wartości zmienione przed odczytem.

Dalsze przeniesienie: `$6C19` to pozostałe zamówienia, `$6C1A` pozostały limit kolizji, a `$6C1F–$6C21` to trzy osobne dziesiętne cyfry czasu. `c64-live-game-rng-test.ts` porównuje 320 odczytów po wykonaniu oryginalnych `$7002` (zegar), `$7559` (dostawa), `$7053` (koniec kolizji) oraz `$71F1`. Przy dostawie na tym samym kroku HD odczyt planisty poprzedza dostawę, ale późniejsze odczyty widzą już zmniejszoną liczbę zamówień i zwolnioną rezerwację, zgodnie z kolejnością `$6E0E–$6E17`.

`$6D96` przed symulacją w każdej ramce przygotowuje osobne cyfry dziesiętne zamówień `$6C1B–$6C1C` i limitu kolizji `$6C1D–$6C1E`. HD udostępnia teraz generatorowi także te wartości, zachowując ich opóźnienie do następnej ramki po dostawie lub zakończeniu kolizji. `c64-hud-digits-rng-test.ts` porównuje 112 odczytów oryginalnego `$6D96/$71F1` oraz oryginalne `$7053` przed i po odświeżeniu. Test kolejności dostawy porównuje również te cyfry z `$6AB3/$7559/$6D96`. Jest to kolejna niewielka część żywych danych, nie pełna RAM ani wyjaśnienie pierwszych losowań.

`$7321` zapisuje dwie tablice stacji: `$6C92–$6CA5` (indeks stacji → pozycja w siatce 8×13) oraz `$6CA6–$6D0D` (pozycja → indeks stacji). `$69D8` zeruje nieużywane wpisy. Gdy generator dotrze do tych adresów, HD wylicza wartości z rzeczywistych stacji bieżącej planszy zamiast statycznego zrzutu. `c64-station-rng-memory-test.ts` porównuje 13 392 bajty obu tablic z oryginalną inicjalizacją wszystkich 108 poziomów. To dotyczy późniejszych odczytów; nie tłumaczy częstotliwości pierwszych pociągów.

Dodatkowo `$6C25` jest liczbą aktywnych robotów, nie liczbą rezerwacji. Oryginalne `$70CF` wywołuje `$71F1` dla kolizji **przed** dwukrotnym zmniejszeniem tego licznika. W HD kolizje wykryte między granicami PAL mogą mieć odroczone losowanie: odczyt uwzględnia te pary aż do wykonania ich kolejnych losowań. Odczyt planisty uwzględnia także dostawy odroczone do kroku źródłowego. `c64-active-rng-collision-test.ts` porównuje oryginalne `$70CF` dla 2, 4 i 6 kolidujących robotów oraz kolejność planisty; test dostawy porównuje `$6C25` przed i po rzeczywistym `$7559`. To przeniesienie dotyczące odczytu generatora, nie zmiana geometrii kolizji HD.

Pozostałe pola pamięci pozostają aproksymacją; reprezentacja ruchu, zwolnień i kolizji HD jest ciągła i może nie odzwierciedlać dokładnie wszystkich wartości w każdej fazie IRQ. To częściowe przeniesienie logiki pamięci, nie model RAM C64 ani dowód zgodności pełnej rozgrywki. W testach wskaźniki celowo kierowane są na te adresy; nie dowodzi to, jak często pojawiają się one w normalnym poziomie. W szczególności nie jest to poprawka, która miałaby tłumaczyć ani zmieniać pierwszy pociąg.

Dalszy krok: zweryfikować pełne ścieżki początek/restart/kolejny poziom, pozostałe zmienne pola i wpływ granicy dwóch odczytów. Nie wprowadzać zakazu A→A bez dowodu w źródle.

## Start poziomu w całej kampanii (50i24)

**Ścieżka odczytu RNG nie zależy od poziomu.** Po wykonaniu oryginalnego startu poziomu (`$69D8` → `$6A29` → `$7856` → `$7321`) bajty `$6800–$6BFF` są identyczne we wszystkich 108 poziomach kampanii (ten sam SHA-256 regionu). Generator czyta w tym obszarze tylko kod programu, więc liczniki startowe stacji zależą wyłącznie od trzech rzeczy: dolnego bajtu rastra, bajtu kontrolnego i liczby stacji na planszy. To właśnie uzasadnia jedną tabelę bootstrapu dla całej kampanii, a nie tylko dla planszy z dwunastoma stacjami.

`tools/c64_campaign_startup_oracle.py` wykonuje dla każdego poziomu i każdego z 256 dolnych bajtów rastra prawdziwe `$6802` (seeding), prawdziwy start poziomu, prawdziwe `$6A76` i prawdziwy `$6AB3` aż do pierwszego ostrzeżenia stacji. Wynik: 27 648 przypadków zgodnych co do liczników stacji, wskaźnika `$58/$59`, `$5A`, `$5B`, bajtów programu odczytanych z `$6800+seed` i pierwszego losowania generatora. `game/tools/c64-campaign-startup-test.ts` porównuje to z produkcyjnym `sourceBootstrapCounters()`, `C64Random` i statycznym zrzutem RAM, a dla 216 przypadków również z prawdziwym `Engine` (numer stacji i wylosowany licznik pierwszego ostrzeżenia).

**Przejście kampanii resetuje generator.** Wszystkie trzy miejsca wywołania `$6800` (`$8271`, `$83F2`, `$84B2`) wywołują najpierw `$8591`, który zeruje `$D011`, a potem seeding z rastra. Każdy start poziomu — również kolejny poziom w kampanii — reseeduje więc wskaźnik i liczniki `$5A`/`$5B` oraz przebudowuje liczniki stacji `$6A76`. Sprawdzone na 107 przejściach (poziom 108 nie ma następnika): po reseedzie wskaźnik to `$6800 + seed + liczba stacji`, `$5A = seed + liczba stacji`, `$5B = liczba stacji` (bajt kontrolny 0). HD tworzy nowy `Engine` na poziom, czyli robi to samo.

Kontrolowane wartości rejestrów VIC są wejściami testu, a nie modelem czasu rastra: nie znamy rozkładu seeda w prawdziwej grze i nie twierdzimy żadnej częstości.

## Zasięg wskaźnika generatora w jednym poziomie (50i24)

Wskaźnik `$58/$59` jest zerowany przy każdym starcie poziomu (seeding `$6802`), a `$71F1` przesuwa go o jeden na losowanie. W jednym poziomie oryginał losuje: raz na stację przy starcie (`$6A76`), raz na każde ostrzeżenie stacji (`$6AD4`) i raz na każdą parę zderzających się pociągów (`$714E`). Poziom tworzy najwyżej `zamówienia + maxRobotów` pociągów (tyle można zdążyć, zanim ostatnie zamówienie zostanie dostarczone), a każda para zderzeń zużywa dwa pociągi. Przy maksymalnych danych kampanii (30 zamówień, 7 robotów, 12 stacji) to najwyżej 68 losowań, czyli wskaźnik sięga najwyżej `$6943` przy najgorszym ziarnie `$FF`.

**Statyczny zrzut RNG HD (`$6800-$71FF`, 2560 bajtów) pokrywa więc w całości ścieżkę odczytu każdego poziomu kampanii** — obserwowany zakres wskaźnika to `$6802-$690C`. Regresja `game/tools/c64-campaign-startup-test.ts` wylicza to ograniczenie z danych poziomów i pilnuje, żeby wskaźnik nie wyszedł poza okno zrzutu.

**Wniosek mocniejszy: w normalnym poziomie generator czyta wyłącznie pamięć programu.** `$6B93` to pierwszy bajt, który oryginał zmienia w trakcie gry (pierścień wartości robota). Wskaźnik nie może do niego dotrzeć (maksymalnie `$6943`), więc w całej kampanii odczyty `$71F1` zawsze trafiają w kod programu, który jest bajt w bajt taki sam w HD. Żadna aproksymacja żywej pamięci nie jest potrzebna — model żywych pól (`$6C19-$6C25`, cyfry HUD, tabele stacji `$6C92-$6D0D`, pierścień `$6B93-$6B9F`) ma znaczenie tylko dla sztucznie ustawionego wskaźnika w testach kontrolowanych, nie dla normalnej rozgrywki. Nadal nie znamy rozkładu seeda rastra, czyli nie znamy częstości losowań.

To dotyczy tylko ścieżki odczytu. Wskaźnik nigdy nie wychodzi poza `$71FF` *w obrębie poziomu*; między poziomami jest zerowany, więc nie dziedziczy poprzedniego poziomu. Nadal nie modelujemy rozkładu seeda rastra ani zawartości żywej pamięci poza wymienionymi w tym dokumencie adresami.
