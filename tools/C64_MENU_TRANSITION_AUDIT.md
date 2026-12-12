# C64 menu, przejścia i zakres kampanii — audyt źródłowy

> Zakres: ścieżka od `$8000` i sekwencja kart opierają się na `tools/unpacked_game.bin`, post-depack FairLight FLT snapshot. Nie utożsamiać tego z pełnym bootem `[I]`; ten wariant ma osobny ślad SYS w `C64_RASTER_IRQ_ANALYSIS.md`.

Kontynuacja inspekcji oryginalnego obrazu pamięci `tools/unpacked_game.bin`. Bez zmian w mapowaniu plansz.

## Ustalenia z tej sesji

### Zakres wyboru gier: A–L, 12 pozycji

W oryginalnym kodzie pod `$818C–$819A` odczytywany jest indeks `$879B`, porównywany z `$0C` (`CPX #$0C`), a ścieżka poza zakresem jest pomijana (`BCS`). W sąsiedniej ścieżce `$81AA–$81B8` ten sam indeks jest konwertowany przez `ADC #$41` i zapisywany do znaku w szablonie `HIGH-SCORE GAMEA` pod `$9D6D`. To daje indeksy `0..11` i litery `A..L` dla tej ścieżki; nie ma tu podstawy do rozszerzenia listy do X.

Niezależnie od tej kontroli w kodzie, katalog oryginalnych PRG zawiera dokładnie `LOCOMOTION DATAA.PRG` … `LOCOMOTION DATAL.PRG`. Dekompresja źródłowa każdego pliku daje 3 plansze i 9 rekordów parametrów (`tools/verify_c64_data.py`: zakres `$7B00`, 3×80 bajtów plansz + 9×24 bajty rekordów). To potwierdza 12×9 = 108 pozycji kampanii opisanej w projekcie. Ograniczenie tego wyniku: nie dowodzi ono niczego o ewentualnych trybach/zasobach poza tym zestawem kampanii.

Uwaga do odczytu kodu: `$81B3–$81B8` tworzy znak nazwy pliku high-score `GAMEA`; nie należy mylić tego z dynamicznym odczytem `DATAA`. W obrazie jest również osobny literal `LOCOMOTION DATAA` od `$9D95`.

### Ślady menu i limit śledzenia wykonania

Menu-stringi w `$8A94–$8B2E` nadal wyglądają na rekordy tekstowe z separatorami i bajtami sterującymi, a nie kod. `tools/c64_code_listing.py` jest runnerem **scenariusza przygotowanego poziomu**: wykonanie `python3 tools/c64_code_listing.py 0x8000 0xcfff --level 1 --frames 1` obejmowało zakresy `$03xx`, `$06xx–$07xx`, `$Cxxx` (plus zapisany handler IRQ), lecz żadna z testowanych komórek tekstu menu `$8A96/$8AAB/$8AC1/$8AE7/$8AFA` nie była wykonana. Nie odtwarza on wyboru menu, więc nie wskazuje jego renderera ani przejść.

Dalszy ślad IRQ uruchomiony naturalnie (bez ręcznego czyszczenia flag) od `$8000` w `C64RasterCPU` wykonał dwie karty tekstowe przez `$8867/$9699`; boot handler `$8628` pracował na porównaniu `$D012=$05`, a IRQ zliczało opóźnienie `$9F56/$9F57` i zwalniało `$9F58`, podczas gdy main czekał przy `$9E9D/$9EA0`. Po drugim oczekiwaniu dalszy kod przechodzi do bitmapy intra przez `$9F88`. Audyt wykazał, że w diagnostycznym wykonaniu pierwszy strumień RLE z `$D000` przekracza dokładny limit wyjścia `$3F40`: jego końcowy run `$19 $FF $FF` zaczyna się po 7,925 bajtach i pełny zapis kończy się 180 bajtów poza widoczną bitmapą. Rutyna nie sprawdza limitu wewnątrz runu; po przekroczeniu kontynuuje interpretację kolejnych danych i w dłuższym śladzie nadpisuje m.in. handler IRQ `$8628`. Późniejsze `RTS` przy `$9EA7` wraca wtedy do `$3E9F` (`PC=$3EA0`) ze zdeformowanym stosem. To wyjaśnia błędne kontynuowanie **w tym śladzie diagnostycznym**, ale nie jest jeszcze dowodem, że tak zachowuje się prawdziwy start C64.

