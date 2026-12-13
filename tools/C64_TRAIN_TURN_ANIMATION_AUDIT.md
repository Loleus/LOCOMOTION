# C64 train turn animation — source frame sequence audit

## Source finding

The original does not choose its train bitmap from the current travel vector. `$750E` executes a per-tile movement script, and the script writes the animation frame to `$70` on every movement tick (the write occurs in the `$7631` path). Straight scripts hold `$2A` horizontally or `$20` vertically. Quarter-turn scripts run 15 movement ticks and write a direction-specific sequence, including intentional repeated frames.

`tools/c64_tile_trace_oracle.py` now retains both the exact frame sequence and per-tick `(dx,dy)` steps in its JSON output. A representative sample covers all eight cardinal turn orientations and the four authored ordered sequences (mirrored paths reuse a sequence); the full sequences are asserted against the port in `game/tools/c64-train-turn-animation-test.ts`. The regression test checks **120 per-tick frame writes** against the original 6502 oracle.

## Port change

The C64 renderer now receives the turn's incoming/outgoing cardinal directions and normalized progress from `projectRobotOnCurve`. It selects from the matching original 15-frame sequence using source-derived progress boundaries, while straight travel continues to use the existing source-bitmap heading selection. The boundaries come from projecting the original per-tick positions onto the same 12-pixel quarter-circle; they are not uniform angular/tick fractions because the 6502 path is pixel-quantized. A first uniform `floor(progress * 15)` mapping missed 38 of the 120 source poses, so it was replaced with these source-derived boundaries. The regression test derives progress independently from each oracle pose and checks the frame written at that pose. The extracted sequence is used only while the train is on a quarter-turn; the goal glyph remains upright in the reserved sprite byte as before.

This replaces the incorrect assumption that a bitmap's major axis is enough to reproduce its turn animation. A diagnostic comparison of source frame writes with the naive nearest-bitmap-axis choice for each instantaneous source step gave **270 mismatches / 936 movement ticks (28.85%)**. That number is diagnostic, not a browser-render parity score: it samples discrete source steps and does not model web interpolation or raster timing.

## Validation and limits

Run `cd game && npm run test:c64:train-turn` for the source-backed sequence test. The broad `test:c64:graphics` suite currently fails earlier in its existing native-mask assertion (`heading 0,1`, expected anchored frame `$20` at pixel `(18,11)`); it does not reach the new sequence assertions. The source turn regression is therefore kept as a separate, fast test. Full frame-by-frame browser screenshot parity through curve interpolation remains a separate validation task.
