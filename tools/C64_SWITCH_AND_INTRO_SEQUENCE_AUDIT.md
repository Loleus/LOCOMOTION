# Audyt zwrotnic i kolejności ekranów intra C64

> Sekwencja intro i bitmapy poniżej jest odtworzona z `tools/unpacked_game.bin` — post-depack snapshotu FairLight FLT (`tools/unpack_space.py`), nie z pełnego startu `[I]`. Nie przenosić jej kolejności ani błędu RLE na `[I]` bez osobnego śladu.

## Zwrotnice — plansza G1

Ważne doprecyzowanie po zrzutach użytkownika: wyniku G1 nie wolno uogólniać na plansze C. Zrzuty pokazują `C 019/108`, czyli poziom C19 korzystający z planszy C1; przeanalizowałem źródłowo również C1, C2 i C3.

Sprawdzenie nie opierało się na podglądzie samego overlayu. Dla każdej zwrotnicy odtworzono obie strony z oryginalnego rekordu planszy: bitmap tile z wybranego zestawu `SHAPES` oraz 36 bajtów Color RAM właściwych komórce i stanowi. Porównano wynikowe kolory wszystkich 576 pikseli kafla.

- `tools/visuals/switch_G1.png` i `game/public/gfx/c64/switches/switch_G1.png` to ten sam plik źródłowy (test parzystości wymaga identycznych bajtów). Overlay pokazuje przechwycenia stanów alternatywnych; sam w sobie nie jest obrazem pary zamknięte/otwarte.
- W G1 jest 22 przechwyconych komórek switch. W każdej parze źródłowy wzór bitmapy różni się w 124–204 z 576 logicznych pikseli, a po zastosowaniu obu palet/Color RAM różni się 100–128 pikseli (17,4–22,2%). To nie jest przypadek, w którym ekstrakcja zachowała różnicę jedynie 2–3 pikseli w całym kaflu.
- Dla przykładu komórka `(8,1)` przełącza tile `$0B → $0C`: 148 pikseli ma inny kod bitmapy, a 100 pikseli inny finalny kolor. Wyniki nie oznaczają automatycznie, że kierunek zwrotnicy jest czytelny dla gracza — pokazują, że oryginalne dwa kafle/palety nie są niemal identyczne na poziomie całego kafla.
- Wszystkie dziewięć różnych par tile’i występujących w G1 ma od 100 do 128 pikseli finalnego koloru różniących się w kaflu 24×24: `$01→$02` 128, `$03→$04` 108, `$05→$06` 108, `$07→$08` 108, `$09→$0A` 108, `$0B→$0C` 100, `$0D→$0E` 100, `$0F→$10` 106, `$11→$12` 106.
- Dodatkowo odtworzyłem pojedynczą parę `(8,1)` z bajtów source i palet Color RAM obok siebie, bez skalowania interpolacyjnego. Różnica jest widoczna w całym motywie kafla, nie tylko w 2–3 pikselach. Ścieżka `drawC64SwitchTiles` rysuje partner tile z tą samą paletą source; test parzystości ustawia wszystkie zwrotnice w stan alternatywny i porównuje kompletny wynik z przechwyconym source overlayem.
- `npm run test:c64:graphics` odtwarza plansze i stany bezpośrednio ze źródłowych bajtów; sprawdza także pełny render przełączników i zgodność assetów. Przechodzi. Nie zmieniano grafiki ani logiki gry.

## Zwrotnice — plansze C1–C3 i zrzuty użytkownika

Na planszach C oryginalne różnice są naprawdę nierówne: w C1 przełączane stany zmieniają od 0 do 68 raster-pikseli w kaflu 24×24; w C2 od 4 do 66; w C3 od 0 do 68. W grafice multicolor sąsiednie pary poziomych raster-pikseli to jeden natywny punkt, więc np. różnica 4 raster-pikseli to tylko **dwa** natywne punkty. C1 ma 19 switchy, C2 15, C3 24; w C1 są dwa stany z zerową różnicą obrazu, a w C3 cztery — kod tile’a mimo to się przełącza. Różnice 0–8 raster-pikseli występują w 6 zwrotnicach C1, 3 w C2 i 8 w C3; inne pary na tych samych planszach zmieniają 33–34 natywne punkty. To odpowiada obserwacji „nie wszystkie, jedne bardziej, inne mniej” i koryguje wcześniejsze uogólnienie z samej planszy G1.

Zrzut pokazuje C19 → C1. Stacja B znajduje się w komórce `(8,4)`; sąsiednia zwrotnica `(7,3)` przełącza tile `$03→$04`. Jej dwa stany różnią się dokładnie w dwóch natywnych punktach multicolor: lokalnie `(16,9)` czarny→szary i `(16,16)` cyjan→czarny; po podwojeniu poziomym to cztery raster-piksele. To tłumaczy, dlaczego na zrzutach zmiana przy B wygląda jak 2–3 piksele.

Dodałem `python3 tools/c64_switch_toggle_audit.py`: dla wszystkich **58** zwrotnic C1–C3 wykonuje oryginalny click handler `$7183`, a następnie porównuje bitmapę, screen RAM i Color RAM z niezależnym source redraw `$6982`. Wszystkie 58 wyników są bajtowo identyczne. Zatem w tym przypadku mała i nierówna zmiana nie wynika z eksportu ani z renderer’a przeglądarki — jest obecna w oryginalnych danych/rysowaniu C64. Nie wzmacniałem graficznie switchy, bo byłoby to odejście od zweryfikowanego oryginału; można to zrobić jako osobny, jawny wariant czytelności, jeśli tego chcesz.

