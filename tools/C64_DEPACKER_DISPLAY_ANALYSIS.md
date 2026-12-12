# LOCOMOTION: efekty ekranu i rastra podczas depacku

Zakres: statyczny kod PRG oraz diagnostyczny subset CPU. Rozdzielam to, co robią instrukcje i jakie adresy zapisują, od rzeczywistego obrazu VIC na oryginalnym C64. Nie zmieniono gry ani grafiki.

## Wniosek

W `LOCOMOTION   [I].PRG` depacker ma **jawny, powtarzalny efekt wyświetlania podczas dekodowania**. Jego czytnik bajtu zmienia rejestr koloru ramki `$D020`, głośność SID `$D418`, a także inkrementuje znak ekranu i kolor RAM w jednej z 256 komórek. To wiarygodnie pasuje do wspomnienia o zmieniających się znakach i kolorowych pasach/zmianach na ramce.

Nie jest to jednak raster-bar zaprogramowany przez odczyt `$D012` albo czekanie na konkretne linie: depacker wyłącza IRQ przez `SEI`, a w jego ścieżce odczytu nie znaleziono synchronizacji z rasterem. Widoczne pasy powstają, jeśli powstają, dlatego że VIC odczytuje kolory w trakcie szybkich zapisów zmienianych przez postęp dekompresji; dokładny wygląd i położenie zależą od fazy i czasu prawdziwego C64. Zapisane dane dowodzą efektów ubocznych, nie konkretnego zrzutu ekranu.

## `[I]`: statyczna ścieżka

1. PRG ładuje wrapper pod `$0801`; linia BASIC zawiera `SYS 2051`, czyli wejście `$0803`. Wrapper kopiuje 256 bajtów kodu z `$9D3F–$9E3E` do `$06E8–$07E7`, ustawia parametry i skacze pod `$0707`.
2. Po `SEI` w `$0810` depacker działa z maskowalnymi IRQ wyłączonymi. Kod przetwarza skompresowany strumień, a po końcu przechodzi przez `$06F5–$0704`; `$0704` skacze do `$080B`.
3. W relokowanym kodzie `$07CD–$07E7` są operacje efektu ubocznego: przed zapisami do I/O zmniejsza `$01` (z modelowanego `$38` do `$37`, gdzie I/O jest widoczne), wykonuje `INC $D020`, `INC $D418`, `INC $0400,X`, `INC $D800,X`, a następnie przywraca `$01`. Indeks X rozprasza zapis po komórkach.
4. `$D020` to rejestr koloru ramki VIC; `$D418` to rejestr głośności SID; `$0400,X` dotyka kodów znaków ekranu, a `$D800,X` odpowiednich komórek Color RAM. Przy typowym ekranie KERNAL-a pod `$0400` zakres `$0400–$04FF` obejmuje 6 pełnych wierszy i 16 komórek następnego. Kod nie buduje całego tekstu hasła ani komunikatu — inkrementuje aktualne znaki/kolory w tych pozycjach.

## Ślad modelowy `[I]`

`tools/c64_depacker_display_trace.py` uruchamia PRG od `$0803` w `emu6502.CPU`, z warunkiem V=0 ustawionym na wejściu, i kończy tuż przed instrukcją przekazania sterowania pod `$080B` (`PC=$0704`). To seeded trace PRG, nie pełny boot C64; CPU nie odtwarza pikseli VIC ani cykli PAL.

Wynik: 2 225 777 instrukcji do handoffu; po 38 126 operacji `INC` na `$D020`, `$D418`, komórkach `$0400,X` i `$D800,X`; modyfikowanych jest 256 komórek ekranu i 256 odpowiadających im komórek Color RAM (rozkład ekranu 40/40/40/40/40/40/16). Każda komórka ekranu jest inkrementowana od 27 do 2 603 razy. Liczby bus-write są w oraclu dzielone przez dwa na operację RMW (`INC` na NMOS 6510 zapisuje starą i nową wartość); nie należy ich mylić z liczbą klatek ani liniami rastra.

Odczyt `$D012` nie występuje w badanej pętli efektu. Brak dokładnego rasterowego śladu oznacza, że nie twierdzę, iż pasy były regularne, miały stałą liczbę linii albo migały w określonym kierunku.

## Czy są dwa cracktra przed grą?

Wariant `[I]` ma co najmniej **dwie odrębne fazy startowe podobne do intro**: efekt depackera opisany wyżej, a następnie drugi kod rozpakowany pod `$080B`, który przechodzi przez niską pamięć i dociera do rasterowego ekranu. W ograniczonym śladzie `tools/c64_prg_boot_irq_trace.py` po 5 mln instrukcji CPU jest nadal przy `$0C8B` (1 IRQ, bez zakończonego RTI), a tekstopodobne komórki ekranu dekodują się m.in. jako `LOCOMOTION` oraz `..AND AGAIN THE GUYS IN IMAGE`. Kod pod `$0DE0` czyta `$DC01`; przy wartości `$EF` skacze do `$0B40`, w pozostałej ścieżce do `$FEBC`. To wygląda na ekran oczekujący na zdarzenie wejściowe, lecz stub KERNAL/CIA nie pozwala ustalić naturalnego przycisku ani dalszego przejścia.

Seeded depack w `emu6502.CPU` ma ponadto w pamięci wynikowej literały `LOCOMOTION IFFL!` pod `$5928`, `IFFL-SCANNER 2.0 (C) 1992 BY ICS&PHS` pod `$5B44` oraz kredyt PHS od `$5BAE`. Nie traktuję ich jako dowodu dwóch osobnych ekranów: w osobnym śladzie `C64RasterCPU` nie odnotowałem późniejszych odczytów tych adresów po depackerze, a końcowy ekran modelu pokazuje tylko jeden tytuł/wiadomość. Różne modele nie są równoważnymi migawkami RAM.

Najbezpieczniejszy wniosek: istnieją **dwie wizualnie odmienne fazy przed gameplayem** — depacker i późniejszy ekran tytułowo-tekstowy. To wiarygodnie pasuje do wspomnienia o „dwóch cracktros”, ale nie dowodzi dwóch osobnych, kompletnych cracktro-screenów ani dojścia do pierwszego poziomu.

## Porównanie z wariantem FairLight FLT

Osobny seeded start `asm/FLT-LOCOMOTION+2.PRG` od `$080B` doszedł do rozpoznanego entry `$0EC7` po 3 490 993 instrukcjach. W tym śladzie nie zarejestrowano zapisów do `$D020`, `$D418` ani Color RAM podczas depacku. Zarejestrowano 105 zapisów do widocznego zakresu screen RAM `$077F–$07E7` — ogon obszaru ekranu — w jednym krótkim przebiegu około 2 185 418–2 185 834 instrukcji. Mogło to dać chwilowy rząd zmieniających się znaków, ale nie ten sam jawny mechanizm kolorowania ramki, co `[I]`.

To również tylko uproszczony trace. Plik `LOCOMOTION IFFL!.PRG` pozostaje nieodtworzony: jego loader/depacker i ewentualny efekt ekranowy nie są tu ustalone. Nie przenosić wniosków z `[I]` lub FLT na wszystkie wydania LOCOMOTION.

## Powiązane artefakty

- `tools/c64_depacker_display_trace.py` — powtarzalny seeded trace efektów depackera `[I]`.
- `tools/C64_PRG_STARTUP_COMPARISON.md` — adresy wrappera/depackera, różnice PRG i granice uproszczonego startu.
- `tools/C64_RASTER_IRQ_ANALYSIS.md` — ograniczenia diagnostycznego modelu PAL/VIC/CPU.
