# Losowanie przy sześciu stacjach / sześciu robotach

## Co mówi kod

Liczba robotów na planszy nie jest liczbą możliwych stacji. `$6C18` ogranicza liczbę zarezerwowanych slotów (aktywni, kolidujący, zapowiedziani), natomiast `$6C23 + 1` jest liczbą stacji ustaloną skanowaniem planszy. A1 ma trzy stacje i limit trzech, F1 ma sześć stacji i limit sześciu. `$6AB3` sprawdza limit, a przy dozwolonej próbie wykonuje `$71E0` i przegląda liczniki stacji od końca. Cel jest bieżącym indeksem `$6C22` przy materializacji `$6AE5`, a nie niezależnym równomiernym losowaniem ze wszystkich stacji. Różnica jest istotna: sam rachunek 1/liczba stacji nie dowodzi rzeczywistej częstości, ponieważ liczniki, faza celu, rezerwacje i nakładające się ostrzeżenia są zależne.

## F1: pierwsze pociągi

`game/tools/c64-six-station-first-route-test.ts` porównuje pełne oryginalne `$6909`, planistę i materializację z HD dla 312 kontrolowanych par rejestrów (umowne linie PAL, bez przejścia linii między odczytami). Dla każdego porównuje też współrzędne i kolejność liter A–F. Wszystkie pierwsze pociągi pasują; 60/312 ma cel we własnej stacji: A 6, B 7, C 9, D 11, E 14, F 13. To **nie** zmierzona częstość rzeczywistego C64 lub rozgrywki: nie modeluje rzeczywistej dystrybucji seeda, przerwań, wejścia użytkownika ani ruchu.

## F1: dalsze pociągi i zajęte sloty

`game/tools/c64-six-trains-traffic-test.ts` porównuje 30 000 kontrolowanych ramek (dwa wejściowe seedy), stan planisty i narodziny łącznie z pochodzeniem i celem. Maksymalnie sześć aktywnych robotów, razem 37 narodzin, 7 z celem równym stacji startowej; oryginalny planista i HD zgadzają się na każdym sprawdzonym kroku. W tym konkretnym teście roboty są celowo zatrzymane, sloty zwalniane sztucznie po osiągnięciu sześciu robotów, a oryginalne bajty RNG podawane HD są przechwycone w źródle. Nie sprawdza to pełnej gry, ruchu, kolizji, żywej pamięci HD ani rozkładu gracza — w szczególności nie wyklucza problemu w rzeczywistej sesji.

Porównanie dokładnej kolejności ostrzeżeń jest ważne: `$6AB3` może przesunąć cel także po rozpoczęciu ostrzeżenia innej stacji, zanim powstanie jej robot. Nie dodano niezależnego losowania ani blokady A→A.

## Dodatkowo przeniesione

`$6C0F` jest fazą migania zmienianą przez `$6BAF` przy każdej ramce PAL; `$6C10` przechowuje ostatnią stację, której ostrzeżenie doszło do materializacji. Gdy wskaźnik `$71F1` dotrze do tych pól, HD zwraca aktualne wartości zamiast statycznego zrzutu. `c64-live-warning-rng-test.ts` porównuje 475 zmian/odczytów fazy, a `c64-warning-session-test.ts` porównuje kolejność materializacji i zachowanie tych wartości przy pełnym oryginalnym `$6909`. Wskazane pola są zachowywane w sesji między poziomami, restartem i menu; są niezależne od podglądów edytora. Nie jest to pełny stan RAM, model IRQ ani dokładny czas turbo i pominiętych bezczynnych ramek. Wskaźnik w teście jest wymuszony — to dowód działania pól, nie twierdzenie o częstości ich odczytu w normalnej rozgrywce.
