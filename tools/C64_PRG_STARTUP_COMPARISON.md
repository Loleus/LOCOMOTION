# LOCOMOTION: porównanie startu dwóch PRG

Zakres: `prg/LOCOMOTION   [I].PRG` oraz `prg/LOCOMOTION IFFL!.PRG`, z porównaniem do znanego wariantu FairLight FLT. Oddzielam fakty wynikające z nagłówków/bajtów/listingów od wniosków, których nie potwierdza pełne uruchomienie C64. Nie zmieniano gry ani grafiki.

## Mapowanie katalogów i obrazu FairLight FLT

- Nazwa podanego obrazu CSDB `Locomotion-plus2-FLT.d64` odpowiada nazwą głównemu plikowi `asm/FLT-LOCOMOTION+2.PRG` (30 929 B). Obok niego w `asm/` są `LOCOMOTION DATAA–DATAL.PRG`, `SHAPES1–6 MPIC.PRG` i pliki high-score; to najlepsze dopasowanie zawartości katalogu do obrazu FLT. Sam plik `.d64` nie znajduje się w checkout ani w wynikach wyszukiwania Drive, więc nie potwierdziłem jego katalogu sektor po sektorze.
- `prg/` zawiera inne duże programy: `LOCOMOTION   [I].PRG` (38 464 B) i `LOCOMOTION IFFL!.PRG` (30 314 B). Na Drive są osobne listingi Restore64 `.asm` dla `FLT-LOCOMOTION+2`, `[I]` i `IFFL!`; to listingi, nie oryginalne źródła ani obrazy dysków.
- Listing Restore64 dla `FLT-LOCOMOTION+2.PRG` wyraźnie mówi, że PRG było spakowane i zostało rozpakowane emulacją: plik na dysku ładuje się od `$0801`, BASIC wykonuje `SYS 2059` do `$080B` (packer/depacker entry), a po depacku rozpoznany obraz zajmuje `$077F–$D8AB` z entry gry `$0EC7`. Niezależny lokalny ślad `tools/emu6502.py`, startowany z `$080B`, dotarł do `$0EC7` po 3 490 994 instrukcjach; bajty pod tym adresem zgadzają się z listingiem. Prosty model po wejściu kontynuuje do pętli intro, ale nie jest pełnym C64/KERNAL i nie potwierdza całego bootu. Lokalny nagłówek `$0801` nie jest więc adresem wejścia właściwej gry. To potwierdza taki model dla FLT, ale nie dowodzi, że `IFFL!` używa tego samego depackera.

## Ustalenia potwierdzone bajtami

### `LOCOMOTION   [I].PRG`

