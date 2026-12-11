# PAL raster IRQ investigation (original boot path)

## Verified execution

`c64_raster_machine.py` now runs the unpacked image from `$8000` with a
6510-compatible instruction-cycle budget and PAL raster timing (63 cycles ×
312 lines). `c64_raster_irq_oracle.py` is the repeatable regression command:

```sh
python3 tools/c64_raster_irq_oracle.py
```

The million-instruction source-path run currently reports **149 raster IRQs
across 172 PAL frames**, 1,619 writes to `$0400-$07FF` (screen RAM), and 8,464
writes to `$2000-$3FFF` (bitmap RAM). At the tested point the IRQ compare is
`$D012=$05`, the VIC IRQ mask is `$D01A=$01`, and after the game banks out the KERNAL
(`$01=$35`) the RAM IRQ vector resolves to `$8628`. The CPU is still in the game's raster-wait loop (`$9E9D/$9EA0`);
`$D011=$3B`, `$D016=$C8`, and `$D018=$18` select high-resolution bitmap mode
with screen RAM at `$0400` and bitmap at `$2000`. The captured display at this
stage contains the original `KINGSOFT PRESENTS` title card; a later point in
the same boot animation displays `A GAME BY`.

The test also exercises the two emulator semantics that made this path
reliable: `RTI` restores the interrupt-disable flag from the stacked status,
and NMOS `INC`/`DEC` performs the old-value dummy write before the modified
write. This matters because the source IRQ acknowledges VIC `$D019` using an
RMW instruction; `$D019` is write-one-to-clear. The current model checks the
acknowledgement and that interrupts recur, rather than treating the first
interrupt as proof of a working raster path.

## Limits and next extraction steps

This is a diagnostic CPU/VIC subset, not a complete C64 emulator. It does not
model sprite DMA, badline bus steals, cycle-positioned VIC fetches, the full
KERNAL/keyboard, or pixel-level border timing. Thus IRQ/frame counts and the
RAM bitmap/screen contents are useful source-path evidence, not a claim of
cycle-perfect video. `capture_path()` is deliberately bounded (default one
million instructions): the unpacked 64KB image does not retain the original
loader's caller return address, and the later execution eventually runs into
an invalid continuation. It does not claim to reach the menu or capture the
logo.

Next, trace which source tables and drawing/decompression routines produce
the bitmap title cards, then export the logo/font directly from those binary
sources. Do not use the rendered capture as the recovered asset. Switch
artwork/color verification also remains open; station digits and train labels
are outside this pass.
