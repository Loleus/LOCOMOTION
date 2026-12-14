# VICE natural START probe

## Scope

This records the direct VICE/libretro run used to investigate the blue screen after selecting START. It combines disk-I/O checks, live CPU breakpoints, and screenshots from the machine. It is not a raster-cycle or bit-perfect comparison. No game code or framebuffer pixels were changed.

## Disk path controls

- The mounted full D64 entries `LOCOMOTION DATAA`, `SHAPES1     MPIC`, and `FLT-LOCOMOTION+2` match their corresponding PRGs in `asm/` byte-for-byte.
- A manual `LOAD"LOCOMOTION DATAA",8,1` succeeds; all 296 payload bytes match at `$7B00`.
- A manual `LOAD"SHAPES*     MPIC",8,1` also succeeds. VICE loads the 3,447-byte payload to `$4000`, exactly matching `SHAPES1     MPIC.PRG` minus its PRG header. The DOS wildcard in the game's SHAPES filename is resolvable.

These checks establish that the D64, drive path, and wildcard file lookup work independently of the game's natural start.

## Root cause of the blue-screen run

The bundled `romdev-core-vice` C64 firmware is the MEGA65 Open ROM set, not a bit-compatible Commodore KERNAL. The game's IRQ routine at `$6F1B` explicitly banks in KERNAL ROM with `$01=$37` and calls the internal KERNAL entry `$EA87` (`SCNKEY`). In the bundled Open ROM, `$EA87` contains `3C 02 07 00`; that is not the expected SCNKEY routine. In the local VICE C64 ROM set at `/tmp/vice-libretro-source/vice/data/C64`, `$EA87` begins `A9 00 8D 8D 02 ...`, the expected keyboard-scanner code.

With the bundled Open ROM, a live PC breakpoint confirms the game reaches `$6F1B` and `$EA87`, but does not return to `$6F22` or acknowledge the IRQ at `$6E23`; execution later wanders into the KERNAL area and the screen remains blue. This was a ROM-compatibility problem, not a missing disk or drive.

For the corrected local run, the host's documented override was used:

```sh
ROMDEV_C64_ROM_DIR=/tmp/vice-libretro-source/vice/data/C64 node <VICE probe>
```

The original ROM files remain in `/tmp`; none were copied into the repository. The default Open ROMs are still needed for a zero-setup C64 session, but this title relies on the exact internal KERNAL routine at `$EA87`.

## Natural START and gameplay confirmation with the compatible KERNAL

The original title-menu input path enters chooser state `$9E0C=2`; LEFT/FIRE accepts START, briefly setting `$879A=$18` and entering state `$9E0C=6`. Live breakpoints then hit:

- `$8482` at VICE frame 20,267 (state-6 dispatcher)
- `$6800` at frame 20,519 (board/game initialization)
- `$6A29` at frame 20,521 (board state initialization)
- `$6DBE` (the raster IRQ handler), followed by `$6F1B → $EA87 → $6F22` and `$6E23` (IRQ acknowledge)

At frame 20,744, 500 frames after START, the VICE screenshot shows the original board. At frame 22,244 the screenshot shows a train on the track. A live breakpoint first observed the game's train-birth routine `$6AE5` at frame 22,238 with slot bytes `01 01 01 00 00 00 00`, matching the source audit's pre-birth slot state. The next IRQ advanced slot state. After the subsequent `$7286` projection path, the VICE VIC registers showed sprite 0 at `(124,145)` by frame 22,241—exactly the source audit's projected coordinate. This is a natural original gameplay run, not a seeded source-emulator state or a manually drawn screen.

VICE screenshots at frame 20,744 (board before the first train) and frame 22,244 (train visible) are `tools/visuals/c64-vice-authrom-20744.png` and `tools/visuals/c64-vice-authrom-22244.png`. The later 10,611-frame probe eventually reaches the score/end screen; that does not negate the earlier confirmed live gameplay.

## Disk-load boundary still open

The natural default-A run did not expose an exact raw DATAA or SHAPES payload in RAM, and its loader string remained `SHAPES*     MPIC`. At the sample, selected game `$879B` and cached game `$84C8` were both `$00`; the state-6 routine at `$8482` would skip its game-file-change branch when they are equal. The initial board and first train nevertheless run from the original D64-loaded main program and its initialized memory. This explains why the manual disk-load tests and the natural default-A gameplay probe have different observable file-read results.

This cache/branch detail is a lead, not proof of every load path. If the next task needs a demonstrated in-game file read, choose a different level/game through the original UI and breakpoint `$9D6E`, `$7882`, `$CFA0`, and the KERNAL LOAD boundary. Do not treat the lack of a DATAA/SHAPES read on the default-A run as a drive failure.

## Porównanie rastra i renderu (z ograniczeniami)

Bezpośredni probe VICE z kompatybilnym KERNAL-em przeszedł oryginalną ścieżkę menu do pierwszego IRQ gry. Przy klatce VICE 20 531 wykonanie dotarło do wejścia IRQ `$6DBE`. Watchpoint `$D012` przez następne 12 kroków klatek nie zarejestrował zapisu w pierwszym kroku; potem przez 11 kolejnych klatek rejestrował po jednym zapisie z PC `$6E28`, wartość `$EA` (234), a odczyt VIC pozostawał `$D012=$EA`. Disassembly potwierdza, że `$6E28` to `STA $D012`, czyli ponowne ustawienie porównania rastra przez IRQ. Watchpoint podaje PC i wartość, nie cykl magistrali ani dokładną linię/cykl wykonania zapisu.

