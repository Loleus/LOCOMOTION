# Oryginalne obrazy C64 z intra — audyt danych binarnych

> **Zakres wariantu:** karty, `$9F88` i `$D000/$D800` opisane niżej pochodzą z `tools/unpacked_game.bin`, czyli post-depack snapshotu FairLight FLT wygenerowanego przez `tools/unpack_space.py`. Nie są jeszcze potwierdzone w pełnym starcie `[I]`; analogiczne adresy z obrazu rozpakowanego nie dowodzą ich wykonania w tym PRG.

## Potwierdzony łańcuch danych

Program zawiera dwa tekstowe intro-kadry, po których następują **dwa** obrazy bitmapowe, a nie jeden asset wycięty ze zrzutu:

- `game/public/gfx/c64/intro/intro-text-01-mask.png` — „KINGSOFT PRESENTS”, z tekstu `$88BC`.
- `game/public/gfx/c64/intro/intro-text-02-mask.png` — „A GAME BY”, z tekstu `$88CE`.

Oba tekstowe kadry zostały przechwycone po wykonaniu oryginalnego `$8867/$9699` od `$8000`, w punktach pauzy `$9EA0`. Pierwszą pauzę pomijamy wyłącznie po to, by dojść do drugiego kadru; nie zmieniamy danych rysowania. PNG pokazują czarno-białą maskę bajtów bitmapy `$2000-$3F3F`, nie deklarują source'owej palety VIC.
- `game/public/gfx/c64/intro/intro-logo-source-candidate.png` — pierwsze 8000 bajtów bitmapy z RLE rozpoczynającego się pod `$D000`. Ślad wykonania od `$8000` potwierdza, że źródłowe bajty `$D000-$D7DB` nie zmieniają się przed dekodowaniem; start nie jest w tym śladzie przesunięty, a prefix wyjścia z `$9F88` jest bajtowo zgodny z dekoderem eksportera. **To nie czyni obrazu wiarygodną planszą PRESTIGE.** Prawdziwe źródło błędnego podglądu to dwie zmienione komórki w późniejszym snapshotcie, nie przesunięcie ekstraktora. `tools/c64_flt_prestige_source_compare.py` odtwarza ścieżkę FLT od `$080B`, naciska SPACE przy `$0FE0`, a po 8 000 000 instrukcji porównuje `$D000-$D7FF` z `unpacked_game.bin`: tylko `$D123/$D124` różnią się. Stan załadowany ma `$06 $80`; późniejszy snapshot ma `$FF $FF`. Te bajty określają licznik i wartość runu. Z `$FF/$FF` powstaje dodatkowe 249 bajtów `$FF`; run końcowy przekracza `$3F40` o 180 bajtów, a dekoder porównuje adres z limitem dopiero po całym runie. Po przywróceniu loaderowego `$06/$80` strumień daje dokładnie 8000 bajtów, kończy się na `$D7DF`, a oryginalny `$9F88` wraca. Ślad od `$8000` dochodzi wtedy do `$9EA8`, kopiuje screen/color pages i ustawia `$D016=$D8`. Eksporter naprawia wyłącznie te dwa bajty na kopii wejścia; nie zmienia `unpacked_game.bin` ani nie przesuwa strumienia. `python3 tools/c64_intro_rle_bounds_audit.py` sprawdza zarówno awarię późniejszego snapshotu, jak i udany loaded-state dekoder. To potwierdzenie dla zrekonstruowanej ścieżki FLT, nie dla PRG `[I]` ani pełnego C64 bootu.
- `game/public/gfx/c64/intro/intro-final-screen-source-candidate.png` — końcowa bitmapa intra. RLE spod `$D800` kończy się na `$EBAF`; kod `$9E59-$9E67` wybiera to źródło, dekompresuje do `$2000` i wywołuje `$9EDE`, która kopiuje screen RAM `$F800-$FBFF` oraz Color RAM `$FC00-$FFFF`.

Obie plansze mają 320×200 pikseli. `$D018=$18` wskazuje bitmapę pod `$2000` i screen RAM pod `$0400`. Eksporter wylicza piksele z bezpośrednich bajtów RLE i odpowiednich tabel ekranowych/kolorów; **nie używa zrzutów ekranu jako źródła**. `$D021` jest zerowane przez `$85BD`. Osobne strony Color RAM silnie wskazują na multicolor bitmap; dokładny początkowy stan `$D016` z loadera nadal wymaga potwierdzenia, więc nazwy obrazów zachowują `candidate`.

