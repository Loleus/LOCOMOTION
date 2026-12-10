# Seed rastra i żywa pamięć generatora — audyt źródła

Kontynuacja `C64_FIRST_TRAINS_INVESTIGATION.md`. Wyniki są oparte na instrukcjach oryginału; kontrolowane wejścia testów nie są pomiarem rozkładu rzeczywistego sprzętu.

## Dziewiąty bit

`$6802 LDA $D012`, dwa zapisy do `$5A/$58`, następnie `$6809 LDA $D011` i zapis do `$5B`. `$D011` zwraca w bicie 7 aktualny dziewiąty bit numeru linii rastra, pozostałe bity pochodzą z ustawień VIC. Odczyty są oddzielone instrukcjami: mogą przypaść po dwóch stronach granicy linii. Dlatego nie zawsze można traktować oba bajty jako jeden atomowy odczyt linii. W prześledzonych ścieżkach menu wywołanie `$8591` zeruje `$8626` i `$D011`; IRQ `$8628` przepisuje `$8626` do `$D011`. Ustawienie `$3B` w `$6836` następuje już po pobraniu seeda. Kontrola pełnej ścieżki, fazy przerwań i konkretnych wariantów startu jest nadal wymagana; nie wolno przyjmować, że aktualne `$1B` z HD jest tu wartością źródłowo potwierdzoną.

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

W kontrolowanych testach A1/A2, 256 seedów `$D011=$00`, przy inicjalizacji oryginalnego DATAA i do trzecich narodzin bez ruchu i kolizji: wszystkie 1536 odczytów A1 i 1866 odczytów A2 były identyczne z bajtami zrzutu. Adresy mieściły się odpowiednio w `$6800–$6904` i `$6800–$6906`. W tym kontrolowanym zakresie statyczna pamięć **nie tłumaczy** różnic pierwszych pociągów. Odtworzenie: `python3 tools/c64_first_trains_oracle.py --seeds 256 --control 0 --trace-rng`; wpisy `draws` zawierają adres, faktycznie odczytany bajt i bajt zrzutu. Nie uwzględnia to wszystkich możliwych historii wcześniejszej gry i przerwań.

Dowód na późniejszą istotność zmiennej pamięci: oryginalne `$71E0` zmienia indeks celu `$6C22` z 0 na 1. Po kontrolowanym ustawieniu wskaźnika na `$6C22` oryginalne `$71F1` odczytuje 1, podczas gdy zrzut ma 0. `c64_raster_memory_audit.py` wykonuje obie oryginalne procedury i sprawdza wynik. Wskaźnik jest tu ustawiony sztucznie, aby wyizolować różnicę; test nie twierdzi, że w zwykłym poziomie ta konkretna sytuacja na pewno wystąpi. Po sekwencyjnych odczytach wymagane byłoby osiągnięcie tego adresu, a wynik może być wcześniej zmieniony przez przebieg gry.

## Decyzja implementacyjna

Aktualizacja: produkcyjny start nie używa już zawsze `$1B`. Przeglądarka wybiera umowną linię 0–311 z własnej entropii, a model przekazuje jej dolny bajt oraz bit 8 jako `$00/$80`. Jednostajny wybór linii jest **przybliżeniem HD**, nie źródłowym ani sprzętowym rozkładem; nie modeluje przejścia linii między odczytami. Testy mogą niezależnie podać oba bajty przez `trafficRaster`, w tym pary graniczne. Tablica zrzutu `$1B` jest przeliczana z uwzględnieniem inkrementacji `$5B` na każdej próbie. `c64-raster-control-test.ts` sprawdza 12 288 wycinków liczników (256 seedów × 4 wartości kontrolne × 12 rozmiarów) względem oryginalnego `$6A76` oraz pierwsze trzy narodziny w 256 kontrolowanych startach A1/A2 przy `$00/$80`, wraz ze skróceniem oczekiwania.

