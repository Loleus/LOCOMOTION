# Pierwsze pociągi: kontrola źródła i ograniczenia

## Co faktycznie robi kod

- `$6802–$680C` pobiera `$D012` do `$58` i `$5A`, a `$D011` do `$5B`. `$69D8` ustawia starszy bajt wskaźnika na `$68`. `$6A76` inicjuje liczniki stacji wywołując `$71F1` w kolejności malejących indeksów.
- `$6AB3` przegląda liczniki i rezerwacje; `$71E0` przesuwa indeks celu. Nie ma tam udowodnionego sprawdzenia, które wyklucza cel równy stacji startowej. Przy narodzinach silnik HD przypisuje zarówno `dest`, jak i widoczną literę z `stations[dest]`; tabliczka stacji używa jej własnej litery. To nie jest zamiana litery celu na literę startu w rendererze.
- Każdy restart w `App.tsx` tworzy nowy `Engine`; normalne źródło seed to `Math.random`, a nie stała wartość. Rozkład tego API nie jest tu gwarancją dla konkretnej sesji przeglądarki.
- HD skraca tylko bezczynne próby planisty, zachowując liczniki i fazę celu; test `c64-first-trains-snapshot-test.ts` porównuje pierwsze trzy narodziny ze źródłem po odjęciu pominiętego czasu. Nie dowodzi to zgodności pełnej gry z ruchem, kolizjami i sprzętem.

## Ważne odkrycie dotyczące seeda

Dotychczasowa tablica startowa używa stałego `$D011=$1B`. To kontrolowane założenie testu, a nie ustalony stan oryginału. W ścieżkach startu `$8267`, `$83E3` oraz `$8490` wywoływane jest `$8591`, które zeruje `$8626` i zapisuje zero do `$D011`; obsługa przerwania `$8628` również zapisuje do `$D011` wartość `$8626`. Następnie następuje wywołanie `$6800`, a dopiero wewnątrz niego, **po** odczycie seeda, `$6836` zapisuje `$3B` do `$D011`. Bit 7 odczytywanego `$D011` odzwierciedla dziewiąty bit aktualnej linii rastra, a nie po prostu ostatnią zapisaną wartość. Zatem `$1B` nie jest uzasadnionym założeniem dla tych ścieżek. Nadal należy sprawdzić kompletny kontekst przerwań i rozkład rastra oraz zapisane w RAM wartości przy odczycie — nie wystarcza mechanicznie podmienić stałą i uznać zgodność za osiągniętą.

## Porównanie kontrolowane, nie statystyka rzeczywistych sesji

`python3 tools/c64_first_trains_oracle.py --seeds 256 --control 0x1b` (domyślna produkcyjna wartość w dotychczasowej tablicy) oraz `--control 0x00` wykonują oryginalne instrukcje dla 256 wartości dolnego bajtu, przy statycznym zrzucie pamięci. Brak ruchu, zwolnień slotów, kolizji, fazy IRQ i modelu rastra. Pary oznaczają, że *każdy z pierwszych dwóch* pociągów ma cel równy własnej stacji:

| poziom | kontrola $D011 | pierwszy | pierwsze dwa | pierwsze trzy |
|---|---:|---:|---:|---:|
| A1 | $1B | 70/256 | 18/256 | 3/256 |
| A2 | $1B | 62/256 | 16/256 | 5/256 |
| A1 | $00 | 80/256 | 33/256 | 4/256 |
| A2 | $00 | 77/256 | 10/256 | 0/256 |

Nie są to prawdopodobieństwa prawdziwego C64: nie znamy rozkładu rastra ani żywej zawartości pamięci. Zaobserwowane przez gracza 9/10 nie wynika z tej kontrolowanej próbki, ale nie można na jej podstawie wykluczyć problemu w rzeczywistej sesji lub jej kontekstu. Nie dodano wymyślonej blokady A→A ani nie zmieniono produkcyjnego seeda bez weryfikacji pozostałych zależności.

## Dalsza praca

Prześledzić pełną inicjalizację i seedy `$D011`/`$D012`, w tym wpływ 9. bitu rastra i modyfikacji obszaru czytanego przez `$71F1`, następnie opracować bezemulacyjny model i porównać z oryginalnymi instrukcjami. Inne obszary nadal wymagające pracy: zależne od żywej pamięci późniejsze losowania, ścisła kolejność złożonych interakcji ruch/kolizja/zwrotnica oraz opcjonalny styl graficzny C64 z rzeczywistych zasobów; nie należy utożsamiać dotychczasowych testów jednostkowych z pełną zgodnością całej rozgrywki.