- Plik ma 38 464 B, nagłówek PRG wskazuje `$0801`; bajty od `$0801` zawierają linię BASIC z tokenem `SYS 2051`, czyli wejście `$0803`.
- Początek pod `$0803` to `50 06` (`BVC`), kierujący do `$080B` przy oczekiwanym stanie V=0. Kod pod `$080B` jest wrapperem, a nie początkiem właściwej gry.
- Wrapper ustawia port pamięci, kopiuje 28 bajtów z `$9D1D..$9D38` do pól zerowej strony i 256 B z `$9D3F..$9E3E` do `$06E8..$07E7`, po czym skacze pod `$0707`.
- Wskaźniki umieszczone w danych wrappera: `$9D1F..$9D20 = D6 9C`, więc źródło depackera zaczyna się od `$9CD6`; `$9D21..$9D22 = B2 E0`, więc wskaźnik wyjścia zaczyna od `$E0B2`.
- Kod relokowany do `$0707` jest depackerem, a nie brakującym zewnętrznym loaderem. `$07BB` pobiera bity z bufora, a `$07CD` uzupełnia go przez odczyt pośredni `(FC),Y`; wskaźnik źródła jest zmniejszany. Główna ścieżka zapisuje przez `(FE),Y`, zmniejsza wskaźnik wyjścia i kończy, gdy wskaźnik źródła osiąga `$07E8`. Wskazuje to na odczyt i zapis wstecz. Podczas czytania strumienia kod przełącza `$01`, wykonuje `INC $D020`, `INC $D418`, `INC $0400,X` i `INC $D800,X`, po czym przywraca mapę pamięci. Seeded trace do handoffu `$080B` widzi 38 126 operacji każdego z tych typów; znaki i Color RAM są inkrementowane w 256 komórkach. To silny dowód zamierzonego efektu wizualno-dźwiękowego depackera `[I]`, ale nie rasterowej synchronizacji ani konkretnego obrazu na ekranie. Szczegóły: `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md` i `tools/c64_depacker_display_trace.py`.
- Po warunku końcowym kod pod `$06F5..$0704` przełącza `$01`, wykonuje `CLI` i skacze pod `$080B`. To jest statycznie potwierdzone przekazanie sterowania po depacku; zawartość pod `$080B` została nadpisana/uzupełniona w czasie rozpakowywania.
- W obrazie są jawne bajty tekstowe: `LOCOMOTION IFFL!` (okolice `$3D7B`), `C) 1992` (okolice `$3FDF`) oraz kredyt `... BY M.R... OF PESC...ARA HACK...ING SERV...ICE (PHS...)/ITALY!` (okolice `$4035`). To potwierdza etykietę/kredyt zapisane w PRG. Nie ustala samo w sobie, czy i kiedy tekst jest widoczny.

### `LOCOMOTION IFFL!.PRG`

- Plik ma 30 314 B i nagłówek PRG `$1901`; nie zawiera początku BASIC/SYS pod `$0801`, bo jego załadowany zakres zaczyna się pod `$1901`.
- W repozytorium nie znaleziono obrazu/nośnika C64 z rozszerzeniem (`.d64`, `.g64`, `.t64`, `.tap`, `.crt`, `.nib`); bez takiego artefaktu nie da się tu odtworzyć kolejności `LOAD`/`SYS` ani poprzedzającego stanu loadera.
- `$1901` to adres ładowania PRG, nie dowód adresu `SYS` ani wymóg, by pierwszy bajt był kodem. Może to być docelowe, oryginalne miejsce załadowania spakowanego strumienia; z samego nagłówka nie wynika, gdzie i kiedy działa depacker.
- Badanie payloadu jest zgodne z hipotezą danych spakowanych/zakodowanych: w oknach 1 KiB od `$3101` wzwyż entropia bajtów wynosi przeważnie 7,3–7,7 bitu. Sekwencja `$7C $FE` występuje 13 razy tylko w tym PRG; pozycje `$1901`, `$1AFD`, `$1BFB`, `$1DF7`…`$2DD7` wykazują wczesną regularność odstępów 254/508 B, a pozostałe trafienia leżą w obszarach sklasyfikowanych przez listing jako dane. Może to wskazywać na strukturę bloków/ramek, ale nie potwierdza jej semantyki ani depackera. Najdłuższy wspólny fragment z `tools/unpacked_game.bin` ma 224 B, ale to 223 zera i końcowe `$F5`; najdłuższy wspólny ciąg złożony wyłącznie z niezerowych bajtów ma 8 B. To wspiera „nie jest to zwykła kopia obrazu”, lecz nie identyfikuje formatu ani samego depackera.
- Dodatkowy trop: dostępny w Drive listing Restore64 dla tego pliku podpisuje `$1901` jako nominalny entry point i klasyfikuje tylko 178 B jako kod wobec 30 134 B danych. To automatyczny listing zewnętrznego narzędzia, nie wykonanie z prawdziwym stanem loadera.
- Własna kontrola pierwszych bajtów wyjaśnia, czemu wpis `$1901` nie wystarcza do odtworzenia startu: `$1901` zaczyna się od nieoficjalnego `NOP abs,X` na NMOS 6510 (`$7C $FE $D0`), a `$1904` to `BCC $1920`. Gdy C=0, cel `$1920` zawiera `$00` (`BRK`); przy C=1 ścieżka przechodzi przez NOP-y i wpada w kolejne bajty, których funkcji nie ustalono. Nie znamy inicjalnego C, wektora BRK ani setupu loadera. Listing wskazuje więc kandydata na entry, ale autentyczna ścieżka uruchomienia pozostaje niepotwierdzona.
- W zwykłym przeszukaniu tekstów ASCII nie znaleziono tu odpowiednika jawnego kredytu PHS ani oznaczenia `LOCOMOTION IFFL!`. To wynik wyszukiwania tekstu, nie dowód nieobecności kodu/tekstu zakodowanego lub rozpakowywanego.
- Surowe payloady obu PRG nie mają wspólnego ciągłego bloku 16 bajtów lub dłuższego w porównaniu bajtowym. Kompresja, przesunięcia i różne pakery ograniczają znaczenie tego wyniku: nie dowodzi on, że programy nie mają wspólnego kodu po rozpakowaniu.

