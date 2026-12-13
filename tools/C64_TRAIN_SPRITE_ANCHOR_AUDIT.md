# C64 train sprite anchor — source execution audit

The previous note over-interpreted a resemblance between the reported visual mark and a source glyph row. The user has explicitly corrected that conclusion: the reported artifact above the train on the Y axis is wrong, while the absence of a comparable artifact along X is correct. Do not mark that mismatch resolved or suppress pixels based only on the old A1 pose. Source execution confirms that `$6AE5` writes a destination glyph into the sprite's reserved third byte; that is a separate established fact, not proof that the user's reported artifact is the expected glyph or that its current port placement is correct. The exact visual mismatch remains open pending an orientation-aligned source-versus-port comparison.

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

At northbound frame `$20`, steps 80–82, the audit verifies source `$0800` → active sprite `$0E40`, VIC pointer `$39`, position Y=145/144/143, multicolor on, and no expansion. The current port's **body** decoding matches live VIC outside the reserved third byte at **0 pixels** on each of those poses; over the source A1 bitmap, the corresponding body composites also differ by **0 palette pixels**. The source raster also confirms that destination A's first-row pixels move with VIC Y at `(72,96)–(73,96)`, `(72,95)–(73,95)`, then `(72,94)–(73,94)`. This confirms a moving glyph row exists in that controlled source pose, but does not establish that it is the mark identified by the user or that the browser renderer's full visual placement is acceptable. The static audit is not cycle-exact VIC DMA/IRQ emulation and is not a browser screenshot comparison.

## Natural first-train continuation (2026-12-08)

`tools/export_c64_first_natural_train.py` now continues the original `SPIEL → START` execution beyond the initial `$2A` eastbound pose, without forcing train coordinates, route, slot, or sprite data. It observes the first authored frame transition `$2A → $29` at source coordinates `[186,144]`, then follows the naturally executing turn through `$28,$27,$26,$25,$24,$23,$22,$21,$20`. At the `$20` completion boundary the source position is `[196,133]`; after eight settling IRQs, slot 0 remains `$20` at `[196,130]`. Destination byte rows remain `3c 33 3c 33 33 3c` (B) for slot 0 and `0c 33 30 30 33 0c` (C) for slot 1. Three added source-raster exports show the full scene, transparent sprite layer and bitmap at the turn capture: `c64-game-first-train-first-turn.png`, `...-first-turn-sprites.png`, and `...-first-turn-bitmap.png`.

This confirms the source's curve frame sequence and captures the two actual destination glyph byte patterns through the turn. The anchor test now renders both active trains at those source coordinates and compares against the natural VIC sprite layer: after masking cursor slot 7, **all 368 opaque train pixels and their RGB colors match exactly** (0 mask and color mismatches). This validates this specific `$20` turn-completion pose against the port's `drawC64Train`, including both destination glyphs. It still does **not** identify the user's reported wrong Y-axis artifact or prove parity in the exact frame/orientation they meant; that report remains open. No renderer pixels were changed because the direct natural-turn comparison found no discrepancy in this pose. Do not treat PNG regeneration or `--check` alone as visual validation.

The source-authored `$20–$33` frame bodies keep their centroid within one pixel of the fixed `(8,13)` anchor; their opaque bounds vary. The renderer uses source-derived top-left `routePoint - (8,13)`. Existing anchor tests cover a controlled A1 destination-A pose; they do not prove parity for this natural turn frame or resolve the user's specific artifact.