Sprostowanie: statyczne odwołania `JSR $9E88` są tylko dwa (`$9E1C`, `$9E2E`); późniejszego `RTS` z `$9EA7` nie należy opisywać jako trzeciej zweryfikowanej karty/wywołania. Ponadto wrapper `prg/LOCOMOTION   [I].PRG` sam relokuje bootstrap `$9D3F–$9E3E` do `$06E8–$07E7`; to nie jest brakujący zewnętrzny loader. Test PRG w uproszczonym modelu ROM/I/O kończy się przy `$003A` z nieustaloną przyczyną. Szczegóły i regresja RLE: `tools/C64_RASTER_IRQ_ANALYSIS.md`, `tools/c64_intro_rle_bounds_audit.py`.

### Ślad statycznej gałęzi menu-kandydata (FLT post-depack)

Tablica dispatch `$8079` wiąże stan 0 z `$808F`; ta rutyna ustawia `$9E0C=1` i wraca do dispatchera. Stan 1 prowadzi do `$80E2`: woła `$8565`, kopiuje siedem bloków po 256 bajtów z `$B700,$B840,$B980,$BAC0,$BC00,$BD40,$BE80` do `$22A8,$23E8,$2528,$2668,$27A8,$28E8,$2A28`, zapisuje `$FB` w 192 komórkach screen RAM `$0454–$053B`, po czym woła `$8574` i czeka na wejście przy `$8130`. `$8565` wywołuje `$9573/$95F2` dla bieżącego stanu oraz `$939D`. To identyfikuje kod i assety używane przez stan 1, ale sama nazwa „menu” i zgodność z dostarczonym rasterem wymagają jeszcze potwierdzenia pełnym runtime. Siedem transferów to łącznie 1 792 bajty rozłożone w bitmapie w pasach z 64-bajtową przerwą; nie są samodzielnym pełnym rasterem 320×200, więc ich izolowany podgląd nie może być traktowany jako kompletne logo/tło. Dodatkowo raster źródłowy ma angielski przycisk `GAME`, podczas gdy widoczne rekordy menu w snapshotcie FLT German zawierają `SPIEL` (np. `$8A96`) i `EDITOR` (`$8AAC`). To silny sygnał, by nie utożsamiać tych wydań na podstawie podobnego układu.

**Korekta poprzedniego eksperymentu:** wykonałem diagnostyczny start z ręcznie ustawionym `$9E0C=1`. To ominęło `$9E0D`, który wcześniej czyści i buduje bitmapę z RLE oraz przechodzi przez intro. Stan 1 korzysta więc z nieprzygotowanego kontekstu obrazu. Odtworzona z tej próby bitmapa, screen RAM, sprite'y, ich hashe oraz obserwacja 85 bezczynnych IRQ **nie są dowodem na ekran menu ani jego bezczynność** i zostają wycofane jako takie. Wcześniejsza notatka o braku sprite-renderingu nadal opisuje ograniczenie emulatora, ale nie wyjaśnia tej rozbieżności; głównym błędem była pominięta inicjalizacja. Nie powtarzać tej metody ani nie traktować wymuszonego indeksu jako źródłowego wejścia do menu.

Rutyna `$9F14` jest ścieżką warunkową IRQ: działa przy `$9F59 != 0`, używa indeksu `$9F56` i opóźnienia `$9F57`, a zapis `STA $0590,Y` przy `Y=$77…$01` trafia do `$0591–$0607` (screen matrix), nie do bitmapy `$2000–$3F3F`. Nie wykazałem, że ta rutyna odpowiada za animację logo/menu; wymaga osobnego śladu stanu, w którym naturalnie jest aktywna.