## Osobno: pliki HIGH-SCORE

- W `prg/` istnieje 12 plików `HIGH-SCORE GAMEA`–`GAMEL`; każdy ma 256 B, load `$1378`, a wszystkie 12 są bajtowo identyczne (ten sam SHA-256: `51549b1cf278…`). Nie pokazują więc 12 różnych, per-grupowych wariantów kodu/trenera.
- Dla rozróżnienia, eksporty w `asm/` mają load `$8B56` i 12 plików: A ma 251 B, B 153 B, C–L po 153 B; występują tam trzy różne obrazy bajtowe. To odrębny zestaw od identycznych plików w `prg/` i nie należy mieszać ich nagłówków ani długości.
- Same nagłówki i zróżnicowanie danych nie wystarczają do przypisania tych plików do trainera. Ich funkcję jako rekordów high-score potwierdza istniejąca analiza kodu gry, ale w tej rundzie nie wyprowadzano z nich nowej ścieżki uruchomienia.

## Wynik śladu uproszczonego modelu

`tools/c64_prg_boot_irq_trace.py` odtwarza dla `[I]` początek `$0803 → $0707 → $080B` i rasterową ścieżkę kodu. Jest to model RAM/ROM/I/O i IRQ, nie pełny BASIC/KERNAL/dysk/stan startowy C64. Przy limicie 5 mln instrukcji zatrzymuje się w okolicy `$0C8B`, bez ukończonego RTI; jego RAM ekranu zawiera wówczas tekstopodobne `LOCOMOTION` oraz `..AND AGAIN THE GUYS IN IMAGE`. To tylko wynik modelu, nie potwierdzenie ekranu na C64 ani przejścia do pierwszego poziomu. Analiza rozdziela dwa możliwe intro-podobne etapy, ale nie dowodzi dwóch osobnych cracktro-screenów: `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md`.

## Wniosek i granice

Potwierdzone: `[I]` ma wrapper `SYS 2051`, relokowany wsteczny depacker z osadzonymi wskaźnikami i kredyt PHS, a po depacku przekazuje sterowanie pod `$080B`. Nazwa katalogu `asm/` odpowiada FairLight FLT: jego główny PRG ma bootstrap `SYS 2059` → `$080B`, a listing po depacku wskazuje entry gry `$0EC7` w obrazie `$077F–$D8AB`. `IFFL!.PRG` pozostaje odrębnym przypadkiem: `$1901` to adres ładowania, a autonomiczny entry ani depacker nie zostały potwierdzone.

Niepotwierdzone: co dokładnie wykonuje kompletna ścieżka po `$080B` w obu wydaniach, czy tekst kredytowy jest wyświetlany jako cracktro, czy występuje trainer/cheat oraz czy różnice wynikają z konkretnego crackera. Do tych wniosków potrzebne jest ustalenie loadera i wejścia `IFFL!` oraz wiarygodne wykonanie obu pełnych obrazów. Nie wyciągać wniosków o zawartości produktu ani jej nie zmieniać na podstawie obecnego podglądu/modelu.
