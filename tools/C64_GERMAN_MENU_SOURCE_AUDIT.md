# Niemiecka plansza Fairlight — zakres odzyskany ze źródła

`export_c64_german_menu_base.py` uruchamia inicjalizator tła `$9573` z `tools/unpacked_game.bin`, następnie przenosi oryginalny raster tytułowy z `$B700..$BEFF` do bitmapowej pamięci ekranu tak jak procedura menu `$80E2`. Wynikiem jest pełnoekranowa baza 320×200 `game/public/gfx/c64/menu-original-screen.png` z niemieckim logotypem LOCOMOTION, oryginalnym rastrem kół i stopką `© 1992 BY KINGSOFT`.

Nie używa screenshotu angielskiego menu. Potwierdzone niemieckie rekordy menu są w `$8A94..`: `SPIEL`, `EDITOR`, `SPIEL-AUSWAHL`, `START`, `HISCORES`, `ZURÜCK`. Rekordy edytora są w `$8C52..`: `EDITOR-HAUPTMENÜ`, `BRETT EDITOR`, `BRETTER TEST`, `PARAMETER`, `SPEICHERN`, `ZURÜCK`. Oryginalne parametry edytora i niemiecki hiscore są osobnymi rekordami z własnymi współrzędnymi i kolorami w tej samej tablicy tekstowej.

**Ograniczenie:** eksport PNG obejmuje na razie tylko źródłowo wykonane tło i transfer tytułu. Nie twierdzi, że pokazuje kompletne menu, edytor, parametry ani hiscore. Rekonstrukcja tych rekordów jako widocznych niemieckich ekranów wymaga jeszcze odtworzenia ich właściwych kroków rysowania i źródłowego stanu pamięci; nie należy zgadywać ich przez nakładanie tekstu na screenshot angielski.
