# Audyt zwrotnic G1 i kolejności ekranów intra C64

## Zwrotnice — plansza G1

Sprawdzenie nie opierało się na podglądzie samego overlayu. Dla każdej zwrotnicy odtworzono obie strony z oryginalnego rekordu planszy: bitmap tile z wybranego zestawu `SHAPES` oraz 36 bajtów Color RAM właściwych komórce i stanowi. Porównano wynikowe kolory wszystkich 576 pikseli kafla.

- `tools/visuals/switch_G1.png` i `game/public/gfx/c64/switches/switch_G1.png` to ten sam plik źródłowy (test parzystości wymaga identycznych bajtów). Overlay pokazuje przechwycenia stanów alternatywnych; sam w sobie nie jest obrazem pary zamknięte/otwarte.
- W G1 jest 22 przechwyconych komórek switch. W każdej parze źródłowy wzór bitmapy różni się w 124–204 z 576 logicznych pikseli, a po zastosowaniu obu palet/Color RAM różni się 100–128 pikseli (17,4–22,2%). To nie jest przypadek, w którym ekstrakcja zachowała różnicę jedynie 2–3 pikseli w całym kaflu.
- Dla przykładu komórka `(8,1)` przełącza tile `$0B → $0C`: 148 pikseli ma inny kod bitmapy, a 100 pikseli inny finalny kolor. Wyniki nie oznaczają automatycznie, że kierunek zwrotnicy jest czytelny dla gracza — pokazują, że oryginalne dwa kafle/palety nie są niemal identyczne na poziomie całego kafla.
- Wszystkie dziewięć różnych par tile’i występujących w G1 ma od 100 do 128 pikseli finalnego koloru różniących się w kaflu 24×24: `$01→$02` 128, `$03→$04` 108, `$05→$06` 108, `$07→$08` 108, `$09→$0A` 108, `$0B→$0C` 100, `$0D→$0E` 100, `$0F→$10` 106, `$11→$12` 106.
- Dodatkowo odtworzyłem pojedynczą parę `(8,1)` z bajtów source i palet Color RAM obok siebie, bez skalowania interpolacyjnego. Różnica jest widoczna w całym motywie kafla, nie tylko w 2–3 pikselach. Ścieżka `drawC64SwitchTiles` rysuje partner tile z tą samą paletą source; test parzystości ustawia wszystkie zwrotnice w stan alternatywny i porównuje kompletny wynik z przechwyconym source overlayem.
- `npm run test:c64:graphics` odtwarza plansze i stany bezpośrednio ze źródłowych bajtów; sprawdza także pełny render przełączników i zgodność assetów. Przechodzi. Nie zmieniano grafiki ani logiki gry.

## Intra — kolejność zapisana w kodzie

Hipotezę o kolejności porównano z sekwencją instrukcji od `$9E0D` w `tools/unpacked_game.bin`:

1. tekst `$88BC`: **KINGSOFT PRESENTS** (`intro-text-01-mask.png`, rysowany przez `$8867/$9699`),
2. tekst `$88CE`: **A GAME BY** (`intro-text-02-mask.png`),
3. bitmapa RLE ze źródła `$D000` do `$2000`, z tabelami screen/color `$F000/$F400` kopiowanymi przez `$9EA8`; kandydatka na ekran/wordmark **PRESTIGE**,
4. bitmapa RLE ze źródła `$D800` do `$2000`, z tabelami `$F800/$FC00` kopiowanymi przez `$9EDE`; końcowy ekran **LOCOMOTION**.

Zatem kolejność intencjonalna zakodowana w tym bloku to: **KINGSOFT PRESENTS → A GAME BY → PRESTIGE → LOCOMOTION**. Dwa tekstowe ekrany nie są między dwoma ekranami bitmapowymi — oba występują przed nimi. Kody opóźnień i kopiowania znajdują się między tymi etapami.

To ustala kolejność w ścieżce kodu, ale nie potwierdza pełnego, poprawnego runtime każdego ekranu: diagnostyczny przebieg zaczynający się od `$8000` napotyka w pierwszym RLE konkretną rozbieżność. Końcowy run `$19 $FF $FF` startuje po 7 925 bajtach i zapisuje 255 bajtów, przekraczając oczekiwane 8 000 bajtów bitmapy o 180. Zweryfikowałem też semantykę tego runu w kodzie 6502: `$9FB5` zapisuje długość do scratch `$9FFB`, a helper używa jej przy aktualizacji wskaźnika wyjściowego; nie jest to artefakt uproszczonego dekodera Pythona. CPU probe odtwarza pierwszy nadmiarowy zapis `$3F40=$FF` w `$9FBD`; procedura porównuje wskaźnik z końcem dopiero po wykonaniu pełnego runu. Nie wiadomo jeszcze, jak dokładnie zachowywał się autentyczny start z pełnym stanem loadera; nazwy/obrazy bitmap pozostają kandydatami do potwierdzenia runtime.

Testy wykonane:

```sh
cd game && npm run test:c64:graphics
cd game && npm run test:c64:intro-text && npm run test:c64:title-card-logo
python3 tools/c64_intro_rle_bounds_audit.py
python3 tools/c64_raster_irq_oracle.py
```
