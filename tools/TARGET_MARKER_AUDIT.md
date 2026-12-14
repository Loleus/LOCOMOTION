# CEL ROBOTA / ZIEL-ANZEIGE — audyt źródła C64

## Rozdzielenie dwóch różnych elementów

Pulsujący pierścień stacji jest dodatkowym overlayem portu, niezależnym od oryginalnego C64. Nie używać go jako dowodu na oryginalną grafikę ani semantykę. Oryginalny cel to literowy glif wpisywany do zarezerwowanej trzeciej kolumny bitmapy sprite'a pociągu. Jest to glif przyczepiony do pociągu, nie pierścień portowy ani kursor.

## Opcja edytora i przechowywanie per plansza

`ZIEL-ANZEIGE` znajduje się w `EDITOR → PARAMETER`, nie na ekranie głównym. Powtarzalny probe `tools/c64_editor_parameter_probe.py` przechodzi naturalnie do tego ekranu; jego screenshot używa testowego payloadu DATAA, więc nie należy mylić go ze zrzutem historycznej planszy. Kontrolowane kliknięcie pola celu/minusa zmieniło roboczą wartość `$8891` i bajt ustawienia planszy `$7BFF` z 1 na 0. Pole leży pod offsetem `$0F` w rekordzie parametrów o stride `$18` (dziewięć rekordów na bank); `$7BFF` jest ostatnim z ośmiu bajtów wartości zapisanych w nieparzystych offsetach `$01,$03,…,$0F`, nie ostatnim bajtem całego 24-bajtowego stride.

Historyczne dane zostały teraz sprawdzone dla wszystkich 108 plansz: inicjalizator `$6A6A` przekazuje pole rekordu do runtime `$3E`. Powtarzalny audyt to `python3 tools/c64_goal_display_flag_audit.py`. Wynik: 98 plansz ma flagę 1, a 10 flagę 0: 79–81, 88–90, 97–99 i 107. To jest źródłowy dowód, że ustawienie jest zapisane per plansza, nie wyłącznie tymczasowym wyborem ekranu edytora.

## Efekt w grze — rozstrzygnięcie z kodu i danych

Rutyna narodzin `$6AE5` zapisuje literę celu przez `$6B63` do `$0E45,$0E48,$0E4B,$0E4E,$0E51,$0E54`. Późniejsza rutyna `$753A` sprawdza `$3E`: przy 1 przeskakuje nad czyszczeniem; przy 0 `$754D` zeruje co trzeci bajt slotu sprite'a, w tym te sześć bajtów. Chociaż kod CPU nie odczytuje ponownie tego regionu jako bufora trasy, VIC bezpośrednio skanuje te same bajty jako bitmapę sprite'a — wcześniejszy wniosek „brak odczytów, więc brak efektu obrazu” był błędny.

Kontrolowany ślad oryginalnego 6502 na sąsiednich historycznych poziomach:

| Poziom | Rekord / `$3E` | Po narodzinach | Wynik po aktualizacjach `$750E` |
|---|---:|---|---|
| 78 | `1 / 1` | sześć bajtów glifu niezerowych | pozostają po 160 aktualizacjach |
| 79 | `0 / 0` | te same sześć bajtów glifu niezerowych | wyzerowane przy aktualizacji 81 |

Powtórz: `python3 tools/c64_goal_display_flag_audit.py`. Jest to kontrolowany ślad pamięci kodu 6502, nie cyklo-dokładny capture VIC; pokazuje jednak rzeczywistą różnicę sprite RAM między historycznymi planszami, a nie wniosek z nazwy pola. Zatem hipoteza użytkownika o czasowo wyłączonym literowym glifie celu na wybranych planszach jest potwierdzona.

## Stan implementacji portu

Port zachowuje oddzielne pojęcia: ustawienie `destInfo` steruje literą celu w pociągu, a pierścień portowy (jeśli włączony jako funkcja UI) jest osobnym elementem. Obecny renderer bramkuje glif bezpośrednio wartością `destInfo`, co ukrywa go już przy narodzinach; źródłowy C64 najpierw zapisuje glif, a na planszach z flagą 0 czyści go przy późniejszej rutynie. Nie twierdzę więc, że ta część jest już 1:1. Wymaga przeniesienia źródłowego cyklu czyszczenia w czasie działania gry, zamiast utożsamiać go z natychmiastowym wyłączeniem.
