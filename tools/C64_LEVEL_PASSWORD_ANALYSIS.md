# LOCOMOTION: ekran hasła i kody poziomów — analiza statyczna

Zakres: obraz pamięci `tools/unpacked_game.bin`. To analiza kodu/danych; nie dowód pełnego bootu, zrzut ekranu ani potwierdzenie na oryginalnym C64. Bez zmian w grze i grafice.

## Wniosek

W obrazie jest zaimplementowana ścieżka promptu hasła, statycznie osiągalna z selektora po wybraniu pozycji z wyzerowaną flagą. Jest też czteroznakowe porównanie z tabelą dwunastu rekordów. Jednak test parsera w modelu ujawnił istotną sprzeczność: wpisanie literalnych znaków z tabeli przechodzi translację do bufora `$92B2` i **nie daje bajtów tabeli**. Dla indeksów 1–11 np. `AYTB` staje się `00 18 13 01`, podczas gdy tabela zawiera bajty ASCII `41 59 54 42`. Dla indeksu 0 `972.` staje się `23 21 1C 2C`, a tabela to `39 37 32 2E`.

W aktualnym obrazie i wykonanej ścieżce parsera te literały zatem nie potwierdzają działających haseł. Żaden z bajtów wyjściowych normalnych liter/cyfr/spacji nie osiąga zakresu tabeli `$30–$59`; zwykłe wejście nie może więc przejść tego porównania, jeżeli tabela pozostaje bez zmian. Kod mógłby dopasować wejście dopiero, gdyby tabela została zmieniona w runtime albo działała inna ścieżka wejścia. W liniowym wyszukiwaniu nie znaleziono instrukcji `STA/STX/STY abs/abs,X/abs,Y` kierującej zapis bezpośrednio do `$9177–$91A6`; nie wyklucza to zapisów pośrednich, nadpisania przez inny payload ani różnicy wariantu/runtime. Nie ustalono jeszcze przyczyny rozbieżności. Nie jest też potwierdzone, że ekran został naturalnie wyświetlony w tym wariancie PRG.

W samym rekordzie ekranowym nie ma listy tych rekordów: tekst zawiera etykiety punktacji, `SPIEL-ENDE`, `PASSWORT A:` oraz `BITTE PASSWORT EINGEBEN`. Tabela leży osobno. Obraz wspiera istnienie **promptu do podania hasła**, nie ekranu pokazującego graczowi działające kody.

## Statyczny łańcuch wykonania

1. Główny dispatcher w `$8067` wybiera adres z tablicy `$8079–$8090`, używając stanu `$9E0C`, i skacze pośrednio przez `$0004`. W tablicy pozycja stanu 9 wskazuje `$851C`.
2. Procedura wyboru rozpoczynająca się pod `$813C` (stan 2 dispatchera) obsługuje selekcję. W ścieżce `$8184–$819A`, gdy wynik selekcji odpowiada wartości 6, kod sprawdza `$819E,X`; jeżeli flaga dla wybranej pozycji jest zerowa, zwraca `A=9` (`$8198`). Dispatcher zapisuje zwróconą wartość do `$9E0C`, co prowadzi do handlera `$851C`. To statyczna ścieżka „wybór zablokowanej pozycji → stan 9”.
3. Handler `$851C` inicjalizuje wejście czterech znaków przez `$91C3`, odświeża ekran przez `$8565/$8574` i czeka na zakończenie wejścia (`$92B0`). Następnie bierze indeks `$879B`, wyznacza offset `4 × indeks` i porównuje cztery bajty z tablicą od `$9177`.
4. Przy zgodności kod ustawia flagi w `$819E,X` w pętli malejącej i zwraca stan 6 (`$8556`). Przy niezgodności zwraca stan 2 (`$8559`). To pokazuje implementację walidacji i skutki w stanie gry; samo w sobie nie dowodzi, że cała ścieżka została wykonana w naturalnym uruchomieniu.
5. Czytnik wejścia od `$91F7` wywołuje KERNAL `$EA87` (`SCNKEY`) i konwertuje znaki przed zapisem w buforze `$92B2`. W modelu parser mapuje litery `A–Z` na `$00–$19`, cyfry `0–9` na `$1A–$23`, a spację na `$2C`; kropka nie zostaje zachowana jako `$2E` (pozostaje bajt wypełniający `$2C`). Narzędzie `tools/c64_level_password_oracle.py` syntetycznie wstrzykuje kolejne bajty do kolejki klawiatury jako efekt uboczny SCNKEY; nie modeluje GETIN ani macierzy klawiatury. Dla wszystkich 12 literałów wynikowy bufor różni się od rekordu porównawczego. To test seeded subsetu CPU, bez rzeczywistej macierzy klawiatury i bez wywołania pełnego handlera `$851C`.