### Uwaga z wizualnej walidacji i pociąg

Użytkownik potwierdził, że cyfry/litery w grze i oknie informacji oraz grafika pociągu są ostre i jednolite; pozycje liter stacji są niewłaściwe. Uskok Y pociągu zgłosił jako związany z nierozpoznanym artefaktem i polecił nie ruszać go, dopóki artefakt nie zostanie ustalony.

Zmiana z commita `243d603` — wspólny anchor oparty o ramkę `$20` — przesunęła pociąg poza środek pojedynczego toru i została cofnięta na żądanie użytkownika. Renderer wrócił do centrowania każdej oryginalnej ramki na trasie. Wniosek o różnicy środków bounding-boxów nie był wystarczającym dowodem na przyczynę widocznego uskoku; nie używać go jako podstawy kolejnych zmian. Nie zmieniać geometrii/anchoru pociągów ani pozycji liter stacji bez najpierw ustalonego źródłowego artefaktu i jego przyczyny.

## Nowy trop: prompt hasła

Statyczna analiza `tools/unpacked_game.bin` wskazuje na dispatch state 9 do `$851C` po wybraniu pozycji z wyzerowaną flagą `$819E,X` w ścieżce `$813C`. Handler porównuje cztery bajty z tablicą od `$9177`; napisy promptu są w `$8EE4–$8F17`. To dowód implementacji statycznej, nie zaobserwowanego ekranu. Seeded probe `$91C3/$91F7` z GETIN-hookiem pokazał, że wpisanie literalnych rekordów nie daje bajtów tabeli po translacji, więc działające hasła pozostają nierozstrzygnięte. Tabela nie jest wyświetlaną listą kodów. Szczegóły, parser i granice dowodów: `tools/C64_LEVEL_PASSWORD_ANALYSIS.md`, `tools/c64_level_password_oracle.py`.

## Nadal nieustalone

- Ścieżka dispatch do stanu 1 i jego draw routine są zidentyfikowane w snapshotcie FLT; nadal nie ma pełnego wykonania naturalnego bootu od intro `$9E0D` do tego ekranu w wiernym emulatorze.
- Nie ustalono, czy dostarczony raster 320×200 jest dokładnie wyjściem tej wersji FLT, czy innego wydania/środowiska. Nie odtworzono go jeszcze z poprawnie zainicjalizowanego runtime; model nie rysuje sprite'ów VIC.
- Nie znaleziono potwierdzonej sekwencji animowanych klatek samego logo. Dotychczasowe próbkowanie IRQ 16–100 pochodziło z błędnie wymuszonego stanu 1 i zostało wycofane; nie ma jeszcze użytecznego bezczynnego śladu menu. Przejście `$9F14` zapisuje screen RAM, ale jego relacji do logo nie wykazano.
- Powtarzające się okręgi są widoczne w `tools/visuals/c64-menu-title-source.png` i zrzucie GAME-SELECT, ale nie ma jeszcze dowodu, że identyczny raster/tło jest współdzielone przez menu, edytor i ekran nicku.

## Następny krok

Dokończyć pełną ścieżkę od `$9E0D` przez intro do stanu menu bez omijania IRQ; rozwiązać przepełnienie diagnostycznego dekodera RLE przez ustalenie właściwego stanu/źródła, nie przez maskowanie błędu. Dodać odczyt sprzętowych sprite'ów i ich rasterizację do trace/renderera albo użyć wiernego C64/VIC emulatora, potem porównać wszystkie warstwy z dostarczonym rasterem. Osobno wykonać ślady wejścia/wyjścia z menu i zapisać klatki zmian bitmapy, screen/color RAM, sprite'ów i VIC; dopiero z nich opisać animację. Nie zmieniać assetów ani geometrii gry przed uzgodnieniem źródła.
