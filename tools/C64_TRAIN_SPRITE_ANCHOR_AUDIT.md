# C64 train sprite anchor — source execution audit

The northbound two-pixel mark was not an invented artifact: it is the first row of the destination glyph when the goal is A. The problem was its Y placement in the TS renderer, which re-centered the bounding box of each directional frame and therefore moved the glyph along with that variable box.

## Original source coordinates

`$6AE5` writes VIC sprite coordinates at `$781D/$781E` from A1's station map index. Hardware sprite coordinates are relative to the VIC display; the native 320×200 bitmap viewport begins at X=24, Y=50. Converting those register values yields the bitmap-space sprite origin. For all three A1 stations the original result is exactly the route point minus `(8,13)`:

| Start | Route point | VIC X/Y | Bitmap-space origin |
|---|---:|---:|---:|
| A | (228,12) | (244,49) | (220,-1) |
| B | (60,108) | (76,145) | (52,95) |
| C | (108,108) | (124,145) | (100,95) |

The A origin's negative Y is the source sprite canvas extending above the 320×200 bitmap; the drawing system clips it naturally. On the B→A northbound path, after the 80-frame source hold, `$750E` moves the sprite one pixel up: the bitmap-space origin changes from (52,95) to (52,94), while the route point changes from (60,108) to (60,107). The offset remains unchanged.

`$6AE5` writes destination A's first glyph row `$0C` into sprite byte 3, row 1. In multicolor pixels, `$0C` activates one two-pixel pair at sprite offset `(20,1)`. Therefore at B's initial route point, the pair belongs at bitmap `(72,96)`; after one northbound step it moves to `(72,95)`. This ties the pair to the train's sprite origin, not to the changing bounding box of the body.

The source-authored frame bodies `$20–$33` have centroids within one pixel of the fixed native `(8,13)` body anchor. Their opaque bounding boxes vary; centering those boxes independently changes their origin, and in frame `$20` places the glyph several pixels too low. The TS renderer now uses the fixed `$6AE5`-derived top-left `routePoint - (8,13)` for both the body and the reserved glyph byte.

Reproduce the source proof with `python3 tools/c64_train_sprite_anchor_audit.py`. `cd game && npm run test:c64:train-anchor` checks that the renderer selects frame `$20` northbound and places A's first pair at `(72,96)` for the tested source route point.

## Limits

This proves the anchor and glyph-row placement for source A1 and all 20 extracted body-frame shapes. It does not explain the EXTRA parcel; the optional cargo trigger and any separate C64 overlay remain open.
