# Pierwszy pociąg A1: czy zawsze B→A?

## Co sprawdzono w źródle

Ścieżka gry `$6800 → $6909` pobiera dwa bajty VIC i wykonuje pełną inicjalizację A1, m.in. `$69D8`, `$6A29`, `$7856`, `$7403`, `$7321`, `$6A76`. `$7321` numeruje stacje w kolejności skanowania planszy: A `(9,0)`, B `(2,4)`, C `(4,4)`. Te same pozycje i litery ma HD. `$6A76` losuje trzy liczniki, a `$6AB3` w kolejnych próbach zmniejsza liczniki i przesuwa cel przez `$71E0`. `$6AE5` bierze aktualny indeks celu przy materializacji. Nie znaleziono instrukcji, która po prostu nakazuje pierwsze B→A, ani zabezpieczenia wykluczającego pierwsze A→A/B→B/C→C.

Uwaga: test `c64_a1_trip_oracle.py`, wymieniany w starszych notatkach, **ręcznie tworzy** B→A (`$6C22=0`, X=1). Jest pomiarem tej wybranej trasy, nie dowodem, że oryginalny generator zawsze ją wybiera.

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

## Co wciąż może tłumaczyć obserwację B→A

Przed `$6800` ścieżka `$84AC` wywołuje `$8591`: czeka ona na stan przełączany w przerwaniu, następnie zeruje obraz i wykonuje pętlę opóźnienia. Ta synchronizacja może ograniczać realne fazy rastra przy starcie; nie wykazano jeszcze, jakie wartości faktycznie osiągają `$6802/$6809`. Odczyty rejestrów nie są jednoczesne. Test nie modeluje cykli VIC, IRQ, sprite DMA ani pełnej historii menu, ruchu i kolizji. Nie rozstrzyga więc, czy w danej konfiguracji oryginału pierwszy pociąg jest zawsze B→A z powodu deterministycznej fazy startowej. Wybór linii w HD jest jawnym przybliżeniem, nie dowiedzionym rozkładem C64.

Nie zmieniono mechaniki na wymuszone B→A ani nie dodano blokady A→A, gdyż żadnego z tych warunków nie dowiedziono w źródle. Obserwacja użytkownika powtarzających się A→A w faktycznej sesji HD pozostaje do wyjaśnienia; przegląd powyższych kontrolowanych stanów jej nie potwierdza ani nie unieważnia.