Ponadto RNG HD odczytuje z bieżącego stanu planisty pola `$6C17/$6C18/$6C22–$6C24`, aktywne bajty ostrzeżeń `$6C6A...` i liczników `$6C7E...`. Test `c64-live-rng-scheduler-test.ts` porównuje 11 kontrolowanych odczytów podczas rzeczywistego `$6AB3 → $71F1`, w tym wartości zmienione przed odczytem.

Dalsze przeniesienie: `$6C19` to pozostałe zamówienia, `$6C1A` pozostały limit kolizji, a `$6C1F–$6C21` to trzy osobne dziesiętne cyfry czasu. `c64-live-game-rng-test.ts` porównuje 320 odczytów po wykonaniu oryginalnych `$7002` (zegar), `$7559` (dostawa), `$7053` (koniec kolizji) oraz `$71F1`. Przy dostawie na tym samym kroku HD odczyt planisty poprzedza dostawę, ale późniejsze odczyty widzą już zmniejszoną liczbę zamówień i zwolnioną rezerwację, zgodnie z kolejnością `$6E0E–$6E17`.

`$6D96` przed symulacją w każdej ramce przygotowuje osobne cyfry dziesiętne zamówień `$6C1B–$6C1C` i limitu kolizji `$6C1D–$6C1E`. HD udostępnia teraz generatorowi także te wartości, zachowując ich opóźnienie do następnej ramki po dostawie lub zakończeniu kolizji. `c64-hud-digits-rng-test.ts` porównuje 112 odczytów oryginalnego `$6D96/$71F1` oraz oryginalne `$7053` przed i po odświeżeniu. Test kolejności dostawy porównuje również te cyfry z `$6AB3/$7559/$6D96`. Jest to kolejna niewielka część żywych danych, nie pełna RAM ani wyjaśnienie pierwszych losowań.

`$7321` zapisuje dwie tablice stacji: `$6C92–$6CA5` (indeks stacji → pozycja w siatce 8×13) oraz `$6CA6–$6D0D` (pozycja → indeks stacji). `$69D8` zeruje nieużywane wpisy. Gdy generator dotrze do tych adresów, HD wylicza wartości z rzeczywistych stacji bieżącej planszy zamiast statycznego zrzutu. `c64-station-rng-memory-test.ts` porównuje 13 392 bajty obu tablic z oryginalną inicjalizacją wszystkich 108 poziomów. To dotyczy późniejszych odczytów; nie tłumaczy częstotliwości pierwszych pociągów.

Dodatkowo `$6C25` jest liczbą aktywnych robotów, nie liczbą rezerwacji. Oryginalne `$70CF` wywołuje `$71F1` dla kolizji **przed** dwukrotnym zmniejszeniem tego licznika. W HD kolizje wykryte między granicami PAL mogą mieć odroczone losowanie: odczyt uwzględnia te pary aż do wykonania ich kolejnych losowań. Odczyt planisty uwzględnia także dostawy odroczone do kroku źródłowego. `c64-active-rng-collision-test.ts` porównuje oryginalne `$70CF` dla 2, 4 i 6 kolidujących robotów oraz kolejność planisty; test dostawy porównuje `$6C25` przed i po rzeczywistym `$7559`. To przeniesienie dotyczące odczytu generatora, nie zmiana geometrii kolizji HD.

Pozostałe pola pamięci pozostają aproksymacją; reprezentacja ruchu, zwolnień i kolizji HD jest ciągła i może nie odzwierciedlać dokładnie wszystkich wartości w każdej fazie IRQ. To częściowe przeniesienie logiki pamięci, nie model RAM C64 ani dowód zgodności pełnej rozgrywki. W testach wskaźniki celowo kierowane są na te adresy; nie dowodzi to, jak często pojawiają się one w normalnym poziomie. W szczególności nie jest to poprawka, która miałaby tłumaczyć ani zmieniać pierwszy pociąg.

Dalszy krok: zweryfikować pełne ścieżki początek/restart/kolejny poziom, pozostałe zmienne pola i wpływ granicy dwóch odczytów. Nie wprowadzać zakazu A→A bez dowodu w źródle.
