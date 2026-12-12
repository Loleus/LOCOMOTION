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

Wariant `[I]` ma co najmniej **dwie odrębne fazy startowe podobne do intro**: efekt depackera opisany wyżej, a następnie kod rozpakowany pod `$080B`, który instaluje raster IRQ i wykonuje ekranowy scroll. Poprawiony model od SYS `$0803` ma 304 kompletne IRQ/RTI w pierwszych 5 mln instrukcji; wszystkie sprawdzone powroty lądują w `$0C60` z przywróconym `SP=$FF`. W 5,5 mln instrukcji wykonuje pętlę przesuwającą dwie linie RAM `$06F8-$0747` i czyta runtime-depakowany strumień screen-code spod `$1B00+`. W wierszach RAM 19–20 pojawia się fragment `IN THE GUYS IN IMAGE BRINGS YOU ANOTHER`, a strumień zawiera też `..AND AGAIN THE GUYS IN IMAGE BRINGS YOU ANOTHER QUALITY-CRACK! "LOCOMOTION" FROM ...`. To jest mocny trop tekstu cracktro/creditowego, ale samo nie przypisuje go Fairlight ani nie potwierdza trzech linii tekstu: w tym przechwyconym stanie kod modyfikuje dwie. Dodatkowy search Google Drive znalazł frazę `QUALITY-CRACK` w jednym automatycznie wygenerowanym listingu `LOCOMOTION [I].asm`; to potwierdza co najwyżej obecność frazy w tym listing’u, nie jest niezależnym oryginalnym źródłem. Zapytanie o dosłowne `FAIRLIGHT` nie zwróciło plików, ale taki brak trafienia niczego nie wyklucza. Nie jest to też render VIC ani dowód, że dokładnie taki ekran był widoczny na C64. W tym 5,5-milionowym oknie wszystkie zapisane wartości `$D011` mieściły się w `$18-$1F` (bit trybu bitmapowego pozostawał wyzerowany), więc w tym fragmencie nie ma też śladu bitmapowego logo; nie wyklucza to późniejszej fazy poza przechwyceniem. Obrazy bitmapowe w `C64_TITLE_CARD_SOURCE_AUDIT.md` należą do snapshotu FLT, nie są dowodem bitmapowych logo w wariancie `[I]`.

Seeded depack w `emu6502.CPU` ma ponadto w pamięci wynikowej literały `LOCOMOTION IFFL!` pod `$5928`, `IFFL-SCANNER 2.0 (C) 1992 BY ICS&PHS` pod `$5B44` oraz kredyt PHS od `$5BAE`. Nie traktuję ich jako dowodu dwóch osobnych ekranów: w osobnym śladzie `C64RasterCPU` nie odnotowałem późniejszych odczytów tych adresów po depackerze, a końcowy ekran modelu pokazuje tylko jeden tytuł/wiadomość. Różne modele nie są równoważnymi migawkami RAM.

Najbezpieczniejszy wniosek: istnieją **dwie odrębne fazy kodu przed gameplayem** — depacker z zapisem efektów ubocznych oraz późniejsza ścieżka tytułowo-tekstowa. To wiarygodnie pasuje do wspomnienia o „dwóch cracktros”, ale nie dowodzi dwóch osobnych, kompletnych cracktro-screenów ani dojścia do pierwszego poziomu.

## `$0DE0` key path: confirmed branch and limits

To jest badanie jednej gałęzi modelu, **nie potwierdzony boot na C64**. W kontrolowanym probe podstawiono `$EF` przy jednym odczycie `$DC01` pod `$0DE0` po 5,5 mln instrukcji. Cztery instrukcje później PC osiągnął `$0B40`. To potwierdza warunek/target w wykonywanym kodzie, nie mapowanie fizycznej klawiatury ani dokończony ekran.

W kontynuacji z tym samym uproszczonym KERNAL-em wektor zmienił się na `$EA31`, po czym emulator zatrzymał się na strażniku nested IRQ przy `$0362`: poza jawnie modelowanymi fragmentami zawartość KERNAL-a to stuby RTS. Nie patchowałem ROM-u ani nie omijałem sprawdzania stosu; ten błąd jest granicą harnessu, nie dowodem błędu oryginalnego C64.

Dynamiczny zrzut RAM w punkcie `$0B40` potwierdza kod wyjścia ze scrolla: ustawia `$0314/$0315=$EA31`, wywołuje `$FF81` i `$FF84`, zeruje `$D021/$D020/$0286`, wywołuje `$E544`, a następnie skacze do `$0B00`. W tabeli ROM C64 `$FF81` to `CINT` (inicjalizacja ekranu), a `$FF84` to `IOINIT` (inicjalizacja I/O). Te rzeczywiste ROM-y nie są zaimplementowane w obecnym harnessie poza jawnie potrzebnymi fragmentami; placeholder RTS pomija ich efekty uboczne.

