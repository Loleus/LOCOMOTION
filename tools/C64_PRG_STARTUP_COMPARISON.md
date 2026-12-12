# LOCOMOTION: porównanie startu dwóch PRG

Zakres: `prg/LOCOMOTION   [I].PRG` oraz `prg/LOCOMOTION IFFL!.PRG`. Oddzielam fakty wynikające z nagłówków/bajtów od wniosków, których nie potwierdza pełne uruchomienie C64. Nie zmieniano gry ani grafiki.

## Ustalenia potwierdzone bajtami

### `LOCOMOTION   [I].PRG`

- Plik ma 38 464 B, nagłówek PRG wskazuje `$0801`; bajty od `$0801` zawierają linię BASIC z tokenem `SYS 2051`, czyli wejście `$0803`.
- Początek pod `$0803` to `50 06` (`BVC`), kierujący do `$080B` przy oczekiwanym stanie V=0. Kod pod `$080B` jest wrapperem, a nie początkiem właściwej gry.
- Wrapper ustawia port pamięci, kopiuje 28 bajtów z `$9D1D..$9D38` do pól zerowej strony i 256 B z `$9D3F..$9E3E` do `$06E8..$07E7`, po czym skacze pod `$0707`.
- Wskaźniki umieszczone w danych wrappera: `$9D1F..$9D20 = D6 9C`, więc źródło depackera zaczyna się od `$9CD6`; `$9D21..$9D22 = B2 E0`, więc wskaźnik wyjścia zaczyna od `$E0B2`.
- Kod relokowany do `$0707` jest depackerem, a nie brakującym zewnętrznym loaderem. `$07BB` pobiera bity z bufora, a `$07CD` uzupełnia go przez odczyt pośredni `(FC),Y`; wskaźnik źródła jest zmniejszany. Główna ścieżka zapisuje przez `(FE),Y`, zmniejsza wskaźnik wyjścia i kończy, gdy wskaźnik źródła osiąga `$07E8`. Wskazuje to na odczyt i zapis wstecz. Depacker zawiera też rzeczywiste zapisy/zmiany portu wokół `$D020`, `$D418`, `$0400`, `$D800` — mogą dawać efekty podczas rozpakowywania, ale same nie dowodzą cracktro.
- Po warunku końcowym kod pod `$06F5..$0704` przełącza `$01`, wykonuje `CLI` i skacze pod `$080B`. To jest statycznie potwierdzone przekazanie sterowania po depacku; zawartość pod `$080B` została nadpisana/uzupełniona w czasie rozpakowywania.
- W obrazie są jawne bajty tekstowe: `LOCOMOTION IFFL!` (okolice `$3D7B`), `C) 1992` (okolice `$3FDF`) oraz kredyt `... BY M.R... OF PESC...ARA HACK...ING SERV...ICE (PHS...)/ITALY!` (okolice `$4035`). To potwierdza etykietę/kredyt zapisane w PRG. Nie ustala samo w sobie, czy i kiedy tekst jest widoczny.

### `LOCOMOTION IFFL!.PRG`

- Plik ma 30 314 B i nagłówek PRG `$1901`; nie zawiera początku BASIC/SYS pod `$0801`, bo jego załadowany zakres zaczyna się pod `$1901`.
- Pierwsze bajty pod `$1901` to `7C FE D0 90 1A 1A 1A ...`; nie odpowiadają wrapperowi `$0801` z `[I]`. Bez ustalonego punktu wejścia i wcześniejszego stanu pamięci nie należy traktować ich jako samodzielnego startu 6510.
- W zwykłym przeszukaniu tekstów ASCII nie znaleziono tu odpowiednika jawnego kredytu PHS ani oznaczenia `LOCOMOTION IFFL!`. To wynik wyszukiwania tekstu, nie dowód nieobecności kodu/tekstu zakodowanego lub rozpakowywanego.
- Surowe payloady obu PRG nie mają wspólnego ciągłego bloku 16 bajtów lub dłuższego w porównaniu bajtowym. Kompresja, przesunięcia i różne pakery ograniczają znaczenie tego wyniku: nie dowodzi on, że programy nie mają wspólnego kodu po rozpakowaniu.

## Osobno: pliki HIGH-SCORE

- W `prg/` istnieje 12 plików `HIGH-SCORE GAMEA`–`GAMEL`; każdy ma 256 B, load `$1378`, a wszystkie 12 są bajtowo identyczne (ten sam SHA-256: `51549b1cf278…`). Nie pokazują więc 12 różnych, per-grupowych wariantów kodu/trenera.
- Dla rozróżnienia, eksporty w `asm/` mają load `$8B56` i 12 plików: A ma 251 B, B 153 B, C–L po 153 B; występują tam trzy różne obrazy bajtowe. To odrębny zestaw od identycznych plików w `prg/` i nie należy mieszać ich nagłówków ani długości.
- Same nagłówki i zróżnicowanie danych nie wystarczają do przypisania tych plików do trainera. Ich funkcję jako rekordów high-score potwierdza istniejąca analiza kodu gry, ale w tej rundzie nie wyprowadzano z nich nowej ścieżki uruchomienia.

## Wynik śladu uproszczonego modelu

`tools/c64_prg_boot_irq_trace.py` odtwarza dla `[I]` początek `$0803 → $0707 → $080B` i rasterową ścieżkę kodu. Jest to model RAM/ROM/I/O i IRQ, nie pełny BASIC/KERNAL/dysk/stan startowy C64. Przy limicie 5 mln instrukcji zatrzymuje się w okolicy `$0C8B`, bez ukończonego RTI; widoczne w jego RAM ekranu napisy oraz liczniki zapisów VIC są wyłącznie wynikami tego modelu. Nie traktować ich jako potwierdzenia autentycznego cracktro, trainera ani pełnego handoffu do gry.

## Wniosek i granice

Potwierdzone: `[I]` ma wrapper `SYS 2051`, relokowany wsteczny depacker z osadzonymi wskaźnikami i kredyt PHS, a po depacku przekazuje sterowanie pod `$080B`. Potwierdzone też, że `IFFL!.PRG` ma inny adres ładowania i nie ujawnia porównywalnego autonomicznego punktu wejścia w swoim nagłówku.

Niepotwierdzone: co dokładnie wykonuje kompletna ścieżka po `$080B` w obu wydaniach, czy tekst kredytowy jest wyświetlany jako cracktro, czy występuje trainer/cheat oraz czy różnice wynikają z konkretnego crackera. Do tych wniosków potrzebne jest ustalenie loadera i wejścia `IFFL!` oraz wiarygodne wykonanie obu pełnych obrazów. Nie wyciągać wniosków o zawartości produktu ani jej nie zmieniać na podstawie obecnego podglądu/modelu.
