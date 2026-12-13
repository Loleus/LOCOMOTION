# C64 station labels and train glyphs — source-capture audit

This source-reconstruction note records the bitmap and sprite evidence used by the renderer. The repeatable capture is `tools/visuals/c64-game-start-bitmap-layer-cell-1-0.png`, produced by the natural post-depack FLT `SPIEL → START` path and one source joystick/FIRE edit. Its paired VIC sprite layer contains only the cursor; the station markers are already present in the bitmap layer.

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

- The source `$6AE5` routine reads six rows from `$C678 + 8*destination`, complements the bits, and writes pattern bytes into sprite byte 3, rows 1–6. For destination A, the first byte is `$0C` (`00001100`). My earlier interpretation of it as the visible two-pixel pair was too confident: the user's source-video evidence says the apparent Y pair is junk, while our current tests only cover RAM writes and a simplified sprite draw—not the full original VIC cell/composition path. I no longer treat those pixels as a confirmed glyph or a solved defect. The body anchor correction is separate; exact visibility of the disputed pixels remains open. See `tools/C64_TRAIN_SPRITE_ANCHOR_AUDIT.md`.
- `$71AF/$C875` builds the original 24×21 train body and `$6AE5` adds the destination glyph separately. `python3 tools/c64_train_sprite_oracle.py` verifies the source body across all 108 levels. `python3 tools/c64_train_spawn_write_audit.py` executes an A1 birth in the original 6502 and confirms that `$6AE5` writes the destination glyph into sprite-byte 3, rows 1–6, plus state/position/color/route fields; it does not write a separate cargo field in that routine. This only excludes cargo from the materialization routine's writes, not from later code or another VIC/bitmap layer.
- **Correction and provenance of the disappearing parcel:** the brown/gold 5×5 pixel-art badge in the C64 renderer was hand-drawn in TypeScript (`drawC64TrainArtifact`), using palette colors and a placement heuristic. It was **not** extracted from a C64 sprite, bitmap, or source routine. Commit `e139ce7` added it as a visual adaptation; its test checked synthetic drawing and computed positions for all four headings (with draw assertions for north/south), but compared none of those pixels with a source capture. The code comment did call it an adaptation, but adding it to the C64 renderer and testing it as train art was misleading. Revert `c3fb581` removed it, which is why it disappeared. I should not have presented that visual as evidence of original EXTRA cargo. The separate HD `drawRobot` parcel is also modern hand-drawn art. `Engine`'s `rnd() < 0.14` bonus flag is a web-game heuristic, not evidence of the original game's cargo probability. Current authentic-C64 `drawC64Train` does not draw that bonus flag. Whether the original has a separate EXTRA-cargo trigger or overlay remains unverified; the source sprite/materialization audits do not rule one out.

## Scope

The guessed train-artifact/package changes remain absent from the product code. Station-label backing/placement and the A1 train-sprite anchor now have separate source-backed regression tests (`npm run test:c64:station-markers`, `npm run test:c64:train-anchor`). These audits cover the recovered A1 raster and B→A source movement; they do not yet establish matching marker-cell geometry on every board/state or explain the optional EXTRA cargo.