Kod obecny dynamicznie pod `$0B00-$0B5E` kopiuje 80 bajtów z `$0B18` do `$0340`, przy tym wycisza SID przez zapisy do `$D400,X`, i uruchamia skopiowany loader. Loader ustawia `$01=$34`, kopiuje 210 stron z `$2E00-$FFFF` do `$0801-$DA00`, przywraca `$01=$37`, wykonuje `CLI`, po czym pod `$0362` ma `JSR $080B`; po powrocie zakłada `JMP $A7AE`.

W kontrolowanym probe z jednym odczytem `$DC01=$EF` model wykonał ten transfer aż do PC `$0362`. Właśnie przed `JSR $080B` zadziałał strażnik nested IRQ: wektor wskazywał `$EA31`, a pending VIC IRQ nie został rozliczony. Ponieważ pominięte `CINT/IOINIT` mogą zmienić stan ekranu, CIA i przerwań, jest to granica uproszczonego harnessu, nie dowód błędu oryginalnego programu/C64. Nie kontynuowałem przez wyłączanie IRQ ani manipulację stosem.

Starszy eksperyment po `$080B` wyłączył dalsze IRQ i po około 997 tys. instrukcji trafił do `$9E9A-$9EA7`; wynik pozostaje sztucznie sterowanym tropem, nie potwierdzeniem naturalnego ciągu ani stabilnego ekranu/gameplayu.

**Znaczenie dla hipotezy o cracktro Fairlight:** runtime `[I]` daje tekst o charakterze crack-credit/scrolla i dwie aktywne linie RAM. Nie potwierdza trzeciej linii, Fairlight jako autora tego strumienia, ani układu bitmapowego logo nad i pod tekstem. Bitmapowe kandydatki z FLT nie mogą wypełnić tej luki. Liczba i kolejność kompletnych cracktro-screenów przed gameplayem pozostają nierozstrzygnięte; nie utożsamiać eksperymentalnego łańcucha depackowania z kolejnym potwierdzonym ekranem.

## Cross-check CSDB: mocny trop dla Fairlight, ale nie atrybucja `[I]`

