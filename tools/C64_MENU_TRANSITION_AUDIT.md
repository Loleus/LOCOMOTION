# C64 menu, przejścia i zakres kampanii — audyt źródłowy

Kontynuacja inspekcji oryginalnego obrazu pamięci `tools/unpacked_game.bin`. Bez zmian w mapowaniu plansz.

## Ustalenia z tej sesji

### Zakres wyboru gier: A–L, 12 pozycji

W oryginalnym kodzie pod `$818C–$819A` odczytywany jest indeks `$879B`, porównywany z `$0C` (`CPX #$0C`), a ścieżka poza zakresem jest pomijana (`BCS`). W sąsiedniej ścieżce `$81AA–$81B8` ten sam indeks jest konwertowany przez `ADC #$41` i zapisywany do znaku w szablonie `HIGH-SCORE GAMEA` pod `$9D6D`. To daje indeksy `0..11` i litery `A..L` dla tej ścieżki; nie ma tu podstawy do rozszerzenia listy do X.

Niezależnie od tej kontroli w kodzie, katalog oryginalnych PRG zawiera dokładnie `LOCOMOTION DATAA.PRG` … `LOCOMOTION DATAL.PRG`. Dekompresja źródłowa każdego pliku daje 3 plansze i 9 rekordów parametrów (`tools/verify_c64_data.py`: zakres `$7B00`, 3×80 bajtów plansz + 9×24 bajty rekordów). To potwierdza 12×9 = 108 pozycji kampanii opisanej w projekcie. Ograniczenie tego wyniku: nie dowodzi ono niczego o ewentualnych trybach/zasobach poza tym zestawem kampanii.

Uwaga do odczytu kodu: `$81B3–$81B8` tworzy znak nazwy pliku high-score `GAMEA`; nie należy mylić tego z dynamicznym odczytem `DATAA`. W obrazie jest również osobny literal `LOCOMOTION DATAA` od `$9D95`.

### Ślady menu i limit śledzenia wykonania

Menu-stringi w `$8A94–$8B2E` nadal wyglądają na rekordy tekstowe z separatorami i bajtami sterującymi, a nie kod. `tools/c64_code_listing.py` jest runnerem **scenariusza przygotowanego poziomu**: wykonanie `python3 tools/c64_code_listing.py 0x8000 0xcfff --level 1 --frames 1` obejmowało zakresy `$03xx`, `$06xx–$07xx`, `$Cxxx` (plus zapisany handler IRQ), lecz żadna z testowanych komórek tekstu menu `$8A96/$8AAB/$8AC1/$8AE7/$8AFA` nie była wykonana. Nie odtwarza on wyboru menu, więc nie wskazuje jego renderera ani przejść.

Osobno sprawdzono start `C64RasterCPU` od `$8000`, który wykonuje ścieżkę intro i wywołuje `$8867/$9699` dla dwóch tekstowych kart. Po ręcznym zwolnieniu trzeciego oczekiwania stan przechodzi jednak poza poprawnie potwierdzony scenariusz; próba nie dostarczyła wiarygodnego śladu menu. Nie traktować tego skrótu ani jako prawdziwego bootu, ani jako dowodu o ekranach.

### Uwaga z wizualnej walidacji i pociąg

Użytkownik potwierdził, że cyfry/litery w grze i oknie informacji oraz grafika pociągu są już ostre i jednolite; pozycje liter stacji nadal są niewłaściwe. Pozostaje też delikatny uskok Y pociągu przy zmianie kierunku.

Znaleziono mocny, konkretny kandydat na uskok: browserowy `drawC64Train()` dotąd odejmował od pozycji `x/y` osobny środek nieprzezroczystego bounding-boxu dla każdej ramki. W źródle ramki `$20` ma środek Y=10.5, a ramka `$21` Y=13, więc przełączenie bitmapy może przesunąć cały raster o 2.5 px. Oryginał trzyma pozycje osobno w `$781D/$781E`; `$71AF` deleguje do `$C875`, które kopiuje bitmapę 24×21, nie zmieniając tych pozycji. Renderer używa teraz wspólnego punktu odniesienia ramki `$20` dla wszystkich masek (zachowując dotychczasową pozycję pionowej ramki), a test grafiki wymaga wspólnego anchoru zamiast centrowania każdego bounding-boxu. `npm run test:c64:graphics` przechodzi dla 36 plansz, 108 poziomów i wszystkich oryginalnych ramek. To źródłowo uzasadnia usunięcie skoku w rendererze, ale efekt w przeglądarce wymaga jeszcze potwierdzenia przez użytkownika.

Położeń liter stacji nie zmieniałem: obecne rozmieszczenie jest nadal hipotezą warstwy webowej, a wymagane współrzędne źródłowe nie zostały odtworzone. Nie zmieniać ich na podstawie samego wyglądu bez prześledzenia oryginalnych zapisów VIC/bitmapy.

## Nadal nieustalone

- Nie zidentyfikowano procedury renderującej rekordy tekstowe menu, ekranu wpisywania nicku ani ekranu przejściowego.
- Nie znaleziono jeszcze animacji wyjścia z ekranu przejściowego ani źródłowego cyklu klatek.
- Powtarzające się okręgi są widoczne w `tools/visuals/c64-menu-title-source.png` i zrzucie GAME-SELECT, ale nie ma jeszcze dowodu źródłowego, że dokładnie ten sam raster/tło jest współdzielone przez menu, edytor i ekran nicku.

## Następny krok

Potrzebny jest scenariusz uruchomieniowy, który dochodzi do rzeczywistego ekranu tytułowego/menu i podaje wejścia klawiatury/joysticka, połączony ze śledzeniem wykonanych instrukcji oraz zapisów do ekranu/Color RAM i rejestrów VIC. Dopiero z takich śladów porównać ekran menu, edytora, nicku i wejście/wyjście z poziomu. Osobno odtworzyć oryginalne współrzędne liter stacji i porównać z renderowaniem HD; zachować zatwierdzoną przez użytkownika kolejność plansz.
