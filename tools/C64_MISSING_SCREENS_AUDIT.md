# C64 missing-screen source audit — 2026-12-08

This note separates confirmed original memory/code from screen images that have **not** been recovered. A text template in RAM is evidence of original labels/layout data, not by itself a complete raster capture.

## HISCORES

- The original game selects a per-bank file through the `HIGH-SCORE GAMEA` template at `$9D5E`; original routine `$81AA` builds the filename from the selected bank. The menu-transition trace reaches this branch only after selecting a bank, then choosing `HIGSCORES` (state `$03`).
- The unpacked memory image has a `BESTEN-LISTE` / `SPIEL A` table beginning at `$8B37`, followed by original example names and scores. This is authentic in-memory text/table data, but does not establish the exact display raster, colors, row geometry, or a full HISCORES frame.
- The `HIGH-SCORE GAMEA`–`GAMEL` PRGs in the repository are each 256 bytes, load at `$1378`, and are byte-identical (per `tools/C64_PRG_STARTUP_COMPARISON.md`). The existing probe crosses the natural menu path and requests the score PRG, but the simplified KERNAL/ROM path subsequently stops at `$9162` (opcode `$22`) or enters under-KERNAL RAM at `$E018`; it has not produced a stable screen capture. These stops are emulator/LOAD limitations, not original game behavior.
- The former `game/public/gfx/c64/highscore-screen-frame-unverified.png` backdrop was removed rather than presented as a port. The C64 `HIGSCORES` action now opens the app's existing `WYNIKI C64` list, populated from the selected bank's live scores, instead of showing a fabricated C64 raster. A verified original raster still needs a working LOAD/ROM context and capture (or an adequately source-grounded reconstruction of the whole render routine).

## Level number / intro and score-summary sequence

- The unpacked game memory contains original screen/text templates at `$8DBD` and `$8DF1`, including `LEVEL`, `TEST`, `ZURÜCK`, `LEVEL.0`, `PUNKTE`, and the score labels `ZEIT-PUNKTE`, `UNFALL-PUNKTE`, `AUFTRAG-PUNKTE`, `EXTRA-PUNKTE`, `LEVEL-PUNKTE`, and `GESAMT-PUNKTE`. `$8EA1` continues with `SPIEL-ENDE` and password text. These are strong evidence for original menu/status/summary strings and their source ordering, but are not standalone 320×200 screen captures.
- The former `c64LevelIntro` in `game/src/App.tsx` only paused the running board; it was not a recovered original level-number raster. That invented pause card remains removed, so bank levels start directly on their boards until an original level-number screen can be ported. The verified source intro cards remain in `INTRO C64`; its browser flow returns directly to the native app menu instead of briefly opening the C64 menu wipe at the end. The original menu/wipe remains available through the separate `ORIGINAL MENU C64` entry. Do not conflate the boot intro with the level-start pause card. The score-summary and next-level handoff still need comparison against original renderer/control flow.
- Previously verified source-driven screen work remains: the main C64 menu/wipe, 24-bank selection screen, editor main menu, empty editor board, and parameter page, with provenance and limitations recorded in `C64_MENU_TRANSITION_AUDIT.md`. The latest HISCORES attempt did not extend that verified set.

## Next source-grounded investigation

1. Continue from the natural state-3 HISCORES branch and make the original score PRG LOAD execute in a compatible KERNAL/ROM context; capture screen RAM, bitmap, color RAM, VIC registers, and sprites after its renderer settles.
2. Trace reads/calls around `$8DBD–$8EA1` and their callers to establish exactly when the `LEVEL` and score templates are drawn, cleared, and replaced. Record source addresses and state/score values for intro, summary, and next-level transitions before changing the web flow.
3. Until those steps yield evidence, keep a fabricated HISCORES raster and level-number card out of the source-port menu path; retain the verified boot intro.
