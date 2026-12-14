# CEL ROBOTA — kontrola działania

## Wniosek

`CEL ROBOTA` to portowy przełącznik trenera, a nie potwierdzone ustawienie z oryginalnego menu C64. Jego kodowy kontrakt jest wskazany przez `RenderOpts.showTargets`: pulsujący pierścień przy stacji docelowej każdego aktywnego robota. Wcześniej ustawienie było zapisywane w konfiguracji i przekazywane przez `useGameLoop.ts`, ale renderer `frame.ts` nie odczytywał `showTargets`; dlatego zmiana przełącznika nie miała efektu.

## Co potwierdza źródłowy C64

Oryginalny `$6AE5` wpisuje literę celu do trzeciej kolumny bitmapy sprite'a pociągu (`$6B63` i dalsze zapisy pod `$0E45,+3*n`). Naturalny ślad urodzenia pokazuje tę literę jeszcze w pustej ramce lokomotywy. Szczegóły pomiaru są w `C64_TRAIN_SPRITE_ANCHOR_AUDIT.md`. To stały glif celu pociągu, nie wskaźnik kursora.

Nie ma w zbadanym oryginalnym menu C64 potwierdzenia przełącznika `CEL ROBOTA` ani dowodu, że powinien on wyłączać źródłowy glif. Hipotezy o wyłączaniu glifu nie wdrożyłem: ustawienie w porcie ma niezależnie wskazywać stację docelową. Oryginalny glif na pociągu pozostaje bez zmian.

## Zmiana i walidacja

`renderFrame` teraz, gdy `opts.showTargets` jest włączone, rysuje pulsujący pierścień w kolorze robota przy stacji `robot.dest` dla każdego żywego pociągu. Renderowanie jest wspólne dla trybów HD i C64; przy wyłączonej opcji nie dodaje overlayu. Zmiana nie modyfikuje tras, markerów stacji ani pikseli oryginalnego sprite'a.

Walidacja: `npm run build`, `npx tsc --noEmit`, `npm run test:trainers`, `npm run test:product`, `npm run test:c64:delivery-raster`, `npm run test:c64:blocked-switch`, `npm run test:spawn-protection`, `npm run test:turbo:engine` oraz `git diff --check` przeszły.
