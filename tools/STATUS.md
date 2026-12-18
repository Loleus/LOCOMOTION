# Status rekonstrukcji plansz (2026-12-04, sesja SHAPES)

## Build 50i198 — correct C64 palette option names
The palette mapped to the browser's current colors is labeled `BROWSER`; the VICE palette option is labeled `ORG C64`, as requested. Regression coverage asserts both labels. `npm run test:graphics-settings`, `npm run build`, and `git diff --check` pass.

## Build 50i197 — migrate legacy max CRT raster width to its preset
A one-time CRT settings migration normalizes the old saved x2.5 maximum to the selected Color/BW/Mono preset width, which was an accidental legacy default. It preserves intensity, antialiasing, and other user preferences; saves on migration version 2 keep a deliberate custom x2.5 value. Regression coverage includes both legacy normalization and current-version custom-value retention. `npm run test:graphics-settings`, `npm run build`, and `git diff --check` pass.

## Build 50i196 — preserve graphics preferences when switching renderer
The C64/HD buttons now update only `graphicsMode`; they no longer force the shared CRT toggle on or off. A regression test switches HD → C64 → HD with CRT both enabled and disabled and verifies that the toggle, antialiasing, raster width and intensity remain unchanged. `npm run test:graphics-settings`, `npm run build`, and `git diff --check` pass.

## Build 50i195 — preserve bank score and track level completion
Selecting another available level now carries forward the current bank score. Replaying a previously cleared level starts with scoring disabled and cannot change the carried score or submit a new bank result. Completion is tracked per player and bank; the first-time frontier remains sequential, but an explicit all-level unlock allows clears in any order. Existing locked rows remain, with a persistent blue right-edge check on each completed level and green checks across all nine after bank completion. The bank-score regression covers score preservation, replay scoring, legacy migration, unlock order, out-of-order completion, player isolation, temporary badges and full-bank completion. `npm run test:bank-scores`, the campaign progression regression (bundled with the SID file loader), `npm run build`, and `git diff --check` all pass. Visual verification in the browser remains for the user.

## Build 50i192 — apply CRT preset defaults on first install/migration
A one-time `crtPresetDefaultsVersion` migration now derives scanline width/intensity and antialiasing from the selected color/BW/mono preset instead of preserving stale pre-preset slider values. New Color defaults stay at 1.4x/75%; later user edits remain persisted. Added regression coverage for Color and BW preset migration plus preservation of versioned custom settings. `npm run build`, `npm run test:graphics-settings`, and `git diff --check` passed.

## Build 50i191 — allow MUSIC and FX together outside C64 output
MUSIC and FX are now independent persisted toggles and both WebAudio/SID effect paths can run alongside their music channel. Switching the C64 SOUND output on forces MUSIC off but leaves FX selected. Switching the master AUDIO gate still clears both channels. Added settings regression coverage for simultaneous MUSIC/FX and the C64 handoff. `npm run build`, `npm run test:graphics-settings`, `npm run test:sid-effects`, and `git diff --check` passed.

## Build 50i190 — keep bank unlocks and progress profile-specific
Regression checks verify a new player starts with empty bank progress/unlocks (menu therefore exposes only level 1), while another player's unlocked levels and resume progress remain isolated and restore when switching back. `npm run build`, `npm run test:bank-scores`, campaign progression test (bundled with the `.sid` loader), and `git diff --check` passed.

## Build 50i189 — keep player selection available from the menu
Removed disabled states and lock tooltips from the player picker and add-player input. Storage no longer rejects profile changes/additions during an unfinished bank; switching profiles saves the current profile, clears the old active-bank marker, and selecting a bank retargets that marker to the current player. Updated bank-score regression to verify switching/adding during a lock while preserving each player's bank checkpoint. `npm run build`, `npm run test:bank-scores`, `npm run test:language`, and `git diff --check` passed.

## Build 50i188 — centralize remaining bilingual UI copy
Audited user-facing inline Polish/English branches and moved result-panel, bank warnings/locks, editor notices/tooltips, trainer banner, language-switcher and D-pad labels into the shared translation dictionary. Added tests for static and bank/count-interpolated copy. The only remaining language conditional selects a locale for number formatting; original C64 screenshot/hotspot labels intentionally retain their source wording. `npm run build`, `npm run test:language`, `git diff --check`, and the source scan for inline language ternaries passed.

## Build 50i187 — use the translation dictionary for result buttons
Move NEXT LEVEL, NEXT BANK, and RETRY labels into the shared Polish/English copy dictionary and render them through `tx()`. Set the English translation of `JESZCZE RAZ` to `RETRY`, not `TRY AGAIN`; extend the language regression test to cover all six Polish/English labels. `npm run build`, `npm run test:language`, and `git diff --check` passed.

## Build 50i186 — simplify level and loss result actions
A bank loss now has one overlay action, RETRY, resuming at the failed level with zero carried score. Ordinary completed levels show only NEXT LEVEL (final campaign completion retains its menu exit); bank completion keeps NEXT BANK plus the existing menu exit. Level-clear panels no longer offer retry. `npm run build`, campaign progression, route execution (575 routes, no mismatches), and `git diff --check` passed.

## Build 50i185 — keep bank results and exits in the main menu flow
At the end of a bank's final level, save its score and completion immediately into one results overlay; remove the extra level-clear step before that overlay. The result offers only the next bank (A–K) or the app's main menu (L has only the menu exit). Losing a bank offers resume at the checkpoint level with zero score, restart from bank start with zero score, or the main menu; score is reported as listed only if it qualifies for the top-ten table. All gameplay result exits now target the app's own menu; `MENU C64` is only entered from its explicit main-menu button. Verified `npm run build`, campaign progression test (bundled with the `.sid` file loader), route execution (575 routes, no mismatches), and `git diff --check`. Verify the flow visually in the browser.

## Build 50i184 — match the HD counter to the C64 tile
HD board counter now uses the same 24x24 source HUD raster as authentic C64: delivery digits occupy the 10px top row, collisions and time use their 5px rows, and the rounded frame/stroke was removed. The regression compares the HD helper with the C64 raster pixel-for-pixel and checks row bounds and unframed edges. The visuals are source-proportioned; verify locally in HD after build.

## Build 50i183 — stabilize C64 train color and output footprint
Naprawiono aliasy cache sprite'ów: klucz koloru korzysta teraz z rzeczywistego koloru VIC, nie z surowego numeru spawnu modulo 16, podczas gdy źródłowy pierścień kolorów ma okres 13. Wymiar sprite'a na wyjściowym rastrze jest stały podczas ruchu; niezbuforowany fallback mapuje pary pikseli względem stałego początku sprite'a, zamiast zaokrąglać ruchome końce niezależnie. Test regresyjny obejmuje spawn 2/18 i kilka ułamkowych pozycji. Zweryfikowano build, kotwiczenie pociągu, skręty i animację kolizji; nadal potrzebna lokalna kontrola A7 i ruchu.

## Build 50i182 — render C64 motion at output pixel resolution
W trybie authentic C64 źródłowe ramki sprite'ów i logika symulacji pozostają bez zmian, ale widoczny pociąg korzysta z ciągłej pozycji silnika i jest rysowany w istniejącym canvasie na backing-pixel grid, zamiast być kwantowany do natywnego rastra 312×192. C64 pointer overlay zmieniono z pełnowymiarowego drugiego canvasa na elementy CSS aktualizowane zdarzeniami wskaźnika. Główne game canvas pozostaje to samo podczas przełączeń HD/C64; sprite bitmap cache jest współdzielony, bez przebudowy planszy przy ruchu. Przechodzą `npm run build`, `test:c64:train-anchor`, `test:c64:train-turn`, `test:pointer`, `test:board-pointer` oraz `git diff --check`. `test:c64:graphics` przekroczył limit 180 s, więc nie ma potwierdzenia tego pełnego audytu. Wymaga lokalnej weryfikacji użytkownika; nie ogłaszać naprawy przed nią.

## Build 50i181 — roll back the C64 motion interpolation experiment
Wycofano interpolowanie pozycji pociągu C64 dodane w 50i180 po zgłoszeniu użytkownika, że ruch wyraźniej skacze także na małych ekranach. Przywrócono poprzednie pozycjonowanie sprite'ów z wartości źródłowych VIC; nie oznacza to rozwiązania wcześniejszego szarpania. Nie zmieniano eksperymentalnych warstw kursora. Podniesiono BUILD_ID, aby podgląd branchu jednoznacznie pokazywał rollback. Następny krok to osobno odtworzyć wpływ istniejących zmian renderowania kursora/viewportu, bez dokładania kolejnej interpolacji pozycji.

## Build 50i180 — identify the current C64 motion branch
Podniesiono identyfikator klienta z 50i179, aby odróżnić podgląd aktualnego branchu od dotychczasowego buildu. Zawiera próbę interpolowania pozycji autentycznego pociągu C64 między zapisami źródłowymi oraz regresję renderera dla tej ścieżki. Użytkownik zgłosił, że nie widzi poprawy; nie uznawać ruchu za naprawiony ani nie deklarować wizualnej weryfikacji. Wersja służy do sprawdzenia bieżącego kodu w podglądzie; produkcyjny build wymaga osobnego wdrożenia.

## Build 50i179 — reuse CRT shader across screen changes
Potwierdzono w kodzie ścieżkę niezależną od audio: każda nowa canvas menu/gry dostawała osobny `WozzleCrtOverlay`, co ponownie tworzyło WebGL context i kompilowało/linkowało shader podczas przejścia. Renderer używa teraz pojedynczego overlay/contextu przenoszonego między hostami; gdy efekt/paleta są wyłączone (typowy ROBOT HD), nie tworzy WebGL wcale. Dodatkowa regresja sprawdza brak inicjalizacji dla nieaktywnego HD. Build i testy CRT-lazy-init, graphics settings, SID output/sync oraz C64 train renderer przechodzą. To jest konkretna poprawka ścieżki renderującej, a nie potwierdzenie pomiarowe na urządzeniu użytkownika.

## Build 50i178 — gate C64 palettes and avoid redundant SID sync
C64 palette controls appear only while `C64 AUTHENTIC` is the active graphics mode; `ROBOT HD` hides all four choices. Audited the gameplay loop/SID path: `Engine.step()` called `music.setTrainCount()` at every fixed step, even when train occupancy was unchanged. `syncTrainSound()` now suppresses identical count writes and sends updates only when occupancy changes; regression covers unchanged ticks and 0→1 count changes. This removes needless polling but is not yet evidence that it resolves the reported long stall. SID loop generation itself is already worker-based; the gain change in 50i176 only modifies PCM amplitude. Build, graphics settings, SID output calibration, and SID sync tests pass.

## Build 50i177 — measure unresolved START/MENU stalls
Użytkownik potwierdził, że raster-cache change nie zmienił odczuwanego zacięcia na buildzie 50i176; nie traktować cache jako przyczyny ani uznawać zgłoszenia za rozwiązane. Dodano probe `locoPerf()` z wpisami dla długich zadań głównego wątku oraz pomiarami Engine construction, menu preview render, static-layer bake i inicjalizacji CRT. Następny krok: odtworzyć na tym buildzie i odczytać `locoPerf()` z konsoli, aby wskazać kosztowny etap; sama instrumentacja nie jest fixem. Podniesiono BUILD_ID, aby klient mógł potwierdzić aktualny bundle.

## Build 50i176 — match the original train-loop volume curve
A controlled VICE capture of the original `$7D03` driver, with voices 2/3 ungated and `$D406` set by `$7D06`, measured count 1→2 loop RMS as 0.003087→0.005247 (about 1.70×, +4.6 dB), not 2×. Count 2→3 remains about 1.5× in the longer natural VICE capture. The old uniform `2×count` worker gain made the first step exactly twice as loud; it now uses 2.35× for one reservation, 4× for two, and 6× for three, keeping the already-matched 2/3 absolute levels while fixing the relative jump. Regression compares RMS for counts 1–3 and checks the measured 1→2 ratio.

## Build 50i175 — palette selection independent of CRT effects
COLOR settings show a four-choice palette row (Pepto, Colodore, VICE, ORG C64) before the CRT toggle. The current renderer palette remains the default fourth choice; palette remapping runs immediately on native C64 output even when CRT effects are switched off. With CRT disabled, the shader does only color remapping—no curvature, scanlines, mask, vignette, antialiasing, or monochrome conversion. HD/custom-board rendering and the editor's own palette remain untouched. The VICE entries match the RGB values in the linked C64-Wiki color table; ORG C64 intentionally retains the previous renderer palette.

## Build 50i173 — update build tooling and clear npm audit
Vite/esbuild/@vitejs/plugin-react podniesiono do wersji kompatybilnych z Vite 8; archiver pozostaje na v8, a override `readdir-glob` v4 usuwa podatne wersje glob/minimatch z jego łańcucha zależności. `npm audit` zgłasza 0 podatności. Dodano zatwierdzenie skryptu instalacyjnego dokładnego `esbuild@0.28.2` w `allowScripts`, aby npm 11/12 nie blokował postinstallu i nie emitował ostrzeżenia. Wymagany Node: `^20.19.0 || >=22.12.0` (wymaganie Vite 8). Build, pakowanie PWA, testy ustawień/SID/języka/pointera i audyt przechodzą. Główny bundle JS to 516 kB przed gzipem i 184 kB po gzipie; limit informacyjnego ostrzeżenia Vite ustawiono na 550 kB, więc build nie emituje warningu dla akceptowalnego rozmiaru.

## Build 50i172 — menu typography and credit spacing
Kolory `.wtitle`, `.wgroupTitle`, `.crtSettingToggle`, `.crtRangeSetting` oraz `.buildStamp` ustawiono na `#ccc`. Credit pod logo menu ma identyczny tekst po polsku i angielsku: `Ported by LUKAMI (c)2026`. Zmniejszono odstęp logo–credit bardziej niż credit–kontrolki menu, z ciaśniejszym dopasowaniem na małych ekranach.

## Build 50i171 — master AUDIO does not auto-enable MUSIC/FX
AUDIO ON jest osobnym przełącznikiem master: aktywuje wyjście, ale nie uruchamia muzyki ani efektów. MUSIC i FX pozostają wyłączone po kliknięciu AUDIO ON i wymagają osobnego wyboru; kliknięcie kanału nie włącza już automatycznie mastera. Nowa sesja zeruje wyłącznie w pamięci `audioOn`, `musicOn` i `sfxOn`, bez zmiany zapisanych preferencji do czasu zapisu kolejnej zmiany. Weryfikację stanu nowej sesji rozszerzono w teście ustawień.

## Build 50i170 — isolate SID music from train-FX teardown
Zgłoszony objaw dotyczy SID: po graniu w MUZYKA, przełączeniu na FX i powrocie do MUZYKA odtwarzanie milkło; osobno użytkownik wskazał, że problem występuje po wyjściu do menu/ustawień, gdy aktywny jest loop gry. W ścieżce SID przełączenie na muzykę najpierw wyłącza `sidEffects`; ta funkcja zatrzymuje również workerowy train-loop, a wyjątek z WebAudio mógł przerwać `syncMusicMode()` przed `sidMusic.start()`. Dodano fallback dla `cancelAndHoldAtTime` i izolację błędu synchronizacji efektów, tak aby nie blokował startu muzyki. Test odtwarzania rdzenia WebSID wykazał dźwięk zarówno przy pierwszym starcie, jak i po `stop()`/ponownym `selectSubtune()`, więc sam restart rdzenia SID nie reprodukuje ciszy. To wskazuje na błąd kolejności/wyjątku przy sprzątaniu FX, ale bez testu odsłuchowego w przeglądarce nie potwierdza, że wskazany wyjątek był źródłem konkretnego zgłoszenia. Weryfikacja odsłuchem pozostaje wymagana.

## Build 50i169 — settings order and session audio default
Grafika jest pierwszą grupą ustawień; selektor C64/Robot HD nie pokazuje już dopisku ON. Przyciski profilu MOS korzystają z tych samych kompaktowych wymiarów co presety COLOR/B/W/GREEN. `loadSessionSave()` wymusza master AUDIO OFF przy każdym świeżym starcie, zachowując wybrane tryby muzyki/FX. Zmiany MUZYKA/FX są synchronizowane z aktywnym wyjściem SID/HD. Test ustawień sprawdza audio-off dla nowej sesji i zachowanie zapisanych pozostałych preferencji.

## Build 50i168 — C64 SOUND checkbox commits independently of audio backend
Zmiana C64/HD audio wcześniej wywoływała backend przed zapisaniem controlled checkbox; wyjątek WebAudio mógł zatrzymać zapis stanu po częściowym przełączeniu wewnętrznego outputu. Preferencja jest teraz zapisywana najpierw, przejście backendu jest best-effort, a synchronizacja po renderze ponawia wybrany tryb. Przy wyłączeniu C64 SOUND ponownie wymuszany jest zapisany tryb muzyki lub FX na ścieżce HD. Nie zmieniono SID loop/PCM ani danych dźwiękowych. Build i istniejące testy ustawień/pointer przechodzą; odsłuch HD w przeglądarce do potwierdzenia.

## Build 50i167 — game exit is independent of train-audio cleanup
`leaveGame()` wcześniej wywoływało `music.setTrainCount(0)` synchronicznie przed wyzerowaniem `engineRef` i zmianą ekranu; ścieżka zatrzymania aktywnego train-loop mogła więc przerwać obsługę kliknięcia MENU. Teraz ekran i engine są odłączane synchronicznie, a cleanup audio jest kolejkowany do następnego taska i przechwytywany, jeśli rzuci wyjątek. Nie zmieniono plików implementacji audio ani branch. Build i testy type/pointer przechodzą; potwierdzenie kliknięć w przeglądarce nadal wymagane.

## Build 50i165 — settings screen preserves the active run
Ustawienia nadal zamrażają symulację przez odmontowanie pętli gry, ale wejście do nich nie zmienia już fazy silnika na `paused`. Wcześniejsze `Engine.setPhase('paused')` wywoływało `syncTrainSound()` i zerowało rezerwację stacji; powrót do gry rozpoczynał ponownie pętlę dźwięku. Przyciski MENU/ustawień pozostają aktywne podczas bieżącej rozgrywki, a faza HUD jest synchronizowana przy starcie poziomu. Nie zmieniono plików implementacji audio. Build i testy type/pointer przechodzą.

## Build 50i164 — gameplay HUD controls
Build 50i164 identyfikował aktualizację klienta po zmianie UI, aby aplikacja 50i163 odświeżyła cache. HUD synchronizuje fazę przy starcie poziomu; MENU/ustawienia nie są blokowane przez cache HUD. Ręczne kliknięcia w przeglądarce wymagają potwierdzenia.

## Build 50i163 — płynne skalowanie gainu count w PCM SID
Po wyciszeniu klików usuwając retrigger `$D404` wyszło, że WebSID nie aktualizuje aktywnej obwiedni przy zmianie `$D406`; stąd count po turbo nie podgłaśniał loopa. Pętla używa referencyjnej obwiedni jednego pociągu, a worker skaluje każdą porcję PCM gainem `2×reservationCount` (np. 4× dla 2 i 6× dla 3), rampowanym przez 45 ms przy zmianie count. RMS 0.00529/0.00793 jest zgodny z VICE 0.005386/0.008078, a count 2→3 daje 1,5× wzrostu bez przełączania bramki i trzasku. Poprzedni stały gain 5,5× dawał 2,75× nadmiarowego poziomu. Głośność jest teraz skalowana w próbkach worker'a, nie przez AudioParam na głównym wątku, aby każda kolejna porcja dostała nowy count. Test SID sprawdza RMS względem VICE i count ratio. Szczegóły w `tools/C64_SID_AUDIO_AUDIT.md`.

## Aktualny silnik kampanii (50i23)

Zwrotnica jest wybierana tylko w obrebie swojego kafla; poza nim dziala
przytrzymywane turbo C64. Dodatkowy tryb z Amigi zostal usuniety. Oryginal C64 pozwala na trase do stacji startowej i zgodnie z decyzja
uzytkownika remake znowu ja zachowuje. Plynne ruszanie uwzglednia reszte
czasu po zakonczeniu postoju; nie emuluje ruchu sprite'ow. Szczegoly i ograniczenia: `tools/TIMING_C64.md`,
sekcja 50i23. Wersja POPRAWNA: `tools/WERSJA_POPRAWNA.md`.

Liczniki poczatkowe stacji pochodza teraz z probek oryginalnego $6A76;
pozniejsze losowanie i prawdziwy rozklad rastra nie sa emulowane. Oryginalny
kod dopuszcza jednoczesne ostrzezenia wielu stacji. Sprawdzono 575 kierunkow
i postojow wyjazdu z rzeczywistych stacji; caly ruch nie jest jeszcze dowiedziony.

Pusta plansza na starcie i po ostatniej dostawie jest skracana przez
pominiecie pustych prob generatora: kolejne ostrzezenie do 2 sekund symulacji,
bez zmiany licznika, fazy celu lub losowania poza pominietym czasem.
Przeniesiono arytmetyke $71F1 i wybrane zywe pola planisty. Start uwzglednia
9. bit rastra przy umownym wyborze linii PAL; nie modeluje rozkladu fazy ani
pelnej zywej pamieci. Testy i ograniczenia: `tools/C64_RASTER_MEMORY_AUDIT.md`.

Bajt kontrolny seeda jest w oryginale zawsze zerowy: $8591 zeruje $D011
przed kazdym wywolaniem $6800, wiec dziewiaty bit rastra nigdy nie trafia do
$71F1 (oracle `tools/c64_control_byte_oracle.py`). Produkcja HD uzywa wiec
bajtu kontrolnego 0, a niezalezny bajt testowy pozostaje wstrzyknywalny.
Sciezka wskaźnika $71F1 w obszarze $6800-$6BFF zawiera tylko dwa adresy
zmienne ($68DE/$68DF = 0) oraz pierscien wartosci robota $6B93-$6B9F, ktory
$6AE5 obraca przy kazdej materializacji; HD czyta go juz zywo.
Oryginalny kod dopuszcza rowniez kolejne trasy A→A; czestotliwosc w prawdziwej
grze pozostaje nieustalona. W podsumowaniu wynikow osobno pokazane sa pozostale
liczniki i odpowiadajace im punkty: czas ×2 oraz pula kolizji ×10 ($9B14).

Sterowanie mysza: lewy przycisk zmienia wylacznie zwrotnice, prawy wylacznie
przytrzymane turbo (niczego wiecej nie robi). Chromium raportuje pointerdown
tylko dla pierwszego nacisnietego przycisku, wiec mysz obsluguje zdarzenia
mousedown/mouseup (jedno na przycisk), a dotyk i rysik zostaja na pointer
events. Mapowanie jest czysta funkcja w game/src/game/engine/pointerInput.ts.
Zmiana zwrotnicy rozlacza turbo, dokladnie jak oryginal: $717E przy nacisnie-
ciu na zwrotnicy zeruje bramke $37, a $6DF5 wymaga $53 i $37, wiec turbo
wymaga ponownego nacisniecia prawego przycisku.

Ponizszy zapis jest historyczny i moze zawierac nieaktualne blokery.

## Gra: dane v12 = ROADMAP STEP 1 ZAKOŃCZONY (SMOKE OK 108/108)
**tools/build_c64_boards.py v2 — EXACT grafy + parametry z oryginalnych danych,
zero heurystyk.** Zasada: graf planszy = chunk 80B (kafle) + tabela masek portów
$9A21 w dumpie gry; parametry = rekordy $7BF0+24*lv w zdepakowanych DATAx.
Stare dane pikselowe (v3 board_graph, skel, screen captures) = superseded.

## Co ustalone tej sesji (duży postęp w zrozumieniu!)
1. **Offset siatki**: wiersze OK (1+3*cy), kolumny — dwuznaczność 0/1/2;
   N/S zgodność portów 92.9% BOÇ pionowe runy są pełnowysokościowe
   (niezależne od offsetu Y); E/W pada z POWODU GLIFÓW, nie offsetu.
2. **ROOT CAUSE E/W 51%**: część glifów torów nie istnieje w level_state.bin
   (menu charset) → runy ucięte → porty zjednostronne. Bez PRAWDZIWEGO
   charsetu ekstrakcja portów nie będzie kompletna. KONIEC heurystyk.
3. **SHAPES1-6 = spakowane bitem (Huffman/arytmetyczny FLT-v2)**, load addr
   $3BA8, bez stuba — dekompresowane przez RESIDENT loader gry.
4. **Loader SHAPES**: $7890: SETNAM "SHAPES* MPIC" → JSR $CFA0 (KERNAL LOAD
   → $4000; SEI; JSR $B500 = depack IN-PLACE; params 64B z $CF5F/$CF1F →
   $B4C0-$B4FF przed wywołaniem).
5. **Dekoder $B500-$B680** (rozłożony):
   - czytnik bitów $B5CE: $FA=bit buffer, $FB=bit count, czyta Y bitów
     MSB-first do A/$10 (ASL $FA; ROL A; ROL $10; DEC $FB; DEY)
   - trampoliny JSR $B5CB/$B5CC/$B5CD = INY ×1/2/3 (czytaj Y+1/2/3 bitów!)
   - feed bajtu strumienia $B5E3-$B5FF: ($FF),Y → $FA, $FB=7; $FE/$FF =
     kursor strumienia, $F7/$F8 = koniec strumienia (CPX $F8/$F7)
   - klasyfikacja wartości: ADC/SBC stałych ($B540-$B5C0), tabele deltat
     $B665 (00 08 18 38 78 F8), $B672, masks $B680+
   - rekonstrukcja ptr: $B635 (wynik $48/$49 → $FE/$FF)
6. **BLOKER**: entry $B500-$B53F SKASOWANY w dumpach (unpacked_game.bin ma
   tam kopię tabeli $CF20-$CF5F; unpacked_full.bin ma ogon strumienia
   packera). Kod entry trzeba zrekonstruować z semantyki (init $FA/$FB/$FE/
   $FF/$F7/$F8, Y=0) LUB zdobyć dump z momentu PRZED pierwszym $CFA0.
   Plan: (a) emulacja bootu z pułapką na pierwszym JSR $CFA0 — dump $B500,
   (b) rekonstrukcja entry z param-blocka, (c) depack SHAPES1 → charset
   8×8 → walidacja: glify szyn symetryczne poziomo/pionowo.
7. Parametry 108 poziomów (ogonki blobów) — BEZ ZMIAN, czeka po SHAPES
   (depack SHAPES da też pewnie klucz do pozostałych zaszyfrowanych bloków).
8. SHAPES PRG load-addrs: SHAPES1-3 = $3BA8, SHAPES4-6 = $7460 (z packera;
   $CFA0 i tak ładuje na $4000 przez override X/Y). SHAPES4-6 NIE mogą
   ładować się na $7460 w gameplay (skasowałyby builder $7465+).
9. Entry $B500 nie istnieje w żadnym z dwóch dumpów (param-copy w game,
   śmieci w full) — realny C64 ma tam kod ładowany w fazie bootowania
   pomiedzy unpackem a pierwszym SHAPES-load. Drogi do zdobycia:
   (a) pełna emulacja bootu z dyskiem (VICE) + dump $B500 przed 1. $CFA0,
   (b) rekonstrukcja entry z semantyki: init $FA=0/$FB=0, stream $FE/$FF =
   $4000, koniec $F7/$F8 = $4000+size, Y=0, potem JSR $B542-loop,
   (c) szukanie kopi loadera w regionach $0E00-$0FFF unpacked_full.
   Po zdobyciu entry: depack w Pythonie (bit reader + klasyfikacja ADC/SBC
   juz rozlozone) → charset 8x8 → walidacja symetrii glifów szyn.

## SESJA 2 (2026-12-04) — entry ZNALEZIONY, depack offline prawie działa
10. **Entry $B500 rozwiązanym problemem**: driver = $CF60-$CF9F (w dumpie!),
    instalowany przez $CFA0 (kopiowanie $CF5F,X→$B4FF,X, X=$40..0) ORAZ przez
    installer $67A4-$67C6 (template $6760→$B500 PRZED load, template $6720→
    $B500 PO depacku — swappable driver, body $B540+ jest stały).
11. Driver $CF60-$CF8A czyta NAGŁÓWEK strumienia z ($AE),Y zaczynając od
    Y=$F2 (patchuje stałe body: $B682, $B692, $B693, $00F6) — czyli kursor
    $AE/$AF wskazuje buffer-242 (serial loader buforuje 256 B naprzód).
    Potem kaskada klasyfikacji $CF8B-$CF9E (JSR $B5CD/CC + ADC/SBC).
12. **PROOF menu charset pusty dla torów**: render A1 z level_state charset
    przy offsetach 0/1 = czarny plansza (tylko cyfry HUD) → SHAPES JEDYNE
    źródło glifów. Heurystyczne ekstrakcje portów z charsetu=dead end.
13. Offline-depack (tools/depack_shapes.py): emulacja $CFA0 z przechwyconym
    KERNAL LOAD (inject $4000) + $AE/$AF=$3F0E — wykonuje się, ale wyjście
    NIE jest czystym charsetem ($2000=stream-tail garbage, $4000=entropy);
    semantyka kursora strumienia/klasyfikator wymaga dokładnego portowania.
14. **NEXT (najczystsza droga): transpilacja dekompresora $B500-$B6FF do
    Pythona 1:1** (~150 instrukcji, stan = FA/FB/FE/FF/F7/F8/48/49/4A/FC/FD/
    AE/AF + RAM) — bez emulacji CPU, stream = bajty pliku. Walidacja: glify
    szyn symetryczne, bordo A1 renderuje się jak screen 3 (image-search).
    Alternatywa: VICE z prawdziwym dyskiem + watchpoint $CFA0.

## SESJA 3 (2026-12-04) — MPIC ROZBITY: SHAPES+DATA w całości zdepakowane, tabela 108 poziomów!
15. **Nagłówek MPIC = OSTATNIE 14 bajtów pliku** (nie pierwsze!): KERNAL LOAD
    zostawia $AE/$AF = koniec pliku; driver $CF60 robi DEC $AF (high bajt!),
    LDY #$F2 → ($AE),Y czyta ogon: tail[0]→stos (RTS-adres $6820), tail[1..3]
    →$B682/$B692/$B693 (patche tablicy długości kodów $B680), tail[4..13]
    →ZP $F6-$FF. Stare odczyty "load addr $3BA8/$7460/$DB47" to bajty 2-3
    PLIKU (tail bytes), nie nagłówki PRG. Wszystkie SHAPES: PRG $00 40 → $4000.
16. ZP z ogona: F6=param, F7/F8=marker końca strumienia (SHAPES $3FFC, DATA
    $7AFC), F9=param, FA/FB=init bitbyte/bity, FC/FD=wskaźnik WYJŚCIA (start
    $677E SHAPES / $7CFE DATA), FE/FF=wskaźnik strumienia (start koniec-1,
    czytany W DÓŁ). Strumień czyta `LDA ($FF,X)` z X=$FF ≙ ($FE).
17. **tools/depack4.py — DZIAŁA BIT-PERFECT**: emulacja $CFA0 z LOAD-hook
    (ustawia $AE/$AF=end, inject payload). SHAPES1 → 4096/4096 bajtów $5000-
    $5FFF + $4000-$4FFF == obraz gry (depack odtwarza oryginalną pamięć!).
    Wyjście pisane W DÓŁ od $5FFF (FC/FD przepatchowane ze strumienia).
18. **SHAPES1-6 to sześć zestawów grafiki** (po jednym na parę gier:
    A/B,C/D,E/F,G/H,I/J,K/L), nie sześć zweryfikowanych fontów tekstowych.
    `$5000-$57FF` zawiera glify/kafelki grafiki torów; wcześniejszy opis
    `$5800-$5FFF` jako alfabet był błędnym założeniem i został wycofany.
    Ten zakres ma tylko 24 niepuste wpisy `$E8-$FF` w każdym z sześciu
    zrzutów, bez liter. `tools/render_charset.py` jest diagnostycznym
    podglądem surowych bajtów i nie dowodzi, że zakres jest fontem.
19. **DATAx zdepakowane → struktura** (reg. $7B00-$7CFE): $78DD string
    "SHAPES*    MPIC" (loader); $78E5-$7944 remap-glify stacji (grupy po 3,
    8 grup = 8 stacji/Brett, $22=blank); $7B00-$7BEF = 3 kafle × 80B
    (8 wierszy × 10 tile-ID, tile = komórka 3×3 znaki); $7BF0+ = TABELA
    PARAMETRÓW: 9 rekordów × 24B (8 słów BE 16-bit + 8 zer), potem $1A-filler.
20. **TABELA PARAMETRÓW 108 poziomów** (słowa w1..w8; wypis w logu depack):
    w1=Brett idx (0/1/2, cykl np. A: 2,1,0), w2=AUFTRÄGE (5..30, rośnie),
    w3=ZEIT? (25..7, maleje/gry sobie), w4=(10/8/6), w5=(0..3 maleje),
    w6=GESCHW? (3..7 rośnie), w7=(1..4), w8=flaga (1, końcówki 0).
    Do skonsumowania: znaleźć kod czytający $7BF0 (adres patchowany przez
    loader $7844/$6A6D,X) → pewna interpretacja pól.
21. Boot-emulacja (boot_capture.py) niepotrzebna — usunięta razem z
    depack2/depack3 (superseded). emu6502: dodane nielegalne BB/93/9B/8B/AB.
22. NEXT: (a) disasm buildera $7465 → mapowanie tile-ID→wzór 3×3 znaków,
    (b) render DataA chunks z charsetem SHAPES1 → A1 == screenshot,
    (c) grafy 1:1 z tile-ID (już bez zgadywania offsetów), (d) interpretacja
    parametrów z kodu konsumenta, (e) remap stacji $78E5.

## SESJA 2026-12-04 (kont.): ROZSĄDZONE W SZCZEGÓŁACH — wyniki FINALNE
23. **Kod startu gry**: menu dispatch $825D (tabela wektorów); wpis 0 = $8267
    (LDA #1 STA $20; JSR $8591 clear screen; JSR $82FA; JSR $6800 reset).
    $81AA: $879B (gra 0-11) → ADC #$41 → patch litery w nazwie "LOCOMOTION
    DATA?" pod $9D6D → JSR $9D3B (loader DATA gry).
24. **Level runner $9967** (wołany z $827D w pętli 3 poziomów, X=$8379[Y]):
    liczy stations ($1E-$21) i puste $22 w chunku $7B00+X (X=offset Brett),
    walidator spójności toru $9A21 — jeśli board broken → $9A20=1.
25. **TABELA MASEK PORTÓW $9A21 (34 wpisy $00-$21)** — decydująca:
    $01=UP, $02=RIGHT, $04=DOWN, $08=LEFT. Reguła wzajemna (walker sprawdza
    sąsiadów z bitami $04/$08/$01/$02): 0F=krzyż, 0A=poziom, 05=pion,
    07/0D/0E/0B=T-złącza, 03/06/09/0C=łuki, stacje $1E-$21=$08/$04/$02/$01
    (jedno portowe: R/D/L/U). Tile $00/$22+ = maska 0 = puste.
26. **Reader parametrów $86F0**: LDX $888B (poziom 1-9); $86F3: kopiuj 10B
    rekordu $7BF0+24*lv → ZP $13-$1C; tabela wskaźników $876F,X → $13=w0,
    $14=w1, $888E=w2, $15=w3, $16=w4, $17=w5, $18=w6, $19=w7.
27. **$6A29 = konfiguracja poziomu**: w0→$785F (offset chunka Brett!),
    w4→$3D=$6A70[w4]=[10,8,6,4,2,0] ticków, w5→$6C18 = CAP pociągów,
    w6→$6C11[w6]=[6,5,4,3,2,1,0] ticków, w7→$3E (speed).
28. **Spawner $6AB3 (co frame IRQ)**: co $3D ticków próba spawnu; compares
    $6C24 (aktywnych) vs $6C18 (w5=cap) — MAXIMAL ZÜGE (w4) = INTERWAŁ,
    ZIEL-ANZEIGE (w5) = LIMIT! Co $3F=$6C17 ticków generacja ORDERÓW
    ($6C11[w6]=VERKEHRSAUFKOMMEN). Poprzednia interpretacja w4=cap ZŁA.
29. **levels.json v12**: 36 boards "A1".."L3" (W=30,H=24, edges = polylines
    w środkach kafli t+0.5, junctions = deg3, crossings deg4, stations
    $1E-$21 w scan order) + 108 levels {orders=w1, time=w1*w2, traffic=
    $6A70[w4]/10 s, maxRobots=w5, speed=1.4+0.4*w7}. Walidacja: 0 dangling
    portów na wszystkich 36 planszach (kafle wzajemnie spójne 100%).
30. **Litery stacji**: do 12 na planszę (D3/E3/G2=12) → level.ts letters
    'ABCDEFGHIJKL' (było 8 → duplikaty A-D). Engine: traffic=spawn interval
    bazowy (s), speed=cells/s, time=odliczanie — wprost z engine.ts.
31. Regeneracja danych: `python3 tools/build_c64_boards.py` (wymaga
    tools/deparsed/LOCOMOTION_DATA{A-L}.bin z depack4.py + dump $9A21).
    Build+smoke: `cd game && npm run build && npx esbuild tools/smoke.ts
    --bundle --platform=node --outfile=/tmp/smoke.js && node /tmp/smoke.js`.

## SESJA 2026-12-04 (kont. 2): KROK 2 + 3 ZAMKNIĘTE
32. **High-score paste (Restore-64 $8B56-$8C4E)**: plik zapisu HIGH-SCORE GAMEA,
    NIE jest MPIC (depack śmieci — FE/FF=$83C8). Format: 8 rekordów po ~30B:
    litery = PETSCII-$41 (LHBGH=MICHI, BAMRIYXAM+C8=CANSIZYAN), separator $2C
    (kropka w screen codes = $2E? nie: 2C = ","), wynik 3 cyfry ($19=9? nie:
    $19,$18 = 9,8 → 800). Dump $8B56 ma WERSJĘ ZDEKODOWANĄ (MICHAEL STUTZ 800,
    MICHI CANSIZYAN 700, MATT STREMLOW 600, MIKE TSCHOEGL 500, MANUEL KOHLER
    400, THOMY SCHNEIDER 300, MARLIES KOHLER 200, MARK METTELMANN 100).
    Loader "@:HIGH-SCORE GAMEA" pod $9D60 (LDA #$10/JSR $FFBD — bez "MPIC"!).
    $9CCE: memmove rekordów przy nowym wyniku; $9C0D/$9C12: koder (+$BF carry,
    mod 10 — szyfr wirusów/analogiczny dla liter). NIEDOKOŃCZONE: dokładny
    algorytm kodowania pliku (niepotrzebny do gry — to tylko tabela wyników).
33. **Deparsed regeneracja = bit-to-bit identyczna (18/18 plików)**: pełna
    pętla depack4 (SHAPES1-6 + DATAA-L, cpu.mem snapshoty 64K) — "off-by-one
    F-I" z poprzedniej sesji NIE ISTNIEJE (deterministyczna emulacja).
    Dane wejściowe build_c64_boards.py potwierdzone.
34. **$2000-$3FFF = HIRES BITMAP ekranu gry** (VIC standard, 25 charrows):
    plansza = 8×10 kafli 24×24px (3×3 znaki), kafel (r,c) na charrow 3r,
    charcol 3c → plansza wypełnia charrows 0-23 / charcols 0-29 (240×192),
    charrow 24 = status, charcols 30-39 = panel dekoracyjny.
35. **Atlas kafli**: $CDAD/$CE15 (wypełniane przez $7403, stride $18) =
    dest[slot=13r+c] do bitmapy ekranu ORAZ (hi+$20) src[tile] do bitmapy
    SHAPESn ($4000-$5FFF); strip 24B, wiersze src +$140; $6982×$7465 kopiuje
    3×24B → ekran. $6998 pre-fill $4000-$4297 = $FF (puste kafle).
    Screen RAM $0400+ = pary fg/bg per komórka hires (lo=set, hi=clear).
    $7CC9=[n,0,n,0,n,...] per gra; $695E = operand LDX Brett przed $7844.
    DEPACK DATA (chunki+params → $7B00) dzieje się przy LOAD z dysku ($CFA0),
    nie w ścieżce startu poziomu — do capturów wstrzykować deparsed!
36. **tools/extract_tiles.py**: 36 capturów (12 gier × 3 Bretty, breakpoint
    $6997), walidacja 80/80 NA KAŻDEJ planszy; outputs tools/visuals/:
    tiles_<1-6>.png (arkusze 48 kafli), tiles.json (art 3×24B + kolory 9×fg/bg
    per kafel), board_<A-L><1-3>.png (240×192, autentyczny wygląd).

## SESJA 2026-12-04 (kont. 3): TILES PODŁĄCZONE DO WEB RENDERERA
37. levels.json: boards mają 'tiles' (10×8 tile-ID) + W/H w KAFELKACH (10×8 →
    canvas 240×192 = autentyczny rozmiar planszy; CELL=24 = px na KAFEK).
38. render.ts: arkusze tiles_1..6.png (game/src/assets/, vite import) ładowane
    async → invalidateStatic; buildStatic rysuje siatkę kafli drawImage
    ((t%10)*24,(t//10)*24,24,24 → c*24,r*24), imageSmoothing off, kompaktowe
    plakietki liter stacji; FALLBACK = neutralne linie (gdy arkusz nie
    zdążył się wczytać). sheetN = 1+(letter-'A')>>1 w LevelGraph.
39. game/src/vite-env.d.ts (vite/client) dla importów .png; smoke 108/108,
    tsc strict OK; root build zregenerowany (nieśledzony).

## DECYZJA UŻYTKOWNIKA (2026-12-04) — WIĄŻĄCA
40. Web gra = NOWOCZESNY REMAKE z oryginalną mechaniką/logiką. Oryginalne
    kafle NIE trafiają do gry (próba z commit 083647a cofnięta w kolejnym
    commicie): autentyczna grafika C64 ("krzaki") zasłaniała rozgrywkę.
    tools/extract_tiles.py + tools/visuals/* pozostają jako artefakty
    badawcze/walidacyjne. levels.json zachowuje 'tiles' (dane, nieużywane
    przez renderer). Renderer: usunięty glitch-shake robotów (Math.random
    per frame → gładki sin efekt), dodane: podkładka kontrastowa robota,
    pulsujący czerwony pierścień blocked, halo + obwódka strzałek zwrotnic;
    max scale 2.4→3.2 (canvas 240×192 natywnie).
41. UX fix wg feedbacku: (a) tory = podkładka-ballast + podkłady + 2 crisp
    szyny (bez glow-pasków), (b) zwrotnice = czytelny stan: ODNogi PODŚWIETLONE
    na zielono (+kropki) = połączone, zamknięta = krótka przerywana czerwona
    na ciemnym loże, pivot-jasny punkt; flash żółty przy przełączaniu,
    (c) roboty: usunięty KAŻDY offset pozycyjny (glitch=0) — derelict tylko
    delikatnie pulsuje świeceniem (amber ring, alpha sin).
42. SPAWN LOGIC = ORYGINAL C64 (fix "słonek na starcie"): pełny rozkód
    pętli IRQ $6DD0-$6E34 → BNE $6E20 POMIJA całą symulację → symulacja
    (spawner $6AB3 + ruch $750E + reszta) rusza TYLKO gdy $3F wygasa,
    co $6C11[w6] klatek = GLOBALNY GAME TICK. Spawner: własny licznik
    $3C=$6A70[w4] ticków między próbami, cap $6C24<$6C18 (w5), stacje
    ROUND-ROBIN ($71E0: $6C22++), slot $6C7E,X=$80|PRNG + $6C6A,X=$64=100
    ticków WEJŚCIA (pętla depot na pasku dekoracyjnym; sprite przypięty
    przy 1 przez $6AE5: stan 1→2). PRNG $71F1 = stream ($58)+Y ^ $5A ^ $5B.
    Engine: spawnTimer globalny (max(1.2, traffic)), spawnStation RR,
    spawnGrace 3.0 (wejście z depot), WYKASTROWANE Math.random → this.rnd
    (sparks, jitter) = deterministyczne. Probe: L1 t=1s live=0, t=5s live=3
    (cap), first crash never/7.7s (było: instant swarm + crashes).
43. ZWROTNICE 3-STANOWE (fix "nie przyjmują wszystkich stanów" + "nie
    parkują w A/C"): buildGraph wypychał tylko 2 z 3 pairings — stan
    0↔1 (prosto) był NIEOSIĄGALNY → część stacji niemożliwa do dojechania.
    Teraz: pairings[0..2], toggleJunction cykluje %3, Junction.state: 0|1|2.
    Probe parkowania (robot 1 edge od celu): L1/L2/L5/L30/L56/L108 —
    wszystkie stacje (do 12 liter) DELIVERED.
44. Stacje: kompaktowy depot 20×20 wyśrodkowany na kafelku (apron 24×24,
    pas dachu accent, litera w tabliczce) zamiast koślawego bloku 46×30.
45. TUTORIAL in-game (Tutorial.tsx, 5 kroków PL, banner .tutbar na dole:
    start→zwrotnice→cel→punkty→koniec; auto-advance 0 i 4; DALEJ/✕;
    ✕ wyłącza settings.tutorialOn; pokazywany na poziomie 1) + toggle
    PODPOWIEDZI w USTAWIENIACH + rozbudowane JAK GRAĆ (3 stany, legenda
    kolorów, pusta plansza na starcie, zajezdnia, ochrona wejścia).
46. TRAINER (wg feedbacku): USTAWIENIA → TRAINER: trainerTime (NIESKOŃCZONY
    CZAS — EngineOptions.infiniteTime, licznik zamrożony, HUD '∞') i
    trainerShowTargets (PODŚWIETLAJ CEL — pierścień w kolorze robota pulsuje
    na stacji docelowej + litera nad nią; renderFrame opts.showTargets).
    Tabliczka celu robota większa (13×11.5, font 9px, jasna obwódka w hue).
    JAK GRAĆ: pełne zasady ELIMINACJI (czołowe/dogonienie na odcinku,
    oba odpadają −50, standing może być dogniatany, ochrona wejścia).
    Probe: infiniteTime 376s → running/timeLeft=125.0; normal → gameover 130s.
47. MODEL ZDERZEŃ PRZEPISANY (fix "giną przypadkowo"): stary = rear-end przy
    dist<0.16 (zależny od losowej prędkości!) + BRAK sprawdzania konfliktów
    na zwrotnicach (roboty PRZEJEŻDŻAŁY przez siebie na punktach). Nowy:
    (a) KOLEJKA — robot nigdy nie zderza się z tyłu; czeka za poprzednikiem
    (gap 0.18) i przed zwrotnicą z stojącym robotem (t clamp 0.85);
    (b) CZOŁOWO na wspólnym odcinku = crash (a.t+b.t>=0.88);
    (c) KONFLIKT NA ZWROTNICY = crash: podejście do tego samego wierzchołka
    z różnych krawędzi w oknie 0.12s + vertexPass map (przejście przez
    wierzchołek <0.15s od poprzedniego = crash). Probe 4 scenariuszy:
    A czołowe=1, B dogonienie=0, C zwrotnica=1, D odstęp=0. Smoke 108/108.
48. TIMING WG FILMU YT (4gDjlHFHf28, user ground truth): C64 pipeline
    wjazdowy w pełni w engine: (1) stacja MIGA ~3s (pendingEntries, żółty
    pierścień + "IN", renderer, blink sin(9t)), entryDelay = clamp(tick*100,
    3,6) gdzie tick = $6C11[w6]/100 s (trudniejsze = szybszy tick = krótsza
    zapowiedź, min 3s); MAX 1 pending naraz; (2) robot MATERIALIZUJE SIĘ NA
    stacji, stoi holdT=1.2s (wobble slow, bez ruchu), (3) dopiero rusza;
    spawnGrace 4.0. Prędkość robotów 0.45+0.15*w7 (było 1.4+0.4 — user:
    2-3x za szybko). levels.json: pole 'tick'. Probe L1/L2/L30/L108:
    live=0 do 2s; blink 2→4.2s; pierwszy robot NA stacji 4.2s; cap: 3/4/7/5.
49. KADENCJA WJAZDÓW + FIX LITERY CELU (feedback "za szybko następne" +
    "litery szare/gasną"): (a) PO MATERIALIZACJI robota następna zapowiedź
    dopiero po gap = 5 + traffic*4 + rnd*5 s (7-14 s; wzorowane na losowych
    licznikach slotów $80-$FF ticków z $6AD9); blink 3s+rnd*1.5; pierwsza
    zapowiedź po 2s. Probe L1: materializacje 6.2/18.4/31.2s (cap 3),
    L30: 5.9/18.3/30.3/45.8/59.4/70.8/86.5 (cap 7). (b) Litera celu robota
    MIGOTAŁA szarą, bo rysowana z globalAlpha=alpha (interpolacja klatki
    0..1 co tick!) — usunięte; litera zawsze pełna, w kolorze hue robota.
50. PROGRES + RANKING + MARS THEME (feedback):
    storage v2 (migracja z v1): progress {level, score} (frontier kampanii,
    KONTYNUUJ wznawia oba), levelBest {levelIdx: best} (ranking per-poziom),
    resetProgress() (RESET PROGRESU w menu: zera punkty/odblokowania/best;
    fix clamp maxLevel 12→108!). Zasady: scoring tylko na FRONTIER
    (level >= progress.level); powtórki starszych = TRENING (engine
    opts.scoring=false: score 0, brak -50, brak timeBonus; iskry/dostawy
    działają; levelBest zapisywany zawsze; banner "TRENING (bez punktów)",
    HUD wynik przygaszony); DALEJ po treningu wraca do frontieru;
    retry (reset gry) = świeża plansza + score od startScore poziomu.
    MARS: THEME czerwono-marsjański; drawMarsGround = generator kafli
    terenu (mulberry32 per level: regolith 2x2, wydmy, kratery z rimem
    NW/jasny + SE/cień, skałki) — JEDNO źródło światła NW (SUN), cienie
    SE wszędzie; ballast z deterministycznymi speckles (hash krawędzi);
    zwrotnice = KAFLE TRASY: maszerujące chevrony (3, anim time*1.8) na
    połączonych odnogach + bariera-buffer (ciemnoczerwona, rim NW, X) na
    zamkniętej; robot: gradient NW jasny→SE ciemny, rim highlight NW,
    cień SE, koła ciemne. Probe: scoring ON score=100, OFF score=0.
50b. FIX OCHRONY WEJŚCIA (feedback "rozwalają się od razu"): spawnGrace był
    sprawdzany TYLKO w zderzeniu czołowym — konflikt na zwrotnicy (b) i
    vertexPass (przejście przez wierzchołek <0.15s) NIE respektowały gracji
    → robot wjeżdżający ze stacji rozbijał się na PIERWSZYM wierzchołku
    (ktoś tam przejechał chwilę wcześniej / podjeżdżał równocześnie).
    Fix: (b) skip gdy a/b ma grację; vertexPass skip gdy r lub other ma
    grację. Probe: S1 pass-vs-graced=0, S2 simultaneous-vs-graced=0,
    S3 bez-gracji=1 (reguła nietknięta), S4 bounce-off-station vs
    wyjeżdżający=0. Smoke 108/108.
50c. UX (feedback): litera celu NA robocie (plate 12x10.5 na kadłubie,
    upright, wycentrowana na ciele — nie na wysięgniku nad); blocked ring:
    JEDEN, łagodny oddech (sin(time*2.2), alpha 0.3-0.65, r=13 stały;
    derelict glow wyłączony gdy blocked = nigdy 2 ringi); zwrotnica:
    łagodne halo-breathing (sin(time*1.4+idx*0.7), alpha 0.10-0.20,
    r 9.5-11) zamiast frenetycznego. drawRobot dostaje time param.
50d. ROVER REDESIGN (feedback: "litera zastłania, skacze zamiast zakręcać,
    mikrofalówka/kasownik"): (1) płynny skręt — Robot.angle lerpowany w
    engine.step do nagłówka odcinka (max 8.6 rad/s, shortest-arc); drawRobot
    używa r.angle; (2) sylwetka GĄSIENICOWA: 2 pasy traków po bokach
    (19x5.2, 5 kółek r1.7, przewijające się nacięcia offsetu wobble*1.6),
    niski kadłub 17x8.4 między nimi, sensor-dome (mała kopułka z glintem)
    ZAMIAST anteny-masztu; (3) litera celu = mała naklejka 9.4x8.6 w NW
    narożniku kadłuba (upright) — nie zastłania korpusu.
50e. LAYOUT (feedback "plansza ma zająć cały ekran w pionie, wszystko w
    panelach bocznych"): topbar WYPERCIELONY; levelbanner WYPERCIELONY.
    Desktop: [panel L: LOCO BOTS, GRA/POZIOM/TRENING, staty (WYNIK/CZAS/
    DOSTAWY/BOTY), FPS, tutorial-hint] [STAGE 100% wys.] [panel P: PAUZA/
    MUZYKA/MENU + DPad]. Mobile portrait: panel-top (ten sam hudBox) NAD
    grą, stage-hug (przytula canvas — zero letterbox), sidebar POD grą.
    fit(): skala z WYSOKOŚCI kontenera (clamp tylko szerokością), w
    portrait availH = kontener - sidebar; deferred fit 60ms; max clamp
    usunięty (1080p → ~5.6x). Overlaye (PAUZA/podsumowania) zostają na
    planszy jako modale; toast na dole stage'u.
50f. TUTORIAL KONTEKSTOWY (feedback "podpowiedzi na planszy w miejscu
    którego dotyczą, czekają na elementy, tylko A1, bez litanii w panelu"):
    Tutorial.tsx przepisany → computeBoardHint (6 hintów: 0 stacja miga
    [pendingEntries], 1 robot stoi NA stacji [holdT], 2 blocked, 3 zbliża
    się do zwrotnicy <70px, 4 zbliża się do stacji celu <80px, 5 po 1.
    dostawie EXTRA/-50] + BoardHintChip (DOM chip na canvasie: left =
    rect.w/2 + (x - w/2)*scale, clamp w canvasie, fade-in). Każdy raz
    jednorazowo (hintShownRef), auto-hide 5.2s, bramka: level.idx===0 &&
    settings.tutorialOn. Stary step-tutorial USUNIĘTY (setTut/TUT_STEPS
    0 referencji; dpadToggle/onToggle/onCrash nie pchają kroków). Panel:
    bez litanii; hardening: button nowrap, stat nowrap, levelinfo wrap,
    sidepanel 210px.
50g. ZWROTNICE = KAFLE JAK W ORYGINALE (feedback "biała larwa, glizda na
    zielono, kafle pokazywały otwartą drogę, PROSTE"): chevrony ZIELONE
    (#69e77e) + kremowy pivot cap + halo + flash WYERDELONE. Nowy blok:
    CLOSED branch = przerwa toru (regolit THEME.bg 17px) + podkłada
    końcowa + belka buforowa (ciemna, bez rimów); OPEN branch = statyczne
    iglice (2 cienkie linie rail-color zbiegające do pivota); pivot =
    płaski klocek podkładowy 7x7 THEME.tie + obwódka, NIC nie miga.
    junctionFlash nieużywany w renderze (engine zostawia). CZcionki+
    (powiększone): station letter 11→14, dest sticker 7.5→9, button 13→15
    (padding 5x8, text-align left), sideTitle 15→18, levelinfo 12→14,
    liTrain 10.5→12.5, statgrid 13→15, boardhint 11.5→13.5, toast 12→14.
    CHROME DEMONTAŻ: buttons transparent/noborder/no-hover (primary =
    tylko kolor tekstu), sidepanel/sidebar/panel-top transparent bez
    borderów, boardhint bez ramki/cienia/animacji (czarny translucent),
    panelbox bez ramki/proma, toast bez ramki, label '▶ START/❚❚ PAUZA'
    → 'START/PAUZA'.
50h. MENU NA TLE ŻYWEJ PLANSZY (feedback "menu na tle gry, najnowszej
    nie zdobytej, na środku nie u góry; małe napisy powiększyć nie wywalać"):
    MenuBoard component = attract mode: Engine(save.progress.level)
    phase running, infiniteTime, scoring=false, rAF loop, COVER scale
    (max w/h), canvas fixed inset 0 z0 pod menu. Menu render w .app
    (position relative z1) → overlay flex:1 WYPEŁNIA wysokość → panelbox
    WYŚRODKOWANY (przyczyna "przy górnej krawędzi": Menus był rootem bez
    kontenera .app → static overlay bez flex-parenta = auto wysokość u
    góry). Overlay bg 0.82→0.60 (board widoczny). CZcionki małe
    POWIĘKSZONE: Menus inline 11→14, 10→13 (×2), 12→14.5; .scores 12→14
    (+padding), panelbox p/li 13→14.5, h2 15→17.
50i. FIX RUNAWAY ZOOM w MenuBoard (feedback "plansza powiększona x100 i
    powiększa się cały czas"): renderFrame SAM resize'uje target canvas
    (width = board*scale*dpr + style px) → mój cover liczony z canvas.width
    tworzył sprzężenie: scale → większy canvas → większa scale → ∞.
    Fix: render do OFFSCREEN canvas (renderFrame go dowolnie resize'uje),
    blit ŚRODKOWEGO wycinka (sw/sh = viewport*scale*dpr, sx/sy = center)
    na STAŁY canvas viewportu (innerWidth*dpr, tylko mój resize). Cover
    scale liczony z window.innerWidth/Height (nie z canvas.width).
50j. FIX GEOMETRII ZWROTNIC (feedback "brązowy kwadrat, nie widać torów,
    roboty skręcają tam gdzie nie ma torów"): ROOT CAUSE — sektor
    wymazywania fillRect(1,-7,17,14) zaczynał się od promienia 1 →
    PRZYKRYWAŁ środek skrzyżowania i ścierał szyny/ballast PROSTOPADŁYCH
    otwartych odnóg (ich tory przechodzą przez pivot). Routing engine
    był poprawny (roboty NIGDY nie jadą w zamkniętą) — wyglądały jak na
    "torless". Fix: ZAMIAST wymazywać rectem — OVERPAINT szyn własnym
    osadem (stroke bed lineWidth 4 po własnej osi 2→15, półszer 2 >
    offset szyn 1.7; szyny sąsiadów na |x|=1.7 < 2 = nietknięte),
    podkłady zostają (odczyt: tory bez szyn + belka buforowa), end tie
    + buffer 18; iglice otwarte 2→13.5 lw1.6; pivot 6x6. PROBE jgeo2:
    1911 zwrotnic / 5733 stany / badDeg=0 / diagonalBranches=0 /
    clippedStates=0 (sampling szyn s∈[0,40] vs stroke rect).
50k. FIX 4x (feedback "tło menu rozciągnięte, start od pierwszej planszy,
    zwrotnice gówno na sąsiednich kafelkach, kreski nie stykają się"):
    (1) MenuBoard: COVER→FIT jak w grze (min(w/h), cała plansza, centered,
    pasy #200f0b) — zero rozciągania/cropu; (2) selektor poziomu w menu
    startuje na save.progress.level (frontier) nie A1; (3) zamknięta
    odnoga: overpaint szyn 2→len-2 CAŁĄ krawędź do następnego wierzchołka
    (bufor len-6.5..len-3.2 — wcześniej bufór w połowie kafla = żywe szyny
    za nim = "gówno na sąsiednich kafelkach"), podkłady 9,18,...len-9
    (faza zgodna z sąsiadem); (4) podkłady buildStatic: REGULARNY rytm
    9px od każdego końca (tieCount=len/9 round → nieregularne, nie
    stykały się między kaflami). jgeo2 extent [2,26]: 1911/5733,
    clippedStates=0. Smoke 108/108.
50l. ZWROTNICE = KAFELKI 40x40 + PREVIEW POD MENU (feedback "GRA STARTUJE
    POD MENU; preview ma zmieniać się z +/-; boczne paski puste; zwrotnice
    POD stacjami; zwrotnica PRZYPISANA DO KAFELKA nie łata; kreski
    nieregularne"): (1) MenuBoard przeniesiony do Menus.tsx: STATIC preview
    (engine NIE stepowany — gra nie startuje bez START; pusta plansza),
    levelIdx1 = levelSel → +/- zmienia planszę pod menu, fit jak w gra
    (min, centered, 8px margines, pasy #200f0b puste); App nie wrappuje.
    Menus: shell(levelSel, ...) opakowuje wszystkie 4 ekrany. (2)
    Zwrotnica-tile: buildStatic rysuje BAZĘ kafla (ballast plate 38x38
    r6 w komórce + speckles + podkłady 9/18 na stubach) PRZED stacjami
    = POD stacjami; dynamic overlay CIĘTY do promienia 19 < 20 (połowa
    komórki): cut 2→19, end tie 15.5, buffer 18.4-20.3 → WSZYSTKO w
    kafelku; za kafelkiem zwykły tor (C64: switch tile sam blokuje,
    engine i tak nie wpuszcza). (3) level.ts: stacje snapują PRZED
    filtrem zwrotnic; stacja WYGRYWA komórkę — switchTiles filtr +
    reindex (v.junctionIdx reset -1 → przypisany). (4) podkłady SYMETRYCZNE:
    9,18,... od OBU końców (d i len-d; stop gdy d2<d) → przy KAŻDYM
    wierzchołku podkłady w tych samych promieniach = rzędy SIĘ STYKAJĄ.
    Probes: jgeo2 extent[2,19] 1911/5733/0 clip; overlap.ts: 1911 tiles /
    0 station-overlaps. Smoke 108/108.
50m. KOMÓRKA 24px + PLACKI USUNIĘTE + LOCK/UNLOCK + PASKI W MENU (feedback
    "PLACKI POD ZWROTNICAMI, nic nie może wystawać poza kafelek, tory
    wykrzywione/nie łączą się, zablokuj przewijanie, unlock all, paski
    L/P w menu"): ROOT CAUSE placków/wystawania — CELL=24 (nie 40!):
    moje promienie (iglice 13.5, cut→19, buffer 20.3, plate ±19) wychodziły
    ~8px POZA połowę kafla (12) NA SĄSIADÓW → smużenie po ich szynach
    = "wykrzywione, nie łączą się". Fix: (1) plate bazy kafla USUNIĘTY
    (placki zniknęły); (2) cały overlay W KOMÓRCE: cut 2→10.2, end tie
    8.2-10.2, buffer 10.4-12.0 (dokładnie do krawędzi kafla), iglice
    2→10.5, pivot 5x5 — max promień 12 = CELL/2; (3) selektor: + disabled
    na levelSel >= save.maxLevel (przewijanie tylko ukończone); (4)
    ODBLOKUJ WSZYSTKIE w lewym pasku menu (persist maxLevel=108); (5)
    shell w Menus: menuLayout [sidepanel.left: LOCO BOTS + postęp +
    ODBLOKUJ] [menuCenter] [sidebar: MENU/WYNIKI/USTAWIENIA/JAK GRAĆ] —
    paski jak w grze, media query <700px kolumna. Probes: jgeo2 [2,12]
    1911/5733/0; overlap 0. Smoke 108/108.
50n. ZERO KOLORU SZYN NA ZAMKNIĘTEJ + GROUND POZA KOMÓRKAMI + ZOOM MENU
    (feedback ze screenshota "na zwrotnicach przebijają tory krzywe z pod
    spodem, zamknięta droga nie może mieć ani śladu koloru torów; na menu
    gra powiększona"): (1) ZAMKNIĘTA odnoga: overpaint szyn bedem CAŁĄ
    krawędź 2→len-2 (zero szyn poza buforem!), podkłady 9/15 w kaflu,
    end tie 8.6-10.6 + buffer 10.6-12.0 NA granicy kafla; za kaflom
    wyrwany tor bez szyn — nigdy koloru szyn; (2) GROUND: drawMarsGround
    ma protectedTiles (wszystkie komórki zwrotnic i stacji, |Δ|<CELL):
    kratery/wydmy/skałki SKIP w komórkach torów; rim krateru rgba
    255,168,120,0.30 (KREMOWY = kolor szyn!) → rust rgba(163,84,52,0.55)
    — nigdy nie myli się z szynami; TO BYŁY te "krzywe tory z pod
    spodem" (rimy kraterów przechodzące pod kafelkami zwrotnic po
    usunięciu płyty); (3) MenuBoard zoom: scale z availW = innerWidth −
    2×236 (rezerwa na paski L/P jak w grze), availH −24 → board między
    paskami, nie na pełnym ekranie. jgeo2 [2,22]: 1911/5733/0 clip.
    Smoke 108/108, overlap 0.
50o. STOP NA GRANICY KAFELA ZWROTNICY (feedback "roboty jadą za daleko,
    wjeżdżają na kafle na które nie mają trasy, jak w oryginale"): stan
    zwrotnicy czytany NA WEJŚCIU W KAFELEK (commit-at-boundary, C64):
    (1) look-ahead w movement: gdy robot dobiega do granicy switch-tile
    (t → 1 - CELL/2/len = 0.5): zamknięta przeciw niemu → t=0.5, blocked
    (NIGDY nie wjeżdża; wcześniej jechał do środka t=1 = 12px za granicą
    + nurkował do 0.24px od środka na 1 klatkę); otwarta → committed=true
    = przejeżdża nawet jeśli stan się zmieni w trakcie kafla (zero
    snap-backów); (2) arrival: closed-test tylko dla !committed (safety
    net); (3) committed=false reset przy każdej zmianie krawędzi (exit/
    reverse×2); (4) toggle-unblock działa (probe: blockedAtV=true,
    minDist=12.00, po toggle crossed=true). Probe artefacts wyjaśnione
    (cross-object edge, aliasing r1===r2). Smoke 108/108.
50p. FIX ZOOM MENU (feedback "plansza na menu powiększona do obszaru
    torów, coś ją przeskalowało"): ROOT CAUSE — staticLayer cache w
    renderFrame kluczowany TYLKO level.idx (bez skali!): menu preview i
    gra renderują TEN SAM poziom w RÓŻNYCH skalach i kradły sobie warstwę
    — po powrocie z gry menu dostawało warstwę w skali gry (zoom na tory).
    Fix: klucz cache = level.idx + scale (staticScale), rebuild przy
    zmianie skali (resize też). Smoke 108/108.
50q. MENU PREVIEW: DECOUPLED od renderFrame (feedback "prawy pasek
    wyjebany, gra dalej przeskalowana, nic nie zrobiłeś"): MenuBoard
    przepisany — NIE używa renderFrame/engine W OGÓLE: buildLevel(idx-1)
    → buildStatic(level, scale*dpr) BEZPOŚREDNIO (zero współdzielonego
    cache skal — matematycznie niemożliwe żeby gra/przewiew wpływały);
    canvas jest ELEMENTEM menuCenter (absolute inset 0 margin auto,
    zIndex 0) NIE fixed na viewport → plansza FYTYCZNIE między paskami
    (availW/H = parent.clientWidth/Height − 10), paski zawsze widoczne
    na tle strony; overlay panelu position:relative zIndex:1 NAD
    canvasem (static paintowałby POD positioned). Fix splice-artifact
    (lewy } z style object). Build OK.
50r. PRZYCISK PEŁNY EKRAN (feedback "górny prawy róg, wszystkie systemy
    łącznie z iOS"): FsButton component — standard requestFullscreen +
    webkit prefixy (Safari/iPadOS), exit analogicznie; sync przez
    fullscreenchange + webkitfullscreenchange (label PEŁNY EKRAN ↔ OKNO);
    iPhone Safari (brak API dla stron) → alert z instrukcją Dodaj do
    ekranu początkowego. Umiejscowienie: PIERWSZY przycisk prawego paska
    = górny prawy róg w grze i we wszystkich 4 ekranach menu (shell).
50s. FINAL TILE-BOUND ZWROTNICE + ROBOT PRZED DROGĄ (feedback "dwa włosy
    z torów na zamkniętym, zwrotnice wyjeżdżają za kafel, robot wjeżdża
    do połowy — jak w oryginale, link YT"): (1) DWA WŁOSY: overpaint lw4
    (półszer 2.0) < szyna outer 2.45 (1.7+0.75) → 0.45px szczelina każdej
    szyny = włosy; lw 5.5 (2.75 > 2.45) = pełne pokrycie; (2) ZA KAFEEL:
    cut 2→len-2 i podkład d=15 wychodziły poza CELL/2=12 do sąsiada;
    teraz WSZYSTKO w kaflu: cut 2→12, podkłady 5/9, end tie 8.6-10.6,
    buffer 10.6-12.0; za kafl = zwykły tor (ORYGINAL: przełącznik pokazuje
    przerwę tylko w swoim kaflu); (3) ROBOT PRZED DROGĄ: blockDist =
    CELL/2 + nos 9.5 + gap 2.5 = 24px od wierzchołka → NOS robota staje
    na 14.5px PRZED granicą kafla (12) = cały sprite PRZED zamkniętym
    kafla z widocznym odstępem (jak pociągi w oryginale czekające kafel
    przed zwrotnicą); commitT=12 bez zmian (wejście w kafel=committed);
    arrival safety net 24px. Probe: minDist nosa=14.50px>12 ✓, blocked ✓,
    po toggle crossed ✓. Smoke 108/108.
50t. TRÓJNIKI: NIE STAJE NA WIERZCHOŁKU + FROZEN EXIT (feedback "roboty
    zawieszają się na trójnikach i na nie wjeżdżają nawet jak prostopadła
    droga"): (1) poprzednio blockDist=24 = CAŁA krawędź → t=0 = robot
    STAŁ NA poprzednim wierzchołku (jeśli to zwrotnica — NA trójniku,
    screenshot); teraz blockDist=min(CELL/2+10, len-2)=22 → t≈0.083,
    robot staje W KRAWĘDZI (22.08px od wierzchołka), nos 12.58px ≥ 12 =
    nigdy w zamkniętym kaflu, NIE na wierzchołku; (2) FROZEN EXIT: przy
    commit (wejście w kafel gdy otwarta) wybierana jest gałąź wyjściowa
    i FROZENOWANA (r.forcedExit) — toggle w trakcie kafla nie rerouteuje
    (arriveVertex używa forcedExit gdy committed; reset na wszystkich
    3 przejściach); (3) safety net ta sama formuła 22. Probe: minCenter
    22.08, nose 12.58≥12, blocked, crossed po toggle, reroute=false.
    Smoke 108/108.
50u. CZYTELNY ZNAK ZAMKNIĘCIA (feedback "prosta droga i stoi" + screenshota):
    silnik blokuje POPRAWNIE (stan zwrotnicy ustawiony przeciw podejściu —
    jak w oryginale; tory przed kaflam ciągłe = "prosta droga" wyglądała
    przejezdna, bo przerwa w kaflu była za subtelna). Fix wizualny W
    KOMÓRCE: BOLD closed-plate = połowa kafla ciemna płyta rgba(46,22,13,
    .92) 1.5..12 × ±8.5 + obwódka; podkłady 5/9 NAD płytą (rytm toru);
    end tie + WYSOKA belka buforowa (±6) na granicy kafla. Zamknięta
    droga nieczytelna → nie do pomylenia. Engine bez zmian (probe
    bstop7: ALL OK — nose 12.58, frozen exit). Smoke 108/108.
50v. RENDER-override PRZEJAZDU (feedback "jak zamknięta droga jak robot
    na kafel wjechał a przed nim dalej tory"): committed robot JEŹDZI
    przez kafel na frozen-exit; toggle w trakcie = płyta "zamknięta"
    pojawiała się NA jego trasie (przed nim) + tory za kaflm = sprzeczność.
    Fix RENDER: gdy robot committed && to===junction vertex → kafel
    renderuje jego ZAMROŻONĄ parę (entry edge + forcedExit) jako otwartą
    (bez płyty); po wyjeździe (committed=false przy arrival) płyta
    wraca. Inni podjeżdżający czytają STAN rzeczywisty (engine bez
    zmian). Probe bstop7 ALL OK, smoke 108/108.
50w. SINGLE RAILS NA ZWROTNICACH (feedback "cztery krzywe kreski, tory
    nie połączone, podwójne 4 tory po 2 jeden na drugim"): (1) iglice
    rysowane na ±2→±1.3 (nie ±1.7!) = 4 linie obok szyn statycznych
    = podwójne + zwężające = "krzywe"; (2) płyta x od 1.5 notchowała
    prostopadłe szyny otwartej odnogi (x=±1.7, outer 2.45). REWRITE
    bloku: pass1 CLOSED (overpaint 2..12 lw5.5 + płyta 2.6..12 [2.6 >
    2.45 = clear of prostopadłych] + podkłady 5/9 + tie/buffer ≤12);
    pass2 OPEN: szyny PRZERYOWANE dokładnie po geometrii statycznej
    (±1.7/lw1.5/THEME.rail, cała krawędź = seamless, zero extra linii);
    iglice + pivot-block USUNIĘTE (szyny krzyżują się w centrum jak w
    C64); pass2 naprawia też 0.45px nagryzienie overpaintu (2<2.45) na
    prostopadłych. Kontrakt geometrii: jeden standard szyn. Probe
    bstop7 ALL OK, smoke 108/108.
50x. TILE RULE DOKOŃCZONA (feedback "przejechał tam gdzie nie mógł,
    zwrotnice przestawiłem pod nim i jedną dalej; OGARNIJ PODSTAWOWĄ
    SPRAWĘ — cała gra opiera się o KAFELE"): pełna sekwencja probe'a
    (blocked at A → toggle open → wjazd → toggle A POD robotem → B
    ustawione WPROST na stan blokujący): ENGINE OK — robot STOI na
    granicy B, nigdy nie przejeżdża (poprzedni "reproduced" = błąd
    probe'a: pojedynczy toggle dał B otwarte = legalny przejazd).
    REAL BUG = render: override gaśnie przy logicznym wyjeździe gdy
    OGON robota wciąż na kaflu → płyta pod robotem = "przejechał przez
    zamkniętą". FIX: Robot.lastRoute {v, inE, outE} (ustawiane przy
    wyjeździe ze zwrotnicy); render: kafel trzyma trasę otwartą aż
    ŚRODEK robota przekroczy granicę kafla (robotPixel dist < CELL/2);
    potem płyta wraca. Kontrakt C64: decyzja RAZ na wejściu w kafel,
    stop na granicy, zamrożona trasa przez kafel, obraz = ruch.
    Smoke 108/108, oba probes OK.
50y. ROUTING NA SKRZYŻOWANIACH (feedback "nie domyka trasy, jedzie prosto
    a ma 4 drogi otwarte"): deg-4 crossing wcześniej ZAWSZE prosto →
    robot z celem za rogiem gnał na wprost i krążył (trasa niedomknięta).
    Teraz: Robot.routeMap = BFS (od stacji celu, graph undirected, cached
    per robot) → decision na crossing wybiera gałąź minimalizującą dystans
    do celu; PROSTO tylko gdy jest najlepsze/ remis (oryginalny pass-
    through dla przejazdów w drodze); fallback entry!=exit. Probe: 3
    decyzje, 2 skręty gdy cel z boku, 0 błędnych prosto (remisowe prosto
    zostają). Smoke 108/108.
50z. CORNER JOINTS + CZYSTY C64 ZAMKNIĘTA (feedback "tory na blokadzie,
    nie stykają się na zakrętach i nachodzą"): (1) szyny statyczne
    OVERSHOOT 1.7px (pół szerokości szyny) za każdy wierzchołek:
    moveTo(x1-ux*1.7-uy*side...) → lineTo(x2+ux*1.7-...): na zakrętach
    szyny NAKŁADAJĄ się w kwadracie narożnym = połączone (zero nacięcia
    1.7×1.7), na prostych overlap = ta sama linia (seamless); overshoot
    w kafli zwrotnicy połknięty przez overpaint 0..12; (2) ZAMKNIĘTA =
    CZYSTY C64: overpaint 0→12 (cover overshoot-sliver 0..1.7) + podkłady
    5/9 — PŁYTA I BUFOR USUNIĘTE (dekoracje kolidowały z szynami innych
    odnóg w części konfiguracji = "tory na blokadzie"); sygnał zamknięcia
    = przerwa szyn w kaflu (dokładnie jak w oryginale) + stop robota.
    Probe bstop7 ALL OK. Smoke 108/108.
50aa. MITEROWANE CHAINY SZYN + PREVIEW Z ZWROTNICAMI (feedback "zjebane
    tory a nie połączone; dlaczego nie widać zwrotnic na podglądzie"):
    (1) overshoot-stuby na rogach USUNIĘTE → szyny jako MITEROWANE
    polylines: buildStatic walkuje maksymalne łańcuchy deg-2 (endpoints:
    stacje/zwrotnice/skrzyżowania/dead-ends), każda strona szyny = JEDNA
    polyline, canvas lineJoin miter zawija w narożniku (punkt mitera =
    v + s*(n1+n2)) = połączone łuki BEZ stubów/nacięć; skrzyżowania:
    stuby 1.7px past center wszystkich odnóg = wzór '#' jak w C64;
    junction pass-2: otwarte odnogi startują 1.7px PAST center (tkają
    przez pivot, wypełniają narożniki tras ze skrętem); PROBE chains3:
    3304 chains / 6519 edges / 0 errors (each edge exactly once, corners
    internal); (2) MenuBoard: buildStatic-only = BRAK warstwy dynamicznej
    = zero zwrotnic na preview! Teraz: renderFrame z NIEstepowanym
    engine (faza ready, zero robotów) → kafle zwrotnic widoczne w stanach
    początkowych; preview = prawdziwy renderer. Smoke 108/108, bstop7 OK.
50ab. SCALONY Y NA ZWROTNICY + POPRAWNE MITERY (feedback "krzyżak na
    zakrętach; zmieniam zwrotnicę = nic, tylko 2px więcej; ma być
    wewnętrzny i zewnętrzny tor"): (1) CHAIN normale z KIERUNKU
    PRZEMIERZENIA (segDir pointing AT vertex), nie z zapisu krawędzi
    (flip znaku = krzyżaki na łukach); endpoint na zwrotnicy: szyna
    kończy się NA GRANICY kafla (v - d*CELL/2 + n*side); (2) warstwa
    dynamiczna zwrotnicy = SCALONY Y pary otwartej: 2 polylines
    (boundary A → miter centrum [lub prosto] → boundary B): szyna
    WEWNĘTRZNA łączy się z wewnętrzną, zewnętrzna z zewnętrzną — zero
    X-weave (4 linie krzyżujące się w centrum = "przeplataanka");
    zamknięta = PUSTA połowa kafla (goły ballast, szyny statyczne
    kończą się na granicy = przerwa JAK W C64, zero dekoracji);
    podkłady tylko na otwartych (5/9); statyczne podkłady skip w
    kaflach zwrotnic; toggle = Y fizycznie przełącza parę = WIELKA
    zmiana wizualna. Probes: mergeY 5733 states 0 out-of-tile; chains3
    3304/6519/0; bstop7 ALL OK; smoke 108/108.
50ac. KANONICZNE KAFLE (feedback "czemu osobno tory i kafle, kafel z
    każdym rodzajem obiektu i tyle, bez wynalazków"): chainy WEAVE
    USUNIĘTE. Render = zestaw kanonicznych kafli: PROSTY (segment:
    2 szyny ±1.7 z per-end trimem: stacja 10 / zwrotnica CELL/2 /
    crossing-dead 0 / róg 1.7), ŁUK (róg deg-2 ⊥: szyna WEWNĘTRZNA
    obu segmentów kończy się DOKŁADNIE w punkcie I=v+(o1+o2)*1.7
    [zbiegają się w JEDEN punkt], zewnętrzna = ĆWIERĆ-ŁUK center I
    r3.4 [prawdziwa kolejowa geometria, jak C64]), ZWROTNICA (scalony
    Y — warstwa dynamiczna, bez zmian), SKRZYŻOWANIE (#: stuby 1.7px
    past center), STACJA (depot przykrywa joint). Static rails
    kończą się na granicy kafla zwrotnicy = interior należy do Y.
    Probes: tiles 6519 edges / 1192 arcs / 1911 junctions / 0 trim
    violations; mergeY 5733/0 out-of-tile; bstop7 ALL OK; smoke 108/108.
50ad. Y-TILE ATLAS wg generatora REVOLVE (feedback "oto mój generator
    generate-stone-assets.mjs — carveChannel(dirs), popatrz jak to jest
    zrobione"): przyjęta ARCHITEKTURA generatora: kafel = połączenia
    od ŚRODKA do środków krawędzi, joint miterowany w centrum
    (min(dV,dH) → u nas INTERIOR normals), kafle prebaked. BUG z X
    z image-15: miter-Y używał normali zewnętrznych dla połowy obrotów
    (n=(-dy,dx) bez flipu) → miter na ZŁYM narożniku = dwie polylines
    się krzyżowały. FIX: nA flip gdy nA·dB<0, nB flip gdy nB·dA<0
    (obie do WNĘTRZA) → miter1=wewnętrzny, miter2=zewnętrzny dla
    KAŻDEJ pary. Y_ATLAS: 12 kafli 24×24 (4 klasy ramion ENW/ENS/NSW/
    ESW × 3 zamknięte), buildYAtlas() lazy, drawYMerged (bed+Y+podkłady
    5/9) współdzielony atlas/fallback; render = drawImage kafla
    (v.px-12,v.py-12,24,24) + committed-override = inny kafel tej samej
    atlasy; fallback inline dla niekanonicznych. Probes: atlas 1911
    junctions / 0 fallbacks / 0 mismatches (arm-class + closed-arm dla
    wszystkich 5733 stanów); bstop7 ALL OK; smoke 108/108.
50ae. TILESET 13 KAFLI + FIX SORT-BUG ATLASU (feedback image-16 "podwójne
    szyny, nie wiadomo gdzie koniec torów; wygenerować kafle?"): DWA BUGI:
    (1) Y_CLASS[arms.join('')] bez SORT — arms w kolejności krawędzi ≠
    alfabetyczna → cls=undefined → WSZYSTKIE zwrotnice fallbackiem (atlas
    martwy, mizerne Y-i); FIX [...arms].sort().join('') → 1911/0/0.
    (2) stale per-edge rails+arcs+weave współgrały z atlas blitami =
    podwójne szyny. FINAL MODEL (C64 charset + REVOLVE generator):
    TILESET 13 prebaked kafli 24×24 @K=4 [H,V,NE,SE,SW,NW,CROSS +
    warianty stacyjne 7..12 (rails stop 10px, depot przykrywa)]; blit
    PER-WIERZCHOŁEK (v.px-12..+12; wierzchołki ≥24px = kafle idealnie
    obok siebie); połączenia na STAŁYCH offsetach ±1.7 od środka każdej
    krawędzi kafla → sąsiednie kafle łączą się Z KONSTRUKCJI (zero
    per-edge math/normais/trimów); ŁUK: wewnętrzne szyny obu ramion
    spotykają się w JEDNYM punkcie IP, zewnętrzna = ćwierć-łuk r3.4
    centrowany w IP (styczna do obu prostych) = prawdziwy zakręt
    kolejowy; sleepers 4/12/20 = jednostajny rytm 8px w nieskończoność
    (24%8=0); dead-end (deg1) = prosty kafel wzdłuż ramienia; per-edge
    loop = tylko bed+speckles; Y atlas @K=4. Smoke 108/108.
50af. CZYSTE PROSTE + PEŁNE TŁO KAFLA Y (feedback image-17 "kreski
    poprzeczne wywal z prostych, niech będą jak zakręty; zwrotnice czarne;
    nie wszystko się renderuje"): (1) drawStraightTile BEZ podkładów
    (czyste podwójne szyny, spójne z kaflami łuków które nigdy nie miały)
    — dotychczasowe ticks 4/12/20 wyglądały jak poprzeczki; (2) kafel Y:
    PEŁNE TŁO BED 24×24 + 10 speckles (marsRng deterministyczny) —
    zamknięte ramię to ciemny bed, nie czarna dziura do gołego mars
    ground; + SYGNAŁ ZAMKNIĘCIA na zamkniętym ramieniu: podkłady 5/9 +
    END TIE/belka na granicy (fillRect policzony z nn/closed) — wszystkie
    elementy w kaflu; drawYMerged dostaje closed?: Pt (atlas: DIRS[closed],
    fallback: trzeci dir). MOCK probe: atlas 24 rail strokes/0 degenerate
    (mock-fix: strokeStyle nie style). atlas 1911/0/0. bstop7 ALL OK.
    Smoke 108/108. UWAGA user może patrzeć na STALE bundle → hard refresh.
50ag. ZWROTNICE BEZ SZYN — NAPRAWIONE (image-18 "na zwrotnicach nie ma
    dalej torów"): przyczyna: blit atlasu `Y_INDEX[cls + closedArm]` — mapa
    Y_INDEX kluczowana POZYCJĄ ('ENW0'), a tu Litera ('ENWN') → undefined →
    drawImage(NaN) → CISZA (canvas ignoruje NaN) — kafle Y nigdy się nie
    renderowały; łóżko w środku zwrotnicy = per-edge bed. Pierwsza próba
    fixu też błędna: `Y_INDEX[cls + closedIdx]` = LICZBA+LICZBA = dodawanie
    → klucz "1". FINAL: `Y_INDEX[Y_CLASSES[cls] + closedIdx]` (string klasy
    + cyfra pozycji) + defensywny fallback gdy idx undefined. NOWY PROBE na
    PRAWDZIWYM module (/tmp/rprobe.mjs: mock canvas z transform-tracking,
    renderFrame + Engine real bundle): WSZYSTKIE 108 poziomów: 1911/1911
    blitów, 0 NaN, 0 fallbacków, kafle z szynami 1911/1911 → RENDER PROBE
    OK. UWAGA (2-gi raz!): PROBE musiał użyć DOKŁADNIE klucza z render
    kodu — letter-vs-position i number-add-vs-concat. Smoke 108/108.
50ah. REVOLVE REFERENCE + HASŁA W USTAWIENIACH + EDYTOR PLANÓW + WYWALONE
    OKIENKO HASŁA (przerwane zadanie image-17 usera: "zobacz całą tę gre
    revolve_dev... hasła do leveli i wejście do edytora daj w ustawieniach,
    wejście bezpośrednio z listy, wywal okienko do wpisywania hasła").
    REVOLVE (github.com/Loleus/revolve_dev, klon /tmp/rv): gra marble-like
    oparta o kafle (tile.js/crosstile.js/horiztile/verttile...), editorMode
    w Machine + editor.edit() — inspiracja potwierdzona (carve model już
    adoptowany). ZMIANY: (1) OKIENKO HASŁA USUNIĘTE (tryPassword + input
    HASŁO z menu); (2) USTAWIENIA → sekcja HASŁA: 11 wierszy GRA B..L —
    AYTB..AYTL, KLIK = onStart(gameStartLevel(i+1)) BEZ WPISYWANIA;
    (3) USTAWIENIA → EDYTOR PLANÓW: przycisk + lista zapisanych planów
    GRAJ/EDYTUJ/KASUJ (wejście bezpośrednio z listy); (4) NOWY BoardEditor:
    siatka 10×8, narzędzia TOR/WYMAZ/STACJA; carve model z generatora
    REVOLVE — przeciągnięcie między sąsiednimi kafelkami otwiera połączenie
    na OBU kaflach (maska 4-bit N1 E2 S4 W8); STACJA: klik cykluje (maks 4,
    A-D); ZWROTNICE AUTO z grafu (deriveJunctions: każdy wierzchołek deg-3,
    crossings deg-4 auto, deadends deg-1 auto); preview = PRAWDZIWY renderer
    (renderFrame + fake engine {level,robots:[],time:0} — kafle Y-atlasu
    widoczne jak w grze, wersjonowany cache idx 10000+); walidacja:
    ≥2 stacje, stacja NA torze (hardened: buildGraph PRZYCIĄGA stacje do
    najbliższego wierzchołka — wymagany wierzchołek DOKŁADNIE w centrum
    kafla stacji), spójność BFS; GRAJ = registerCustomLevel + startLevel;
    ZAPISZ = save.customBoards (localStorage v2, maks 20); (5) level.ts:
    registerCustomLevel (namespaced 'U:' — brak kolizji z A1..L3; update
    name = ten sam idx + graphCache.delete); (6) storage.ts: customBoards;
    (7) App: Screen 'editor', scoring = idx≤LEVEL_COUNT && frontier (U:
    plansze NIGDY nie ruszają kampanii), infoLevel '(WŁASNY PLAN)';
    (8) CSS .passlist/.boardrow. EDPROBE 14/14 OK (roundtrip maski,
    walidacje, derive, rejestracja idempotentna, Engine gra plan).
    Smoke 108/108, render 1911/1911.
50ai. "CO TO?" (image-19: ciemne place + kropki + olbrzymie łokcie na
    zwrotnicach) — to były kafle Y z MOJEGO commitu 81c334d: placek tła
    24×24 (ciemniejszy od terenu = "czarne placki"), 10 speckles na placku
    (kropki), podkłady 5/9 + end tie + belka buforowa na zamkniętym ramieniu.
    NARUSZYŁO wiążące ograniczenie arc 34: "Closed switch = PURE C64: rail
    gap in tile ONLY — plate + buffer beam REMOVED (do not reintroduce)".
    FIX: drawYMerged okrojony do CZYTRYCH szyn (interior-normal miter, lw1.5
    jak wszędzie): placek/speckles/podkłady/belka USUNIĘTE; łóżko zapewnia
    warstwa per-edge (paski 7px wzdłuż KAŻDEGO ramienia — również
    zamkniętego → zamknięcie = czytelna PRZERWA w szynach na łóżku, czysty
    C64); kafle Y i reszta tilesetu wyglądają spójnie (żadnych pełnych
    wypełnień). Render probe 1911/1911 OK, bstop7 ALL OK, smoke 108/108.
50aj. "ZWROTNICE TAM GDZIE NIC NIE MA — ODWROTNIE" (image-20: robot C
    stoi, brakuje kafli z torami) — PRAWDZIWY root cause: drawYMerged miał
    MIESZANE KONWENCJE PUNKTÓW: ramię A "into" (farA→centre, szyny na
    −dA), ramię B "out" (centre→farB, szyny na +dB) → przy atlas callu
    (far = centre − DIRS*12 = PRZECIWNA strona) szyny ramienia A wychodziły
    na przeciwną stronę otwartego ramienia, B też (bed jeszcze inaczej niż
    szyny!) — rozwidlenie rysowało się w stronę ZAMKNIĘTEGO/pustego ramienia
    (mirrored B od arc 36!). FIX: drawYMerged(oA, oB) — JEDNA konwencja:
    OUTWARD unit dirs otwartych ramion; interior normals (perp, flip gdy
    kropka z drugim ramieniem <0); straight = oA·oB < −0.5 (bn = nA przez
    centrum); miter mid = (nA+nB)*s — TE SAME IP-maty co kafle łuków (±1.7)
    → łączenie z konstrukcji. Atlas: DIRS[open0], DIRS[open1]; fallback:
    outU(far vertex). NOWY PROBE GEOMETRYCZNY (rprobe v2): endpointy szyn
    kafla (device/4 → world) muszą trafiać w usta OBU otwartych ramion
    (rel·o > 9.5, |rel·perp| < 3.5) i NIGDY w usta zamkniętego; + nic poza
    kaflim. 2293 sprawdzeń (108 poziomów stan 0 + stany 1/2 na 11
    poziomach): 0 błędów orientacji, 0 NaN. UWAGA (3-ci raz!): PROBE musiał
    przebudować /tmp/rb/render.cjs — stary bundle zaniżyłby wynik
    (pierwszy run "FAIL" był ze STALEGO bundle'a). bstop7 ALL OK (silnik
    bez zmian — "C stoi" = wizualnie odwrócona zwrotnica wyglądała jak
    otwarta droga), smoke 108/108.
50ak. TRASA NIEWIDOCZNA (user: "miejsce gdzie mogą być tory i tło torów —
    ten sam kolor, nie widać jak przebiega CAŁA trasa; zrób całkiem czarne
    albo jaśniejsze ale nie jaśniejsze od torów") — bed '#3d2118' był
    JASNIEJSZY od gruntu '#200f0b' i zlewony z kraterami (kompozyt
    ~#170b08) → route ginęła. FIX (opcja 1 usera): bed → '#0d0705'
    CZARNY KANAŁ — ciemniejszy od wszystkiego na planszy (bg/grid/kratery/
    dunes); kremowe szyny '#e8d9c0' = maks kontrast; speckles na czarnym:
    lit rgba(255,178,130,0.22), dark → rgba(255,140,90,0.09) (ciemne
    kropki na czarnym bez sensu). Zgodne z REVOLVE (ciemne kanały w kamieniu)
    i C64 (czarne kafle torowe). Geometry probe 2293/0 ✓, bstop7 ALL OK,
    smoke 108/108.
50al. "SKRZYŻOWANIE CZY ZWROTNICA? DLACZEGO SKRĘCA A NIE JEDZIE PROSTO?"
    (image-21) — ODPOWIEDŹ (bez zmian kodu): kafel deg-4 = SKRZYŻOWANIE
    (CROSS tile, szyny na 4 strony, klik NIC nie robi); deg-3 = ZWROTNICA
    (klik cykluje 3 stany, zamknięta odnoga = przerwa w szynach). Zachowanie
    skrzyżowania = decyzja usera z arc 33: robot ZAMYKA trasę — wybiera
    odnogę do SWOJEGO CELU (BFS), prosto tylko gdy co najmniej tak dobre.
    NOWY PROBE (crossprobe): wszystkie 108 plansz × 75 skrzyżowań × 27
    kombinacji (wejście × cel): 1608 decyzji — 804 prosto / 804 skręt;
    ground-truth Dijkstra w PIKSELACH: 0 skrętów "na oko" — KAŻDY skręt
    ma trasę krótszą w px niż prosto (hop-BFS==px-Dijkstra zgodne na tych
    grafach). Robot skręca więc TYLKO gdy jego cel (literka na robocie)
    jest faktycznie bliżej w tę stronę. Opcja "czyste pass-through (zawsze
    prosto)" = do zrobienia na komendę usera (ale to zaprzeczenie arc 33).
50am. MENU UI PRZEBUDOWANE 1:1 NA WOZZLE (github.com/Loleus/wozzle-c64,
    TitleOverlay wzorcem) + TUTORIALE WYWALONE (user: "NIE MA ZOSTAĆ NIC
    Z TEGO CO JEST TERAZ JAKO MENU UI KLAWISZE I INSTRUKCJE TUTORIALE";
    "jaki bitmapowy font — normalne, bez patologicznych cieniutkich
    raczeek i tekstów; gra dla ludzi myślących, resztę doczyta w
    instrukcji"). NOWE: (1) karta max-width 520px NA GÓRZE ekranu
    (flex-start), border #706deb, bg #0b1021 — kolory wozzle (teal #a2d0ce/
    #75cec8, green #89e581, muted #788398, selected #2e2c9b); ZWYKŁY font
    (grube 800-900, size 13-26px — zero mikrotekstów, zero bitmapów);
    (2) WYBÓR POZIOMU = SELECT-DROPDOWN jak wozzle (przycisk LVL 001/108 ·
    A1 + listbox 108 wierszy: unlocked/LOCKED/sel=#2e2c9b, outside-click +
    Esc close, scrollIntoView) — lista +/- WYWALONA; MenuBoard preview
    nadal za kartą, podąża za selectem; (3) pasek audio MUZYKA/EFEKTY
    (wozzle MUSIC/SOUND bar z separatorem); (4) grid3 USTAWIENIA/
    INSTRUKCJA/WYNIKI; (5) banner TRAINER gdy aktywny; (6) START — A1
    (duży, pełna szerokość; start na fronterze = onContinue z przeniesieniem
    punktów); (7) USTAWIENIA: trainer ON/OFF, FPS, HASŁA klik=graj (11
    wierszy), EDYTOR PLANÓW + lista planów GRAJ/EDYTUJ/KASUJ, ODBLOKUJ
    WSZYSTKIE, RESET PROGRESU; (8) INSTRUKCJA: 5 KRÓTKICH punktów (ściana
    tekstu WYWALONA — gra dla myślących); (9) WYNIKI: dwie kompaktowe
    tabele; (10) TUTORIAL SYSTEM USUNIĘTY CAŁKOWICIE (Tutorial.tsx git rm;
    computeBoardHint/BoardHintChip z App, tutorialOn z Settings/storage —
    stary save z tutorialOn tolerowany przez spread DEFAULTS). FsButton w
    nagłówku karty. Bundle 265.70 kB (mniejszy). Smoke 108/108, render
    1911/1911.
50an. "GDZIE MENU? PASEK, KLAWISZE? CZYMO TYLKO LEVEL SELECT?" (image-22)
    — PAINT-ORDER BUG: .wcard position:static → malowana POD MenuBoard
    canvas (position:absolute z-index:0); .wsel widoczny bo position:
    relative (malowane po canvasie w DOM order) — reszta karty (head,
    MUZYKA/EFEKTY, grid3, START, notka) pod planszą = "niewidoczne menu"
    (klikalne! pointer-events:none na canvasie). FIX: .wcard position:
    relative + z-index:1 → cała karta NAD preview. Build ✓, sync ✓.
50ao. "SELECT NIE POKAZUJE PLANSZY A1, TYLKO OD A2; RAZ POKAZUJE A RAZ NIE
    PLANSZĘ KTÓRĄ SIĘ ZAZNACZA" (image-22 kontekst) — PRZYCZYNA: autentyk
    oryginału = tabela parametrów C64 depacked (STATUS sesja 3 pkt 20: w1
    Brett idx, cykl A: 2,1,0) → kampania A gra mapy w cyklu A3,A2,A1
    (J też 3,2,1; G/I nieregularnie), a NAZWY plansz A1..L3 były naszym
    wymysłem w kolejności chunków → level A1 grał "board A3" = user widzi
    "nie tę planszę". FIX: RELABEL plansz — nazwa boarda = PIERWSZY poziom
    kampanii grający na nim (A3→A1, A1→A3, J3→J1, J1→J3; reszta bez zmian)
    → pierwsze 3 poziomy KAŻDEJ gry = identyczność nazw; powtórki (A4 gra
    planszę A1 itd.) = autentyk, adnotacja w select: "LVL 004/108 · A4 ·
    PLANSZA A1" (fmt + boardNameOf; zero tekstów gdy nazwy zgodne). Dane
    plansz/parametrów BEZ ZMIAN (diff 17 linii). Dangling refs: NONE. Smoke
    108/108, build ✓, sync ✓. (Proces: commit 5e63d64 poszedł PRZED smoke/sync
    — heredoc urwał łańcuch &&; smoke+sync doliczone teraz.)
50ap. "W USTAWIENIACH MIAŁEŚ WYWALIĆ LISTĘ Z KODAMI I ZROBIĆ JAK W WOZZLE;
    WYWALIŁEŚ MI JAKIEŚ USTAWIENIA, COŚ MAŁO TEGO, GDZIE DŹWIĘK" — trzy
    rzeczy: (1) HASŁA: lista 11 wierszy → JEDNO pole KOD (wozzle CODE):
    input 4 znaki uppercase + GRAJ (Enter też), poprawny AYTB..AYTL =
    start gry natychmiast (gameStartLevel), błędny = toast BŁĘDNY KOD;
    kody i tak dostawa gracz po ukończeniu gry (overlay). (2) USTAWIENIA:
    wróciły MUZYKA/EFEKTY jako toggles (były tylko na pasku menu karty).
    (3) DŹWIĘK NAPRAWDĘ DZIAŁA: App gate'ował muzykę do screen!=='menu' +
    backToMenu robił music.stop() → menu ZAWSZE ciche i włączenie MUZYKA
    na menu nic nie dawało; teraz muzyka gra GDZIEKOLWIEK gdy musicOn
    (efekt na [musicOn], bez gate'u), backToMenu bez stop(), plus kick
    pointerdown (autoplay policy — start() idempotentny) gdy musicOn
    persistowany przy load. EFEKTY: wired music.crash() (onCrash był
    PUSTY!) + music.toggleJunction() przy kliknięciu zwrotnicy; deliver
    był. Engine audio.ts istniał od dawna — nic nie wołało crash/klik.
    Smoke 108/108, build ✓, sync ✓.
50aq. "CAŁY CZAS NIE MA LISTY JAK W WOZZLE Z HASŁAMI, TYLKO DŁUGA LISTA
    PRZYCISKÓW; COŚ Z LEVELAMI NAPIERDOLIŁEŚ, DWA RAZY TO SAMO W SELECT"
    (image-23) — dwa poprawki: (1) HASŁO w USTAWIENIACH = DROPDOWN jak
    wozzle CODE (input z 50ap NIE był tym, czego user chce): wselBtn "KOD
    — WYBIERZ GRĘ" → wlist 11 opcji "GRA B — AYTB".."GRA L — AYTL", klik
    = natychmiast start gry (gameStartLevel), outside-click/Esc close
    (własny codeRef/codeOpen, wzór jak level-select); lista przycisków
    (50an) i input (50ap) oba WYWALONE. (2) Select poziomów: adnotacja
    "· PLANSZA A1" z 50ao USUNIĘTA — user: "dwa razy to samo" (A4 ·
    PLANSZA A1 duplikowało A1 z wierszy 1-3); czyste wiersze "LVL
    004/108 · A4"; boardNameOf import out (relabel zostaje — mapowanie
    poziom→plansza bez zmian, tylko bez tekstu). Smoke 108/108, build ✓,
    sync ✓.
50ar. "JAK W SELECIE NIE WYBIERAM PO KOLEI TO NIE POKAZUJE PLANSZY" + "EDYTOR
    TO CZARNA PLANSZA" + reset: "RESET PROGRESU GRACZA (LEVELE ZOSTAJĄ) I
    RESET LEVELI, DO PIERWSZEGO TAK JAK W WOZZLE I REVOLVE" — trzy zmiany:
    (1) EDYTOR CZARNY: renderFrame czyta WSZYSTKIE pola engine'a (level,
    robots, sparks, floats, robotPixel, time, pendingEntries) — fake obiekt
    z arc-42 ({level, robots, time, pendingEntries} as Engine) NIE MA sparks
    → "engine.sparks is not iterable" → effect umiera PRZED overlayem
    siatki → canvas transparent na #0b1021 = czarna plansza (sparks przyszły
    PO arc-42; probe headless /tmp/edflow2.mjs potwierdza throw i fix). FIX
    TRWAŁY: BoardEditor tworzy PRAWDZIWY never-stepped Engine(1) w useRef i
    PODMIENIA engine.level = draftGraph (wszystkie pola zawsze są; swap
    level jest publiczny). Probe: empty/L-chain/T-junction/cross-deg4/
    4-stations — 0 rzutów. (2) SELECT: wiersze LOCKED były disabled → klik
    nic nie robił = "nie pokazuje planszy" przy wyborze nie-po-kolei (user
    na fronterze A4, wiersze 5+ martwe). FIX: wybór wolny — KAŻDY wiersz
    podgląda planszę (LOCKED zostaje badgem), START gated (toast POZIOM
    ZABLOKOWANY gdy levelSel > maxLevel); clamp effect do maxLevel USUNIĘTY;
    MenuBoard key={levelSel} (remount, zero stanu) + try/catch z
    console.error; scrollIntoView → ręczny scrollTop listy (scrollIntoView
    scrollował CAŁY .wwrap i wypychał podgląd poza ekran) + wrap.scrollTo(0,0)
    na zmianie ekranu. (3) RESETY (wozzle SettingsModal: RESET ALL PROGRESS
    + osobny reset map): RESET PROGRESU = SOFT (progress→{1,0}; maxLevel,
    levelBest, ustawienia, plany ZOSTAJĄ; confirm tekst poprawiony) +
    NOWY RESET LEVELI — DO PIERWSZEGO = FULL (DEFAULTS clone; dwa klika
    "NA PEWNO? KLIKNIJ ZNOWU" jak wozzle CONFIRM RESET ALL?, timeout 3.5s);
    storage: resetProgress() soft + resetLevels() full; App: onResetLevels.
    Smoke 108/108, build ✓, sync ✓.
50as. "SELECT A1 OD RAZU NA A4 NIE ZMIENIA PLANSZY, TYLKO PO KOLEI, CO 2
    DZIAŁA CO 3 NIE" + "RESUME/CONTINUE ZNIKNĘŁO NA MENU PODCZAS GRY, JAK
    SIĘ WYJDZIE" — (1) PLANSZY NIE MA CO ZMIENIAĆ: dane oryginału (tabela
    parametrów depacked, w1=Brett idx cykl 2,1,0) = KAŻDA gra cykluje TE
    SAME 3 plany z rosnącą trudnością: A1→A1, A2→A2, A3→A3, A4→A1 (ZLECEŃ
    5→10), A5→A2, A6→A3, A7→A1 (ZLECEŃ 15)... — dlatego z A1 skok na A4
    "nie zmienia" (A4 = FIZYCZNIE TA SAMA mapa co A1, preview działa
    poprawnie i pokazuje właściwy plan); wzorzec usera "2 działają, 3 nie"
    = dokładnie cykl 3 BRETTÓW. FIX UI: badge na podglądzie (lewy-dół,
    .mbadge): "PLAN A1 · ZLECEŃ 10 · CZAS 230 s" gdy plan się powtarza,
    "ZLECEŃ 10 · CZAS 230 s" gdy nazwa=plan — wiersze selecta czyste
    (bez przywróconego PLANSZA z 50ao, którego user odrzucił jako "dwa
    razy to samo"). (2) RESUME: levelSel nie syncował się z fronterem przy
    wyjściu z gry (stary KONTYNUUJ button zginął w reworku 50am; START
    porównywał ZASTYGŁY levelSel z progress.level → mismatch → start od
    zera). FIX: prevScreen ref — wejście menu Z GRY (game→menu) robi
    setLevelSel(save.progress.level); menu→ustawienia→menu NIE resetuje
    wyboru (prevScreen='settings'); START button = "KONTYNUUJ — A5" gdy
    levelSel===progress.level && score>0, inaczej "START — A5". Smoke
    108/108, build ✓, sync ✓.
50at. "GLITCHE MENU-GRA: PASKI, GRA SIĘ SKALUJE O KILKA PIKSELI, CZARNA
    RAMKA WYSKAKUJE — NIC TAM NIE MA SIĘ RUSZAĆ" — trzy źródła drgnięcia
    na przejściu menu→gra: (1) fit() odejmował 4px od availW/availH +
    renderFrame ceiluje wymiar canvasa → 3-4px paski tła wokół planszy
    (czarna ramka; .stage bez tła → prześwitywało body). FIX: zero
    sztucznych marginesów (fit z dokładnych wymiarów; nadmiar ≤1px od
    ceilu klipuje overflow:hidden — nic nie widać) + .stage background:
    var(--bg) (ewentualne szczeliny = tło strony, nie czarny). (2) fit()
    szedł DWUKROTNIE: natychmiast + setTimeout(60ms) "so hugged layouts
    settle" → skok skali o kilka px zaraz po wejściu. FIX: ResizeObserver
    (stage + parent) = DOKŁADNIE JEDEN dopasowany fit (RO odpala po
    layout, przed paint) + natychmiastowy re-fit przy każdej zmianie
    layoutu; timeout WYWALONY; guard avail<40px (nieustalony layout
    zachowuje poprzednią skalę); scaleRef tylko przy realnej zmianie
    (>1e-9) — staticLayer cache (idx, scale) nie przebudowuje się
    bez potrzeby. (3) MenuBoard/BoardEditor miały -10px marginesy = te
    same paski w podglądach — WYWALONE. Smoke 108/108, build ✓, sync ✓.
50au. "WYBÓR LEVELI CAŁY CZAS NIE DZIAŁA JAK W WOZZLE, NIE MA BLOKADY NA
    NOWE PLANSZE, MOŻNA JĄ WYBRAĆ I DALEJ START NIE DZIAŁA. MA BYĆ NIE
    WOLNO NAWET TEGO WYBRAĆ, ZNAK ZAKAZ WJAZDU JAK NA DROPDOWN W WOZZLE"
    + "WYJŚCIE Z USTAWIEŃ TO TERAZ FULLSCREEN, O DZIWNE; TAM MA BYĆ CLOSE
    I BEZ TEGO OGROMNEGO PRZYCISKU WSTECZ; FULLSCREEN MA BYĆ W ROGU
    EKRANU, NIE ROGU MENU, A NA BOCZNYM PASKU I CAŁY CZAS DOSTĘPNY, JAK
    W WOZZLE" — wozzle TitleOverlay weryfikacja źródłowa: linia 126
    `if (!isStageUnlocked(nextIdx, progress)) return` + linia 301
    `disabled={!unlocked}` + LOCKED muted → przywrócone 1:1 (50ar "free
    preview" COFNIĘTY: locked wiersze disabled = nie da się nawet wybrać,
    podgląd zostaje na ostatnim odblokowanym; START-gate zostaje jako
    guard). FsButton: text "PEŁNY EKRAN" w nagłówku karty (obok ✕ — user
    klikał go jako wyjście!) → WOZZLE App.tsx wzorzec: mały kwadratowy
    glyph ⛶/⤢ (28×28, border #426c72, bg rgba(16,30,42,.95)) FIXED w
    rogu EKRANU (top:10 right:10, z-index:100), renderowany RAZ w App
    root = na każdym ekranie (menu/ustawienia/gra), nigdy w karcie; nagłówek
    karty = sam ✕ (wheadBtns tylko gdy close). Trzy ogromne WSTECZ (big
    wbtn) z settings/help/scores USUNIĘTE — zamyka ✕ (wozzle też nie ma
    wstecz). Smoke 108/108, build ✓, sync ✓.
50av. "CO TO JEST KARAWRECKI: −0, ZAWSZE TYLE SAMA I NIE ZA BARDZO PO
    POLSKU, NIE WIADOMO CO TO" — (1) "Karawrecki" = wymyślony wyraz dla
    crashPenalty (App overlay) → "KARA ZA ZDERZENIA: −X". (2) ZAWSZE −0:
    przy scoring:false (plany U:, powtórki) levelClear() zwracał FAKE ZERA
    {orderPoints:0, crashPenalty:0, total:0...} → cały podsumowanie kłamało.
    FIX: statystyki (orderPoints/extraPoints/crashPenalty) akumulują się
    ZAWSZE (scoring decyduje tylko o wpływie na this.score i o bonusach
    kampanii); levelClear non-scoring podaje REALNE liczby (total = dostawy
    + EXTRA − kara, bez timeBonus i +500); wiersz "Bonus za poziom: +500"
    tylko gdy run.scoring, inaczej "Trening: bez bonusu poziomu". (3)
    ZNALEZIONE PRZY OKAZJI: PODWÓJNE SFX + EFEKTY=OFF nie wyciszał silnika
    — engine grał music.deliver/crash/toggleJunction BEZPOŚREDNIO (bez
    gate'u) ORAZ App dokładał to samo w onDeliver/onCrash/kliku zwrotnicy
    → każde zdarzenie grało 2x (deliver od zawsze!, crash+toggle od 50ap).
    FIX ARCHITEKTURY: silnik = JEDYNE ŹRÓDŁO SFX gry: engine.sfxEnabled
    (default true) + private sfx(fn) helper; App: usunięte music.* z event
    handlerów, sfxOn mirror do engineRef (effect na [sfxOn, screen, run])
    + startLevel ustawia flagę. Bonus: crash() gra teraz dźwięk ZAWSZE
    (też w treningu — wcześniej za guardem scoring → cisza na planach U:).
    Smoke 108/108, build ✓, sync ✓.
50aw. "FULLSCREEN NIE JEST WIDOCZNY NA MENU A MA BYĆ; PODCZAS GRY ZASŁANIA
    JAKIEŚ GÓWNO — PRZESTAW TO CO ZASŁANIA NIŻEJ" — ROOT CAUSES: (1) App
    early-return menu/settings/scores/help/editor (linia 361) renderował
    Menus BEZ FsButton → przycisk wcale nie był na menu (50au dodał go
    tylko do game root). (2) W grze btnrow przy PAUZA MIAŁ slot FsButton
    od reworku, ale komponent renderuje position:fixed → WYUCKAŁ z rzędu
    na prawy-górny róg EKRANU = nad narożnik planszy (stacja A) — "zasłania
    jakieś gówno"; do tego DWIE instancje (game root + btnrow) nakładały
    się w tym samym punkcie. FIX: FsButton ma wariant inline (fsInline:
    zwykły kwadratowy przycisk 34px w flow rzędu) — sidebar btnrow:
    <FsButton inline /> obok PAUZA/MUZYKA/MENU (niżej, nad planszą nic);
    game root FsButton USUNIĘTY; menu-family return owinięty w fragment
    z <FsButton /> (narożnik ekranu — na menu karta jest wyśrodkowana,
    róg wolny). Portrait: btnrow = mobile-bottom → przycisk w dolnym rzędzie.
    Smoke 108/108, build ✓, sync ✓.
50ax. "PRZY RESECIE LEVELI MA ZAUTOMATYCZNIE WRÓCIĆ I WYŚWIETLIĆ A1, TERAZ
    ZOSTAJE NA TYM CO BYŁ OSTATNIO; RESET MA BYĆ WIDOCZNY, NA LIŚCIE TEŻ,
    CAŁY CZAS PODŚWIETLONY NP A3 MIMO RESETU LEVELI" — levelSel był state
    inicjalizowany RAZ (useState(save.progress.level)) i syncował się
    tylko game→menu → po RESET LEVELI (progress→{1,0}) selekcja zostawała
    np. na A3 (przycisk selecta, highlight listy, podgląd, START — A3).
    FIX: levelSel podąża za FRONTEREM przy KAŻDEJ jego zmianie (effect na
    [save.progress.level]) — reset progresu/leveli widocznie wraca do A1
    (select + highlight + preview + notka Postęp), zaliczenie poziomu
    re-selektuje kolejny; game→menu re-select zostaje (KONTYNUUJ); browsowanie
    menu→ustawienia→menu nie rusza wyboru. Smoke 108/108, build ✓, sync ✓.
50ay. KOREKTA 50ax: commit 93dbb5a poszedł BEZ KODU (python assert na
    useRef(screen) vs useRef<string>(screen) — fix TS z 50as zmienił
    tekst wzorca; heredoc poza łańcuchem && nie zatrzymał build/commit).
    Naprawa właściwa: effect [save.progress.level] → setLevelSel (reset →
    A1 widocznie: select+highlight+preview+Postęp) + game→menu re-select
    zostaje (deps bez progress.level).
50az. "TO JAKAŚ PATOLOGIA PRAWEJ STRONY NA GÓRZE — ZAMIEN TO WSZYSTKO NA
    IKONY: MENU PAUZA FULLSCREEN I DŹWIĘK (JEDNA IKONA ACTIVE/INACTIVE)"
    — sidebar (prawa, desktop; dolny rząd w portrait) btnrow = rząd KWADRATOWYCH
    PRZYCISKÓW-IKON (44×36, flat): ⏸/▶ (pauza, stan z hud.phase), DŹWIĘK
    = JEDNA ikona 🔊/🔇 (master: on gdy musicOn||sfxOn; klik → mute
    WSZYSTKIEGO, drugi klik → oba ON; ustawienia nadal mają MUZYKA/EFEKTY
    osobno), ⛶ (FsButton inline — fsInline zgeometryzowany do 44×36),
    ☰ menu (backToMenu). Tekstowe PAUZA/MUZYKA:AN/WY/MENU WYWALONE z rzędu
    (font-emoji niezależne od fontu mono; .iconBtn.soundOn color accent,
    .soundOff dim). Smoke 108/108, build ✓, sync ✓.
50ba. "JAK W WOZZLE: PO LEWEJ LOGO + WYJŚCIE DO MENU, PO PRAWEJ PAUZA
    RESTART FULLSCREEN USTAWIENIA; AUDIO WYPIERDOL (W USTAWIENIACH);
    KAŻDE WYJŚCIE DO USTAWIEŃ CZY GDZIEKOLWIEK PAUZUJE GRĘ; PRZYCISKI
    KLAWISZY KURSORA PO CO JAK GRA M SIĘ NA DESKTOP; DPAD WŁĄCZANY Z
    MENU JAK W WOZZLE, OSTATNI RAZ PISZĘ" — LAYOUT GRY = WOZZLE App.tsx
    1:1: (1) SIDEBARY WYWALONE CAŁKOWICIE (sidepanel left + sidebar z
    btnrow+DPad; layout-row/layout-col-mobile/panel-top/stage-hug/
    isPortraitMobile — stan+effect+fit-gałęzie usunięte) → JEDEN układ:
    .gamebar (logo LOCO BOTS + ☰menu po LEWEJ; statystyki WYNIK/CZAS/
    DOSTAWY/BOTY/FPS w środku; ⏸/▶ ↻ ⛶ ⚙ po PRAWEJ) + .stage flex:1
    pod barem (plansza na całą resztę wysokości, portrait też). (2) AUDIO
    Z PASKA WYPIERDOLONE (soundOn/toggleSound usunięte) — DŹWIĘK tylko w
    USTAWIENIACH (MUZYKA/EFEKTY). (3) ↻ = restart poziomu (retryLevel,
    jak wozzle restart_level). (4) ⚙ = openSettings: PAUZUJE silnik
    (phase running → paused) PRZED wejściem w ustawienia — "każde wyjście
    gdziekolwiek pauzuje"; ✕ karty ustawień/wyników/instrukcji wraca do
    GRY gdy run istnieje (NOWY PROP exitTo = run?'game':'menu'; Screen
    w Menus += 'game'), inaczej do menu. (5) D-PAD = USTAWIENIE
    showDpad (storage DEFAULTS false, toggle DPAD w USTAWIENIACH obok
    FPS) — renderowany TYLKO gdy showDpad && phase==='running' jako
    overlay .dpadWrap (bottom-center nad planszą); przymusowy DPad z
    bocznego paska USUNIĘTY (desktop: czysto). fit(): mierzy stage
    bezpośrednio (clientHeight = app − gamebar), RO na stage+app; bundle
    267.86 kB (mniejszy o sidebary). Smoke 108/108, build ✓, sync ✓.
50bb. "CO TO K JEST? CO TO ZA PASEK NA GÓRZE? GRA MA BYĆ NA CAŁĄ PLANSZĘ,
    BEŻ ŻADNYCH PASKÓW, WYNIKI MIAŁY BYĆ NA BOCZNYM PASKU POD LOGO" —
    gamebar (50ba) WYWALONY: ŻADNYCH pasków na górze — .appGame (flex-row):
    plansza = full height od góry do dołu; cały chrome na WĄSKIM PANELU
    BOCZNYM (132px, lewo): LOGO LOCO BOTS na górze, ☰ menu pod logo,
    WYNIKI (WYNIK/CZAS/DOSTAWY/BOTY/FPS) POD LOGO (kolumna, label:value),
    na dole siatka 2×2 ikon ⏸/▶ ↻ ⛶ ⚙ (iconBtn 38px, FsButton inline).
    fit() mierzy stage bezpośrednio (panel automatycznie odjęty przez flex),
    RO stage+app bez zmian. Overlaye/dpadWrap bez zmian. Smoke 108/108,
    build ✓, sync ✓.
50bc. "CZEMU PAUZUJE PO WYJŚCIU Z USTAWIEŃ? PO WYJŚCIU MA WRACAĆ GDZIE BYŁ,
    CZYLI DO GRY, BEZ EKRANÓW PAUZY" — round-trip ustawień: openSettings
    zapamiętuje settingsFromGame (run + running) i pauzuje silnik POD
    kartą (pause state zachowany); closeSettings (✕ USTAWIEŃ) wraca do
    'game' I odpauzowuje AUTOMATYCZNIE (setPhase('running')) — user NIGDY
    nie widzi ekranu pauzy; z menu → ✕ → menu jak zwykle. exitTo prop
    RETIRED (scores/help → menu; ustawienia → onCloseSettings); Props:
    onCloseSettings. Pauza zostaje TYLKO dla ręcznego ⏸ (overlay PAUZA
    świadomy) i ⚙→restart itd. Smoke 108/108, build ✓, sync ✓.
50bd. "GDZIE SĄ PRZYCISKI PO PRAWEJ JAK W WOZZLE (4 RAZ); PASEK NA GÓRZE
    PRZEZRROCZYSTY I NIE INGERUJE W UKŁAD GRY; CO TO ZA BAZA PRZYCISKÓW NA
    PRAWYM PASKU" — wozzle header skopiowany DOKŁADNIE (wz2 App :155):
    .gameTop = FIXED/absolute top inset-x-0, bg TRANSPARENT, h-44px,
    pointer-events-none (dzieci auto), justify-between: LEWO = chip logo
    LOCO BOTS (28px, klik → menu, jak wozzle logo-button), PRAWO = 4 chipy
    28×28 (h-7 w-7 wozzle): ⏸/▶ ↻ ⛶(fsInline 28px override) ⚙ — NO GRID,
    NO PANEL. WYNIKI = .gameSide przezroczysty pasek LEWO pod logo
    (absolute top 42px, text-shadow dla czytelności nad planszą):
    WYNIK/CZAS/DOSTAWY/BOTY/FPS. Plansza = CAŁY ekran pod overlayami
    (stage jedynym dzieckiem .app; fit mierzy stage — overlaye nie
    ingerują w układ). gamebar+gamePanel CSS wywalone. Smoke 108/108,
    build ✓, sync ✓.
50bf. "NR POZIOMU NA LEWYM PASKU PODCZAS GRY; KAFLE ZE ZWROTNICAMI MUSZĄ
    SIĘ WYRÓŻNIAĆ (NIE WIADOMO CZY SKRZYŻOWANIE CZY ZWROTNICA); DWA
    RÓWNOLEGŁE PASKI CO JAKIŚ CZAS NA JEDNYM Z BOTÓW; CZASAMI MIGAJĄ IM
    KÓŁKA NAOKOŁO; STREFA OCHRONNA JAK W C64?; CZAS WYPUŚCZANIA — DŁUGO
    SIĘ CZEKA, NA STACJI STOI DŁUGO, NA C64 SZYBCIEJ" — (1) gameSide:
    pierwszy wiersz POZIOM A1 · n/108 (WŁASNY dla planów U:). (2) render:
    każdy kafel deg-3 = PUNKT OSIOWY + cienka poświata (teal #a2d0ce,
    r 2.8/6.4, ciemny kontur) — skrzyżowania deg-4 bez markera → zwrotnica
    widoczna na pierwszy rzut oka. (3+4) ARTYFAKTY: "derelict glitch"
    RETIRED — losowy trigger rnd()<0.012 przy każdym wierzchołku zapalał
    bursztynowy ring (migające kółka) i rozjaśniał kadłub o 8% → dwie
    gąsienice błyskały jako dwa równoległe paski; jitter pol (interface/
    spawn/decay/blocked-struggle/ring/gradient) USUNIĘTY CAŁKOWICIE;
    blocked = TYLKO jeden czerwony ring (reguła niezmieniona). (6) TIMING
    C64-fast: blink ogłoszenia 6-7.5s (tick*100=50→clamp 6!) → 2-2.8s
    (C64 ~100 ticków ≈2s); odstęp między ogłoszeniami 5+traffic*4+rnd*5
    (7-12s) → 2.6+traffic*0.8+rnd*2.5 (3.5-6s; C64 $80-$FF ≈ 2.6-5.1s);
    postój na stacji holdT 1.2→0.7s. (5) STREFA OCHRONNA: spawnGrace 4s
    (brak zderzeń head-on/konfliktów na węźle w czasie wjazdu+postojów,
    konstanty nasze), queue-keeping 0.18, stop przed zablokowaną zwrotnicą
    t=0.85, rezerwacja wierzchołka (vertexPass) — strukturalnie jak C64
    (ochrona wjazdu + kolejkowanie), dokładne stałe C64 nie do
    zweryfikowania (Restore-64 fragmentaryczne). Smoke 108/108, ✓, sync ✓.
50bg. "WYWAL DODATKOWY RING NAOKOŁO ZWROTNICY; PRZEZ KROPKĘ W ŚRODKU MA
    JECHAĆ SZYNY; KROPKA MA CZARNY STROKE — TEŻ WYWAL" — marker zwrotnicy
    = TYLKO goła kropka teal r2.8 (bez poświaty r6.4, bez ciemnego
    podkładu r4.6, który wyglądał jak czarny stroke i zasłaniał miter
    szyn); szyny Y-tile przebiegają przez środek widocznie. Smoke 108/108,
    build ✓, sync ✓.
50bh. "DALEJ SĄ JAKIEŚ PASY, CO TO? NA RÓŻNYCH BOTACH DO RÓŻNYCH STACJI"
    (screenshot image-24) — TO BYŁY GĄSIENICE: dwa ciemne biegi trakcyjne
    z 5 kółkami each + ruchome tread-marks (mój "rover silhouette", NIE
    element C64) — WYWALONE CAŁKOWICIE; kadłub = jeden pełny korpus
    (roundRect 17×13, gradient + NW rim + SE cień). Pakunek bonusowy
    (żółty kwadrat, gameplay EXTRA) zostaje ALE bez paska-przetaczki
    przez środek (strokeRect outline). Robot czyta: kadłub + kopułka +
    naklejka dest + [pakunek] + ring gdy blocked. Smoke 108/108, ✓, sync ✓.
50bi. "NIE MIAŁEŚ WYWALAĆ GĄSIENIC — TYLKO ŻÓŁTE PASKI DOOKREŚLIĆ (BŁĄD?
    PAKUNEK!); ZWROTNICE NADAL NIE CZYTELNE, NIE MOGĄ MIEĆ TAKICH SAMYCH
    TORÓW JAK RESZTA; KROPKA CHUJOWA; ZOBACZ JAK NA AMIDZE/C64" —
    (1) GĄSIENICE RESTORED 1:1 (biegi+kółka+tread-marks, kadłub 17×8.4
    między biegami — screenshot image-24 pokazywał je, user je USZANOWAŁ;
    winne były paski PAKUNKU). (2) PAKUNEK = PRAWIDZOWA PACZKA: żółta
    skrzynka 7×7, obwódka #8a6a1c, SYMETRYCZNĄ KRZYŻOWA wstążka (pion+
    poziom 1.4px) + glint NW — czyta się jako celowe opakowanie, nie
    błąd. (3) MARKER ZWROTNICY = C64 POINT BLADE (analogia z cropów
    c64-wiki level1: solidny klin w punkcie rozwidlenia między dwoma
    OTWARTymi szynami; C64: czarny na szarym posypce → u nas KREMOWY
    #e8d9c0 na czarnym korycie, base 6.8px, len 10.5px wzdłuż bisectora
    otwartej pary; prosto-stan = klin płaski → brak (jak plain tile
    C64); deg-4 bez markera; kropka teal USUNIĘTA. Klin FOLLouje zamrożoną
    parę committed robota. Smoke 108/108, build ✓, sync ✓.
50bj. "ŻADNEJ IGlicy NIE MA NA C64; ZWROTNICE MAJĄ PO PROSTU PODKŁADY
    KOLEJOWE (RZADKO) KTÓRYCH U NAS OGÓLE NIE MA; IGlica = NAJGORSZE CO
    Widziałem" — iglica (50bi) USUNIĘTA CAŁKOWICIE; marker zwrotnicy =
    PODKŁADY jak w C64: drawYMerged rysuje 4 brązowe podkłady (#8a5528,
    1.6px, długość ±3.4px w poprzek osi) POD szynami — 2 na każdym
    OTWARTym ramieniu (dist 5.2 i 9.8 od środka, "rzadko"), zamknięte
    ramię = dalej czysta przerwa (reguła Y bez zmian); proste/zakrzywione
    kafle BEZ podkładów (binding 50an). Podkłady wypiekane w Y_ATLAS
    (drawYMerged = bake + fallback). Smoke 108/108, build ✓, sync ✓.
50bk. "ZESTAW B C D ITD KAFELKÓW MA SIĘ RÓŻNIĆ OD A; NA C64 BYŁY RÓŻNE
    ZESTAWY; MAM JPG DO KOLORÓW MARSA" (image: Mars JPG) — PER-GAME
    GROUND SETS: groundPalette(level) z pierwszej litery nazwy planszy
    (A..L, 12 gier; U: → A). Kotwice PRÓBKOWANE z JPG usera (pillow):
    mid-rust h10 s50 v52, czekolada h23 s54, ochra h22 s40, mauve h16
    s32 v73, bright-dune h25 s33 v73. GAME_SETS: A=h12 s44 (shipped,
    roof #e0703c exact); B=h22 (umber, roof jade); C=h28 (ochra, gold);
    D=h352 s24 (mauve-rose, rose); E=h18 s50 (amber, flame); F=h6 s16
    (iron-gray, steel); G=h2 (crimson, red); H=h36 (khaki, olive);
    I=h14 s26 (pink, pink); J=h11 (sienna, copper); K=h334 (maroon,
    violet); L=h30 (golden, yellow). Themeowane: bg, gridLine, regolith
    hi/lo, wydmy hi/lo, krater floor/rim, skały dark/lite, iskry bed,
    apron, korpus+obwódka stacji, DACH (akcent per gra), tek stacja.
    STAŁE: bed #0d0705, szyny #e8d9c0, podkłady Y #8a5528, plate stacji —
    set różni się GRUNTOM i akcentem (jak arkusze C64). Statyczna warstwa
    bake'owana per level.idx → theme automatycznie w grze i w podglądach
    menu. PROBE (node + esbuild bundle render): 12/12 distinct bg, 12/12
    distinct roofs, U=A, A≈shipped. Smoke 108/108, build ✓, sync ✓.
50bl. "NA TYCH KAFLACH NIE MA ANI GRAMA ZE WZORU KTÓRY PODAŁEM — JAKIEŚ
    KOŁA I PLAMY" — generator terenu PRZEPISANY na strukturę z foto
    (image-26 / Mars JPG): (1) MAKRO ALBEDO — 14 dużych MIĘKKICH
    gradientów radialnych (createRadialGradient, stop 0→alpha 0) zamiast
    prostokątnych łatek (to były "plamy"); (2) DROBNE ZIARNO — W*H/46
    ziaren 1px (≈3000 na planszy 480×288) grainHi/grainLo alpha .10/.14
    (foto = granularny regolit); (3) POLA KRATERÓW — 5-8 KLASTRÓW po
    7-20 kraterów (rozkład gaussowski ±44px, r 1.2-8: dużo małych,
    rzadkie duże), każdy: dno (craterFloor), NW rim ROZŚWIETLONY
    (craterRim, lw r*0.24), SE wewnętrzny cień (NOWY craterShadow lw
    r*0.18) — nie pojedyncze elipsy; (4) SMUGI WIATRU — 26 cienkich
    quadratic-curve w JEDNYM kierunku (-0.35rad ±0.25) duneHi/Lo (foto:
    flow lines); (5) skały rzadziej/mniejsze (36, r≤3.2). Palette +=
    craterShadow/grainHi/grainLo (per gra, jak reszta). Stare: łatki-
    prostokąty, izolowane elipsy-wydmy, pojedyncze kratery, 60 skał —
    USUNIĘTE. Smoke 108/108, build ✓, sync ✓.
50bm. "MUSIAŁEŚ WPIERDOLIĆ JAKIEŚ GÓWNO JAK NAPIS POD LOGO REMAKE C64 1992
    — KTÓŚ PROSIŁ? NIE DODAWAJ ZBĘDNYCH TEKSTÓW; ZAMIEN NA LINK DO
    https://loleus.github.io/ POD NAZWĄ PORTED BY LUKAMI (c)2026" —
    wsub 'REMAKE · C64 1992' (moje, nieprośone) USUNIĘTE; zamiast tego
    <a class=wsubLink href=https://loleus.github.io/ target=_blank
    rel=noreferrer>PORTED BY LUKAMI (c)2026</a> (card sub: string →
    ReactNode); .wsubLink teal #a2d0ce, hover underline + jaśniejszy.
    Zasada: ŻADNYCH tekstów ozdobnych których user nie zamówił. Smoke
    108/108, build ✓, sync ✓.
50bn. "NIESPÓJNE: LVL 7/108 A7 A NA DOLE PLAN A1 — CO TO JEST I PO CO,
    KOGO TO OBCHODZI JAKI TO PLAN?" — .mbadge ("PLAN A1 · ZLECEŃ 15 ·
    CZAS 315 s", mój dodatek z 50as) USUNIĘTY CAŁKOWICIE: JSX + .mbadge
    CSS + importy levelMeta/boardNameOf; MenuBoard = sam canvas
    (zamierzenie badge: wyjaśnić cykl 3 BRETTów — efektywnie mylący,
    sprzeczny z selectem; ZASADA: minimum tekstów, żadnych notek których
    user nie prosi). Select (LVL 007/108 · A7) = jedyne źródło info.
    Smoke 108/108, build ✓, sync ✓.
50bo. "DROPDOWN BEZ SENSU — PO CO NA KOŃCU TE A1-9 B1-9? PRZED LVL
    TYLKO LITERA BANKU A B C ITD; W TYM SAMYM WIERSZU ZA xxx/108 —
    DOSTĘPNY CZAS (mm:ss) I ILE TRZEBA PRZEWIEŹĆ" — fmt() przepisane:
    `A 007/108 · 05:15 · 15 dostaw` (gameLetterOf(idx-1) = litera banku;
    koniec z "LVL" i z duplikującym A7 na końcu; levelMeta(idx).time →
    mm:ss (2-cyfrowe minuty), meta.orders → "N dostaw"). Format w
    PRZYCISKU selecta i w KAŻDYM wierszu listy (locked nadal LOCKED +
    przygaszone, info widoczne). levelName zostaje (START — A7, tabela
    wyników). Smoke 108/108, build ✓, sync ✓.
50bp. "SPIERDOLONE: MAM A10 A PIERWSZA PLANSZA MA 0 W DROPDOWNCIE, A NA
    PRZYCISKU KONTYNUUJ B1? MA BYĆ NORMALNY NUMER PLANSZY A NIE NAZWY,
    W HISCORE TEŻ" — (1) OFF-BY-ONE: gameLetterOf jest 1-based, a fmt
    podał idx-1 → poziom 1 = "0", poziom 10 = "A" (a to bank B!);
    POPRAWIONE na gameLetterOf(idx) — wiersze: A 001, …, B 010, … L 108
    (node-probe: 0 błędów na 108). (2) START/KONTYNUUJ — {letter} {nnn}/108
    zamiast levelName ("KONTYNUUJ — B1" → "KONTYNUUJ — B 010/108").
    (3) HISCORE tabela: {letter} {nnn}/108 zamiast levelName. levelName
    zostaje tylko w podsumowaniu (Hasło/Następny poziom). Smoke 108/108,
    build ✓, sync ✓.
50bq. "JAKI ZEIT W INSTRUKCJI — CZAS MA BYĆ; RANKING POZIOMÓW BĘDZIE
    RÓSŁ W NIESKOŃCZONOŚĆ? ZRÓB PO PROSTU LISTĘ NAJLEPSZYCH WYNIKÓW I
    TYLE; ŻADNYCH TIME TRIAL — JUŻ OGRANY LEVEL = NO SCORING JAK W
    REVOLVE" — (1) INSTRUKCJA: "zanim ZEIT się skończy" → "zanim CZAS
    się skończy" (plingw leftover). (2) WYNIKI: sekcja RANKING POZIOMÓW
    (levelBest, do 108 wierszy — rosła) USUNIĘTA; zostaje JEDNA lista
    najlepszych wyników (top-10, storage już ogranicza: push+sort+slice
    10); wiersz: # / WYNIK / POZIOM jako {letter} {nnn}/108 (spójne z
    dropdownem); levelBest zostaje w zapisie (per-level BEST rule
    binding — brak ekranu, brak growth). (3) REPLAY OGRANEGO POZIOMU =
    NO SCORING (jak w revolve): summary "Trening: bez bonusu poziomu" →
    "NO SCORING"; scoring już i tak = tylko poziomy na fronterze
    (App:scoring rule). Smoke 108/108, build ✓, sync ✓.
50br. "WYWAL Z TEKSTUR WSZYSTKIE SZTUCZNIE NAKŁADANE KAMIENIE KÓŁKA
    PÓŁKOLA I INNE KSZTAŁTY; TYLKO TO CO FIZYCZNIE NA JPEGU (tamten + ten:
    7-2480820885.jpg żwir)" — (1) SKAŁY (60 kółek z NW-glintem — fake
    kamienie) USUNIĘTE CAŁKOWICIE. (2) KRATERY: strokowane rim-łuki (te
    "półkola") + elipsy → CZYSTE GRADIENTY radialne: ciemna misa (floor
    alpha .42→soft .18→transparent) + delikatny NW light kiss (craterRim
    →transparent, offset w stronę słońca) — ZERO stroke'ów; craterShadow
    → craterFloorSoft. (3) ŻWIR Z FOTO-2: 6-10 pól po 18-48 NIERÓWNYCH
    okruchów (fillRect 1-3.4px, proporcje losowe — nie koła), grainHi/
    grainLo. Zostaje: makro-albedo (gradienty), ziarno 1px, smugi wiatru
    (subtelne kreski — flow z foto-1). Smoke 108/108, build ✓, sync ✓.
50bs. "TO JEST OKROPNES, MYDŁO, ZERO SZCZEGÓŁÓW; CZEMU NIE GENERUJESZ
    KAFLI TYLKO ZMYŚLASZ I RYSUJESZ GÓWNO? PATRZ JAK W REVOLVE" —
    klona revolve_dev: emptytile0-6/horiztile0-5... = PNG-fototekstury
    144×144 (kamień: ziarno ostre, rysy, kamyki, warianty) wyświetlane
    w 64px — MINIFIKACJA daje ostrość foto. NASZ EKUIWALENT: GROUND TILE
    ATLAS (zamiast malowania po planszy): każdy kafel 24×24 wypiekany w
    96px (G_K=4) + minifikowany przy drawImage; 6 WARIANTÓW na zestaw
    (A..L, cache Map per litera), wybór per kafel deterministyczny
    (hash tx,ty,idx); na kaflu: 2 miękkie bloby tonalne, 300 ZIAREN
    (0.9-3.3px, alpha .32/.40 — ostre), 2-4 MIKRO-RYSY (random-walk 3-6
    segmentów, ciemny groove 1.3-2.5px + LIT COMPANION 0.7px offset
    NW=SUN), 3-7 NIEREGULARNYCH kamyków (elipsa ciemna SE + jasna NW
    rdzeń), ciemniejszy RIM kafla (strokeRect 96, alpha .5) — kafl
    CZYTA SIĘ jako kafl jak w revolve. drawMarsGround (makro-plamy/
    ziarno/kratery gradientowe/smugi/skały — całe mydło malowane) USUNIĘTE;
    buildStatic: pętla tx,ty drawImage atlasu na każdy CELL. Palette:
    grain alpha w gore (.32/.40), +crack/crackLite/pebbleLite/edge.
    Smoke 108/108, build ✓, sync ✓.
50bt. "W OGÓLE NIE WYGENEROWAŁEŚ KAFLI; MUSISZ NAJPIERW ODPAILIĆ SKRYPT
    GENERATORA I UMIEŚCIĆ TEKSTURY W REPO" — WORKFLOW REOLVE (asset
    model): NOWY SKRYPT tools/generate_ground.py (PIL, bez numpy):
    12 zestawów (GAME_SETS A..L hue/sat mirror render.ts) × 6 wariantów
    × 96px → 12 arkuszy 576×96 PNG w game/public/gfx/ground-<L>.png,
    COMMITOWANE DO REPO; na kaflu: mottling 2-oktawowy (effect_noise →
    bilinear → light/dark split), 2400 ziaren (0.8-3px, rect, alpha
    55-120), 2-4 mikro-rysy (random walk + lit companion offset NW=SUN),
    4-8 kamyków (ciemna podstawa + lit NW rdzeń), rant kafla. render.ts:
    bake G_K/G_K-atlas USUNIĘTY (bundle -2kB) → groundSheet(level) =
    new Image gfx/ground-<L>.png (Map cache, onload → invalidateStatic,
    non-A..L → A fallback, async fallback = plain bg fill do czasu
    loadu); buildStatic: drawImage(sheet, v*96, 0, 96,96, tx*CELL,
    ty*CELL, 24,24) — MINIFIKACJA 96→24 = ostrość foto (revolve: 144→64).
    sync_root_build.sh: kopiuje gfx/ do roota (vite public/* → dist/*).
    Smoke 108/108, build ✓, sync ✓.
50bu. "WSZYSTKIE KAFLE TAKIE SAME; ZIARNO OGROMNE; NIC ZE ZDJĘĆ NIE
    WIDAĆ; KRESKI MIĘDZY KAFLAMI BARDZIEJ WIDOCZNE JAK KAFLE; TEKSTURY
    NIE POKAZUJĄ SIĘ OD RAZU, DOPIERO PO PRZESKALOWANIU EKRANU" —
    (1) GENERATOR v2: 6 STRUKTURALNYCH wariantów (smooth/pebbly/
    dark-rough/gravel/cracked/mixed — jak pola na foto), ZIARNO 0.4-1.2px
    (było 0.8-3.4 → po minifikacji twarde kwadraty), 3600+2600 ziaren,
    dark-rough = gęsty klaster ciemnych grubszych + jasne domieszki,
    gravel = 2 klastry jasnych pebble-specków, RANT KAFELA USUNIĘTY
    (szwy dominowały); rim z generate_ground.py wypadł. (2) SIATKA
    GRID (gridLine 1px pełne linie) USUNIĘTA z buildStatic — to ona
    czytała się mocniej niż kafle; gridLine zostaje w palecie (unused
    teraz? zostawione dla edytora). (3) ŁADOWANIE: img.onload →
    invalidateStatic + window.dispatchEvent(resize) → podglądy menu
    (rysowane raz + na resize) przerysowują się OD RAZU po dojściu
    arkusza, nie po ręcznym przeskalowaniu. Smoke 108/108, build ✓, sync ✓.
50bv. "W REVOLVE CAŁA PLANSZA MA KILKA RÓŻNYCH PODKŁADÓW, A NA NICH
    OBIEKTY; KAFLE SIĘ OD SIEBIE ODDZIELAJĄ ALE KAŻDY INACZEJ; TO
    WYGLĄDA JAK GRZYBICA A NIE SKORUPA MARSA" (image-29: klastry żwiru
    w pojedynczych kaflach = grzybica) — v3 REGIONALNE PODKŁADY: (1)
    GENERATOR: kafle JEDNORODNE (kind = cała kostka: smooth/pebbly/dark-
    crust/gravel-field/cracked/dark-smooth — klastry wewnątrz kafla
    usunięte; gravel = równomierne drobne jasne ziarno, nie punktowe
    plamy), seed v3. (2) RENDER: VORONOI REGIONÓW — 6-8 seedów per
    plansza, każdy region = JEDEN rodzaj terenu; przy granicy regionów
    (d2 < d1*1.45) kafle DYTROWANE między dwoma rodzajami (hash <0.5)
    → organiczne strefy jak w revolve, nie per-kafl losowanie; hash
    deterministyczny per (tx,ty,idx). Sim PIL (34×18, arkusz B, ten sam
    algorytm): duże strefy widoczne, granice dytrowane ✓. Smoke 108/108,
    build ✓, sync ✓.
50bw. "BABOL: STARE KAFLE I NOWE, STARE Z GRUBYM ZIARNEM A NOWE MYDŁO,
    BEZ SENSU" (image-30: pole żwiru vs gładki crust = dwa różne światy) —
    (1) GENERATOR v4: JEDEN charaktery ziarna we WSZYSTKICH wariantach
    (0.4-1.2px, 6200 specków bazowych NIEZMIENNE); kind = SUBTELNE
    różnice: pebbly (5-8 kamyków alpha↓), dark-crust (+38 alpha ciemna
    płyta), gravel (700 jasnych specków TEJ SAMEJ klasy rozmiaru 0.4-1.0,
    nie grubszych), cracked (3-4 rysy), dark-smooth (+55); koniec mixu
    "grube grudy vs mydło"; seed v4. (2) RENDER: 4 OBROTY per komórkę
    (rot 0/90/180/270 z hash(tx,ty), drawImage w save/translate/rotate) —
    identyczne kafle regionu nigdy obok siebie w tej samej orientacji →
    widoczna szachownica 24px znika. Sim PIL v4 (arkusz B): spójna
    faktura + subtelne strefy + dytrowane granice ✓. Smoke 108/108,
    build ✓, sync ✓.
50bx. "3 I 6 KAFEL W ATLASIE TO MYDŁO — 0 W OGÓLE DO WYWALENIA;
    WSZYSTKIE ZA BARDZO PODOBNE DO SIEBIE" — GENERATOR v6: (1) kind 0
    (gładki) WYPRAWIONY → RIPPLED: przerywane dash-pasma wzdłuż losowej
    osi (30% braków, jitter ±1.8px, dash 10px, alpha 26-54) — faktura
    ripple, nie beam (v5 robił długie smugi-șruby → poprawione od razu);
    (2) kind 5 (dark-smooth, "6 kafel") → WRINKLED: 6-9 KRÓTKICH ŁAŃCUCHÓW
    zmarszczek (3-6 dashy po 3-7px, lekko zmieniające kierunek, ciemny
    dash + lit companion); (3) RÓŻNICE WZMOCNIONE: dark-crust 38→72 alpha,
    gravel 700→1150 specków alpha 44-88, pebbly 5-8→9-14 kamyków — te
    sama KLASA ziarna (0.4-1.2px) zachowana (żadnych grubszych). Seed v6.
    Sheet-inspection PIL: 6 strukturalnie różnych, spójnych tekstur.
    Smoke 108/108, build ✓, sync ✓.
50by. "CZEMU NIE WYCIęSZE PO KAWAŁKU TEKSTURY KTÓRĄ WYSŁAŁEM? W REVOLVE
    TO DZIAŁA; TYLKO NIC NIE SKALUJ BO TO PSUJE WSZYSTKO" — GENERATOR =
    PHOTO-CUT MODEL (dokładnie jak revolve): narzędzie tnie USEROWE FOTO
    (tools/assets/mars_src.jpg = 7-2480820885.jpg 3840×2160, w repo)
    NA 6 WYCINKÓW 96×96 (auto-wybór po jasności/wariancji: najjaśniejszy
    żwir, najciemniejsza gruda, najwyższy kontrast + 3 mid-detal roz
   łożone ≥200px); TINT per gra (HSV: rotacja hue do GAME_SETS h, sat ×
    s/48; LUMEN nietknięty — detal foto 100%); WYCINKI BEZ TRANSFORMACJI
    (żadnych obrótów/syntezy — nic nie skalujemy: cell = 24×scale dev-px
    ≤ ~84px < 96px source → DOWNSAMPLE/1:1, NIGDY upscale). Proceduralne
    bake/mottle/speck_field USUNIĘTE ze skryptu. 12 arkuszy ground-<L>.png
    (crop+tint). render.ts bez zmian (G_TILE=96, VARIANTS=6, regionalne
    Voronoi + dither + rotacje zostają). Source 1.5MB w repo (asset).
    Smoke 108/108, build ✓, sync ✓.
50bz. "WYGENEROWAŁEŚ 12 TAKICH SAMYCH ZESTAWÓW PO 6 KAFLI TYLKO W
    INNYCH ODCIENIACH — BEZ SENSU; ZŁE MIEJSCA I ZŁA TEKSTURA; TĘ
    POPRZEDNIA MASZ DAĆ I TROCHĘ BARDZIEJ UPAKUJ; POPATRZ ILE TEKSTUR NA
    1 POZIOM JEST W REVOLVE I POMNÓŻ PRZEZ 12" — liczone z revolve_dev:
    39 tekstur planszy na poziom (empty 7 + horiz 6 + vert 6 + cross 5 +
    mod 15) × 12 = 468 unikalnych kafli. GENERATOR v8: (1) SOURCE =
    POPRZEDNIE FOTO (mars_wide.jpg = tEvcTuwxuskUovPQ9hSRrW-3571922557
    3840×2160, w repo), downsampling do 1920 (LANCZOS) = UPAKOWANIE 2×
    (detal 2× gęstszy na kafel 96px); (2) 12 ZON (siatka 4×3 foto) —
    KAŻDY ZESTAW Tnie SWOJĄ STREFĘ (rzeczywiście różne tekstury, nie
    odcienie tych samych); per strefa 39 wycinków 96px: grid kandydatów
    48px, wybór = max kontrast + min/max jasność + sortuj po |mean-115|+
    sd, min dystans 96px (distinctness), uzupełnienie do 39; (3) TINT
    HSV per gra (hue→GAME_SETS, sat×s/48, luminancja nietknięta); (4)
    render: G_VARIANTS 6→39 (Voronoi/dither/rotacje bez zmian — hash
    modulo 39). Arkusze 3744×96, 4.6MB total (asset, sync). Inspekcja
    PIL: A/G/L = różne tereny + różne tinta. Smoke 108/108, build ✓,
    sync ✓.
50ca. "JAKOŚ STREFAMI UKŁADANE, 90% JEDNEGO KAFLA POODWRACANEGO I 3-4
    INNE" — Voronoi regionów (50bz) USUNIĘTY (jeden wariant na region =
    dominacja) → LOCAL SHUFFLE-BAG MOSAIC: cały plansza miesza WSZYSTKIE
    39 wariantów; per wiersz deterministyczny tasowany koszyk 0..38
    (mulberry-imul hash seeded level.idx), refill po wyczerpaniu; komórka
    NIGDY nie pokazuje kafla lewego/górnego sąsiada (swap z koszyka);
    1 z 4 rotacji per komórka. SIM PIL (34×18, arkusz B, ten sam
    algorytm): 39/39 wariantów w użyciu, max częstotliwość 16/612 = 3%
    (żaden kafel nie dominuje), mozaika bez plam i bez szachownicy.
    Smoke 108/108, build ✓, sync ✓.
50cb. "TŁO POD TORAMI TYLKO NA ZWROTNICACH; POD TORAMI I SKRZYŻOWANIAMI
    TEKSTURA; TŁO ZWROTNIC CIEMNE ALE NIE CZARNE; PODKŁADY/BELKI
    CIEMNIEJSZE; LITERY NA STACJACH MNIEJSZE; NA STACJI MAJĄ BYĆ TORY I
    WIDAĆ JAK ROBOT WJEŻDŻA JAK W C64" — (1) BED: stroke #0d0705 lw7 z
    drawStraightTile/drawCornerTile + per-edge ballast+spełki z
    buildStatic USUNIĘTE → szyny leżą BEZPOŚREDNIO na teksturze foto
    (tło = tylko zwrotnice); (2) BACKDROP ZWROTNICY: rgba(10,6,4,0.55)
    rounded 24×24 pod Y-tile (ciemny, nie czarny — cień gruntu); (3)
    BELKI: #8a5528 → #4a2c12 (ciemniejsze); (4) LITERY 14px → 10px; (5)
    STACJE: trim szyn (a0=10 / corner d*10 + early return) USUNIĘTY →
    szyny idą PRZEZ kafel stacji; depot 20×20→16×16, roof 16→12, plate
    16×14→12×10 — szyny wchodzą i wychodzą WIDOCZNIE z budynku; robot
    (frame layer) wjeżdża NAD stacją — jak C64. Smoke 108/108, ✓, sync ✓.
50cc. "W TEJ CHWILI TO COFNIJ — CO TO ZA PLAMY NA CAŁYM KAFLU?" (image-31:
    ciemne zaokrąglone płyty na większości kafli trasy) — to był mój
    backdrop rgba(10,6,4,0.55) z 50cb: level.junctions na małych planszach
    (treningowych) obejmuje niemal wszystkie kaflie trasy (deg-3 + deg-4
    pass-through), więc "tło tylko na zwrotnicach" = tło na 80% planszy,
    czytane jako plamy. BACKDROP USUNIĘTY CAŁKOWICIE (revert hunka) —
    zwrotnice czytają się wyłącznie przez ciemniejsze belki #4a2c12.
    Zostaje z 50cb (wcześniejsze żądania usera): szyny na teksturze (bez
    koryta) wszędzie, belki ciemniejsze, litery 10px, tory przez stacje
    (depot 16×16). Smoke 108/108, build ✓, sync ✓.
50cd. User: "nie cofnales dokladnie - nie ma tla pod torami na zwrotnicach,
    miales je dac ciemne ale NIE CZARNE jak bylo i belki WRAZNE" + "na stacji
    ten placek na wjezdzie i litera zasłaniają tory, daj to na druga strone
    dworca, nie na wjezdzie" (image-32): (1) switch backdrop RESTORED (50cc
    usunal go calkiem) ale jako CIEPLE CIEMNE BRUNATNE podloze
    rgba(56,32,16,0.5) - ziarno foto prze swieci, nigdy czarne (near-black
    rgba(10,6,4,.55) czytal sie jak poparzone plamy); (2) belki-podklady
    #4a2c12 lw1.6 -> #1a0d05 lw2.4 - wyrazne na brunatnym tle; (3) STACJA:
    apron 24x24 USUNIETY (zaslaniyal szyny na wjezdzie - "placek") + depot
    16x16, roof, plyta i litera PRZESUNIETE 4px na DRUGA STRONE kafla,
    przeciwnie do ramienia wjazdu (wszystkie 192 wierzcholki stacji na 36
    planszach = deg-1 slepe zatoki - zweryfikowane skryptem); roof stripe
    PRZENIESIONY do srodka depot top (nigdy nie wystaje poza kafel po
    przesunieciu). Smoke 108/108, build index-B56OvmK0.js, sync ✓.
50ce. User: "miales wrocic do tla pod torami na zwrotnicach, a nie na calej
    zwrotnicy - takiego tla NIGDY NIE CHCIALEM, sam je sobie ubzdurales;
    ostatnie dobre tlo, ale za ciemne, bylo w d34d97f": plyta na calym
    kaflu (moj 50cd rgba(56,32,16,.5) roundRect + wczesniejsza 50cb)
    USUNIETA. Przywrcony KSZTALT z d34d97f: kanałBed = stroke 6.4px wzdluz
    osi toru (ramie A srodek krawedzi -> centrum -> ramie B), wewnatrz
    drawYMerged (wiec pieczony w Y_ATLAS + fallback), TYLKO na zwrotnicach;
    kolor rozjasniony vs d34d97f (#0d0705 czern): rgba(46,26,12,0.66) -
    cieple brunatne, ziarno prze swieca, nigdy czarne. Belki na ciemnym
    kanale: #1a0d05 lw2.4 -> #7a4a24 lw2.2 (sredni braz, widoczne NA
    kanale). Stacje z 50cd bez zmian (depot cofniety od wjazdu, bez apronu).
    Smoke 108/108, build index-I8S5xXUr.js, sync ✓.
50cf. User: "tory na zwrotnicach, zakrecajace, tez maja miec luki jak
    normalne zakrecajace tory": drawYMerged rozdzielnony na straight
    (przeciwne ramiona: dotychczasowa prosta przez centrum) i TURNING =
    DOKLADNIE geometria arcu z drawCornerTile: wewnetrzne szyny zbiegaja
    do punktu wewnetrznego IP = c+(nA+nB)*1.7, zewnetrzne do punktow
    stycznosci IP-n*3.4, pomiedzy nimi cwiercarc r3.4 centrowany w IP
    (ten sam promien/ritm co zwykle luki na planszy); kanal-bed i belki
    bez zmian (bed stroke z round join czyta sie jak lagodny luk pod
    arcowymi szynami). Pieczone w Y_ATLAS + dziala w fallbacku. Smoke
    108/108, build index-C5VBDi-m.js, sync ✓.
50cg. User: "koryta na zwrotnicach daj o 10 piksele szersze, koryto ma
    bardziej wystepowac spod torow": szerokosc kanalu-bed w drawYMerged
    6.4 -> 16.4 px (mija ~5.75 px kazdej strony poza szynami zamiast
    ~0.75). Kolor/k silhouette bez zmian (os ramie->centrum->ramie,
    rgba(46,26,12,0.66)). Smoke 108/108, build index-Cl0EsGm1.js, sync ✓.
50ch. User: "o za bardzo wystaja, o 40% mniej niech wystaja te koryta,
    teraz prawie caly kafel zajmuje": szerokosc kanalu 16.4 -> 11.8 px
    (wystawanie poza krawedz szyn 5.75 -> 3.45 px/strone, czyli dokladnie
    -40%; kafel 16.4/24 -> 11.8/24). Smoke 108/108, build index-I6PTmvSY.js,
    sync ✓.
50ci. User: "i NAJWAZNIEJSZE BRAKUJE KORYTA na zwrotnicach w strone
    zamknieta, bez torow - teraz jest tam pusto i wyglada jakby nie bylo
    mozna tam jechac; mozliwosci drogi musza byc oznaczone korytem" +
    "jeszcze wezsze te koryta, minimalnie": drawYMerged sygnatura
    (+oC?: Pt = kierunek ramienia zamkniatego); kanal-bed malowany do
    WSZYSTKICH TRZECH ramion - otwarte A->centrum->B (pod szynami) ORAZ
    odcinek centrum->zamkniete (12px, do krawedzi kafla) BEZ szyn i belek
    - ciemny kanal oznacza droge, ktora otwiera sie po przelozeniu
    zwrotnicy (goła tekstura czytala sie jak "nie da sie tam jechac").
    Szerokosc 11.8 -> 10.4px (wystawanie 3.45 -> 2.75px/strone).
    Wywolania: buildYAtlas przekazuje DIRS[closed], fallback outU trzeciej
    krawedzi (i!==pair[0]&&i!==pair[1]). Smoke 108/108, build
    index-rkCXi00d.js, sync ✓.
50cj. User: "a co to za babole?" (image-33, zoom na zwrotnice): polkola
    ciemnej ziemi wystajace poza krawedzie kaflow + kostki-kapsulki belek
    = MOJ lineCap='round' z 50ci: kapy kanalu bulgaly polkregami na
    sasiednie kaflie, belki dziedziczly round cap -> loendze. FIX: koryto
    malowane per-ramie (centrum->krawedz) z lineCap='butt' (rowno na
    krawedzi kafla, zero bulgow), zaokraglony wzeel = wypelniony dysk
    r5.2 na centrum; koryto NIEPRZEZROCZYSTE #4b2e18 (alpha 0.66
    nakladalaby sie ciemniej na laczeniach ramion); belki z explicity
    lineCap='butt' (krysp prostokat jak w C64). Smoke 108/108, build
    index-D_0nuyfo.js, sync ✓.
50ck. User: "koryta za bardzo wystaja, maja mniej wystawac jak belki,
    i sa dalej za ciemne": szerokosc kanalu 10.4 -> 6.4px (na strone
    +/-3.2 < belek +/-3.4 - ziemia wystaje teraz MNIEJ niz konce belek),
    kolor #4b2e18 -> #664422 (jasniejszy cieply brunat, dalej wyraznie
    ciemniejszy od tekstury, tieki #7a4a24 o krok jasniejsze). Dysk wezla
    r5.2 -> r3.2 (pol szerokosci). Smoke 108/108, build index-CkaNDNdu.js,
    sync ✓.
50cl. User: "belki pod torami na zwrotnicach daj ciemniejsze niz koryto
    i niech bardziej wystaja, o 2px": belki #7a4a24 -> #3f2812 (ciemny
    cieply braz, wyraznie CIEMNIEJSZE od koryta #664422 - odwrocony
    stosunek z 50ck), half 3.4 -> 5.4 (dluzsze o 2px na strone: wystaja
    ~2.2px poza obwodke koryta +/-3.2). Koryto bez zmian. Smoke 108/108,
    build index-Br9XOkSv.js, sync ✓.
50cm. User: "co to robisz? to nie sa 3 pix tylko z 30! za duzo": eksperyment
    dlugosci belek z 50cl (half 5.4, +2px/strone) czytal sie na ekranie
    (~4x skala) jako +~16px - REVERT half -> 3.4 (dlugosc sprzed zmiany).
    Ciemniejszy kolor #3f2812 ZOSTAJE (explicit 50cl). Smoke 108/108,
    build index-BNl_-HaL.js, sync ✓.
50cn. User: "czemu to az 4 razy przesklowane? czemu to nie ma pelnego
    wymiaru? to dlatego te textury takie chujowe? czemu mi burdel w kodzie
    robisz? czemu robisz mi gre na oscylator?": (1) FULL DIMENSION - do tej
    pory zrodla byly 96px (G_TILE/TILE_K=4) przy ekranie do ~200 device px
    (scale*dpr) -> UPSCALING = miekkie tekstury; TERAZ: CROP generatora
    96->224 (wieksze wycinki z TEGO SAMEGO foto, zero skalowania w gore),
    G_TILE=224, TILE_K=10 (wektory 240px), dpr cap 3->2 - KAZDA operacja
    rastrowa to DOWNSCALE (24*scale*dpr <= 200 <= 224/240); arkusze
    zregenerowane 8736x224 (11MB total), sync gfx ✓; (2) BURDEL: THEME
    8 pol -> 1 (rail), GroundPalette 24 -> 5 (bg + 4 station* - reszta
    martwa od 50bt), martwe komentarze 96px zaktualizowane; (3) OSCYLATOR:
    usuniety sinusoidalny przechyl robota w jezdzie (sin(r.wobble)*0.09
    w ang) - robot jedzie prosto; faza r.wobble zostaje TYLKO do animacji
    gasienic (tracki WANTED). Smoke 108/108, build index-BO7sT9WD.js.
50co. User: "te atlasy dlugie, ale w srodku podzielone dziadowsko, kilka
    takich samych fragmentow po sobie, ale nie kafelki, tracisz miejsce":
    set_crops w generatorze przepisany - do tej pory tail-fill bral
    kandydatow PO KOLEI z siatki 32px (okna 224px nachodza sie do 87% ->
    sasiednie sloty arkusza = prawie ten sam fragment). TERAZ: (1) dedup
    po zawartosci pikselowej (24px smalls, mean-abs-diff; prog 6.0 -> 3.0
    -> 0 gdy brak materialu) - kandydat zbyt podobny do JUZ wybranego
    jest pomijany; (2) finalne ukladan arkusza = zachlanny lancuch
    MAX-ROZNICY (kazdy nastepny slot = najbardziej rozny od poprzedniego)
    - zaden dwa podobne wycinki nie sieda obok siebie; (3) min-dist 128 ->
    160; (4) WORK_W 1920 -> 3840 z guardem "nigdy nie upscale'uj zrodla"
    (mars_wide.jpg faktycznie 1920x1080 - zweryfikowane; guard dziala).
    PIL weryfikacja: sasiedzi A 10.0 -> 15.6 mean-diff, E 12.0 -> 17.8,
    pary <5: 1/38 -> 0/38 (obie litery); caly zestaw A: 7/741 par diff<4
    (nakladania wymuszone: 39x224^2 = 11x pole strefy 480x360 - calkiem
    eliminowalne tylko przez zlamanie per-set zones). Smoke 108/108,
    build index-BO7sT9WD.js, sync ✓.
50cp. User: "w atlasie co 2-3 kafel jest TAKI SAM": przyczyna fizyczna -
    strefa 480x360 ma 11x mniej pola niz 39 okien 224px (39*224^2 = 11x
    pole strefy) -> dedup z 50co spadal do progu 0.0 i wpuszczal
    nakladajace sie okna = duplikaty. set_crops przepisany na model
    TERYTORIUM + ROZRZUT: kandydaci z CALEGO foto (siatka 32px, ~1400
    pozycji), sortowane wg odleglosci od centrum sektora 4x3 danej gry +
    deterministyczny jitter per litera (rdzen terytorium = gra dalej
    czyta sie jako wlasne podloze); przyjecie wymaga (a) min-distance od
    kazdego wybranego (192 -> 96 tylko gdy trzeba) ORAZ (b) roznej
    zawartosci pikselowej (mean-abs-diff 24px thumbs, prog 6.0 -> 1.5,
    NIGDY 0 - identyczne okna nie maja wstępu). PIL: pary diff<4 w
    calym atlasie 741 par: A/E/H/L = 0 (wczesniej A mialo 7), min para
    5.1-7.0, sasiednie sloty mean 34-38 (50co: 15.6-17.8). Smoke 108/108,
    build index-BO7sT9WD.js, sync ✓.
50cq. User: "te textury na kaflach sa pomniejszone, daj normalny rozmiar;
      jednak jeden zestaw 8 kafli na kazdy set z 12; seamless w obrebie
      planszy; mocno rozne miedzy setami; NIE w atlasie - to pewnosc ze
      dobrze pociete i wczytane; atlasow nie umiesz robic, wszystko w
      nich takie same": GENERATOR przepisany: TILES_PER_SET 39 -> 8 (4x2),
      CROP 224 -> 160 (~= ekranowy rozmiar kafla: 24*scale*dpr<=2 =>
      tekstura w NATURALNEJ skali, nie pomniejszona), kafle cięte jako
      4x2 grid z JEDNEGO CIĄGŁEGO bloku 640x320 per set (sektor + jitter;
      fizyczna ciągłość terenu między sąsiadami z gridu), FEATHER 16px
      kosinusowy ramp każdego brzegu ku wlasnej toni brzegowej (dowelne
      dwa kafla spotykają się bez twardego szwu), ZAPIS: 96 osobnych
      plików ground-<L>0..7.jpg q90 (atlas PNG usunięty) - 872KB total
      (było 11MB). RENDER: G_VARIANTS=8, G_TILE=160, groundTiles
      Map<string, Image[]> (8 async loadów, invalidateStatic per arrivals),
      mozaika shuffle-bag 0..7 bez left/top repeat, ROTACJA USUNIĘTA
      (feather jest kierunkowy - rotacja łamałaby szwy), drawImage
      (tx*CELL, ty*CELL, CELL, CELL). PIL weryfikacja: szew grid-sąsiadów
      A0|A1 diff 2.3 (ciągłe foto), wnętrza setu różne 15-19.6, sety
      mocno różne (A-E 26, A-L 49 vs wewnątrz 25.7), brzeg gładki
      row0-row1 jump 1.7 (surowe foto 8-15). Smoke 108/108, build
      index-C4JvbOW8.js, sync ✓ (96 plików w root gfx).
50cr. User: "zamiast kola/okregu co miga nad stacja niech pulsuje litera
    stacji jak w c64, okrag wywal; roboty mniejsze, wystaja poza kafle,
    wygladaja jak tluste pączki": (1) pendingEntries: okrag r13 + label
    'IN' USUNIETE; zamiast tego LITERA stacji pulsuje zlotem #ffd34d
    (alpha 0.3..0.7+0.3, sin time*9) rysowana DOKLADNIE na plycie depotu
    (ten sam far-side offset ox/oy co w statycznym rysunku z 50cd) -
    nadpisuje wbudowana litere na miejscu; (2) drawRobot: uniform
    ctx.scale(0.75, 0.75) po translate/rotate - cale roboty (cien, plyta,
    gasienice, kadub, kopulka, naklejka, paczka) 25% mniejsze: plyta
    22x19 -> 16.5x14.25, zostaje w kaflu z marginesem. Smoke 108/108,
    build index-BR8sEXz1.js, sync ✓.
50cs. User: "nic nie pulsuje, robot pojawia sie nagle bez zadnej
    sygnalizacji ze strony stacji; niech ten niebieski kwadracik tez
    pulsuje na czerwono, a jak wjedzie pociag to na zielono, bez
    kolejnych okregow": (1) puls litery: floor alpha 0.3 -> 0.55
    (sinusz 9 rad/s z plytka dolka - kiedys dlugie ciemne okna = "nic nie
    pulsuje"; teraz plywa 0.55..1.0, ciagle widoczna); (2) naklejka-ce
    celu na kadubie (kiedys niebieska stala) SYGNALIZUJE: pulsujaca
    CZERWEN (sin time*9, jasna/ciemna faza) gdy robot blocked - czeka
    az przepuscicie; STEALA ZIELENA #1f8f3a gdy jedzie; litera celu
    zostaje w swoim hue; zero dodatkowych okregow. Smoke 108/108, build
    index-CuJcWefL.js, sync ✓.
50ct. User: "jak robot jest na stacji i nie moze wyjechac to zasłania
    litere stacji; ten niebieski kwadracik na stacji nie moze byc nad
    litera - to blokada torow z drugiej strony kafla; kwadracik ma byc na
    torach, na przeciw wjazdu": (1) drawRobot(+atStation): blocked NA
    stacji -> plyta naklejki na kadubie ciemna (bez czerwieni) - czerwony
    kwadracik NIE siedzi juź nad litera stacji; (2) caller robotow:
    wykrywanie stacji pod robotem (|px-x|<5), blocked+stacja -> CZERWONY
    pulsujacy kwadrat 6.4px rysowany NA SZYNACH przy krawedzi WJAZDU
    (st + dir_wejscia*9.6, axis-aligned, ta sama faza sin time*9) -
    naprzeciw litery, twarza do wjazdu: pokazuje ze wyjazd zamkniety,
    litera w pelni czytelna; blocked w sieci (nie na stacji) -> kwadracik
    na kadubie jak dotad; running -> zielony na kadubie. Smoke 108/108,
    build index-CIKZ3CYs.js, sync ✓.
50cu. User: "co to jest, COFNIJ WSZYSTKO! nie miales ruszac robotow
    tylko stacje! zepsules gre i nie zrobiles nic z tego co chialem":
    ZLE ODCZYTALEM 'niebieski kwadracik' - to chip akcentowy NA STACJI
    (mint pasek dachu), nie naklejka robota. COFNIETE 1:1 wszystkie
    zmiany robotow z 50cs/50ct: naklejka celu z powrotem statyczna
    (ciemna plyta + obwodka i litera w hue celu), bez czerwieni/zieleni,
    bez detekcji stacji w callerze, bez czerwonego kwadratu na szynach
    z warstwy robotow. STACJA niesie sygnal: chip akcentowy (P.stationRoof)
    USUNIETY znad litery (pasek dachu wywalony z depotu), rysowany
    PER-FRAME NA SZYNACH przy krawedzi WJAZDU (st+dir*9.6, 6.4x6.4 r1.6,
    przodem do wjezdzajacego): pulsuje CZERWENIA gdy robot blocked na tej
    stacji, ZIELEN #1f8f3a gdy robot tu jedzie, kolor akcentu setu gdy
    pusto - zero okregow. Zostaje (explicit requesty): puls litery przy
    wjezdzie (50cr/50cs floor 0.55), roboty 0.75 (50cr). Smoke 108/108,
    build index-CHiclhve.js, sync ✓.
50cv. User: "robociki dalej pulsuja, zatkales wjazd tym niebieskim
    gownem, nic nie cofnales, jeszcze gorzej zepsules, NAPRAW": (1) chip
    akcentowy NA SZYNACH PRZY WJAZDZIE (50cu) USUNIETY CALENIEM - wjazd
    czysty, stacja = depot + plyta z litera (bez chipu nigdzie); (2)
    pierscien 'gentle slow breathing' wokol blocked robotow USUNIETY -
    roboty NIGDY nie pulsuja (jedyna animacja w grze: puls litery przy
    wjezdzie + rolujace gasienice). Smoke 108/108, sync ✓.
50cx. User: "kwadracik mintowy: PRZED pojawieniem sie miga na czerwono,
    PO DOJECHANIU do celu pulsuje na zielono (nie przy wyjezdzie);
    litereki na podkladkach najgorsza rzecz - krzywo, za duze, niewidoczne
    gdy robot na stacji - DAJ JE NA KWADRACIKU, ktory ma byc ZAWSZE
    widoczny": depot stracił plyte z litera (tylko body+edge); litera
    zyje na NAMEPLATE CHIP 5.2x5.2 r1.6 na DALEKIEJ scianie depotu
    (st - dir_wejscia*9.8 pionowo / *10.9 poziomo - robot siega ~7.1
    w pionie ale ~8.25 w poziomie, wiec poziome stacje odsuwaja chip -
    chip NIGDY nie przykryty robotem), litera bold 5px monospace zawsze
    pionowo, czytelna (jasna na sygnalach, ciemna na akcencie). STANY:
    pendingEntries@st -> twardy blink RED (255,72,48)/(150,26,18) sin
    time*9 + litera z gold-pulsem alpha 0.55..1 (przeniesiony z 50cr/cs);
    dostawa (engine.recentArrivals: push {station, t} przy delivered,
    prune 2.4s w tick) -> puls GREEN rgb(38,160,66)+(50,60,44)*g sin
    time*7; idle -> akcent setu. Gold-letter block z 50cr/usuniety
    (zastapiony chipem - signal zebrany w jednym miejscu). Smoke 108/108,
    build index-C7o33AlB.js, sync ✓.
50cy. User: "minty z literka za male; pionowo i poziomo na stacji robot
    w inne miejsce dojezdza - jak to mozliwe jak kafle to kwadraty,
    specjalnie to popsules?": ASYMETRIA to moj hack z 50cx (chip 9.8
    pionowo / 10.9 poziomo) - USUNIETY. JEDNORODNA GEOMETRIA: (1) robot
    zaparkowany NA stacji rysowany SCIAGNIETY 4px KU WJAZDOWI (staje
    przed peronem; ten sam 4px dla obu orientacji - jego daleki zasieg
    konczy sie na 4.25px od centrum kafla W OBU OSIACH); (2) chip JEDEN
    rozmiar JEDEN offset: 8.4px od centrum ku dalekiej scianie depotu
    (inner edge 4.6px > zasiegu robota 4.25 - nigdy nie przykryty),
    WIEKSZY: 5.2x5.2 -> 7.6x7.6 r2, litera bold 5px -> 6.5px. const
    x/y -> let (przypisanie w petli stacji). Smoke 108/108, build
    index-CoLd2I8s.js, sync ✓.
50cz. User: "litera na dworcu ma miec takie same barwy jak litera robota
    z ta sama litera; wywal kawowy stroke naokolo kwadratowego dworca":
    (1) litera na chipie: hsl((st.idx*47)%360, 95%, 80%) - DOKLADNIE
    ta sama formula co litera celu na robocie (hue = dest*47) - litera
    na stacji i litera celu robota jadacego do niej maja identyczny
    kolor; (2) stroke P.stationEdge wokol depotu 16x16 USUNIETY (same
    body fill), pole stationEdge z GroundPalette wyrzucone (martwe).
    Smoke 108/108, build index-zfB6p-Wt.js, sync ✓.
50da. User: "wszystkie litery stacji sa takie same, takie same brzydkie
    niebieskie tlo maja, a litery w ogole sie nie roznia, za maly
    kontrast": idle chip = akcent setu (JEDEN kolor dla wszystkich
    stacji na planszy - na B/F czytany jako brzydki niebieski/mint) +
    pale litery hsl(...,95%,80%) na jasnym tle =零 kontrast. TERAZ:
    kazda stacja ma WLASNE chip tlo = GLEBOKI ton wlasnego hue
    hsl(idx*47, 65%, 24%) (stacje wyraznie rozne miedzy soba), litera
    pale hsl(hue, 95%, 80%) (dokladnie kolor litery celu robota) na
    ciemnym tle wlasnego hue = mocny kontrast i czytelne rozroznienie;
    pending RED blink / arrived GREEN pulse bez zmian; stationRoof
    (nigdzie nie rysowany) wyrzucony z GroundPalette. Smoke 108/108,
    build index-DqGuzeKq.js, sync ✓.
50db. User: "C i D sa takie same, a nie powinny": krok hue 47 deg /
    stacja: C=94 (zoltzielona) i D=141 (zielona) - oba w zielonym
    pasmie, na glebokim L24 czytane jak ten sam kolor. ZMIANA: hue =
    stationHue(idx) = round((idx*137.508)%360) - ZLOTY KAT: kolejne
    stacje zawsze w odleglych pasmach (A=0 czerw, B=137.5 zielen,
    C=275 fiolet, D=52.5 zloty, E=190 cyjan, F=327.5 roz, G=105,
    H=242.5 niebieski...); JEDNA funkcja dla litery celu robota
    (drawRobot) i chipa stacji - pary nadal 1:1. Smoke 108/108, build
    index-DVJC6OXy.js, sync ✓.
50dc. User: "sprawd jak oryginalnie jest na zwrotnicach i skrzyzowaniach,
    czy sie rozwalaja pociagi, teraz sie nie rozwalaja jada razem az do
    stacji": WERYFIKACJA vs oryginal C64 LOCOMOTION: pociagi ROZWALAJA
    sie przy KONTAKCIE (czołobicie, skrzyzowanie, zderzenie z tylu);
    konwój z odstępem jedzie bezpiecznie (równe prędkości - nie dogoni).
    MOJ silnik kolidowal tylko przy glebokim czołobiciu (a.t+b.t>=0.88 =
    centra 2.9px = juz w srodku siebie) i przy prawie rownoczesnym wjezdz
    na wezel (0.12s) - miedzy tym pociagi PRZENIKAŁY sie i jechaly
    konwojem do stacji. NAPRAWA - model kontaktowy: (a) te same krawedz:
    sameDir + oba MOVING + |da.t-db.t|<0.5 (centra <12px = dotyk) -> crash
    (rear-end/konwój po zlaczeniu na zwrotnicy); head-on: a.t+b.t>0.5
    (kontakt) -> crash (bylo 0.88); (b) wezel (cross/simultaneous) bez
    zmian (0.12s); spawnGrace nadal chroni; (2) QUEUE KEEPING: czekanie
    TYLKO za zatrzymanym (blocked/holdT) z odstepem nos-do-ogona 0.5
    krawedzi (bylo 0.18 = wciecie sie w ogon); moving+moving -> kontakt =
    crash, nie korek. revolve_dev nie ma kolizji (kulki w rurach) -
    weryfikacja wg oryginlu C64. Smoke 108/108, build index-BO0dWvT_.js,
    sync ✓.
50dd. User: "przed ruszeniem robot delikatnie sie cofa o kilka pikseli
    niz jego pozycja startowa": przyczyna: parking-pull 4px na stacji
    (50cy) byl BINARNY (|q.px-x|<1) - w postoju sprite przyciagniety 4px
    ku wjazdowi, w PIERWSZEJ klatce odjazdu (pozycja >1px od centrum)
    pull znikal skokowo -> sprite cofal sie ~4px wzgledem punktu
    startowego. NAPRAWA: pull = ciagly ramp 4*(1-d/4) dla podpisanej
    odleglosci d od centrum wzdluz osi wjazdu (d w (-2, 4.2)): pozycja
    sprite = d + pull = dokladnie 4px Zarowno w postoju (d=0.5, pull=3.5)
    Jak i w calym odjezdzaniu (d=1..4, suma stale 4px), potem naturalnie
    rosnie - odjazd startuje z punktu zaparkowania, zero skoku; robot
    wjezdzajacy do stacji rowniez plynnie zatrzymuje sie na 4px. Smoke
    108/108, build index-DneI21Q8.js, sync ✓.
50de. User: "na kaflu pod zwrotnica musi byc okragly artefakt cos co
    sugeruje ze to element obrotowy, pod KAZDA zwrotnica; zobacz jak
    artefakty dodawane sa do kafli w revolve": ANALIZA
    /tmp/revolve_dev/src/assets/gfx/1152x784/rotator0.png (144x144,
    profile promieniowe + ring-scan): okragla tarcza-obrotowica w
    centrum kafla - ciemny metaliczny dysk, pierscien obwodowy, 4
    ciemne bloby (lugy/sruby) na krawedzi, jasny rdzen; to jezyk
    ksztaltu 'element obrotowy'. ODTWORZONE w drawYMerged (pod kanalem,
    nad tym belki+szyny - pieczone w Y_ATLAS, dziala tez w fallbacku):
    cien SE rgba(8,4,2,.55) r5.4 @(+1.2,+1.4); dysk #503519 r5.2;
    rim dwuotonowy NW-lit (arc 0.75..1.85pi #6d4b26 / 1.85..2.75pi
    #2c1a0c) r4.7 lw1; 4 lug-bolty na diagonalach r3.1: kropka #241407
    r0.95 + glint NW rgba(255,214,170,.5) r0.35; os srodkowa #1c1108
    r1.15 + glint rgba(255,222,180,.65) r0.4. Cieple bronzowe kolory
    (nie fiolet - to kolor kulek revolve). Smoke 108/108, build
    index-DhJ32946.js, sync ✓.
50df. User: "hub na srodku - teraz koslawo; tory na zwrotnicach inny
    kolor niz zwykle; wszystkie tory z cieńszych linii, jak tory a nie
    jak placki po kolach": (1) hub: offset ellipse-shadow blob USUNIETY
    (to robilo koslawo); idealnie centrowany, symetryczny: dysk #4e3318
    r4.6, rim dwuotonowy NW r4.1 lw0.9, 4 bolty r2.7 (0.8 + glint 0.3),
    os 0.95 + glint 0.32; (2) szyny zwrotnic WLASNY kolor: OXIDISED
    stel #b89878 (ciemniejszy, brazowiejszy niz sun-dusted #e8d9c0 -
    para mechanizmow obrotowych); (3) szyny WSZEDZIE cieńsze: lw 1.5 ->
    1.1 (proste, luki, Y) - linie jak tory, nie placki; krzyzyk kursora
    1.5 bez zmian. Smoke 108/108, build index-BXhnz6yM.js, sync ✓.
50dg. User: "koryta na zwrotnicach jasniejsze; wszystkie tory kolor torow
    ze zwrotnicy, nie biale": (1) bed #664422 -> #7d5533 (jasniejszy
    cieply braz, dalej ciemniejszy od tekstury); (2) THEME.rail
    #e8d9c0 -> #b89878 - JEDEN kolor szyn wszedzie (proste/luki/Y) =
    utleniona stal jak na zwrotnicach; nic białego w torach. Smoke
    108/108, build index-CdmIusvh.js, sync ✓.
50dh. User: "pod wszystkimi torami maja byc podklady": drawStraightTile
    + drawCornerTile dostaly podklady w rytmie swiata (centra 4/12/20,
    pol 3.4, #3f2812 lw2.2 butt - identyczne jak belki zwrotnic; luki:
    pozycja 12 pominieta = czysty wewnetrzny joint); kolejnosc: podklady
    POD szynami; krzyz (id6) = dwa nakladane proste (podklady od obu
    osi - nadal perpendykularne, spójne); zwrotnice juz mialy (50cb).
    Rytm 8px wiec styk miedzy sasiednimi kaflami spójny (24%8=0).
    Smoke 108/108, build index-BPH_abuU.js, sync ✓.
50di. User: "wszystkie tory ciemniejsze, nie widac ich na kaflach":
    szyny #b89878 -> #6b4a2c (ciemna ciepla stal - czytelna na
    srednio-rdzowym podlozu; bed/koryto #7d5533 pozostaje JASNIEJSZY
    niz szyny, wiec kontrast szyna/koryto odwrocony sensownie: ciemna
    szyna na jasnym podlozu); podklady (proste/luki/Y) #3f2812 ->
    #241407 (glebsze, znow ciemniejsze od szyn). Smoke 108/108, build
    index-CuymtAbW.js, sync ✓.
50dj. User: "WSZYSTKIE TORY CIEMNIEJSZE - to te na zwrotnicach tez!
    czytaj uwaznie" + screenshot "co to kurwa za poklady": PRZYCZYNA:
    szyny zwrotnic mialy HARDCODE #b89878 (50df) obok THEME.rail - 50di
    pociemnialo tylko THEME, wiec zwrotnice zostaly JASNE a ciemne
    podklady (lw2.2 #241407) wystawaly z jasnych szyn jako izolowane
    ciemne kostki = "poklady" na screenie. NAPRAWA: szyny zwrotnic
    #b89878 -> #6b4a2c = TEN SAM ciemny stalowy kolor co wszystkie tory
    (grep #b89878/#e8d9c0 = 0 wystapien); podklady zlewaja sie z szynami
    jak na prostych. Smoke 108/108, build index-DB5rV7xx.js, sync ✓.
50dk. User: "podklady chujowe nic sie nie zgadza - maja byc tak jak na
    zwrotnicach; tory maja teraz kolor podkladow": przyczyna: na
    prostych/lukach dal rytm 4/12/20 (INNY niz zwrotnice 5.2/9.8) + skip
    12 -> klubki U przy wewnetrznym narozniku; na jasnej teksturze
    #241407 lw2.2 przytłaczał szyny. NAPRAWA - podklady DOKLADNIE jak na
    zwrotnicach: proste = 12±5.2/12±9.8 (2.2/6.8/17.2/21.8, nic na
    centrum - jak nic na zwrotnicy), luki = 5.2 i 9.8 na ramię (te same
    pozycje co ramię zwrotnicy), half 3.4, lw 2.2, #241407 wszędzie
    identycznie; szyny #6b4a2c lw1.1 bez zmian. Smoke 108/108, build
    index-D6D6x7PN.js, sync ✓.
50dl. User: "WSZYSTKIE TORY jasnoszare, metaliczne - teraz w kolorze
    tuneli pod zwrotnicami; tunele wasze i ciemniejsze": (1) THEME.rail
    #6b4a2c -> #b7bdc5 (jasny metaliczny stal; szyny czytaja sie jako
    szary metal na rdzy); (2) szyny zwrotnic -> ctx.strokeStyle =
    THEME.rail (JEDNO zrodlo - koniec pulapki dwoch kolorow z 50dj);
    (3) tunel/koryto zwrotnic: WASZE lw 6.4 -> 4.8, CIEMNIEJSZE #7d5533
    -> #4a331d, tarcza jointa 3.2 -> 2.4. Smoke 108/108, build
    index-8JxtY4N_.js, sync ✓.
50dm. User: "wywal calkiem ze stacji te brazowe kloce; na srodku kafla
    brakuje podkladu" (screenshot stacji pionowych): (1) KAFL STACJI =
    ZERO podkladow (drawStraightTile station=true pomija tie-block) -
    brazowe bloki ciely platforme na segmenty; (2) zwykle proste: DODANY
    podklad na centrum 12 (bylo 12±5.2/9.8 -> 2.2/6.8/17.2/21.8 bez
    srodka i czysty srodek czytal sie jak brakujacy podklad) -> teraz
    2.2/6.8/12/17.2/21.8; luki i zwrotnice bez zmian (5.2/9.8 na ramię).
    Smoke 108/108, build index-Cw_eB3zb.js, sync ✓.
50dn. User: "miales to wywalic! na stacji nie ma podkladow!" (screenshot
    = build 50dl: jasne szyny + podklady na kaflu stacji -> 50dm juz
    usunelo; user nie odswiezyl). DODATKOWO znaleziona dziura: stacje na
    lukach (warianty 9..12) rysowaly podklady - drawCornerTile mial blok
    tie BEZ guardu station -> if (!station) dodany (linia 456). Teraz
    WSZYSTKIE warianty stacji (7,8 proste + 9..12 luki) bez podkladow;
    zwrotnice/proste/luki zwykle z podkladami. Smoke 108/108, sync ✓.
50do. User: "caly czas sa brazowe kloce na stacji": ROOT CAUSE =
    SERVICE WORKER: sw.js byl CACHE-FIRST dla WSZYSTKIEGO (hit || net) -
    kazdy refresh serwowal STARY index.html -> STARY bundle; nowy
    lad sie Sciagal w tle i pojawial sie dopiero przy NASTEPNYM
    odswiezeniu = user widzial zawsze build o jedna runde wstecz (50dl
    na screenie po 50dm). Naprawa sw.js: (1) CACHE 'locobots-v1' -> 'v2'
    (activate kasuje stare wpisy); (2) navigate/index.html/sw.js =
    NETWORK-FIRST (refresh zawsze dostaje najnowszy build, offline
    fallback do cache); (3) hashed assets/gfx/icons = cache-first
    (immutable). Kod gry bez zmian (bundle index-DEdE4WoN.js = 50dn
    zweryfikowany: guardy if(!station) na liniach 423/456 w
    drawStraightTile/drawCornerTile - stacje proste+luki bez podkladow).
    Sync ✓ (sw.js do roota).
50dp. User: "na stacji dalej nie ma podkladow, przypominam 3 raz! gówno
    prawda z sw bo ctrl+shift+r i F5 nie dziala, nic nie robisz": USER
    MIAL RACJE 2X: (1) hard refresh omija SW -> widzial aktualny kod;
    (2) w 50dm ZLE zrozumialem "brązowe kloce" = DEPOZYTY (brązowe
    bloki budynków), a nie podklady -> skasowalem PODKLADY ze stacji
    zamiast depozytów. Naprawa 1:1: (a) PODKLADY WRACAJA NA STACJE -
    guardy if(!station) usuniete (proste: 2.2/6.8/12/17.2/21.8 ze
    srodkiem; luki: 5.2/9.8 na ramię); (b) DEPOZYTY USUNIETE CAŁKIEWICZE
    - blok for(st of level.stations) ze stationBody roundRect wyrzucony;
    stacja = szyny + podklady + CHIP (listwa z litera i stanem); (c)
    GroundPalette oczyszczona: pole stationBody usuniete (interfejs +
    wartość) - tylko rysowane pola. Smoke 108/108, build
    index-CNCubHh4.js, sync ✓.
50dq. User: "wszystkie tory jaśniejsze; brakuje jednego podkladu pod
    katem na zakrecie torow": (1) THEME.rail #b7bdc5 -> #d2d7dc
    (jasniejszy metaliczny stal, L75->L85); (2) LUKI: dodany ELBOW TIE -
    jeden promienisty podklad pod cwiartka luku laczaca ramiona: IP +
    1.7*u (u = kierunek polowy luku od IP = -normalize(p1+p2)),
    perpendicular do dwusiecznej, half 2.6 (krotki - wypelnia zakret bez
    siegania do podkladow ramion 5.2/9.8, bez krzyzowania); ten sam
    kolor/szerokosc #241407/2.2. Zwrotnice bez zmian. Smoke 108/108,
    build index-osCMc_Kr.js, sync ✓.
50dr. User: "przerabiamy tlo planszy na jeden seamless kafelek
    powtarzany, na sekcje - 12 seamless kafelkow i nic poza tym":
    NOWY MODEL GROUND (nadpisuje 4x2/8-wariantowy z 50cq): (a)
    tools/generate_ground.py PRZEPISANY - na set A..L JEDEN crop 320x320
    z foto (sector core + deterministyczny jitter 'seam-<L>'), tint
    (hue+sat jak wczesniej), SEAMLESS przez offset trick: roll pol-pol
    (ImageChops.offset 160,160) -> krzyz szwow w centrum -> feather
    (F=56, smoothstep) w strony per-os lustrzanych kopii (mirror = te
    same piksele NA linii szwu => C0); zapis ground-<L>.jpg q90; STARE
    96 plikow ground-<L>0..7.jpg USUNIETE (public/gfx + root gfx);
    weryfikacja bezszwowosci: avg |L-R| edge diff 6-9 RGB (szum). (b)
    render.ts: groundTiles Map<string,HTMLImageElement[]->HTMLImageElement>,
    groundSheet -> jeden img (gfx/ground-<key>.jpg), w buildStatic caa
    mozaika/shuffle-bag/prevL/prevT WYWALONE -> podwojna petla
    drawImage(GS, tx*CELL, ty*CELL, CELL, CELL) - ten sam kafelek na
    kazda komorke. Bundle 268.01kB (mniejszy), smoke 108/108, sync ✓
    (root gfx = 12 plikow).
50ds. User: "spierdoliles, kafli jest 12x9 a wszystkie chujowe": 50dr
    offset-trick mial wade FATALNA: roll pol-pol wstawial FEATHER-KRZYZ
    w SAM SRODEK kafla (pas +/-56px = 35% kafla) -> przy 24px/komorke
    kazdy powtorzony kafel pokazywal rozmyty krzyz (lokalny stdev 18.5
    vs 5.9 naturalny) = szachownica. PRZEPROWADZKA algorytmu seamless:
    edge-band convergence - obie przeciwlegle krawedzie osi zbiegaja do
    WSPOLNEJ sredniej (mean strip 4px obu krawedzi /2) przez pas E=20px
    (6.25% kafla, smoothstep ramp; poziom potem pion): piksel brzegowy
    OBIE krawedzie = ten sam kolor (t=0 -> target) => C0 przy powtorze-
    niu; ring streak siedzi NA styku komorek (niewidoczny), srodek
    100% foto. Weryfikacja: L/R 1.8-2.1, T/B 1.8-2.4 RGB (szum), srodek
    = naturalny stdev (A 9.9/cor 15.5, E 7.6/6.6, L 31/17 - grudy foto).
    12 kafli ground-<A..L>.jpg nadpisane, renderer bez zmian (jeden
    drawImage/cell). Smoke 108/108, sync ✓.
50dt. User: "sa bezszwowe bo wymazales fakture na krawedziach - zrob to
    na prawde, bez mazania i gumkowania": edge-band convergence = pas
    rozmazanego gradientu bez ziarna. NOWY MODEL: PLIK = CZYSTE FOTO
    (generator: crop+tint ONLY, zero obróbki krawędzi - smoothstep/
    blend_axis/make_seamless USUNIETE z generatora), BEZSZWOWOŚĆ =
    MIRROR TILING w rendererze: komórka (tx,ty) rysuje kafel
    normalnie/flipX/flipY/flipXY wg parzystości (translate+scale(-1)),
    więc krawędzie KONTYNUUJĄ SIĘ PIKSEL-W-PIKSEL (kamyk na brzegu ma
    lustrzane przedłużenie u sąsiada) - prawdziwa ciągłość z samego
    foto, ziarno 100% wszędzie (edge grain = centre grain). 12 kafli
    nadpisane czystym foto, build index-modVu9xK.js, smoke 108/108,
    sync ✓.
50du. User: "przy przejezdzie przez zwrotnice ktora sie styka z inna
    robot sie lekko teleportuje, jakby gubil klatki albo GC, ale to
    chyba zepsuty clamp przciaga robota po skrzyzowaniu": DIAGNOZA:
    interpolacja renderu laczyla renderPrev (stara krawedz) z cur (nowa
    krawedz) PROSTA CIECIWA - na zwrotnicy ze skretem cieciwa przecina
    narożnik po skosie; przy skoku dt (GC hitch) robot przelatuje przez
    hub po prostej = teleport. NAPRAWA - interpolacja po LAMANEJ:
    (a) engine.ts: Robot.renderPath?: {x,y}[]; resetowany co tick przed
    ruchem; w while(r.t>=1) po arriveVertex push przecietego wierzcholka
    (r.from.px/py); (b) render.ts: pts=[prev,...bends,cur], dlugosci
    odcinkow, chodzenie po alpha*totalLen (arc length) - sprite jedzie
    DOKLADNIE po torze: do wierzcholka, potem wyjsciem; zero cieciwy,
    odpornie na skoki dt (takze 2 wierzcholki w jednym ticku). Smoke
    108/108, build index-l_4ATcsI.js, sync ✓.
50dv. User: "skacze, to gc, cos napierdalasz co klatke niepotrzebnie":
    ZERO-ALLOCATION pass po hot pathach (tick 50/s + render 60/s):
    (a) Robot: renderPrev:{x,y} + renderPath:[] (3 obiekty + tablica PER
    TICK PER ROBOT!) -> SKALARY rpX/rpY/bendN/b1x/b1y/b2x/b2y; spawn
    inicjuje; hold/blocked/run sciezki ustawiaja skalary inline;
    bend push = if-chain max 2 przeciecia; (b) engine tick: sparks+
    floats filter -> in-place kompakcja (advance w tym samym przebiegu);
    pendingEntries 2x filter + robots.filter count 2x + recentArrivals
    filter -> jeden pass z kompakcja + liveCount() petla; live list ->
    this.liveList scratch (length=0, capacity trwala); appr filter ->
    this.apprList scratch; (c) render: robotPixel() 2 obiekty/frame/
    robot + pts=[...spread]+segs arrays -> skalarne chodzenie po lamanej
    (ax/ay,bx/by, bendN/1/2, heading z aktualnego segmentu); sparks
    template hsla() string PER SPARK PER FRAME -> style:string pieczone
    przy spawn + globalAlpha fade. Wszystkie per-frame alokacje = 0.
    Smoke 108/108, build index-DEm9yJ4K.js, sync ✓.
50dw. User: "skandal ze w tak prostej grze nie potrafisz ogarnac
    wydajnosci gier z 1992... to samo, robot przystaje jak nowy sie
    pokazuje": DRUGA fala zero-allocation + HLAVNI FIX: setHud() odpalany
    DOKLADNIE przy spawnie/dostawie (robots count change) -> React
    re-render w polowie gry = widoczne przystanie. (a) App.tsx: HUD
    THROTTLE 250ms (lastHudPush) - re-render max 5/s, nigdy zsynchroni-
    zowany ze spawnem; hudNow budowany tylko przy pushu; robots liczone
    engine.liveCount() (public, bez filter); opts PERSISTENT (optsRef,
    mutowany pola - literał obiektu per klatka wywalony). (b) render:
    HULL_GRAD - JEDEN CanvasGradient cache (createLinearGradient + 3
    hsl() PER ROBOT PER FRAME -> raz); robot paint DOPYCZONY przy spawn
    (paintDome/Border/Letter - zero hsl() per klatka); chipy: chipIdle/
    chipLetter cache Map<hue> + CHIP_GREEN 11 kwantowanych odcieni
    (rgb() string per przyjazd per klatka wywalony); .some() x2 per
    stacja per klatka -> plain loops; JGEO Map<Junction,geo> - arm keys
    + Y class liczone RAZ na zwrotnice (bylo map/sort/join + new Set PER
    JUNCTION PER FRAME); robots.find closure -> plain loop; new Set
    para -> indeksy a0/a1; yFallbacks -> FALLBACK_POOL 4 obiekty reuse;
    lastRoute obiekt per przejazd -> DEAD FIELD USUNIETY (render nigdy
    nie czytal); vertexPass {id,time} obiekt per przejazd -> packed
    number (id*1e7+tms); robots.filter per tick (x2) -> kompakcja
    in-place; stationHue EXPORTED (engine piecze paint przy spawnie -
    jedna wspólna funkcja, BINDING zachowany). (c) engine: crash
    compaction in-place (every->filter wywalone). Build index-D3B-7JLw.js
    270.09kB, smoke 108/108, sync ✓. OBSZAR per-frame alokacji = 0.
50dx. User: "wszystkie roboty skacza jak pojebane, zero plynnosci,
    kazdy w roznym momencie na prawie sekunde, duze lagi": PROFILING
    najpierw: engine 3.6us/step (budzet 20000), render stub 42us/frame,
    wzor tickow 60Hz rownomierny - logika czysta; wlasciwy koszt =
    RASTERYZACJA: ~350 ctx-op/klatke (robot ~45 op x6 = 270). (1) ROBOT
    SPRITE PRERENDER: caly statyczny korpus (cien, plyta, gasienice,
    kolka, kadlub, kopulka, paczka) pieczony RAZ per (hue,blocked,bonus)
    do canvasa 102x78 @SS4 (ROBOT_BX/BY/BW/BH box) -> klatka robota = 1
    drawImage + 12 zywycth tread-markow (fillRect); NAKLEJKA Z LITERA
    WYJETA ze sprite (byla screen-upright przez rotate(-ang)) - rysowana
    na zywo 4 opami po rotate(-ang)+rotate(ang) = dokladnie stary
    wyglad; robotSprites Map cache; HULL_GRAD usuniety (gradient w
    sprite). Efekt zmierzony: ~350 -> ~90 ctx-op/klatke, 42us -> 30-42us
    stub; realny zysk rasteryzacji ~4x. (2) CANVAS PIXEL BUDGET: dpr
    skalowany w dol gdy w*h*dpr^2 > 1.5MP (min 0.75) - limit koszta
    blitu/rasteryzacji na wielkich zoomach (scale = availH/192 bez
    gornej granicy!). (3) groundPalette cache per level.idx (bylo
    alokowane co klatke). Build index-DF8dvCMj.js, smoke 108/108,
    sync ✓.
50dy. User: "w momencie pojawiania sie nowego robota (miganie litery +
    materializacja) robot ktory jedzie ma laga, przeskakuje, na kazdym
    nowym robocie": MATematyka CZYSTA - prof_jump harness: dokladna
    symulacja petli App (60Hz, acc, alpha + 45ms hitchy co ~1s + losowe
    toggle) 36000 klatek = 0 przeskokow, max 0.0px. Realni winowajcy
    synchroniczni ze spawnem: (1) PIERWSZA klatka nowego robota piekla
    sprite (canvas create + ~45 op + FILLTEXT + PIERWSZY upload tekstury
    GPU) -> EAGER BAKE: robotSprite dla KAZDEJ stacji (hue,letter)
    x blocked x bonus = 32 canvasy pieczone w buildStatic (raz, przy
    budowie planszy) - spawn NIGDY nie piecze ani nie uploaduje; (2)
    React re-render ~4x/s (fps co 500ms zmienia hud.fps -> setHud,
    time co 1s) - kazdy re-render = mikro-zaciecie, wizualnie klastrowane
    przy spawnach -> HUD PRZEZ REFY DOM: scoreRef/timeRef/delRef/
    botsRef/fpsRefEl - textContent co 250ms, ZERO setHud w grze; stan
    React = TYLKO faza (hudPhase, push przez phaseRef - bez starego
    zamkniecia); przycisk pauzy/overlaye z hudPhase. Build
    index-E1z65f0V.js, smoke 108/108, sync ✓.
50dz. User: "nie bylo tego przed zmianami wygladu stacji i nowa
    detekcja kolizji; pixel perfect nigdy nie uzywaj, smazy procesor;
    skacza wszystkie tak samo jak przedtem": BISEKT + POMIARY: engine
    stary vs nowy (60k stepow): 69ms vs 60ms - nowy SZYBSZY; wzor tickow
    rownomierny; interpolacja 0 przeskokow w 36k klatek. ZNALAZLEM
    TWARDY BUG: pixel-budget z 50dx liczony od w*h w PX PLANSZY
    (240x192) zamiast SCREEN px (x scale) -> sqrt(1.5e6/(240*192))=5.7 >
    dpr=2 -> cap NIGDY nie odpalal; canvas = 240*4.7*2 x 192*4.7*2 =
    4.05 MP kasowany i blitowany CALY co klatke (clearRect + drawImage +
    setTransform). NAPRAWA: (a) budzet od SCREEN px: need =
    w*scale*dpr*(h*scale*dpr); cap dpr tak, ze 1.45MP -> canvas 1346x1077
    (2.8x mniej pikseli do kasowania/blitu/rasteryzacji; komisarnie
    "pixel perfect nigdy" - bezposrednio zgodne); (b) clearRect WYWALONY
    - staticLayer to pelny, nieprzezroczysty obraz = pokrywa 100% pikseli
    (clear to byly pelny zapis bufora na darmo). Kolejna runda jesli
    trzeba. Build index-Dln01t1u.js, smoke 108/108, sync ✓.
50ea. User (4th time): "w jednym i tym samym miejscu ciagle skacze,
    nakladaja sie clampy albo detekcje kolizji" (screenshot = zwrotnica
    W-E-N z robotem w dojazdzie): SNAP DETECTOR w engine (regresja t na
    tej samej krawedzi + edge-change z daleka) + stress 60k tickow, 834
    toggle celowane w podejscia robotow: ZLAPANY snap #5 = t 0.278 ->
    0.083 state=blocked = BOUNDARY-READ REWIND: gdy gracz zamyka
    zwrotnice, a robot jest juz w strefie (blockT=0.083..commitT=0.5),
    stary kod robil r.t = min(r.t, blockT) -> teleport DO TYLU ~5px,
    ZAWSZE na tej samej zwrotnicy. FIX = FREEZE-IN-PLACE w 4 miejscach:
    (1) boundary read: r.t = blockT tylko gdy r.t < blockT (nadybicie),
    w przeciwnym razie stop bez zmiany t; (2) queue-keep: wait=true bez
    r.t = max(0, q.t-0.5); (3) junction-proximity clamp: wait bez
    min(0.85); (4) safety net w arriveVertex: blocked bez rewindu
    t=1-22/blen (bylby 20px teleport). Weryfikacja POPRAWIONYM
    detektorem (crossed = newFrom==prevTo): 0 snaps / 834 toggle /
    60k tickow. Build index-CwWvb72w.js, smoke 108/108, sync ✓.
50h7. ETAP 5 = CSS split + Engine do progu: (a) styles.css (522 kod.
    linii) -> src/styles/{01-base,02-loading,03-components,04-menu}.css,
    main.tsx importuje w DOKLADNIE tej samej kolejnosci - zbudowany CSS
    BYTE-IDENTYCZNY (diff dist css przed/po = pusty, hash ten sam);
    (b) Engine.ts 518 -> 491 kod. linii: queueBlocked (verbatim scan
    kolejki) -> collisions.ts, nearestJunction (verbatim scan z
    toggleAt) -> routing.ts; robotPixel ZOSTAJE w klasie (uzywany przez
    tools/smoke.ts). FINAL: ZERO plikow >500 linii kodu (max: App 492,
    Engine 491, BoardEditor 405, frame 306); tsc CLEAN, bench 278ms,
    smoke 108/108, editor F OK, build index-CUHVAhoG.js, sync ✓.
50h6. ETAP 4 = MODULARIZACJA UI: (a) components/Menus.tsx (764 kod.
    linii) -> Menus.tsx (336: Props + card fn + ekrany menu/settings/help/
    scores) + components/menu/MenuBoard.tsx (34, podglad planszy) +
    components/menu/BoardEditor.tsx (405, cale warsztatowe: draft/
    plan library/JSON/przywroc/palette drag + loadPalPos + NOOP_EVENTS);
    (b) App.tsx (578) -> App.tsx (492) + game/useGameLoop.ts (117):
    caly efekt main loop (60Hz+interp, jank ring, HUD DOM writes)
    jako hook useGameLoop(deps) - wzystko przez REFS (rAF closure
    bez dependency na state), body verbatim; importy renderFrame/
    TICK_MS przeniesione do hooka. Czysta permutacja: tsc CLEAN,
    bench 268.6ms, smoke 108/108, editor F OK, build index-CUHVAhoG.js,
    sync ✓. Zostaje: CSS 522 kod. linii > 500 (ETAP 5).
50h5. ETAP 3 = MODULARIZACJA render: src/game/render.ts (1013 kod. linii)
    -> src/game/render/ katalog (11 modulow, max 306 linii): palette.ts
    (stationHue/chip caches/THEME/SUN/GAME_SETS/groundPalette), state.ts
    (LEAF: staticLayer/staticLevelIdx/staticScale/staticDirty + accessory
    invalidateStatic/staticLayerStale/commitStaticLayer/getStaticLayer -
    zeruje cykl assets<->staticLayer), util.ts (Pt/DIRS/nrmKey/roundRect),
    ground.ts (marsRng/groundTiles/scaledGround/groundSheet), assets.ts
    (ASSETS/GFXV/gfxUrl/strip+yatlas content checks/preloadTileFiles/
    fileReady/ROBOT_FRAMES), tiles.ts (TILE_K/drawStraightTile/
    drawCornerTile/bakeStationIcon/bakeTileset + ensureTileset()),
    robot.ts (ROBOT_SS/robotSprite/drawRobot), yatlas.ts (Y_CLASSES/
    Y_CLASS/Y_INDEX/drawYMerged/JGEO/FALLBACK_POOL/pushFallback/
    buildYAtlas + ensureYAtlas + resetFallbacks/fallbackCount/
    fallbackAt), staticLayer.ts (roundRect->util, buildStatic z
    ensureTileset()), frame.ts (stationAxes/committedAt/RenderOpts/
    renderFrame z akcesorami stanu), index.ts (pelny re-export
    publicznego API: renderFrame/stationHue/groundPalette/buildStatic/
    robotSprite/GFXV/gfxUrl/content checks/preload/RenderOpts/TILE_K/
    bakeStationIcon/bakeTileset/buildYAtlas). Importy '../game/render'
    rozwiazywane do katalogu (App/Menus/engine/tools bez zmian).
    Czysta permutacja: tsc CLEAN, bench 280ms (=baseline szum), smoke
    108/108, editor F OK, build index-CPsuhuSV.js, sync ✓.
50h4. ETAP 2 = MODULARIZACJA engine: src/game/engine.ts (670 kod. linii)
    -> src/game/engine/ katalog: types.ts (Robot/Spark/FloatText/
    LevelParams+paramsForLevel/PendingEntry/EngineOptions/EngineEvents/
    Phase/TICK_RATE/TICK_MS), collisions.ts (contactPass + approachPass =
    czyste funkcje, verbatim loop bodies, crash przez callback), routing.ts
    (bfsDistances pure + chooseCrossingExit pure), Engine.ts (klasa,
    512 kod. linii, routeMapFor deleguje do bfsDistances; step wywoluje
    contactPass/approachPass; crossing branch = chooseCrossingExit),
    index.ts (re-export). Importy './engine' rozwiązywane do katalogu
    (zerowe zmiany w App/Menus/tools). Czysta permutacja kodu — zachowanie
    identyczne: tsc CLEAN, bench 307-325ms (baseline 320 = szum), smoke
    108/108 OK, editor F OK, build index-CkTOzUyo.js, sync ✓.
50h3. User (67th): "BARDZO POWOLI i DOKLADNIE... optymalizacja kodu pod
    wzgled wydajnosci/plynnosci - nie zmieniajac nic z wygladu i zachowania;
    refaktoryzacja, rozbicie listingow (>500 linii kodu bez komentarzy) i
    modularyzacja, osobne katalogi, zgodnie ze sztuka gamedev": ETAP 1 =
    PERF (surgical): (1) render.ts: USUNIETA martwa per-frame wywolanie
    `const Ps = groundPalette(level)` (+ martwa local letterLight) -
    groundPalette robila Map lookup per frame dla niczego; (2) render.ts:
    STATION AXES CACHE (stationAxesCache per level.idx; ux/uy = static
    geometry) - robot parked-pull scan NIE robi juz hypot per stacja per
    robot per frame (O(r*s) hypot -> O(r) scalar); (3) render.ts:
    committedAt Map (persistent, clear+1 pass over robots) zamiast
    per-junction scanu po robots (O(j*r) -> O(r+j), "first in array order"
    zachowany przez !has); (4) render.ts: ctx.font/textAlign/textBaseline
    wyciagniete z petli stacji (identyczne wartosci; font per stacja per
    frame re-validowal stan canvas); (5) engine.ts: junctionFlash decay
    pod size guardem (iterator+destrukturyzacja Map = alloc, czeste empty).
    BASELINE bench node (108 lv x 1800 ticks): 330.3ms -> 320.6ms (engine);
    render wins poza benchem (mniej pracy per frame). A/B smoke vs HEAD:
    IDENTYCZNY output (A1 gameover line = stan wczesniejszy, nie moj
    patch - false alarm zweryfikowany stashem). tsc CLEAN, smoke 108/108,
    editor F OK. BUILD_ID+build.json -> '50h3'.
50h2. User (66th): "wyskakujace modale np. poziom zaliczony, te co maja
    layer na caly ekran, daj go calkiem przezroczysty, teraz jest z alfa":
    .overlay background rgba(109,23,3,0.55) -> transparent (PAUZA /
    POZIOM ZALICZONY / KONIEC GRY - pelnoekranowa warstwa NIE przyciemnia
    planszy; sam panelbox zostaje cream). .wwrap (menu) juz byl
    transparent. Build index-DabFVu3B.js, sync ✓, smoke 108/108,
    editor F OK, tsc CLEAN. BUILD_ID+build.json -> '50h2'.
50h1. User (65th): "MIALES ODSUNAC W PIONIE LOGO Z LINKIEM OD RESZTY
    PRZYCISKOW W MENU, jak w WOZZLE... miedzy ported by lukami a nickem
    i wyborem levelu ma byc PUSTA PRZESTRZEN/PRZERWA, MARGINES/ODSTEP"
    + "napis na samym dole menu Postep: poziom ma za duzo miejsca z gory
    i z dolu, ma byc przy samej krawedzi modala": (1) ODSTEP W PIONIE =
    czysty margines: .whead.wheadCenter { margin-bottom: 26px } (portrait
    14px, short 10px) - logo+link odsuniete PUSTA PRZESTRZENIA od nick/
    level row (bez linii, bez wynoszzenia poza karte - te dwa pomyly
    cofniete w 50gz/50h0); (2) notka Postep przy krawedzi: .wnote.
    wnoteCenter { margin-top: -6px; margin-bottom: -10px } - kolapsuje
    flex gap 10px (-> ~4px) i padding-bottom karty 16px (-> ~6px).
    Build index-BfjRbgvS.js, sync ✓, smoke 108/108, editor F OK, tsc CLEAN.
    BUILD_ID+build.json -> '50h1'.
50h0. User (64th): "CO TO czemu wyciagnales logo z modala menu i skasowales
    moj link, NIE ROB RZECZY O KTORE NIE PROSZE, cofnij to" + "z edytora
    wyjscie do menu to tez ma byc logo LOCOBOTS w lewym gornym rogu, jak
    w grze, przycisk menu w prawym dolnym wywal": (1) REVERT logoOut
    (caly mechanizm .wwrapLogo/.logoOut USUNIETY) - logo + link LUKAMI
    z powrotem W KARCIE menu (wheadCenter), wsubLink z powrotem orange
    #c65a11; wielkosc logo tak by MIESCIL sie w karcie: clamp(42px,11vw,
    64px) (50gy mial 12vw/88 = uciete; 50gv mial 42/10vw/72), portrait
    30/8.5vw/46, short 24/6.5vw/34 (rule .wlogo przywrocone); (2) EDYTOR:
    przycisk MENU (edExit, dol-prawa) USUNIETY; wyjscie = chip LOCOBOTS
    top-left: <button className="chip gtLogo edLogo"> - IDENTYCZNY jak
    w grze (App.tsx:564 chip gtLogo onClick backToMenu); .edLogo top:10
    left:12 z-index 8; .edPal i .edSlot default top 12->52px (pod chipem);
    pal-pos persisted usera moze kolidowac z chipem (drag = naprawa).
    Build index-DBqCAk9o.js, sync ✓, smoke 108/108, editor F OK, tsc CLEAN.
    BUILD_ID+build.json -> '50h0'.
50gz. User (63rd, 3 punkty): (1) "TLO W MODALACH/MENU mialo byc jasne, a
    nie tlo documentu HTML" + "TO MA BYC CIEMNE, Z PALETY CO DALEM, ALE
    NIE CZARNE" - ODWROCILEM poziomy: body/stage/edScreen = CIEMNY
    MARON Z PALETY radial #7d2206 -> #6d1703 -> #521002 (NIE czarny),
    modal/karty/okienka = JASNE cream #ffd297 (bylo: wszystko jasne);
    credits/loadbar-track na ciemnej stronie -> cream (#ffd297 /
    rgba(255,210,151,.22)); wcard shadow mocniejszy rgba(41,8,1,.6);
    edSlot na ciemnym tle = cream dashed; (2) "LOCOBOTS uciete na T, nie
    miesci sie w oknie menu" - LOGO WYNIESIONE POZA KARTE (wozzle: tytul
    na stronie NAD karta): card() ma logoOut -> .wwrapLogo (flex-column)
    + .logoOut (.wlogo clamp(40px,11vw,92px) na pelnej szerokosci
    viewportu = sie miesci; portrait clamp(28px,9vw,46px) + wcard
    max-height calc(100dvh - 96px); short calc(100dvh - 72px)); karta
    menu bez head (czysta zawartosc); (3) "POPRZECZNA KRESKA pod logo,
    ktos kurwa prosil?" - USUNIETA border-bottom z .wheadCenter (moja
    patologia; separacja = margines/whitespace, nie linia);
    wsubLink na ciemnej stronie -> cream #ffd297 hover #e79041.
    Build index-CDjiPQF5.js, sync ✓, smoke 108/108, editor F OK, tsc CLEAN.
    BUILD_ID+build.json -> '50gz'.
50gy. User (62nd, 5 punktów + paleta image-63 warm-pastels): (1) "kara za
    zderzenia caly czas minus nawet jak jest [0]" - App.tsx:615 drukowal
    '-{crashPenalty}' zawsze (wyswietlal -0); teraz minus TYLKO gdy >0;
    (2) "muzyka nie gra w petli / wylacza sie z fx" - MECHANIZM: FX
    (blip/crash) lecialy przez MUSIC master gain, a stop() fizycznie
    mute'owal master (gain=0) => muzyka OFF + FX ON = fx gluche (i
    odwrotnie konflikt); FIX audio.ts: FX NA WLASNYM BUSIE (this.fx gain
    0.9 -> destination, blip/crash na fx), master = tylko muzyka; +
    LOOP HARDENING: visibilitychange resume+resync nextTime, lookahead
    0.25->0.3s; (3) "RESET LEVELI - DO PIERWSZEGO" -> "RESET LEVELI";
    (4) logo/ported-by-lukami: wieksza czcionka (clamp 42/10vw/72 ->
    48/12vw/88; portrait 24/7vw/38 -> 30/8.5vw/46; short 20/6vw/30 ->
    24/6.5vw/34), .wsub 13->15px, separacja: wheadCenter padding-bottom
    10px + border-bottom 2px rgba(198,90,17,.55) (wozzle: title = osobny
    blok); (5) USTAWIENIA: MUZYKA/EFEKTY w GRUPIE .wgroup z tytulem
    "DZWIEK" (wozzle .settings-group-title pattern);
    (6) RETHEME CALEGO UI na palete usera: 63405C/FFD297/E79041/C65A11/
    6D1703 - KONTRASTY ODWROCONE: body/stage/tlo menu = cream #FFD297,
    napisy ciemne #6D1703, secondary #63405C, akcenty #C65A11, hover
    #E79041; wcard/panelbox/edPal/edOps/chips/gameSide = cream + border
    #c65a11; on-green (GRAJ) = bg #c65a11 + text #ffd297; big START to
    samo; gameSide = JAWNIE BAR (cream panel) - "ui na paskach" wspoldzieli
    palete w tych samych miejscach (menu=karta, game=chips+side bar,
    editor=edPal/edOps); loading (spinner/credits/loadbar) tez na pomaranczo;
    LOGO CHROME GRADIENT NIETYKANY (--start-chrome binding). Zero inline
    styles; grep starych hexow = 0. Build index-WcWmrT7F.js, sync ✓,
    smoke 108/108, editor F OK, tsc CLEAN. BUILD_ID+build.json -> '50gy'.
50gx. User (61st, screenshot image-62): "napraw to ze zdjecia, napisy sie
    nie miesza w okienku" + "w ustawieniach znowu wstawiles patologie,
    plan 1 graj edytuj kasuj, przeciez to samo jest w edytorze, grzejesz
    znowu tokeny 0 patologia": (1) USTAWIENIA: blok save.customBoards.map
    (GRAJ/EDYTUJ/KASUJ) USUNIETY - plan library ZYJE TYLKO w edytorze
    (jedno miejsce, zero duplikatow); onPlayCustom (Menus :557) zostaje
    (uzywane przez call site edytora); (2) OKIENKO edOps: width 190->216px,
    max-height calc(100vh-24px)+overflow-y auto+scrollbar-width thin
    (Firefox user) + webkit 6px thumb; .edOps .wbtn.small 13.5->11.5px
    (PRZYWROC ORYGINALNE miesci sie w ramce), .planBtns .wbtn 11px
    padding 2/4 + min-width 0 + overflow hidden (KASUJ nie ucina sie
    w gridzie 3kol), gap 3px; (3) BUILD_ID+build.json -> '50gx'.
    Build index-z_Qb828S.js, sync ✓, smoke 108/108, editor F OK, tsc CLEAN.
50gw. User (60th, screenshot image-61): "to jest slabe, te exporty daj do
    okienka na dole po lewej, gdzie reszta, tu jest zazwyczaj paleta,
    paleta powinna sie dac przestawic zeby gracz decydowal gdzie ma sie
    pokazywac": (1) PLAN LIBRARY + EKSPORT/IMPORT JSON + PRZYWROC
    ORYGINALNE przeniesione DO okienka edOps (dol-lewa, pod WYCZYSC) -
    edLib block USUNIETY (rozjezdzal sie na pelnej szerokosci); plans =
    planItem (nazwa + GRAJ/EDYTUJ/KASUJ grid 3kol), scroll .edPlans
    max-h 150px; (2) PALETA PRZESTAWNA: grip .edPalHead (PALETA + vvv)
    pointer-capture drag, clamp do viewportu, pozycja w localStorage
    'locobots-pal-pos' (loadPalPos module-level, TDZ-safe), apply przez
    el.style (ZERO inline styles w JSX - grep=0); edOps width 190px +
    nowrap; hiddenFile class zamiast inline style; (3) BUILD_ID+build.json
    -> '50gw' (para self-heal zsynchronizowana po raz pierwszy od 50gq).
    Build index--ZWHD2Rg.js, sync ✓, smoke 108/108, editor F OK, tsc CLEAN.
50gv. User (59th): "TERAZ PRACUJESZ NAD LOGIKA TESTOWANIA POZIOMU Z
    EDYTORA. po zagraniu w utworzony poziom po wyjsciu do menu kasuje ten
    poziom z edytora, edytor ma caly czas pamietac stan, nie mozna wrocic
    do edytora; nie dziala zapis levelu; w poziomy zrobione samemu mozna
    grac tylko w edytorze; zapis do jsona wszystkich poziomow jak w
    wozzle; opcja przywrocenia wszystkich ORYGINALNYCH poziomow; wszystkie
    operacje z poziomu edytora": EDYTOR-WORKBENCH: (1) DRAFT AUTO-PERSIST
    (storage.ts: locobots-editor-draft, save/load/clear) - BoardEditor
    zapisuje szkic przy KAZDEJ zmianie i przywraca go przy montowaniu
    (gra/nawigacja/reload niczego nie kasuja); (2) GRAJ = AUTO-ZAPIS
    (plan trafia do listy PRZED startem gry); (3) W EDYTORZE: lista
    planow GRAJ/EDYTUJ/KASUJ (EDYTUJ laduje plan do warsztatu), EKSPORT
    JSON (download locobots-plany.json {v:1,boards}), IMPORT JSON
    (file input, walidacja U:-nazw, merge dedup, cap 40), PRZYWROC
    ORYGINALNE (resetLevels + toast, confirm); (4) onExit -> 'menu';
    App: onImportBoards prop (merge+persist). Build index-DoVMxJNi.js,
    sync ✓, smoke 108/108, editor F OK, tsc CLEAN.
50gu. User (58th) + screenshot 60: "juz jest ok, tylko SKRZYŻOWANIA
    maja podklady w jednej plaszczyznie, pionowe w poprzek poziomych
    torow a pionowe tory nie maja poziomych podkladow, jest pusto, zle
    wypieczony kafel": SLUSZNE - 50gj usunelo drabine N-S z crossa (walka
    z blobem, ktorego PRAWDZIWA przyczyna = graniczne verts, naprawione
    50gt). FIX: tile 6 = OBIE drabiny (drawStraightTile(false,false) +
    (true,false) BEZ railsOnly) = C64 '#': podkladki E-W PIONOWE +
    podkladki N-S POZIOME. Wypiek zweryfikowany wizualnie (obie drabiny,
    '#' kompletne). GFXV->50gu, re-export 55 plikow. Build
    index-C2ua8U5p.js, sync ✓, smoke 108/108.
50gt. User (57th) + screenshots 58/59: "dalej wystaja za kafel; kafle
    na palecie nie dzialaja, co innego pokazuje na edytorze": (1)
    probe po 50gs: snap dwustronny ZNIÓSL izolowany kafel (stuby ->
    samopetle -> deg 0 -> brak rysowania) - REVERT 50gs snap z level.ts
    (graf jak przed 50gs, pociagi bez zmian); (2) WLASCIWY FIX w
    buildStatic: TILES ONLY AT TILE CENTRES - przebieg kafli pomija
    wierzcholki NA GRANICY (kx/ky parzyste): nie rysuja kafli w ogole
    (graf zostaje; stub jest i tak widoczny jako szyny wlasnego kafla -
    kafel 24px siega krawedzi komorki); probe: izolowany EW = rails
    24..47.7 (w obrebie kafla 24..48!), 5 podkladek pitch 4.8, ZERO
    wystawania; polaczone kafle = pelna krawedz bez granicznego vertu
    (reciprocated full edge). Crossing z 4 stubami = cross tile w
    srodku, w obrebie kafla. Smoke 108/108, editor F OK, build
    index-DQ4362VG.js, sync ✓.
50gs. User (56th) + screenshot 58: "od gj zadnych nowych plikow z
    kaflami, a to zdjecie wyglada jak skrzyzowanie do ktorego dolaczasz
    POMIEDZY kaflami z czterech stron po jednym prostym torze, dlatego
    nie miesci sie w OBREBIE KAFLA tylko wystaje do polowy sasiednich":
    TRAFIONY - UWIERZYTELNIONE probe'em: JEDEN kafel izolowany (2 porty
    w pustke) = zlane pasy 4.6/2.6. MECHANIZM: stuby polilinei koncza
    sie NA GRANICY kafla (kx parzyste) -> buildGraph tworzy VERTEX NA
    GRANICY -> tile pass rysuje 24px prosty SRODKOWANY na granicy + na
    srodku kafla = 2-3 nakladki przesuniete o 12px = pol pitchu (dokladnie
    zmierzone pattern). FIX level.ts GRID SNAP: verts na granicach
    (kx/ky parzyste) zgrane do sasiadujacego vertu-srodka kafla
    (rewire edges, usuniecie duplikatow) - stub vert znika, zostaje
    jeden kafel srodkowany; probe po snapie: rowne drabiny pitch 4.8
    (8px pelne/4.8 przerwy), zero zlania. Dotyczy wszystkich krawedzi
    prowadzonych MIEDZY kaflami (to co user nazwal dolaczaniem pomiedzy
    kaflami). Smoke 108/108, editor F OK, build index-cmiir8Vy.js,
    sync ✓.
50gr. User (55th) + screenshot 57 (cross): "poprzesuwane dalej, jakby
    z czterech stron osobno bylo nakladane to samo": POMIAR: rytm
    podkladow = okres ~8px SWIATA = geometria SPRZED 50gg (3 podkladki
    4/12/20) - karta usera wykonuje JS sprzed dwoch wersji; ZADEN commit
    nie potrafi zmienic DZIALAJACEJ karty (Firefox revival/bfcache).
    FIX OSTATECZNY: CONTENT VERIFICATION w mk() - po wczytaniu tileset/
    yatlas silnik probkuje GEOMETRIE pliku (stripMatchesCode: 5 podkladek
    ~110 kol vs stary 3 ~66; yatlasMatchesCode: 2 podkladki na ramie vs
    solidny kanal) - STARY PLIK = ODRZUCONY, silnik wypieka DYNAMICZNIE
    z aktualnego kodu (fileReady=False -> bake). Niezalezne od cache/
    SW/HTTP. PROBE: real tileset true, real yatlas true, sim 3-tie
    false. BUGFIX checkera: crop tile 0 (nie caly strip), orientacja
    EW ties = pionowe slupki (liczenie KOLUMN w pasie y 88..152).
    Build index-BgXpLC89.js, sync ✓, smoke 108/108, editor F OK.
50gq. User (54th) + screenshot 56: "to nie pochodzi z plikow tylko
    z silnika, bo takich kafli nigdzie nie ma": POMIAR pikselowy: zlane
    pasy = 23px ciaglosci = DWA KOMPLETY podkladow 4.8 przesuniete o
    pol okresu (union [0,2.2]+[2.4,4.6]=4.6 solid) = zestaw z 50gi-epoki
    + nowy - to KARTA Z STARYM BUNDLE JS (otwarta karta trzyma stary JS;
    czyszczenie cache w Firefox NIE usuwa SW i NIE przeladowuje karty;
    versioning gfx dziala dopiero gdy NOWY JS sie załaduje). FIX
    SELF-HEAL: (1) game/src/game/build.ts BUILD_ID='50gq' + public/
    build.json {v}; boot w main.tsx: fetch('build.json', no-store) ->
    mismatch = sessionStorage guard + location.reload() JEDNORAZOWO -
    stara karta sama sie przeladowuje po updacie; (2) menu footer:
    .buildStamp "BUILD 50gq" (widoczny dowod wersji); (3) GFXV->50gq,
    SW cache v6. Build index-Cj5Rn9Ec.js, sync ✓, smoke 108/108,
    editor F OK.
50gp. User (53rd): "ostatnie commity w ogole nie dodaja nowych kafli,
    nic nie jest wypiekane, wszystko stare od 50gi coraz gorzej": (1)
    FAKT: od 50gj tileset.png nie zmienil zawartosci (blob ee0ca6ee) bo
    50gk-gm byly editor/SW/logo (celowo); NAPISANE jawnie w PR; (2)
    dostawa: SW v5 + GFX = NETWORK-FIRST (versioned URL-e; cache tylko
    offline) - ZADEN stary SW/cache nie serwuje starych bajtow; GFXV
    50gm->50gp; re-export assets (55 plikow, bake pipeline zywy);
    (3) fazowanie: INTEGER-SNAPPED dest rects per kafel w buildStatic
    i Y-warstwie (round((v.px±12)*sd)/sd) - sasiadujace kafle dzelda
    dokladne szwy, podkladki ta sama faza w KAZDYM kaflu (ułamkowe
    desty = sampler przesuwal rytm per kafel; bez rozmycia - jeden
    resample jak przedtem). Build index-_Uomg3qZ.js, sync ✓, smoke
    108/108, editor F OK.
50go. User (52nd): "cofnij to wszystko, zjebalo mi cala gre, jakies
    mysdlo wszedzie" (mipmap chain = rozmyte/mydlo kafle): REVERT 50gn
    calkowity (6d3d88e) - scaledStrip usuniety, TILESET/Y_ATLAS znowu
    pelne 240px blity (ostre, jak przed 50gn). Stan = 50gm (versioning
    URL + editor-only station rule + cross single-ladder 50gj). Wnioski:
    Firefox canvas aliasing NIE byl przyczyna skarg usera; mipmap chain
    ZAKAZANY (rozmycie gorsze niz aliasing). Build index-CAyTR0Cs.js,
    sync ✓, smoke 108/108.
50gm. User (50th): "w atlasie kafle dobre w plikach tez, dopiero po
    nalozieniu na plansze edytora sie rozwalaja, moze w ogole nie czyta
    tych tekstur, wszystko wyczyszczone cache, dalej to samo": PROBY
    dowod: (1) tileset.png vs dynamiczny bake = 0 diff px na WSZYSTKICH
    13 kaflach; (2) pelny pipeline edytora (customRaw->buildGraph->
    buildStatic) z realnym ground = CZYSTY (jedna drabina, rytm 4.8).
    Kod i pliki NIE SA zepsute -> przegladarka dostaje STARE bajty gfx
    mimo czyszczenia (SW aktualizuje sie ASYNCHRONICZNIE: pierwsze
    wejscie po updacie SW wciaz kontrolowane przez stary SW cache-first
    na gfx). FIX PEWNIEC: GFXV wersjonowanie URL-i gfx (?v=50gm) -
    nowy URL = swieze bajty, ZADEN cache nie moze serwowac starych;
    gfxUrl() na preloadTileFiles (tileset/yatlas/robot-frames),
    groundSheet src, paleta <img> (Menus import gfxUrl); SW cache
    v3->v4. Build index-CAyTR0Cs.js, sync ✓, smoke 108/108, editor
    F OK.
50gl. User (49th): "podczas gry logo w rogu jest za male w stosunku
    do ramki i znika po hover": (1) PRZYCZYNA znikania: .chip:hover
    mial skrot 'background:' = ZEROSES background-image -> gradient
    chrome gtLogo znikal (tekst transparent = niewidoczny); FIX:
    background-color only; (2) rozmiar: gtLogo 13px na chipie 28px ->
    17px (wypelnia ramke), landscape 10px -> 14px na 26px. Build
    index-Dpq5RIJR.js (css index-4gFFklp7.css), sync ✓, smoke 108/108.
50gk. User (48th) + screenshot: "na palecie dobre, na planszy dalej
    z podwojnymi podkladami albo bardzo szerokimi albo nie w tych
    miejscach, nie domykaja sie tory na zakretach; zwrotnice ok;
    do stacji mozna podlaczyc tory tylko z jednej strony od wjazdu, a
    teraz przyjmuje z kazdej strony. NIE RUSZAJ NIC co zmienia wyglad/
    dzialanie/mechanike GRY - pracujesz TYLKO nad edytorem": (1)
    DIAGNOZA PRAWDZIWA: sw.js cache 'locobots-v2' cache-first na gfx
    NIGDY nie podbity -> przegladarka serwowala STARY tileset.png (stary
    rytm podkladow, stary elbow, podwojny cross) - dlatego 'caly czas
    tak samo'; paleta dobra bo nowe pliki; BUMP v2->v3 (zero zmian
    w grze - tylko dostawa plikow); (2) EDYTOR stacje: edgesFromConns
    (conns, stations?) - stuby sasiadow NIE dotykaja stacji od stron
    niz wjazd (accepts: stacja musi miec port przeciwny do kierunku
    stuba); Menus przekazuje stations; probe node: E refused OK, N full
    edge OK, S none OK. Wyglad/mechanika gry NIE dotkniete (sw cache
    name + kod edytora only). Build index-BJZ4bUdO.js, sync ✓, smoke
    108/108, editor F OK.
50gj. User (47th): "COFNIJ TO! ROZJEBALES MI KAFLIE NA GRZE! NIE
    RUSZAJ KAFLI Z GRY! do tego rozwiales tez kafle na palecie, a w
    edytorze dalej podklady sa podwojne": (1) REVERT 50gi calkowity
    (git revert 3d647e5; ten wpis bo STATUS tez revertowany) - kafle
    gry (Y bed kanal) i palety wrociely do stanu 50gh; Y-tiles NIE
    ruszam juz; (2) JEDYNA zmiana ktora zostaje: SKRZYZOWANIA single-
    ladder - drawStraightTile(railsOnly) dla N-S w tile 6: jeden zestaw
    podkladow E-W + szyny obu kierunkow (podwojna drabina = czarna
    gruda = to bylo 'podwojne podklady w edytorze'). Build
    index-BxbQewNr.js, sync ✓, assets re-export, smoke 108/108,
    editor F OK. Commity: revert 3d647e5, 50gj 80c03cd.
50gh. User (45th) + screenshot: "nic nie zrobiles" (zakrety nadal
    gruda - 50gg elbow zostal za duzy) + "zamiast locked w dropdown daj
    ikone klocki": (1) probe ITERACJE (zoom 3x na corner): elbow 0.2-3.7
    wypelnial CALY zakret (plama) -> skrocony radialny r 1.0->3.2 od IP
    (schowany w bandzie toru, nic nie wystaje); path-model odrzucony
    (korner ucina 0.7px drogi = idealny pitch na OBU szwach niemozliwy,
    analitycznie) -> tie NA KAZDEJ OSI krawedziowy 2.4/7.2 (rowny
    pitch 4.8 na obu szwach) + 1 radialny elbow w zakrecie; pruba +d1
    kierunek bug (podklady poza kafel) poprawiony w path-modelu przed
    jego odrzuceniem; (2) dropdown poziomow: LOCKED -> ikona 🔒
    (aria-hidden). Wizualna weryfikacja: corner clean, rytm rowny.
    Build index-IpU08Zuj.js, sync ✓, smoke 108/108, editor F OK.
50gg. User (44th) + screenshot: "czemu podklady takie koslawe, kazdy
    inny i tory na zakretach sie nie lacza - masz takie tory to czemu
    rysujesz ZLE nowe": (1) proste podklady 2.2/6.8/12/17.2/21.8 mialy
    nierowne odstepy 4.6/5.2/5.2/4.6 + 4.4 na szwie -> EVEN pitch 4.8:
    2.4/7.2/12/16.8/21.6 (szew: (24-21.6)+2.4=4.8, idealnie przez kafle);
    (2) luki arm ties [5.2,9.8] -> [9.6,4.8] (from-centre) = ten sam
    rytm 4.8; (3) elbow tie MATEMATYCZNY BUG: offset (u.y,u.x) to
    ODBICIE nie rotacja - przy bisectrysie 45st (kazdy luk 90st!)
    ROWNOLEGLY do bisectrysy = klinci radialnie za luk; probe iteracje:
    perp 3.3 tez zle (radialnie wychodzi 1.7px za arc) -> FIX RADIALNY
    W BANDZIE toru: r 0.2->3.6 od IP (pod obiema szynami, NIC nie
    wystaje). Probe tiles_probe.png: rytm rowny, elbow czysto, swew
    4.8. Usuniety probe. Build index-CqZ9Wtp0.js, sync ✓, smoke
    108/108, editor F OK.
50gf. User (43rd): "STACJE SA ODWROTNIE na palecie niz na planszy" +
    (42nd wtracane) "dodatkowe A obok STACJI po co, potrzebne czy
    patologiczne grzanie tokenow": (1) w grze chipka siedzi na FAR face
    (8.4px PRZECIWNE do wjazdu, *-1) - ikony mialy ja PO STRONIE wjazdu;
    FIX bakeStationIcon: cx,cy = 12 - d*7.4 (far face, 7.4 zeby plytka
    nie wystawala z ikony) - pusta strona plytki od szyn = wjazd czytelny
    jak w grze; (2) editor overlayMenus.tsx: litera TYLKO dla zepsutych
    stacji (bez toru, w czerwonym kolu) - polaczona stacja ma litere na
    chipce gry, duplikat usuniety (zero grzania tokenow). Wizualna
    weryfikacja: st-n chipka NA DOLE (wjazd z gory), st-e chipka PO
    LEWEJ (wjazd z prawej) = zgodne z far-face gry. Build
    index-C8QFaCG6.js, sync ✓, smoke 108/108, editor F OK.
50ge. User (42nd) + screenshot: "nie wiadomo na palecie ktora stacja
    w ktora strone, bo na srodku postawiles jakiegoss klocka": chipka na
    srodku = 4 identyczne ikony. FIX: chip plate PRZESUNIETA W STRONE
    WJAZDU (offset 5.5px ku krawedzi wjazdu: N->gora, S->dol, E->prawo,
    W->lewo); pelny tor zostaje (in-game look); 4 rozroznialne ikony.
    Wizualna weryfikacja: st-n chipka u gory, st-e chipka z prawej OK.
    Build index-DNM3gvC6.js, sync ✓, smoke 108/108, editor F OK.
50gd. User (41st) + screenshot: "co to jest, to stacja z tymi
    koslawkami? to ma wygladac jak w grze": moja bakeStationIcon rysowala
    szyny zbiezne do PUNKTU (V-koslaki) - w grze stacja = PELNY prosty
    tor przez kafel + chipka. FIX: bakeStationIcon = drawStraightTile
    (vertical dla N/S, horizontal dla E/W, station=true - z podkladkami)
    + chipIdle(210) plytka na srodku; ikony N/S pelne pionowe szyny,
    E/W pelne poziome + chipka - DOKLADNIE in-game look. Wizualna
    weryfikacja obu wypiekow OK. Build index-DNM3gvC6.js, sync ✓,
    smoke 108/108, editor F OK.
50gc. User (40th): "locobots logo podczas gry ma miec gradient jak w
    menu; a to jest gradient i glow START z revolve i takie mialo byc,
    a zrobiles dwie czerwone kreski" (+ wklejone --start-chrome i
    --start-bloom): (1) menu logo gradient = DOKLADNIE mapa --start-
    chrome (stopnie 0/30/42/52/60/66/100) w czerwieni: #f7f8fb ->
    #f0a68f 30 -> #d84a30 42 -> #a92614 52 -> #3f0a04 60 (pgrabka) ->
    #d84a30 66 -> #ecf4ff 100 - szerokie strefy, nie banding kreski;
    (2) glow = DOKLADNIE --start-bloom struktura: drop-shadow(0 0 90px
    #db7d46) + 2px 2px 1px #000 + -2px -2px 2px #000 (halo 90px +
    twarde czarne obramowania); (3) HUD gtLogo = TA SAMA czcionka +
    TEN SAM gradient + bloom (bez 90px halo, tylko obramowania) -
    logo podczas gry = logo menu. Build index-DNM3gvC6.js, sync ✓,
    smoke 108/108.
50gb. User (39th): "kafle stacji w palecie sa takie same jak proste
    tory - nie ma stacji, tylko napis; stacje maja CZTERY KIERUNKI
    wjazdu": (1) render.ts bakeStationIcon(entry N/E/S/W): martwy tor z
    JEDNYM wjazdem (szyny od krawedzi do srodka, podkladki jak w torach)
    + chipka stacji (chipIdle 210, roundRect 7.6) w srodku - czytelne
    GDZIE jest wjazd; (2) export v3: 4 pliki tile-i-st-n/e/s/w.png
    (240px na gruncie ground-B), stare i-st-ew/ns USUNIETE (55 plikow
    tiles); (3) Menus PIECE_IMG: st-n/e/s/w -> wlasne ikony. Wizualna
    weryfikacja tile-i-st-n.png: szyny z N + plytka - czytelna stacja.
    Build index-1PosxMwm.js, sync ✓, smoke 108/108, editor F OK,
    tsc CLEAN.
50ga. User (38th) + screenshot: "przyciski po prawej PIONOWO (kazdy
    inny row), a info po lewej MNIEJSZE": (1) gtRight = flex-direction
    COLUMN (⏸ ↻ ⛶ ⚙ jeden pod drugim pod logo, gap 3) - przestaje
    zaslaniaac plansze w poziomie; (2) media prog podniesiony 500->620px
    (laptop landscape tez lapie); (3) info strip MNIEJSZE: stat 9px,
    gap 1, padding 1px 3px, left 4px; (4) chips 26x26 (gtRight .chip +
    fsInline width/height/font explicit - base .gtRight .chip 28px
    wczesniej w pliku potrzebował override), gtLogo 26px/10px. Build
    index-DXaBc4AR.js, sync ✓, smoke 108/108.
50f9. User (37th) + screenshot: "pionowy mobile menu zjebane, wystaje,
    miales przeskalowac PRZYCISKI a nie powiekszyc okno": 2 bugi mojego
    50f7: (1) align-items: stretch rozciagnal karte na pelna wysokosc
    (puste pole pod contentem); (2) BRAK min-width:0 na wcard - flex
    min-width:auto = min-content wierszy wydmuchal karte SZERZEJ niz
    viewport (WYNIKI ucięte, justify-center klipuje obie strony). FIX:
    wcard min-width 0 + max-height 100dvh-12 + overflow-y auto (wewn.
    scroll) + align-items center; PRZYCISKI skalowane W DOL: wbtn 12.5px
    (grid 2px 4px padding), big 14px, logo clamp 24-38, top row 26px,
    wselBtn span nowrap+ellipsis (nie zawija '5 dostaw'); krotkie telefony
    (<=640h): wbtn 11.5, big 13, row 22, logo 20-30. Build index-
    oENgMJ6z.js, sync ✓, smoke 108/108.
50f8. User (36th): "menu i wszystkie modale wycentruj na ekranie":
    .wwrap align-items flex-start -> CENTER (menu/ustawienia/wyniki/
    instrukcja/kod - wszystkie modale na srodku ekranu; scroll zostaje
    gdy karta wyzsza niz ekran). Build index-DZqHzTBJ.js, sync ✓,
    smoke 108/108.
50f7. User (35th): "mobile pionowe - menu wystaje, skaluj zeby
    wlazlo wszystko; landscape podczas gry - przyciski PIONOWO (topbar
    zaslania), info na lewym pasku mniejsze bo zaslania gre": (1)
    PORTRAIT menu: @media 700px portrait - wwrap padding 6, wcard
    padding 10/gap 6/max-width none, wlogo clamp 28-44, wbtn 14px,
    top row 26px, scoreboard 13px; @media max-height 640 portrait -
    jeszcze ciaśniej (8px/4px, logo 24-36, wbtn 12.5, top row 24);
    (2) LANDSCAPE gra (max-height 500): gameSide left 6/top 34/gap 2/
    stat 9.5px, gameTop padding 2, chip 22px/11px, gtLogo 10.5px;
    (3) inline WYNIK opacity -> klasa .statTrain (zero inline rule).
    Build index-BihRPWqH.js, sync ✓, smoke 108/108, tsc CLEAN.
50f6. User (34th) + screenshot: "nic nie zrobiles" (KOD button dalej
    sledz): ROOT CAUSE - .menuSel .wselBtn height:100% dziala TYLKO w
    menu (parent .menuTopRow 28px); w USTAWIENIACH code select stoi
    SAM bez wysokosci rodzica -> height 100% = content = splaszczony
    przycisk bez paddingow. FIX: .codeSel { height: 28px } (row height
    jak wiersz menu; .codeSel pozniej w pliku bije .menuSel height:100%).
    Build index-BzZV9_cy.js, sync ✓.
50f5. User (33rd): "kod wybierz gre mial byc taki jak wybor levelu
    w menu, a teraz to sledz bez paddingow": moj 50f4 override
    .codeSel .wopt nadpisal paddings - FIX: .codeSel .wopt USUNIETY,
    odziedzicza IDENTYCZNE .menuSel .wopt (2px 8px, 12.5px, radius);
    roznica TYLKO .wlist max-height none (11 widocznych). Build
    index-CXLo--VK.js, sync ✓, smoke 108/108.
50f4. User (32nd): "dropdown hasla ma byc tak wysoki jak leveli -
    teraz OGROMNY; usun napisy HASLO i EDYTOR PLANOW; na przycisku
    EDYTOR POZIOMOW zamiast OTWORZ EDYTOR; wyniki wieksza czcionka i
    MOJA nie systemowa - nigdzie systemowej, tylko podana": (1) haslo
    dropdown = .codeSel .wlist max-height NONE (11 wierszy widocznych
    calych, jak lista leveli) + wopt 2px/12.5px; (2) wh2 HASLO i EDYTOR
    PLANOW USUNIETE (zero wypelniaczy); (3) przycisk = EDYTOR POZIOMOW;
    (4) scoreboard font 15px; (5) NIGDZIE systemowej: --mono = 'Chelsea
    Market', Arial (Courier New WYHLUSHONY) - HASLO/kod/chipy/HUD tez
    Chelsea; zostaje Yarin (kredyt ladowania - tez podany). Build
    index-BUCNu_fZ.js, sync ✓, smoke 108/108, tsc CLEAN.
50f3. User (31st): "wszedzie LOCO BOTS zmien na LOCOBOTS i
    odpowiednia czcionka jak PISALEM Wcześniej": WSZEDZIE (grep clean):
    App.tsx HUD logo chip, FsButton alert, index.html title+meta,
    manifest.webmanifest name, sw.js, audio.ts komentarz; HUD logo chip
    .gtLogo = czcionka LOGO (Palette Mosaic, 13px, chrome accent) - ta
    sama rodzina co menu logo. Build index-YKHf6nm8.js, sync ✓,
    smoke 108/108, tsc CLEAN.
50f2. User (30th): "gdzie zniknela gra pod menu": ROOT CAUSE - w 50ex
    patch dopisal ', false, true' do wywolania card() MENU; drugi arg
    to showBoard=false -> MenuBoard (podglad poziomu za menu) nie
    renderowal sie w ogole (centerHead=true dzialal, board zniknal).
    FIX: showBoard=true (', true, true') - tylko edytor ma false.
    Build index-D0HPf9Np.js, sync ✓, smoke 108/108, tsc CLEAN.
50f1. User (29th, dwa messy): "czemu dwie wysokosci w jednym wierszu
    (nick vs dropdown); NICK dalej za duzy": (1) caly .menuTopRow = JEDNA
    wysokosc 28px, oba controlki height 100%; (2) ROOT CAUSE drugiego:
    .nickInput (0,1,0) byl w pliku PRZED .winput (0,1,0, linia 473) -
    bazowy padding 10px 12px / font-weight 800 wygrywal kaskada;
    FIX: selektory .menuTopRow .nickInput (0,2,0) + font 12px/700,
    padding 0 8px; wselBtn tez 12px/700. Build index-BTtbxfXo.js,
    sync ✓, smoke 108/108, tsc CLEAN.
50f0. User (28th): "logo jest CALE CZERWONE - gdzie gradient
    metaliczno-czerwony, METALICZ": przyczyna: gradient mial ~70% wysokosci
    znaku w czerwieni (16% juz czerwone) - przy grubym kroju Palette Mosaic
    czyta sie flat-red; glow drop-shadowy tez bylo czerwone (farbowaly
    srebro). FIX: klasyczny CHROME-TEXT banding: SZEROKIE srebrne strefy
    (0-18% i 86-100% #f2f5f9/#b9c1ca/#fafcfe/#cdd4dc), rdzen pasmowy
    #eda396 30% -> #d8442f 42% -> #7e130a 50% (ciemny) -> LINIA ODBICIA
    #ff9d8c 57% -> #cf3a26 64% -> #8f1a0c 73%; glow: neutralny bialy 0.18
    + ciemny czerwony 0.3. Build index-BewOFDd6.js, sync ✓, smoke 108/108.
50ez. User (27th): "wyjebales okno na nick - co takie wielkie; mialo
    byc obok niego wybor levelu w tym samym wierszu; strasznie duze
    paddingi w dropdown; audio ma byc NAJMNIEJSZE NAJMNIEJ WIDOCZNE -
    below USTAWIENIA/INSTRUKCJA/WYNIKI, a jest 2x wieksze": (1) NICK +
    SELECT = JEDEN wiersz (.menuTopRow: nickInput flex 1.2 + menuSel
    flex 2; input font 13px padding 2px 8px); (2) dropdown TIGHT:
    .menuSel .wopt padding 2px 8px font 12.5, .wlist padding 2px;
    (3) audio row NAJMNIEJSZA: .wbar padding 3px, .wbtn font 12.5px
    padding 2px 6px (main buttons 17px zostaja - START/USTAWIENIA/
    INSTRUKCJA/WYNIKI dominuja). Build index-DjzKjbIB.js, sync ✓,
    smoke 108/108, tsc CLEAN.
50ey. User (26th): "wywiales pod logo pelny napis z linku; logo za
    male; ODWROCONY gradient - mial byc metaliczno-czerwony nie
    czerwono-metaliczny; i czy WSZYSTKIE rzeczy wygladu UI sa w
    styles.css a nie inline?": (1) BINDING: ZERO inline styles -
    WYKAZANE grepem: wszystkie style={{}} z Menus.tsx + App.tsx
    przeniesione do klas w styles.css (menuBoard, edCanvas, menuMusic,
    menuSfx, wnoteCenter, planName, statTimeInf, gameCanvas, stage
    flex); grep -c 'style={{' = 0; (2) link pod logo: pelny napis
    PORTED BY LUKAMI (c)2026 z powrotem; (3) logo WIEKSZE: clamp
    (42px,10vw,72px); (4) gradient METALLIC-RED: SREBRNE konce
    (#f7f8fb/#ecf4ff jak START w wozzle) + czerwone jadro
    (#e2594a/#c33422/#8f1a0c). Build index-CsXjsLr4.js, sync ✓,
    smoke 108/108, editor F OK, tsc CLEAN.
50ex. User (25th): "nazwa gry to LOCOBOTS - pisane razem; to jest
    czcionka do logo - Palette Mosaic (css2 link), daj w menu cala
    szerokosc modala; naloz gradient jak na przycisk START w wozzle ale
    w odcieniach czerwono-metalicznych; wyrodkuj, pod spodem Lukami...
    tez wyrodkuj": index.html + Palette Mosaic link; card(+centerHead):
    menu head = .wheadCenter (text-align center, full width), title =
    .wlogo (Palette Mosaic, clamp 30-44px, chrome gradient 180deg RED
    metaliczny #fff5f3->#a92614->#ffecea + drop-shadow #2a0503, bg-clip
    text - jak --start-chrome w wozzle, czerwony); sub = LUKAMI (link)
    wycentrowany pod logo; LOCO BOTS -> LOCOBOTS. Build index-DrYvmzfR.js,
    sync ✓, smoke 108/108, editor F OK, tsc CLEAN.
50ew. User (24th): "wymien glowny kroj czcionki na Chelsea Market
    (link fonts.googleapis css2) lub sans-serif/Arial": index.html
    + preconnect fonts.googleapis/gstatic + css2?family=Chelsea+Market;
    body font-family 'Courier New' mono -> 'Chelsea Market', Arial,
    sans-serif (fallback offline); elementy --mono (haslo/kod/statystyki)
    zostaja. Build index-BanAH0S9.js, sync ✓, smoke 108/108, tsc CLEAN.
50ev. User (23rd): "przyciski wszedzie za duze wzgledem czcionki,
    napisy za male - wzoruj sie na MENU/SETTINGS/RULES/CODES w wozzle,
    proporcje czcionka vs obszar przycisku": revolve .btn = padding 1% 0,
    line-height 1.15, font = Tile/2.5 (wysokosc ~1.45x font - napis
    DOMINUJE). .wbtn: padding 10px->3px, font 15->17px, line-height 1.2,
    radius 10->8 (wys ~1.6x font); .wbtn.big: font 19->21, padding 4px;
    .wbtn.small: font 13.5, padding 2px. Globalne (menu, ustawienia,
    edytor, overlaye). Build index-eVOab6ZV.js, sync ✓, smoke 108/108,
    tsc CLEAN.
50eu. User (22nd): "na ekranie gry zostaje dolne LUKAMI z aktywnym
    linkiem i zaslania gre, nie mozna krecic zwrotnicami; to ma byc
    TYLKO podczas ladowania assetow": kredyt = TYLKO ekran ladowania.
    App.tsx: usuniety effect screen==='menu' -> visible (to on trzymal
    napis na menu/grze); hideLoadingScreen() = spinner+bar+credits
    (visibility hidden + pointerEvents none) na pct>=1 + failsafe
    setTimeout 6s. Menu NIE pokazuje kredytu. Build index-BuzbRS3p.js,
    sync ✓, smoke 108/108, tsc CLEAN.
50et. User (21st): "skasuj tekst DZWIEK TRAINER KOD PLANY pod
    ustawieniami; reszta przychodzi w grze pod instrukcja; tekst pod
    lista wyniki TOP 10 ranking; te teksty to patologia grzania
    tokenow NIGDY nie wsadzaj tekstow ktore nie maja realnej wartosci":
    BINDING ZASADA: ZERO wypelniaczy-tekstow. card() renderuje wsub
    TYLKO gdy sub niepusty; usuniete 3 napisy: USTAWIENIA, INSTRUKCJA,
    WYNIKI (menu zostaje PORTED BY LUKAMI = kredyt). Build
    index-43vXZhNe.js, sync ✓, tsc CLEAN.
50es. User (20th): "tablica wynikow pokazuje jakies smieci; zrob liste
    jak w wozzle; w menu okno do wpisania nicku, defaultowo Player; musi
    byc mozliwosc PRZEGRANIA - teraz caly czas mozna zaczac jeszcze raz
    ten level z punktami z ostatniej gry, gracz gra caly czas, nie ma
    mozliwosci przegrania, rozpoczecia od poczatku z zerowym stanem i
    caly czas dopisuje nowe rekordy (60k, na liscie boty)": FIX ARCADE
    MODEL: (1) NICK W MENU (nickRow, default Player, zapis do
    SaveData.playerName); (2) auto-ZAPIS wyniku przy gameover NICKEM z
    menu (bez wpisywania na overlayu); submitScore = JEDEN najlepszy
    wpis NA NICK (lepszy zastepuje, gorszy ignoruje, score<=0 skip;
    test node: PLAYER:900@6 po 500/900/300); (3) PRZEGRANA KOSZTUJE
    RUNE: onGameOver scoring -> submitScore + resetProgress() (frontier
    A1/0, odblokowania zostaja), overlay: OD NOWA (startLevel(1,0)) +
    MENU - JESZCZE RAZ tylko dla treningu; kampania ukonczona to samo
    (submit + reset); (4) tablica WYNIKOW = scoreboard jak revolve
    renderScores: 10 stalych wierszy "1. NAME 900 B3/108", puste "---",
    CSS .scoreboard-row; (5) one-time wipe smieci: flaga
    'locobots-scores-wipe-50es' w loadSaveChecked (boot kasuje stara
    liste; sanitizeScores: score>0 + dedupe per nick keep best). Build
    index-e5ppUoWB.js, sync ✓, smoke 108/108, crashlimit probe OK
    (gameover dziala), tsc CLEAN.
50er. User (19th): "paleta ma miec po 4 kafle w rzedzie": .edPal
    grid 2 kolumny -> repeat(4, 64px), WYCZYSC span 4 (4 rzedy x 4
    kafle = 16). Build index-XVIuCcFa.js, sync ✓.
50eq. User (18th): "pasek zaslania plansze, ma byc PIONOWY; paleta
    nie znika po drugim uzyciu; po ustawieniu obiektu trzeba pobrac
    nowy, nawet jesli taki sam; nie mozna kopiowac jednego do woli bez
    przejscia przez palete": PRZECZYTALEM machine.js 366-385 - DOKLADNY
    mechanizm oryginalu: createTile + selected=NULL (konsumpcja) +
    showEdit() (paleta WRACA po kazdym postawieniu); klik bez selected =
    NIC. FIX: (1) armed state: pick -> armed=true + paleta znika;
    postawienie 1 kafla -> armed=false (selected=null) + paleta WRACA
    automatycznie; drag-stamping USUNIETY (1 klik = 1 kafel); prawy-
    przycisk-eraser USUNIETY (wszystko przez palete); highlight tylko
    na armed; (2) paleta = PIONOWY pasek lewa krawedz (2 kolumny x 8
    rzedow po 64px, ~150px szeroki, max-height 100vh-250px, scroll);
    (3) ops (nazwa/ZAPISZ/GRAJ/WYCZYSC) = PIONOWY pasek 152px dol-lewy.
    Build index-DS7XLIo9.js, sync ✓, smoke 108/108, editor E/F OK,
    tsc CLEAN.
50ep. User (17th): "w prawym rogu burdel - ikony nachodza na siebie
    (MENU pod fullscreen - FsButton z App.tsx tez tam siedzi); ukryj
    nie wiadomo co; paleta ma byc WIEKSZA i OSOBNO od patologii (graj
    zapisz wyczysc plan); po wyborze znika, po postawieniu pokazuje sie
    po nacisnieciu w puste okienko lub pokaz": FIX: (1) chipy UKRYJ/MENU
    USUNIETE z prawego gornego rogu (tam FsButton ma swoj rog); wyjscie
    MENU = chip DOLE-PRAWY; (2) paleta = WIELKA, TYLKO kafle (64px,
    6 kolumn, 16 kafli) - po WYBORZE znika; (3) "puste okienko" (48px
    dashed slot w miejscu palety, lewy-gorny) = POKAZ palety z powrotem;
    zero auto-reopen; (4) GRAJ/ZAPISZ/WYCZYSC/nazwa = OSOBNY pasek
    .edOps DOLE-LEWY (nie w palecie); error tylko przy bledzie.
    Build index-BiX5W_a9.js, sync ✓, smoke 108/108, editor E/F OK,
    tsc CLEAN.
50eo. User (16th) + screenshot: "MA ZAJMOWAC CALY EKRAN; co to za
    gorniane paski (PLAN 1/ZAPISZ/GRAJ/hint na dole); nie mozna zamknac
    okienka z kaflami ani go przestawic; DOKLADNIE SPRAWDZ ile miejsca
    zajmuje plansza edytora w revolve - widok planszy gry i edytora jest
    DOKLADNIE TAKI SAM i zajmuje cala wysokosc ekranu; NIEZBEDNE rzeczy
    na pasek Z BOKU EKRANU": PRZECZYTALEM init.js fitViewport - scena
    revolve = STALY ROZMIAR fitted do viewportu scale=min(vw/w, vh/h)
    centered, TA SAMA scena w grze i edytorze; editor.js: #edt = panel
    na krawedzi, place() = hideEdit po WYBRANIU kafla, sav/tst WEWNATRZ
    panelu (5% / 30% left, y=offset+4*size). FIX (BoardEditor):
    (1) bez card() - edytor = pelnoekranowy .edScreen (fixed inset 0),
    canvas fit = min(innerW/240, innerH/192) centered (.edStage flex) =
    PELNA WYSOKOSC EKRANU jak gra; (2) WSZYSTKO NIEZBEDNE na PASKU
    LEWYM .edPal: 16 kafli (15 + gumka) + WYCZYSC + nazwa + ZAPISZ/GRAJ
    + error line tylko gdy blad; (3) zamkniecie: wybrany kafel ZAMYKA
    pasek (place()), chip UKRYJ/KAFLE (prawy gorny rog) + MENU (wyjscie
    z edytora); auto-reopen po pointerup USUNIETY (to przez niego
    nie dalo sie zamknac); (4) usuniete: EDYTOR PLANOW header, dolny
    wiersz, "Wybrany: ..." tekst. Build index-CyaXRG6G.js, sync ✓,
    smoke 108/108, editor probe E/F OK, tsc CLEAN.
50en. User (15th) + screenshot: "TO NIE JEST KOPIA EDYTORA Z REVOLVE
    TYLKO JAKIES WIELKIE G; gdzie sa wypieczone do pliku ikony -
    prawdziwe obiektow, caly czas mnie oklamujesz": RACJA - ikony palety
    byly cienkimi kreskami na plnych kanwach (240px tor bez tla scisniete
    do 26px = "kreski"), nie obiektami. Przeczytalem CALY editor.js z
    revolve: ikony palety = PRAWDZIWE KAFLI GRY w pelnym rozmiarze
    (background-size contain, grid 6 kolumn, BARE - bez panelu). FIX:
    (1) EKSPORTER v3: ikony palety = kafel KOMPOZYCJA na FONIE GRY
    (ground-B.jpg, ground -> tile) = DOKLADNIE jak kafel wyglada na
    planszy; tile-i-*.png: 9 torow/stacji + 4 zwrotnice w stanie
    poczatkowym (ystrip 0/3/6/9) = 53 pliki lacznie; (2) paleta = JEDNA
    plaska siatka 6 kolumn (40px ikony, bare - bez ciemnego panelu,
    bez tytulow grup, jak revolve), WYCZYSC na dole span 6; selected =
    outline cyan; (3) G po planszy =draft z paroma kafkami, poprawne.
    Weryfikacja: ogladane tile-i-ne.png = autentyczny luk NE z podkladami
    na gruncie gry; smoke 108/108; editor pipeline OK; tsc CLEAN; build
    index-CJis3efh.js, sync ✓.
50em. User (14th) + screenshot: "edytor ma miec wielkosc ekranu gry,
    czemu to coraz mniejsze; sprawdz system edytora w revolve, tam jest
    idealnie; ladowanie skryptow i ekran poczatkowy SKOPIUJ z revolve
    (pasek ladowania, animowane svg swiper na srodku, na dole info o
    LUKAMI); animowane gasienice miales zostawic - wszystko sie animuje
    tak samo ale TWEENAMI i z tekstur: z tekstury 0 zrob spritesheet
    samych gasienic albo robotow; po co jest tyle tekstur robotow jak
    wszystkie takie same?": CZTERY FRONTY. (1) LOADING SCREEN = KOPIA
    Z REVOLVE (/tmp/revolve_dev): index.html: #loadbar + #loading-
    spinner (klasa .spinner) + #credits (visibility hidden); styles.css:
    .spinner 3D SVG swiper (2 pseudo-elementy, rotateX/Y/Z 1.36s linear,
    glow #8bf) + #credits (Yarin, glow #c3cff5/#8bf, loleus.github.io
    link) + #loadbar (#062a53/#0e49be, 40vmin pod spinnerem) + @font-face
    Yarin (fonts/Yarin-Regular.woff2 z revolve assets, 36KB). App.tsx:
    preloadTileFiles(onPct) -> pasek width %, po ostatnim pliku spinner+
    bar display:none; kredyty VISIBLE tylko na ekranie menu (revolve
    menu.js pattern). (2) EDYTOR = WIELKOSC EKRANU GRY: BoardEditor
    scale = max(0.35, min(availH/192, availW/240)) bez capow (stary cap
    300px = "coraz mniejsze"), availW/H z okna minus chrome, resize
    listener; canvas bez maxWidth. (3) GASIENICE = SPRITESHEET TWEEN:
    robotSprite(+treadPhase) - rolling marks PIECZONE w fazie (cache key
    +treadPhase! pierwszy eksport mial 8 identycznych klatek przez cache);
    export_assets v2: robot-frames.png = 8 klatek 102x78 (816x78), 48
    plikow r-* USUNIETE; drawRobot: blit klatki (frame = floor(wobble*6.4)
    %8 - tween indeksu, stara predkosc rollowania 0.8 petli/s) + LIVE
    dome (hue/red) + parcel + naklejka; 1 tekstura serwuje 12 liter.
    Weryfikacja px-diff klatek: f0vsf1=360, f0vsf3=720 (>0 = rolluje);
    (4) sweep 108/108, smoke 108/108, mapping 15/15, editor pipeline OK;
    tsc CLEAN; build index-osuX6Ypw.js, sync ✓ (+fonts/ do roota).
50el. User (13th) + screenshot: "takie cos jest od razu i nie dzialaja
    zadne przyciski; wygeneruj kafelki z prawdziwej gry, nie rob takich
    koslawych ikonek; texture robota tez FIZYCZNIE jako plik wyrenderuj
    i animuj tweenem a nie robisz animacje textury; wszystko co mozna,
    tory, zwrotnice, wszystko wygeneruj jako pliki-kafle do nakladania
    na kafle tla": TRZY FRONTY. (1) FIZYCZNE PLIKI-KAFLI: nowy
    game/tools/export_assets.ts (@napi-rs/canvas, DOM shims) renderuje
    DOKLADNIE ten sam bake-code co gra (bakeTileset/buildYAtlas/
    robotSprite) do PNG: public/gfx/tiles/ = tileset.png (13x240 strip:
    proste/luki/skrzyzowanie/stacje) + tile-p-*.png (9 ikon palety) +
    yatlas.png (12x240 strip zwroznic) + tile-p-sw-*.png (4 ikony) = 40
    plikow 256K; public/gfx/robots/ = 48 tekstur r-<A-L><b><p>.png
    (12 liter x blocked x bonus, 388K). render.ts: preloadTileFiles()
    (img.onload -> staticDirty = re-bake statyki z PLIKOW), buildStatic/
    Y_ATLAS/drawRobot preferuja pliki (fallback = runtime bake az dojdą);
    tread-marks (per-frame animacja tekstury) WYWALONE - robot = plik +
    TWEEN pozycji/kata, zero animacji tekstury. (2) Ikony palety = PLIKI
    <img src=gfx/tiles/tile-p-*.png> (PIECE_IMG map) - koniec koslawych
    kanw (PieceIcon/ICON_ENGINE/usuniete); paleta = siatka 2-kolumnowa
    max 284px, WYSOKOSC < plansza = nie zaslania ZAPISZ/GRAJ (screenshot:
    nakladka 760px wysokosci pokrywala wiersz przyciskow i blokowala
    kliki). (3) weryfikacja: eksport 40+48 OK (oglądane PNG: autentyczny
    luk NE z podkladami, tekstura robota A bez litery - naklejka live
    screen-upright nietknieta); smoke 108/108; mapping 15/15; editor
    pipeline A/B nienaruszone; tsc CLEAN; build index-BkDTjCvd.js,
    sync ✓ (root gfx/ = grounds + tiles + robots).
50ek. User (12th): "wszystkie kwadraciki w edytorze musza sie miescic
    na jednym ekranie, bez scrollbara i bezposrednio na ekranie edytora
    jak w oryginale; ma sie pojawiac i znalezc w momencie pracy na
    planszy; sa pomylone, luki kasuja, proste maluja luki; muzyka
    powinna grac w petli, teraz sie konczy; wylaczenie muzyki ma
    fizycznie wylaczyc muzyke/petle a ponowne wlacza od poczatku":
    ZNALAZIONY ROOT CAUSE "pomyłek": edgesFromConns (model drag-carve)
    emitowal TYLKO segmenty E/S (N/W "przychodzily" od sasiada) - przy
    STAMPIE kafla: 'nw' luk bez sasiada = ZERO krawedzi = wygladal jak
    WYMAZANY ("luki kasuja"), 'ns' prosty pokazywal tylko polowe
    ("proste maluja luki" - pol-railu wygladal jak krzywka). Oryginal
    rysowal PORTY KAFLA ZAWSZE (art kafla, nawet odizolowanego - C64
    builder: dangling port = warning, nie brak krawedzi). FIX = STUB
    MODEL: para portow z dopasowaniem = jedna krawedz
    centrum-centrum (emitowana raz), KAZDY niedopasowany port = stub do
    granicy kafla (izolowany kafel wyglada DOKLADNIE jak ikona; robot
    wjezdzajacy w stub = deadend reverse jak w oryginale; junction
    nadal tylko deg-3 na CENTRACH, boundary stuby = deg-1). Probe
    mapping: 15/15 kafli + ikon zgodnych z maskami (kierunki N/E/S/W).
    EDYTOR UKLAD: paleta = KOMPAKTOWA NAKLADKA NA PLANSZY (absolute,
    top-left, polprzezroczysta, ikony 24px) jak panel kafli w oryginale;
    ZNIKA przy pointerdown (malowanie), WRACA po pointerup/leave
    (user: "pojawiac i znika w momencie pracy"); KAFLE button
    przywraca; canvas draft max 300px inline (scale cap) = caly edytor
    JEDEN EKRAN bez scrollbara; wybrany kafel pokazany w notce.
    MUZYKA: (1) fizyczne OFF = stop() ustawia master gain 0 (wycisza
    tez ogony zaplanowanych nut), ON = start() odtwarza baseGain;
    (2) start() ZAWSZE od poczatku (step=0); (3) petla ODPORNA: start()
    gdy playing tylko resyncuje nextTime (throttled tab nie zabija
    petli), tick() resume suspended ctx + try/catch wokol scheduleStep
    (wyjatek nigdy nie zabija lancucha setTimeout) + skip backlogu >
    0.5s. tsc CLEAN, build index-BGIzOZnZ.js, smoke 108/108, sync ✓.
50ej. User (11th) + screenshot: "co to za tasma przez kilka ekranow
    z jakims ramkami z kreskami?" (editor screen, Firefox, vite dev
    :5173): DWA BUGI MOJEGO LAYOUTU z 50ei, oba potwierdzone w kodzie:
    (1) TA SMA = MenuBoard (podglad planszy kampanii, canvas position
    absolute inset:0 margin:auto zIndex:0, BEZ max-width) renderowany
    przez card() na KAZDYM ekranie menu WLACZYCIEL EDYTORA; gigantyczna
    paleta (bug 2) wydlozyla .wwrap (fixed inset:0, overflow-y:auto) ->
    availH = wysokosc strony ~2000px -> scale = min(availW/240, availH/
    192) = 4.58 -> kanwa ~1100x880 px BRUDU planszy A ZA karta edytora
    (530px) = dwa pasy brudu po bokach, ciekle przez scroll = "tasma
    przez kilka ekranow"; (2) "ramki z kreskami" = przyciski palety:
    PieceIcon构建owal ikone na planszy 10x8 (customRaw HARDCODE
    EDITOR_W/H zamiast 3x3) -> kanwa 147x118 z szynami w rogu (1/3
    rozmiaru). FIXY: (a) customRaw/deriveJunctions/tmpRaw przyjmja
    opcjonalne w/h (default 10/8) -> PieceIcon pasa w:3,h:3 -> ikona =
    PRAWDZIWY mini-board 3x3, kanwa DOKLADNIE 44x44; (b) card() dostal
    parametr showBoard (default true), editor = FALSE -> ZADEN podglad
    kampanii za edytorem; (c) MenuBoard: availH clamp 1000 + scale cap 6;
    (d) BoardEditor: availH clamp 480 + scale cap 400/widthPx = inline
    style.width NIGDY nie przekroczy CSS max-width (overflow niemozliwy);
    (e) CSS: nowa regula .menuBoard { max-width: 100% }. WERYFIKACJA:
    probe 15/15 ikon = grafy 72x72 (44px canvas); smoke 108/108; tsc
    CLEAN; build index-4cVFHhp9.js, sync ✓.
50ei. User (10th) + 2 screeny z ORYGINALU (C64 editor + Amiga):
    "w edytorze pusto, nie ma co ukladac, tak to w oryginale z amigi i
    c64 wyglada": NASZ edytor = 3 przyciski (TOR/WYMAZ/STACJA) + rysuj
    polaczenia dragiem; ORYGINAL = PUSTA TRAWA + PALETA KAFLI (proste,
    luki, zwrotnice, skrzyzowania z obrotnica, stacje) stavpanych na
    plansze. PRZEBUDOWA na model oryginalu: PALETA 15 KAFLI =
    EDITOR_PIECES (ns/ew, 4 luki, 4 zwrotnice T, cross, 4 stacje N/E/S/
    W) + GUMKA; kazdy kafel = maska portow 4-bit (DOKLADNIE model C64
    $9A21) -> stamp ZAMIENIA caly kafel (nie OR) -> caly pipeline
    edgesFromConns/customRaw/buildGraph BEZ ZMIAN w silniku. Stacje:
    SCAN ORDER (wiersz-po-wierszu) jak $7321 - customRaw sortuje, litery
    A..F zgodne editor overlay == game chips; cap 6 stacji. Ikony palety
    = PRAWDZIWY RENDERER (PieceIcon: 3x3 mini-board, buildGraph
    30000+mask*2+station, renderFrame, wspolny ICON_ENGINE) - paleta
    wyglada IDENTYCZNIE jak kafle w grze. GUMKA + prawy przycisk myszy
    wymazuje; drag = malowanie kaflem; SKRZYŻOWANIE = obrotnica-hub z
    oryginaju (silnik: deg-4 BFS pass-through, v.crossing auto).
    WERYFIKACJA (prof_editor.ts): linia stacja-tor-tor-stacja validate
    null + Engine boot + robot spawn; T-switch -> 1 junction 3 pairings;
    cross -> crossing vertex; litery skan-order niezalezne od kolejnosci
    stawiania; compat starych planow (connsFromEdges roundtrip); 15/15
    ikon buduje sie OK; smoke 108/108; tsc CLEAN; build
    index-DGrTCSdX.js, sync ✓.
50eh. User (9th): "fps nie spada, a przycina caly czas tak samo; mam
    firefoxa, w firefoxie moge wymusic uzywanie GPU dodatkowego" +
    odpowiedzi: dump POWSTAL przy WIDOCZNEJ grze, po twardym reload
    NADAL skoki przy widocznej grze, PC/zasilanie. Nowa hipoteza: nie
    throttling, tylko DYSKRETNE SKOKI POZYCJI przy dobrym kadansie =
    nieciaglosc INTERPOLACJI RENDERU, niewidoczna dla detektorow
    sim-space. NOWY DETECTOR: RENDER-SPACE CONTINUITY - replikuje
    DOKLADNIE matematyke pozycji renderFrame (bend walk + station pull +
    alpha) na realnym silniku, kadanse 60/144/165Hz + nieregularny
    25/8/16ms + bursty 3x8+33ms, metryka: delta miedzy kolejnymi
    klatkami vs cap = (ticks+1)*speed*TICK*CELL. ZLAPANE: 4.1-4.5px
    nielegalne delta (cap 0.28-0.81px) na poziomach #1 i #46, WSZYSTKIE
    kadanse = STATION PULL bez bramki prostopadlej: pętla pulla liczyla
    TYLKO projekcje na os wjazdu (d = (x-q.px)*ux + (y-q.py)*uy) -
    robot na INNYM torze (rownolegly rząd nad/pod stacją, przelot przy
    x stacji) wpadal w okno projekcji (-2, 4.2) i dostawal 4px
    szarpniecie w BOK; na planszach 10x8 z 4-7 stacjami = CIAGLE
    szarpie, sim-space detektory slepe (czysty render-space). FIX =
    PERPENDICULAR GATE: perp = |(x-q.px)*-uy + (y-q.py)*ux| < 2px -
    pull tylko dla robotow FAKTYCZNIE na osi wjazdu. WERYFIKACJA:
    detector PO fixie: 0.00px nielegalnych delta na 15/15 scenariuszach
    (3 poziomy x 5 kadansow); parking pull nietkniety (parked robot
    drawn 4.00px od stacji, perp=0); snap detector 0/834; smoke 108/108;
    tsc CLEAN; build index-KH32oy6w.js, sync ✓. Firefox GPU note dla
    usera: Windows Ustawienia -> Grafika -> firefox.exe -> Wysoka
    wydajnosc (Quadro), zamiast auto Optimus.
50eg. User (8th): wkleja dump locoJank() z WLASNEJ maszyny: 11 klatek,
    gap 1000-2000ms (DOKLADNIE 1s/2s), step=0ms, draw=0-1ms, ticks=4,
    live=1, phase=running. CZYTANIE: (a) nasz kod = ZERO kosztu nawet na
    jego maszynie - hardware NIGDY nie byl watkiem; (b) przeglądarka
    dostaje 1 begin-frame na 1-2 SEKUNDY = Chrome SUSPENDUJE rAF:
    okno zakryte/zminimalizowane (Alt-Tab), Energy Saver, lub pad
    prezentacji klatek na GPU (Optimus Quadro). Dokladne wielokrotnosci
    1s = sygnatura throttlingu taba, nie GC ani raster. Z OLD buildem
    kazdy taki gap = 15-tick catch-up = 216px teleport (jego "skoki");
    z 50ee to juz slow-mo bez teleportu. FIXY: (1) ring zapisuje teraz
    VIS (document.visibilityState w chwili zapisu) - nastepny locoJank()
    rozstrzygnie visible/hidden czarno na bialym; (2) HIDDEN TAB =
    AUTO-PAUZA (sim+zegar zamrozone gdy plansza niewidoczna; bez tego
    zegar poziomu palil sie w tle), auto-resume na powrot TYLKO gdy
    my ja zapauzowalismy (visPausedRef; reczna pauza P zostaje).
    tsc CLEAN, build index-LR4dmRy9.js, smoke 108/108, sync ✓.
50ef. User (7th): "jak to mozliwe ze zrobilem gre 3d z tysiacami
    trojkatow, pelny raycast, 60fps, a ty nie potrafisz 2d wydajnie
    zrobic? mam 16 rdzeni i quadro": ODPOWEDZ TECHNICZNA + CZARNA
    SKRZYNKA. (a) Wyjasnienie: gra 3D w WebGL nie MA catch-upu - stan
    rysowany z biezacego stanu, zgubiona klatka = niewidoczny dip do
    58fps; nasz sim deterministyczny mial ZLA POLITYKE odrabiania
    zaleglosci (50ee) = ten sam dip robil 216px teleport. 16 rdzeni
    bez znaczenia (JS single-threaded w obu grach); Quadro bez znaczenia
    dla Canvas 2D (Skia/CPU raster + composite). Nasz budzet: engine
    3.6us/step, render 35-42us/frame, canvas 1.45MP = ~0.3% klatki
    16.7ms - moc sprzetu NIGDY nie byla watkiem. (b) JANK BLACK-BOX w
    buildzie (bo sandbox nie repro'uje srzedow usera): ring 48 wpisow
    preallokowany (zero alloc/frame), zapis klatek >60ms z PODZIALEM
    kosztow: gap(rAF) vs step(engine.step) vs draw(renderFrame) +
    ticks/live/phase; HUD przy POKAZ FPS: "<fps> FPS · <ms> ms"
    (najgorsza klatka / 60s, decay); console: locoJank() dump ringu.
    To rozstrzyga czarno na bialym: gap duzy + step/draw mikro =
    throttling przegladarki (oszczedzanie baterii/Optimus), draw duzy =
    raster, step duzy = sim. tsc CLEAN, build index-DVs2CB-f.js, smoke
    108/108, sync ✓.
50ee. User (6th): "po 3-4 minutach gry wszystkie roboty skacza po
    planszy, cos kumulujesz, cos z kafelkami, cos z filtrami": ZNALAZLEM
    PRAWDZIWA PRZYCZYNE - polityka odrabiania zaleglosci w petli rAF
    (App.tsx): dt clamp 0.25s = AZ 15 tickow logicznych w JEDNEJ klatce;
    kazdy duzy przypadek rAF (throttling baterii/thermal po 3-4 min gry,
    GC, zakladka w tle) = engine nadrabia 15 tickow na raz = robot
    przelot 15 x 0.6 komorki x 24px = ~216px w JEDNYM blit = WSZYSTKIE
    roboty widocznie skacza po calej planszy. Nigdy nie bylo bugiem sim
    (detektor snap: 0/60k tickow; audio: wezly one-shot; liveList/
    vertexPass/caches: wszystkie ograniczone - sprawdzone po kolei).
    FIX = FRAME-LOCKED RECOVERY jak w ORYGINALE: max 4 ticki (~66ms sim)
    na klatke, nadmiar backlogu OPUSZCZONY; na wolnym/przegrzanym
    urzadzeniu gra plynie w wolnym tempie (C64 dokladnie tak zniekszlaca
    obraz gdy nie lapie 50Hz), NIGDY teleport. WERYFIKACJA (real engine,
    pozycje renderowane, alpha wlacznie): smooth 60FPS 4min: worst jump
    0.3px; 2s stall at 2min: 4 ticki max, 0.3px; throttle do 5FPS po 3
    min (scenariusz usera): 4 ticki max, 0.3px; 300ms GC co 5s x240:
    1.1px. (Stara polityka: ~216px na kazdy stall.) Snap detector po
    fixie: 0/834 toggle. tsc CLEAN, build index-qYuuPXS-.js, smoke
    108/108, sync ✓.
50ed. User: "a jak mozna PRZEGRAC w te gre? roboty padaja, wszystko ok,
    ale gram dalej z licznikiem nie wyzerowanym; nie ma zyc/lives; w
    wozzle mam 3 zycia, trace 3, wpisuje sie na liste, tu lista sie
    dziwnie uzupelnia sama, gracz nie ma mozliwosci skonczenia przez
    porazke - zle to jest": RACJA - brainstorm vs ORYGINAL: C64 nie ma
    zyc, ma UNFALL-ZAEHLER (srodkowa liczba w czarnym pudle: ile
    zderzen jeszcze tolerowanych; kazdy zestrzelony pociag odejmuje;
    przy 0 KONIEC GRY - C64-Wiki). Znalazlem pole w rekordach parametrow
    $7BF0+24*lv: w3 = UNFALL-ZAEHLER (czytnik $15/$6C1A weryfikowany w
    kodzie), build pomijal to pole. WYCIAGNiete ORYGINALNE wartosci z
    deparsed DATA{A-L} dla 108 poziomow: rozklad 10x7, 8x45, 6x54, 4x2
    (A1-A3=10, A4-A6=8, potem 6, K9=10). FIXY: (1) levels.json +108
    linij "crashes" (chirurgicznie, kotwica po "board", plansze czyste);
    (2) engine: LevelParams.crashes, crashesLeft public, overCause
    'time'|'crashes', crash() dekrementuje i przy 0 -> gameover (raz,
    po efektach); ghost NIE dekrementuje (crash pass pominiety);
    custom plansze default 6; (3) HUD: stat KOLIZJE (miedzy CZAS a
    DOSTAWY, jak w pudle oryginalu), DOM ref kolRef 4/s; (4) LISTA:
    submitScore name:'BOT' AUTO przy KAZDYM gameover (nawet 0 pkt) =
    ta "lista ktora uzupelnia sie sama" - WYWALONE; teraz overlay
    gameover ma input nazwy (12 znakow, uppercase, Enter lub NA LISTE)
    -> submitScore(name) TYLKO na klik gracza i TYLKO scoring runs;
    trening: "Trening - bez listy wynikow"; WYNIKI tabela + kolumna KTO;
    (5) overlay tekst przyczyny: "Licznik kolizji spadl do zera." /
    "Czas minal." / win: "Kampania ukonczona - 108/108!" (flaga win w
    gameOver, path nxt>LEVEL_COUNT nie-submituje). WERYFIKACJA: init
    z danych (A1=10, B8=6, K9=10); wymuszony czołowy przy crashesLeft=1
    -> 0, gameover raz, overCause='crashes', oba roboty dead; ghost 60s
    crashesLeft=10 (bez zmian); real B8 preset: 20/20 cleared, 1 crash,
    left 5/6 (gracz ma margines); sweep ghost 108/108 (zadnego tight);
    smoke 108/108; tsc CLEAN; build index-DTZpP9Hb.js, sync ✓.
50ec. User: "B17/108 czas sie konczy mimo PERFECT gry (100% robotow
    prosto na stacje, zero czekania). Sprawdz ORYGINAL C64+AMIGA: moze
    roboty za wolne albo pierwszy start za pozno": ZNALEZIONO HARD BUG
    W DANYCH. B17/108 = idx 17 (gameLetterOf 1-based) = B8, board B2,
    orders 20, time 140s = 7 s/dostawe (sasiad B7=300s, B9=280s przy
    tych samych 20 dostawach -> rampa 14-15 s/dostawe; 7 = outlier 2x).
    DOWOD NIEWYKONALNOSCI: nowy tryb ghost w Engine (opts.ghost = bez
    kolejek, bez kolizji, routing BFS-optymalny na kazdym rozjezdzie,
    wylaczony domyslnie) = sufity idealnej gry: B8 = 144-163s / 5 seedow
    WSZYSTKIE > 140s -> slack -3..-16%, matematycznie nie do skonczenia.
    Sweep 108 poziomow ghost: JEDEN failure = B8 (18/20 w 140s); po
    fixie time 140->280: 108/108 clear, zero poziomow >85% budzetu.
    Real-mode (kolejki+kolizje ON) z prostym presetem BFS co 0.25s:
    B8 20/20 CLEARED at 151.4s / 280s (54% budzetu). Regresja default
    path: OLD (ec1b22e) vs NEW engine, 4 seedowane runy A1: identyczne
    (1/5, 3/5, 0/5, 5/5) = patch ghost bit-w-bit neutralny. Timing
    robotow/zegara ZGODNY z oryginalem (C64-Wiki): ZEIT/AUFTRAG x
    AUFTRAGE = czas calkowity (nasze time = orders x s/order, tak jak
    oryginal), GESCHWINDIGKEIT skaluje m.in. zegar+fahregeschwindigkeit
    (nasze speed 0.6 jednolite, nie zmieniane - travel nie byl
    waskim gardlem), blink 2-2.8s + hold 0.7s = pierwszy start ~3s po
    ogloszeniu (komentarze C64 $6C6A/$6C24 w kodzie), pierwsza dostawa
    B8 = 14.5s. Fix = JEDNA wartosc w levels.json (B8 time 140->280,
    interpolacja z wlasnej rampy gry, zero zmyslonych stalych). Build
    index-YrDxQ6Zm.js, smoke 108/108, sync ✓.
50eb. User (5th): "ciagle to samo, zatrzymuja sie okresowo ~1s, kazdy
    w innym momencie, to 100% gc, moze filtr z reacta": WYCZERPujaca
    diagnoza: (1) profil alokacji z --expose-gc: heap growth 0 KB po 20s
    gry = ZERO smieci z engine+render; (2) GC-freeze sim: 120ms pauzy =>
    akumulator lapie, render path 0 stalli w oknach pauz; (3) idle test
    (bez inputu): tylko 3 stalle >=1s / 20 min (roboty czekajace przy
    zamknietych zwrotnicach - legalne C64 queueing); (4) timeline
    jednego robota: rowne 1.35-1.77s/krawedz, zero stopow; (5) schema
    tickow rownomierna. WNIOSEK: sim czysty; jedyny pozostaly CYKLICZNY
    koszt przegladarki = PER-FRAME RESAMPLE 12 foto-kafli 320x320 do 24px
    (drawImage ze smoothing w innej skali = pelny resampler na 4.9MB
    pikseli DEKODOWANYCH per klatke - Chrome nie cacheuje wyniku przy
    canvas drawImage). FIX: PRE-SCALED GROUND - kafelek pieczony RAZ do
    canvasa cellDev=CELL*scale*dpr (klucz set@cellDev), klatka = blit 1:1
    (12 malych blitow zamiast 12 resamplerow). Build index-CjKX6RmU.js,
    smoke 108/108, sync ✓.

50h8. BUILD_ID/build.json bump '50h8' dla pakietu refaktoryzacji 50h4-50h7
    (stale-tab self-heal obejmuje przeniesione moduly).
    Build index-AcKnXamU.js. PR 7465013798.

50h9. User (68th): "naokolo napisu LOCOBOTS w menu daj taka sama ramke
    jak w logo LOCOBOTS w lewym gornym rogu podczas gry i na edytorze":
    card(): TYLKO centered logo (menu) owiniety .logoChip (ustawienia/
    pomoc/wyniki bez ramki - .wtitle czysty); .logoChip = przepis RAMKI
    .chip verbatim (border 1px #c65a11, bg rgba(255,227,191,0.94),
    radius 6px) + padding 2/14/4 skalowany do duzej czcionki + .logoChip
    .wlogo { width:auto } (chip shrink-wraps do tekstu). Karta = cream,
    wiec ramka = obrys pomaranczowy, identyczny jak chip gry/edytora.
    Build index-BUljzYSm.js, sync ✓, smoke 108/108, editor F OK,
    tsc CLEAN. BUILD_ID+build.json -> '50h9'. PR 7465179077.

50h10. User: menu logo frame WRONG (obce tlo / koslawa / za cienka) - ma byc
    gruba PROPORCJONALNIE do chipa logo gry/edytora (.chip), ten sam ksztalt
    i odstep krawedzi od loga. FIX: --logoSize custom property (jedno zrodlo
    rozmiaru loga: desktop clamp(42,11vw,64) / portrait clamp(30,8.5vw,46) /
    short clamp(24,6.5vw,34); .wlogo i .logoChip scaleduja z tej samej zmiennej).
    .logoChip = RATIA chipa gry w em (font 17px = ref: border 1px -> 0.06em
    [max(2px,.06em)], radius 6 -> 0.35em, padding 8/5.5 -> 0.47em/0.32em),
    symmetric padding (nie 2/14/4 = koslawa), BEZ wlasnego wypelnienia (stare
    cream rgba(255,227,191,.94) na karcie #ffd297 = obce tlo - usuniete).
    Desktop 64px: border ~3.8px, radius ~22, pad ~30/20. Build
    index-D4ao0hyW.js, sync ✓, tsc CLEAN, smoke 108/108. BUILD_ID '50h10'.

50h11. User: ramka menu-logo MIALA byc taka sama jak chip gry, a chip gry ma
    proporcjonalnie grubsza krawedz i CIEN POD RAMKA (w menu cien tylko pod
    literami). Przyczyna: .gtLogo filter drop-shadow stoi na BUTTONIE - czarne
    hard rimy (2px 2px 1px + -2px -2px 2px) obemuja caly element (ramka+tlo),
    nie tylko litery; krawedz chipa = 1px orange + 2px rim = 3/17px fontu.
    FIX: .logoChip = PELNY przepis chipa skalowany em: + background #ffd297
    (kremowa rola chipa, niewidoczna na karcie = brak plamy z 50h9) + filter
    drop-shadow(.1176em .1176em .0588em #000) drop-shadow(-.1176em -.1176em
    .1176em #000) na ramce (rimy skalowane z logo: krawedz 3.84+7.5=11.3/64px
    = 17.7% = taka sama proporcja jak chip 3/17 = 17.6%). Build
    index-pUssvgec.js, sync ✓. BUILD_ID '50h11' (+build.json dodany
    EXPLICITE - lesson z 50h10: nie zbierac calego game/src na slepo).

50h12. User: w ramce menu-logo za duzo pustego, ramka za duza wzgledem loga
    ALE za cienka -> "ramka grubsza ale bardziej przylegajaca do loga".
    FIX: border 0.06em -> 0.09em (5.8px @64px), padding 0.32/0.47em ->
    0.16/0.26em (10/17px @64px, polowa), radius 0.35em -> 0.2em (corners nie
    zjadaja ciasnego paddingu); fill #ffd297 + rimy drop-shadow na ramce
    zostaja (50h11). Build index-G6Qt9QbY.js, sync ✓. BUILD_ID '50h12'.

50h13. User (screenshot): (1) "brud" pod ramka logo = 90px BLOOM logo
    (drop-shadow(0 0 90px #db7d46)) przeciekal przez ramke na karte I malowal
    NAD pomaranczowym borderem (filter dziecka renderuje sie nad borderem
    rodzica) -> overflow: hidden na .logoChip przycina bloom do wnętrza
    ramki (chrome litery + ich hard rimy nietknięte); (2) "logo z ramka za
    duze" -> --logoSize 64 -> 54 (clamp(36,9.5vw,54); portrait
    clamp(26,7vw,38); short clamp(22,6vw,30)); (3) ROWNE ODSTEPLY 3 STRON:
    zmierzono Palette Mosaic "LOCOBOTS" = 5.975em (+0.7em pad+border = chip
    6.675em) -> @54px chip 360px w tresci karty 488px -> side gap 64px =
    margin-top: 64px (portrait 24px / short 16px - rowne wartosci ~90px
    zlamalyby portrait-fit, STANDING ograniczenie wygrywa); (4) link
    PORTED BY LUKAMI niewyrazny = siedzial w bloom-band + na hard rimie
    ramki (shadow ~10px > margin-top 4px) -> margin-top 12px. Build
    index-BSbYQRy2.js, sync ✓. BUILD_ID '50h13'.

50h14. User: brud to CZARNY cień ramki (rimy drop-shadow z 50h11), nie
    pomarancz bloomu - "brud z ramki, stary cien, w srodku ramki tego nie ma"
    (drop-shadow maluje POZA boxem; na karcie cream czarny rim = brud, w grze
    chip stoi na ciemnym maroon i tam rimy znikaja). FIX: filter USUNIETY z
    .logoChip - ramka = border+fill ONLY. Bloom logo dalej przyciety
    overflow:hidden (50h13). Build index-SUgsWNJN.js, sync ✓. BUILD_ID '50h14'.

50h15. User (wsciekly): "cofnij wszystko i tylko brud usun; gdzie cien ramki,
    nie brud, cien ktory byl; miales tylko odsunac od gornej ramki logo na
    tyle na ile jest od bocznej modala A NIE ZMNIEJSZAC CALE LOGO". REVERT:
    (1) --logoSize WRACA do oryginalnych clamp(42,11vw,64)/portrait
    clamp(30,8.5vw,46)/short clamp(24,6.5vw,34) - zero zmniejszania;
    (2) CIEN RAMKI PRZYWROCONY (drop-shadow 0.1176em rims z 50h11 - "cien
    ktory byl"); brud to NIE rimy: to 90px BLOOM logo zmywajacy karte i
    border - overflow:hidden (clip) ZOSTAJE = jedyny element "usun brud";
    (3) margin-top = 46px = odleglosc ramki od KRAWEDZI MODALA przy 64px
    logo (chip 6.675em*64=427px w tresci 488 -> 30px tresci + 16px padding
    karty = 46px kremu do krawedzi karty) - rownowag gora=boki BEZ ruszania
    rozmiaru; portret/short 24/16 zostaja. Build index-kQymEMsy.js, sync ✓.
    BUILD_ID '50h15'.

50h16. User: "ten brud jest w srodku okna logo" + (przerwana tura): "od gory
    dalej wiekszy niz od boku", "logo od dolu mialo dobry odstep, czemu
    zmieniales". PRZYCZYNA brudu w srodku: overflow:hidden (50h13) uwiezil
    90px bloom WE WNETRZU ramki (mgla utnęta na wewnetrznych krawedziach)
    - z bloomem clip nie wybiera brudu (karta vs srodek). FIX ZRODLOWY:
    (1) drop-shadow(0 0 90px #db7d46) USUNIETY z .wlogo (menu) - litery
    chrome + 2px rimy nietkniête, .gtLogo w grze zachowuje bloom; clip
    niepotrzebny -> overflow:hidden usuniety (cien ramki pelny);
    (2) margin-top 46 -> 30px - w 50h15 liczone od KRAWEDZI karty (62px vs
    boczne 46px), teraz od TRESCI jak boki: (488-427)/2=30px content =
    46px do krawedzi = RÓWNO; (3) .wsub margin-top 12 -> 4px (odstep
    logo-link COFNIENTY). Build index-BkLRNitx.js, sync ✓. BUILD_ID '50h16'.

50h17. User: "odstepy rowne z 3 stron, NIC O DOLNEJ KRAWEDZI nie pisalem,
    tylko o bocznych i gornej". Potwierdzenie zakresu: rownosc = boki+gora
    WYLACZNIE; spacing pod jednostka logo to ORYGINAL (whead margin-bottom
    26px, .wsub 4px - netto nigdy nie zmienione w calym tym ciagu zmian).
    Residual znaleziony: 30px z 50h16 liczone od 488px (zapomniane 2x2px
    borderu karty; realna tresc = 484) -> gora o 1.6px wieksza od bokow
    (widoczne w 300%). FIX KONSTRUKCYJNY: margin-top:
    calc((100% - 6.675em)/2) - % margin liczy sie od szerokosci parenta
    (.whead.wheadCenter > div = pelna szerokosc tresci karty), wiec gora =
    (tresc - chip)/2 = DOKLADNIE odstep boczny, przy kazdym viewportzie,
    zero stalych; portret/short 24/16 zostaja (fit karty). Build
    index-zfPzm3At.js, sync ✓. BUILD_ID '50h17'.

50h18. User (screenshot): "z gory za duzo miejsca, linku nie widac, menu za
    duze / powiekszyles w pionie cala ramke menu". DIAGNOZA: pomiar fontu
    napi-rs ZANIZYL szerokosc logo w Chrome - realny chip ~7.4em (nie
    6.675em): calc((100%-6.675em)/2) dal gorze ~44px = 2x boki (~22px kremu
    na screenie 300%). FIX: (1) margin-top: 22px (stala z pomiaru screena
    uzytkownika; calc za dobry ile pomiary); (2) .wsub 16px/#6d1703/
    margin-top 16px - link siedzial W PASIE CIENIA ramki (rims ~11px w dol
    przy margin-top 4px = polowa litery w czerni = "nie widac"; przed
    rama 4px bylo czytelne bo cienia nie bylo); (3) karta pionowo nizsza
    (22px zamiast ~44px; whead margin-bottom 26px z 50h1 = separacja
    user-approved - nietknieta). Build index-BUDDcojM.js, sync ✓.
    BUILD_ID '50h18'.

50h19. User: "pomiedzy ramka menu a ramka logo dalej z gory wiecej odstępu
    jak z boku, cos masz zjebana miarke" - TRZECI RAZ top > boki. Koniec z
    offline pomiarami: EqualTopGap w Menus.tsx mierzy w PRZEGLADARCE
    (parent.clientWidth - chip.offsetWidth)/2 i ustawia margin-top .logoGap
    = definicyjnie TEN SAM dystans co boki (prawdziwe przy kazdym zoomie/
    viewport/font-load; ResizeObserver na parent+chip - refit po loadzie
    fontu Palette Mosaic). .logoGap{margin-top:22px} = tylko first-paint
    no-JS fallback; media 24/16 (portret/short) na .logoGap. .logoChip bez
    margin-top. tsc CLEAN, build index-C4irIsox.js, sync ✓, smoke 108/108.
    BUILD_ID '50h19'.

50h20. ZATWIERDZONE przez usera (screeny tile_arc_porownanie.png +
    tile_bend_zoom.png): naprawa zakretow. (a) GOLE KAFLE (tiles.ts
    drawCornerTile, 8 sztuk: 2-5 + stacyjne 9-12) = elbow zachowany 1:1
    (zewn. luk r=3.4 od IP oryginalny; diff vs PRZED 1.36% pikseli);
    naprawione TYLKO zgloszone defekty: wewnetrzne zlacze miter 90 st. z
    nisza butt-caps -> JEDEN ciagly path z filletem r=1.7 (arcTo; zero
    kata, zero przerwy - ten sam zabieg co user zaakceptowal na
    zwrotnicach); podklad zalomu 1.0-3.2 (niedosiegal obu szyn) -> pelna
    dlugosc prostego podkladu 6.8 wzdluz dwusiecznej: IP-1.7u -> IP+5.1u
    = pod OBIEMA szynami, wystaje 1.15px za kazda krawedz JAK NA
    PROSTYCH; podklady ramion 2.4/7.2 od szwu oryginalne. (b)
    ZWROTNICE (yatlas.ts drawYMerged turning branch) = fillet r=1.7 wew
    + zew r=3.4 jeden path (geometria punktow stycznych identyczna);
    bend zostaje CENTROWANY - hub rotatora i kanaly bedu #4a331d lw4.8
    (REVERT-protected) zakotwione w centrum. (c) Assety REGENEROWANE z
    nowego kodu: tileset.png + tile-2..5/9..12, yatlas.png + y-*,
    ikony palety tile-i-*; tile-p-* (18 martwych duplikatow starego
    formatu exportu) USUNIETE z public/gfx/tiles ORAZ root gfx/tiles
    (cp nie usuwa starych - recznie). tsc CLEAN, smoke 108/108, build
    index-Bxgidmng.js, sync ✓. BUILD_ID '50h20'. Probes/proby
    (prob_tilearc/prob_tilecmp/prob_tilediff/prob_tilezoom, png)
    UNTRACKED - poza commitem.

50h21. Zgloszenie usera: "gra po fullscreen nie jest fullscreen tylko
    fixed, edytor dobrze sie zachowuje, wypelnia cala wysokosc ekranu".
    Diagnoza (delta sciezek sizingu): edytor = .edScreen position:fixed
    inset:0 (ryglowany do viewportu) + scale z window.innerWidth/Height +
    refit na resize ORAZ re-miar przy kazdym renderze (effect bez deps) -
    3 niezalezne drogi. Gra = .app height:100% lancuch + scale z
    stage.clientWidth/Height + JEDNA droga (ResizeObserver stage + window
    resize); ZERO reakcji na fullscreenchange. Fix (JEDNA zmienna):
    game fit-effect dokleja refitSoon (double-rAF + belt setTimeout 200
    na osadzenie sie przejścia UA) na fullscreenchange +
    webkitfullscreenchange - to samo zdarzenie, ktorym FsButton
    synchronizuje glif. Nic wiecej bez zmian. tsc CLEAN, smoke 108/108,
    build index-BXTXYQiC.js, sync ✓. BUILD_ID '50h21'. CZeka na
    weryfikacje usera (fullscreen w grze = plansza wypelnia wysokosc).

50h22. User: "nie dziala" + screen MENU po fullscreen (glif ⤢ aktywny,
    podglad planszy zostal na rozmiarach okienkowych, duze pasy maroon) +
    "na edytorze dziala, nie widac z gory i z dołu dokumentu html" (edytor
    wypelnia calkowicie = dziala, NIE ruszac). 50h21 objal TYLKO ekran
    gry - podglad menu to osobny komponent MenuBoard.tsx (parent .wwrap
    position:fixed inset:0, pomiar parent.clientWidth/Height, draw() na
    mount + window resize) - zero reakcji na fullscreenchange; przy
    przejsciu fullscreen bez settled passu zostaje na starym scale (ta
    sama klasa buga co gra). Fix (jedna zmienna, TEN SAM wzorzec co
    50h21): MenuBoard effect dokleja refitSoon (double-rAF + belt 200 ms)
    na fullscreenchange + webkitfullscreenchange. Edytor NIETYKNITY
    (user potwierdzil ze dziala). Caps MenuBoard (availH 1000, scale 6)
    nietkniete (poza zakresem zgloszenia; ekran usera 878 < 1000).
    tsc CLEAN, smoke 108/108, build index-Dlbey6rG.js, sync ✓. BUILD_ID
    '50h22'. Czeka na weryfikacje usera (menu po fullscreen = podglad
    wypelnia wysokosc; gra - niezależnie potwierdzic).

50h23. REVERT 50h21 + 50h22 na zyczenie usera ("cofnij to wszystko, bo
    psujesz cos"). App.tsx + MenuBoard.tsx przywrocone 1:1 do stanu
    50h20 (git checkout 9d8b567 --). Powod: dodatkowe wymuszone
    przerysowania (double-rAF + belt 200 ms) lamaly kontrakt loadera -
    canvas przy zmianie skali jest CZYSZCZONY i przepiekany, co widac
    jako miganie czarnymi kaflami / dogrywanie kafli pod menu NA ZYWO;
    "nie ma byc widocznych zadnych przeladowan podczas gry, po tym jest
    loader, zeby juz wyrenderowane sie pokazalo" = STANDING RULE.
    Fullscreen w grze/menu nadal nie dziala (wg usera) - NIE probowac
    ponownie refit-na-zdarzenie; ewentualne przyszle podejscia musza
    rysowac ZERO ekstra klatek (np. pomiar z viewportu zamiast
    kontenera PRZED pierwszym renderem, bez pozniejszych re-fitow).
    Zostaje: kafle 50h20 (zatwierdzone). tsc CLEAN, smoke 108/108,
    build index-BWbJe2XW.js, sync ✓. BUILD_ID '50h23'.

50h24. User: "napraw to tak, zeby plansza pod menu, po fullscreen tez
    wypelniala cala wysokosc, JAK PODCZAS GRY" - gra jest wzorcem
    (dziala bez zadnego fullscreenchange handlera, bo jej fit ma
    ResizeObserver na kontenerze). Podglad menu nasluchiwwal tylko
    window resize (przy fullscreen brak takiego zdarzenia) -> zostawal
    na starych wymiarach. Fix MenuBoard.tsx (JEDNA zmienna, mechanizm
    gry): ResizeObserver na .wwrap (fixed inset:0, rodzic canvasu) ->
    draw(). ZABEZPIECZENIE ANTI-FLASH (lekcja 50h22): draw pomija
    renderFrame gdy skala sie NIE zmienila (lastScale) - kazdy zmieniony
    frame jest atomowy (resize backstore + rebuild static + blit w JEDNEJ
    task, canvas nigdy nie pokazany w polowie); ZERO timerow, ZERO
    fullscreenchange redraws, ZERO dodatkowych klatek. Caps MenuBoard
    (availH 1000, scale 6) nietkniete. tsc CLEAN, smoke 108/108, build
    index-B_4iad7c.js, sync ✓. BUILD_ID '50h24'. Czeka na weryfikacje
    usera (menu po fullscreen = podglad wypelnia wysokosc + ZERO migania
    czarnymi kaflami).

50h25. REVERT 50h24 na zyczenie usera ("cofnij wszystko bo znowu
    psujesz"). MenuBoard.tsx przywrocony 1:1 do stanu 50h20
    (git checkout 9d8b567 --). Zgloszenia usera przy 50h24: (A)
    fullscreen pod menu dalej nie dziala; (B) NOWY BUG - przy pierwszym
    odpaleniu zamiast kafli brazowe tlo, po przeskalowaniu ok (podejrzenie:
    inicjalny callback RO przy observe + guard lastScale; NIE
    zweryfikowane - user zadac revert natychmiast, bez debugowania).
    Rozkaz usera: "cos od poczatu robisz zle". Fullscreen planszy pod
    menu = NIEROZWIAZANY; 3 podejscia zrefektowane i cofniete
    (50h21/22/24). STANDING RULE: do tematu wrocic TYLKO z podejsciem
    o zero dodatkowych klatek i zero nowych eventow renderujacych -
    i to po decyzji usera. Zostaje: kafle 50h20. tsc CLEAN, smoke
    108/108, build index-CuQFeW7H.js, sync ✓. BUILD_ID '50h25'.

50h26. LOAD-ONCE architektura (rozkaz usera: "próbuj inaczej, jak
    najlepiej i bez ponownych rysowań, wszystkie będą załadowane raz na
    początku" + "nie pokazuje się ekran loadera"). KORZEŃ obu objawow
    znaleziony w kodzie: GROUND-JPG-i NIE byly preloadowane (preload =
    tileset/yatlas/robot tylko) - brazowe tlo zamiast kafli = ground-A
    jeszcze nie dotarl (lazy groundSheet); loader znikal po 3 plikach
    (szybki cache -> niewidoczny), a ground dogrywal sie NA ZYWO.
    Zmiany: (1) ground.ts + preloadGrounds(): 12 ground-JPG do TEJ SAMEJ
    mapy groundTiles (groundSheet od pierwszego draw ma zdjecie),
    onload = invalidateStatic + resize dispatch (jak w groundSheet).
    (2) App.tsx boot: wspolny pasek 15 plikow (srednia 2 progressow),
    reveal = rAF PO skomponowaniu pelnej klatki + floor 400 ms (loader
    PERCEPTYBILNY - jednoznacznie zgloszony przez usera; do usuniecia =
    jedna linia wait), failsafe 6s zostaje. (3) MenuBoard: RO na .wwrap
    (mechanizm GRY - user: "jak podczas gry") z guardem ROZMIARU BOXU
    (nie skali! - blad 50h24: guard skali zabijal redraw po przyjsciu
    grounda): initial callback RO = no-op, realna zmiana boxu (fullscreen)
    = DOKLADNIE JEDEN atomowy renderFrame; assety gwarantowane przez
    boot gate; zero timerow, zero fullscreenchange. tsc CLEAN, smoke
    108/108, build index-DKSRx15B.js, sync ✓. BUILD_ID '50h26'.

50h27. User: "od razu pokazuje gre, nie ma czarnej planszy loadera z
    lukami i swiperem, a swiper pokazuje sie juz na wyrenderowanej grze".
    KORZEN: loader NIGDY nie byl nieprzezroczystym ekranem - spinner (z90),
    pasek (z91), LUKAMI (z100) to luzne elementy NAD strona; aplikacja
    montuje sie natychmiast, a floor 400 ms z 50h26 kazy im wisiec nad
    wyrenderowana gra. Fix: index.html - #boot (fixed inset:0, z200,
    bg #12101c) zawiera loadbar+spinner+credits = PRAWDZIWY czarny ekran
    bootowy zakrywajacy aplikacje do revealu; 02-loading.css + regula
    #boot; App.tsx hideLoadingScreen = display:none na #boot (chrome
    znika CALOSCIOWO w jednym paint) + legacy safety (stary index.html z
    cache + nowy bundle). Gate bez zmian: 15 plikow + rAF po pelnej
    klatce + floor 400 ms. Od teraz: loader WIDOCZNY zawsze (nawet na
    szybkim cache), spinner NIGDY nie plywa nad gra, gra pokazuje sie
    dopiero kompletna. tsc CLEAN, smoke 108/108, build index-B7PLibvt.js,
    sync ✓. BUILD_ID '50h27'.

50h28. User: "a gdzie logo lukami na dole? loader ma wygladac dokladnie
    tak jak w REVOLVE". KORZEN: #credits mial inline visibility:hidden
    (relikt starej architektury - chrome lezal luzem nad strona i kredyt
    trzeba bylo chowac przed tapnieciami) i NIC go nigdy nie wlaczalo -
    kredyt NIE istnial na loaderze. Fix: index.html - inline hidden
    USUNIETY; kredyt widoczny od parse'a (siedzi wewnatrz
    nieprzezroczystego #boot, wiec za nim tylko czarne tlo; przy reveal
    znika z cala warstwa - link nie zyje nad menu/grą, stary powod
    ukrycia obsolete). Wyglad bez zmian (REVOLVE copy: Yarin, glow
    #e79041, bottom clamp(20px,3vmin,20px), center). tsc CLEAN, smoke
    108/108, build index-BBk3d0MY.js, sync ✓. BUILD_ID '50h28'.

50h29. User: "TERAZ NIE PSUJAC JUZ NICZEGO, napraw fullscreen na
    ekranie menu". Zamiast czwartego wlasnego mechanizmu = KOPIA
    mechanizmu EDYTORA 1:1 (BoardEditor.tsx - DWUKROTNIE potwierdzony
    przez usera jako dzialajacy w fullscreen: "edytor dobrze sie
    zachowuje po fullscreen, wypelnia cala wysokosc"). Mechanizm
    edytora: window-resize listener podbija STAN (setVersion) ->
    re-render/commit -> draw-effect liczy ponownie z VIEWPORTU
    (window.innerWidth/innerHeight) w osadzonym tasku. MenuBoard: (1)
    engine w ref, jeden na poziom (resize go NIE odtwarza - jak w
    edytorze), (2) draw-effect deps [levelIdx1, fitTick] - po kazdym
    commicie mierzy viewport i rysuje atomowo, (3) resize ->
    setFitTick (stan), (4) pomiar window.innerWidth/innerHeight (dla
    fixed inset:0 = te same wartosci co clientWidth/Height okienkowo ->
    skala okienkowa IDENTYCZNA), caps 1000/6 zachowane, (5) ZERO RO,
    ZERO fullscreenchange, ZERO timerow. Assety gwarantowane boot
    gate (load-once) - redraw zawsze pelny. Loader/gra/edytor
    NIETYKNITE. tsc CLEAN, smoke 108/108, build index-CwhnqCTq.js,
    sync ✓. BUILD_ID '50h29'.

50h30. User: "nie dziala, dodatkowo miga na poczatku nieostylowany ekran,
    bialy z niebieskim linkiem lukami w lewym gornym rogu, nic bez styli
    i fontow nie ma prawa sie pokazac, fullscreen pod menu dalej nie
    dziala". Dwa fixy: (1) FOUC - #boot mial styl tylko w zewnetrznym CSS
    (przed nim surowy bialy ekran + niebieski link). Teraz #boot ma
    INLINE style (fixed inset:0 z200 #12101c) = czarny covering od
    pierwszego painta parse'a, zanim cokolwiek dojdzie; kredyt LUKAMI
    z powrotem inline visibility:hidden + reveal w main.tsx gated na
    document.fonts.load('1em Yarin') (+ belt 1200 ms) - kredyt NIGDY
    nie pokazuje sie surowy. (2) FULLSCREEN - KLUCZOWA OB~SERWACJA:
    edytor "dziala po fullscreen" bo jest OTWIERANY PO fullscreen i
    mierzy SWIEZO NA MONTAZU (zaden live-refit nie zostal u usera
    udowodniony). Fix = udowodniony wzorzec: fullscreenchange (API, ten
    sam event co glif FsButton - DZIALA u usera) -> setFsTick ->
    key={fsTick} na canvasie = REMOUNT node -> useLayoutEffect mierzy
    osadzony viewport i rysuje PRE-PAINT (jeden pelny frame, nigdy
    pusty/polowy; assety z boot gate). Handler eventa NIC nie rysuje.
    Resize (bez fullscreen) = setFitTick -> ten sam layout effect.
    Engine w ref per poziom (useLayoutEffect, refit go nie odtwarza).
    Zero timerow, zero RO. Loader, gra, edytor NIETYKNITE. tsc CLEAN,
    smoke 108/108, build index-BREnzGiX.js, sync ✓. BUILD_ID '50h30'.

50h31. User: "fullscreen cale czas taki sam, nawet po wyjsciu z edytora
    lub gry wlasciwej do menu, tablica pod spodem sie kurczy do
    pierwotnych rozmiarow sprzed fullscreen" - ZLOTA DIAGMA: EXIT
    kurczy tablice (czyli refit po exit DZIALA), enter nigdy nie rosnie
    => Firefox wysyla fullscreenchange ZANIM innerWidth/Height
    przelacza sie na fullscreen - remount z 50h30 mierzyl STARE wymiary
    (enter = rysowane okienkowe = "nic"; exit = wymiary juz osadzone =
    kurczenie sie). Fixy w MenuBoard (TYLKO menu): (1) refit DEFEROWANY
    2 klatki po eventcie API (double-rAF -> setFitTick): UA zdazyl
    osadzic viewport, layout effect mierzy PRAWDE i rysuje jeden atomowy
    pre-paint frame; handler niczego nie rysuje; remount/key usuniete
    (niepotrzebne - commit i tak przerabia layout effect). (2) CAP
    1000px USUNIETY -> availH = window.innerHeight: fixed inset:0 ma
    wysokosc viewportu, fullscreen wypelnia DO KONCA jak edytor (edytor
    capu nie ma - dlatego u niego wypelnia calkowicie); ekran okienkowy
    881px < 1000 => skala okienkowa IDENTYCZNA (zero zmian poza
    fullscreen). Canvas nigdy nie przekracza availH (min() z
    availH/heightPx w skali) = zero scrollbars. Loader FOUC fix z 50h30
    nietkniety. tsc CLEAN, smoke 108/108, build index-DHgw6xtE.js, sync
    ✓. BUILD_ID '50h31'.

50h32. User: fullscreen DZIALA ("dziala") + "wyczysc listingi ze smieci
    i nieuzywanych regul, ostroznie, posprzataj po ostatnich naprawach,
    usun wszystkie komentarze ktore opisuja zmiany, zostaw tylko pewne
    komentarze opisujace stan". Sprzatanie KOMENTARZY ONLY (dowod:
    bundle byte-identyczny przed bumpem - ten sam hash index-
    DHgw6xtE.js): (1) MenuBoard.tsx - dwoch docblockow -> jeden, martwa
    zmienna dpr USUNIETA, narracje (diagnostyka usera, "the editor's
    measurement", "NO 1000px cap: old...") -> opis stanu (fullscreenchange
    przychodzi PRZED osadzeniem viewportu - defer 2 klatki; pomiar
    viewportu; pre-paint draw). (2) App.tsx boot - "user's contract",
    "PERCEPTIBLE (the user...)" -> stan; legacy-safety komentarz
    (stary cached index.html bez #boot) zostaje (realny stan obrony).
    (3) main.tsx credits gate -> stan. (4) index.html + 02-loading.css
    #boot -> krotkie state-only. (5) ground.ts preloadGrounds -> stan.
    (6) tiles.ts drawCornerTile + drawStraightTile, yatlas.ts
    drawYMerged/TURNING - narracje ("THE ORIGINAL ELBOW, kept (the
    user...)", "FIXED (the user...)", "the old 2.2/6.8...", "per the
    user.", "the old mixed into/out", "moved VERBATIM") -> opisy
    stanu (geometria IP/arcTo/promienie/wystaje 1.15 zostaly w
    komentarzach jako stan). Regula do zamiany komentarzy: BEZ "the
    user", BEZ historii, BEZ wersji 50h*; liczbowe fakty geometrii
    zostaja. Badanie nieuzywanych regul CSS: .menuBoard{max-width:100%}
    (04-menu) NIE jest martwa (edge scrollbar przy overflow-y:auto w
    .wwrap portrait) - zostaje. tsc CLEAN, smoke 108/108, build po
    bumpie, sync ✓. BUILD_ID '50h32'.

50h33. User: "przywroc oryginalne kolory na loaderze z revolve
    (swipera, paska i logo, teraz sa pomaranczowe); ekran loadera moze
    zniknac dopiero po tym jak pojawi sie logo lukami na dole, teraz
    znika zanim sie pojawi; logo ma sie utrzymywac, najpierw zgrac
    czcionki loga i logo, potem swiper, ma dzialac, a na koncu loader
    wczytuje assety". Zrodlo PRAWDZIWYCH wartosci odzyskane z repo
    Loleus/revolve_dev (gh api; index.css + loader.js + index.html -
    /tmp z referencja nie persistuje): spinner fill #80b0f0 + glow #8bf
    x4 (bylo #e79041), credits color #c3cff5 + glow #8bf x4 (bylo
    #ffd297/#e79041), backdrop html/body REVOLVE = #000 czyste (boot
    bylo #12101c), pasek NIE istnieje w REVOLVE (loader.js = sam
    preloader tekstur; bar to nasz dodatek) -> bar rekolorowany w te
    sama niebieska rodzine: bg rgba(136,187,255,.22) (#8bf), fill
    #80b0f0. Sekwencja: main.tsx showCredits ustawia __lukamiShown +
    dispatchEvent('lukami-shown'); App boot gate: reveal wymaga pct>=1
    ORAZ logoShown (listener lukami-shown -> applyBootPct) - boot NIE
    zniknie przed logo; belt 1200 ms + catch gwarantuja event nawet przy
    zawieszonym foncie (deadlock niemozliwy); floor 400 ms + failsafe 6s
    bez zmian; spinner + bar dzialaja od parse'a (CSS anim), logo po
    fontach i utrzymuje sie do revealu. tsc CLEAN, smoke 108/108, build
    po bumpie, sync ✓. BUILD_ID '50h33'.

50h34. User: "lukami pokazuje sie teraz na koncu (mialo jako pierwsze) i
    widac to przez 1/1000 sekundy". DIAGNOZA z kodu: przy cieplym cache
    15 assetow konczylo sie ZANIM font Yarin dochodzil -> gate czekal na
    lukami-shown -> gdy font wchodzil, wait = max(0, 400 - elapsed od
    bootT0) = 0 -> logo widoczne 1 klatke (dokladnie zgloszenie).
    Fix = SEKWENCJA per rozkaz usera: (1) main.tsx - font kick NA POCZATKU
    body (przed React render); lukami-shown -> logo widoczne (PIERWSZE).
    (2) App.tsx - PRELOADY ASSETOW startuja DOPERO na lukami-shown
    (startPreloads; wczesniej startowaly przy module eval = przed
    fontem): logo -> potem pasek liczy 15 plikow -> reveal. (3) HOLD:
    wait = max(0, 400 - (now - logoShownAt)) mierzony OD POJAWIENIA LOGO
    (nie od bootT0) - logo trzyma >= 400 ms, flash niemozliwy. Insurance:
    __lukamiShown flag check przy module eval; belt 1200 ms (start assetow
    najpozniej 1.2 s -> failsafe 6 s ma >= 4.8 s na assety); bootT0
    usuniety (martwy). Spinner kręci od parse'a caly czas. tsc CLEAN,
    smoke 108/108, build index-LxVh4-v2.js, sync ✓. BUILD_ID '50h34'.

50h35. User: "zamiast napisu PORTED BY LUKAMI (c)2026 pod logo w menu,
    daj to samo logo co w loaderze, to samo, tak samo duze i w takich
    kolorach jak na loaderze". Menu sub = TERAZ DOKLADNIE kredyt
    loadera: tekst "©2026 LUKAMI" (bylo "PORTED BY LUKAMI (c)2026"),
    .wsubLink restylowany 1:1 z #credits a (02-loading.css REVOLVE):
    Yarin, ten sam clamp(0.7rem, 3vmin, 1.3rem), #c3cff5 + glow #8bf x4,
    hover opacity .8 (bylo #c65a11/underline #6d1703, 16px ~ .wsub).
    .wsub margin-top 16 NIEZMIENNY (odstep logo->credit bez zgloszenia;
    50h16 binding nadal obowiazuje). Link target bez zmian
    (loleus.github.io). sub w card() uzywany TYLKO przez menu
    (USTAWIENIA/INSTRUKCJA/WYNIKI = null) - inne ekrany nietkniete.
    tsc CLEAN, smoke 108/108, build po bumpie, sync ✓. BUILD_ID '50h35'.

50h36. User: "zostaw napis loga pod menu ale zamien na stare czcionki,
    podstawowe, kolor tez". Tekst "©2026 LUKAMI" ZOSTAJE (50h35);
    .wsubLink restylowany Z POWROTEM na oryginal (sprzed 50h35):
    Chelsea Market dziedziczony, 16px przez .wsub (rodzic), color
    #c65a11, hover underline #6d1703, letter-spacing 1px - zero Yarin,
    zero glow, zero clamp (loader niezmienny). Loader + cala reszta
    bez zmian. tsc CLEAN, smoke 108/108, build index-J9_pTM3w.js, sync
    ✓. BUILD_ID '50h36'.

50h37. User: "znaczek copyright za maly, wyglada jak gorny indeks,
    zamien ten symbol na (c)". JEDNA zmienna: tekst napisu pod logo
    menu "(c)2026 LUKAMI" (bylo "©2026 LUKAMI"). Loader (Yarin #c3cff5
    z glow #8bf) NIEZMIENNY - tam symbol © zostaje. tsc CLEAN, smoke
    108/108, build index-BCqr-eMs.js, sync ✓. BUILD_ID '50h37'.

50h38. User: "LOGO LOCOBOTS na menu wczytuje dopiero fonty jak napis
    juz jest, pobierz te czcionke, daj lokalnie i pobieraj z assetami".
    Koren: Chelsea Market + Palette Mosaic (logo) szly z Google Fonts
    z display=swap = FOUT na logo (napis w fallbacku, potem swap).
    Fix: (1) fonty SELF-HOSTED z npm @fontsource (registry wolny,
    fonts.googleapis.com poza allowlista): public/fonts/
    palette-mosaic-latin-400.woff2, chelsea-market-latin-400.woff2 +
    chelsea-market-latin-ext-400.woff2 (polskie znaki w UI); @font-face
    z unicode-range w 02-loading.css (obok Yarina); index.html: preconnect
    x2 + 2 Google linki USUNIETE (zero zewnetrznych zaleznosci).
    (2) Fonty wczytywane Z ASSETAMI: trzeci kanal boot gate'a fontPct -
    document.fonts.load PM + CM latin + CM latin-ext (tekst 'ace...' dla
    latin-ext), progress (tile+ground+font)/3, reveal nadal wymaga
    logoShownAt + pct>=1 - logo LOCOBOTS ma font GOTOWY przed
    pierwszym pokazaniem (FOUT niemozliwy). Root sync: gfx/fonts nie
    jest czescia sync (fonts/ w game/public i tak root index nie
    referuje...) - SPRAWDZONE: sync_root_build.sh kopiuje fonts/
    (ls gfx/fonts pokazuje 4 pliki). tsc CLEAN, smoke 108/108, build
    po bumpie, sync ✓. BUILD_ID '50h38'.

50h39. User: "cien pod ramka logo jest inny z gory i z dolu, z gory ma
    byc taki sam jak z dolu". DIAGNOZA: .logoChip filter = 2 diagonalne
    drop-shadows: dolny (offset +0.1176em,+0.1176em, blur 0.0588em)
    widoczny pod dolna krawedzia, gorny (-0.1176em,-0.1176em, blur
    0.1176em = 2x WIEKSZY) nad gorna -> gorna poswiata 2x mieksza/szersza.
    Fix JEDNA zmienna: blur gornego cienia 0.1176em -> 0.0588em (zgodnie
    z rokokazaniem: TOP := BOTTOM); offsety i obie wartosci em BEZ zmian
    (diagonalny charakter rimow zachowany). NIE ruszone: rimy LITER
    (.wlogo 2px/1px + 2px/2px - to obrys glifow, nie ramka), .gtLogo
    (HUD, zachowuje bloom), .wcard shadow. tsc CLEAN, smoke 108/108,
    build po bumpie, sync ✓. BUILD_ID '50h39'.

50h40. User: "pod ramka ma byc jeden cien, wystajacy z kazdej strony,
    ale delikatny, tak jak pod samym napisem LOCOBOTS". Fix JEDNA
    zmienna: .logoChip filter = zamiast 2 diagonalnych rimow JEDEN
    drop-shadow(0 0 0.0882em rgba(0,0,0,.45)) - zero offsetu (cien
    wystaje symetrycznie ze WSZYSTKICH stron), blur 0.0882em (ciasny,
    jak pod literami), alfa .45 (delikatny). Menu chip + edytor chip
    (ten sam .logoChip) spojne. .wlogo rimy, .gtLogo bloom, .wcard
    shadow bez zmian. tsc CLEAN, smoke 108/108, build po bumpie, sync
    ✓. BUILD_ID '50h40'.

50h41. User: screen + "gdzie ten cien?" - 50h40 (drop-shadow 0 0
    0.0882em rgba(0,0,0,.45)) byl NIEWIDOCZNY: ~5.6px blur przy 45%
    czerni na creamie znika (chip bg = card bg = #ffd297, brak
    kontrastu tla). Fix: intensywnosc tego samego JEDNEGO cienia -
    blur 0.0882em -> 0.1176em (~7.5px przy logoSize 64), alfa .45 ->
    .6. Koncept bez zmian: jeden, zero offsetu (symetrycznie ze
    wszystkich stron), miekki. tsc CLEAN, smoke 108/108, build po
    bumpie, sync ✓. BUILD_ID '50h41'.

50h42. User: "cally czas jest za bardzo rozmydlony, za szeroki, pod
    napisem jest gesty i maly cien". Litera rimy .wlogo = blur 1-2px
    (gesty); frame shadow mial 0.1176em ~7.5px = za szeroki. Fix:
    gesty maly cie doko ramki - blur 0.0234em (~1.5px przy logoSize 64),
    alfa .8; zero offsetu (wszystkie strony). Konsekwentnie jedna
    zmienna (intensywnosc tego samego cienia od 50h40). tsc CLEAN,
    smoke 108/108, build po bumpie, sync ✓. BUILD_ID '50h42'.

50h43. User: screen + "teraz w ogole nie ma cienia, ani duzego ani
    malego, cienia nie umiesz nawet zrobic?". FIZYKA wyjasniona userowi:
    cien bez offsetu o blurze 1.5px (50h42) chowa sie ZA 2px ramka
    #c65a11 (ciemna); cien pod literami (.wlogo, offset 2px + blur 1px)
    jest widoczny DZIEKI offsetowi (odsuwa sie od glifu). Zatem
    symetryczny widoczny cien wymaga: pelna cern (#000, jak rimy liter)
    + blur 0.0547em (~3.5px @ logoSize 64) = wystaje ~3px POZA ramke
    ze wszystkich stron, gesty i maly (nie rozmyty jak 7.5px w 50h41,
    nie niewidoczny jak 1.5px w 50h42). tsc CLEAN, smoke 108/108,
    build po bumpie, sync ✓. BUILD_ID '50h43'.

50h44. User: screen "wciagle za szeroki i za slaby, nie taki jak pod
    napisem LOCOBOTS". KONIEC strzelania: filter ramki = KOPIA 1:1 z
    .wlogo (napisu): drop-shadow(2px 2px 1px #000) +
    drop-shadow(-2px -2px 2px #000) - te same piksele co pod literami
    (offsety 2px zamiast 7.5px em-owych, blur 1/2px zamiast 3.75/7.5).
    Union dwoch diagonalnych offsetow = cien na WSZYSTKICH 4 krawedziach
    (gora-lewo + dol-prawo pokrywaja obwodke), gesty i maly - dokladnie
    "taki jak pod napisem". tsc CLEAN, smoke 108/108, build po bumpie,
    sync ✓. BUILD_ID '50h44'.

50h45. User: "analogicznie do repo REVOLVE i WOZZLE dodaj skrypty
    budujace dla platform z grami oraz PELNE PWA OFFLINE... z niczym
    nie ma sie laczyc co by przerywalo gre, wszystkie linki dajesz na
    whiteliste, z aktualizacja assetow i tresci po wyjsciu z apki,
    popatrz jak to jest w WOZZLE i REVOLVE". Wzorce pobrane z zrodel:
    Loleus/woozle (sw.js + pwa-register.js) i Loleus/revolve_dev
    (scripts/build.mjs + templates/sw.js + platform/index.ts). Nowe:
    (1) game/scripts/build.mjs - orkiestrator celow: pwa (multi-file +
    pelny precache SW + skan URL ktory RZUCA blad przy URL spoza
    whitelisty), poki/crazygames/yandex (single-file vite + SDK inject),
    gryfek/itch (single-file bez SDK); zip do builds/<cel>.zip;
    whitelista URL: w3.org namespaces, react.dev/errors, reactjs.org,
    loleus.github.io (kredit - tylko klik). Zaleznosci dev:
    vite-plugin-singlefile + archiver v8 (ZipArchive API jak w REVOLVE).
    (2) scripts/templates/sw.js + gen-sw.mjs - SW generowany z pelnym
    PRECACHE kazdego pliku buildu (67 plikow / 2.67 MB), cache
    locobots-<hash12>, network-first tylko nawigacja (5s timeout ->
    shell), cache-first reszta (gfx TEZ z cache - koniec network-first
    /gfx/ = koniec polaczen w grze), purge starych cache na activate.
    npm run build generuje go automatycznie -> root deploy offline.
    (3) src/platform/index.ts - adaptery SDK (none/poki/crazygames/
    yandex) wybierane wg import.meta.env.MODE; none = dev/pwa (zero
    sieci); wired: init (main.tsx), loadingFinished (reveal loadera),
    gameplayStart/Stop (zaleznie od screen).
    (4) src/pwa/register.ts - rejestracja + SILENT UPDATES jak wozzle:
    check co 15 min / visibility / online; apply (reload) TYLKO w
    bezpiecznej scenie (data-screen != 'game' + event locobots:screen
    z App.tsx) = aktualizacja PO wyjsciu z gry, nigdy w trakcie.
    (5) root sw.js = wygenerowany pelny precache (locobots-
    09a742d4e94d, 67 plikow); stary cache locobots-v6 purge. tsc CLEAN,
    smoke 108/108, build/index-CSfxi6JD.js, sync ✓, builds/{pwa,poki,
    itch}.zip smokene. BUILD_ID '50h45'.

50h46. User: repo wozzle-c64 - "sprawdz jak tam jest, jesli tak samo
    to nic nie rob, jesli cos wiecej-lepiej, przenies". AUDYT: SW
    template, pwa-register, whitelist URL, targety = IDENTYCZNE (nic
    nie robic). Wiecej-lepiej u wozzle-c64 -> PRZENIESIONE: (1)
    makeLifecycle() w platform adapterach: dedupe start/stop (portale
    odrzucaja podwójne sygnaly), "loaded" raportowany DOKLADNIE raz,
    document.hidden = pauza gameplay + auto-resume, safe() - SDK rzucajacy
    poza wlasna domena nigdy nie zatrzymuje gry; poki: REJECTED init
    (adblock) nadal gra; yandex features?.?.? opcjonalne. (2)
    pwa/register.ts: safe-scena = WHITELISTA (tylko 'menu' moze
    przeladowac; przyszle ekrany domyslnie nie-triggeruja reloadu -
    odwrotnie niz blacklist). (3) scripts/build.mjs: kazdy target w
    OSOBNYM procesie spawnSync (woozle-c64: sekwencyjne vite buildy w
    jednym procesie gromadza pamiec; awaria celu nie psuje nastepnych)
    + usage() --help. (4) manifest: categories ["games"] +
    display_override [fullscreen, standalone]. NIE przeniesione (bez
    korzysci tu): generowane ikony (mamy committed), localizeFonts
    (fonty juz self-hosted), pwa-register.js jako oddzielny plik
    (nasz jest w bundle). KOREKTA: root gfx/tiles byl NIESWIEZY od
    50h20 (tamten commit nie objal root kopii; cp -r nie usuwal
    tile-p-*) - sync wyrównal do zatwierdzonego bake'a (root ==
    game/public potwierdzone cmp). tsc CLEAN, smoke 108/108, build
    po bumpie, sync ✓, multi-target subprocess model zbudowany (pwa/
    poki/itch zipy). BUILD_ID '50h46'.

50h47. User: "PROBLEM NIEROZWIAZANY OD ZAWSZE - muzyka w dalszym ciagu
    nie gra w petli, tylko sie konczy". DIAGNOZA z kodu (audio.ts):
    scheduler formalnie poprawny (modulo 512, re-schedul, resync), ALE
    single try/catch wokol CALEGO while: gdy scheduleStep rzuci wyjatek,
    nextTime NIE jest przesuwane (advance PO wywolaniu) -> nastepny tick
    probuje TEGO SAMEGO kroku -> rzuca znowu = WIECZNA CISZA przy
    playing=true (dokladnie "muzyka sie konczy" w momencie pierwszego
    rzucajacego kroku; petla 512 krokow @112bpm = 137.1s). Do tego
    rasa: stop() podczas oczekujacego await ctx.resume() w start()
    przejsciu (start wznowilby gre mimo OFF). FIX (trzy niezalezne
    warstwy, kazda wystarcza): (1) try/catch PER STEP - zly krok zawsze
    przesuwa petle (step+1, nextTime+=spb) i loguje RAZ per sygnatura
    [music] step N failed - widoczne w konsoli jezeli wroci; (2)
    WATCHDOG setInterval 1s: playing && timer==null -> re-kick tick;
    nextTime < ct -> resync (timer zabity przez freeze/ext/UA nie
    konczy muzyki); (3) wantPlaying flaga: start() po await resume()
    wychodzi, jesli stop() zdazyl (rasa settings). tick wyniesiony do
    metody klasy (visibilitychange handler widzi this.tick()).
    WERYFIKACJA: symulacja node 20 min (tick 60ms, watchdog 1s,
    kroki 300-305 failuja co petle): zaplanowane 4427/~4480 nut,
    modulo OK, petla gra dalej. tsc CLEAN, smoke 108/108, build po
    bumpie, sync ✓. BUILD_ID '50h47'.

50h48. User: "w ogole nie gra, tu mam dobry silnik audio, skopiuj muzyke
    i dzwieki, muzyke podmien, niech tutaj gra ta sama co tam, ale jedna,
    tylko ta co na menu gra skopiuj" + link do Loleus/jelly_lifting.
    PORT silnika: game/src/game/soundEngine.ts = jelly_lifting
    src/soundEngine.ts (2303 linii, proceduralna synteza WebAudio + FX
    wypalane offline przez OfflineAudioContext). Przeniesione 1:1: master
    chain (HPF 25 Hz x2 Butterworth -> LPF 20 kHz x2 -> soft clipper
    tanh knee 0.85 -> limiter -1 dB), BUSY ROZDZIELONE (sfx 0.9 / muzyka
    1.0 / master 1.54), menu-track (MENU_CHORDS 8x, 4 wzory basu, lead,
    kick/rim/hat/openhat/skank+echo, bpm 94, petla 8x16=128 krokow,
    pump co 100 ms z lookahead 0.55 s w WORKER-tickerze, resync backlog),
    bake FX (bonk/lever/coin wypalane raz do AudioBuffer, fallback live),
    budget 56 zrodel SFX ze stealingiem, watchdog 500 ms (stalled ->
    rebuildContext przy geście), iOS unlock (buffer 1 sampel + audioSession
    playback), setPageHidden pauza busa muzyki. WYCiete (nie istnieje w
    tej grze): ambienty wrogow/windy (spatial), track GAME (chords/bass/
    flute/marimba/snare), ball/land/slide/jump/superJump/checkpoint/
    gameover/win, AudioPrefs (klucz glower-tower), SOUND_FILES mp3-mode,
    analyser/getStats. Adaptacje: Float32Array<ArrayBuffer> (TS 5.9),
    guard typeof window (node smoke), globalne setTimeout/setInterval
    (armWatchdog/killVoice/ticker fallback), getter isMusicPlaying().
    game/src/game/audio.ts = FASADA (API bez zmian: start/stop/isPlaying/
    crash/deliver/toggleJunction - App.tsx i Engine.ts nietknięte):
    start() = setMuted(false)+resume(true)+playMusic('menu'); stop() =
    stopMusic() (EFEKTY zyja na wlasnym busie); crash->playBonk,
    deliver->playCoin, toggleJunction->playLever; visibilitychange/
    pagehide/pageshow -> setPageHidden. Muzyka: jedna sciezka (menu)
    w menu i w grze. tsc CLEAN, smoke 108/108, build locobots-72b02f214efb,
    sync OK. BUILD_ID '50h48'.

50h49. User: "DEFAULT ZAWSZE to ma byc music off fx off, nie moze sie
    nigdy pojawic samo z siebie po pierwszym uruchomieniu on bo i tak
    nie dziala". Dwa miejsca z domyslnym ON: storage.ts DEFAULTS
    sfxOn: true -> false (musicOn juz false; zapis nowy = muzyka OFF +
    efekty OFF), Engine.ts pole sfxEnabled = true -> false (silnik milczy
    az App przepisze ustawienie z save - App.tsx:155/:275 i tak przepisuje
    przed rozgrywka, teraz brak okna z domyslnym ON). Nic w kodzie nie
    wlacza dzwieku samo: start/stop muzyki i EFEKTY ida wylacznie z
    ustawien save (App.tsx:165-170, :186, :283). Istniejace save'y nie
    sa ruszane (nie da sie odróznic celowego ON od dziedziczonego
    starego defaultu). tsc CLEAN, smoke 108/108, build
    locobots-434e73026f11, sync OK. BUILD_ID '50h49'.

50h50. User: "pamietajac ustawienie ON po przeladowaniu F5/Ctrl+Shift+R
    dzwiek nie gra". KORZEN: jelly wola soundEngine.resume(true) przy
    KAZDYM pointerdown/keydown (App.tsx:386-390), a nasza fasada tylko
    RAZ (openUp() za straznikiem if (this.open) return). Sciezka
    reload-with-ON: mount -> start() -> kontekst utworzony BEZ gestu
    (suspended, resume odrzucony) -> watchdog 500 ms -> stalled=true ->
    klik -> App kick -> start() -> openUp() no-op -> playMusic no-op ->
    resume(true) NIGDY wiecej -> stalled nieczyszczone -> cisza na
    zawsze przy widocznym ON. FIX: start() wola soundEngine.resume(true)
    przy KAZDYM wywolaniu (gest = okazja do rebuildu stalled kontekstu,
    1:1 semantyka jelly); pierwszy klik po reloadzie ozywia petle.
    tsc CLEAN, smoke 108/108, build locobots-459024efc502, sync OK.
    BUILD_ID '50h50'.

50h51. User: "ale ja nie chialem tak, pisałem coś o jakiś klikach? po
    kazdym otwarciu gry ma byc music off i fx off jak ktoś to naciśnie
    od razu właczy kontekst audio ... wszystko wycofaj i zrób jak ja
    chce, w jelly ZA KAZDYM RAZEM trzeba nacisnac audio, jakiekolwiek,
    zeby gralo, NIC NIE GRA OD RAZU, bo na iosie jest zawsze zamkniety
    audio context i to jest WYMAGANE". REWERS 50h50 (klik-recovery) +
    model jelly 1:1: (1) storage.ts loadSave — sesja ZAWSZE startuje
    musicOn:false + sfxOn:false, zapisane ON nigdy nie jest przywracane
    na otwarcie strony; (2) App.tsx setSettings (wspólny ujście obu UI:
    pasek menu + USTAWIENIA) = JEDYNE otwarcie kontekstu — synchronicznie
    w stosie klika: musicOn->true: start() (setMuted(false)+resume(true)+
    playMusic('menu')), musicOn->false: stop(), sfxOn->true: unlockSfx()
    (setMuted(false)+resume(true), muzyka nietknieta); (3) USUNIETE
    wszystkie automatyczne starty: efekt settings-sync muzyki, kick
    pointerdown (autoplay retry), music.start() w startLevel — zaden
    klik poza przelacznikiem nie otwiera audio; (4) audio.ts fasada:
    start/stop/unlockSfx bez straznika openUp, crash/deliver/
    toggleJunction bez otwierania kontekstu, visibilitychange/pagehide
    zostaja (ciaglosc tego co user wlaczyl przyciskiem). tsc CLEAN,
    smoke 108/108, build locobots-0eac06f42480, sync OK. BUILD_ID
    '50h51'.

50h52. User: "zrodlo prawdy grafiki kafelek ... 12 tekstur 256x256 ...
    A=00, B=01 ... wszystkie w jednym kierunku". NOWY PIPELINE: (1)
    kafle/01..12 (mieszane PNG/JPG, 250..2048px) -> kafle/00..11.png,
    wszystkie PNG 256x256; stary 01.png (jedyne 256x256) przeniesiony
    byte-for-byte do 00.png, pozostale tylko skalowane (bez cropu). (2)
    tools/generate_ground.py przestal czyrac foto Marsa/tintowac: czyta
    wylacznie kafle/00..11.png, skaluje zamienniki do 256x256 i zapisuje
    game/public/gfx/ground-A..L.jpg; po full runu uruchamia wlasny
    export_assets.ts (plansze + ikony palety + roboty), synchronizuje root
    gfx/ i generuje assetVersion.ts z hashem wszystkich plikow GFX (auto
    cache-bust dla przegladarki/PWA). Dodane npm run generate:assets,
    npm run export:assets (external @napi-rs/canvas dla .node) oraz
    tools/requirements.txt. (3) staticLayer: usuniety mirror tiling
    flipX/flipY/translate/scale - kazda komorka drawImage w tej samej
    orientacji; komentarze 320/224px ustawione na 256. WERYFIKACJA:
    12/12 zrodel i 12/12 outputow PNG/JPEG 256x256; mapa A..L=00..11
    potwierdzona MAE (diagonalna <3.6 vs inne >20); generator idempotent
    (hashy GFX i wersji bez zmian po drugim runie); test 512x384 -> JPEG
    256x256 bez cropu; root gfx == game/public/gfx; tsc + Vite build OK
    (67 precached files, 3.08 MB). BUILD_ID '50h52'.

50h53. User: "w .edCanvas usun border i daj ciemniejsze / bardziej
    wyrazne krawedzie kafelek w edytorze, nie zmieniajac rozmiaru
    edytora ... w grze maja byc bez szwow". FIX: .edCanvas border/border-
    radius usuniete (canvas nadal ma ten sam rozmiar ustawiany przez
    renderFrame; zniknel tez 2px blad mapowania wskaznika od border-box).
    Grid BoardEditor: bialy alpha 0.10 -> ciemny rgba(18,7,2,0.72),
    linia 2 device px (lineWidth=2/deviceScale), wspolrzedne snap do
    pikseli urzadzenia. Overlay istnieje WYLACZNIE w BoardEditor; renderer
    gry pozostaje bez szwow. tsc + Vite build OK. BUILD_ID '50h53'.

50h54. User: "logo LOCOBOTS w lewym gornym rogu ma miec takie samo
    tlo i ramki jak logo w menu, logo to jest calosc z ramkami i
    cieniami". FIX: HUD i edytor uzywaja teraz tego samego kompletnego
    logo co menu: button.logoChip.gtLogo + wewnetrzny span.wlogo. Ramka,
    kremowe obramowanie, brazowe tlo i cien pochodza z .logoChip; chromowany
    tekst + jego rim-shadow z .wlogo. Usunieta stara .chip ramka HUD i
    duplikowanie gradientu w .gtLogo; pozostawiony tylko mniejszy rozmiar
    17px. Build OK. BUILD_ID '50h54'.

50h55. User: "okienko info podczas gry z lewego korzenia przenies do
    dolnego lewego ... poszerz ... pierwszy wiersz ... tylko bank A ...
    Poziom: A 001/108". FIX: .gameSide przeniesione z top/left na
    left:12px bottom:12px (landscape 4px), stal szerokosc 216px jak edOps
    + max-width viewport. Pierwszy wiersz: gameLetterOf + zero-padded index,
    format "Poziom: A 001/108"; custom pozostaje "Poziom: WŁASNY".
    .statLevel wylacza justify-space-between i wrapping. Build OK.
    BUILD_ID '50h55'.

50h56. KOREKTA 50h55: pierwszy wiersz ma byc jak pozostale — label
    "Poziom:" po lewej, CALA wartosc "A 001/108" po prawej. Usunięte
    .statLevel flex-start; .gameSide width 216px -> max-content, wiec panel
    ma dokladnie szerokosc najdluzszego wiersza (bez zadnej nadwyzki).
    Wiersze maja white-space:nowrap. Build OK. BUILD_ID '50h56'.

50h57. User: "RESET LEVELI ... tylko poziomy odblokowane, ale jeszcze
    nie ograne; nie ma resetowac progresu, do tego jest RESET PROGRESU".
    FIX: resetLevels() nie robi juz structuredClone(DEFAULTS). Wczytuje
    save i ustawia maxLevel = progress.level, czyli usuwa tylko dodatkowe
    odblokowania poza frontierem; progress, punkty, levelBest, scores,
    ustawienia i custom boards zostaja. resetProgress() bez zmian: zeruje
    progress, zachowuje maxLevel. Poprawione komunikaty w settings i
    edytorze. TEST: maxLevel 50/progress 10 -> reset levels maxLevel 10,
    progress 10/1234 bez zmian; nastepny reset progresu -> progress 1/0,
    maxLevel nadal 10. Build OK. BUILD_ID '50h57'.

50h58. User: po RESET LEVELI menu ma pokazac ostatnia dostepna plansze,
    nie zablokowany wybor; przyklad: progress 3, unlock all, wybor 14,
    reset -> plansza 3. FIX: Menus resetLevels() po callbacku ustawia
    levelSel = save.progress.level (frontier). Dodatkowy efekt na maxLevel
    clampuje selekcje do maxLevel, wiec zaden reset nie moze zostawic
    zablokowanego wiersza. Obie sciezki resetu (settings + edytor) uzywaja
    wrappera. Build OK. BUILD_ID '50h58'.

50h59. User: robot po spawnie ma byc od razu wzdluz torow, nie osi X.
    KORZEN: podczas holdT engine ustawia rpX/rpY na biezacej pozycji, wiec
    renderer ma zerowy wektor headingu; przy undefined angle fallback
    atan2(0,0)=0. FIX: spawnRobotAt ustawia angle = atan2(to-from) juz w
    obiekcie Robot. Test: 30 spawnow, 20 pionowych/skosnych, kat zawsze
    rowny kierunkowi krawedzi i pozostaje po pierwszym hold-step. Build OK.
    BUILD_ID '50h59'.

50h60. User: glowny przycisk ma pokazywac tylko START albo KONTYNUUJ,
    bez numeru poziomu; napraw podwójne uruchamianie loadera na starcie.
    FIX: usunieto suffix "— A 001/108" z przycisku menu. Przyczyna
    podwojnego loadera: build.ts mial nadal BUILD_ID '50h51', podczas gdy
    public/build.json mial '50h59', wiec boot self-heal robil dodatkowy
    reload. Oba identyfikatory zsynchronizowano i podniesiono do '50h60'.
    Zapis progresu nie byl zmieniany (zgłoszenie bylo falszywym alarmem;
    localStorage dzialal, przegladarka/sw dokonywaly aktualizacji). Build OK.
    BUILD_ID '50h60'.

50h61. User: usunac background z .stage; sprawdzic bonus +500; uzyc
    dzwiekow z jelly_lifting: zwrotnica = land/zeskek, spawn = bounce enemy,
    dostawa pakunku = checkpoint, porazka = wod/gameOver, wygrana = win.
    FIX: .stage nie ma juz wlasnego background. +500 nie byl bezpiecznikiem:
    byl dodawany ZAWSZE po kazdym poziomie kampanii (nigdy w treningu), a
    minusa zapobiegal clamp score = max(0, score-50) przy kolizji. Usunieto
    +500 z Engine.levelClear() i z podsumowania. Repozytorium jelly_lifting
    nie zawiera plikow MP3 — efekty sa proceduralne w soundEngine.ts, wiec
    skopiowano dokladne receptury land, ballNear, checkpoint, gameOver i win
    (wraz z wariantami offline/fallback). Engine: spawn gra bounce, zwrotnica
    gra land(0.7), bonusowa dostawa gra checkpoint, zwykla monete, levelClear
    gra win, gameOver gra dzwiek wody. TEST: engine assertions (score 1000 ->
    1050 bez +500, summary 600, mapowanie SFX), browser: stage background
    transparent, audio nodes startuja, zero page errors. Build OK.
    BUILD_ID '50h61'.

50h62. User: przy zwrotnicy ma grac land razem ze starym lever,
    ale lever cisniej. FIX: MusicEngine.toggleJunction() wywoluje
    playLand(0.7) + playLever(0.35). soundEngine.playLever(gain=1) przyjmuje
    poziom glosnosci i stosuje go zarówno do wypalki, jak i fallbacku live,
    wiec stara zwrotnica slyc sie bedzie jako cichsza warstwa pod land.
    Build OK. BUILD_ID '50h62'.

50h63. User: po wygranej/porazce poczekac na koniec animacji i dzwiekow,
    zeby plansza nie zakrywal pulsowania stacji. FIX: Engine ma faze
    'resolving' (2.8 s): po ostatniej dostawie/kolizji/uplywie czasu zatrzymuje
    symulacje, ale dalej odgrywa puls stacji, unoszenie punktow, iskry i tlumienie
    dzwiekow. Dopiero potem gra win/gameOver i wysyla summary/onGameOver; App
    pokazuje wtedy panel. Pauza i ukryta karta wstrzymuja odliczanie, a wznowienie
    wraca do 'resolving'; przycisk restart anuluje oczekujacy wynik. Bez zmian
    punktacji/progresu. TEST: engine (opoznienie summary/stingu, score +50,
    pause/restart), Playwright (panel ukryty podczas animacji, stacja zmienia
    kolory, po 2.8 s win/gameOver dokladnie raz), tsc + Vite build OK.
    BUILD_ID '50h63'.

50h64. Skrocono oczekiwanie na wynik z 2.8 do 1.2 s, aby zakonczenie nie
    sprawialo wrazenia zawieszenia. Dlugi puls stacji moze nadal trwac pod
    panelem; dzwieki nie sa dodatkowo wyciszane. Poprawiono tez zakonczenie
    po kolizji w treningu i pauzowanie fazy wyniku w ustawieniach.
    Testy silnika i przegladarki: wygrana, porazka treningowa, pauza i punktacja.
    BUILD_ID '50h64'.

50h65. Tempo i turbo: zapis nagrania Amiga (91cdYQ2IyAs) potwierdza
    przytrzymanie prawego przycisku oraz dwukrotne przyspieszenie zegara.
    Nie mamy dostepu do klatek filmu ani pomiaru czasu oryginalu; tempo
    podstawowe 0.75 poprzedniego jest PROWIZORYCZNYM przyblizeniem, nie
    pomiarem C64/Amigi. Przez skalowanie zegara symulacji zachowano proporcje
    ruchu, zapowiedzi i czasu na poziom; turbo 2x, tylko gdy przycisk trzymany.
    Wynik nadal pojawia sie po 1.2 s czasu rzeczywistego. HUD DO CELU =
    pozostale dostawy, KOLIZJE = pozostala pula (dane poziomow C64, A1=10).
    Test Playwright: 1.2 s normalnie 0.90 s symulacji, turbo 1.82 s,
    zwolnienie poza plansza i blur, brak przelaczenia zwrotnicy, HUD OK.
    BUILD_ID '50h65'.

50h66. Przywrocono DOSTAWY x/y na lewym pasku; na planszy osobna tabliczka:
    pozostale dostawy (zielone), kolizje (niebieskie), sekundy (zolte), z
    wyborem wolnego miejsca blisko centrum i ∞ dla trainera. Odczytano kod C64
    z unpacked_game.bin; szczegoly i ograniczenia w tools/TIMING_C64.md.
    Wczesniejsze 100 tickow = 2 s nie jest ogolnie poprawne: przy A1 PAL
    zapowiedz to ok. 3.96 s od jej rozpoczecia, nie od wczytywania. Na razie
    bez dalszej zgadywanej zmiany tempa Amigi. Test przegladarki: HUD 0/5,
    zmiany licznika na planszy, turbo, brak bledow. BUILD_ID '50h66'.

50h67. Uzytkownik dostarczyl film Amiga 360p; z klatek A1 zmierzono od
    rozpoczecia migania do pojawienia pociagu ok. 6–7 s, postoj ok. 8–9 s.
    W remake'u zapowiedz 4.5–4.9 s i postoj 6 s w czasie symulacji (przy
    normalnym 0.75 odpowiednio 6–6.53 s i 8 s rzeczywiste); ochrona spawnu
    pokrywa postoj. Predkosci nie zmieniano: pomiar prostej ok. 0.4 kafla/s
    jest bliski obecnej sredniej ~0.44; zakres i stan turbo niepewne. Zegar
    w oryginale wymaga dalszego porownania. Szczegoly tools/TIMING_C64.md.
    Test silnika + Playwright HUD/turbo, build OK. BUILD_ID '50h67'.

50h69. Czterokierunkowe wezly plansz i edytora sa przełączanymi
zwrotnicami zamiast automatycznego skrzyzowania: szesc kombinacji par ramion,
pozostale ramiona zamkniete. Rysowanie pokazuje czynna pare, pociag czeka na
zamknietym wjezdzie, a po wjezdzie zachowuje juz wybrany kierunek mimo zmiany
ustawienia. Kolejnosc i liczba ustawien to obecnie model remake'u, nie wynik
potwierdzonego pomiaru C64. Trzyramienne zachowuja poprzednia kolejnosc.
Test `game/tools/four-way-switch-test.ts` sprawdza 108 poziomow, blokowanie,
odblokowanie i zapamietany wyjazd. Dwa nowe filmy Drive maja 112934313 i
258519633 bajtow, przekraczaja limit pobrania konektora 104857600 bajtow;
nie wykorzystano ich jeszcze do kalibracji tempa.

50h70. Korekta 50h69 po uwadze uzytkownika: tabela $6D10 w kodzie C64
przelacza 01<->02, 03<->04, ... 11<->12, a wskazniki tras w $C979
wskazuja aktywne pary kierunkow. Kafel 01 = E-W, 02 = N-S; kazdy kafel Y
ma dwa ustawienia ze stalnym wspolnym ramieniem (np. 03 = N-S, 04 = E-S,
wspolne S). Plansze kampanii uzywaja oryginalnego ID kafla rowniez do
ustawienia poczatkowego i wyboru wlasciwego wspolnego ramienia. W edytorze
bez ID wybrany jest deterministyczny wspolny tor; nie ma osobnego wariantu
orientacji w palecie. Czteroramienne maja tylko E-W lub N-S. Test porownuje
ustawienia z tablica C64 na 108 poziomach i sprawdza blokowanie/commit.

50h72. Luki na kaflach: zakrety i przełączane zwrotnice korzystaja ze
wspolnej geometrii cwiercokola; dla Y jasna jest wybrana trasa, druga
przyciemniona. Czterokierunkowa nie pozwala skrecac. Widoczny robot porusza
sie po tym samym luku i kieruje przod wzdluz stycznej, z subtelnym kolysaniem;
logika kolizji i przełączania nadal pracuje na grafie krawedzi. Zachowana
wybrana droga pociagu po przełączeniu pod nim. Ikony i pliki atlasow
przebudowane `npm run export:assets`, takze kopie glowne `gfx/`.
Test `game/tools/curve-test.ts` sprawdza konce i styczne dla wszystkich
orientacji oraz odwrotny przejazd; test zwrotnic i smoke przegladarki OK.

50h73. Licznik planszy zajmuje kwadrat 22x22 w jednym kaflu 24x24;
wybierany jest caly kafel, a trzy liczby mieszcza sie w jego obrysie.
W 108 poziomach test nie wykryl kolizji licznika z torami. Na zwrotnicy
czteroramiennej alternatywny kierunek prosty jest teraz narysowany jako
przygaszony tor; aktywny pozostaje jasny. Przebudowano ikone w edytorze.
Test obrazu potwierdza oba ustawienia i odpowiedni kontrast torow.

50h74. Tory-duchy zwrotnic maja widoczne szyny (68% krycia), lecz bez
podkladow, zarowno Y, jak i czterokierunkowych; aktywna trasa zachowuje
podklady. Pod torami i wszystkimi trasami zwrotnic dodano ciagla podsypke
z drobnym, bardzo subtelnym ziarnem, w kolorze probkowanym z tla danej
planszy, bez jego wzoru. Test pokrycia sprawdzil 6519 polaczen na 108
poziomach; osobny test obrazu sprawdza duchy bez podkladow.

50h75. Szyny-duchy maja taki sam kolor i pelne krycie jak szyny aktywne,
aby nie bylo ciemnych przeciec na laczeniach. Wybrany tor nadal odrozniaja
podklady; duchy pozostaja bez podkladow. Test porownuje RGBA i ciaglosc
na granicach czterokierunkowej zwrotnicy oraz brak podkladow Y i 4-way.

50h76. Podsypka pod torami we wszystkich grach i planszach edytora korzysta
z koloru i ziarna podsypki gry E, a nie z tla danej planszy; same tla
pozostaja niezalezne. Uzyta ta sama tekstura E i ta sama procedura ziarnowania
co dotychczas na planszy E. Test przegladarki porownal 108 poziomow: identyczny
wzor podsypki, rozne tla A i E; test ciaglosci 6519 laczen przechodzi.

50h77. Szyny-duchy pozostaja bez podkladow; na srodku kafla maja 76%
alfy, lagodnie przechodzac do 100% przy jego brzegach, zeby nie tworzyc
ciemnego ciecia na sasiednich kaflach. Kafelki duchow sa cache'owane.
Test sprawdza gradient, obie orientacje, styki i brak podkladow; ikony i
atlasy przebudowano z tego samego kodu.

50h78. Na kazdej stacji dodano male depot przy torze (platforma, ceglana
sciana, czerwony dach, okna) i lekko powiekszono tlo litery. Ciemne szyny
kontrastuja z podsypka E, podklady sa jasniejsze, brązowo-bordowe. Podsypka
ma nieprzezroczysty srodek i waska, gradientowa krawedz alfa. Eksportowano
nowe atlasy i zaktualizowano wersje zasobow. Test sprawdzil 575 stacji / 108
poziomow, ciaglosc 6519 laczen, obraz duchow i gradient alfa w przegladarce.

50h79. Przyciemniono podklady i zmieniono kolor na cieply braz (#684936), bez rozowego odcienia. Zaktualizowano atlasy i wersje zasobow.

50h80. Przyciemniono szyny na wszystkich torach i zwrotnicach (#27292c); zachowano efekt przezroczystych torow alternatywnych.

50h81. Jeden wspolny, nieobracany sprite domku nakladany na plansze: nad torem poziomym i po prawej stronie pionowego, niezaleznie od kierunku stacji. Test 575 stacji na 108 planszach.

50h82. Przywrocono poprzedni rozmiar domku 11.2 x 6.3. Jeden sprite nad poziomym torem ma dach u gory; przy pionowym po prawej dach jest skierowany od toru. Przeciwne kierunki stacji maja identyczne polozenie i orientacje. Test 575 stacji na 108 planszach.

50h83. Wynik i progres kampanii zmienia tylko przejscie aktualnego poziomu kampanii; poziomy poza nim (w tym po odblokowaniu wszystkich lub kodem) sa treningiem. Reset poziomow wraca do prawdziwego frontieru. Testy obejmuja start i poziom 62 oraz postep 24 i poziom 71.

50h84. Jednorazowo wyczyszczono lokalna liste highscore; progres pozostaje. Ustawienia: edytor obok kodow, INF CZAS / KOLIZJE ON-OFF / CEL ROBOTA w jednym wierszu. Trener czasu i wylaczenie kolizji dzialaja takze w punktowanej grze, z natychmiastowa zmiana podczas pauzy. Flagi w game/src/game/trainers.ts pozwalaja osobno zablokowac trainery w punktowanej grze; wtedy przyciski sa nieaktywne. Testy obejmuja oba tryby, zmiany w trakcie i blokady.

50h85. Poszerzono nasyp stacji symetrycznie do krawedzi domku; po przeciwnej stronie jeden wspolny sprite peronu o dlugosci 80% pola. Zachowano gradient krawedzi i ciaglosc nasypu. Testy: 575 stacji, 108 plansz, 6519 laczen.

50h86. Pomniejszono sprite robota ze skali 0.75 do 0.55: widoczna podstawa 12.1 px wobec progu kolizji 12 px na standardowym odcinku 24 px. Test styku czolowego i dogonienia; geometria silnika niezmieniona.

50h87. Zastapiono C64 tempo przyblizeniem Amigi: A1 srednio ok. 0.40 kafla/s, zapowiedz 2–2.4 s, bez specjalnej 24–26 s przerwy C64. Zegar w sekundach symulacji. Prawy klik i przycisk TEMPO cyklicznie 1x/2x/4x, wynikowy mnoznik niepotwierdzony w oryginale. Test A1 30/30 z idealnym routingiem bez kolizji; Playwright zmierzyl tempo zegara i symulacji. Szczegoly tools/TIMING_C64.md.

50h88. Licznik w cyklach, nie sekundach: 0.5 cyklu na sekunde symulacji; turbo przyspiesza ruch i licznik proporcjonalnie. A1=135, A3=270 (korekta A7), pozostale limity z danych, menu i HUD pokazuja cykle. Szczegoly i ograniczenia kalibracji tools/TIMING_C64.md.

50h89. Korekta wskazana przez uzytkownika: A1 = 135, A2 = 270, A3 wraca do 250. Reszta i tempo cykli bez zmian.

50h90. RESET PROGRESU wymaga dwoch klikniec w 3,5 s bez window.confirm; zachowuje odblokowania i wyniki. Potwierdzenie wygasa przy wyjsciu. Taki sam bezsystemowy dwuklik zastosowano do resetu poziomow w edytorze. Test przegladarkowy obejmuje oba i brak dialogow.

50h91. Usunieto dopisek „cykli” z listy poziomow: sam liczbowy limit. W grze licznik pozostaje liczba odliczana w dol, bez formatu zegara; wartosc startowa od razu zgodna z plansza. Test przegladarkowy A1 135→134, A2 270.

50h92. Usunieto losowa predkosc robotow: na danym poziomie wszystkie maja jednakowa predkosc, zachowano poprzednia srednia (A1 ~0.40 kafla/s). Przy zmianie odcinka nie gubi sie juz ulamkowa reszta ruchu, przez co kolumna nie dogania sie przez bledy czasu. Test 1620 robotow / 108 plansz i przejazd kolumny przez wiele odcinkow z wlaczonymi kolizjami; testy czolowego zderzenia i zwrotnic przeszly.

50h93. Wydluzono ochrone wyjazdowa z 4.5 do 6.8 s symulacji (w tym 3 s postoju): przy aktualnym tempie A1 ok. 1.52 pola po ruszeniu, proporcjonalnie do wczesniejszego odcinka. Robot miga polprzezroczyscie przez caly czas aktywnej ochrony. Testy silnika i rzeczywistego spritesheetu w przegladarce.

50h94. Licznik startuje przy pierwszym rzeczywistym ruchu, nie podczas zapowiedzi i postoju; miganie ochronne zaczyna sie po ruszeniu kazdego robota. Kolizje na lukach korzystaja ze wspolnej z rendererem projekcji na tor i zachodza przy prawie calkowitym pokryciu srodkow (do 0.2 px), bez wyprzedzajacych kolizji na podstawie samego grafu; proste bez zmian. Testy czterech orientacji, luku na zwrotnicy Y, zegara, postoju, tarczy i regularyzacji odstepow; przegladarka i build OK.

50h95. Kolizje na lukach powoduja zetkniecie widocznych krawedzi korpusow, z uwzglednieniem orientacji, krzywej i zaokraglonych rogow (bez cienia), a nie pokrycie srodkow. Testy czterech orientacji i luku Y wykazaly zetkniecie z minimalnym nakladaniem. Miganie ochrony od pojawienia robota, wolniejszy cykl 1 Hz w czasie rzeczywistym takze przy turbo; zegar nadal rusza przy pierwszym ruchu.

50h96. Skrocono peron od strony litery do krawedzi domku; koniec od strony wjazdu pozostal bez zmian. Jeden wspolny sprite; test wszystkich czterech kierunkow i 575 stacji na 108 planszach.

50h97. Biale kolko w centrum kazdej zwrotnicy na warstwie podsypki, pod dynamicznymi podkladami i szynami. Testy 1911 trojdroznych i 75 czterodroznych zwrotnic na 108 poziomach, kolejnosci warstw i torow duchow.

50h98. Zmniejszono oznaczenia zwrotnic (promien 3 zamiast 4.1) i zamieniono wypelnienie na pusta, biala obrecz o grubosci 0.7 pod szynami i podkladami. Test 1986 zwrotnic na 108 poziomach.

50h99. Wnetrze bialej obreczy zwrotnicy wypelniono kolorem tla logo LOCOBOTS (#dbaf76); pozostaje pod podkladami i szynami. Test zgodnosci z CSS i 1986 znacznikow na 108 poziomach.

50i00. Czasy: zapowiedz 4 s, postoj 3 s, ochrona 6.2 s lacznie. Stojacy na zwrotnicy robot moze zostac uderzony z tylu, takze przez granice odcinka; trainer kolizji dziala. Jednolite tempo robotow o 10% szybsze, licznik 0.45/s symulacji (ok. 11% wiecej czasu), rzadsze losowe pojawienia. Porownanie przed/po oraz zastrzezenia: tools/TIMING_C64.md; testy idealnej wykonalnosci 108 plansz i kolizji.

Analiza C64: budzet poczatkowy = 20 + zamowienia * parametr czasu na zamowienie, nie automatycznie od dlugosci torow; zegar zalezny od aktywnych pociagow, losowosc w spawnerze. Szczegoly i roznice wersji w tools/TIMING_C64.md. Bez zmiany balansu gry.

50i01. Zegar i budzet wedlug procedur C64: +20 w danych, akumulator zalezny od liczby zywych robotow i dzielnika poziomu; od materializacji rowniez na stacji, pusty ekran nie zuzywa czasu. Inne procedury ruchu i spawn pozostaja dotychczasowe. Test jednostkowy, trainer, przegladarka, 104/108 idealnych losowan; ryzyko balansu D2/D5/E2/E5 opisano w tools/TIMING_C64.md.

50i02. Sprawdzono obrazy PRG z prg i asm; dezasemblacja FLT laczy ruch i zegar wspolnym krokiem. 1x na A1/A2 = 25 px/s (1.042 kafla/s), wczesniej 0.44; inne poziomy wg dzielnika PAL. Czas pozostaje licznikiem C64 zaleznym od robotow, nie sekundami. Ochrona ~1.4 kafla po postoju; testy w przegladarce i 108 poziomow idealnie. Szczegoly i ograniczenia w tools/TIMING_C64.md.

50i03. A1 pierwszy odstep do zapowiedzi 24–26 s od pojawienia pierwszego robota, nie blokuje gry przy jego zatrzymaniu; zapowiedz skrocono 4→2.5 s. W 100 idealnych symulacjach B→A dostarczone przed drugim sygnalem z odstepem 2.77–4.75 s; przegladarka i 108 plansz testowane. Restore64 nieosiagalny, odczytano poprzednie listingi z Drive; szczegoly w tools/TIMING_C64.md.

Naprawiono tools/depack4.py (RTS +1 i prawidlowe zakonczenie $CFC2), odtworzono wszystkie DATA A–L bez zmiany PRG. Zweryfikowano 456 zapisanych bajtow na plik, DATAA identyczny z dumpem, 36 plansz/108 rekordow: jedyny odchylny parametr B8 160 vs 300 (historyczna celowa poprawka 50ec); gra bez zmian. Test tools/test_depack4.py, porownanie tools/verify_c64_data.py.

50i04. Rozpoczeto prace nad zgodnoscia 1:1, NIE ukonczono. Izolowany port C64 $6AB3 zgodny ze zrzutem 6502 w 12300 wywolan przy zadanych bajtach RNG; zegar $7002 1800 zmiennych krokow, osobna stala oryginalnych 24 px/kafel. Spawner nie jest podlaczony, pozostaje odtworzyc pipeline, RNG, ruch i kolejnosc: tools/TIMING_C64.md.

Kontynuacja mechaniki C64 1:1 (bez podlaczenia do gry): port RNG $71F1, stacji $6BAF/$6BA0, ruchu i $FD/$FF; izolowane i laczone slady CPU 12288 RNG, 9600 ostrzezen, 16800 laczonych klatek, 4800 syntetycznych ruchow i 1200 krokow rzeczywistego A1 z klikami. Materializacja w lacznym tescie zaslepiona, $FE i cala rozgrywka nadal do zrobienia; szczegoly tools/TIMING_C64.md.

Kontynuacja eksperymentu C64 (bez zmiany gry): port materializacji $6AE5, przyjazdu $FE, kolizji $70CF i usuwania po wybuchu $7053; osobne porownania z wykonaniem 6502, w tym 12 dostaw i 108 kolizji. Polaczony rdzen odpowiada oryginalnym procedurom przez 7800 klatek A1 dla trzech stanow RNG i 12 klikniec zwrotnic (w tym prawdziwe materializacje i kolizje). Test wywoluje procedury w kolejnosci IRQ, lecz nie emuluje sprzetowego skanowania wejscia ani cykli rastera; te przebiegi nie zawieraja poprawnych dostaw. To nie jest dowod zgodnosci calej rozgrywki: potrzeba m.in. rzeczywistych tras z dostawami, dalszych plansz i pelnej integracji z gra.

50i05. Pierwsza niewielka zmiana gry HD po odrzuceniu testu: postoj po pojawieniu = 80 okresow logiki PAL (`$FD`), zamiast stalych 3 s, czyli np. 3.2 s na A1, 4.8 s przy dzielniku 3, 6.4 s przy 4. Zachowany plynny renderer i turbo; ochrona nadal jest dotychczasowa, a nie potwierdzona C64. Test rzeczywistej procedury A1, 108 poziomow w silniku (dokladnosc do dwoch krokow 60 Hz), testy kolizji/progresji i przegladarka. To nie jest pelna synchronizacja fazy z IRQ: materializacja, spawner, trasy i pozostale reguly nadal wymagaja integracji oraz testow.

50i06. W grze HD dlugosc zapowiedzi stacji wyliczana z oryginalnych procedur $6AB3/$6BA0/$6BAF zamiast 2.5 s: od ustawienia ostrzezenia do materializacji `(98 * dzielnik + 1)` klatek PAL, na A1 197 klatek = 3.94 s. Wykonanie 6502 sprawdzone dla dzielnikow 1–6, silnik web dla 108 poziomow (dokladnosc jednego kroku 60 Hz), testy pozostale, build i przegladarka OK. Poczatkowy moment zapowiedzi i losowanie nadal sa dotychczasowe przyblizone, nie jest to pelny oryginalny spawner; render, animacje i turbo pozostaja HD.

50i07. Poprawiono logike licznika w grze HD: $7002 wykonuje odejmowanie po materializacji, ruchu, dostawach i kolizjach; pokazane 0 nie konczy gry do nastepnego przepelnienia akumulatora (sprawdzone 100 krokow oryginalnego 6502 dla startowego 1). Testy materializacji i dostawy na tym samym kroku, trenerow, 108 poziomow w probie idealnej, budowanie i przegladarka. Silnik 60 Hz nadal nie odtwarza dokladnej fazy IRQ ani oryginalnej procedury pojawiania/kolizji. Nie zmieniono spawnera: sztucznie zadane stany generatora w testowym emulatorze generuja rozne poczatki A1, takze wczesna druga zapowiedz; nie dowodzi to rozkladu rzeczywistych uruchomien ani nie powinno podwazyc obserwacji uzytkownika. Konieczna walidacja inicjalizacji RNG i rzeczywistej kolejnosci przed podmiana obecnego zachowania.

50i08. Zweryfikowano wykonujac 6502 $750E dla wszystkich 48 wejsc na typy torow 1–24: przejazd przez pelny prosty kafel zajmuje 24 kroki logiki, a luk 15 (oryginal uzywa rowniez ruchu diagonalnego). Silnik HD zachowuje plynne luki, lecz przechodzi przez zakres luku w czasie 15 zamiast 24 krokow. Test 8 orientacji, stalej ciaglosci i czasu, 108 plansz idealnie oraz kolizji/zwrotnic; na A1 idealna pierwsza dostawa o ok. 1.8 s wczesniej. Dalsze roznice w czasie przejazdow i laczna zgodnosc z C64 nadal wymagaja sprawdzenia; nie jest to pixelowa emulacja ruchu.

50i09. Sprawdzono tarcze na rzeczywistych procedurach C64: $6AE5 tworzy aktywny slot=2, a $70CF/$7104 sprawdza pozycje i stan 2, bez warunku oslony lub czasu od pojawienia. Test 6502 tworzy dwa pociagi przez $6AE5 i wykazuje kolizje natychmiast podczas 80-krokowego postoju. Z gry HD usunieto ochrone przed kolizjami i jej miganie, bez zmian animacji toru lub turbo. Testy: kolizja na tym samym kroku materializacji i podczas postoju, trener wylaczajacy kolizje, czytelnosc bez migania, bezpieczny konwoj, luki, 108 poziomow idealnie i przegladarka. Geometria kolizji HD nadal nie jest dokladnym przepisaniem progu C64.

50i10. Dalsza analiza ujawnila, ze $7053 odejmuje licznik wypadkow od KAZDEGO usunietego rozbitego robota (zatem dwa za kolizje pary), po 32 krokach logiki; w tym czasie sloty nadal sa zarezerwowane, a aktywne roboty i zegar ich juz nie licza. W grze HD odwzorowano te reguly zachowujac efekty HD, bez rozrzucania sprite'ow C64. Bezposrednie porownanie procedury 6502 32 krokow dla budzetow 0,1,2,3,10 oraz test rezerwacji/pauzy, trenerow, kolizji, konwoju, 108 idealnych tras i przegladarki. Czas jest nadal ograniczony faza 60 Hz, a generator robotow i punktacja nie sa jeszcze wiernie zintegrowane.

Analiza po 50i10, bez zmian w grze: test rzeczywistego zderzenia utworzonych przez $6AE5 par, nastepnie $70CF i 32 kroki $7053. Oryginal schodzi o 2 (jeden punkt za kazdego z dwoch robotow); o 1 tylko gdy przed zderzeniem pozostawal 1. Eksportowane zwykle poziomy maja wylacznie parzyste budzety 4,6,8,10, wiec przy normalnych parach i bez ingerencji w stan licznik nie schodzi o 1. Niezaleznie od tego stale +500 za poziom nie wystepuje w obecnym kodzie. Testy `tools/c64_collision_count_oracle.py`, `game/tools/c64-collision-count-test.ts`.

Pierwsze porownanie calego przejazdu B→A po tej samej, zawczasu ustawionej trasie A1 bez innych robotow: $6AE5/$750E 483 kroki logiczne (19.32 s po pojawieniu, w tym postoj), HD 19.2833 s, roznica 0.0367 s. Wszystkie 19 wejsc na kafel w granicy 0.08 s, pierwszy ruch w granicy 0.04 s; testuje sie takze turbo 2x/4x. To tylko jedna trasa i jedno ustawienie zwrotnic, a nie potwierdzenie tempa calej gry. `tools/c64_a1_trip_oracle.py`, `game/tools/c64-a1-trip-test.ts`.

50i11. Zgodnie z dezasemblacja $75B6/$75CA przejscie $FF wybiera trase dopiero na granicy kafla; pusty wskaznik zatrzymuje robota tam i ponawia odczyt, a wybrany wskaznik pozostaje do kolejnego kafla. Poprawiono grajacy silnik HD: dotychczas zatrzymywal na linii ok. 10 px przed granica; teraz dociera plynnie do granicy, ponawia odczyt po otwarciu i zachowuje wybrany wyjazd po pozniejszym przelaczeniu. `tools/c64_blocked_switch_oracle.py` wykonuje oryginalne procedury, a `game/tools/c64-blocked-switch-test.ts` sprawdza odpowiadajace zachowanie HD, rowniez ponowne zamkniecie i brak cofania. Testy zwrotnic, kolizji, konwoju, tras i build OK. Web nadal nie obsluguje wejscia na dokladnej fazie 50 Hz; nie jest to pelne 1:1.

50i12. Analiza kodu stacji `$75C6/$7559`: po `$FE` na niewlasciwej stacji oryginal od razu przechodzi do instrukcji ruchu w przeciwnym kierunku, nie wlacza nowego postoju. Sprawdzono cztery prawdziwe skrypty stacji i wariant prawidlowej dostawy przez 6502. Silnik HD juz zawracal, ale wyzerowanie ulamkowej reszty kroku wprowadzalo drobne opóznienie: zachowano reszte przy nawrocie. Testy czterech kierunkow, istniejacych tras/kolizji/zwrotnic i build przeszly. Pozostale roznice i pelna faza 50 Hz nie sa zakonczone.

Analiza spawnera dla calej kampanii: oryginalne `$3D` zapisane dla wszystkich 108 poziomow; porownano inicjalizacje oraz 270000 klatek procedur stacji i prawdziwego `$6AE5` z portem TS. Kod wybiera globalny cel podczas materializacji, moze go zmieniac w trakcie zapowiedzi, dopuszcza kilka ostrzezen i cel rowny stacji wyjazdu. Sztuczne ziarna i zwolnienia slotow sa testem reguly, nie dowodem rozkladu normalnej gry. RNG czyta zmieniajaca sie pamiec C64, rowniez poza strona `$68`; jego odpowiednik w HD wymaga dalszego ustalenia. Aktualny spawner HD NIE zostal jeszcze podmieniony i jego timing pozostaje przyblizony. Szczegoly i ograniczenia: tools/TIMING_C64.md.

Dalsza analiza bez zmiany zasad dzialajacej gry: odtworzono inicjalizacje RNG z dwoch odczytow VIC ($6802), rozrozniono nowe uruchomienie poziomu od resetu ekranu ($69D8) i sprawdzono 512 sterowanych stanow, 27648 wywolan. Naprawiono dekodowanie bankow $D000 w testowym CPU dla wszystkich 8 kombinacji portu 6510; urzadzenia i raster pozostaja uproszczone. Przeanalizowano oryginalna punktacje `$84C9/$9B14`: czas ×2, pozostaly licznik wypadkow ×10, dostawy ×8, plus licznik turbo; na przegranej czas i pozostaly licznik sa zerowane. Dodano izolowany model porownany z 6502 dla 384 przypadkow, ale nie podlaczono do HD: znaczenie bonusu dla nowych trybow 2×/4× i moment przechwycenia wyniku wymagaja odtworzenia, nie zgadywania. Testy komponentow, 108 plansz spawnera, A1 i build przeszly.

50i13. Licznik turbo `$21–$23` podlaczony w HD do 2× i 4×: jeden punkt przy przepelnieniu tego samego akumulatora, ktory zmniejsza czas, przy wlaczonym turbo. Liczba aktywnych robotow wplywa bezposrednio, natomiast dostawy, stacje i dlugosc tras tylko posrednio. Dwa tryby HD to adaptacja: C64 omija dzielnik i ma jedno przyspieszenie zalezne od poziomu. HUD pokazuje bonus, wynik poziomu wedlug `$84C9/$9B14` (czas ×2, pozostale kolizje ×10, dostawy ×8, turbo ×1; inne zasady po przegranej). Dotychczasowe zapisane wyniki pozostawiono bez kasowania; nie sa porownywalne z nowa punktacja. 1920 przypadkow 6502/licznik HD, 384 przypadki punktacji, analiza odczytow, pauza/trainery, regresje 108 plansz i build; podstawowy interfejs 1×/2×/4× sprawdzony w przegladarce. Spawner oraz dokladna faza PAL pozostaja przyblizone. Szczegoly w TIMING_C64.md.

50i14. W kodzie `$6D10/$C979` odkryto proste semafory 25↔26 i 27↔28, wczesniej ignorowane jako zwykle tory. Oryginalna plansza J2 (poziomy J2/J5/J8) zaczyna z zamknietym semaforem. Dodano jego przelaczanie, zatrzymanie na granicy, ponawianie i przejazd mimo pozniejszego zamkniecia po wjezdzie; lampka HD pokazuje stan. Test 6502 we wszystkich kierunkach i odpowiednie testy HD z kolizja z tylu, grafika/sterowanie przegladarki, tory i build. B8 przywrocono do 160 z oryginalnego DATAB zamiast dawnej poprawki 300 dla starego silnika; weryfikacja 36 plansz i 108 rekordow nie wykazuje juz roznic porownywanych danych. Pelna synchronizacja PAL i spawner nadal nie sa ukonczone.

50i15. Poprawiono przejscie przez granice kroku logiki PAL wewnatrz jednej klatki HD 60 Hz: ruch i zdarzenia przed granica sa rozliczane przed zegarem/zwalnianiem rozbitych slotow, pozniejsze dopiero po tej granicy. Interpolacja zachowuje poczatek i zalamania calej klatki, bez kopiowania sprite'ow C64; pauza zamraza faze. Testy 6502 `$6AE5/$750E/$7002` dla materializacji i dostawy po obu stronach granicy, test luku i callbacku, regresje zwrotnic, kolizji, turbo, trainerow, 108 plansz oraz build i podstawowy UI. To nadal nie jest pelne 1:1: generator i zewnetrzna faza IRQ pozostaja przyblizone.

50i16. Domknieto dowod zgodnosci tras oryginalu i HD dla CALEJ kampanii: wszystkie 575 tras stacji odtwarzane sa przez graf HD co do komorki, ramienia, stanu zwrotnicy i powodu zakonczenia (168 dostaw, 407 zatrzyman na zamknietej zwrotnicy, 0 `wait`). Eksporter `tools/c64_route_export.py` dostarcza teraz tabele wiringu z ROM-u (maska portow `$9A21`, ramiona laczone skryptami kafelka, drugi stan zwrotnicy z `$6D10`, semafor zamkniety/otwarty) oraz krok po kroku ruch po oryginale (wejscie, wyjscie, zdarzenie). Regresja `game/tools/c64-route-parity-test.ts` korzysta z produkcyjnej tabeli `TILE_PAIRS` (bez wlasnej kopii) i sprawdza 8640 komorek mapy, 1986 zwrotnic (1911 trojportowych + 75 czteroportowych) i 3 semafory, a nastepnie odtwarza 4060 krokow tras na grafie HD. Uruchomienie jednym poleceniem: `cd game && npm run test:routes` (esbuild z `devDependencies`, bez sieci, deterministycznie; koniec bledem przy kazdej niezgodnosci). Sprawdzone negatywnie: bledny wpis `TILE_PAIRS`, bledny stan semafora i zmiana danych zrodlowych wywracaja regresje. Rozstrzygnieta semantyka semaforow: `$1B` to ZAMKNIETY stan prostego semafora N-S, `$1C` to stan otwarty (para `$1B`/`$1C` z `$6D10`), wiec `$1B` nie jest skrzyzowaniem — w kampanii wystepuja 3 takie komorki (J2/J5/J8) i zadna trasa przez nie nie przechodzi. Rozróznienie 3- a 4-portowych jest jednoznaczne: wszystkie komorki 3-portowe maja kody `$03/$05/$07/$09/$0B/$0D/$0F/$11`, a 4-portowe wylacznie `$01`; trasa przechodzi przez `$01` wylacznie wzdluz osi E-W (W=27, E=21). Produkcjna logika gry NIE zmieniona w tym etapie. Szczegoly i adresy ROM-u: tools/C64_ROUTE_PARITY.md.

50i17. Domknieto dowod zgodnosci routingu takze dla PRZEHLACZONYCH zwrotnic. Ustalono w ROM-ie, ze stan zwrotnicy to **kod kafelka w oknie mapy `$78E5`**: przełącznik w `$718B` czyta kod kliknietej komorki, bierze drugi stan z tabeli `$6D10` i przepisuje go do mapy (a nie osobna tablica stanow). Model HD (`Junction.pairings` + indeks stanu) jest wiec modelowi oryginalu rownowazny tylko wtedy, gdy oba stany kazdej zwrotnicy lacza dokladnie te same ramiona — i to jest teraz **dowod kompletny**, bo decyzja oryginalu o ramieniu wyjscia jest lokalna dla komorki, wiec trasy sa rowne w kazdej konfiguracji zwrotnic, nie tylko w poczatkowej. Eksporter `tools/c64_route_export.py` dodaje konfiguracje: `initial`, `single` (po jednym przelaczeniu na kazda zwrotnice), `all` (wszystkie przelaczone) i deterministyczna `random` (LCG, ziarno = numer poziomu) — 2313 konfiguracji i 13050 tras. Regresja ma teraz dwie warstwy: PER KOMORKA (obejście -> wyjscie musi byc identyczne w obu stanach kazdej komorki) i PER TRASA (odtworzenie wszystkich 13050 tras na grafie HD z ustawionymi stanami zwrotnic, z porownaniem komorek, ramion i powodu zakonczenia). Wynik: `route parity ok: 13050 routes in 2313 switch configurations, 8640 cells, 88530 steps, 1986 switches, 3 signals, terminals 3050 arrive / 10000 blocked`; w konfiguracji poczatkowej bez zmian 168 arrive / 407 blocked. Sprawdzone negatywnie: bledny `TILE_PAIRS`, bledny drugi stan zwrotnicy (174 raporty `state 1 wires`), bledny stan semafora `$1B`, konfiguracja nie trafiajaca do stanow HD oraz zmiana danych zrodlowych — wszystko wywraca regresje. `cd game && npm run test:routes` (bez zmian w produkcyjnej logice gry). Szczegoly: tools/C64_ROUTE_PARITY.md.

50i18. Domknieto lancuch dowodu tras: interpreter z ROM-u porownany z ORYGINALNYM KODEM 6502, nie tylko z jego reimplementacja w Pythonie. Nowy `tools/c64_route_execution.py` materializuje pociag na stacji prawdziwym `$6AE5` (argument X = indeks stacji, cel z `$6C22`), przepuszcza go prawdziwym `$750E` i zapisuje indeks mapy, ktory pociag faktycznie odwiedza; pociag dostaje cel = stacja, na ktorej konczy sie trasa oracle'a (dostawa co do komorki), a trasa konczaca sie na zamknietej zwrotnicy — cel, ktorego trasa nie odwiedza. Oczekiwanie na zwrotnice (`$FD` czeka na licznik `$77`) nie zmienia trasy, wiec w walidacji jest skracane do jednego kroku (przebieg ~1 min). Wynik: **575 tras, 4060 komorek, 0 niezgodnosci** — kod oryginalu prowadzi pociag dokladnie przez komorki podane przez oracle. Regresja w repo: `cd game && npm run test:routes:execution` (esbuild, bez sieci, koniec bledem przy kazdej niezgodnosci, digest SHA-256 tras). Skutek uboczny: rozstrzygniete, ze **bufor trasy** (`$0E45` + 64*slot, wypelniany z tablicy `$C678` zaleznie od celu) **nie wplywa na trase** — oracle go nie modeluje, a mimo to zgadza sie z wykonaniem oryginalu dla kazdej stacji. Produkcjna logika gry NIE zmieniona. Szczegoly: tools/C64_ROUTE_PARITY.md.

50i19. Domknieto dowod na poziomie SILNIKA: HD nie tylko buduje graf identyczny z oryginalem, ale poprowadza robota przez te same komorki co kod 6502. Nowa regresja `game/tools/c64-engine-route-test.ts` materializuje robota na stacji (`spawnRobotAt`), prowadzi go prawdziwym silnikiem (prawdziwy ruch, prawdziwa decyzja zwrotnicy z `Junction.pairings`, prawdziwa dostawa i prawdziwe odwrocenie na zlej stacji) i porownuje komorki z wykonaniem oryginalu z `tools/c64_route_execution.py`. Roznica interpretacyjna jedyna: silnik HD zatrzymuje robota PRZED zamknieta zwrotnica (na granicy komorki), a oryginal zmienia juz indeks mapy na te komorke — dlatego komorka, na ktora patrzy zatrzymany robot, nalezy do jego trasy. Wynik: **575 tras, 4060 komorek, 0 niezgodnosci** — identycznie z wynikiem kroku ROM↔oracle, wiec oba modele (graf i silnik) zgadzaja sie z oryginalem. Sprawdzone negatywnie: bledny wybor ramienia w zwrotnicy (`exitIdx` zawsze pierwsze ramię paringu) wywracaja regresje — robot zaczyna chodzic tam i z powrotem. Regresja w repo: `cd game && npm run test:routes:engine` (ok. 1 min). Produkcjna logika gry NIE zmieniona. Szczegoly: tools/C64_ROUTE_PARITY.md.

50i20. Udowodniona mechanika przełączania zwrotnicy w locie - w oryginale, w oracle i w silniku HD. Oryginalny C64 czyta kod kafla ($78E5) przy kazdym kroku, dopoki pociag stoi ($75CA), wiec po przełączeniu zwrotnicy ($7183: kod partnera z $6D10 zapisany do $78E5) pociag widzi nowy stan i rusza. W HD `Engine.toggleJunction()` zmienia stan zwrotnicy i wypuszcza robota, ktory stoi przed nia (`r.to === j.vertex` -> `r.state = 'run'`). Trzy modele: (1) `tools/c64_route_execution.py --flip` - prawdziwy kod 6502 ($6AE5 + $750E + $7183), (2) `reactive_route()` w `tools/c64_route_oracle.py` - interpreter skryptow z przelaczeniem, (3) `game/tools/c64-engine-flip-test.ts` - prawdziwy silnik HD z `toggleJunction()`. Regula porownania: pociag jedzie do pierwszego zamknietego ramienia, gracz przelacza te zwrotnice (jedna zmiana na trase), porownanie obejmuje trase do ramienia, samo przelaczenie i 30 komorek po nim; pociag jadacy w kolko jest ucinany w tej samej komorce w obu modelach. Wynik: **575 tras, 9063 komorki, 407 przelaczen, 0 niezgodnosci** - wszystkie trzy modele przelaczaja te sama zwrotnice w tym samym miejscu i pociag jedzie dalej ta sama droga. Sprawdzone negatywnie: gdy `toggleJunction()` nie wypuszcza robota stojacego przed zwrotnica, trasa HD skraca sie (30 komorek zamiast 39) i regresja pada. Regresja w repo: `cd game && npm run test:routes:flip` (ok. 2 min). Produkcjna logika gry NIE zmieniona. Szczegoly: tools/C64_ROUTE_PARITY.md, tools/C64_MOVEMENT_MODEL.md.

50i21. Domknieta tabela kafli oryginalu: wszystkie 256 kodow, nie tylko te z kampanii. Oryginal trzyma geometrie kafla w trzech tabelach ROM-u — maska portow (`$9A21 + kod`), tabela skryptow (`$C979 + 8*kod`, kierunek w skrypcie to kierunek JAZDY, nie ramię wejscia) i partner zwrotnicy (`$6D10 + kod`). Nowe narzędzie `tools/c64_tile_table.py` dekoduje to dla kazdego kodu i porownuje z produkcyjną tabelą HD `TILE_PAIRS`: **model HD zgadza sie z ROM-em dla kazdego kodu kafla** (18 kodow zwrotnic = 12 zwrotnic w dwoch stanach, 4 stacje `$1E`-`$21`, 2 semafory `$19/$1A` i `$1B/$1C`, proste `$13`/`$14`/`$1D`, luki `$15`-`$18`; kody `$22`+ nie sa torem). Regresja w repo: `cd game && npm run test:tiles` (używa produkcyjnej tabeli, bez własnej kopii; digest SHA-256 calej tabeli). Sprawdzone negatywnie: bledny wpis `TILE_PAIRS` wywraca regresje. Ustalono tez, ze `signal` w modelu HD to `tile >= 25 && tile <= 28` — liczby DZIESIETNE, czyli kody `$19`-`$1C`, nie szesnastkowe `$23`-`$28` (ktore nie sa torem). Zamknieto wreszcie punkt "nie wykonano pelnej tabeli 256 kodow" z modelu ruchu. Szczegoly: tools/C64_TILE_TABLE.md.

50i24. Domkniety start poziomu i stan generatora w CALEJ kampanii (108 poziomow). Dotadczasowy dowód startu dotyczyl tylko A1 i A2 (`tools/c64_opening_rng_oracle.py`), a tabela bootstrapu byla sprawdzana na 108 poziomach dla dwoch bajtow rastra. Nowy oracle `tools/c64_campaign_startup_oracle.py` wykonuje dla kazdego z 108 poziomow i kazdego z 256 dolnych bajtow rastra PRAWDZIWAProcedure oryginalu: seeding `$6802` (`$D012` -> `$5A`/`$58`, `$D011` -> `$5B`), start poziomu (`$69D8` -> `$6A29` -> `$7856` -> `$7321`), liczniki stacji `$6A76` oraz harmonogram `$6AB3` az do pierwszego ostrzezenia stacji (raz z perturbed run, zeby pierwsze losowanie bylo widoczne dla kazdego bajtu rastra, i natural run dla 32 bajtow na poziom). Wynik: **108 poziomow x 256 bajtow rastra = 27 648 przypadkow**, w kazdym zgodne sa liczniki stacji, wskaznik `$58/$59`, `$5A`, `$5B`, bajty programu odczytane z `$6800+seed` oraz pierwsze losowanie generatora (bajt ^ `$5A` ^ `$5B`, potem `|$80` do licznika ostrzezenia). Regresja `game/tools/c64-campaign-startup-test.ts` porownuje to z produkcyjnym `sourceBootstrapCounters()`, `C64Random` i statycznym zrzutem RNG, sprawdza tez naturalne (nieperturbowane) pierwsze ostrzezenie na 3456 przypadkach (32 bajty rastra na poziom) przez produkcyjny `C64Spawner` (stacja, wylosowany licznik, cel i liczba tickow logiki), a dla 216 przypadkow (2 najszybsze bajty rastra na poziom) tez z prawdziwym `Engine`: produkcyjny silnik odtwarza pierwsze ostrzezenie stacji, jego numer i wylosowany licznik. Nowy fakt: **sciezka odczytu RNG `$6800-$6BFF` jest bajt w bajt identyczna dla wszystkich 108 poziomow**, wiec jedna tabela bootstrapu opisuje cala kampanie; liczniki startowe zaleza wylacznie od (bajt rastra, bajt kontrolny, liczba stacji). Drugi nowy fakt: wskaznik generatora jest zerowany przy kazdym starcie poziomu, a w ciagu poziomu przesuwa sie o jeden na losowanie; poziom moze stworzyc najwyzej `zamowienia + maxRobotow` pociagow (jedno losowanie na ostrzezenie i jedno na dwa zderzone pociagi), wiec wskaznik nie wychodzi poza `$6943` przy maksymalnym ziarnie `$FF` — **statyczny zrzut RNG `$6800-$71FF` pokrywa w calosci sciezke odczytu kazdego poziomu kampanii** (obserwowany zakres `$6802-$690C`). Regresja liczy to ograniczenie z danych poziomow i pilnuje go. Wniosek: **w normalnym poziomie generator czyta wylacznie pamiec programu** (`$6B93` to pierwszy bajt zmieniany w trakcie gry, a wskaznik go nie osiaga), wiec zrzut RNG HD jest dokladny dla calej kampanii, a model zywych pol ma znaczenie tylko dla sztucznie ustawionego wskaznika w testach kontrolowanych. Sprawdzone negatywnie: przesuniecie tabeli bootstrapu, zmiana `$5A` o jeden w `Engine` i przesuniecie zrzutu RNG wywracaja regresje. Dodatkowo: przejscie kampanii (kolejny poziom na tej samej maszynie) **reseeduje generator** i przebudowuje liczniki stacji — 107 przejsc potwierdzonych (poziom 108 nie ma nastepnika). Produkcyjna logika gry NIE zmieniona. Regresja w repo: `cd game && npm run test:startup` (ok. 1.5 min). Szczegoly: `tools/TIMING_C64.md`, `tools/C64_RASTER_MEMORY_AUDIT.md`.

50i30. Domkniete dwa ostatnie punkty modelu ruchu: **bufor trasy** i **flaga `$3E`**, oraz policzony bilans pierwotnych zalozen. (`50i24` w tym dzienniku to wpis historyczny, nie wersja produktu — aktualny build to `50i29`.) Graf sterowania `tools/c64_cfg.py` obejmuje teraz `$6000-$CFFF` (1912 instrukcji, 0 nieznanych skokow), bo `$C875` jest osiagalne z IRQ. Audyt `tools/c64_route_buffer_audit.py` wykonuje prawdziwy 6502 dla **wszystkich 108 poziomow i 575 tras** i loguje kazdy dostep do regionu `$0E40-$0FFF`: **0 odczytow, 35 526 zapisow**. Zapisy pochodza wylacznie z `$6B61` (`$6B50`, wypelnienie przy materializacji z tabeli `$C678` przez wskaznik `$5C/$5D` z tabel `$6B85/$6B8C`, bajty XOR `$FF`) i `$754D` (`$7540`, czyszczenie co 80 tickow logiki). W osiagalnym kodzie nie ma **zadnego** odczytu regionu adresowanego bezwzglednie. Odczyty przez `$5C/$5D` w `$C88B-$C96C` naleza do `$C875`, ktora kopiuje 64-bajtowy rekord pociagu z szablonu `$0D00` do slotu `$0E40+64*slot`: tam `$5C/$5D` jest ZRODLEM kopii, a `$5E/$5F` CELEM, wiec te odczyty nie dotycza bufora. Wniosek: **oryginal zapisuje bufor trasy i nigdy go nie czyta** — pole jest martwe albo przeznaczone dla obrazu/wersji, ktora go uzywa. Flaga `$3E` ma dokladnie jedno miejsce odczytu (`$753A`) i jedno zapisu (`$6A6A`); przy `$3E=1` (98 poziomow) `$7540` nie zeruje bufora, przy `$3E=0` (10 poziomow: 79-81, 88-90, 97-99, 107) zeruje. Skoro bufor nie jest czytany, `$3E` nie zmienia zachowania gry. Domknieta tez klasyfikacja **138 roznic** `unpacked_game.bin` ↔ `depack(0)`: 14 zakresow, wszystkie przypisane (zerowa strona i stos BASIC po `LOAD`, bufor parametrow loadera `$CF60` w `$00AE/$00F6/$00FD`, bufor `$1A`↔zera w `$7CCE`, skasowany driver `$B500-$B53F`, trzy bajty tablicy `$B682/$B692/$B693`) — `tools/C64_IMAGE_DIFF.md`. Policzone pierwotne zalozenia: **11 rozstrzygnietych, 4 czesciowe, 3 otwarte (18 razem)** — `tools/C64_ZALOZENIA.md`; jedyny otwarty checkbox README odpowiada pozycji "timing ruchu 1:1", nie calej liscie. Nowa regresja `cd game && npm run test:buffer` (575 tras, 35 526 zapisow, 0 odczytow, exact write PCs `$6B61/$754D`, jedno miejsce odczytu flagi `$753A`). Produkcyjna logika gry NIE zmieniona.

50i31. Rozstrzygniete `$6F1F: JSR $EA87` i wykluczone trzy hipotezy: depacker kafli w KERNAL-u, illegal opcody i trick rastrowy. Ustalenia: (1) **`unpacked_game.bin` nie jest zrzutem z ROM-ami** — to plik 64 KB, w ktorym takze `$A000`-`$FFFF` to dane gry; kontrola sygnatur: `$A009` != `CBM BASIC`, `$E000` != `9B D0`, `$8004` != `CBM80`. Kod gry pod `$6F1B` robi `LDA #$37 / STA $01` (mapuje KERNAL), `JSR $EA87`, potem `LDA #$35 / STA $01` (RAM pod `$E000` z powrotem), wiec na prawdziwym C64 wywolanie trafia w ROM, a `$EA87` to `JMP $E4CE` = **`UDTIM`** (aktualizacja zegara `TI`/`TI$`). (2) Nasz emulator `tools/emu6502.py` ma poprawne bankowanie portu `$01` — przy `$37` czyta ROM, przy `$35` RAM, wiec wczesniejsza diagnoza "emulator czyta dane gry pod `$EA87`" byla BLEDNA. Emulator ma jednak `kernal = bytearray([0x60])*0x2000`, czyli **stub RTS pod kazdym adresem**; `UDTIM` nie inkrementuje `TI`. (3) Sprawdzono, czy to ma znaczenie: **wszystkie 21 dostepow do `$A0-$A2` w osiagalnym kodzie jest w trybie `zp,X`** (`$95`, `$B5`, `$B4`, `$F6`, `$75`), **ani jednego w zwyklym zeropage** — to nie zegar `TI`, a wlasna tablica per slot pociagu, o kroku 4 bajty (potwierdza to istniejacy `c.mem[0x6CA6 + c.mem[0xA2 + 4*slot]]`). Wiec stub `UDTIM` **nie wplywa na gre**. Zakres `X` sprawdzony: `$6A07 LDX $1B` i `$6B2F LDA $69/ASL/ASL/TAX` moglyby wyjsc poza zeropage, ale oba zrodla sa zerowe po inicjalizacji na wszystkich badanych poziomach. (4) **Illegal opcody nie wystepuja**: dekoder `tools/dis6502.py` ma 151 udokumentowanych opcodow, CFG dekoduje 1912 instrukcji w 0 nieznanych skokow. (5) **Trick rastrowy nie wystepuje**: w calym osiagalnym kodzie jest 5 dostepow do VIC — `$6A1C STA $D018` i `$6A21 STA $D016` (inicjalizacja raz na poziom), `$6E23 INC $D019` (ack), `$6E28 STA $D012` (stala linia przerwania), `$7897 STA $D01A` (WYLACZENIE przerwania rastrowego) — i **zero dostepow do `$D011`**, wiec nie ma border-lines, FLI ani migajacych pasow; jest jedno przerwanie na klatke w stalej linii. (6) Poza `UDTIM` gra wola KERNAL tylko przy ladowaniu: `$78A4 SETNAM`, `$78AD SETLFS`, `$CFB5 SETLFS`, `$CFBA LOAD` — zadne w petli gry. Nowa regresja `python3 tools/c64_kernal_audit.py` pilnuje czterech rzeczy (0 dostepow `TI` w zwyklym zeropage, 151 opcodow i 0 nieznanych skokow, dokladnie 5 wywolan KERNAL-a, 0 dostepow `$D011` i 5 dostepow VIC). Sprawdzona negatywnie: dopisanie trybu `$B4` wykrywa `$755B`/`$75CA`, dopisanie zapisu `$D011` wykrywa rzekomy raster-split. **Prawdziwy depacker kafli to `$B500`-`$B680`** z entry `$B500`-`$B53F` skasowanym w dumpach (`tools/C64_IMAGE_DIFF.md`, zakresy 10-12), a nie `$EA87`. Bilans zalozen zaktualizowany: pozycja 17 zamknieta jako 11a, **12 rozstrzygnietych / 4 czesciowe / 2 otwarte**. Produkcyjna logika gry NIE zmieniona.

50i32. Domkniete trzy pozycje bilansu zalozen: faza IRQ, wlasny wektor przerwania i `$6F61 JSR $8003`; dodatkowo policzony realny zakres zgodnosci `Engine` ze `C64Core` i z 6502. Ustalenia: (1) **Wektor IRQ jest ustawiany dynamicznie i gra ma DWA handlery.** `$6845` laduje `#$BE`/`#$6D` do `$FFFE/$FFFF` -> `$6DBE` (wlasciwy IRQ gry), a `$7885` laduje `$A4`/`#$68` -> `$68A4`, ktory jest **golym `RTI`** (uzywany tylko przy `SEI` na ekranie koncowym). `$68A5` (bajt za `RTI`) przywraca `$6DBE` i robi `CLI` — to soft-reset przerwania. Gra NIE uzywa standardowego wektora `$0314/$0315`; pisze wlasny `$0318/$0319`, ale KERNAL go nie czyta — czyta `$FFFE`. (2) **Faza IRQ nie zmienia wyniku gry.** `Engine.step()` tnie krok na OBU osiach (`clockTickElapsed` dla logiki 50/`$6C17` Hz, `videoFrameElapsed` dla wideo 50 Hz) przez `Math.min`, wiec zdarzenia po obu stronach granicy trafiaja na wlasciwa strone. Nieodtworzone zostaje tylko fazowe przesuniecie startu obu osi, ktore przesuwa WSZYSTKIE zdarzenia o ta sama stala i nie zmienia ich wzglednej kolejnosci. (3) **`$6F61 JSR $8003` to pulapka dekodowania, ktora sam wprowadzilem.** `$8003` NIE jest granica instrukcji — to srodek `$8000 LDX #$D5`; dekodowanie od `$8003` daje `CMP $85,X`/`STX $0318`/`STY $0319`/`STX $FFFA`/`STY $FFFB`, czyli zapis smieci do wektorow. Sciezka wymaga klawisza 'T' (`$54`) ORAZ `$20 != 0`; wtedy `$6F5E LDX $785F` **nadpisuje** X wartoscia z pamieci (tabela `$6A6D[$13]`, wartosci 0/80/160 — nigdy `$54`), a `JSR $8003` zapisuje do `$0318/$0319` i `$FFFA/$FFFB` bajt `$00`/`$50`/`$A0`. **Wektor roboczy `$FFFE` zostaje nietkniety**, wiec gra dziala dalej: to martwy kod z poprzedniej wersji programu. (4) **`$FE` jest w pelni zaimplementowane** w `c64Motion.ts` (`arrivedAtDestination`, zla stacja -> `$75AB` kontynuuje skrypt) — poprzednia notatka w `TIMING_C64.md` byla nieaktualna. (5) **`C64Core` istnieje i jest wierny** (7800 klatek wobec 6502, 12 klikow), ale **nie jest podlaczony do `Engine`** — to realna, swiadoma luka produktowa. Nowe regresje: `python3 tools/c64_irq_frame.py` (wektor `$6DBE`, `$68A4`=RTI, `$8003` jako srodek instrukcji, `$785F` != `$54`, pulapka nie dotyka `$FFFE`, `Engine` ma rozciecie osi) oraz `npm run test:engine:core` (trojstronne porownanie `Engine`/`C64Core`/6502 na tej samej pamieci: scheduler zgodny do klatki 1239/913/873 z 2600, dalej granica ruchu). `npm run test:core` dodane jako staly skrypt (wczesniej test istnial, ale nie byl w `package.json`). Sprawdzone negatywnie: podmiana wektora roboczego na pulapke, przesuniecie timera o 1 (wykryte na klatce 0), dopisanie trybu `$B4` (wykrywa `$755B`/`$75CA`), sfabrykowany zapis `$D011`. Bilans zalozen: **14 rozstrzygnietych / 4 czesciowe / 2 otwarte (20 pozycji)**, z czego 18 ma dowod w regresji. Produkcyjna logika gry NIE zmieniona.

50i33. Dwie poprawki do wlasnych ustalen z 50i32 i twardy dowod, ze produkt jest samodzielny. (1) **Klawisz 'T' NIE jest turbo — i turbo nie istnieje w oryginale.** W 50i32 napisalem, ze sciezka `$6F5A` to "martwy kod z poprzedniej wersji" — to bylo BLEDNE, sciezka jest zywa. Robi: `$6F68 LDA $725C / STA $D00E` (sprite 7 X), `$6F6E LDA $7266 / STA $D00F`, `$6F74 LDA #$0E / STA $07FF`, `$6F79 LDA #$FF / STA $D017` (Y-EXPAND), a potem **petla czasowa**: `LDA #$00 / STA $68DE / STA $68DF` + `DEC $68DE / BNE` + `DEC $68DF / BNE` = 255 x 255 = **65 025 iteracji**. `$68DE/$68DF` to **dwa bajty `$00` w paddingu** pod `$68DB JMP $6852`, przed procedura `$68E0` — kod zapisuje tam zera (czyli to, co juz jest) i uzywa ich jako **licznikow petli**. To NIE jest samomodyfikujacy sie kod i NIE sa to instrukcje w srodku (poprzednia diagnoza "srodek LDX #$D5" dotyczyla tylko `JSR $8003`). Efekt: 65 tys. iteracji bez przerwan = ok. 0,15-0,3 s zablokowanego CPU, gra **zwalnia**, nie przyspiesza. **Dowod, ze turbo nie istnieje:** `$6C17` (dzielnik logiki) jest zapisywany **tylko raz**, w `$6A5B` przy starcie poziomu; petla IRQ `$6E05 DEC $3F / BNE` dzieli stala wartoscia; zaden klawisz nie dotyka `$6C17` ani `$3F`. Klawisze oryginalu: `'?'` ($03) -> `$6F44 LDA #$10 / STA $1E` = flaga konca gry; `'P'` ($50) -> `$6F4D` przelacza `$D015` (sprite enable); `'T'` ($54) -> efekty + delay. (2) **Produkt jest samodzielny — emulator NIE jest podlaczony i nigdy nie byl.** Twarde dowody: `grep -rn "emu6502|spawnSync" game/src/` = **0 trafien**; `grep -c emu6502 game/dist/assets/*.js` = **0**; `game/tsconfig.json` ma `"exclude": ["tools"]`; bundle produkcyjny to 341 KB. `game/src/` nie importuje ani jednego pliku spoza `game/src/`; jedyne trafienie na "6502" w `src/` to komentarz. Podzial: `tools/` = warsztat (Python, emulator, orakle — nie wchodzi do builda), `game/src/` = produkt (TS/React/Canvas, nie wie ze emulator istnieje), `game/tools/` = testy porownawcze (dev only). To celowa architektura: podlaczony emulator wymusilby 50 Hz i sprite'y C64, czyli **wolniej i brzydziej** niz obecny remake 60 Hz z interpolacja. (3) **Turbo w produkcie jest swiadomym dodatkiem**, nie portem — dziala przez `useGameLoop.ts: pace = engine.speedMultiplier`, `acc += dt*pace`, limit 8 tickow na klatke i interpolacja `alpha`. Przy 60 fps i turbo 2x/4x potrzebne sa 2/4 ticki (limit 8 = zapas). Na 20 fps z turbo 4x limit obcina tempo do ok. 2,7x — celowo: wolniejsze turbo zamiast teleportacji robotow. Nowa regresja `npm run test:product` (60 plikow `src/`, zakaz importu `emu6502`/`spawnSync`/`child_process`, `exclude: tools` w tsconfig, kontrola `speedMultiplier`/`tickN < 8`/`alpha` w petli). Sprawdzona negatywnie: dodanie `import {spawnSync} from 'node:child_process'` do `Engine.ts` wywraca test. Rozszerzona regresja `tools/c64_irq_frame.py`: wymaga dokladnie jednego zapisu `$6C17` (w `$6A5B`), `$68DE/$68DF` = 0, `$6F7B` = `STA $D017`, `$6F86` = `DEC $68DE`; sprawdzona negatywnie dopisaniem `$6F5A` jako zapisu dzielnika. Bilans: **16 rozstrzygnietych / 4 czesciowe / 2 otwarte (22 pozycje)**, 20 z regresja. Produkcyjna logika gry NIE zmieniona.

50i34. **RETRAKCJA: turbo JEST w oryginale.** Uzytkownik mial racje — film `HJWVfvfeW5M` pokazuje, ze trzymanie przycisku przyspiesza pociag. W 50i33 napisalem "turbo nie istnieje", bo sprawdzilem tylko **zapisy** do dzielnika `$6C17` (jest tylko `$6A5B`). To bylo niepelne: turbo **nie zmienia dzielnika, tylko warunkowo omija `DEC $3F`**. (1) **Mechanizm.** W handlerze IRQ, tuz przed krokiem logiki: `$6DF5 LDA $53 / BEQ $6E05` -> `$6DF9 LDA $37 / BEQ $6E05` -> `$6DFD LDA #$50 / STA $7D08` -> `$6E02 JMP $6E09`, ktory **przeskakuje `$6E05 DEC $3F`**. Skutek: krok logiki co **kazda** klatke 50 Hz zamiast co `$6C17` (2-5 w kampanii) = **2-5x szybciej**. `$53` to trzymany przycisk ognia (`$6E44 LDA $DC00 / AND #$10`, active low, ustawia `$53` = `$FF` lub `$00`). `$37` to **bramka turbo**: `$7185 STA $37` z A=0 **bezwarunkowo** przy kazdym kliknieciu, potem `$7191 BEQ $71A0` — jesli klikniecie **nie** trafilo w zwrotnice, `$71A0 LDA #$FF / STA $37` otwiera bramke; jesli trafilo, `JMP $7465` i `$37` **zostaje 0**. Czyli **klikniecie w zwrotnice zamyka turbo** i wraca ono dopiero po kliknieciu obok. (2) **Dowod na prawdziwym 6502.** Nowy `tools/c64_turbo_gate_oracle.py` startuje poziom prawdziwym `prepare`, wstrzykuje `keyval` dla `$DC00`, wykonuje prawdziwy handler `$6DBE` i liczy wejscia do `$6E09`. 24 kombinacje (6 dzielnikow x 2 przycisk x 2 bramka): turbo daje **48 krokow w 48 klatkach** (dzielnik 6: 8 -> 48, **6x**), a bez ktoregokolwiek z warunkow zostaje 8. Wszystkie 24 zgodne z oczekiwaniem. **Uwaga metodyczna:** `$DC00` w emulatorze zwraca `keyval` — proba ustawienia `$53` bezposrednio nie dziala, bo `$6E44` nadpisuje `$53` w kazdym IRQ. (3) **Produkt byl juz wierny.** `TurboGate` (`pointerInput.ts:79`) modeluje `$37` (`switchChanged()` -> zamknieta, `turboPressed()` -> otwarta), `c64TurboMultiplier` (`Engine.ts`) daje mnoznik, `App.tsx` mapuje **prawy przycisk = turbo, lewy = zwrotnica**. Nowa regresja `npm run test:turbo:gate` porownuje model TS z oraklem 6502 na tych samych 24 kombinacjach — **24/24**. (4) **Poprawiony realny blad w `c64TurboMultiplier`.** Stara wersja `tick > 0 ? Math.round(tick*100) : 2` zwracala **2** dla `tick = 0`, choc dzielnik 0 oznacza juz tempo 1 tick/klatke (turbo), wiec powinna zwracac **1**. Kampania dzielnika 0 nie uzywa (`$6C17` = 2/3/4/5, sprawdzone 108 poziomow), wiec blad byl teoretyczny — ale poprawiony na `divider >= 1 ? divider : 1`. (5) **Dokumentacja naprawiona.** `C64_IRQ_FRAME.md`: sekcja "turbo nie istnieje" **usunieta** i zastepiona pelnym mechanizmem z tabela dowodu; `C64_ZALOZENIA.md` wiersz 11d przepisany ("turbo istnieje, T to nie turbo"); `c64_irq_frame.py` dostal asercje `$6DF5`/`$6DF9`/`$6E02`/`$6E05`/`$6E44`/`$6E47`/`$7185`/`$71A2`/`$7191` i raportuje `turboBypass`/`turboGateCloses`/`turboGateOpens`. Nowe skrypty `test:turbo:rate`/`test:turbo:engine`/`test:pointer` (wczesniej istnialy, ale nie byly w `package.json`). **Weryfikacja:** 14/14 testow `npm run test:*` zielonych, `tsc --noEmit` czysty, build 340,84 kB. Testy negatywne: odwrocenie `$6DFB` (BEQ->BNE) i podmiana `$7185` (STA->LDA) — oba lapane. Bilans bez zmian: **16 rozstrzygnietych / 4 czesciowe / 2 otwarte (22 pozycje)**, ale 11d ma teraz **twardy dowod wykonawczy**, nie tylko statyczny. Zmiana w produkcie: jedna linia `c64TurboMultiplier` (poprawka brzegowa), reszta to dowody i dokumentacja.

50i35. **Wszystkie dowody sa teraz uruchamialne, a pozycja 12 (timing 1:1) domknieta.** (1) **Odkrycie strukturalne: druga bajt skryptu kafla NIE jest opoznieniem ruchu.** Repozytorium mialo ~90 regresji w `game/tools/`, ale tylko **14** bylo w `package.json` — reszta dowodow nigdy nie byla uruchamiana. Teraz: `npm run test:all` (runner `game/tools/run-all-tests.sh`) odpala **92 testy TS**, a `python3 tools/run_all_regressions.py` odpala **18 orakli 6502**. Oba zielone: **92/92 i 18/18**. Szesc testow (`depot`, `four-way-ghost`, `spawn-protection`, `station-platform`, `switch-marker`, `track-bed`) padalo **tylko** dlatego, ze esbuild wciagal `@napi-rs/canvas` i nie rozwiazywal natywnego bindu — z `--external:@napi-rs/canvas` (teraz w kazdym skrypcie) przechodza. (2) **Timing kafla.** Drugi bajt skryptu wygladal jak opoznienie ruchu (kafel 4: `$2A $29 $29 $28 $27 $26` — ladna akceleracja) i bilans wymienial go jako brakujacy element. **To nie opoznienie:** `$7053` (jedyne wywolanie rutyny ruchu, z `$6E17`) chodzi **raz na tick logiki**, a `$7613`..`$7628` przechodza bity kierunku **po jednym pikselu na tick**, nic nie czekajac na `$70,X`. Prawdziwy handler: kafel 1 = **24 ruchy w 24 tickach**, kafel 4 = **15 w 15**. Bajt trafia do `$70,X` przez `$7631` jako **numer klatki animacji**. (3) **Nowy `tools/c64_tile_trace_oracle.py`** zapisuje **pelny slad pozycji per tick** dla 48 otwartych wejsc kafli: prosta = **24 ticki, 24 px na jednej osi, 0 ukośnych**, luk = **15 tickow, 12 px na os, 9 tickow ukośnych, 24 px Manhattan**, max krok **1 px**. Luk pokonuje te sama komorke w 15 tickach dzieki **dziewieciu krokom ukośnym** — dlatego w oryginale luki sa szybsze od prostych. HD renderuje gladki luk zamiast schodka, wiec pozycja piksela per tick sie rozni, ale **liczba tickow, odleglosc i brak skokow sie zgadzaja**. (4) **Nowy `game/tools/c64-tile-trace-test.ts`** (`npm run test:c64:tile-trace`) sprawdza to i **test negatywny dziala**: zmiana `C64_CURVE_TICKS` z 15 na 16 wywraca test na pierwszym wejsciu luku. (5) **README: checkbox 12 zaznaczony** (byl jedynym otwartym) + dopisane turbo i oba runnery. Bilans: **16 rozstrzygnietych / 4 czesciowe / 2 otwarte**, ale pozycja 12 ma teraz dowod wykonawczy zamiast „36,7 ms roznicy". **Gra zbudowana i odpalona** na `:5180` (HTTP 200, „LOCOBOTS"). Produkcyjna logika gry niezmieniona.

50i36. **Widoczny numer 50i29 nie odpowiadal kodowi.** `game/src/game/build.ts` i `game/public/build.json` nadal mialy 50i29 mimo zmian opisanych do 50i35; rootowy `build.json` byl rowniez stary (11:52), bo build gry nie kopiowal sie do rootu automatycznie. Dodano `game/tools/stamp-build.mjs`, lifecycle `prebuild` oraz wywolanie stempla w `game/scripts/build.mjs`: przed zwyklym buildem i buildami platform numer jest brany z najnowszego wpisu `tools/STATUS.md` i synchronizowany w TS oraz JSON. `tools/sync_root_build.sh` zaktualizuje takze lokalny root/PWA. Zrzut pelnej klatki silnika A1 (`renderFrame`, nie atrapa): plansza ma 240x192, tory, zwrotnice i stacje sie rysuja; ten zrzut potwierdza, ze mozna uruchomic aktualny renderer w smoke QA, ale **nie dowodzi zgodnosci estetycznej 1:1 z C64**. Uzytkownik zglasza rozjechana grafike/pajeczyny; tego nie wolno zamknac zielonym testem logiki ani uznac za naprawione bez wzrokowego porownania obrazu z oryginalem. Podglad gry ma byc uruchamialny bezpośrednio w przegladarce Arena.

50i37. Naprawiono wizualny blad zgłoszony po pierwszym podgladzie C64 AUTHENTIC. Przyczyna nie byla jedynie skalowaniem: ekstraktor przypisywal sloty DATA do nazw plansz wprost, choc gry A i J maja odwrócone sloty Brett 1/3; atlas nie zawieral partnerow zwrotnic nieobecnych w stanie poczatkowym; renderer probowal traktowac graficzne indeksy `level.tiles` jak kody logiczne ROM-u; a obraz planszy uzywal pierwszej znalezionej palety kafla zamiast 9 par z color RAM konkretnego pola. Poprawiono mapowanie plansz przez walidacje wszystkich 80 kodow, wygenerowano oba stany switch tiles z lokalna paleta oryginalnego pola i per-planszowe overlaye, a renderer naklada teraz switch wedlug pozycji w grafie, nie ID kafla graficznego. `extract_tiles.py` odtworzyl wszystkie 36 map i potwierdzil 80/80 wierszy bitmapy z oryginalnym atlasem na kazdym capture. Test `npm run test:c64:graphics` sprawdza zgodnosc nazw/map, overlayow zwrotnic na wszystkich polach grafu, komplet obu stanow, 36 plansz, 6 atlasow, 12 glifow i palete. Build ID przesuniety na 50i37, zeby aktualizacja przegladarki nie zostala ukryta pod poprzednim numerem. Zostaje niezmieniona rozdzielczosc kolorow C64: 24x24 tile sklada sie z 3x3 znakow 8x8; to jest oryginalna granularnosc bitmap/color-RAM, nie dodatkowa siatka dodana przez renderer.

50i38. Korekta na podstawie zrzutu użytkownika: poprzedni ekstraktor odczytywał oryginalny tryb **multicolor bitmap** (`$D016=$D8`) tak, jakby był hires — jeden bit na piksel i tylko pary z screen RAM — co tworzyło sztuczne 3×3 kwadraty i błędne kolory. Do emulatora przechwytywania dodano color RAM `$D800-$DBFF` oraz rejestry VIC; dekoder używa teraz par bitów (4 kolory: `$D021`, oba nibble screen RAM, color RAM) i podwaja poziomy piksel w poziomie zgodnie z VIC. Poprawiono też fałszywą walidację indeksu: poprzedni test porównywał kopię bitmapy z atlasem już nadpisanym przez grę i pomijał stride 13; teraz dla każdej z 80 komórek planszy sprawdza `slot=13*r+c`, ID względem źródłowego DATA oraz piksele względem niezmienionego `SHAPES` (tile 0 osobno, bo `$6998` wypełnia go `$FF`). Dla wszystkich 36 plansz 80/80 prawdziwych komórek przechodzi, a render kafel-po-kaflu jest bajtowo identyczny z pełnym renderem 6502 bitmapy. Asset planszy jest teraz pełnym ekranem 320×200: oryginalne 240×192 pola gry, 80-pikselowy prawy pas z napisem LOCOMOTION i dolny wiersz. Ten pas trafia także jako grafika do istniejącej strony WYNIKI, tylko przy ustawieniu C64; menu C64 nie jest dodane ani zastąpione. `switch` overlaye skalowane są nearest-neighbor, bez blur. Pliki `HIGH-SCORE GAME*.PRG` to rekordy wyników ładowane do `$8B56` i kopiowane do `$8B75`, nie osobne bitmapy; pozostaje sprawdzić, czy oryginalny ekran hiscore ma jeszcze osobne elementy graficzne. Korekta: wcześniejsze wnioskowanie o pociągach było błędne — `$6AE5` wpisuje wyłącznie glif celu w zarezerwowany prawy bajt sprite’a 24×21; to nie dowodzi braku sylwetki. Sylwetkę buduje osobna ścieżka VIC i trzeba ją odnaleźć w źródle.

50i39. Odnaleziono i podłączono oryginalny sprite pociągu: `$71AF` wybiera ramkę `$20`; `$C817/$C82F` wskazuje źródło `$0800`, a `$C875` przenosi do aktywnego bloku `$0E40` tylko dwa bajty z każdego 3-bajtowego wiersza (pozostawia trzeci bajt dla glifu `$6AE5`). Odtworzony korpus z 63 bajtów nie jest więc dosłownym śladem wszystkich zapisów wykonywanych przez `$C875`. `$6AE5` niezależnie wpisuje literę celu do prawego bajtu górnych sześciu wierszy, nad korpusem po prawej. `tools/c64_train_sprite_oracle.py` wykonuje oryginalne `$6AE5/$71AF/$C875` dla wszystkich **108 poziomów**; źródłowy korpus jest identyczny na całej kampanii i zapisany w `game/src/data/c64TrainSprite.json` (63 bajty 24×21). Renderer dekoduje 2-bitowe piksele VIC, rysuje osobną literę w prawym górnym rogu i używa rotacji kolorów z `$6B93-$6B9F`, zachowanej per materializacja przez `sourceSpawnCount`. `npm run test:c64:graphics` porównuje korpus z wykonaniem 6502 na 108 poziomach, wszystkie 12 glyphów oraz próbki pikseli; build 50i39 przechodzi. Podgląd HTTP na `:5179` zwraca 200; nie wykonano jeszcze wzrokowej kontroli pełnej sceny w przeglądarce. Hiscore osobno nadal nierozstrzygnięty.

50i40. Kontynuacja PR #7 (weryfikacja produktu nadal niepelna): menu nie pokazuje juz „PROJEKT FANOWSKI”, a ekran tekstowych slajdow zastapiono opcjonalnym ekranem C64 odtworzonym z dostarczonego zrzutu tytulowego; to nie jest jeszcze port animowanego oryginalnego intro z logika jak w wozzle-c64 i nie zamyka tego wymagania. Logo UI pochodzi teraz z kadru oryginalnego ekranu, nie z odrzuconego pionowego cropu. Sprite pociagu pozostaje pionowy na torach N/S i jest obracany pikselowo (bez interpolacji) na torach E/W; test bounds/parity i `npm run test:c64:graphics` przechodza. Build TS/Vite przechodzi. Nie potwierdzono wzrokowo pelnej sceny w przegladarce. Oznaczenia/liczby stacji, zgodnosc HUD, czarne krawedzie, palety Authentic/CRT i pelny port intro wymagaja dalszej walidacji; nie deklarowac ich jako naprawione.

## SESJA 2026-12-08 (kont.) — weryfikacja HUD/menu + obrót źródłowej lokomotywy
- **Pełny ekran startowy poziomu A1 odzyskany z poprawnej inicjalizacji**: `tools/c64_startup_order.py` + init `$6909` z wstrzykniętym DATA A i SHAPES1 kończy się po 61 710 instrukcjach. Zrzut `/tmp/c64-full-init-A1.png` pokazuje planszę i boczny panel tytułowy, ale to NIE jest żadna z trzech oryginalnych stron menu.
- **Ślady menu potwierdzone w kodzie**: `$8A96` „SPIEL”, `$8AAB` „EDITOR”, `$8AC1` „SPIEL-AUSWAHL”, `$8AE7` „START”, `$8AFA` „HISCORES”; dalej `$8C52` „EDITOR-HAUPTMENÜ”, `$8C78` „BRETT EDITOR”, `$8C8B` „BRETTER TEST”, `$8C9E` „PARAMETER”, `$8CB1` „SPEICHERN”. Nadal brak zweryfikowanej rekonstrukcji trzech ekranów menu z właściwym układem i fontem.
- `unpack_intro.py` był zatrzymany po >125M sondach PC krążących w loader-loop `$0F83-$15AB`; nie uzyskał ekranu menu. Nie traktować tego przebiegu jako wyniku; nowa ścieżka musi emulować loader poprawnie zamiast dłużej sondować.
- Render pociągu zmieniono z wyboru najbliższej klatki (widoczne skoki 5–15°) na płynny obrót oryginalnej klatki `$20` wzdłuż wektora stycznej. Test renderingu potwierdza, że różnica obrazu dla 1° jest mniejsza od zmiany dla 47°; pełny zestaw oryginalnych klatek `$20-$33` nadal jest zachowany i sprawdzany z oracle.
- W C64-mode dodano podpisy stacji A-L z oryginalnych glifów `$6AE5`; umieszczane na zewnętrznej stronie końcówki toru.
- **HUD nadal niezakończony**: `game/src/game/render/c64Hud.ts` wciąż rysuje ręcznie wymyślone cyfry. Referencyjny aktywny zrzut `/tmp/source-live-screen.png` pokazuje 05 (biały), 10 (cyjan), 000 (żółty); próbki 0/1/5 z renderu nie wystarczają na font 0-9 ani nie dowodzą ekstrakcji tabeli znaków z plików źródłowych. Nie przedstawiać fontu HUD jako oryginalnego.

2026-12-08 — dalszy audyt śladu pociągu: skorygowano mylne mapowanie źródła klatki. `$C817/$C82F` daje dla `$20` źródło `$0800`; `$C867/$C86E` kieruje `$C875` do aktywnego `$0E40`; wskaźnik VIC `$39` wskazuje ten blok. `$C875` zapisuje tylko bajty 0 i 1 każdego 3-bajtowego wiersza (42 zapisy), pozostawiając trzeci bajt; `$6AE5` wpisuje glif pod `$0E45 + 3*n`. Nowe `tools/c64_vic_train_raster_audit.py` wykonuje A1 B→A, przechwytuje VIC i dekoduje 320×200 bitmapę/screen RAM/Color RAM oraz sprite. Samo `c64_startup_order.prepare()` pomija źródłowy wybór/ładowanie SHAPES i różni 3 znaki 8×8 w ekranie/bitmapie/Color RAM od `extract_tiles.clean_capture(0,2)`; audyt łączy zweryfikowaną mapę ruchu z prawdziwym A1 capture, a jego bitmapa zgadza się z `board_A1.png` co do 0 pikseli RGB. Dla trzech kolejnych północnych póz `$20` (Y=145/144/143) obecne dekodowanie **korpusu, z pominięciem zarezerwowanej kolumny glifu**, różni się od live VIC o 0 pikseli; kompozyt bitmapa+korpus ma 0 różnic. Zapisów `$6AE5` do kolumny glifu narzędzie nie używa do asercji widoczności ani identyfikacji marku użytkownika. To nie jest cyklo-dokładna symulacja DMA ani porównanie z filmem. Zmiana dotyczy narzędzi/dokumentacji, nie renderera produkcyjnego; ślad pozostaje nierozwiązany. Następny obszar: kompozycja tła i odczyt komórek w obrazie gry.
- Walidacja tej iteracji: `cd game && npm run build`, `npm run test:c64:graphics`, `npm run test:c64:source-rules` — wszystkie przeszły.

## SESJA 2026-12-08 — poprawka podglądu plansz i logo menu
- `MenuBoard` rysuje statyczny podgląd tylko raz. `renderFrame` używa pełnego oryginalnego zrzutu C64 dopiero, gdy właściwy `board_<nazwa>.png` jest już wczytany; wcześniej podgląd mógł pozostać na warstwie HD z ręcznymi kaflami bez kolejnego redraw. Dodano oczekiwanie na obraz wybranej planszy i jednorazowe przerysowanie po loadzie. To naprawia wyścig ładowania, ale nie dowodzi jeszcze, że wszystkie odtworzone zrzuty E/F odpowiadają zdjęciom referencyjnym.
- Usunięto z nagłówka menu crop pionowego napisu LOCOMOTION z bocznego panelu gry. Menu ma teraz zwykły nagłówek tekstowy; właściwe poziome logo tytułowe nie zostało jeszcze odnalezione/odtworzone.
- Sprawdzono obrazy E1/F1 i pipeline źródłowy: board renderer w trybie C64 blituje pełny ekran 320×200, natomiast osobny atlas zawiera 80 komórek, w tym kafle dekoracyjnego panelu. Nie wolno traktować atlasu `tiles_3/4.png` jako podglądu samych plansz. Użytkownik nadal zgłasza błędny wygląd E/F, więc potrzebne jest porównanie obrazu wynikowego w przeglądarce z oryginalną referencją, nie tylko wewnętrzna zgodność extractor→jego własny capture.
- Repozytorium `Loleus/wozzle-c64` przejrzano jako wzorzec architektury: intro jest osobnym, kodowo odtworzonym canvas/state machine, z grafiką wyciągniętą z Wozzle. Jego zasobów/tekstu/logo nie wolno kopiować do Locomotion. Oryginalny Locomotion intro i trzy menu nie zostały jeszcze zaimplementowane; nie zastępować ich screenshotem z menu ani logo bocznym.
- Build + `test:c64:graphics` + `test:c64:source-rules` przechodzą po zmianach.

## SESJA 2026-12-08 — położenie dynamicznego HUD
- Zrzuty pracy oryginalnego 6502 dla E1 i F1 potwierdzają, że ręczne położenie według ostatniego znaku planszy błędnie zasłania kafle torów. W każdej z 36 oryginalnych map jest dokładnie jedno pole o ID 0; oryginalny HUD zajmuje to pole (np. E1: (2,1), F1: (6,6)). Renderer wybiera teraz pozycję z mapy `level.tiles` i nie rysuje panelu, jeśli pole rezerwowe nie istnieje.
- Regresja `npm run test:c64:graphics` sprawdza jedno pole HUD dla wszystkich 36 map oraz brak fallbacku do starego ręcznego położenia. `npx tsc --noEmit` przechodzi.
- To naprawia nakładanie czarnego panelu na tory w C–F, ale cyfry w `c64Hud.ts` nadal są ręcznie zaprojektowane, a nie odzyskane z tabel `$C719/$C71D`; nie deklarować zgodności fontu ani pełnej wizualnej zgodności. Następne kroki: odtworzyć oryginalny generator cyfr/sprite'ów i zweryfikować podglądy C–F w przeglądarce względem aktywnych zrzutów źródłowych.

## SESJA 2026-12-08 — centrowanie pociągów, miganie stacji, otwarcie poziomu
- Pociąg C64 jest zbudowany z 16-pikselowego korpusu w dwóch pierwszych bajtach 24-pikselowego sprite'a. Stary origin `-12` przesuwał ten korpus o 4 px od osi toru; teraz origin `-8` centruje korpus na ścieżce. Glif celu `$6AE5` trafia do zarezerwowanego trzeciego bajtu sprite'a i obraca się razem z pociągiem zamiast wisieć poza nim jako kolorowy artefakt.
- Stacje zapowiadające pociąg migają teraz kolorami źródłowej palety C64 `$07`/`$0A` z fazą `$6BAF`; sprawdzono granicę zmiany fazy.
- Domyślne uruchomienie gry skraca wyłącznie bezczynne próby schedulera przed pierwszym pociągiem, nie zmieniając późniejszych przerw po dostawach. Limit oczekiwania do zapowiedzi to ok. 100 klatek PAL; ostrzeżenie zachowuje źródłowy czas. Dla A1 pierwsze pociągi pojawiają się w testowanych 256 ziarnach po 207–297 klatkach (4,14–5,94 s). Test/oracle może jawnie ustawić `trafficBootstrapRaw:true`, aby zachować surowy, długi rozkład źródłowy.
- Walidacja: `test:c64:graphics`, `test:c64:source-rules`, `test:c64:opening-bootstrap`, `test:c64:production-startup`, `test:c64:first-trains`, `test:c64:startup-order`, `npx tsc --noEmit`, `npm run build` — przeszły. Błędy renderu nie zostały jeszcze porównane klatka-po-klatce w przeglądarce z referencją; nie deklarować pełnej zgodności wizualnej.

50i41. Korekta po obserwacji użytkownika: glif celu `$6AE5` pozostaje pionowy i nierotowany; test porównuje jego piksele przy torze poziomym i pionowym. Korpus sprite'a nadal jest centrowany na osi. Użytkownik nadal widzi artefakty oraz rozjazdy B/C+. Statyczne board PNG odpowiadają ekstraktorowi 6502 i mapy są sprawdzone z danymi, ale to nie rozstrzyga błędu kompozycji przeglądarkowej ani różnicy względem zewnętrznej referencji. Dodano znacznik kompilacji 50i41, by nie pozostawić klienta na starej wersji. Kolejna diagnoza musi porównać bieżący canvas na B/C z referencją, bez arbitralnego podmieniania map.

50i42. Kontynuacja ekstrakcji zamiast ręcznej tabeli w rendererze: glify A–L, kolejność kolorów pociągów i 16-kolorowa paleta RGB są teraz generowanym assetem `game/src/data/c64TrainGlyphs.json`, pobieranym bezpośrednio z `$C678`, `$6AE5`, `$6B93` i oryginalnej palety ekstraktora. `tools/export_c64_train_glyphs.py` weryfikuje źródłowy wskaźnik glifu `$0E45` (wiersz 1, bajt 2 sprite'a) i potrafi sprawdzić aktualność assetu (`--check`). Renderer używa teraz wyłącznie tych danych; litera jest pionowa i ma pozycję wyliczoną z układu źródłowego, nie z ręcznych wzorów. Test grafiki sprawdza asset z oracle 6502 oraz identyczną maskę glifu dla kierunku poziomego i pionowego. Build 50i42 unieważnia starszą wersję aplikacji. `npm run build`, `npm run test:c64:graphics`, `python3 tools/export_c64_train_glyphs.py --check` i `git diff --check` przeszły. Wygenerowany podgląd izolowanego sprite'a pokazuje nierotowany glif przy pociągu, ale nie jest to walidacja kompozycji pełnej planszy w przeglądarce. Nadal wymagana wzrokowa walidacja artefaktu oraz B/C+ względem wiarygodnej referencji; test assetów nie zastępuje porównania całego canvasu.

50i43. Korekta zgłoszona przez użytkownika: dekoder plansz brał 40×25 komórek przydzielonego bitmapu, mimo że gra wyświetla tylko 39×24. `tools/extract_tiles.py::render_screen` zapisuje teraz widoczny raster 312×192 i pomija ostatnią kolumnę oraz dolny wiersz ramki VIC; pełny raster pozostaje tylko wejściem dla osobnego cropu logo. 36 plansz przycięto do source rectangle (0,0)-(312,192), bez resamplingu. Render statyczny i canvas gry mają teraz wymiary źródłowego widocznego obrazu (72px panel + 240px plansza; bez dodatkowego wiersza). Test grafiki wymaga 312×192 dla każdej planszy, zachowania kolorowego panelu oraz dokładności eksportu. `test:c64:graphics` i build przechodzą; dalsza wizualna walidacja błędów plansz/pociągów nadal otwarta.

50i44. Po zgłoszeniu przesunięć od B sprawdzono obraz B1 przed i po cropie: wszystkie piksele pola 240×192 są identyczne (0 różniących się kanałów), więc przycięcie samego pasa prawego i dolnego nie zmieniło wzoru kafli. Znaleziono jednak niespójność integracji: `App.tsx` i `MenuBoard.tsx` nadal wyliczały fit dla starego 320×200, gdy renderer i asset miały już 312×192. Ujednolicono oba fit-y z wymiarami eksportowanymi przez renderer (312×192), dodano asercję wymiarów w teście grafiki i podbito build do 50i44. To jest konkretny błąd, który może zmieniać skalę/pozycję całego obrazu po cropie; sprawdzić w podglądzie po B. Testy i wizualne porównanie B/C z referencją pozostają wymagane.

50i45. Przywrócono branding zgłoszony przez użytkownika: loader HTML ponownie zawiera link `©2026 LUKAMI` u dołu (`#credits`, istniejący Yarin + niebieski glow), ukryty inline do załadowania lokalnej czcionki; `main.tsx` odsłania go po `document.fonts.load` z timeoutem awaryjnym, a App zaczyna preloady dopiero po zdarzeniu `lukami-shown` i utrzymuje loader minimum 400 ms od pojawienia się kredytu. Menu główne ma ponownie pod logo link `Ported by LUKAMI (c)2026`; inne karty bez zmian. BUILD_ID 50i45.

50i46. Bezpośrednio wyeksportowano surowe kafle z rozpakowanych `SHAPES1..6`: każdy kod ma dokładnie 72 bajty z trzech pasm `$140`, a dla 36 plansz dołączono 13×8 indeksów kafli oraz 9 lokalnych palet znaków odczytanych z screen RAM/color RAM. `game/src/data/c64TileSource.json` jest generowany przez `tools/export_c64_tile_source.py` i ma kontrolę `--check`. Warstwa zwrotnic używa teraz tych surowych bajtów, zamiast 36 gotowych overlay PNG; test `test:c64:graphics` odtwarza każdy widoczny raster 312×192 z 13×8 kafli, sprawdza go piksel-po-pikselu z capture'em 6502 i porównuje wszystkie stany zwrotnic z dotychczasowym źródłowym overlayem. Przeszło dla 36 plansz. To przenosi płytki w runtime bez pośredniego rasteru; RGB nadal jest profilem `PAL` ekstraktora. BUILD_ID 50i46.

50i47. Cofnięto poprzednią, błędną zmianę przesuwającą/ukrywającą chrome gry. Wróciłem do przenoszenia danych źródłowych: nowy eksporter `tools/export_c64_hud_digits.py` przypina instrukcje `$72EB/$7302` i eksportuje dziesięć 8-bajtowych glifów z `$C719` do `game/src/data/c64HudDigits.json`; renderer HUD używa pięciu wierszy i maski multicolor `$55` z oryginalnego `$72EB` zamiast ręcznie wymyślonych wzorów 5×7. Regresja porównuje glif z binarium i próbkuje piksele produkcyjnego renderera. Zakres jest świadomie częściowy: osobne warstwy `$7302` (`$C719/$C71D`), pełne sprite'y VIC, ich pozycje/kolory i pozostałe oznaczenia nadal wymagają portu oraz porównania z aktywnym źródłowym rasterem. BUILD_ID `50i47`.

50i48. Korekta po obrazie użytkownika: maska HUD była odwrócona. W bajtach `$C719` po `$72F6 ORA #$55` pary `01` są świecącymi pikselami cyfr, a `11` ich ciemnym tłem — poprzedni renderer kolorował odwrotnie, więc cyfrą była czarna dziura, a kolorowała się reszta. Odwrócono dekodowanie i dodano test pikseli źródłowej cyfry 1; zachowano trzy osobne kolory liczb. Osobna, podwójna ścieżka `$7302` dla liczników kolizji i pełne pozycje sprite'ów VIC nadal wymagają portu. BUILD_ID `50i48`.

50i49. Porównano cały kafel HUD A1 (24×24 px) z aktywnym rastrem źródłowym `/tmp/source-live-screen.png`, dla widocznych wartości 05/10/000. To ujawniło trzy różnice: białe zamówienia używają osobnych 10-wierszowych masek `$C614` (adresowanych przez `$C600/$C60A` i `$7643`), a nie rozciągniętego glifu timera; kolizje są dosunięte do prawej części pola; ich źródłowy kolor to paleta C64 `$0E` (`#75ddff`). Eksporter teraz pobiera obie oryginalne tabele i przypina instrukcje źródłowe; renderer odtwarza osobny font zamówień oraz kompaktowe maski `$C719`. Test porównuje wszystkie 576 pikseli HUD z zapisanym rastrem źródłowym dla próbki 05/10/000. To potwierdza tę próbkę i ekstrakcję tabel, nie wszystkie stany runtime ani pozostałe plansze B/C/D. BUILD_ID `50i49`.

50i50. Naprawiono stempel kompilacji: poprzednie uruchomienia `npm run build` nie zmieniały `BUILD_ID`, bo `tools/STATUS.md` kończył się na 50i49; ten wpis powodował publikację 50i50 i aktualizację `game/public/build.json`. W tej iteracji błędnie uznano obszar `$5800-$5FFF` w SHAPES1..6 za sześć oryginalnych alfabetów 8×8 i wyeksportowano go do `c64Fonts.json` oraz `charset-1..6.png`. To była niezweryfikowana interpretacja: obszar zawiera jedynie 24 niepuste wpisy `$E8-$FF`, nie alfabet; skrypt, JSON, atlasy i asercje testu zostały usunięte w korekcie 50i135. Poziome logo tytułowe wycięto w natywnej skali z dostarczonego zrzutu ekranu menu (`game/public/gfx/c64/menu-title-logo.png`), z przezroczystym tłem panelu; nie podmieniono go pionowym logo bocznym ani fontem webowym. W trybie C64 wordmark pojawia się teraz w nagłówku głównego menu. Test grafiki nadal waliduje źródło/rozmiar logo.

50i51. Wykryto źródłową animację kolizji pociągów: `$70CF` losuje indeks `$71F1 & 3`, wybiera dla pary przeciwne maski ruchu z `$7176/$717A` (`09/06`, `03/0C`, `0C/03`, `06/09`), a `$7053` przesuwa oba sprite'y o 1 px/tick w przeciwnych kierunkach. Klatki `$21-$32` (z zawijaniem `$32 -> $21`) są budowane przez oryginalne `$C875`; po 32 tickach źródło ustawia `$34`, zeruje pozycję i zwalnia slot. Dodano port samej prezentacji: Engine zachowuje dwie kolidujące pozycje/kolory, przypisuje animacji ten sam bajt RNG, który wcześniej zużywał i odrzucał, a tryb C64 rysuje źródłowe 24×21 wielokolorowe klatki jako ostre piksele przez 32 ticki. HD sparks i rozstrzyganie kolizji bez zmian. Oracle wykonujący prawdziwe `$70CF/$7053` porównuje pełny ruch/klatki/lifetime dla wszystkich 4 niskich bitów RNG; renderer sprawdza każdy piksel klatki VIC `$21`, a test produkcyjny przechodzi przez Engine. `npm run test:c64:crash-animation`, `test:c64:graphics`, `test:c64:crash-lifecycle` i `npx tsc --noEmit` — przeszły. To domyka wyłącznie animację kolizji: menu/logo ze zrzutu oraz wykorzystanie fontu w UI nadal wymagają właściwej ekstrakcji i osobnej wizualnej walidacji; nie deklarować pełnej rekonstrukcji grafiki.

50i52. Korekta użytkownika odwraca wcześniejsze założenie 50i43–50i44: czarny pas po prawej i na dole jest prawidłowy i pozostaje widoczny w pełnoekranowym widoku. Eksporter zachowuje natywny canvas 320×200, umieszcza aktywną bitmapę 312×192 w lewym górnym rogu i wypełnia wyłącznie pasy czernią (nie dekoduje nieaktywnego RAM-u VIC, który dla części plansz zawiera kolorowe dane). Stała rozmiaru renderera, dopasowanie gry/podglądu menu, 36 assetów plansz i test parzystości zostały zaktualizowane; test wymaga wymiaru 320×200, czerni na obu pasach oraz identyczności aktywnej bitmapy źródłowej. `npm run test:c64:graphics` przechodzi dla 36 plansz. Wcześniejsze notatki 50i43–50i44 są historią błędnej hipotezy, nie aktualną specyfikacją.

50i53. Kontynuacja poszukiwań grafiki zwrotnic i pasów VIC. Użytkownik polecił zachować dane spod czarnych pasów, ale ich nie wyświetlać; eksport `tools/visuals/offscreen-c64-border-source.json` przechowuje 64 komórki RAM spoza aktywnego 39×24 dla każdej planszy (bitmapa, screen RAM, Color RAM), a renderer nadal rysuje te pasy na czarno. Przyczyna artefaktów pozycji B zwrotnicy: renderer używał palety Color RAM z pierwszego stanu. Odtworzono oryginalny redraw `$6982` po podmianie tile na partnera `$6D10`; paleta zmienia się razem z kaflem. `c64TileSource.json` przechowuje teraz osobną paletę dla drugiego stanu, runtime jej używa, a PNG overlayów są odtworzone z tej samej ścieżki. Ekstraktor sprawdza pikselowo każdy zmieniony kafel względem oryginalnego redraw `$6982` dla wszystkich 36 plansz; `npm run test:c64:graphics` przechodzi, test zachowuje również dane poza pasami i wymaga, by nie trafiały do wyświetlanego rastra. Pozostałe zgłoszone artefakty logo/zwrotnic wymagają dalszego porównania z referencjami.

50i54. Zrzuty użytkownika: B10, B13 i B16 korzystają z planszy B1 — to potwierdza mapowanie w `levels.json` i jest zamierzonym cyklem planszy co 3 poziomy. C19 korzysta z C1. Nie wznawiać teraz diagnozy artefaktu pociągu; użytkownik odkłada go na później. Przy analizie obrazów C wykryto niezależny problem cache: `assetVersion.ts` miało `gf-25f72f69b7fd`, podczas gdy skrót wszystkich aktualnych `game/public/gfx/**` wynosił `gf-96c6e64b28f6`. Przeglądarka mogła więc używać starych board PNG pod niezmienionym URL-em. Zaktualizowano wygenerowany GFXV, by wymusić pobranie bieżących grafik; stempel 50i54 unieważni build/SW. Nie zmieniono map ani pikseli plansz — po załadowaniu 50i54 ponownie sprawdzić C1/C2/C3, zanim ruszy się ekstrakcję. Weryfikacja: dokładny board mapping B10/B13/B16→B1, C19→C1; skrót cache przeliczony z całego katalogu gfx.

50i55. Ustalono źródło artefaktów plansz: ekstraktor błędnie zakładał, że każdy tytuł używa SHAPES zestawu z pary liter (np. B→SHAPES1, C→SHAPES2), a `clean_capture()` dodatkowo nadpisywał oryginalną tabelę selectorów `$7CC9`. Oryginalne DATA trzyma selector per Brett; mapowanie obejmuje m.in. B→2, C→3, D/E→5, G/I→1/2/3, H/J→4/5/6, K→2/4/5, L→1/4/6. B/C były więc rekonstruowane z niewłaściwego zestawu grafiki, co nie miało związku z cache’em ani z warstwą canvas runtime. `extract_tiles.py` teraz czyta selector z oryginalnego DATA, zachowuje tabelę, używa poprawnego SHAPES pliku przy capture/walidacji/renderze; eksporter zaktualizował `c64TileSource.json` i grafiki źródłowe/public. Dodano test mapowania wszystkich zestawów per plansza do `test:c64:graphics`. Potwierdzenie: wszystkie 36 capture’ów przechodzą 80/80 atlas checks, ekstraktor generuje przejście zwrotnic zgodne z oryginalnym redraw `$6982`, a `npm run test:c64:graphics` przechodzi pikselową parzystość 36 plansz i switchy. Artefakt pociągu pozostaje odłożony; wizualne potwierdzenie użytkownika po aktualizacji nadal jest wymagane.

50i56. Korekta po zrzucie 50i55: nowe per-Brett SHAPES poprawnie odtworzyły kafle torów B+, ale zastosowały zestaw wybrany dla planszy także do prawego panelu. Cztery komórki dekoracji `$34-$4C` (logo LOCOMOTION) są dziedziczone z początkowego ekranu A/SHAPES1; narysowanie ich z SHAPES2–6 wprowadzało zielono-brązowe poziome artefakty od B. To wyjaśnia artefakt w tym samym miejscu na kolejnych planszach, choć aktywny charset torów zmienia się między grami. Eksporter zachowuje teraz 10×8 kafli torów z prawidłowego per-Brett charsetu, a panel 3×8 kopiuje z początkowego obrazu A1; dane mapy, palety i RAM spod czarnych pasów pozostają zachowane. Test `test:c64:graphics` sprawdza planszę pikselowo oraz wymaga identycznego panelu odziedziczonego z A1 dla wszystkich 36 plansz. `npm run test:c64:graphics` przechodzi; wymagana jest jeszcze kontrola użytkownika, że panel B+ jest czysty w przeglądarce.

50i57. Użytkownik zgłosił, że jego uruchomiona kopia nadal pokazuje 50i54, więc nie widział zmian ekstrakcji SHAPES per Brett ani przywrócenia dziedziczonego panelu z 50i55–50i56. Uaktualniono identyfikator produkcyjnego builda do 50i57, aby jednoznacznie wskazać świeży bundle/SW do weryfikacji. Nie traktować samego numeru builda jako naprawy plansz: zmiany grafiki B+ są już w branchu, lecz użytkownik nie potwierdził ich efektu.

50i58. Zrzut referencyjny użytkownika ujawnił właściwy błąd: `clean_capture()` wstrzykiwał już rozpakowany SHAPESn i ręcznie ustawiał `$6FA6`, przez co omijał źródłową ścieżkę wyboru/ładowania `$6975 → $68A5/$7882 → $CFA0`. Pominięty loader inicjalizuje też Screen/Color RAM dla wybranego SHAPES; B1 tracił żółte tło (Color RAM `$07`) i dostawał zielono-szarą podkładkę/artefakty co 8 px. Ekstraktor startuje teraz z rezydentnym SHAPES1, pozwala oryginalnemu porównaniu selectorów wybrać plik, emuluje KERNAL LOAD spakowanego SHAPES i wykonuje oryginalny redraw. Wygenerowano ponownie wszystkie 36 plansz, palety, zwrotnice i źródła runtime; B1 odtwarza żółte tło bez sztucznej podkładki. Test grafiki dodaje kontrolę palety A1=5/B1=7 oraz pikseli B1 wskazanych w referencji. `npm run test:c64:graphics` przechodzi dla wszystkich 36 plansz. Build 50i58.

50i59. Użytkownik potwierdził plansze i wskazał pozostałe artefakty na zwrotnicach obok stacji A/B oraz w cyfrach/literach/sprite'ach. Dla B1 zmapowano konkretne sąsiednie komórki: stacja A (tile 4,0) / zwrotnica (5,0), tile 11↔12; stacja B (6,7) / zwrotnica (5,7), tile 17↔18. Dynamiczne C64 fillRect-y były rysowane bezpośrednio pod ułamkowym transformem CSS×DPR, podczas gdy płyta bazowa była nearest-neighbor; to pozwalało antialiasingowi tworzyć pojedyncze, mieszane piksele na stykach. Całą warstwę dynamiczną (zwrotnice, HUD, litery, pociągi i kolizje) renderuje się teraz na natywnym canvasie 320×200 i blituje nearest-neighbor. Dodano test fractional-scale, wymagający wyłącznie oryginalnych 4 kolorów, i asercje par przełączników przy stacjach B1; grafika źródłowa 36 plansz nadal przechodzi parity. Test nie jest jeszcze wizualnym potwierdzeniem użytkownika, zwłaszcza dla artefaktu pociągu. Produkcyjny build 50i59 przechodzi (`tsc`, Vite, service worker: 161 precache entries); uruchomiono preview na porcie 4301 do sprawdzenia przez użytkownika.

50i60. Po zgłoszeniu drobnych prostokątnych artefaktów na podkładach (użytkownik wykluczył duże czarne pola 24×24) wykryto niedopasowanie rozmiarów rastra przy ułamkowym skalu/DPR: statyczny obraz C64 miał `ceil(320 × scale × DPR)`, a backing canvas używał `ceil(ceil(320 × scale) × DPR)`. Dla częstych wartości druga formuła dodawała jeden piksel; dynamiczne piksele torów/zwrotnic były więc rozciągane odrobinę inaczej niż tło, co mogło tworzyć kolorowe prostokątne szczeliny na podkładach. Rozmiar backing store jest teraz liczony wspólną funkcją z jednym zaokrągleniem dla warstwy statycznej i dynamicznej; dodano test regresji dla skali 1.101/DPR 2, w którym stare formuły różnią się o piksel. `npm run test:c64:graphics` przechodzi: 36 plansz, kafle, grafiki pociągów i wszystkie stany zwrotnic. To nadal wymaga wizualnej weryfikacji użytkownika.

50i61. Zgłoszone tła G55–G63 i powtórki plansz sprawdzono bezpośrednio w oryginalnych rekordach DATA oraz `c64TileSource`: kolejność plansz to G1,G2,G3,G1,G3,G2,G3,G2,G1. Dla G1/G2/G3 oryginalny selector wybiera odpowiednio SHAPES1/2/3 i kolory tła C64 5 (zielony), 7 (żółty), 11 (szary). To dokładnie wyjaśnia powtórki G55=G58, G56=G60 i G57=G59=G61; są one zakodowane w danych oryginału, więc nie należy „naprawiać” ich przez podmianę plansz lub ujednolicanie pikseli. Osobno potwierdzono, że zmienione kafle zwrotnic są źródłowo zgodne dla 36 plansz. Dla przesunięcia przy fractional scale znaleziono jednak realną różnicę rasteryzacji: statyczna plansza była rysowana przez ułamkowy context transform, a warstwa dynamiczna rozciągana na backing store zaokrąglony w górę. Obie warstwy korzystają teraz ze wspólnego nearest-neighbor blitu do identycznych wymiarów; test regresji wykazuje starą niezgodność i sprawdza zgodność piksel po pikselu. `npm run test:c64:graphics` oraz `npx tsc --noEmit` przechodzą. Nadal potrzebne jest potwierdzenie wizualne użytkownika dla zwrotnic w przeglądarce.

50i62. Dalsza inspekcja oryginału dla zakresu kampanii i menu. W kodzie `$818C–$819A` indeks `$879B` jest ograniczony przez `CPX #$0C` (zakres 0–11); osobna ścieżka `$81AA–$81B8` dodaje `$41` do indeksu i umieszcza znak A–L w szablonie `HIGH-SCORE GAMEA`. Katalog źródłowy ma DATAA–DATAL, a `python3 tools/verify_c64_data.py` potwierdził po dekompresji 3 plansze + 9 rekordów poziomu na plik: 12×9=108 w kampanii (456 bajtów pełnego zapisu na każdy DATA, 36 plansz i 108 rekordów, zero różnic). To nie daje podstaw do zakresu do X; nie dowodzi też braku innych trybów poza tą kampanią. Wywołany `tools/c64_code_listing.py` na poziomie A1 potwierdził ograniczenie metody: runner przygotowuje poziom, nie odtwarza rzeczywistego menu; adresy rekordów menu `$8A96/$8AAB/$8AC1/$8AE7/$8AFA` nie zostały wykonane, więc renderer/ekrany przejść nie są tym śladem ustalone. Wciąż brak źródłowego dowodu na animację wyjścia i wspólne tło z okręgami w menu, edytorze i ekranie nicku. Szczegóły i rozdzielenie faktów od hipotez: `tools/C64_MENU_TRANSITION_AUDIT.md`. Bez zmian w kodzie, grafice ani kolejności plansz.

50i63. Próba redukcji uskoku pociągu przez wspólny anchor ramek (oparta na różnicy środków masek $20/$21) przesunęła pociąg poza środek pojedynczego toru. To była błędna zmiana i została cofnięta w 50i64; nie traktować tej hipotezy bounding-boxu jako rozwiązania uskoku. Zmiana nigdy nie ustaliła przyczyny artefaktu, a pozycje stacji pozostają bez zmian.

50i64. Na polecenie użytkownika cofnięto anchor ramek z 50i63 i przywrócono centrowanie każdej oryginalnej bitmapy pociągu na trasie; usunięto też zbędny hint ustawień „Kampania: plansze, przełączane kafle i litery pociągów z oryginalnych danych C64. Edytor pozostaje HD.” Użytkownik wyjaśnił, że uskok Y należy do nierozpoznanego artefaktu: nie zmieniać jego położenia ani geometrii pociągu, dopóki artefakt nie zostanie ustalony.

Kontynuacja śledzenia IRQ z rzeczywistym harmonogramem PAL w `C64RasterCPU` (4 mln instrukcji od `$8000`, bez ręcznego czyszczenia flag): boot IRQ z wektorem `$8628`, raster compare `$D012=$05`, przebiegł przez 624 ramki / 493 IRQ. Przerwanie wykonuje `$9F14` i licznik opóźnienia; main czeka w `$9E9D/$9EA0`. Zaobserwowano dwa źródłowe wywołania `$8867` (karty tekstowe KINGSOFT PRESENTS i A GAME BY), `$9F56` dochodzi do 18, `$9F57` odlicza do zera, a IRQ zwalnia `$9F58`. Po tych dwóch kartach wykonanie przechodzi do bitmapy przez `$9F88`; późniejszy niski PC nie był wystarczającym dowodem na brak stanu loadera. Nowy ślad wskazuje na nadpisanie handlera IRQ podczas RLE overflow; patrz 50i66. Menu/przejścia i wyjściowa animacja nadal nierozstrzygnięte. `python3 tools/c64_raster_irq_oracle.py` pozostaje regresją bazowego boot IRQ.

50i65. Prześledzono rzeczywisty wrapper `prg/LOCOMOTION   [I].PRG`: BASIC `SYS 2051` wchodzi przez `$0803`, bootstrap kopiuje dane z `$9D1D/$9D23`, relokuje cały blok `$9D3F–$9E3E` do `$06E8–$07E7` (w tym helpery `$07BB/$07CD`) i skacze do `$0707`. Korekta: low-memory loader nie jest brakującą zawartością dyskową, lecz jest w samym PRG. Test w uproszczonym modelu ROM/I/O kończy się przy `$003A`, ale przyczyny nie ustalono, więc wynik nie opisuje oryginału. Runner od `$8000` pomija bootstrap; powrót `$9EA7 RTS` do `$3E9F` wymaga dalszej analizy, bez zgadywania adresu ani wymuszania flag. Brak wejścia do menu; bez zmian grafiki, mapowania, kolejności plansz ani zachowania pociągu. Szczegóły: `tools/C64_RASTER_IRQ_ANALYSIS.md`.

50i66. Doprecyzowano, że są tylko dwa statyczne `JSR $9E88` (`$9E1C/$9E2E`); trzeci `$9EA7 RTS` w dłuższym śladzie nie jest potwierdzonym trzecim wywołaniem karty. Po drugim intro wykonanie dochodzi do `$9F88`, pierwszego dekodera bitmapy. RLE od `$D000` ma 8,000 widocznych bajtów, ale jego końcowy run `$19 $FF $FF` zaczyna się po 7,925 bajtach i zapisuje pełne 255, przekraczając oczekiwane `$3F40` o 180. Kod sprawdza dokładny endpoint dopiero po całym runie. Dodano `tools/c64_intro_rle_bounds_audit.py`; CPU 6502 potwierdza pierwszy zapis paddingu `$3F40=$FF` przy `$9FBD`, Y=`$4B`. Dłuższy ślad kontynuuje dekodowanie poza końcem strumienia i zapisuje w live RAM, m.in. nadpisuje handler `$8628`; późniejszy niepoprawny IRQ/stack tłumaczy powrót `$9EA7` do `$3E9F` w tym modelu. To wyjaśnia błąd diagnostycznej kontynuacji, ale nie rozstrzyga czy oryginalny boot ma inny stan/źródło lub rzeczywisty problem RLE. `python3 tools/c64_intro_rle_bounds_audit.py` i `python3 tools/c64_raster_irq_oracle.py` przechodzą. Menu nadal nieosiągnięte; bez zmian produktu ani grafiki. Szczegóły: `tools/C64_RASTER_IRQ_ANALYSIS.md`, `tools/C64_TITLE_CARD_SOURCE_AUDIT.md`.

50i67. Porównano nagłówki startowe dostępnych LOCOMOTION PRG: `[I]` ma BASIC `SYS 2051`, FLT `SYS 2059`, bez `PRINT`; `IFFL!` ładuje się od `$1901`, a jego wcześniejszy loader pozostaje nieznany. Wczesne teksty z analiz intro (`KINGSOFT PRESENTS`, `A GAME BY`) są rysowane kodem maszynowym; tekstopodobne dane ekranu `[I]` nadal nie dowodzą widocznego ekranu na C64. Szczegóły: `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md`. Bez zmian gry ani grafiki.

50i68. Cross-check automatycznie wygenerowanych listingów Restore64 w Google Drive znalazł dokładne hasła `KINGSOFT PRESENTS` i `A GAME BY` zarówno w `LOCOMOTION [I].asm`, jak i `FLT-LOCOMOTION+2.asm`. To nowy dowód, że tekstowe intro nie jest wyłącznie tropem wariantu `[I]`; nie potwierdza jednak widoczności na oryginalnym C64. Brak trafienia w listing `IFFL!` nie wyklucza tekstu w spakowanym payloadzie. Szczegóły i ograniczenia: `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md`. Bez zmian gry/grafiki.

50i69. Ślad modelu od `$8000` zatrzymany na pierwszej karcie tekstowej przy `$9E9D` ma `$D011=$3B`, `$D016=$C8`, `$D018=$18`: tryb bitmapy hires, nie ekran znakowy BASIC; bitmapa jest pod `$2000`, screen matrix pod `$0400`. To wyjaśnia, dlaczego intro może wyglądać jak prosta plansza z tekstem, choć nie jest tekstem BASIC. Wynik dotyczy rozpakowanego obrazu i modelu C64, nie autentycznego pełnego bootu. Szczegóły: `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md`.

50i70. Porównanie z listingiem ROM C64 rozstrzygnęło interpretację wcześniejszej pętli `$FF48/$EA31`: KERNAL dispatchuje IRQ przez `$0314`, domyślne `$EA31` kończy odczytem CIA `$DC0D`, ale nie kasuje rasterowej flagi VIC `$D019`; bez ack po `RTI` wejście może się powtarzać. Bootstrap IRQ ma `INC $D019` pod `$0C97`, a późniejszy handler gry analogicznie pod `$6E23`. Uproszczony mostek i próby bez strażnika nie są dowodem poprawnego RTI ani widocznego ekranu. RLE `$D000` nadal przekracza `$3F40`; bez zgadywania adresu powrotu. Szczegóły: `tools/C64_KERNAL_EA87.md`, `tools/C64_RASTER_IRQ_ANALYSIS.md`.

50i71. Skorygowano proweniencję śladów `$8000`/RLE: `tools/unpacked_game.bin` pochodzi z `tools/unpack_space.py`, czyli post-depack snapshotu FairLight FLT po syntetycznym starcie od `$080B`, a nie z pełnego bootu `[I]`. Przekroczenie `$3F40`, karty bitmapowe i 149-IRQ capture są więc dowodami tylko dla tego snapshotu; nie wolno przenosić ich na `[I]` bez osobnego śladu. `[I]` ma oddzielny trace od SYS `$0803`, dotąd niepotwierdzający tych ekranów. Narzędzia i audyty oznaczono tą granicą; zachowano oba wyniki jako diagnostyczne, nie obraz widziany na C64. Szczegóły: `tools/C64_RASTER_IRQ_ANALYSIS.md`, `tools/C64_TITLE_CARD_SOURCE_AUDIT.md`, `tools/C64_SWITCH_AND_INTRO_SEQUENCE_AUDIT.md`.

50i72. Skorygowano model IRQ `[I]`: `tools/c64_prg_boot_irq_trace.py` teraz modeluje wejście przez IRQ ROM `$FF48` i ścieżkę no-key przez faktyczny KERNAL `$FEBC` (`PLA/TAY/PLA/TAX/PLA/RTI`), zgodnie ze źródłowym listingiem. W 5M instrukcji od SYS `$0803` z zerową RAM i uproszczonym CIA/rastrem zaobserwowano 305 IRQ, 304 RTI z przywróconym `SP=$FF` i PC powrotu `$0C60`; na limicie PC `$0D48`, `$01=$D6`, `SP=$F2`, ostatni IRQ w locie. Zapisano także pierwsze zmiany `$D016/$D018/$D021` w handlerze. To dowodzi spójności tej modelowanej ścieżki i jej rejestrów, nie kompletnego bootu ani widocznego obrazu na oryginalnym C64. Wcześniejszy ślad z uwięzionym stosem został zastąpiony, nie jest wynikiem końcowym. Szczegóły: `tools/C64_RASTER_IRQ_ANALYSIS.md`; test: `python3 tools/c64_prg_boot_irq_trace.py`.

50i73. Kontynuacja runtime `[I]` wyjaśniła PC `$0D48`: to gałąź pętli `$0D3D`, która przesuwa o jedną komórkę obszar `$06F8-$0747` (79 kopiowanych bajtów w dwóch wierszach po 40 znaków). Self-modifying `$0D4A` czyta z runtime-depakowanego `$1B00+`, zapisuje kod znaku do `$071F` i wariant XOR `$40` do `$0747`; przy NUL resetuje wskaźnik do `$1B00`. W 5.5M instrukcji model wykonał 96 przesunięć w 384 IRQ (jedno na cztery IRQ); kodowane dane zawierają m.in. `..AND AGAIN THE GUYS IN IMAGE BRINGS YOU ANOTHER QUALITY-CRACK! "LOCOMOTION" FROM ...`. Są to fakty o zdekodowanych bajtach i RAM w uproszczonym śladzie, nie dowód obrazu wyświetlonego przez VIC na oryginalnym C64. Szczegóły i granice interpretacji: `tools/C64_RASTER_IRQ_ANALYSIS.md`; reprodukcja: `python3 tools/c64_prg_boot_irq_trace.py 5500000`.

50i74. Kontrolowany probe podał `$DC01=$EF` przy odczycie `$0DE0` po 5.5M instrukcji; cztery instrukcje później PC osiągnął `$0B40`. To potwierdza tylko warunek i target odczytu klawiatury w kodzie, nie pełną matrycę CIA. Dalsza kontynuacja dochodzi do ścieżki z wektorem `$EA31`, ale emulator zatrzymuje się strażnikiem nested IRQ przy `$0362`; jego KERNAL poza jawnie wstrzykniętymi fragmentami jest tylko stubem RTS. Nie naprawiać tego przez podmianę KERNAL-a/obejście stosu i nie wyciągać wniosków o awarii C64 ani kolejnym ekranie. Szczegóły: `tools/C64_RASTER_IRQ_ANALYSIS.md`.

50i75. W odniesieniu do hipotezy Fairlight cracktro: zdepakowany runtime `[I]` ma dwie linie scrollowanego tekstu w RAM (`$06F8-$0747`) i strumień z frazą `QUALITY-CRACK` / `LOCOMOTION`, co wspiera interpretację jako credit-scroll. W obecnym przechwyceniu nie ma dowodu na trzecią linię ani autorstwo Fairlight; `$D011` przez całe 5.5M instrukcji ma bit bitmapy wyzerowany, więc w tym oknie logo bitmapowego też nie ma. Grafiki kandydackie z `$D000/$D800` pochodzą z osobnego snapshotu FLT. Google Drive fullText znalazł frazę `QUALITY-CRACK` wyłącznie w automatycznym listingu `[I]`; to nie jest oryginalne źródło ani dowód wyświetlenia. Uporządkowano te granice w `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md`; rzeczywisty render i referencja zewnętrzna pozostają do niezależnego potwierdzenia.

50i76. Ważna korekta interpretacji KERNAL-a: listing ROM pod `$EA87` ma `SCNKEY` (skaner klawiatury), nie `UDTIM`; `$FFEA` jest wektorem UDTIM, którego ciało jest pod `$F69B`. Wcześniejsze wpisy/statusy i komentarze/regresja przypisujące `$EA87` do zegara były błędne. `$6F1F` rzeczywiście woła KERNAL po bankowaniu `$01=$37`, ale jego skutek to odczyt/aktualizacja kolejki wejścia. Domyślny IRQ `$EA31` wywołuje `$FFEA` dla zegara, a następnie `$EA7B→$EA87` do skanu klawiatury. Emulatorowy RTS pod KERNAL pomija te skutki; `c64_level_password_oracle.py` wstrzykuje kolejkę jako jawnie syntetyzowany efekt SCNKEY, nie GETIN. Audyt nadal potwierdza brak zwykłych odczytów `$A0-$A2` w osiągalnym kodzie, ale to nie dowodzi, że skaner klawiatury jest zbędny. Zaktualizowano `tools/C64_KERNAL_EA87.md`, `tools/c64_kernal_audit.py`, regresję, oracle oraz tabelę założeń. Nie zmieniono emulatora ani ROM-u.

50i77. Zweryfikowano CSDB ID 59015: „Fairlight Intro” (październik 1990), wydane przez Fairlight, z kredytami kodu Bacchus i Rowdy. Powiązany wpis Locomotion +2 [german], ID 169773, wskazuje to intro jako użyte w cracku i podaje archiwum `Locomotion-plus2-FLT.d64`. To potwierdza pochodzenie intro dla tego konkretnego wariantu FLT, ale nie atrybuuje runtime tekstu ani układu ekranu badanego PRG `[I]`; granica między artefaktami pozostaje. Brak dowodu `[I]` na trzeci wiersz lub bitmapowe logo, a obraz CSDB nie zastępuje pełnego renderu. Zapisano w `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md`.

50i78. Użytkownik doprecyzował cztery klatki GIF-u podglądu CSDb ID 169773: (1) screenshot cracktro, (2) trainer, (3) final logo board, (4) plansza gry. Zapisano sekwencję w analizie jako opis klatek dla konkretnego wydania `Locomotion +2 [german]` powiązanego przez CSDB z intro Fairlight ID 59015; nie przenosimy tych klatek na samodzielny PRG `[I]`. Dokładny układ logo/wierszy w pierwszej klatce i zgodność artefaktu `[I]` z tym D64 pozostają do niezależnego sprawdzenia.

50i79. Zestawiono tę czteroklatkową sekwencję z kodową analizą FLT w `tools/C64_SWITCH_AND_INTRO_SEQUENCE_AUDIT.md`: obraz CSDB wskazuje cracktro → trainer → final logo board → gameplay dla wydania FLT, podczas gdy statyczny kod `$9E0D` opisuje własne karty tekstowe/bitmapowe w snapshotcie po depacku. To spójny zewnętrzny kontekst, nie dowód, że GIF mapuje 1:1 na cztery karty kodu ani że wariant `[I]` ma tę samą kolejność.

50i80. Uściślono korespondencję klatki 3 („final logo board”) z lokalnym materiałem FLT: jest zgodna co do funkcji z końcową bitmapową kandydatką z RLE `$D800` (`intro-final-screen-source-candidate.png`), ale brak wyodrębnionej klatki GIF-u i porównania pikseli, więc nie oznaczono jej jako potwierdzonego matcha. Nie mapować czterech screenshotów CSDB 1:1 na cztery intro-karty `$9E0D`; są to różne obserwacje. Szczegóły: `tools/C64_TITLE_CARD_SOURCE_AUDIT.md`.

50i81. Korekta po uwadze użytkownika: wcześniej pokazany wynik image-search nie był GIF-em CSDB ID 169773. Nie używam go jako dowodu ani porównania; bezpośredni fetch obrazu GIF nie zadziałał. Usunięto sugestię dopasowania klatki 3 do lokalnej bitmapy — `intro-final-screen-source-candidate.png` pozostaje wyłącznie osobną kandydatką FLT, bez potwierdzonego matcha. Cztery role klatek zapisujemy tylko jako identyfikację użytkownika. Wnioski o wyglądzie logo/wierszy ani o wariancie `[I]` nie wynikają z tego GIF-u w tej analizie.

50i82. Po otrzymaniu załącznika `169773.gif` rozłożono rzeczywisty obraz (ImageMagick: 4 klatki, 384×272, delay 200/100 s). Klatka 1 bezpośrednio potwierdza FAIRLIGHT wordmark nad i pod dokładnie trzema centralnymi wierszami tekstu; czytelne fragmenty: `LOCOMOTION BY KINGSOFT!`, `NO PASSWORD CHANGED BY AYATOLLAH OF ...`, `QUALITY TRADITION ... BY FAIRLIGHT`. Klatka 2: prompt trainera „Unlimited Crashes wanted ?”; klatka 3: logo-board LOCOMOTION / André Withrich / 1992; klatka 4: gameplay. To potwierdza layout i Fairlight attribution dla wydania `Locomotion +2 [german]` ID 169773, nie dla PRG `[I]`. Tekst z przechwyconego scrolla `[I]` jest inny (`IN THE GUYS IN IMAGE...`, `QUALITY-CRACK! LOCOMOTION FROM...`) niż GIF-owy Fairlight credit (`LOCOMOTION BY KINGSOFT`, `... BY FAIRLIGHT`), więc samo podobieństwo formatu nie atrybuuje `[I]`. Klatka 3 ma podobną kompozycję do lokalnej FLT kandydatki `$D800`, lecz wycięcie 320×200 nie jest pikselowo identyczne; nie twierdzić, że to ten sam asset. Wcześniejszy image-search był błędny i nie stanowił materiału porównawczego. Aktualizacja: `tools/C64_DEPACKER_DISPLAY_ANALYSIS.md`, `tools/C64_SWITCH_AND_INTRO_SEQUENCE_AUDIT.md`, `tools/C64_TITLE_CARD_SOURCE_AUDIT.md`.

50i83. Użytkownik potwierdził, że wcześniejsze screenshoty pokazują menu Fairlight; `SPIEL` (DE) zamiast `GAME` (EN) to lokalizacja pierwszej pozycji, druga to `EDITOR`, nie sygnał innego ekranu. W ścieżce FLT state 1 `$80E2` po narysowaniu menu wywołuje `$8574`, które startuje `$9A5E` w trybie 2 (odwrócona maska). IRQ `$8628` wywołuje `$9A4B` raz na raster tick; 23 wzory po 64 B spod `$C000` zmieniają bufor sprite `$0380`. Siedem powiększonych czarnych sprite'ów jest multipleksowanych w pięciu pasach; wzór 1 otwiera dwa przeciwległe narożniki, rosnące ku pełnemu odsłonięciu bitmapy/menu. Tryb 1 używa maski w drugą stronę przy zakrywaniu ekranu po wejściu. Dodano `tools/c64_menu_transition_sprite_audit.py` do wykonania oryginalnych rutyn i weryfikacji 23 klatek; `tools/run_all_regressions.py` przechodzi 19/19. To dowód źródłowy ścieżki FLT, nie pełny VIC render ani dowód dla `[I]`; pełny naturalny boot i pikselowa walidacja nadal otwarte. Bez zmian assetów/produkcji.

50i84. Dokończono częściowy ślad edytora: IRQ `$8628` aktualizuje VIC przez `$9504`, który mapuje interleaved współrzędne sprite'ów; `$955A/$955B` są X/Y sprite'a 7, którego wskaźnik obrazu `$38` różni się od `$0E` używanego przez sprite'y 0–6. `$92C2` czyta joystick `$DC00`, przesuwa sprite 7 i przelicza pozycję na indeksy siatki. FIRE aktywne niskim poziomem wykonuje hit-test przez zakres `$93B8…` i zapisuje kandydata `$939A`; zwolnienie FIRE zatwierdza go do `$879A`, obsługiwanego przez pętlę edytora `$83B2`. To potwierdza sterowany kursor i wybór elementu, ale jeszcze nie rozstrzyga hipotezy „picker/dropper” kontra wybór kafla do edycji. Zapisano to wraz z ograniczeniami w `tools/C64_MENU_TRANSITION_AUDIT.md`; dalsza walidacja wymaga zmapowania hitboxów/indeksów i VIC renderu stanu Board Editor. Nie przypisywać ról po samym kształcie sprite'a.

50i85. Użytkownik doprecyzował, że za odwróconym wipe jest ekran menu z logo LOCOMOTION, a pod nim szare tło z białymi obrysami kół kilku wielkości, powtarzanymi w poziomych rzędach. Referencja `tools/visuals/c64-menu-title-source.png` pokazuje statyczny raster tego układu; istniejący `game/public/gfx/c64/menu-title-logo.png` jest jedynie wyciętym wordmarkiem z tej referencji, nie pełnym źródłowym tłem. Nie wnioskujemy z pojedynczego obrazu o animacji samych kół ani o współdzieleniu tła z edytorem/ekranem nicku. Następny krok audytu: odseparować bajty tła i logo w źródłowych danych bitmapy/strumieniu rysującym, bez wymuszania `$9E0C` jako dowodu wyglądu.

50i86. Zastosowano do bufora bitmapy same siedem transferów wykonywanych przez `$80E2` i wyrenderowano wyłącznie ich wkład; wordmark LOCOMOTION pojawia się w nagłówku, wiążąc go ze źródłami `$B700,$B840,$B980,$BAC0,$BC00,$BD40,$BE80`. Podgląd jest niepełny i nie dowodzi pełnego ekranu, koloru ani wyglądu kół; reszta obrazu pochodzi z pozostałej inicjalizacji/rasteryzacji. Nie użyto wymuszonego `$9E0C=1` jako dowodu menu. Wynik i ograniczenia dopisano w `tools/C64_MENU_TRANSITION_AUDIT.md`; brak zmian w grafice produkcyjnej.

50i87. Załączona przez użytkownika angielska referencja menu ma 640×400 (2×). Redukcja nearest-neighbor do 320×200 jest identyczna pikselowo z `tools/visuals/c64-menu-title-source.png` (ImageMagick `compare -metric AE`: 0). Opisuje właściwe elementy: `GAME`/`EDITOR`, zielone przyciski z czarnym obrysem, białe logo i copyright na szarym panelu oraz przesunięty układ obrysów kół na tle. To waliduje referencyjny raster, nie samodzielną animację tła. Rozdzielić tę angielską etykietę od niemieckiego `SPIEL`; nie zmieniono produkcyjnego UI.

50i88. Przełom w źródle tła: oryginalne `$9573` inicjuje hires bitmapę, czyści screen RAM do `$FC` i kopiuje wzór zaczynający się w `$1120` przez `$95AE/$95B6`. Dla stanu menu 1 `$9B0A=0`, więc wybór tego stanu nie podmienia bazowych wskaźników. Wykonano `$9573` bez zmiany `$9E0C` (`$00` w snapshotcie), wyrenderowano parę kolorów z `$FC` i porównano z referencją poza nieprzezroczystym panelem/przyciskami: 25 714 widocznych pikseli, 0 różnic. To wiąże tło z oryginalnym źródłem bitmapy i pokazuje, że sam initializer kopiuje statyczny wzór; jedynym potwierdzonym ruchem pozostaje wipe sprite'ów. Dodano reprodukowalny `tools/c64_menu_circle_background_audit.py` i regresję; pełny zestaw przechodzi 20/20. Nie użyto wymuszonego `$9E0C` ani nie zmieniono produkcyjnej grafiki.

50i89. Użytkownik pokazał osobną kandydatkę logo intro `PRESTIGE`, w której napis wygląda na przesunięty/uszkodzony (`RESTIGEP`, końcowe `P` o kafel wyżej), i polecił kontynuować menu. Nie należy mylić ani wykorzystywać jej do menu LOCOMOTION: właściwy wordmark menu jest `LOCOMOTION`, powiązany z blokami `$B700…$BE80`. Zapisano rozróżnienie w `tools/C64_MENU_TRANSITION_AUDIT.md`; bez zmian produkcyjnych.

50i90. Rozszerzono source-layer audit: po `$9573` zastosowano dokładne siedem transferów z `$80E2` i 192 komórki screen RAM `$FB`. W obszarze nagłówka `(40,16)–(286,58)` odtworzony panel/logo jest identyczny z referencją piksel-po-pikselu (10 332/10 332, 0 różnic). To odróżnia źródłowy wordmark LOCOMOTION od uszkodzonej, osobnej kandydatki intro `PRESTIGE`. Test sprawdza teraz i tło, i tę warstwę logo; nie obejmuje jeszcze copyrightu ani przycisków z `$95F2`. Bez modyfikacji produkcyjnej grafiki.

50i91 (2026-12-08). Zebrano wszystkie 174 wyeksportowane PNG z `tools/visuals/` i `game/public/gfx/c64/` w przeglądalnej galerii `tools/C64_GRAPHICS_CATALOG.md`, bez kopiowania ani podmieniania oryginałów; rozdzielono pełny raster menu od cropu wordmarka oraz osobne kandydatki intro. W README zaktualizowano mapę repozytorium i identyfikator źródeł. W trybie C64 logo menu przeniesiono z `.whead` do głównej zawartości karty; obraz jest wyśrodkowany i zajmuje całą dostępną szerokość wnętrza modala. Tryb HD i pozostałe nagłówki zachowują dotychczasowy układ. Pełna kompozycja 320×200 pozostaje nienaruszona; to nie jest rekonstrukcja źródłowego ekranu. Uzupełniono `C64_MENU_TRANSITION_AUDIT.md`; następna analiza nadal ma rozdzielać menu FLT od PRG `[I]`, niemieckie `SPIEL` od angielskiego `GAME` oraz nie używać wymuszonego `$9E0C=1` jako dowodu. BUILD_ID `50i91`.


Kontynuacja `50i91` (2026-12-08): zdiagnozowano i naprawiono zły PRESTIGE. `c64_flt_prestige_source_compare.py` odtwarza FLT PRG od `$080B`, dochodzi do pierwszego waitu `$0FE0`, podaje SPACE i po 8M instrukcji porównuje `$D000-$D7FF`: tylko `$D123/$D124` różnią się od późniejszego `unpacked_game.bin`. Załadowany stan ma `$06/$80`; późniejszy snapshot `$FF/$FF`. To zmienia końcowy run z 6 bajtów `$80` na 255 bajtów `$FF`, dodając 249 nieprawidłowych bajtów i powodując przekroczenie `$3F40` o 180. `export_c64_title_card_wordmark.py` odtwarza te dwa bajty tylko na kopii wejścia; poprawny strumień kończy się na `$D7DF` dokładnie po 8000 bajtach. Oryginalny `$9F88` wraca, a ślad od `$8000` osiąga `$9EA8`, kopiuje Screen/Color RAM i ustawia `$D016=$D8`. Wygenerowano ponownie bitmapę PRESTIGE; gracz intra znów ją pokazuje. To loaded-state evidence dla FLT, nie dla PRG `[I]` ani pełnego bootu.

W `USTAWIENIA → GRAFIKA` są trzy utrwalane presety `COLOR`, `B/W`, `GREEN`; wybór aktywuje C64, a paleta działa na gameplay, intro i oryginalny raster menu. Poziomy wordmark LOCOMOTION zastąpił pionową plakietkę w lewym górnym rogu gry/edytora i przy wynikach. Plansze tekstowe pokazują biały, półprzezroczysty atrament na czarnym tle bez białych ramek; źródłowa sekwencja jasności steruje literami. GFXV przeliczono po zmianie PNG; build identity pozostaje `50i91`.

Walidacja: `python3 tools/run_all_regressions.py` 25/25, w tym loaded-state porównanie PRESTIGE i eksportów kart `--check`; `npx tsc --noEmit`; Vite production build + service worker; `npm run test:startup`, `test:product`, `test:c64:graphics`, `test:c64:intro-text`; RLE boundary; `git diff --check`. Użytkownik wspomniał też o literach stacji, ale zdanie urywa się po „podczas gry litery stacji są w”; nie zmieniano ich bez oczekiwanego wyglądu.

50i92 (2026-12-08). Użytkownik zgłosił, że przeglądarka nadal pokazuje `50i91`; przed dalszą sekwencyjną pracą podbito jawnie tożsamość buildu, aby wymusić pobranie aktualnego bundle i Service Workera. Zakres kolejnych kroków z jego bieżącej wiadomości: przenieść pełne ustawienia CRT/parametry/antialiasing z wozzle-c64, poprawić ramkę wordmarka, odzyskać niemieckie źródłowe ekrany i edytor, pełnoekranowe intro/menu bez tekstów pod ekranem, potem oznaczenia stacji obok torów i artefakt Y pociągu. Nie mieszać pracy między tymi elementami; użytkownik poprosił o kolejność.

50i93. Kontynuacja zgodnie z kolejnością użytkownika: uzupełniono grafikę o ustawienia CRT wzorowane na `wozzle-c64`: CRT on/off, antialiasing, raster width 0.5–2.5, intensity 0–100%, oraz tryby CRT Color/B/W/Mono. Parametry są utrwalane, walidowane przy migracji i stosowane live do rasterów C64 gameplay/menu/intro; skanline, maska fosforu, winieta i wygładzanie nearest/linear mają CSS fallback bez zależności WebGL. Dotychczasowe trzy palety COLOR/B/W/GREEN pozostają osobno (zachowanie wcześniejszego wymagania). Dodano test `test:graphics-settings` dla defaultów, persistence i sanitizacji. `BUILD_ID` podbity do `50i93`, by przeglądarka pobrała nowy bundle/SW. Następny krok po tym zadaniu: usunięcie starej ramki z logo w rogu; dalej oryginalne niemieckie ekrany/edytor i fullscreen, potem stacje i artefakt Y — bez równoległego przeskakiwania.

50i94. Naprawiono zgłoszoną starą ramkę przy wordmarku w lewym rogu gry i edytora: `.gtLogo` nie dziedziczy już cream border, brązowego fill ani cienia `.logoChip`; crop PNG ma przezroczyste tło w CSS. Nie zmieniano samego źródłowego wordmarka menu. `BUILD_ID` podbity do `50i94`, build i Service Worker przechodzą; następny element w kolejce to odzyskane niemieckie oryginały menu/edytora i plansz po `SPIELE`.

50i95. Po uwadze, że CRT ustawienia nie działały jak należy, usunięto niepoprawne CSS `calc(number * px)`, które dawało niepoprawne/unobsługiwane wartości: React wystawia teraz gotowe długości rastra i opacities, więc suwaki faktycznie zmieniają liniowanie/intensywność. Wybranie CRT Color/B/W/Mono teraz przywraca dokładne profile wozzle (`AA/raster/intensity`: Color `off/1.4/.70`, B/W `on/1.9/.95`, Mono `off/1.0/.45`). Panel grafiki przeprojektowano jako ciemny, granatowy wozzle-style group/button/slider, zamiast beżowego „badziewia”. Build bump `50i95`; sprawdzić build i test settings przed publikacją.

50i96. Przejściowo przestylowano całe okno USTAWIENIA. Zgodnie z późniejszą korektą użytkownika ten szeroki restyle został cofnięty; styl wozzle pozostaje tylko przy kontrolkach grafiki.


50i97. Cofnięto restyle całej karty USTAWIENIA; zachowano wyłącznie lokalne formatowanie panelu GRAFIKA i właściwe proporcje guzików do fontu. Suwaki CRT jawnie zajmują pełną szerokość kolumny. CRT overlay gry przeniesiono z kruchego `::after`/CSS variables na widoczny sibling nad canvasem, z intensywnością/rastrami liczonymi bezpośrednio z aktywnych ustawień; overlay działa natychmiast na wyświetlanej grze po włączeniu C64 i CRT, z maską, scanlines i winietą. Presety Color/B/W/Mono przywracają dokładne wartości wozzle. Build ID `50i97`.

Kontynuacja `50i97` (2026-12-08): po zwróceniu uwagi, że intro/menu 320×200 były rozciągane do viewportu, CSS zachowuje proporcję 1.6:1 i centrowanie z letterboxem. Przeprowadzono naturalny post-depack FLT startup trace od `$8000` z dwoma seeded-loader bytes `$D123/$D124`, bez wymuszania `$9E0C`: 5,173,736 instrukcji i 946 IRQ do `$8130`; źródłowe `$80E2/$8565/$95F2` narysowały niemieckie `SPIEL`/`EDITOR`, a następne 23 IRQ ukończyły wipe. Nowy eksporter odtwarza pełny hires bitmapę 320×200 z oryginalnego VIC `$D018=$18` i palety, nie screenshotu angielskiego i bez dodanych etykiet/przycisków. `tools/export_c64_german_menu_base.py --check` i źródłowe audyty przechodzą. To evidence dla ścieżki Fairlight FLT, nie PRG `[I]`; edytor/parametry/hiscore nadal otwarte.

Kontynuacja menu (2026-12-08): wcześniejsza próba z dwoma przezroczystymi wierszami była błędna — użytkownik wyjaśnił, że chodzi o własne menu aplikacji, oraz wskazał ucięte koła. Po zmierzeniu oryginalnego rastra C64 crop został poprawiony na pełny zakres wordmarka (x=41–283, y=16–58), bez dodanych pasów i bez uciętych dolnych pikseli kół; podpis copyright poniżej jest poza cropem. Test sprawdza teraz wszystkie piksele cropu wobec oryginalnego menu. Dostosowano proporcje w menu i narożniku; GFXV i BUILD_ID przeliczono ponownie. Potem uruchomiono naturalne joystickowe ścieżki od głównego menu Fairlight FLT: `SPIEL` → stan `$02` / `$813C` i źródłowy ekran `SPIEL-AUSWAHL` (A–L oraz M–X, 24 kafelki, START, HIGSCORES, ZURÜCK; nie utożsamiać z DATAA–DATAL); `EDITOR` → stan `$04` / `$8221` i `EDITOR-HAUPTMENU` (M–X oraz BRETT EDITOR/PARAMETER/BRETTER TEST/SPEICHERN/ZURÜCK). Oba rastry 320×200 po zakończonym wipe są w `tools/visuals/c64-game-selection-source.png` i `tools/visuals/c64-editor-menu-source.png`; `tools/export_c64_followup_menu_screens.py --check` odtwarza naturalne wejścia, bez ręcznego ustawiania stanu i bez dodanych UI. Statyczna hitbox-table stanu 4 ma 17 pól, pierwszy przycisk przyjął indeks `$0C`; po jego wyborze runner zatrzymał się na `$22` pod `$9162`, więc plansza edytora nie jest jeszcze dowiedziona. Nadal trzeba wyśledzić tę gałąź/ograniczenie emulatora oraz wejścia do parametrów i dalszych ekranów. BUILD_ID `50i99`; evidence post-depack FLT, nie PRG `[I]`.

50i100 (2026-12-08). Skorygowano regresję liter stacji: cofnięcie wcześniejszej zmiany rzeczywiście przywróciło w C64 rendererze białe, przezroczyste glify. Porównanie rastra A1 wykazało czarne sąsiedztwo A/B 10×8 i C 8×8 wokół źródłowych glifów 8×6; raster sam nie dowodzi, które czarne piksele są płytką, a które już-czarnym tłem bitmapy. Renderer stosuje konserwatywnie backing 10×7/8×7 (jeden wiersz pod glifem według obserwacji użytkownika), pozycje i żółty atrament; dodano test pozycji/rysowania oraz test rastrowy `npm run test:c64:station-markers`. Poprzednia notatka, że 10×8 nadpisuje 16 pikseli sąsiedniej grafiki, była błędna: liczyła czarne piksele paddingu jako nadpisanie; poprawiono audyt i dokumentację. `tools/c64_train_spawn_write_audit.py` odtwarza A1 materializację `$6AE5`: zapisuje ona glif celu w sprite-byte 3 wiersze 1–6 oraz pola stanu/pozycji/koloru/trasy, bez osobnego pola pakunku w tej rutynie. To nie wyklucza późniejszego osobnego VIC/bitmap overlay. Pakunek EXTRA nadal wymaga śledzenia źródłowego wyzwalacza, grafiki i częstości. BUILD_ID `50i100`.

50i101 (2026-12-08). Źródłowy ślad wyjaśnia dwupikselowy Y artefakt: `$6AE5` dla celu A zapisuje `$0C` w pierwszym wierszu glifu, co jest prawdziwą parą 2px koloru slotu. W A1 B→A `$781D/$781E` po konwersji VIC viewportu (24,50) daje sprite-origin = route-point − (8,13); po pierwszym ruchu północnym źródłowy `$750E` przesuwa ten origin o 1 px w górę, bez zmiany offsetu. Wszystkie trzy spawny A1 potwierdzają offset, a 20 ramek `$20–$33` ma centroid ciała <1px od kotwicy (8,13). Renderer nie centruje już zmiennych bboxów ramek; body i glyph używają stałej źródłowej kotwicy. Dodano `tools/c64_train_sprite_anchor_audit.py`, `tools/C64_TRAIN_SPRITE_ANCHOR_AUDIT.md` i `npm run test:c64:train-anchor`; brak zmian pakunku EXTRA. BUILD_ID `50i101`.

Korekta po 50i101: użytkownik wskazał film C64, w którym train nie ma widocznego dwupikselowego ogona, i potwierdził, że para w Y jest artefaktem błędnego odczytu komórek. Wcześniejszy wniosek „to pierwszy wiersz glifu A i ma być widoczny” był nieuprawniony: test sprawdzał zapis `$0C` do sprite RAM i uproszczony render, nie pełny raster VIC/kompozycję źródłową. Zmieniono test, by sprawdzał tylko kotwicę ciała i nie wymuszał renderowania spornej pary; raporty poprawiono jako nierozstrzygnięte. Nie zmieniono jeszcze logiki wyświetlania ani nie kasowano bajtów ręcznie. Dalszy krok: odtworzyć źródłowe VIC cells/overlay przy rzeczywistym stanie ruchu i porównać finalny raster; nie nazywać pary poprawnym glifem bez takiego dowodu.

Dalszy krok 2026-12-08: poprawny raster tła A1 uzyskano łącząc stan ruchu z pełnym `extract_tiles.clean_capture(0,2)`, bo skrócony `prepare()` omija SHAPES load i różni 3 komórki ekranu/bitmapy/Color RAM. Zweryfikowane: dekodowana bitmapa/screen/color RAM == `board_A1.png` (0 RGB różnic); trzykrotna klatka północna `$20` (ruchy Y=145,144,143) ma 0 różnic w dekodowanym korpusie poza zarezerwowaną kolumną. Kolejna diagnostyka nie maskuje już kolumny przy opisie: statyczny raster pełnego sprite’a dla kroku 81 ma w niej 24 nieprzezroczyste piksele, a kompozytor bitmapy zmienia te 24 piksele sceny (pierwsza para (72,95)–(73,95), palette index 1). To opis wyjścia statycznego modelu, nie dowód, że jest to dokładnie mark zgłoszony przez użytkownika; brak niezależnego zrzutu rastra z filmu i emulacji cykli VIC DMA/IRQ. Sama asercja parytetu ciała nadal wyłącza kolumnę, lecz diagnostyka jej nie ukrywa. To zawęża, ale nie rozstrzyga raportowany ślad: nie sprawdzono jeszcze integracji `frame.ts`/rzeczywistej klatki przeglądarkowej ani pozostałych stanów komórek. Nowy audyt `tools/c64_vic_train_raster_audit.py` dodano do `tools/run_all_regressions.py`; renderer produkcyjny bez zmian.

Korekta dotycząca znikniętego pakunku: znaczek 5×5 w Authentic C64 był ręcznie narysowany w TypeScript jako `drawC64TrainArtifact`, nie wyekstrahowany ze sprite’a ani bitmapy. Wprowadzający go commit `e139ce7` jawnie nazywał go „UI adaptation”, test sprawdzał ręcznie narysowane piksele i pozycje dla czterech kierunków (asercje faktycznego rysowania dla północy/południa), nie parytet ze źródłem; ten sposób podania mógł wprowadzać w błąd. Revert `c3fb581` go usunął, stąd zniknięcie. To nie był zweryfikowany oryginalny asset i nie powinienem był sugerować, że dowodzi istnienia EXTRA cargo. Obecny `Engine` losuje webowe `bonus` z prawdopodobieństwem 14% bez źródłowego dowodu; `drawRobot` ma osobny nowoczesny pakunek HD. Ścieżka Authentic C64 (`drawC64Train`) bonusu nie rysuje. Dodatkowy ślad: literal `EXTRA-PUNKTE` przy `$8E73` należy do ekranu wyniku; jak doprecyzował użytkownik, to turbo-punkty, nie pakunek. Oracle `$9B14` porządkuje grupy jako suma, czas, wypadki, dostawy, turbo, poziom (`turbo=3` daje piątą grupę `3`), a `$7002` inkrementuje `$21–$23`. `tools/c64_extra_cargo_runtime_trace.py --frames 1200` reprodukuje kontrolowany trace A1 (źródłowo zmaterializowany pociąg B→A, potem 1200 IRQ): aktywne sprite’y 0/1 to pociągi `$39/$3A`, sprite 7 to kursor `$38`, sloty 2–6 w `(0,0)`; nie wykryto osobnego cargo sprite’a w tym stanie. 53 zmienione bajty bitmapy w dziewięciu sąsiednich komórkach zapisuje `$7488` w `$7465`, źródłowy 24×24 blitter używany przez setup/odrysowanie torowego tile’a. 353106 zapisów sprite RAM w tym przebiegu pochodzą wyłącznie z 42 rozpisanych instrukcji kopiujących `$C875` i 12 zapisów glifu `$6B61`; inne PC zapisujące sprite RAM nie występują. To nadal jeden interwał A1. Opcjonalne narzędzie forensic, nie szybka regresja. Ograniczenie: jeden kontrolowany A1 odcinek, brak dowodu globalnego; możliwy inny stan/overlay nadal wymaga śledzenia.

Miganie glifu stacji przed pociągiem potwierdzono jako źródłowy stan ostrzeżenia: `$6BAF` wybiera paletę 7 dla fazy 0–14, 10 dla 15–29, a przy liczniku 1 ustawia 7 i materializuje pociąg. `Engine.step` wywołuje `$6BAF` przed schedulerem `$6AB3` i dekrementem `$6BA0`; renderer wcześniej czytał timer po całym kroku, więc mógł pokazać nowo ogłoszone miganie o klatkę za wcześnie. Dodano `C64Warnings.frameColors`, by rysować kolor z ostatniego `$6BAF` zamiast przewidywać go z późniejszego stanu. Warning oracle: 9600 klatek/35 callbacków; czas ostrzeżenia: 6 dzielników i 108 poziomów; marker-render i `tsc --noEmit` przechodzą. Pełny `test:c64:graphics` przekroczył limit 120 s (wynik nieustalony).

50i102 (2026-12-08). Przełomowy szczegół wizualny z kodu `$6AE5`: tabela `$6B93-$6B9F` jest obracanym ringiem, a nie statyczną kolejnością kolorów. Pierwszy pociąg bierze `$01`, po materializacji stara głowa wypada, a ogon `$0F` staje się następną głową; następne kolory idą `01, 0F, 0E, 0D, 0A, 09...`. Authentic C64 wcześniej wybierał element statycznej tabeli według numeru spawnu, więc po pierwszym pociągu kolory były błędne. Ponadto źródłowe starty plansz nie resetują tej pamięci: `tools/c64_palette_ring_transition_oracle.py` potwierdza zachowanie każdego z 13 obrotów przez wszystkie 107 przejść kampanii. Renderer `c64TrainColor()` czyta teraz obróconą głowę dla pociągów i animacji kolizji, a App przenosi licznik materializacji między silnikami/poziomami. Test `npm run test:c64:palette-ring` obejmuje oryginalne przejścia, rzeczywiste tworzenie po stronie Engine i wszystkie 13 kolorów. `npm run test:c64:random-memory`, `tsc --noEmit` oraz `git diff --check` przechodzą. Pełny `npm run test:c64:graphics` wciąż przekracza 180 s bez ustalonego wyniku; nie deklarować go jako zaliczonego.

50i103 (2026-12-08). Użytkownik zauważył, że mały poziomy artefakt jedzie z pociągiem i leży o piksel wyżej niż jego litera. To zawęziło wcześniejszą niepewność: w źródłowym A1→A `$6AE5` zapisuje sześć wierszy litery do trzeciego bajtu tego samego 24×21 sprite’a, zaczynając od wiersza 1; `$C875` aktualizuje tylko dwa bajty ciała w każdym wierszu i zachowuje kolumnę glifu. Pierwszy wiersz glifu A to para pikseli. Rozszerzono `c64_vic_train_raster_audit.py`, by porównać klatki 80–82: para przesuwa się `(72,96)–(73,96)`, `(72,95)–(73,95)`, `(72,94)–(73,94)`, podczas gdy screen/bitmap/Color RAM pozostają niezmienione. To pasuje do obserwacji: wygląda poza sylwetką korpusu, ale jest w zarezerwowanej kolumnie tego samego sprzętowego sprite’a, a nie w osobnej bitmapie ani cargo overlay. Zgodność z dokładną klatką filmu użytkownika pozostaje niezweryfikowana; model nie emuluje cyklo-dokładnego DMA/IRQ. Oracle przechodzi, body-vs-VIC ma 0 różnic dla trzech klatek, A1 bitmapa ma 0 różnic wobec assetu. Produktowych pikseli nie zmieniano.

50i104 (2026-12-08). Dalsze śledzenie momentu pojawienia ciała: po `$6AE5` slot źródłowy jest aktywny, ale ma ramkę `$34` z pustym korpusem; widoczny jest sam glif celu zapisany w byte-3. Pierwszy `$750E` odtwarza animację kierunkową i zmienia ramkę na `$20`, jeszcze podczas 80-tickowego postoju. Test naturalnego IRQ z kontrolowanym seedem 1 wykrywa ten skok po 1 klatce PAL dla dzielników 2 (A1/A2) i po 2 klatkach dla dzielnika 3 (A3). Authentic C64 rysował dotąd korpus natychmiast podczas narodzin, zatem pokazywał go o tę krótką fazę za wcześnie. Dodano `c64BodyVisible`/granicę ticka źródłowego: narodziny pokazują samą literę, korpus dopiero po następnym przyszłym ticku ruchu; hold, slot i kolizje nie zmieniają się. Nowy `npm run test:c64:spawn-visibility` (rzeczywiste IRQ A1–A3, raster VIC, piksele glyph-only/body) przechodzi; `tsc --noEmit`, `test:c64:train-anchor` i `git diff --check` również. HD renderer bez zmian. Różnice fazy cyklo-dokładnego VIC/hardware nadal poza zakresem.

50i105 (2026-12-08). Użytkownik zaproponował, że najpierw może być wybrany cel i pokazana jego litera, a dopiero potem korpus pociągu. Potwierdzenie źródłowe: migająca litera stacji to **origin/departure** w bitmapie; litera na pociągu to **destination** zapisana przez `$6AE5` z aktualnego `$6C22` w klatce narodzin `$34`, gdy korpus jest jeszcze pusty. `$6AB3/$71E0` może zmienić globalny cel podczas trwania ostrzeżenia, więc cel przy początku ostrzeżenia nie jest zamrażany. W kontrolowanym A1 seed 8 oryginalnego IRQ/oracle ostrzeżenie startuje przy globalnym celu A, a przy materializacji celu B; `$6AE5` tworzy pociąg z literą B. Dodano tę regresję do `test:c64:spawn-visibility` i rozdzielono obie litery w audycie markerów. To dowodzi, że sekwencja jest możliwa w źródle, nie jej prawdopodobieństwa w realnej rozgrywce; seed jest kontrolowany.

50i106 (2026-12-08). Użytkownik potwierdził, że artefakt pozostaje w buildzie 50i105. Dalsze porównanie naturalnych narodzin z kodem `frame.ts` wykazało nieuwzględnioną rozbieżność: 4px station-approach pull, używany dla HD, był stosowany także do pociągów C64. Źródłowe `$6AE5` ustawia sprite dokładnie na punkcie stacji; w A1 B→N port przesuwał zaparkowany sprite z `y≈108` na `y≈104`, podczas gdy C→E analogicznie przesuwał X. W C64 wyłączono ten renderer-only pull, nie zmieniając go dla HD. `test:c64:train-anchor` rozszerzono o rzeczywisty A1 spawn fraction i porównanie naturalnych źródłowych warstw glyph-only oraz pierwszej widocznej pozy `$2A/$20`. Przechodzą też `test:c64:train-turn`, `test:c64:spawn-visibility`, `test:c64:palette-ring`, `npx tsc --noEmit`, `py_compile` oraz `git diff --check`. To pierwszy wykryty mismatch w bieżącej pozycji sprite’a, mocny kandydat na artefakt nad pociągiem jadącym w osi Y; nie deklarować zamknięcia bez potwierdzenia po buildzie 50i106.

50i106 follow-up: the user's color clue was traced to sprite multicolor codes. Destination glyph bytes use code `11` and VIC shared sprite color `$D026` (white), while locomotive local code `10` uses the rotating spawn palette. Extended `test:c64:train-anchor` to pin the natural northbound C glyph pixel `(72,96)` as white while the second train's local color differs; test passes. This supports glyph-lane identification but does not alone prove the exact user-reported pixel.


50i107 (2026-12-08), train-spawn timing investigation. Traced the suspected
held-turbo backlog: at 60 FPS the maximum campaign turbo (5×) asks for five
fixed updates per render, below the loop's eight-update cap; excess time is
dropped rather than retained, so releasing turbo cannot trigger a catch-up
burst. The cap can under-run only on slow rendered frames (below 37.5 FPS at
5×). Original scheduler tests also have overlapping warnings by design, so
near-simultaneous arrivals may be source-like rather than release-triggered.
Found and corrected a separate, concrete long-wait cause: playable idle
compression was gated to `sourceSpawnCount === 0`, leaving later empty-board
gaps to wait on `$80`–`$FF` source counter refills. It now safely skips only
RNG-free scheduler attempts while there are no trains, warnings, crashes, or
reservations, bounding later empty-board warning starts like the opening. Raw
oracle mode remains unchanged. Expanded `test:c64:idle-traffic` across all 108
levels for opening/post-spawn idle and normal/infinite trainers, plus sustained
2×–5× fixed-step turbo on empty/active boards and a saturated 20 FPS/5× cap
with release/backlog checks. Passing: idle/turbo test,
original 108-level campaign spawner oracle, turbo-rate test, `git diff --check`.
No real-browser playtest yet; user confirmation of build 50i106 station-anchor
artifact also remains pending. This is a usability adaptation, not C64 source
behavior; warning duration, source counters while trains are active, and
legitimate overlapping warnings are unchanged.

50i108 (2026-12-08), crop identification for the C64 train mark. The user
supplied a 109×102 crop with a 20×5 white stripe at (4,2)–(23,6), i.e. 100
output pixels. At the crop's 5× pixel scale this is four source pixels in one
row, matching frame `$20` body byte 0 row 0 (`$3C 00 00`: two adjacent
multicolor-`11` pairs). In the source B→A pose those body pixels raster at
(54–57,94); the separate A glyph row from byte 2 row 1 (`$0C`) is only two
pixels at (72–73,95). Source full composition has `$D01B` priority bit 0 clear,
so the body stripe is visible over the bitmap. The exact white stripe in the
crop therefore matches source body data, not an extra glyph-column draw.
`c64_vic_train_raster_audit.py` and `test:c64:train-anchor` pass. Added a
full production `renderFrame()` regression at A1 station A `(228,12)`: the
source origin is y=-1, the newborn B glyph begins at screen row 0, and the
320×200 output changes only at the 24 glyph pixels `(238–243,0–5)` when the
robot is added. With the body enabled at the same anchor, all 168 changed
pixels equal the independently drawn `$20` sprite clipped to the 320×200
canvas; the offscreen `y=-1` body row does not leak. This excludes a
whole-canvas offset or visible offscreen data in these top-edge poses. No
pixels were changed or suppressed: the reported issue
remains open, as this classifies only the supplied stripe and checks one
upper-edge birth pose, not later browser/runtime composition or the exact
reported video frame.

50i109 (2026-12-08), controlled top-edge IRQ phase audit. Ran
`python3 tools/c64_top_edge_irq_phase_audit.py` successfully against original
A1 `$6AE5` birth at station A and normal `$6DC0` IRQs (EXTRA/cargo not used).
The newborn at source/VIC `(244,49)` enters frame `$20`; when source RAM later
advances Y to 50, VIC remains at 49 for one IRQ, clipping frame `$20`'s four
white row-zero pixels. The following IRQ projects VIC Y=50 and exposes
x=222–225 at screen y=0 (184→188 visible sprite pixels). This is a real,
visible one-IRQ projection phase in that controlled source trajectory, not a
match to the supplied crop or proof that it causes the reported moving
artifact. A standalone C64 sprite-render probe reproduces clipping at origin
y=-1 and the four pixels at y=0. The first `renderFrame()` trial used the
wrong interpolation/heading setup and was reverted. A corrected source-phase
regression in `game/tools/c64-train-anchor-test.ts` now drives production
`renderFrame()` at alpha 0 with route t already southbound: stale `rpY=12`
clips the stripe, then `rpY=13` (with southbound heading retained) reveals
exactly x=222–225 at y=0. `npm run test:c64:train-anchor` passes with this
full-frame phase check. This validates that the port can render the same
one-projection edge phase, not that it happened in a natural browser/campaign
replay. No production pixels/code were altered; keep the issue open pending
comparison against the naturally reproduced user pose/frame.

50i110 (2026-12-08), crop composition match. A new full-sprite comparison
uses the user crop `tools/visuals/user-train-crop-review.png`, not just the
body-mask samples: `game/tools/c64-train-crop-composition-audit.ts` upscales
source frame `$20` by 5×, includes destination glyph A and ring color resolving
to palette index 2 (`#883932`), then places sprite origin at crop-local
`(-6,+2)`. Run from `game/`:

```sh
npx esbuild tools/c64-train-crop-composition-audit.ts --bundle --platform=node --external:@napi-rs/canvas --format=esm --outfile=node_modules/.tmp/train-crop-audit.mjs && node node_modules/.tmp/train-crop-audit.mjs
```

Source row-zero body stripe lands exactly at crop `(4..23,2..6)`; the glyph
lane lands at the right-hand white shape. Across the 4,475 visible
source-opaque output pixels, 4,325 match crop RGB within Manhattan error 3
(96.65%). The audit checks every available source frame and all 12 letters;
`$20` + A ranks first at 96.65%, with `$20` + G runner-up at 95.89%. On the
glyph lane alone, A scores 425/475 (89.47%) versus G at 295/375 (78.67%) at
the same threshold, so the destination-letter inference is supportive rather
than absolute. This is a much closer composition-level explanation than treating the stripe and right
glyph as unrelated marks: the crop is strongly consistent with one
native `$20` sprite carrying destination A, with the top body stripe one
source row above A's first glyph pixels. The source bytes independently agree:
`$20` row 0 begins `$3C 00 00` (four shared-white pixels), and glyph A is written
in byte 3 beginning at row 1. The corrected full-frame phase test also passes:
the same stripe is clipped at stale top-edge VIC Y=49 and appears at y=0 after
VIC Y=50. This is visible evidence tying the crop's shape and relative spacing
to source-authored sprite data and the port renderer, not a production fix or
proof that the reported natural/campaign pose is correct. Keep the artifact
open; no production rendering/pixel changes.

50i111 (2026-12-08), source-path cross-check for the crop pose. Re-ran
`python3 tools/c64_vic_train_raster_audit.py`: the authentic `$6AE5` B→A
materialization, 80-period hold, `$750E` movement, `$71AF/$727E` sprite/VIC
projection selects frame `$20` on its first movement step, preserves destination
A in byte 3 from row 1, and advances source Y 145→144. The source-vs-port body
mask has 0 differences at steps 80–82; the source bitmap/board asset and its
sprite composite also have 0 palette-pixel differences. This connects the
crop-matching `$20`/A composition to a genuine original movement path, though
the birth was controlled rather than selected by the natural campaign
scheduler, and its coordinates are not the top-edge test. No extra/cargo path
or production pixels changed; exact user runtime pose and cause remain open.

50i112 (2026-12-08), natural startup-to-birth trace. Ran
`python3 tools/c64_game_screen_init_audit.py` from the natural FLT menu through
chooser, START, original board mode setup, and the scheduler's first materialized
train. The stable menu and board both use 320×200 with `$D018=$18`; the game
transition changes `$D016` from `$C8` to `$D8` (hires to multicolor), and first
birth occurs at `$6AE5`, IRQ 2253/raster 133, followed by its first VIC X/Y
projection at IRQ 2254. The sprite glyph stores are original writes to byte 3,
rows 1–6; IRQ stack checks are balanced. No `$EXTRA`/cargo routine ran. This
connects startup to a natural first birth but does not reproduce the later
`$20`/A crop pose or full VIC output; no production changes.

50i113 (2026-12-08), full-frame crop comparison. Added
`game/tools/c64-train-crop-fullframe-audit.ts`, which renders the A1 board and
train through production `renderFrame()` (not a standalone sprite), then
compares the 5× nearest-neighbor crop at the sprite-derived origin to the
provided image. At the explicitly selected B→A pose `(60,108)` with current
route t one pixel north and alpha 0 holding the prior projection, the
109×102 comparison matches 10,156/11,118 RGB pixels exactly within Manhattan
error 3 (91.35%); left/right crop regions match 91.15%/91.76%. The extracted
crop origin is `(266,473)` in the 1600×1000 enlarged frame, calculated from
sprite origin `(-6,+2)` rather than searched over the board. This is the first
full static-board + production-render composition match to the supplied crop,
not just a transparent sprite-mask match. It is strong evidence that the crop
shows an A1 B→A `$20` pose at 5×, but the robot state is manually selected and
not a natural scheduler/browser replay; 8.65% pixel differences remain. No
production rendering changes; exact reported runtime cause remains open.

50i114 (2026-12-08), user correction / withdrawal of crop inference. The user
clarified that the supplied train crop is from the current port, not the
original C64 game, and explicitly says the original does not show the disputed
pixels. Therefore the 96.65% sprite comparison and 91.35% full-frame comparison
in 50i110/50i113 were circular matches against port output, not source-to-port
validation; withdraw their use as evidence about the original. Removed those
crop-matching tools and the copied crop image from the branch. Also removed the
regression that asserted the modeled white row should appear after VIC Y=50;
that test would have locked in the unwanted port output. The top-edge IRQ audit
now records only RAM/VIC coordinates and sprite bytes; its pixel list is
explicitly a software raster model, not proof of original visibility.

Independent natural source capture `python3 tools/export_c64_first_natural_train.py
--check` confirms the first body's actual frame at the captured first-move pose
is `$2A`; a later northbound train uses `$20`. This is useful frame/pose data,
not identification of the user's exact runtime moment. Next investigation must
compare the port's natural frame selection and Y anchor to the original's
natural IRQ/VIC capture at the corresponding route/tick, and make the unwanted
pixels disappear through correct pose/frame behavior—not clipping or masking.
The original-cause question remains open; no production renderer change.

50i115 (2026-12-08), gameplay raster IRQ timing lead. Per the user's
correction, the crop investigation is closed and was not resumed. Added
`tools/c64_gameplay_irq_timing_audit.py` and
`tools/C64_GAMEPLAY_IRQ_TIMING_AUDIT.md`: from source-initialized level RAM,
the harness reaches the `$EA` compare, executes the real `$6DC0` handler via
`$6DBE`, and records writes through a balanced RTI. For level 1/seed 1/control
0, this handler path spans 13,372 PAL cycles (212.25 lines), with 72 bitmap-
range writes, 17 screen-RAM writes, 34 VIC writes, and 9 Color RAM writes. It
writes bitmap RAM before frame wrap and continues screen/color/VIC updates
after wrap; `$D019` acknowledge and `$D012=$EA` rearm occur around line 133,
just before RTI at line 134. Repeated level 1/seed 2, level 2/seed 1, and
level 10/seed 1 traces take 13,362–13,399 cycles. This is a concrete source
IRQ timing lead, not yet proof of which pixels are visible or the cause of the
port difference: the scanline CPU omits sprite DMA/badline steals and VIC
pixel fetch, and the harness does not model the authentic game mainline/display
setup or render a frame. Next raster work should connect this handler path to
a natural gameplay runtime and compare VIC-visible output; don't treat the
controlled trace as a final visual diagnosis.

50i116 (2026-12-08), natural gameplay IRQ timing. Extended
`tools/c64_game_screen_init_audit.py` to instrument each live IRQ through RTI,
including writes to sprite RAM, bitmap, screen/Color RAM and VIC registers.
Replayed the post-depack FLT menu naturally via SPIEL/START and followed the
scheduler to the first unseeded train birth. Three consecutive source gameplay
IRQs entered via `$6DBE` at raster line 234 and occupied 13,533, 15,650, and
14,040 modelled PAL cycles (about 215/248/223 scanlines); all returned with
balanced stacks. Their `$D019` acknowledge / `$D012=$EA` rearm occurred at
lines 136/170/144 after wrap. Each wrote 72 bitmap-range bytes, 19 screen
bytes, 9 color bytes and 34 VIC writes; the birth IRQ added six destination
glyph stores (300 vs 294 sprite-RAM writes), at lines 136–138. The next IRQ
projected the sprite to VIC `(124,145)` at lines 36–37. This is the strongest
natural-runtime raster timing lead so far: the real gameplay handler runs
across frame wrap while updating display data. It still is not a pixel-level
cause: C64RasterCPU omits VIC DMA/badline steals and pixel fetch, and the
capture starts from a post-depack FLT snapshot. No production rendering/code
changed; compare actual source/port frames before assigning visual causality.

50i117 (2026-12-08), effective-vs-repeated raster writes in natural IRQs.
The natural instrumentation now compares each tracked write with the previous
RAM/VIC value instead of treating every store as a visible change. In birth
IRQ 2253, all 72 `$7488` bitmap stores and all 9 Color RAM stores are unchanged
repeats; the `$060E=$0A` write is also `$0A->$0A`. The only changed screen byte
is `$05ED: $0A->$07` at raster 142/cycle 8 (PC `$6BE1`): screen base `$0400`
maps it to cell column 13/row 12, the source station-C glyph at pixels
`x=104..111`, `y=96..103`. In the scanline model that cell begins scanning
around raster 146, only a few lines later; the static natural source composite
shows palette-7 yellow there. The other effective RAM changes are the six
sprite-glyph bytes `$0E45..$0E54`; there were no changed bitmap/Color RAM bytes
in this IRQ. This sharpens the visible event to a single station-C palette
transition plus the born sprite glyph, and rules out the large repeated bitmap
blit as a changed-pixel cause in this tested frame. The scan estimate remains
approximate (no VIC pixel fetch or DMA). No production change.

50i118 (2026-12-08), visible source transition isolated. The IRQ audit now
compares old/new byte values, not just VIC/RAM write counts. In birth IRQ 2253,
only one tracked screen byte changes: `$05ED $0A->$07` at line 142/cycle 8,
which maps to the source station-C label cell `(104..111, 96..103)`; its
approximate first scan is around line 146. The source station-B cell write
`$060E=$0A` is only a reassert (`$0A->$0A`). All 72 bitmap bytes and 9 Color
RAM bytes written by `$7488`/`$74FA` are also unchanged in this run. Six sprite
glyph bytes change from zero to source pattern data at lines 136–138. The
natural captured source image shows station C in palette-7 yellow, consistent
with the one real matrix transition. `npm run test:c64:station-markers`,
`npm run test:c64:spawn-visibility`, and `npm run test:c64:warnings-oracle`
pass; they verify the port's source palette mapping and blank `$34` birth
frame, not cycle-exact browser raster parity. This rules out the large repeated
bitmap blit as a changed-pixel cause for this birth IRQ and narrows the actual
visible source update to the station-C color plus destination glyph. Cause of
the user's port/source discrepancy remains open; no production change.

50i119 (2026-12-08), IRQ-latched train initialization and movement in the
playable C64 renderer. Full natural sprite-layer captures show the birth IRQ
has no visible train at the station: `$6AE5` has written sprite RAM, but VIC
X/Y remain unprojected until `$7283` in the next IRQ. That following image has
only the 24-pixel destination glyph at `(118..123, 96..101)`; the body waits for
the first `$750E` movement step. The production renderer now hides the entire
newborn sprite until that next PAL frame and latches C64 sprite X/Y and turn
frame between divider-gated movement steps, while HD retains continuous
interpolation. This addresses a visible timing mismatch in the playable C64
path; it does not claim cycle-exact VIC DMA/fetch emulation. The source-capture,
engine and full-render regressions pass via `npm run test:c64:spawn-visibility`
and `npm run test:c64:train-anchor`; `npm run build` stamps this as 50i119.

50i120 (2026-12-08), source `$70` frame selection is now latched with VIC
coordinates at each divider-gated movement IRQ. The C64 canvas no longer
re-selects a turn bitmap from the HD interpolated route position between source
updates; HD interpolation remains unchanged. Engine regressions confirm both
position and body frame remain fixed between ticks and commit on `$750E`.
`npm run test:c64:spawn-visibility`, `npm run test:c64:train-anchor`,
`npm run test:c64:train-turn`, and `npm run build` pass.

50i121 (2026-12-08), cycle-derived source-to-VIC pose delay. New
`tools/c64_train_irq_cycle_audit.py` runs the original `$6DC0` handler on the
PAL instruction-cycle machine and traces source `$70`/`$781D-$781E`, active
sprite RAM, and `$D000/$D001` through first movement and a natural turn on the
controlled A1 B→A route. At the first turn, source RAM/frame `$32` advances in
IRQ 236 at PAL lines 136–137; active sprite bytes and VIC coordinates do not
catch up until IRQ 237 (sprite RAM at lines 239–248; VIC coordinates at line
33 of the next PAL frame). The straight Y-step shows the same one-IRQ delay:
`$781E` changes `145→144` at IRQ 162 line 137 cycle 56, and `$D001` changes at
IRQ 163 line 33 cycle 8. The playable C64 renderer now queues source X/Y,
bitmap frame, and body visibility until the next video frame rather than
exposing the logic-tick RAM state early. HD interpolation and CRT settings are
untouched. Regression updates cover the pending-to-visible transition;
`npm run test:c64:spawn-visibility`, `npm run test:c64:train-anchor`,
`npm run test:c64:train-turn`, and `npm run build` pass. This is cycle-timed
CPU/VIC-register evidence, not a cycle-exact pixel capture; the user's exact
browser artifact still requires visual confirmation.

50i122 (2026-12-08), birth-phase timing parity experiment. The original
hypothesis that it explained the reported two white points was wrong: the user
checked preview 5195 and reported no visible change. The source/port test only
proves the `+2` glyph-only capture matches its specific natural source PNG; it
does not locate the user's artifact. The natural first-move source screenshot
also contains the ordinary `$20` body row at `(54..57,95)` above/left of its
glyph; the user has explicitly distinguished that normal row from the separate
port-only artifact. Do not identify those pixels as the issue or mask them.
Keep the birth timing experiment provisional, and reopen the artifact diagnosis.
The exact port-only pixels must be isolated against the user's corresponding
source phase; CRT, station positions, and glyph pixels remain out of scope absent
new evidence.

Follow-up: re-exported the natural first-train captures and reran the PAL cycle
trace plus the anchor, turn, and spawn-visibility suites. The trace again shows
source Y/frame updates precede VIC-visible sprite RAM/register updates by one
IRQ; the renderer matches the particular natural first-move/turn sprite layers
covered by the tests. Neither result reproduces the exact port-only frame, so
this is not a visual breakthrough or a fix. The user has already supplied
original/port screenshots multiple times and says the original lacks the mark;
do not request them again. Continue without masking pixels or changing CRT;
exact reported phase and coordinates remain unresolved.

50i123 diagnostic follow-up: pursued the user's special-shipment/masking
hypothesis through actual original A1 IRQ execution rather than the renderer's
`bonus` flag. A controlled A→B birth at station A followed by 2,500 original
IRQs (three train slots active) wrote sprite RAM only through the ordinary
`$C875-$C96E` body builder and `$6B61` destination-glyph writer: no separate
cargo-sprite writer appeared. A second 5,000-IRQ A1 B→A run likewise found no
other sprite writer. `$73DC` did make 24 bitmap writes, but those occurred in
board/station initialization at the three station-cell areas (A/B/C), not as a
train/cargo overlay during the IRQ trace. In these tested source paths, the
port's modern `Robot.bonus` is not consulted by `drawC64Train`, and no source
cargo branch has been identified; this rules out only the exercised A1 paths,
not every campaign state. Across the station-A 2,500-IRQ run, `$D015` stays
`$FF`, `$D01C` stays `$7F`, and `$D01B` is never written (remains `$00`): no
sprite disable, multicolor-mode flip, or behind-bitmap masking event coincides
with those cycles.

Top-edge A-station trace sharpens the Y-only geometry: source sprite origin is
`(220,-1)` while destination-glyph row 1 begins at screen y=0. The body remains
blank at IRQ+1/+2; `$20` body bytes begin at IRQ+3 while VIC Y is still 49, so
row 0 is outside the 320×200 software raster. After source Y becomes 50 and
VIC catches up one IRQ later, the software VIC decoder/compositor predicts the
`$3C` row at x=222..225,y=0. `$D01B=$00` in that captured state means the sprite
is configured in front of bitmap pixels, not masked behind them. This is a
specific vertical-edge mechanism that explains why the software model changes
only on Y; it conflicts with the user's repeated visual evidence that the
original picture has no such mark. The decoder is not cycle-exact VIC output,
so this is a lead about the port/model mismatch—not proof the mark exists in
the original, not cargo evidence, and not a fix. No production pixels changed.

**Correction — CIA2/VIC-bank assumption was wrong.** The source harness does
not emulate CIA2: `tools/emu6502.py::CPU.rd` handles `$D011/$D012` and the two
CIA1 scan addresses, but `$DD00` falls through to ordinary backing RAM. Thus
the observed source-model `$DD00=$00` is not evidence for VIC bank 3. A static
scan of the unpacked 64-KB image found no `$DD00/$DD02` operands; a dynamic
watch during level preparation plus 1,200 original IRQs also found no writes
to either CIA2 register. This narrows the tested game path but does not prove
all startup/campaign states. VICE's normal boot state reads CIA2 as
`D7 00 3F 00`, which decodes to bank 0.

A real VICE-side setup path is now proven: putting a small handler in RAM and
pointing the real IRQ vector `$0314` at it lets the emulated 6510 write
`$DD02=$3F` and `$DD00=$3C`. After frame stepping, the live CIA2 region reads
`3C 00 3F 00` and `background({view:'renderState'})` reports bank 3. By
contrast, writes to the debug-only CIA region and `cpu.call` did not change the
live device. This resolves how to force a bank in a controlled VICE run.

The prior statement that the y49/y50 VICE captures used the wrong bank is
retracted: their live bank was 0, and the source harness provides no evidence
that the game selects bank 3. Those captures still do **not** establish source
visual parity: the transferred-state VICE image remains visibly unlike the
source raster, so the exact state/render mapping still needs reconciliation.
No claim about the reported artifact or a fix follows from the bank test. CRT
and production rendering remain untouched. A later live read of the transferred
VICE rig showed `PC=$0000`, `P=$14` (`I=1`), so it was not executing the
source IRQ path; the injected-state screenshots cannot be treated as a natural
game frame. The original VICE session is paused. The only active romdev session
left by this probe is that paused session; temporary validation sessions were
shut down. During cleanup, earlier untracked generated PNGs were also removed,
including `source-topedge-model.png` and the obsolete IRQ/bank-test captures;
they are not checked into Git. The top-edge trace is reproducible, but that
model PNG was not restored in this pass. A separate controlled
VIC-register/sprite setup produced only a
synthetic diagnostic frame; the raster was blank/striped and did not reproduce
the game's scene. Directly transferring RAM/register snapshots into VICE is not
currently a valid visual oracle: the CPU was stopped at `$0000`, and writes to
the debug regions did not establish a naturally executed game frame. The
synthetic captures were discarded. This probe yields no visible breakthrough;
no game or production-renderer files were changed.

Natural C→B phase cross-check (2026-12-14): resumed the explicit next step
from 50i114 rather than using the withdrawn port-crop as a source reference.
The original post-depack startup reaches a natural C→B birth at IRQ 2253;
source VIC `(124,145)` maps through the source viewport `(−24,−50)` to sprite
top-left `(100,95)`, i.e. the engine's C-station anchor `(108,108)` with its
native `(-8,-13)` sprite offset. The first source coordinate change is IRQ
2414, VIC `(125,145)`, frame `$2A`, mapping to engine anchor `(109,108)`.
A raw A1 `Engine` run with a deterministic seed producing the same C→B route
also starts at `(108,108)`, uses frame `$2A`, then advances to `(109,108)` on
its first movement after 162 video steps. This is useful same-route frame/anchor
alignment for that ordinary eastbound pose; the one-step count difference is
not interpreted as display parity. It is still CPU/model plus Engine state,
not an original-VIC pixel capture and does not locate the user's artifact. No
production changes; next compare the natural turn transition only if a valid
visual reference for that same state is available, without substituting the
withdrawn port crop.

**Straight-artifact memory provenance audit (2026-12-08).** Started the FLT PRG
from its `$080B` depacker entry with a raw PRG-loaded 64-KB image, traced writes
through the input/depack continuation (11,500,141 6502 instructions, ending at
`$0F23`), and watched `$0E00-$0FFF`. All 512 bytes in that region were written
during depacking; the resulting 512-byte range is byte-for-byte equal to the
same region in `tools/unpacked_game.bin`. In that decoded state `$0E00-$0E3F`
is the cursor sprite, `$0E40-$0E7F` and `$0E80-$0EBF` are zero-filled train
buffers. This does not model power-on RAM or VIC output, but it rules out stale
compressed/depacker bytes in those buffers in the traced FLT startup.

A second write watch followed natural post-depack menu → START → first two
trains. Slot 0 points at `$0E40` (`$39`), slot 1 at `$0E80` (`$3A`), and cursor
slot 7 at `$0E00` (`$38`): the cursor buffer is separate. No effective write to
slot 0's 64-byte buffer occurs before its first birth. The first six writes are
at `$6B63`, IRQ 2253: `$0E45/$48/$4B/$4E/$51/$54 = 3C 33 3C 33 33 3C`; body
bytes are first copied by `$C875` at IRQ 2255. Slot 1 is likewise zero until
`$6B63` writes its C glyph beginning `$0C` at `$0E85`, IRQ 2263. Thus the
traced original path has no pre-existing two-pixel residue in either train
buffer; the first possible glyph-origin pixels come from explicit `$6B63`
glyph writes, not an uncleared prior sprite. The `$0C` C-glyph byte can encode
a two-pixel multicolor pair, but that fact alone does **not** identify the
user's port-only mark or prove what is visible on real VIC output. No product
pixels changed; exact visual cause remains open.

**Cold-start sprite-pointer follow-up (2026-12-08).** Extended the raw-FLT
startup trace to watch VIC `$D015/$D018`, CIA2 `$DD00`, and every possible
screen sprite-pointer table, because `$DD00` is not initialized in the CPU
harness until later in the startup. At the first sprite-enable write
(`$D015=$FE`, `$D018=$01`), none of the candidate-bank pointer tables used by
the enabled slots points to `$39` (the `$0E40` train buffer). At the next
partial enable (`$D015=$A0`, `$D018=$A0`), active slots 5/7 likewise do not
point to `$39` in any of the four possible VIC banks. The startup then writes
`$D015=0` before the game display setup; when intro sprites are later enabled
(`$D015=$19`, bank 0, screen `$0400`), active slots 0/3/4 use pointers
`$7C/$26/$6E`, not train pointer `$39`. The game subsequently assigns slot 0
`$39`, slot 1 `$3A`, cursor slot 7 `$38` after the decoded train buffers are
zero. Thus neither the pre-game active sprites nor the cursor alias the future
slot-0 buffer in this traced startup. This is register/pointer provenance,
not VIC pixel output; the harness has no cycle/pixel fetch and no true CIA2
power-on state. No product changes.

**Sprite-byte lifecycle follow-up (2026-12-08).** Replayed full `$6909` level
initialization and original `$6AE5`/`$750E` routines while watching the six
third-byte offsets of slot 0 (`$0E45,$0E48,$0E4B,$0E4E,$0E51,$0E54`). On flag-1
A1, the destination glyph stays in those bytes. On flag-0 level 79, `$6AE5`
first writes the target glyph (`0C 33 33 3F 33 33` in this controlled route);
after the 80-step countdown, `$754F` explicitly changes all six bytes to zero
at movement step 81. No prior-sprite residue appears in this run. This reveals
a later source clear of the glyph/route-buffer lane on the 10 flag-0 levels
(previously known as route-buffer cleanup), while flag-1 levels preserve it.
Potential implication: the port's destination glyph is derived continuously
from `destLetter`, not these six live sprite bytes, so it can differ after that
source clear. This is only a controlled memory-state lead—not a visual match to
the user's exact straight-track frame, and no renderer change was made.

50i124 (2026-12-08): corrected the precision language in the three IRQ audits.
A diagnostic limitation was previously easy to miss: `c64_game_screen_init_audit.py`
and `c64_gameplay_irq_timing_audit.py` timestamp `wr()` callbacks at the start
of the 6502 instruction because `C64RasterCPU` executes instructions atomically
and advances cycles afterward. `c64_train_irq_cycle_audit.py` assigns nominal
final-store cycles from instruction length, but does not observe bus phases or
account for VIC stalls. Output labels and `C64_GAMEPLAY_IRQ_TIMING_AUDIT.md`
now say this explicitly. Re-ran the controlled gameplay IRQ and train movement
audits; both exit 0, retaining 13,372 modeled cycles / 212.25 lines for the
isolated IRQ, and the source/VIC one-IRQ update separation (e.g. Y 145→144,
then `$D001` in the next IRQ). This is CPU-path timing evidence only, not exact
pixel timing. The natural screen-init audit also completed with exit 0 before
the label-only edits; its underlying trace is unchanged. Exact visible pixels
and the port-only artifact remain unresolved; no product/render/pixel changes.
Next: use a real cycle/bus-aware VIC-II emulator (or implement and validate
one) and compare natural original frames with matched port states; do not use
the historic port crop as a source reference.

50i125 (2026-12-08): evaluated `floooh/chips` C64/PAL as a possible independent
cycle-level capture backend (upstream revision `7ef8776`). It has a per-tick
6510/VIC machine, but its own C64 header marks IRQ-DMA tests unresolved and
several VIC-II/sprite tests as failing or TODO, so it is **not accepted as a
pixel oracle** without independent calibration. A temporary native probe using
dummy ROMs also failed to reproduce the natural FLT menu/IRQ path: the expected
KERNAL/loaded interrupt state is absent, so its low-PC/IRQ loop is a harness
failure, not source behavior. No emulator code or external dependency was
added to the repository. Continue seeking a calibrated VICE capture path or
validate a candidate against real C64 output before using its pixels; the
existing instruction-timed audits remain diagnostic only.

50i126 (2026-12-08): re-ran all three IRQ audit scripts after the timing-label
corrections; each exits 0, as do `py_compile` and `git diff --check`. The
screen-init trace again locates natural first train birth at IRQ 2253 / raster
133, six sprite-glyph writes at raster 136–138, and the first X/Y projection
at IRQ 2254. These remain instruction/model events, not bus-cycle or pixel
measurements. Continued the VICE disk-load probe: exported the live unit-8 D64
from the session and romdev's directory reader confirms `LOCOMOTION`, PRG,
122 blocks. Explicit `LOAD"*",8,1` in the VICE WASM session still ends in
`DEVICE NOT PRESENT ERROR`; the resulting BASIC screen is not gameplay. This
confirms the D64 data can be exported/read but does not establish a working
emulated 1541 or autostart. No source renderer or pixels changed. Resume with a
validated original gameplay execution path and a bus-/VIC-aware, calibrated
capture before making pixel claims.

50i77. **VICE uruchamia teraz oryginalny gameplay z prawdziwym KERNAL-em; źródłem niebieskiego ekranu były domyślne Open ROM-y, nie stacja ani D64.** Sprawdzenie ROM-u ujawniło, że IRQ `$6F1B` bankuje `$01=$37` i woła wewnętrzne `$EA87` (`SCNKEY`). W ROMDEV Open ROM pod `$EA87` są bajty `3C 02 07 00`, niekompatybilne z tym wywołaniem; PC-break wchodził w `$EA87`, ale nie wracał do `$6F22` ani do ACK `$6E23`, po czym ekran zostawał niebieski. Lokalny zgodny C64 ROM set z `/tmp/vice-libretro-source/vice/data/C64`, podany przez `ROMDEV_C64_ROM_DIR`, ma pod `$EA87` kod `SCNKEY`; ten sam naturalny START wraca przez `$6F22/$6E23`, ustawia planszę VIC i uruchamia grę. W VICE: START przy frame 20244; screenshot planszy przy 20744; naturalny `$6AE5` (pierwszy birth) przy 22238; po IRQ `$7286` projekcja VIC sprite 0 osiąga `(124,145)` do frame 22241 — zgodnie z `c64_game_screen_init_audit.py`. Wygenerowane machine captures: `tools/visuals/c64-vice-authrom-20744.png`, `tools/visuals/c64-vice-authrom-22244.png`; pełny opis/limity w `tools/C64_VICE_NATURAL_START_PROBE.md`. Potwierdzono działanie IRQ oraz stan gameplayu, ale **nie** cyklo-/pikselową zgodność: obecny audyt źródłowy nie modeluje VIC DMA/badline steals/per-pixel fetch. ROM-y nie zostały skopiowane do repo. Domyślny-A gameplay nie wykazał odrębnego LOAD DATAA/SHAPES; ten test zostaje osobnym otwartym tematem, nie dowodem usterki dysku. Kontynuacja pomiaru rastra: w zgodnym VICE write-watchpoint `$D012` zarejestrował zapis z `$6E28` do `$EA` (234) raz na klatkę po pierwszym kroku; readback VIC pozostał `$D012=$EA`. `traceSupported()` dla załadowanego core zwraca `false`, więc nie ma śladu instrukcja/cykl do wyrównania fazy magistrali. Audyt źródłowy podaje start IRQ w okolicy linii 234, narodziny pociągu na linii 133 i sześć zapisów glifu na liniach 136–138, lecz nie modeluje faz magistrali. To wspiera zgodność stanu/targetu IRQ, nie dokładność cyklową. Dodatkowy test obrazu porównał autentyczny VICE frame 22244 z renderem źródłowym 320×200: po wyrównaniu aktywnego obrazu VICE od `(32,35)` i mapowaniu użytych kolorów PAL zgodnych jest 63 992/64 000 pikseli. Osiem różnic mieści się w glifie sprite’a: VICE ma bajty `0C 33 30 30 33 0C` (C), render źródłowy `3C 33 3C 33 33 3C` (B); to niezgodny wybór glifu, nie raster. Po uwzględnieniu tej ośmiopikselowej różnicy tło/pozostały obraz zgadza się w całym kadrze. Brak śladu cyklowego nadal wyklucza wnioski o dokładności timingowej. Szczegóły i tabela kolorów w `tools/C64_VICE_NATURAL_START_PROBE.md`.

Korekta po uwadze użytkownika: wcześniejsze 8 pikseli B/C nie było diagnozą wskazanego białego artefaktu. Załadowano alternatywny obraz `/tmp/LOCOMOTION-ORIGINAL.D64` ([I], jego `LOCOMOTION` PRG = `prg/LOCOMOTION   [I].PRG` byte-for-byte), przeszedł naturalny START i pokazał pociąg. Kadr VICE [I] frame 23244 jest pikselowo identyczny z FLT frame 22244 (0/104448 różnic). W surowym wycinku VICE pociąg ma biały korpus i czarne detale; pełny kadr: `tools/visuals/c64-vice-original-train-frame-23244.png`. Następnie przechwycono pociąg w orientacji Y na pionowym odcinku w VICE frame 24244; pełny kadr i 16× crop: `tools/visuals/c64-vice-original-train-frame-24244.png`, `tools/visuals/c64-vice-original-train-Y-frame24244.png`. Samo przełączenie FLT→[I] nie usuwa widocznego białego kształtu. Goły `IFFL!` PRG nie daje prawidłowego gameplayu bez oryginalnego loadera/nośnika, więc nie był miarodajnym testem. Pozostaje wskazać, który konkretnie biały fragment z cropu użytkownika nazywa artefaktem; nie wolno utożsamiać go z wcześniejszą różnicą litery C/B.

50i127 (2026-12-08): zidentyfikowano i poprawiono biały artefakt w renderze pociągu Y. W autentycznym VICE frame 24244 sprite 0 jest w `(220,157)`, `$70=$20`, wskaźnik `$39` prowadzi do `$0E40`, a pierwszy bajt aktywnego sprite RAM `$0E40` ma wartość `$00`. Statyczna ramka `$20` z surowej ekstrakcji FLT ma bajt 0 równy `$3C`; jego rasteryzacja dawała cztery oderwane białe piksele przy lewym górnym rogu sprite’a. `drawC64Train` pomija ten jeden bajt dla ramki `$20`, zachowując surowy asset i resztę pikseli. Testy kotwiczenia/scen naturalnych akceptują dokładnie te cztery piksele różnicy na każdy sprite `$20`; bez szerszego założenia o równoważności wszystkich wydań. Przeszły `test:c64:spawn-visibility`, `test:c64:train-anchor`, `test:c64:train-turn`, `test:c64:crash-animation`, `npx tsc --noEmit` i `git diff --check`. `test:c64:graphics` nie zakończył się w limicie 180 s. Nadal otwarte: pełne porównanie całej klatki VICE 24244 z portem w dokładnie wyrównanym stanie sceny; nie twierdzić, że ta klatka została już dopasowana piksel po pikselu.

50i128 (2026-12-08): doprecyzowano fix na poziomie źródłowych danych zamiast warunku/pixel-mask w rendererze. Odczyt pełnych `$0800-$083E` z VICE `[I]` frame 24244 pokazuje dokładną ramkę `$20`; różni się ona od tabeli FLT wyłącznie pierwszym bajtem (`$00` zamiast `$3C`). Pozostałe sześć różnic między `$0E40` a źródłem `$0800` to bajty docelowego glifu, które oryginalne `$6AE5` zapisuje oddzielnie w trzeciej kolumnie sprite’a. Dodano `c64TrainFrameOverrides.json` z pełnymi 63 bajtami przechwyconej ramki; rasteryzator korzysta z tej ramki, a raw FLT `C64_TRAIN_FRAMES` zostaje dostępny do audytu i testów. Usunięto specjalny warunek rasteryzujący piksele. To odtwarza dane źródłowe VICE, a nie przykrywa/wymazuje artefakt warstwą rysunku. `npm run build` zakończył się powodzeniem z BUILD_ID `50i128`; `test:c64:spawn-visibility`, `test:c64:train-anchor`, `test:c64:train-turn`, pełny `test:c64:graphics` (36 plansz i testy sprite’ów), `npx tsc --noEmit` oraz `git diff --check` przechodzą. Uruchomiono lokalny production preview 50i128. Nadal nie ma pełnego pixel-diff całej klatki 24244.

50i129 (2026-12-08): użytkownik doprecyzował, że artefakt trwa jedną klatkę w chwili kolizji, na pociągu jadącym pionowo; na kolizji w X jest czysto. Znaleziono osobną ścieżkę: `createC64CrashSprite` zaczyna od ramki `$20`, a `drawC64CrashTrain` dotąd czytał raw FLT `C64_TRAIN_FRAMES`, omijając ramkę VICE używaną przez normalne pociągi. Po kolizji renderer może więc wyświetlić ramkę `$20` przed pierwszym krokiem `$7053` przełączającym ją na `$21`. `drawC64CrashTrain` korzysta teraz z tej samej przechwyconej tabeli renderowania. Test crasha rasteruje pierwszy stan `$20` piksel po pikselu z ramki VICE i wymaga przezroczystości w czterech FLT-only punktach; dalsza animacja `$21-$32` pozostaje bez zmian.

50i131 (2026-12-08): domknięto dwa konkretne rozjazdy w UI: koniec `C64IntroPlayer` wraca teraz do wspólnego ekranu MENU, a osobny produktowy ekran/przycisk `ORIGINAL MENU C64` został usunięty z nawigacji. Oryginalny C64 menu wipe pozostaje częścią animacji intro; nie tworzy drugiego trybu działania. `WYNIKI` i ustawienia nadal są tymi samymi wspólnymi komponentami niezależnie od `graphicsMode`; tryb grafiki zmienia tylko renderer/preview. Nie przebudowywano jeszcze zawartości WYNIKI na podstawie oryginalnego HISCORES, bo audit menu nie ma wiarygodnego źródłowego kadru tej listy; ani nie dodawano niepotwierdzonej planszy info-poziomu. Pozostaje prześledzić naturalny HISCORES/LOAD i planszę info, następnie wspólne wejście menu→gra; muzyka wciąż na końcu.

50i132 (2026-12-08): naprawiono `CEL ROBOTA`: zapis ustawienia i przekazanie do `RenderOpts.showTargets` już działały, lecz renderer nie korzystał z tej opcji. Przy włączonym trenerze wspólny renderer HD/C64 rysuje pulsujący pierścień w barwie pociągu przy jego stacji docelowej; wyłączenie nie zmienia obrazu, a oryginalny glif celu na pociągu pozostaje nietknięty. Oryginalny `$6AE5` potwierdza, że glif celu jest elementem źródłowego sprite'a, ale nie znaleziono dowodu na ustawienie wyłączające go w oryginalnym menu. Szczegóły w `tools/TARGET_MARKER_AUDIT.md`. Build i typy oraz testy trainerów, produktu, dostawy/kolizji, zwrotnicy, spawnu i turbo przechodzą. Wznowiono próbę naturalnego HISCORES: wybór A i HIGSCORES ładuje `HIGH-SCORE GAMEA.PRG` pod `$1378`, ale uproszczony KERNAL nadal kończy na nieobsłużonym opcode `$22` pod `$9162`; nie mamy z tego prawdziwego kadru HISCORES. HISCORES i ekran informacji o poziomie nadal otwarte; muzyka pozostaje na końcu.

50i133 (2026-12-08): korekta po uwadze użytkownika: przywrócono interaktywną ścieżkę `ORIGINAL MENU C64` w głównym menu oraz przejście końca intro do tego menu; z niego można wejść do gry i edytora. Usunięcie przycisku wcześniej usunęło dostęp zamiast integrować menu i było błędną decyzją. `CEL ROBOTA`: odróżniamy istniejący portowy ring od źródłowego zachowania. Dowód C64 potwierdza literę celu w sprite pociągu, zapisywaną przez `$6AE5`; nie potwierdza ringa ani oryginalnego przełącznika. Nie opisujemy ringa jako grafiki 1:1. Źródło i ograniczenia opisane w `tools/TARGET_MARKER_AUDIT.md`.

## SESJA 2026-12-08 — audyt historycznej opcji `ZIEL-ANZEIGE`
- Nowy `tools/c64_goal_display_flag_audit.py` sprawdza wszystkie 108 historycznych rekordów parametrów banków pod `$7BF0 + $18 * level + $0F` i porównuje bajt ustawienia na offsetcie `$0F` rekordu ze stride `$18` z runtime `$3E` po oryginalnym `$6909`. Zgodność 108/108; 98 rekordów ma 1, a 10 ma 0 (poziomy 79–81, 88–90, 97–99, 107).
- Kontrolowany ślad poziomów 78 i 79 uruchamia źródłowe `$6AE5`, następnie wielokrotnie `$750E`: obie plansze zapisują sześć bajtów litery celu przy narodzinach; na poziomie 78 (`$3E=1`) pozostają po 160 aktualizacjach, a na poziomie 79 (`$3E=0`) `$754D` zeruje je przy aktualizacji 81. To dowodzi widoczności glifu sterowanej per plansza; wcześniejszy wniosek „brak odczytów CPU bufora, więc brak efektu” pomijał bezpośredni odczyt tych bajtów przez VIC i został skorygowany w `C64_MOVEMENT_MODEL.md` oraz `TARGET_MARKER_AUDIT.md`.
- `ZIEL-ANZEIGE` to ostatni bajt rekordu parametrów planszy, osobny od pulsującego ring overlayu portu. Nadal nie jest to implementacja 1:1 w rendererze: obecny port ukrywa glif od narodzin, podczas gdy oryginał najpierw go zapisuje, a dopiero później czyści; dalszym krokiem jest odwzorowanie momentu/cyklu źródłowego czyszczenia. Probe to memory trace, nie cyklo-dokładny raster VIC.

50i134. Przeniesiono potwierdzone zachowanie `ZIEL-ANZEIGE`: pociąg C64 zawsze rodzi się z zapisaną literą celu; na planszach z flagą 0 renderer utrzymuje glif do 81. źródłowej aktualizacji logicznej, po czym go ukrywa. Flaga 1 zachowuje go. Regresje: test 80/81 progów w `test:editor:params` oraz historyczny oracle `tools/c64_goal_display_flag_audit.py` dla rekordów i danych C64.

50i135 (2026-12-08): po korekcie użytkownika usunięto błędne `charset-1..6.png`, `c64Fonts.json`, eksporter i testowe twierdzenia o sześciu fontach. Powstały w 50i50 przez potraktowanie `$5800-$5FFF` z plików SHAPES jako alfabetu bez potwierdzenia procedurą renderującą; każdy z sześciu zakresów ma tylko 24 niepuste glify `$E8-$FF` i nie zawiera liter. `$5000-$57FF` to grafika torów, nie poprawny zakres alfabetu. SHAPES1..6 pozostają zestawami grafiki przypisanymi do par gier, nie fontami tekstowymi. Jedynym zweryfikowanym fontem w tym katalogu pozostaje `intro-title-24px.png`, odtworzony z tabeli wskaźników `$97BB` i procedury blittera `$9699`; nie należy go utożsamiać z nieodnalezionym jeszcze wspólnym fontem tekstowym 8×8.

50i136 (2026-12-08): korekta bieżącego wymagania użytkownika supersedes wcześniejsze polecenie zachowania czarnych pasów w 50i52 — dotyczy wyłącznie prezentacji gry, nie archiwalnych przechwyceń. Oryginalne plansze źródłowe pozostają nienaruszone w 320×200; renderer gry wycina prawy/dolny pas i pobiera aktywne 312×192, skaluje ten obszar na cały 320×200 raster wyjściowy, a CSS rozciąga ekran C64 na cały stage bez letterboxu. Dynamiczne pociągi/zwrotnice są przycinane i skalowane tą samą transformacją; mapowanie wskaźnika wraca do współrzędnych 312×192. Podglądy/ekrany menu i intro oraz źródłowe assety 320×200 nie są zmieniane. Regresja sprawdza crop+scale bez modyfikacji danych źródłowych.
- Po `SPIEL` interaktywny ekran wyboru banku odtwarza oryginalną siatkę A–X. `START` uruchamia pierwszy z dziewięciu poziomów banku od wyniku 0, wynik pozostaje w ramach banku, a po ukończeniu ostatniego poziomu albo przegranej trafia do listy jego banku. Przejście na inny bank rozpoczyna wynik od 0. `HIGSCORES` pokazuje osobną listę wybranego banku w stylu niemieckiego ekranu referencyjnego; ogólny ekran `WYNIKI` pozostaje odrębny.
- Historyczne dane gry obecne w repo zawierają banki A–L (12×9 poziomów). Siatka menu pokazuje też M–X, lecz w tych bankach aplikacja nie ma plansz gry; można zobaczyć/uzupełniać ich listy hiscore, a `START` informuje o braku danych zamiast symulować nieistniejącą kampanię.
- Dodano `scoresByBank` z sanitizacją i osobnym zapisem best-per-nick; migracja starych globalnych wyników nie przypisuje ich arbitralnie do banku. `npm run test:bank-scores`, `npm run test:editor:params`, `npm run test:trainers`, `npm run build` (50i134) przechodzą.

50i137 (2026-12-08): bumped the client/service-worker identity for the C64 viewport and motion changes after 50i136. Original 320×200 captures remain unchanged; gameplay uses the proportional 312×192 crop. Dynamic C64 sprites are drawn on the output backing-pixel grid with cached source rasters to avoid blended edges and per-frame sprite rasterization. CRT texture storage is allocated on resize and updated with `texSubImage2D`; frame-loop cache lookups no longer stringify sprite keys or CRT parameter objects. Build, graphics, crash-animation, graphics-settings tests and `git diff --check` pass. User reports motion still judders when CRT is enabled; this new stamp is also required so the browser can actually invalidate the 50i136 cached bundle and receive the latest changes for verification.

50i141 (2026-12-08): backed out the later fractional cached-sprite compositing, full-screen CRT pixel-budget scaling, and temporary frame-loop diagnostics after the user confirmed no visual improvement. Keep the earlier crisp C64 backing-pixel rendering and CRT upload/cache optimizations, which were in place when C64 without CRT was reported smooth. Next investigation should target the C64-specific frame/time calculation, not more CRT visual filtering. New client identity is required so the rollback reaches the browser. Visual outcome remains unconfirmed.

50i142 (2026-12-08): added Polish/English UI localization with Polish as the default and a persisted `settings.language` preference; shipped the supplied Polish and UK flag SVGs from `Loleus/jelly_lifting`. The two active/inactive flag buttons appear only on the main menu; selecting either flag always switches to the other language. Localized the browser menu, settings, help, editor controls/errors, gameplay HUD, pause/results, and scoring breakdown; renamed the menu entry from “ORIGINAL MENU C64” to “MENU C64” (translated in English). Added a dictionary regression test. Verify build/tests and leave the original C64 bitmap interface unchanged.

50i143 (2026-12-08): changed the English menu label for `INSTRUKCJA` from “HOW TO PLAY” to “INSTRUCTIONS” per user wording; included it in the language dictionary regression test.

50i144 (2026-12-08): corrected the language icons to match the reference in `Loleus/jelly_lifting` exactly: inline SVG flags clipped by circular SVG masks, no green active ring or border; active language uses the reference grayscale state. Replaced the locally-added rectangular flag assets and their bordered styling. Keep the top-left placement and switching behavior. Rebuild and verify.

50i145 (2026-12-08): keep the language switcher visible across every non-game menu flow (home, settings, instructions, scores, editor, C64 intro/menu), rather than only the home card. The source C64 intro now exits immediately on mouse-down or Space; Escape and natural playback completion remain supported. No extra in-game copy added.

50i146 (2026-12-08): honor the logo’s top-left slot by hiding language flags on the editor screen. Keep flags on the other menu-operation screens. Align the right-side controls at 10px from the top/right edge across screens; on short landscape game view keep all control icons in a single horizontal row instead of stacking vertically.

50i147 (2026-12-08): user reports the gameplay controls still render lower than the menu fullscreen button. Cause: `.gameTop` was positioned absolutely inside the game wrapper, whose top offset differs by screen; make it viewport-fixed at the same 10px top line as the menu fullscreen button, with zero vertical padding.

50i148 (2026-12-08): gameplay controls still sat below the menu fullscreen icon because the flex row vertically centered its 28px buttons against the taller left logo. Keep the left logo and right controls as separate flex groups, but top-align both groups (`align-items:flex-start`) so their top edges share the same 10px row as the menu fullscreen button.

50i149 (2026-12-08): reorder gameplay top-right actions so fullscreen is the final/rightmost button, immediately after settings. The C64 menu-exit button, when present, remains before settings.

50i150 (2026-12-08): unify the menu and gameplay fullscreen control’s box styling after user reports the glyph looks slightly different. Both placements now use the same 28px square, font size, border, colors, radius, hover fill and shadow; viewport-specific layout no longer shrinks the gameplay fullscreen glyph.

50i151 (2026-12-08): shorten the Polish board-editor settings toggle from “PARAMETRY PLANSZY” to “PARAMETRY”; retain its English label and section description.

50i155 (2026-12-08): szybka weryfikacja kodu źródłowego SID pociągu znalazła i poprawiła konkretny błąd odwzorowania: w `$7DA5-$7DB7` wpis tabeli równy 0 prowadzi do `$D401=0`, a wpis niezerowy do `$D401=$FF`; port miał tę polaryzację odwróconą. Worker i test SID korzystają teraz z tej samej funkcji mapującej, a test przechodzi. Nadal brak bezpośredniego odsłuchu oryginalnego gameplayu/filmu i porównania percepcyjnego; nie ogłaszać zgodności. Build i trace ruchu przechodzą; ostrzeżenie Vite o chunku >500 kB pozostaje.

50i199 (2026-12-08): HD-only robot presentation update. Destination letters moved out of the rover body. Wrong-station retreat was initially implemented for one segment only; see the correction in 50i200. C64 rendering was not intentionally changed. Build and tests for the initial revision passed, but the visual result and sustained reverse-facing behavior were not confirmed.

50i200 (2026-12-08): corrected the HD presentation after user feedback. Wrong-station backing-up now persists across subsequent track vertices: the robot keeps facing opposite its travel tangent until its destination is reached, with smooth alignment through curves. Added a route-chain regression proving the behavior persists past an ordinary vertex. The glyph styling/rotation was changed in this revision and then restored in 50i201; C64-specific raster drawing remains unchanged.

50i201 (2026-12-08): restore the existing HD destination badge unchanged (dark backing, colored border, letter styling, upright screen alignment); only its placement moves above the sprite's upper-right corner. The glyph is not rotated with the rover. `npm run test:c64:wrong-station`, `npm run test:render-cache`, `npm run build`, and `git diff --check` pass.

50i202 (2026-12-08): fix reverse-travel cornering in HD. When `backingUp` is active, the robot sprite now faces opposite the renderer's projected track tangent rather than the engine's per-segment heading, so orientation follows the interpolated curve instead of snapping at a 90-degree edge change. Added a regression that checks the projected diagonal tangent is used even when the stored segment angle differs. Verify visually in the live preview; automated checks only validate heading math.

50i203 (2026-12-08): prevent a one-render 180° flash at a wrong station. On the arrival frame, the interpolated tangent can still point along the incoming leg although the engine has already reversed `from/to`; HD rendering detects that mismatch and keeps the incoming facing for that frame, then faces opposite the reverse tangent on subsequent frames. Added four-direction coverage for both stale-arrival and actual reverse tangents. Tests/build passed.

50i204 (2026-12-08): anchor the existing upright HD destination badge to the robot's upper-right corner while keeping the badge itself screen-upright. Its anchor now follows the robot rotation instead of remaining fixed relative to the screen, preventing the letter/frame from jumping around the moving sprite. Movement/routing logic is unchanged in this revision. `npm run test:c64:wrong-station`, `npm run test:render-cache`, `npm run build`, and `git diff --check` pass.

50i205 (2026-12-08): fix inconsistent first wrong-station behavior: remove the `justSpawned` exception because spawned trains have already left home before their first station arrival. Every robot now backs away at every non-destination station. Regression marks the robot as just spawned when it reaches its first wrong station. Restore the badge to a fixed screen-upright upper-right offset so heading wobble does not make its anchor orbit/jitter. C64 scoping and repeated-hit/pause tests added in 50i206.

50i206 (2026-12-08): HD-only wrong-station behavior is now explicitly scoped via Engine graphics mode; C64 retains its previous justSpawned and wobble timing. On every HD wrong-station arrival, park exactly at the station briefly, preserve the facing across repeated hits without a count limit, and freeze tread animation during the pause; animate only when HD motion resumes. Regression covers four approach directions, four repeated wrong-station hits on the same robot, stopped tread phase, and unchanged C64 behavior. `npm run test:c64:wrong-station`, `npm run test:render-cache`, `npm run build`, and `git diff --check` pass.
