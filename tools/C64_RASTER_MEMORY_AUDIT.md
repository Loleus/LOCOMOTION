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

Nie podmieniono produkcyjnej tablicy `$1B` na arbitralny rozkład `$00/$80`: źródło ustala sposób odczytu, ale nie ustala prawdopodobieństwa faz wejścia, a zrzut pamięci i ścieżki ponownego startu mają własne ograniczenia. To znana rozbieżność do poprawienia, nie dowód zgodności HD. Następny krok: zweryfikować pełne ścieżki początek/restart/kolejny poziom, stworzyć jawny bezemulacyjny model inicjalizacji z osobnymi bajtami odczytu i testami granicy rastra oraz odtworzyć te zmienne pola, których wpływ można wywieść z logiki gry. Nie wprowadzać zakazu A→A bez dowodu w źródle.
