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

### Ślad źródłowej gałęzi menu (FLT post-depack)

Tablica dispatch `$8079` wiąże stan 0 z `$808F`; ta rutyna ustawia `$9E0C=1` i wraca do dispatchera. Stan 1 prowadzi do `$80E2`: woła `$8565`, kopiuje siedem bloków po 256 bajtów z `$B700,$B840,$B980,$BAC0,$BC00,$BD40,$BE80` do `$22A8,$23E8,$2528,$2668,$27A8,$28E8,$2A28`, zapisuje `$FB` w 192 komórkach screen RAM `$0454–$053B`, po czym woła `$8574` i czeka na wejście przy `$8130`. `$8565` wywołuje `$9573/$95F2` dla bieżącego stanu oraz `$939D`. To identyfikuje kod i assety używane przez stan 1. Użytkownik potwierdził, że wcześniejsze zrzuty pokazują menu główne; w niemieckiej wersji Fairlight pierwszy wybór jest podpisany `SPIEL` zamiast angielskiego `GAME`, a drugi to `EDITOR`. Zgodność `SPIEL`/`GAME` jest lokalizacją tego samego wyboru, nie argumentem za odrzuceniem menu ani utożsamianiem wydań. Siedem transferów to łącznie 1 792 bajty rozłożone w bitmapie w pasach z 64-bajtową przerwą; same nie stanowią pełnego rastra 320×200, więc ich izolowany podgląd nie jest kompletnym logo/tłem.

**Korekta poprzedniego eksperymentu:** wykonałem diagnostyczny start z ręcznie ustawionym `$9E0C=1`. To ominęło `$9E0D`, który wcześniej czyści i buduje bitmapę z RLE oraz przechodzi przez intro. Stan 1 korzysta więc z nieprzygotowanego kontekstu obrazu. Odtworzona z tej próby bitmapa, screen RAM, sprite'y, ich hashe oraz obserwacja 85 bezczynnych IRQ **nie są dowodem na ekran menu ani jego bezczynność** i zostają wycofane jako takie. Wcześniejsza notatka o braku sprite-renderingu nadal opisuje ograniczenie emulatora, ale nie wyjaśnia tej rozbieżności; głównym błędem była pominięta inicjalizacja. Nie powtarzać tej metody ani nie traktować wymuszonego indeksu jako źródłowego wejścia do menu.

### Animowane odsłanianie menu — sprite-mask wipe

Znalazłem źródłową sekwencję odsłaniania stanu menu w innym miejscu niż `$9F14`. Po narysowaniu zawartości stanu 1, `$80E2` woła `$8574`; ta rutyna uruchamia `$9A5E` z `X=2` (tryb odwróconej maski) i przygotowuje `$8626=$3B`. Handler IRQ `$8628` w ścieżce z `$9F59=0` aktualizuje rejestry sprite'ów przez `$9504`, a gdy `$9A97!=0`, wywołuje `$9A4B`. `$9A4B` przesuwa licznik `$9A98` o jedną klatkę i kopiuje następny wzór do `$0380`. Stan 1 używa tego samego układu menu, który użytkownik rozpoznał na wcześniejszych zrzutach.

Dane pod `$C000` zawierają 23 wzory 24×21 (po 64 bajty slotu; 63 bajty widoczne, jeden padding). Wzór 0 jest pusty, wzór 22 ma 504 bity ustawione, a pokrycie rośnie monotonicznie. Wzór 1 zaczyna od dwóch pikseli w przeciwległych narożnikach `(0,0)` i `(23,20)`; kolejne wzory rozszerzają te dwa narożne obszary. Tryb `X=2` odwraca bity: menu startuje pod nieprzezroczystą czarną maską sprite'ów, a dwa ukośne okna powiększają się od przeciwległych narożników, odsłaniając bitmapę menu, w tym logo i tło. Przy `X=1` wzory nie są odwrócone — ten sam efekt rośnie od pustej maski do pełnej, zakrywając ekran przy przejściu po wejściu użytkownika. To jest wipe całej planszy, nie osobna animacja logo odłączonego od tła.

Siedem sprite'ów `$0–$6` wskazuje na bufor `$0380` (wskaźnik `$0E`), ma kolory 0, rozszerzenie X/Y (`$D01D=$7F`, `$D017=$7F`) i punkty X `$18,$48,$78,$A8,$D8,$08,$38`; `$D010=$60` ustawia dziewiąty bit dla ostatnich dwóch, dając rząd co 48 pikseli. IRQ multipleksuje ich Y na `$5C,$86,$B0,$DA` po początkowym `$32`, czyli pięć pasów co 42 linie. Powstaje siatka 7×5 sprite'ów 48×42, która pokrywa aktywną powierzchnię 320×200. `$D015=$FF` włącza sprite'y; ósmy sprite ma osobny wskaźnik `$38` i kolor 1, więc nie należy mieszać go z czarną maską.

