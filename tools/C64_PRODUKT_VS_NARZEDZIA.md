# Produkt a narzędzia badawcze

Ten dokument jest odpowiedzią na pytanie „czy emulator jest podłączony do
gry”. **Nie jest i nigdy nie był.**

## Twarde dowody

| Sprawdzenie | Wynik |
|-------------|-------|
| `grep -rn "emu6502\|spawnSync" game/src/` | **0 trafień** |
| `grep -c "emu6502" game/dist/assets/*.js` | **0 trafień** |
| `game/tsconfig.json` | `"exclude": ["tools"]` |
| Rozmiar bundla produkcyjnego | 341 KB — mieści się z zapasem |

`game/src/` nie importuje **ani jednego** pliku spoza `game/src/`.
Jedyne trafienie na „6502” w całym `src/` to komentarz w `Engine.ts`
(„as in the decimal 6502 counter”), a nie kod.

## Podział

```
tools/          <- WARSZTAT. Python, emulator 6502, orakle, audyty.
                   Uruchamiane ręcznie. NIE wchodzi do builda.
                   Służy do tego, żeby udowodnić, że gra jest wierna.

game/src/       <- PRODUKT. TypeScript, React, Canvas. Płynne 60 Hz.
                   Nie wie, że emulator istnieje.
game/tools/     <- TESTY. Porównują produkt z oraklami z tools/.
                   Też nie wchodzą do builda (esbuild + node, dev only).
```

## Dlaczego to jest dobra architektura

Emulator jest **dowodem**, nie silnikiem. Gra nie odpala w przeglądarce
6502 — gra ma własny silnik w TypeScript, który jest **wolny od
ograniczeń C64**:

- oryginał: 50 Hz, sprite'y 24×21, jedna klatka = jeden krok logiki,
- remake: 60 Hz + interpolacja renderu do 240 Hz, wektory, `requestAnimationFrame`.

Gdyby emulator był podłączony, gra musiałaby odtwarzać sprite'y C64
i miałaby 50 Hz — a to jest **wolniejsze i brzydsze** niż obecny remake.
Emulator jest w `tools/` właśnie po to, żeby nigdy nie trafić do produktu.

## Turbo w produkcie

Turbo **istnieje w remake'u** jako funkcja UI (przycisk „TURBO · TRZYMAJ”),
ale **nie istnieje w oryginale** — patrz `C64_IRQ_FRAME.md`:
`$6C17` (dzielnik logiki) jest zapisywany tylko raz, przy starcie poziomu,
a żaden klawisz go nie zmienia. Klawisz `T` w oryginale to efekt
demo/debug z 65-tysięczną pętlą opóźnienia, czyli **spowolnienie**.

Turbo w remake'u jest więc **świadomym dodatkiem**, nie portem.
Działa płynnie: `useGameLoop.ts` mnoży `dt` przez `speedMultiplier`,
a `Engine.step()` interpoluje na granicach obu osi.

Ograniczenie: na 20 fps z turbo 4x limit 8 ticków na klatkę obcina tempo
do ok. 2,7×. To celowe — lepsze wolniejsze turbo niż teleportacja robotów.