Sprawdziłem wskazane [CSDB Fairlight Intro, ID 59015](https://csdb.dk/release/?id=59015): rekord nazywa produkcję „Fairlight Intro”, datuje ją na październik 1990, przypisuje wydanie grupie Fairlight i wymienia kredyty kodu Bacchus oraz Rowdy (obaj Fairlight). Co ważniejsze, osobny rekord [Locomotion +2 [german], ID 169773](https://csdb.dk/release/?id=169773) wskazuje dokładnie intro z ID 59015 jako „Intro used in this crack” i oferuje archiwum `Locomotion-plus2-FLT.d64`.

Załączony GIF (`169773.gif`) został rozłożony i sprawdzony bezpośrednio: 4 klatki, 384×272 px, po 200 setnych sekundy każda. Potwierdza Twoją identyfikację kolejności: (1) cracktro, (2) ekran/trainer prompt „Unlimited Crashes wanted ?”, (3) plansza logo LOCOMOTION z podpisem André Withricha i rokiem 1992, (4) gameplay.

Najważniejszy wynik dla hipotezy: klatka 1 **wprost pokazuje** duży bitmapowy wordmark FAIRLIGHT nad tekstem i drugi pod nim, a pomiędzy nimi dokładnie trzy wiersze bitmapowego tekstu. Czytelne fragmenty to `LOCOMOTION BY KINGSOFT!`, `NO PASSWORD CHANGED BY AYATOLLAH OF ...` oraz `QUALITY TRADITION ... BY FAIRLIGHT`. To potwierdza układ „logo – trzy wiersze – logo” i Fairlight attribution dla cracktro użytego w wydaniu Locomotion +2 [german] z ID 169773, powiązanym przez rekord CSDB z intro ID 59015.

To nadal **nie przypisuje** tego widoku ani tekstu RAM wariantu `[I]` do Fairlight: zrzut `[I]` pokazuje dwie aktywne linie scrollowane w RAM i nie wykazał trybu bitmapowego w badanych 5,5 mln instrukcji; lokalne materiały FLT i `[I]` pozostają odrębnymi artefaktami. Treść jest też inna: przechwycony `[I]` scroll zawiera `IN THE GUYS IN IMAGE BRINGS YOU ANOTHER` oraz `QUALITY-CRACK! "LOCOMOTION" FROM ...`, podczas gdy GIF-owy cracktro mówi m.in. `LOCOMOTION BY KINGSOFT!` i `... BY FAIRLIGHT`. Wspólny tytuł gry i ogólny credit-scroll nie dowodzą wspólnego autorstwa ani identycznego ekranu. Wcześniej pokazany przeze mnie wynik image-search był inną grafiką i został odrzucony. Bez zgodności oryginalnego artefaktu `[I]` nie przenoszę czteroklatkowej sekwencji ani layoutu Fairlight z GIF-u na `[I]`.

## Czy ten tekst jest wyświetlany przez BASIC?

Sprawdziłem wprost nagłówki BASIC dostępnych samostartujących PRG:

- `[I]`, load `$0801`: bajty linii `0B 08 50 06 9E 32 30 35 31 00` — jedna linia BASIC nr 1616, zawierająca wyłącznie `SYS 2051` (`$0803`). Nie ma tu instrukcji `PRINT` ani tekstu intro w programie BASIC.
- `FLT-LOCOMOTION+2`, load `$0801`: `0B 08 C6 07 9E 32 30 35 39 00` — jedna linia nr 1990, wyłącznie `SYS 2059` (`$080B`), również bez `PRINT`.
- `LOCOMOTION IFFL!.PRG` ładuje się od `$1901`, zaczyna od `$7C $FE ...` i nie ma standardowego wrappera BASIC pod `$0801`. Ponieważ właściwy loader/stan poprzedzający `LOAD` tego pliku nie jest znany, nie da się z samego PRG ustalić, co BASIC lub loader pokazuje przed uruchomieniem.

Są za to teksty w **kodzie maszynowym**: w analizie intro gry występują napisy `KINGSOFT PRESENTS` i `A GAME BY`, rysowane przez rutyny gry; w modelu `[I]` pojawiają się też tekstopodobne `LOCOMOTION` oraz `..AND AGAIN THE GUYS IN IMAGE` w RAM ekranu. Dodatkowy cross-check w Google Drive potwierdził, że oba dosłowne hasła występują w automatycznie wygenerowanych Restore64 listingach `LOCOMOTION [I].asm` i `FLT-LOCOMOTION+2.asm`. To wzmacnia trop, że nie są specyficzne wyłącznie dla jednego z tych dwóch wariantów; listingi są jednak automatycznymi disassemblacjami, nie oryginalnym źródłem ani śladem pełnego bootu. Wyszukiwanie exact phrase nie zwróciło listinga `IFFL!`, ale przy spakowanym payloadzie nie jest to dowód braku tych ekranów. Napisy nie są liniami `PRINT` z BASIC-a i same bajty/model nie dowodzą, że dokładnie tak wyglądał ekran na prawdziwym C64. Najściślejszy wynik: w dostępnych samostartujących plikach nie znalazłem BASIC-owego intro tekstowego; trop „napisy na początku” lepiej opisywać jako intro rysowane maszynowo albo wyjście loadera przed `SYS`, nie jako potwierdzony program BASIC.

Dodatkowy pomiar w śladzie `capture_path()` od `$8000` zatrzymał model na `$9E9D` podczas pierwszej karty: `$D011=$3B` (bitmap mode), `$D016=$C8` (tryb hires, nie multicolor), `$D018=$18` (bitmapa `$2000`, screen matrix `$0400`). Bitmap RAM `$2000–$3F3F` zawiera wtedy 224 niezerowe bajty, a początek screen matrix pozostaje zerowy. To mocno rozróżnia ten tekst od BASIC-owego ekranu znakowego: w tej modelowej ścieżce napisy są bitmapą rysowaną przez kod gry. To nadal trace obrazu rozpakowanego i uproszczonego modelu, nie pełny boot ani potwierdzenie na oryginalnym C64.

## Porównanie z wariantem FairLight FLT

Osobny seeded start `asm/FLT-LOCOMOTION+2.PRG` od `$080B` doszedł do rozpoznanego entry `$0EC7` po 3 490 993 instrukcjach. W tym śladzie nie zarejestrowano zapisów do `$D020`, `$D418` ani Color RAM podczas depacku. Zarejestrowano 105 zapisów do widocznego zakresu screen RAM `$077F–$07E7` — ogon obszaru ekranu — w jednym krótkim przebiegu około 2 185 418–2 185 834 instrukcji. Mogło to dać chwilowy rząd zmieniających się znaków, ale nie ten sam jawny mechanizm kolorowania ramki, co `[I]`.

To również tylko uproszczony trace. Plik `LOCOMOTION IFFL!.PRG` pozostaje nieodtworzony: jego loader/depacker i ewentualny efekt ekranowy nie są tu ustalone. Nie przenosić wniosków z `[I]` lub FLT na wszystkie wydania LOCOMOTION.

## Powiązane artefakty

- `tools/c64_depacker_display_trace.py` — powtarzalny seeded trace efektów depackera `[I]`.
- `tools/C64_PRG_STARTUP_COMPARISON.md` — adresy wrappera/depackera, różnice PRG i granice uproszczonego startu.
- `tools/C64_RASTER_IRQ_ANALYSIS.md` — ograniczenia diagnostycznego modelu PAL/VIC/CPU.
