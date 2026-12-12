# C64 station labels and train glyphs — source-capture audit

This is a source-reconstruction note, not a TypeScript gameplay change. The repeatable capture is `tools/visuals/c64-game-start-bitmap-layer-cell-1-0.png`, produced by the natural post-depack FLT `SPIEL → START` path and one source joystick/FIRE edit. Its paired VIC sprite layer contains only the cursor; the station markers are already present in the bitmap layer.

## A1 station labels

`python3 tools/c64_station_marker_capture_audit.py` checks the three A1 station neighborhoods against the original 320×200 bitmap capture. It reports **zero pixel differences** for the 8×6 source glyphs and their black surroundings: A/B show a 10×8 all-black-or-glyph region, while C shows 8×8. This is composite raster evidence; because the surrounding screen pixels are already black, it does not prove every padding pixel belongs to an explicit label plate. Following the user's observed one-row underline, the runtime draws a conservative 10×7 backing for vertical-rail labels and 8×7 for horizontal-rail labels; the final row remains the source bitmap's black background. The derived A1 centers are:

| Station | Station pixel | Terminal rail direction | Glyph center |
|---|---:|---|---:|
| A | (228, 12) | down | (220, 11) |
| B | (60, 108) | up | (52, 107) |
| C | (108, 108) | right | (108, 99) |

Correction to my previous note: its claim that a 10×8 black fill would overwrite 16 neighboring pixels was wrong. That count treated padding around the 8×6 glyph as neighboring artwork. In the recovered A1 composite, those surrounding pixels are also black; however, the raster alone cannot tell which are explicit label backing versus already-black bitmap background. So the implementation now paints only the source glyph area plus the one bottom row specified by the user, and does not claim the full black neighborhood is a label plate. This evidence is specific to recovered A1 and does not establish every board/state's exact backing geometry.

Reproduce the pixels with `python3 tools/c64_station_marker_capture_audit.py`. The audit reads the captured PNG with the Python standard library, reads glyph rows from `game/src/data/c64TrainGlyphs.json` (extracted from `$C678/$6AE5`), and compares each output RGB pixel.

## Train's white pixels and the brown parcel

- The source `$6AE5` routine reads six rows from `$C678 + 8*destination`, complements the bits, and writes the glyph into byte 2 of sprite rows 1–6. For destination A, the first glyph row is `$0C` (`00001100`), i.e. two adjacent active pixels in the source glyph. The recovered data proves these pixels are part of the letter, not an independent parcel shape. It does **not**, by itself, prove that a particular pair of white pixels seen in a moving capture is this glyph; that requires matching the live destination, sprite slot color, and heading/frame at that exact raster moment. Other destination letters have their own recovered six-row glyphs.
- `$71AF/$C875` builds the original 24×21 train body and `$6AE5` adds the destination glyph separately. `python3 tools/c64_train_sprite_oracle.py` verifies the source body across all 108 levels. `python3 tools/c64_train_spawn_write_audit.py` executes an A1 birth in the original 6502 and confirms that `$6AE5` writes the destination glyph into sprite-byte 3, rows 1–6, plus state/position/color/route fields; it does not write a separate cargo field in that routine. This only excludes cargo from the materialization routine's writes, not from later code or another VIC/bitmap layer. The brown 5×5 parcel added experimentally to the TS renderer was not recovered from the base sprite bytes and remains absent; its optional source trigger, exact graphic, and frequency still need an end-to-end source trace/capture.

## Scope

The guessed train-artifact/package changes remain absent from the product code. The station-label backing/placement now in the renderer is limited to the A1 evidence above and has a regression test (`cd game && npm run test:c64:station-markers`); this is a source-capture-backed correction, not an inference from the former TS renderer. It does not yet prove matching cell geometry on every board or state.
