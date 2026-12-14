# CEL ROBOTA — kontrola działania

## Wniosek — rozdzielenie faktu źródłowego od funkcji portu

Nie ma podstaw, by twierdzić, że pulsujący pierścień występuje w oryginalnej grafice C64 albo że oryginał ma przełącznik o nazwie `CEL ROBOTA`. Pierścień to dodatkowy, portowy overlay trenera. Wcześniej opcja była zapisana i przekazywana przez `useGameLoop.ts`, ale renderer `frame.ts` jej nie obsługiwał; dodałem więc ring na podstawie istniejącego komentarza kontraktu `RenderOpts.showTargets`, nie na podstawie źródłowego kadru. To naprawia funkcję zdefiniowaną w porcie, ale **nie jest portem 1:1 z C64**. Nie powinienem był przedstawiać tych rzeczy jako równoważnych.

## Co potwierdza źródłowy C64

Oryginalny `$6AE5` wpisuje literę celu do trzeciej kolumny bitmapy sprite'a pociągu (`$6B63` i dalsze zapisy pod `$0E45,+3*n`). Naturalny ślad urodzenia pokazuje tę literę jeszcze w pustej ramce lokomotywy. Szczegóły pomiaru są w `C64_TRAIN_SPRITE_ANCHOR_AUDIT.md`. To stały glif celu pociągu, nie wskaźnik kursora.

Zbadany oryginalny ekran główny ma pozycje `SPIEL` i `EDITOR`; nie potwierdza ustawienia `CEL ROBOTA`. W naturalnym śladzie gameplayu `$6AE5` wpisuje sześć wierszy litery celu do zarezerwowanej trzeciej kolumny sprite'a pociągu (`$6B63` i dalsze zapisy pod `$0E45,+3*n`). Glif jest widoczny przy narodzinach pociągu przed korpusem; szczegóły i granice pomiaru są w `C64_TRAIN_SPRITE_ANCHOR_AUDIT.md` oraz `C64_MENU_TRANSITION_AUDIT.md`. To dowodzi obecności glifu w zbadanej normalnej ścieżce, nie opcji do jego włączania/wyłączania. Hipotezy użytkownika o wyłączaniu glifu nie potwierdziłem i nie wdrażam jej jako faktu.

## Zmiana i walidacja

`renderFrame` teraz, gdy `opts.showTargets` jest włączone, rysuje pulsujący pierścień w kolorze robota przy stacji `robot.dest` dla każdego żywego pociągu. Renderowanie jest wspólne dla trybów HD i C64; przy wyłączonej opcji nie dodaje overlayu. Zmiana nie modyfikuje tras, markerów stacji ani pikseli oryginalnego sprite'a.

Walidacja: `npm run build`, `npx tsc --noEmit`, `npm run test:trainers`, `npm run test:product`, `npm run test:c64:delivery-raster`, `npm run test:c64:blocked-switch`, `npm run test:spawn-protection`, `npm run test:turbo:engine` oraz `git diff --check` przeszły.
