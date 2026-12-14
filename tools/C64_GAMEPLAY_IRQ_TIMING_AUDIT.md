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
at line 309, before raster wrap; screen/color writes begin at line 23 after
wrap, followed by sprite/VIC writes around line 28. The handler does not
acknowledge `$D019` until line 133 of the next frame (`PC=$6E23`), then rearms
`$D012=$EA` at line 133, cycle 62 (`PC=$6E28`); `RTI` follows at line 134.
This pins down a concrete long IRQ path that spans a frame and performs its
acknowledge/rearm near completion, making it a timing lead for comparison with
the port—not yet a causal explanation of its visible difference.

The same trace was repeated for level 1/seed 2, level 2/seed 1, and level
10/seed 1: each took 13,362–13,399 cycles and made the same write counts,
while the target RAM addresses varied with level data.

These measurements are **not** a cycle-exact proof of displayed output. The
existing `C64RasterCPU` models PAL scanline compares and instruction cycles,
but not sprite DMA/badline steals or VIC pixel fetches. The harness also does
not recreate the game's authentic mainline, VIC display setup, or a captured
frame. Therefore it establishes what this initialized source handler does in
the diagnostic timing model, not that the late writes caused a particular
visible difference. A full runtime trace/render comparison is still needed to
settle that causal link.
