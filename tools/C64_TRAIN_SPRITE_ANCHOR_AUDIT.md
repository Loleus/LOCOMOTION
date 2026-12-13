# C64 train sprite anchor — source execution audit

Correction: my earlier statement that the northbound two-pixel mark is a legitimate visible A glyph was too strong. The `$6AE5` routine does write `$0C` into a destination-A sprite buffer, and the test CPU shows the sprite-control registers being set, but that is not a full VIC per-pixel capture or comparison with the user's source-video frame. The user reports that the visible pair is junk from misread cells and does not appear behind trains in the original footage; treat the pair as an unresolved rendering artifact, not as a confirmed glyph. The previous TS test also asserted that pair's display; I removed that assertion. This audit now limits itself to source sprite-buffer bytes and body anchoring.

## Original source coordinates

`$6AE5` writes VIC sprite coordinates at `$781D/$781E` from A1's station map index. Hardware sprite coordinates are relative to the VIC display; the native 320×200 bitmap viewport begins at X=24, Y=50. Converting those register values yields the bitmap-space sprite origin. For all three A1 stations the original result is exactly the route point minus `(8,13)`:

| Start | Route point | VIC X/Y | Bitmap-space origin |
|---|---:|---:|---:|
| A | (228,12) | (244,49) | (220,-1) |
| B | (60,108) | (76,145) | (52,95) |
| C | (108,108) | (124,145) | (100,95) |

The A origin's negative Y is the source sprite canvas extending above the 320×200 bitmap; the drawing system clips it naturally. On the B→A northbound path, after the 80-frame source hold, `$750E` moves the sprite one pixel up: the bitmap-space origin changes from (52,95) to (52,94), while the route point changes from (60,108) to (60,107). The offset remains unchanged.

`$6AE5` writes destination A's first pattern byte `$0C` into sprite byte 3, row 1. A byte-level decoder reads that pattern as one two-pixel multicolor pair at sprite offset `(20,1)`, which would map to `(72,96)` at B's initial route point under the current VIC coordinate assumptions. The actual source-video evidence conflicts with treating this as a visible trailing pair; a correct full-VIC/cell decode is still required before using that inference to decide product pixels.

The source-authored frame bodies `$20–$33` have centroids within one pixel of the fixed native `(8,13)` body anchor. Their opaque bounding boxes vary; centering those boxes independently changes their origin. The renderer uses the source-derived top-left `routePoint - (8,13)` for the body. The separate glyph byte's visual interpretation remains open.

Reproduce the source buffer/coordinate trace with `python3 tools/c64_train_sprite_anchor_audit.py`. `cd game && npm run test:c64:train-anchor` checks northbound frame `$20` and a body pixel at the source sprite anchor; it deliberately does not assert the disputed two-pixel glyph output.

## Limits

This proves the anchor and glyph-row placement for source A1 and all 20 extracted body-frame shapes. It does not explain the EXTRA parcel; the optional cargo trigger and any separate C64 overlay remain open.
