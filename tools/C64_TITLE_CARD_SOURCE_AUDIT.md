# Oryginalny wordmark z binarnego rastra tytułowego — audyt

## Potwierdzony łańcuch danych

- Obraz `$D800` zawiera drugi strumień RLE (marker `$19`, potem licznik i wartość; licznik `$00` oznacza 256 bajtów). Rozwinięcie do 8000 bajtów kończy się na `$EBAF` i odpowiada obszarowi bitmapy `$2000-$3F3F`.
- Procedura `$9E61` wywołuje `$9F88`, która dekompresuje strumień do `$2000`. Zaraz potem `$9E64` wywołuje `$9EDE`; kod kopiuje `$F800-$FBFF` do `$0400-$07FF` (screen RAM), a `$FC00-$FFFF` do `$D800-$DBFF` (Color RAM).
- Inicjalizacja ustawia `$D018=$18`: bitmapa VIC zaczyna się pod `$2000`, screen RAM pod `$0400`. Procedura `$85BD` zeruje tło `$D021`.
- Z tych **bajtów oryginalnego binarium** eksporter odtwarza kandydujący, multicolorowy wycinek wordmarka. Żaden piksel PNG nie pochodzi ze zrzutu ekranu. Paleta RGB jest profilem C64 używanym przez repozytorium, a nie pomiarem analogowego PAL.

Eksporter/regresja:

```sh
python3 tools/export_c64_title_card_wordmark.py
python3 tools/export_c64_title_card_wordmark.py --check
# równoważnie z game/:
npm run test:c64:title-card-logo
```

Pliki wynikowe:

- `game/public/gfx/c64/title-card-wordmark-source.png` — crop 282×41 px z górnego pasma tytułowego, czarne piksele wspólnego tła są przezroczyste.
- `game/src/data/c64TitleCardSource.json` — adresy źródłowe, długość strumienia, crop i paleta.

## Co nadal jest nieustalone

Nie zastępuję tym `menu-title-logo.png`: tamten plik jest cropem zrzutu menu, a tutaj odzyskany obiekt pochodzi z binarnego **title cardu**. Kształt i powiązanie stron F8/FC z bitmapą D8 są sprawdzone, lecz dokładny tryb obrazu w chwili wyświetlenia nie jest jeszcze rozstrzygnięty. Kod `$9E42` ładuje do `$D016` wartość ze strony zerowej `$D8`; rozpakowany obraz nie zachowuje pierwotnego stanu loadera tej zmiennej. Multicolor jest czytelną, zgodną ze strukturą danych interpretacją, ale nie jest jeszcze dowodem na wartość rejestru podczas pełnego oryginalnego startu. Procedura później ustawia `$D016=$C8`.

Dalszy krok to odzyskać tę wartość / kolejność ekranów z oryginalnego loadera lub porównać ją z wiarygodnym pełnym zrzutem wykonania. Do tego czasu plik pozostaje osobnym assetem źródłowym-kandydatem i nie jest podpinany jako logo menu. Zgłoszone artefakty pociągów, plansz i zwrotnic mają nadal nieustaloną przyczynę.