## Intra — kolejność zapisana w kodzie

Hipotezę o kolejności porównano z sekwencją instrukcji od `$9E0D` w `tools/unpacked_game.bin`:

1. tekst `$88BC`: **KINGSOFT PRESENTS** (`intro-text-01-mask.png`, rysowany przez `$8867/$9699`),
2. tekst `$88CE`: **A GAME BY** (`intro-text-02-mask.png`),
3. bitmapa RLE ze źródła `$D000` do `$2000`, z tabelami screen/color `$F000/$F400` kopiowanymi przez `$9EA8`; kandydatka na ekran/wordmark **PRESTIGE**,
4. bitmapa RLE ze źródła `$D800` do `$2000`, z tabelami `$F800/$FC00` kopiowanymi przez `$9EDE`; końcowy ekran **LOCOMOTION**.

Zatem kolejność intencjonalna zakodowana w tym bloku to: **KINGSOFT PRESENTS → A GAME BY → PRESTIGE → LOCOMOTION**. Dwa tekstowe ekrany nie są między dwoma ekranami bitmapowymi — oba występują przed nimi. Kody opóźnień i kopiowania znajdują się między tymi etapami. W kierunku odczytu nie ma tu dekodowania od tyłu: `$9E34` ustawia źródło `$D000`, `$9E59` później ustawia `$D800`, a helpery `$9FCB/$9FE2` zwiększają wskaźnik źródła odpowiednio o 1/3 bajty. Wykonanie kandydata LOCOMOTION kończy ze wskaźnikiem `$EBAF`, po starcie od `$D800`.

To ustala kolejność w ścieżce kodu, ale nie potwierdza pełnego, poprawnego runtime każdego ekranu: diagnostyczny przebieg zaczynający się od `$8000` napotyka w pierwszym RLE konkretną rozbieżność. Końcowy run `$19 $FF $FF` startuje po 7 925 bajtach i zapisuje 255 bajtów, przekraczając oczekiwane 8 000 bajtów bitmapy o 180. Zweryfikowałem też semantykę tego runu w kodzie 6502: `$9FB5` zapisuje długość do scratch `$9FFB`, a helper używa jej przy aktualizacji wskaźnika wyjściowego; nie jest to artefakt uproszczonego dekodera Pythona. CPU probe odtwarza pierwszy nadmiarowy zapis `$3F40=$FF` w `$9FBD`; procedura porównuje wskaźnik z końcem dopiero po wykonaniu pełnego runu.

Rozszerzony `python3 tools/c64_intro_rle_bounds_audit.py` wykonuje oba strumienie prawdziwym kodem `$9F88`: widoczne 8 000 bajtów `$D000` są identyczne z bitmapą PRESTIGE-kandydatki, ale wywołanie przekracza granicę; strumień `$D800` dla LOCOMOTION kończy się dokładnie na `$3F40`, wraca normalnie po 99 068 instrukcjach, a wszystkie widoczne bajty też zgadzają się z eksportem. Ten test uruchamia ponadto naturalną ścieżkę diagnostyczną od `$8000`: po tekstach `$88BC` i `$88CE` wchodzi do `$9F88`; po 2 640 657 instrukcjach / 441 IRQ odtwarza nadmiarowy zapis, bez wcześniejszej zmiany bajtów limitu `$9FA4/$9FAA`. To potwierdza kolejność i błąd granicy w tej rekonstrukcji, ale nie dowodzi, że autentyczny pełny start/loader ma identyczny stan przed wywołaniem ani że dochodzi do drugiej bitmapy. Runtime pełnej sekwencji pozostaje otwarty.

### Zewnętrzny cross-check: cztery klatki GIF-u CSDB 169773

Załączony GIF z podglądu [Locomotion +2 [german], CSDb ID 169773](https://csdb.dk/release/viewpic.php?id=169773&zoom=1) został rozłożony do czterech klatek (384×272 px; po 2 s): (1) cracktro, (2) trainer prompt „Unlimited Crashes wanted ?”, (3) końcowa plansza LOCOMOTION z podpisem André Withricha i 1992, (4) gameplay. Klatka 1 pokazuje FAIRLIGHT wordmarki nad i pod trzema wierszami tekstu; to bezpośrednia wizualna weryfikacja wspomnianego layoutu dla tego wydania. Rekord ID 169773 deklaruje Fairlight Intro ID 59015 jako intro użyte w cracku.

Nie utożsamiam czterech klatek GIF-u z czterema kartami w kodzie `$9E0D`: są to różne typy obserwacji, a lokalny `unpacked_game.bin` to post-depack snapshot, nie zweryfikowany pełny boot z dyskietki D64. Klatki GIF-u nie dowodzą też, że badany PRG `[I]` ma tę samą intro/trainer/logo sequence. Szczegóły granic: `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md`.

Testy wykonane:

```sh
cd game && npm run test:c64:graphics
cd game && npm run test:c64:intro-text && npm run test:c64:title-card-logo
python3 tools/c64_intro_rle_bounds_audit.py
python3 tools/c64_raster_irq_oracle.py
```
