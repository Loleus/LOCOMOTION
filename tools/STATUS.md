# Status rekonstrukcji plansz (2026-12-04, sesja SHAPES)

## Gra: dane v10 (ostatni działający, SMOKE OK 108/108)
Semantyczne grafy (make_levels14) NIE są w grze — fragmentacja portów
(brakujące glify) psuje łączność → smoke 102/108 FAIL. Czekają na SHAPES.

## Co ustalone tej sesji (duży postęp w zrozumieniu!)
1. **Offset siatki**: wiersze OK (1+3*cy), kolumny — dwuznaczność 0/1/2;
   N/S zgodność portów 92.9% BOÇ pionowe runy są pełnowysokościowe
   (niezależne od offsetu Y); E/W pada z POWODU GLIFÓW, nie offsetu.
2. **ROOT CAUSE E/W 51%**: część glifów torów nie istnieje w level_state.bin
   (menu charset) → runy ucięte → porty zjednostronne. Bez PRAWDZIWEGO
   charsetu ekstrakcja portów nie będzie kompletna. KONIEC heurystyk.
3. **SHAPES1-6 = spakowane bitem (Huffman/arytmetyczny FLT-v2)**, load addr
   $3BA8, bez stuba — dekompresowane przez RESIDENT loader gry.
4. **Loader SHAPES**: $7890: SETNAM "SHAPES* MPIC" → JSR $CFA0 (KERNAL LOAD
   → $4000; SEI; JSR $B500 = depack IN-PLACE; params 64B z $CF5F/$CF1F →
   $B4C0-$B4FF przed wywołaniem).
5. **Dekoder $B500-$B680** (rozłożony):
   - czytnik bitów $B5CE: $FA=bit buffer, $FB=bit count, czyta Y bitów
     MSB-first do A/$10 (ASL $FA; ROL A; ROL $10; DEC $FB; DEY)
   - trampoliny JSR $B5CB/$B5CC/$B5CD = INY ×1/2/3 (czytaj Y+1/2/3 bitów!)
   - feed bajtu strumienia $B5E3-$B5FF: ($FF),Y → $FA, $FB=7; $FE/$FF =
     kursor strumienia, $F7/$F8 = koniec strumienia (CPX $F8/$F7)
   - klasyfikacja wartości: ADC/SBC stałych ($B540-$B5C0), tabele deltat
     $B665 (00 08 18 38 78 F8), $B672, masks $B680+
   - rekonstrukcja ptr: $B635 (wynik $48/$49 → $FE/$FF)
6. **BLOKER**: entry $B500-$B53F SKASOWANY w dumpach (unpacked_game.bin ma
   tam kopię tabeli $CF20-$CF5F; unpacked_full.bin ma ogon strumienia
   packera). Kod entry trzeba zrekonstruować z semantyki (init $FA/$FB/$FE/
   $FF/$F7/$F8, Y=0) LUB zdobyć dump z momentu PRZED pierwszym $CFA0.
   Plan: (a) emulacja bootu z pułapką na pierwszym JSR $CFA0 — dump $B500,
   (b) rekonstrukcja entry z param-blocka, (c) depack SHAPES1 → charset
   8×8 → walidacja: glify szyn symetryczne poziomo/pionowo.
7. Parametry 108 poziomów (ogonki blobów) — BEZ ZMIAN, czeka po SHAPES
   (depack SHAPES da też pewnie klucz do pozostałych zaszyfrowanych bloków).
8. SHAPES PRG load-addrs: SHAPES1-3 = $3BA8, SHAPES4-6 = $7460 (z packera;
   $CFA0 i tak ładuje na $4000 przez override X/Y). SHAPES4-6 NIE mogą
   ładować się na $7460 w gameplay (skasowałyby builder $7465+).
9. Entry $B500 nie istnieje w żadnym z dwóch dumpów (param-copy w game,
   śmieci w full) — realny C64 ma tam kod ładowany w fazie bootowania
   pomiedzy unpackem a pierwszym SHAPES-load. Drogi do zdobycia:
   (a) pełna emulacja bootu z dyskiem (VICE) + dump $B500 przed 1. $CFA0,
   (b) rekonstrukcja entry z semantyki: init $FA=0/$FB=0, stream $FE/$FF =
   $4000, koniec $F7/$F8 = $4000+size, Y=0, potem JSR $B542-loop,
   (c) szukanie kopi loadera w regionach $0E00-$0FFF unpacked_full.
   Po zdobyciu entry: depack w Pythonie (bit reader + klasyfikacja ADC/SBC
   juz rozlozone) → charset 8x8 → walidacja symetrii glifów szyn.
