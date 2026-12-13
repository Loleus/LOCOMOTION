# C64 train sprite anchor — source execution audit

The user's new observation—that the 2–3-pixel horizontal mark sits one pixel above the train letter and travels with the train—has a strong source-backed explanation. In the controlled A1 B→A trace, that exact kind of two-pixel row is the first row of the destination-A glyph written by `$6AE5` into the train's reserved third sprite byte. It is visually outside the locomotive body silhouette, but it is **inside the same 24×21 VIC sprite**, not a separate bitmap mark or detached sprite. The user's specific video frame has not been independently compared, so identity is strongly consistent, not independently proven.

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

`$C875` does not copy a contiguous 63-byte record. Its unrolled stores write only offsets 0 and 1 of each 3-byte row—42 body-byte writes across 21 rows—leaving the third byte untouched. `$6AE5` points at `$0E45` and writes the six complemented `$C678` glyph rows at `$0E45 + 3*n`, rows 1–6. The mark is not emitted by body-frame copying; it is the first row of the upright destination letter in that reserved byte-column. Because the byte-column is still part of the hardware sprite allocation and shares its VIC X/Y registers, its pixels travel with the train even though they sit outside the locomotive body silhouette.

`python3 tools/c64_vic_train_raster_audit.py` now runs the original A1 B→A setup and `$750E` movement, captures source VIC register writes, reads active sprite bytes through the live `$07F8` pointer table, and decodes the 320×200 bitmap/screen/Color-RAM plus sprite state. The display base comes from `extract_tiles.clean_capture(0,2)`, not the shortcut `c64_startup_order.prepare()` alone: that shortcut has the same 13×8 A1 cell map but skips SHAPES loading and leaves three 8×8 screen/bitmap/Color-RAM cells different. The audit also verifies that the clean bitmap raster matches `board_A1.png` at **0 RGB pixels**.

At birth, the source enables the sprite at animation `$34` (source `$0D00`): its locomotive body is blank, while the destination glyph is already visible in the preserved third byte. The first `$750E` path step changes to frame `$20`, making the body visible while the 80-tick station hold is still running. `c64_spawn_visibility_oracle.py` confirms this through natural IRQs for controlled seed 1 on A1/A2/A3: the body frame appears 1, 1 and 2 PAL frames after birth (dividers 2, 2 and 3).

At northbound frame `$20`, steps 80–82, the audit verifies source `$0800` → active sprite `$0E40`, VIC pointer `$39`, position Y=145/144/143, multicolor on, and no expansion. The current port's **body** decoding matches live VIC outside the reserved third byte at **0 pixels** on each of those poses; over the source A1 bitmap, the corresponding body composites also differ by **0 palette pixels**. The added moving-glyph check reads the real sprite raster at those same steps: the first-row pixels of destination A are `(72,96)–(73,96)`, `(72,95)–(73,95)`, then `(72,94)–(73,94)`. They shift exactly with the VIC Y register while screen RAM, bitmap RAM and Color RAM remain byte-identical through `$750E` movement. At birth this glyph is visible without the body; at step 81 the full reserved glyph column has 24 nontransparent pixels, and the static bitmap compositor changes those same 24 scene pixels. This strongly matches the user's description: a two-pixel top row, one raster row above the rest of the letter, follows the train because it is part of the same sprite. It is not outside the hardware sprite allocation, only outside the train-body portion. Exact identity still depends on matching the user's frame/destination letter; the source renderer test is not cycle-exact VIC DMA/IRQ emulation.

This is a focused source pose audit, not a cycle-exact VIC DMA/IRQ emulation or a browser screenshot comparison. No product pixels were hidden or erased. The new clue narrows the earlier ambiguity substantially: the described moving pair matches a real source glyph top-row pattern; it is not evidence of an extra cargo/bonus overlay.

## Remaining investigation

The sprite data, pointer, destination glyph and northbound position now have a reproducible source path. Remaining verification is to compare the exact user-visible frame/destination letter and browser composite against the original video, if an exact reference frame is available. The current result is proven for A1 destination A at movement steps 80–82; it should not be generalized to every destination letter, animation frame, or VIC cycle phase without those checks.

The source-authored `$20–$33` frame bodies keep their centroid within one pixel of the fixed `(8,13)` anchor; their opaque bounds vary. The renderer uses the source-derived top-left `routePoint - (8,13)`. The focused `c64-train-anchor-test.ts` now checks both a body pixel and the two-pixel top row of destination A at the source row-1 placement; this corroborates the moving-VIC oracle for the browser renderer, without claiming full browser-frame parity.