`tools/c64_menu_transition_sprite_audit.py` wykonuje oryginalne `$9A5E/$9A4B` dla trybów 1 i 2 i sprawdza wszystkie 23 klatki, źródłowe wywołania ze stanu 1, wzory pozycji/koloru i mnożenie przez IRQ. To izolowany test oryginalnych rutyn w snapshotcie FLT, nie pełny boot ani render VIC; nie wymusza `$9E0C` i nie uznaje błędnego wcześniejszego probe za ślad menu. Przy jednym kroku na PAL IRQ sekwencja ma 23 ticki, czyli około 0,46 s, z zastrzeżeniem że pierwszy przygotowany wzór może być niewidoczny przed włączeniem obrazu.

Rutyna `$9F14` pozostaje osobną warunkową ścieżką IRQ: działa przy `$9F59 != 0`, używa indeksu `$9F56` i opóźnienia `$9F57`, a zapis `STA $0590,Y` przy `Y=$77…$01` trafia do `$0591–$0607` (screen matrix), nie do bitmapy `$2000–$3F3F`. Nie jest to źródło powyższej sekwencji sprite-mask wipe.

### Uwaga z wizualnej walidacji i pociąg

Użytkownik potwierdził, że cyfry/litery w grze i oknie informacji oraz grafika pociągu są ostre i jednolite; pozycje liter stacji są niewłaściwe. Uskok Y pociągu zgłosił jako związany z nierozpoznanym artefaktem i polecił nie ruszać go, dopóki artefakt nie zostanie ustalony.

Zmiana z commita `243d603` — wspólny anchor oparty o ramkę `$20` — przesunęła pociąg poza środek pojedynczego toru i została cofnięta na żądanie użytkownika. Renderer wrócił do centrowania każdej oryginalnej ramki na trasie. Wniosek o różnicy środków bounding-boxów nie był wystarczającym dowodem na przyczynę widocznego uskoku; nie używać go jako podstawy kolejnych zmian. Nie zmieniać geometrii/anchoru pociągów ani pozycji liter stacji bez najpierw ustalonego źródłowego artefaktu i jego przyczyny.

## Nowy trop: prompt hasła

Statyczna analiza `tools/unpacked_game.bin` wskazuje na dispatch state 9 do `$851C` po wybraniu pozycji z wyzerowaną flagą `$819E,X` w ścieżce `$813C`. Handler porównuje cztery bajty z tablicą od `$9177`; napisy promptu są w `$8EE4–$8F17`. To dowód implementacji statycznej, nie zaobserwowanego ekranu. Seeded probe `$91C3/$91F7` z GETIN-hookiem pokazał, że wpisanie literalnych rekordów nie daje bajtów tabeli po translacji, więc działające hasła pozostają nierozstrzygnięte. Tabela nie jest wyświetlaną listą kodów. Szczegóły, parser i granice dowodów: `tools/C64_LEVEL_PASSWORD_ANALYSIS.md`, `tools/c64_level_password_oracle.py`.

## Nadal nieustalone

- Użytkownik potwierdził, że dostarczony raster i wcześniejsze zrzuty pokazują menu; `GAME`/`SPIEL` to lokalizowane etykiety tej samej pozycji. Nadal nie ma pełnego wykonania naturalnego bootu od intro `$9E0D` do gotowego ekranu w wiernym emulatorze ani pikselowej zgodności rasteru ze snapshotem FLT.
- Sekwencja wejścia została źródłowo zidentyfikowana jako 23-tickowy sprite-mask wipe, który odsłania cały ekran/menu, nie oddzielny ruch samego wordmarka. Nadal brakuje pełnego VIC renderu klatek i potwierdzenia wyglądu każdej pośredniej klatki na C64.
- Dotychczasowe próbkowanie IRQ 16–100 pochodziło z błędnie wymuszonego stanu 1 i zostało wycofane; nie jest używane jako dowód. Przejście `$9F14` zapisuje screen RAM i pozostaje odrębną ścieżką.
- Powtarzające się okręgi są widoczne w `tools/visuals/c64-menu-title-source.png` i zrzucie GAME-SELECT, ale nie ma jeszcze dowodu, że identyczny raster/tło jest współdzielone przez menu, edytor i ekran nicku.

## Następny krok

Dokończyć pełną ścieżkę od `$9E0D` przez intro do stanu menu bez omijania IRQ; rozwiązać przepełnienie diagnostycznego dekodera RLE przez ustalenie właściwego stanu/źródła, nie przez maskowanie błędu. Dodać odczyt sprzętowych sprite'ów i ich rasterizację do trace/renderera albo użyć wiernego C64/VIC emulatora, potem porównać wszystkie warstwy z dostarczonym rasterem. Osobno wykonać ślady wejścia/wyjścia z menu i zapisać klatki zmian bitmapy, screen/color RAM, sprite'ów i VIC; dopiero z nich opisać animację. Nie zmieniać assetów ani geometrii gry przed uzgodnieniem źródła.
