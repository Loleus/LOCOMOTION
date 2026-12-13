# C64 train sprite anchor — source execution audit

The reported two-pixel mark remains **unresolved** and is not treated as a legitimate glyph or tail. The user attributes it to incorrectly read cells; the supplied video has not been independently viewed. Earlier source-buffer-only tests were insufficient to decide the visible result. This note records the later RAM/VIC raster work without overriding that observation.

## Original source coordinates

`$6AE5` writes VIC sprite coordinates at `$781D/$781E` from A1's station map index. Hardware sprite coordinates are relative to the VIC display; the native 320×200 bitmap viewport begins at X=24, Y=50. Converting those register values yields the bitmap-space sprite origin. For all three A1 stations the original result is exactly the route point minus `(8,13)`:

| Start | Route point | VIC X/Y | Bitmap-space origin |
|---|---:|---:|---:|
| A | (228,12) | (244,49) | (220,-1) |
| B | (60,108) | (76,145) | (52,95) |
| C | (108,108) | (124,145) | (100,95) |

The A origin's negative Y is the source sprite canvas extending above the 320×200 bitmap; the VIC clips it naturally. On B→A, after the 80-period source hold, `$750E` moves the sprite one pixel north: source position `(76,145)` → `(76,144)`, hence bitmap-space origin `(52,95)` → `(52,94)`. The offset remains unchanged.

## Correct RAM → VIC path

A correction to earlier notes: the source frame is **not** read from `$E400`. `$C817/$C82F` supplies the source address for each frame; frame `$20` resolves to `$0800` (the idle frame `$34` in the observed start resolves to `$0D00`). `$C867/$C86E` supplies the destination for sprite slot 0, `$0E40`. `$71AF` calls `$C875` for the seven train slots, and the screen pointer `$39` addresses `$0E40` in the selected VIC bank.

`$C875` does not copy a contiguous 63-byte record. Its unrolled stores write only offsets 0 and 1 of each 3-byte row—42 body-byte writes across 21 rows—leaving the third byte untouched. `$6AE5` points at `$0E45` and writes the six complemented `$C678` glyph rows at `$0E45 + 3*n`, rows 1–6. That reserved-byte behavior explains how the source body updates while the destination data stays in its sprite lane; it does **not** by itself establish whether the user's reported pair is the same pixels.

`python3 tools/c64_vic_train_raster_audit.py` now runs the original A1 B→A setup and `$750E` movement, captures source VIC register writes, reads active sprite bytes through the live `$07F8` pointer table, and decodes the 320×200 bitmap/screen/Color-RAM plus sprite state. The display base comes from `extract_tiles.clean_capture(0,2)`, not the shortcut `c64_startup_order.prepare()` alone: that shortcut has the same 13×8 A1 cell map but skips SHAPES loading and leaves three 8×8 screen/bitmap/Color-RAM cells different. The audit also verifies that the clean bitmap raster matches `board_A1.png` at **0 RGB pixels**.

At northbound frame `$20`, steps 80–82, it verifies source `$0800` → active sprite `$0E40`, VIC pointer `$39`, position Y=145/144/143, multicolor on, and no expansion. The current port's **body** decoding matches live VIC outside the reserved third byte at **0 pixels** on each of those poses; over the source A1 bitmap, the corresponding body composites also differ by **0 palette pixels**. The audit now also decodes the unmasked full source sprite at step 81 instead of treating that column as absent: its raster contains 24 nontransparent pixels in the reserved third-byte column, and the static bitmap compositor changes those 24 scene pixels. The first two are `(72,95)` and `(73,95)`; the others form the remaining letter-like rows, all in palette index 1. This establishes what the current static register/RAM compositor produces, but not that the pair at `(72,95)` is the user's reported mark. No independent source-video raster is available here, and the static model still omits cycle-exact DMA/IRQ effects. The body parity assertions continue to exclude this column, but the new diagnostic does not mask it from the report or scene composition.

This is a focused static-pose audit, not a cycle-exact VIC DMA/IRQ emulation or a browser screenshot comparison. It does not yet compare the user's specific two-pixel mark or rule out a cell-read/composition issue in another state. No product pixels were hidden or erased.

## Remaining investigation

The sprite data, pointer and northbound position now have a reproducible source path. Next compare cell/bitmap reads and the complete rendered scene around the reported mark, preserving exact source cell contents and sprite priority. The sprite result above is limited to the tested A1 B→A pose and is not a claim that the reported mark is a correct destination glyph.

The source-authored `$20–$33` frame bodies keep their centroid within one pixel of the fixed `(8,13)` anchor; their opaque bounds vary. The renderer uses the source-derived top-left `routePoint - (8,13)`. The separate glyph-byte data is traced above, but its relation to the reported pixels remains open.