## Dane

Rekord tekstowy promptu w `$8EE4–$8F17` zawiera m.in.:

- `$8ED1`: `SPIEL-ENDE`
- `$8EE4`: `PASSWORT A:`
- `$8EFB`: `BITTE PASSWORT EINGEBEN`

Czterobajtowe rekordy od `$9177` (12 wpisów, offsetowane przez `$879B × 4` w `$8537–$8540`):

| Indeks `$879B` | Bajty ASCII w obrazie | Parser seeded (`$92B2`) |
|---:|:---:|:---:|
| 0 | `972.` | `23 21 1C 2C` |
| 1 | `AYTB` | `00 18 13 01` |
| 2 | `AYTC` | `00 18 13 02` |
| 3 | `AYTD` | `00 18 13 03` |
| 4 | `AYTE` | `00 18 13 04` |
| 5 | `AYTF` | `00 18 13 05` |
| 6 | `AYTG` | `00 18 13 06` |
| 7 | `AYTH` | `00 18 13 07` |
| 8 | `AYTI` | `00 18 13 08` |
| 9 | `AYTJ` | `00 18 13 09` |
| 10 | `AYTK` | `00 18 13 0A` |
| 11 | `AYTL` | `00 18 13 0B` |

Indeks 0 jest szczególnie podejrzany: handler ustawia flagę od bieżącego indeksu w dół, a dla zera instrukcja `DEX/BNE` przechodzi przez zawinięcie licznika. Nie należy dopowiadać intencji tej ścieżki na podstawie samego tekstu. Indeksy 1–11 wyglądają na serię rekordów przypisanych pozycjom selektora, ale test parsera pokazuje, że ich widoczne literały nie pasują do bajtów po translacji.

## Granice dowodów

- **Statyczne:** rekord promptu, dispatcher state 9, warunek zablokowanej pozycji, czteroznakowe porównanie i tabela dwunastu rekordów są obecne w `unpacked_game.bin`.
- **Modelowe:** `python3 tools/c64_level_password_oracle.py` wykonuje `$91C3/$91F7` z podmienionym GETIN. Potwierdza zakończenie pola po Return i pokazuje rozbieżność bufora dla wszystkich 12 tabelarycznych literałów. To seeded test subsetu CPU, nie pełny handler, boot C64 ani skanowanie naturalnej klawiatury. Sama pętla porównująca i zapis flag jest potwierdzona statycznie, nie przez wykonanie kompletnego stanu 9.
- **Naturalny C64:** niepotwierdzone. Nie ma jeszcze obserwacji ekranu ani przebiegu wejścia na oryginalnym C64.
- **Wariant PRG:** ustalenia dotyczą obrazu `unpacked_game.bin`; nie wykazano, że każdy PRG/wariant używa identycznego obrazu lub osiąga ten stan.

## Następny krok

Następnie ustalić, czy i gdzie bajty `$9177–$91A6` są nadpisywane przed wyborem/porównaniem (w tym przez zapis pośredni), albo czy istnieje różnica wariantu PRG lub alternatywna ścieżka wejścia. Potem można wykonać scenariusz state 2 → wybór zablokowanej pozycji → state 9 w ograniczonym modelu; nadal będzie to dowód modelowy. Odrębnie potrzebny jest naturalny ślad bootu lub obserwacja na C64, aby twierdzić, że ekran został pokazany w praktyce. Nie należy mylić tych wyników z promptem Y/N trainera ani przypisywać trainerowi level skippera.
