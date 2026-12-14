# Gameplay IRQ timing audit

`c64_gameplay_irq_timing_audit.py` is a reproducible, controlled trace of the
source gameplay IRQ at `$6DC0`. It starts from the source-derived initialized
level RAM made by `c64_startup_order.prepare`, enables a raster IRQ for line
`$EA`, advances from line `$E9`, follows the RAM vector `$6DBE`, and runs the
actual handler through `RTI`. The synthetic mainline is only a harmless clock
loop; it does not run game logic while the IRQ is active.

Run from the repository root:

```sh
python3 tools/c64_gameplay_irq_timing_audit.py --level 1 --seed 1
```

## Result observed

For level 1, seed 1, control `$00`, the diagnostic run enters at raster line
234 and takes 13,372 PAL cycles from interrupt entry to the balanced `RTI`—
212.25 scanlines. In this initialized state, the handler path writes 72 bytes
in `$2000-$3FFF`, 17 screen-RAM bytes, 34 VIC-register writes (33 distinct
register addresses), and 9 color-RAM bytes. The first traced bitmap write is
in an instruction beginning at line 309, before raster wrap; screen/color
store instructions begin at line 23 after wrap, followed by sprite/VIC store
instructions around line 28. These event locations are instruction-start
markers, not bus-write-cycle timestamps. The handler does not
acknowledge `$D019` until line 133 of the next frame (`PC=$6E23`), then rearms
`$D012=$EA` at line 133, cycle 62 (`PC=$6E28`); `RTI` follows at line 134.
This pins down a concrete long IRQ path that spans a frame and performs its
acknowledge/rearm near completion, making it a timing lead for comparison with
the port—not yet a causal explanation of its visible difference.

The same trace was repeated for level 1/seed 2, level 2/seed 1, and level
10/seed 1: each took 13,362–13,399 cycles and made the same write counts,
while the target RAM addresses varied with level data.

## Natural gameplay IRQ cross-check

`python3 tools/c64_game_screen_init_audit.py` now reports timing and display
writes around the first naturally scheduled train birth. It follows the
post-depack FLT path through the original menu, joystick selection of SPIEL / START,
source board setup, and scheduler; it does not seed a train slot. In the first
three gameplay IRQs before/at birth, the actual RAM vector enters at `$6DBE`
with the compare at line 234. Their measured handler durations are 13,533,
15,650, and 14,040 cycles (about 215, 248, and 223 lines); all three return
with a balanced IRQ stack. Their `$D019` acknowledge and `$D012=$EA` rearm are
at lines 136, 170, and 144 respectively, after raster wrap. Each IRQ writes
72 bitmap-range bytes, 19 screen bytes, 9 color bytes, and 34 VIC registers;
the birth IRQ writes 300 sprite-RAM bytes rather than 294 because it also
writes the six destination-glyph rows. Those six stores occur at lines 136–138;
the following IRQ projects the new sprite to VIC `(124,145)` at lines 36–37.

The write addresses separate effective changes from repeated writes. In
birth IRQ 2253, the 72 `$7488` bitmap writes cover a 3×3 character-cell patch
at pixels `x=96..119`, `y=24..47`, but **none of those bytes changes** in this
natural state. Their last write is at raster 21; the patch's next scan is
approximately raster 74. Likewise, the late write `$060E=$0A` at `$6BE1`
reasserts the existing value (`$0A->$0A`) in station B's cell and is not a
visible color transition.

The one changed screen-matrix byte is instead `$05ED: $0A->$07`, whose
`$6BE1` store instruction begins at raster 142, cycle 8 in this model (the
actual bus-write phase is not modeled). Relative to `$0400`, that is cell column 13,
row 12: pixels `x=104..111`, `y=96..103`, the source station-C glyph cell
identified in `C64_STATION_MARKER_AUDIT.md`. Its next scan is estimated near
raster 146, only a few lines after the write. In this IRQ, the only effective
RAM changes among the tracked display regions are that screen byte and six
sprite-glyph bytes; the 72 bitmap and 9 Color RAM stores are repeats. The
natural source frame
`tools/visuals/c64-game-first-natural-train-first-irq.png` shows the station-C
cell in palette 7's yellow, consistent with the `$0A->$07` update. This pins a
specific visible source transition to the raster phase, but does not establish
a port mismatch. Raster-to-screen timing uses the project's top-border
mapping; exact VIC fetch timing is not modeled.

This is a concrete natural gameplay path, not just the isolated synthetic idle
harness: it confirms the source handler holds the CPU across raster wrap while
updating displayed state. It still does **not** prove which pixels the VIC
actually displays at each instant or identify the port's visual mismatch.
`C64RasterCPU` omits sprite DMA/badline steals and per-pixel fetch, and this
path starts from the post-depack FLT snapshot rather than an authentic disk
boot. The natural trace logs writes at the start of the executing 6502
instruction; the isolated train trace reports a nominal final store cycle
inferred from instruction length, not from a bus-phase CPU. Neither is a
cycle-exact store timestamp. A frame-level source/port comparison is still
needed for a causal visual diagnosis.