`game/public/gfx/c64/title-card-wordmark-source.png` to dodatkowy crop wordmarka z drugiej planszy. Nie zastępuje `menu-title-logo.png`: tamten plik pozostaje cropem zrzutu menu i może przedstawiać inną kompozycję.

## Zewnętrzny obraz CSDB i zakres dopasowania

Załączony GIF CSDB Locomotion +2 [german] (ID 169773) ma 4 klatki. Klatka 3 przedstawia planszę logo LOCOMOTION, podpis André Withrich, 1992 oraz tło drogi/budynków/aut. W repozytorium istnieje osobna końcowa bitmapowa kandydatka FLT z RLE `$D800` (`game/public/gfx/c64/intro/intro-final-screen-source-candidate.png`) o tej samej ogólnej kompozycji, ale nie jest ona pikselowo identyczna z wyciętym centrum klatki GIF-u; paleta i/lub sposób capture różnią się, więc traktuję ją jako zgodność wizualnego motywu, nie dowód identyczności. Wcześniejsze wyniki image-search pokazywały inne grafiki i nie są referencją do GIF-u.

Nie mapować czterech klatek GIF-u 1:1 na cztery statycznie odtworzone karty `$9E0D`: te są dwoma tekstowymi i dwoma bitmapowymi etapami w post-depack snapshotcie, a GIF to zewnętrzna sekwencja screenshotów całego wydania. Dokładny timing i kompletność runtime pozostają otwarte.

## Główna plansza gry

Źródłowy obraz planszy A1 już istnieje jako `game/public/gfx/c64/boards/board_A1.png`. Pochodzi z ekstrakcji oryginalnego wykonania 6502, a `npm run test:c64:graphics` sprawdza źródłowe piksele wszystkich 36 plansz. Asset zachowuje pełne 320×200: aktywny obraz 312×192 oraz czarne pasy po prawej i na dole; nie jest to ekran menu ani obraz intra.

## Dynamiczna weryfikacja stron ekranu i Color RAM

`python3 tools/c64_intro_frame_page_audit.py` wykonuje oryginalne helpery `$9EA8` i `$9EDE` na diagnostycznym CPU, mierząc rzeczywiste odczyty i zapisy. Pierwszy czyta dokładnie 1 024 bajty z `$F000-$F3FF` i 1 024 z `$F400-$F7FF`; drugi analogicznie z `$F800-$FBFF` i `$FC00-$FFFF`. Każdy helper zapisuje 1 024 bajty do `$0400-$07FF` oraz 1 024 do modelowanego Color RAM `$D800-$DBFF`. Wynik screen RAM jest bajtowo równy źródłu, a Color RAM odpowiada dolnym 4 bitom bajtów źródłowych (zgodnie z 4-bitowym VIC Color RAM). To dowodzi, że te strony są aktywnymi wejściami helperów kopiujących, a nie tylko nieużywanymi podobnymi buforami.

To są izolowane wywołania procedur z kontrolowanym powrotem RTS — **nie** dowód osiągnięcia ich w autentycznym intra. Diagnostyczny przebieg od `$8000` nie dochodzi do `$9EA8/$9EDE`: wpada wcześniej w rozbieżność RLE `$D000`. Nowszy trace oryginalnego PRG od SYS (`tools/c64_prg_boot_irq_trace.py`) dochodzi do pierwszej ścieżki IRQ `$0C63`, ale w 4 mln instrukcji nie czyta tych stron jako RAM i nie dociera do helperów kopiowania; pełny KERNAL/loader nadal nie jest odtworzony. Nie wykazano, by `$F000-$FFFF` było konsumowane przez IRQ. Nie wyciągać wniosku o pełnym boot/renderze z tych probe'ów.

## Odtwarzanie i weryfikacja

```sh
python3 tools/export_c64_title_card_wordmark.py
python3 tools/export_c64_title_card_wordmark.py --check
# równoważnie z game/:
npm run test:c64:title-card-logo
npm run test:c64:graphics
```

Dane źródłowe i mapowanie stron zapisuje `game/src/data/c64TitleCardSource.json`. Paleta RGB jest wspólnym profilem ekstraktora C64 w repozytorium, a nie pomiarem analogowych napięć PAL.

## Otwarte

Nie odzyskano jeszcze loadera z jego pierwotnym zerowym RAM-em, aby potwierdzić dokładne przełączenia `$D016` i czas wyświetlenia obu obrazów. Nie podmieniono istniejącego logo menu ani nie zmieniono położenia cyfr stacji czy oznaczeń pociągów. Zgłoszone artefakty pociągów, plansz i zwrotnic nadal mają nieustaloną przyczynę.
