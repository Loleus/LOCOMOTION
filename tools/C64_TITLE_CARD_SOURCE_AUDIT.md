# Oryginalne obrazy C64 z intra — audyt danych binarnych

## Potwierdzony łańcuch danych

Program zawiera dwa tekstowe intro-kadry, po których następują **dwa** obrazy bitmapowe, a nie jeden asset wycięty ze zrzutu:

- `game/public/gfx/c64/intro/intro-text-01-mask.png` — „KINGSOFT PRESENTS”, z tekstu `$88BC`.
- `game/public/gfx/c64/intro/intro-text-02-mask.png` — „A GAME BY”, z tekstu `$88CE`.

Oba tekstowe kadry zostały przechwycone po wykonaniu oryginalnego `$8867/$9699` od `$8000`, w punktach pauzy `$9EA0`. Pierwszą pauzę pomijamy wyłącznie po to, by dojść do drugiego kadru; nie zmieniamy danych rysowania. PNG pokazują czarno-białą maskę bajtów bitmapy `$2000-$3F3F`, nie deklarują source'owej palety VIC.
- `game/public/gfx/c64/intro/intro-logo-source-candidate.png` — widoczne 8000 bajtów bitmapy z wordmarkiem, wycięte z RLE zaczynającego się pod `$D000`. Ograniczony dekoder PNG zwraca pierwsze `$2000-$3F3F` i kończy odczyt na `$D7DC`; to nie opisuje całego zachowania oryginalnego dekodera. Run końcowy zaczyna się po 7,925 bajtach i ma postać `$19 $FF $FF` (255 bajtów), więc przekracza limit bitmapy `$3F40` o 180 bajtów. Kod `$9F88` zapisuje cały run, a dopiero potem porównuje wskaźnik z `$3F40`; zatem nie może zakończyć się na granicy widocznej bitmapy dla tych bajtów wejściowych. Potwierdza to `python3 tools/c64_intro_rle_bounds_audit.py`. Grafika PNG nadal jest kandydatem na widoczny obraz, ale nie dowodzi poprawnego powrotu tej procedury w oryginalnym starcie. Kod `$9E34-$9E42` ustawia źródło `$D000`, wywołuje `$9F88`, a następnie ma wywołać `$9EA8`, która kopiuje screen RAM `$F000-$F3FF` oraz Color RAM `$F400-$F7FF`; osiągnięcie tej kopii wymaga osobnej weryfikacji runtime.
- `game/public/gfx/c64/intro/intro-final-screen-source-candidate.png` — końcowa bitmapa intra. RLE spod `$D800` kończy się na `$EBAF`; kod `$9E59-$9E67` wybiera to źródło, dekompresuje do `$2000` i wywołuje `$9EDE`, która kopiuje screen RAM `$F800-$FBFF` oraz Color RAM `$FC00-$FFFF`.

Obie plansze mają 320×200 pikseli. `$D018=$18` wskazuje bitmapę pod `$2000` i screen RAM pod `$0400`. Eksporter wylicza piksele z bezpośrednich bajtów RLE i odpowiednich tabel ekranowych/kolorów; **nie używa zrzutów ekranu jako źródła**. `$D021` jest zerowane przez `$85BD`. Osobne strony Color RAM silnie wskazują na multicolor bitmap; dokładny początkowy stan `$D016` z loadera nadal wymaga potwierdzenia, więc nazwy obrazów zachowują `candidate`.

`game/public/gfx/c64/title-card-wordmark-source.png` to dodatkowy crop wordmarka z drugiej planszy. Nie zastępuje `menu-title-logo.png`: tamten plik pozostaje cropem zrzutu menu i może przedstawiać inną kompozycję.

## Główna plansza gry

Źródłowy obraz planszy A1 już istnieje jako `game/public/gfx/c64/boards/board_A1.png`. Pochodzi z ekstrakcji oryginalnego wykonania 6502, a `npm run test:c64:graphics` sprawdza źródłowe piksele wszystkich 36 plansz. Asset zachowuje pełne 320×200: aktywny obraz 312×192 oraz czarne pasy po prawej i na dole; nie jest to ekran menu ani obraz intra.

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
