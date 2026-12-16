# Pierwszy pociąg A1: czy zawsze B→A?

## Co sprawdzono w źródle

Ścieżka gry `$6800 → $6909` pobiera dwa bajty VIC i wykonuje pełną inicjalizację A1, m.in. `$69D8`, `$6A29`, `$7856`, `$7403`, `$7321`, `$6A76`. `$7321` numeruje stacje w kolejności skanowania planszy: A `(9,0)`, B `(2,4)`, C `(4,4)`. Te same pozycje i litery ma HD. `$6A76` losuje trzy liczniki, a `$6AB3` w kolejnych próbach zmniejsza liczniki i przesuwa cel przez `$71E0`. `$6AE5` bierze aktualny indeks celu przy materializacji. Nie znaleziono instrukcji, która po prostu nakazuje pierwsze B→A, ani zabezpieczenia wykluczającego pierwsze A→A/B→B/C→C.

Uwaga: test `c64_a1_trip_oracle.py`, wymieniany w starszych notatkach, **ręcznie tworzy** B→A (`$6C22=0`, X=1). Jest pomiarem tej wybranej trasy, nie dowodem, że oryginalny generator zawsze ją wybiera.

## Kolejność i częstotliwość w oryginale

`$6DC0` to obsługa przerwania (kończy się `RTI`), nie pętla główna. W każdej klatce wywołuje `$6BAF` (materializacja), a co `$6C17` klatek (`$6E05–$6E0C`) także `$6AB3` (planista), `$750E` (ruch), `$70CF` (kolizje), `$7053` (awarie), `$7002` (zegar) i `$6BA0` (odliczanie ostrzeżenia). Sam `$6AB3` wykonuje jedno „ciało” planisty co `$3D+1` wywołań, a w nim przesuwa cel przez `$71E0`. Dla A1: `$3D=4`, `$6C17=2`, więc cel przesuwa się co 10 klatek, a pierwszy pociag wychodzi ze stacji z najmniejszym licznikiem (przy remisie o najwyższym indeksie). Szczegóły: `tools/C64_STARTUP_ORDER.md`.

Prawdziwa obsługa `$6DC0` uruchamiana po inicjalizacji daje te same liczniki, klatki i trasy co uproszczony oracle, więc oba narzędzia opisują ten sam oryginał.

## Kontrolowane wejścia, oryginalne instrukcje

`npx tsx tools/c64-a1-first-route-audit-test.ts` (z katalogu `game`) wykonuje pełne `$6909` i oryginalne procedury planisty/materializacji dla 312 par bajtów, odpowiadających liniom PAL 0–311, jeśli oba odczyty przypadają w tej samej linii. Porównuje je z produkcyjnym wyborem linii HD, w tym pozycję i literę stacji, literę celu i czas po pominięciu bezczynnych prób. Wynik:

| Pierwsza trasa | Liczba kontrolowanych par |
|---|---:|
| A→A | 33 |
| A→B | 28 |
| A→C | 29 |
| B→A | 41 |
| B→B | 36 |
| B→C | 39 |
| C→A | 31 |
| C→B | 43 |
| C→C | 32 |

Wszystkie 312 kontrolowanych wyników HD zgodziło się z oryginalnymi procedurami. Przykłady: przy `$D012=9, $D011=0` pierwszy jest B→A, a przy `$D012=5, $D011=0` B→B. To są kontrolowane wartości wejściowe, **nie dowód**, że obie występują podczas prawdziwego uruchomienia konkretnego wydania C64. W tej sztucznej próbce 101/312 pierwszych tras jest do własnej stacji; to nie uzasadnia twierdzenia, że tak powinno być zawsze, ani że rozkład prawdziwych uruchomień jest taki sam.

## Rozkład produkcyjny HD identyczny jak w źródle

`npx tsx tools/c64-production-startup-test.ts` uruchamia produkcyjny start A1 dla wszystkich 256 nasion entropii (ziarno produkcyjne to `linia PAL & 255`) i porównuje rozkład pierwszych tras z rozkładem 256 kontrolowanych faz źródła:

| Pierwsza trasa | Oryginał | HD (produkcja) |
|---|---:|---:|
| A→A | 24 | 24 |
| A→B | 25 | 25 |
| A→C | 27 | 27 |
| B→A | 34 | 34 |
| B→B | 30 | 30 |
| B→C | 29 | 29 |
| C→A | 26 | 26 |
| C→B | 35 | 35 |
| C→C | 26 | 26 |

Rozkłady są identyczne ziarno po ziarnie, więc HD nie ma własnego „klastra” pierwszej trasy: klaster B→A z kilku obserwacji to statystyka małej próby, a nie cecha silnika. Test wymaga wystąpienia wszystkich dziewięciu tras, w tym A→A, której nie wolno blokować.

## Co wciąż może tłumaczyć obserwację B→A

Przed `$6800` ścieżka `$84AC` wywołuje `$8591`: czeka ona na stan przełączany w przerwaniu, następnie zeruje obraz i wykonuje pętlę opóźnienia. Ta synchronizacja może ograniczać realne fazy rastra przy starcie; nie wykazano jeszcze, jakie wartości faktycznie osiągają `$6802/$6809`. Odczyty rejestrów nie są jednoczesne. Test nie modeluje cykli VIC, IRQ, sprite DMA ani pełnej historii menu, ruchu i kolizji. Nie rozstrzyga więc, czy w danej konfiguracji oryginału pierwszy pociąg jest zawsze B→A z powodu deterministycznej fazy startowej. Wybór linii w HD jest jawnym przybliżeniem, nie dowiedzionym rozkładem C64.

Nie zmieniono mechaniki na wymuszone B→A ani nie dodano blokady A→A, gdyż żadnego z tych warunków nie dowiedziono w źródle. Obserwacja użytkownika powtarzających się A→A w faktycznej sesji HD pozostaje do wyjaśnienia; przegląd powyższych kontrolowanych stanów jej nie potwierdza ani nie unieważnia.