Audyt naturalnego pierwszego pociągu jest osobnym punktem odniesienia z uproszczonego emulatora źródłowego: narodziny pociągu przy IRQ 2253 / rastrze 133, sześć zapisów bajtów sprite’a na rastrach 136–138, projekcja sprite’a 0 do `(124,145)` w następnym IRQ. VICE niezależnie potwierdza wywołanie narodzin około klatki 22 238, te same bajty slotów przed narodzinami `01 01 01 00 00 00 00` i pozycję VIC sprite’a `(124,145)` do klatki 22 241. Audyt szacuje początek sąsiednich IRQ około linii 234, a instrukcję `$D012=$EA` w liniach 136–170. To nie są znaczniki czasu wyrównane cyklowo do VICE: model nie odtwarza faz zapisu na magistrali.

### Porównanie obrazu z autentycznym zrzutem

Porównałem `tools/visuals/c64-vice-authrom-22244.png` (zrzut 384×272) z `tools/visuals/c64-game-first-natural-train.png` (render 320×200 z naturalnego przebiegu audytu). Po wycięciu aktywnego obrazu VICE jako 320×200 od `(32,35)` i przeliczeniu użytych kolorów PAL na odpowiednie kolory RGB z VICE, zgodnych jest **63 992 z 64 000 pikseli**. Zastosowane pary źródłowy RGB → VICE RGB: `000000→000000`, `FFFFFF→FFFFFF`, `883932→844539`, `65CD65→63AA63`, `5759E4→4234AD`, `E2E256→D6DF6B`, `DD8831→8C6529`, `8E592E→5A4D00`, `ED7B62→BD7D73`, `5B5B5B→525552`, `AAAAAA→848684`, `ADFFAD→A5EBA5`, `75DDFF→8475EF`, `E2E2E2→ADAEAD` (zapis szesnastkowy RGB).

Pozostałe **8 pikseli** skupia się wyłącznie na glifie sprite’a: pary `(118–119,96)`, `(120–121,98)`, `(122–123,99)` i `(118–119,101)`. To wyjaśnia rozbieżność źródłowego renderu z VICE, ale **nie jest diagnozą białego artefaktu, o który pyta użytkownik**. W klatce VICE 22 244 aktywny sprite 0 miał współrzędne `(124,145)`, fazę `$2A`, wskaźnik `$39` do `$0E40`, a sześć bajtów glifu w `$0E45/$0E48/$0E4B/$0E4E/$0E51/$0E54` wynosiło `0C 33 30 30 33 0C` (litera C). Render źródłowy porównywany powyżej zawiera glif `3C 33 3C 33 33 3C` (litera B). Te dwa wzory różnią się dokładnie tymi ośmioma nieprzezroczystymi pikselami; w VICE w tych miejscach prześwituje bitmapa. Kontrolnie, zastąpienie tylko tych ośmiu pikseli w renderze źródłowym pikselami bazowej bitmapy daje zgodność z wycinkiem VICE we wszystkich 64 000 pozycjach. To kontrola porównania dwóch różnych glifów, nie dowód, że białe piksele wskazane przez użytkownika są artefaktem albo że źródłowa gra rysuje je poprawnie.

### Kontrola innego wydania i surowy zrzut pociągu z VICE

Załadowałem też `/tmp/LOCOMOTION-ORIGINAL.D64` z kompatybilnym KERNAL-em. Katalog obrazu ma pojedynczy `LOCOMOTION` PRG; wyciągnięte 38 464 bajty zgadzają się bajt w bajt z `prg/LOCOMOTION   [I].PRG`. Naturalny boot pokazał intro `[I]`, menu angielskie, a następnie przeszedł przez SPIEL → START do planszy i pociągu. Kadr VICE 23 244 z tego wydania jest **pikselowo identyczny (0 różnic w 384×272)** z kadrem VICE 22 244 wcześniej uruchomionego wydania FLT. W obu zapisach sprite 0 ma te same bajty C `0C 33 30 30 33 0C`. Samo przełączenie FLT → `[I]` nie zmienia więc badanego obrazu.

`tools/visuals/c64-vice-original-train-frame-23244.png` to pełny autentyczny kadr `[I]`; `tools/visuals/c64-vice-original-train-frame-24244.png` pokazuje następną klatkę, gdzie pociąg jedzie pionowym odcinkiem toru (orientacja Y). `tools/visuals/c64-vice-original-train-Y-frame24244.png` to surowy wycinek 40×40 z tego kadru, powiększony 16× nearest-neighbor bez zmiany kolorów ani pikseli źródłowych. W tym ujęciu widać biały pociąg z czarnymi detalami w orientacji Y. **Nie rozstrzygam, czy to jest konkretny biały artefakt z obrazu użytkownika**: poprzednie porównanie B/C dotyczyło różnicy glifu i nie odpowiadało na to pytanie. Obraz `prg/LOCOMOTION IFFL!.PRG` da się wstrzyknąć jako goły PRG, ale bez jego nieznanego loadera/nośnika nie dochodzi do prawidłowej gry (po 5 551 klatkach pozostaje w ścieżce PC `$E5D4`); nie traktuję tego jako uczciwego testu kolejnego wydania.

Załadowany core C64 udostępnia hostowi pamięć, watchpointy i PC-breakpointy, ale `traceSupported()` zwraca `false`; nie można więc uzyskać śladu instrukcja/cykl do pomiaru fazy rastra w VICE. Wyniki uzasadniają porównanie celu IRQ oraz obrazu po uwzględnieniu różnych stanów glifu, ale nie dokładność cyklową ani identyczność przy niezgodnym stanie gry. Nie używać historycznego port cropu ani `c64-preview.png` jako referencji oryginału i nie wyciągać wniosków o cyklach z uproszczonego modelu.
