# Oryginalne obrazy C64 z intra — audyt danych binarnych

## Potwierdzony łańcuch danych

Program zawiera **dwa** kolejne obrazy bitmapowe, a nie jeden asset wycięty ze zrzutu:

1. `game/public/gfx/c64/intro/intro-logo-source-candidate.png` — pierwsza plansza z wordmarkiem z intra. Strumień RLE od `$D000` rozwija się do 8000 bajtów bitmapy `$2000-$3F3F`, kończąc odczyt na `$D7DC`. Kod `$9E34-$9E42` ustawia źródło `$D000`, dekompresuje do `$2000` i wywołuje `$9EA8`, która kopiuje screen RAM `$F000-$F3FF` oraz Color RAM `$F400-$F7FF`.
2. `game/public/gfx/c64/intro/intro-final-screen-source-candidate.png` — ostatnia plansza intra. RLE spod `$D800` kończy się na `$EBAF`; kod `$9E59-$9E67` wybiera to źródło, dekompresuje do `$2000` i wywołuje `$9EDE`, która kopiuje screen RAM `$F800-$FBFF` oraz Color RAM `$FC00-$FFFF`.

Obie plansze mają 320×200 pikseli. `$D018=$18` wskazuje bitmapę pod `$2000` i screen RAM pod `$0400`. Eksporter wylicza piksele z bezpośrednich bajtów RLE i odpowiednich tabel ekranowych/kolorów; **nie używa zrzutów ekranu jako źródła**. `$D021` jest zerowane przez `$85BD`. Osobne strony Color RAM silnie wskazują na multicolor bitmap; dokładny początkowy stan `$D016` z loadera nadal wymaga potwierdzenia, więc nazwy obrazów zachowują `candidate`.

`game/public/gfx/c64/title-card-wordmark-source.png` to dodatkowy crop wordmarka z drugiej planszy. Nie zastępuje `menu-title-logo.png`: tamten plik pozostaje cropem zrzutu menu i może przedstawiać inną kompozycję.

## Główna plansza gry

Źródłowy obraz planszy A1 już istnieje jako `game/public/gfx/c64/boards/board_A1.png`. Pochodzi z ekstrakcji oryginalnego wykonania 6502, a `npm run test:c64:graphics` sprawdza źródłowe piksele wszystkich 36 plansz. Jest to plansza poziomu A1, nie ekran menu ani pełny raster z obramowaniem.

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
