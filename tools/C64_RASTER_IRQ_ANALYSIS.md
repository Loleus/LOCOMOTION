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

## Further IRQ path coverage (1,000,000-instruction diagnostic)

A branch/cadence trace over the same bounded run saw all 149 IRQ entries at
raster line 5, from frames 24 through 172. Every IRQ reached `$86B5`/RTI, and
the interrupted SP was restored in all 149 cases. The handler's top-level
branches called `$9F14` 142 times and `$A4CE` 74 times; `$9504` was not called
in this capture. The `$8627` countdown reaches zero at frame 99, after which
`$A4CE` runs once per IRQ through frame 172. Its `$A012` wait passes immediately
in this captured state (`$A012=1`), and those longer calls return around raster
line 30 in the scanline model. `$9F59` stayed nonzero, so this startup capture does not
exercise the later sprite-update branch at `$8659`, the gameplay/update
subroutines behind it, or the `$8680` raster polling loop. The initial IRQ
entries have `$9F58=0`; later entries run the animation-delay path while the
main code remains at `$9E9D` waiting for `$9F58`.

Measured IRQ durations in this simplified instruction/scanline model ranged
from 81 to 1,655 modeled CPU cycles (mean about 670). That spread reflects
source-path work and raster waits in the diagnostic model, not a cycle-exact
hardware timing claim: bus steals and pixel timing are omitted. The recurring
line-5 compare and RTI/stack checks are verified for this boot phase; coverage
of the handler's alternate gameplay branches remains open. The longer run's
later low-memory continuation is still a diagnostic limitation and is not
evidence of an IRQ or game defect.

## Natural wait cadence through both intro text cards

Dalszy przebieg `C64RasterCPU` od `$8000` bez ręcznej zmiany `$9F58` wykonał 4 mln instrukcji: **493 IRQ w 624 modelowanych PAL ramkach**. Do drugiej karty wraca po naturalnym odliczeniu z `$9F56/$9F57`; `$9F58` jest bramką zwalnianą przez IRQ, a main pozostaje przy `$9E9D/$9EA0`. W śladzie wystąpiły dwa wejścia do `$8867` i 26 do `$9699`, odpowiadające oryginalnemu blitterowi dwóch kart tekstowych.

Po zakończeniu drugiego oczekiwania dalszy PC znalazł się w niskiej pamięci (`$3FBF` przy końcu przebiegu). Ta 64KB rekonstrukcja nie zawiera powrotnego stanu loadera, a subset CPU/VIC nie jest pełnym bootem KERNAL/dysk; nie dotarł do `$8047`/dispatchu stanów, więc to nadal **nie** jest ślad menu ani przejścia. Nie wymuszać wejścia do menu przez ręczne ustawienie flagi/indeksu stanu: taka ścieżka nie ma jeszcze źródłowo poprawnego kontekstu.

## Model limits and scope

This is a diagnostic CPU/VIC subset, not a complete C64 emulator. It does not
model sprite DMA, badline bus steals, cycle-positioned VIC fetches, the full
KERNAL/keyboard, or pixel-level border timing. Thus IRQ/frame counts and the
RAM bitmap/screen contents are useful source-path evidence, not a claim of
cycle-perfect video. `capture_path()` is deliberately bounded (default one
million instructions): the unpacked 64KB image does not retain the original
loader's caller return address, and the later execution eventually runs into
an invalid continuation. It does not claim to reach the menu or capture the
logo.

The RLE and text paths are now traced far enough to export the two `$D000`/
`$D800` bitmap cards and the original `KINGSOFT PRESENTS` / `A GAME BY` text
masks directly from source RAM and the active `$8867/$9699` blitter. See
`C64_TITLE_CARD_SOURCE_AUDIT.md` and the deterministic exporters in `tools/`.
The bitmap cards use their original screen/color tables; exact first-frame
`$D016` state still depends on the missing loader zero-page state, so the
color PNGs remain candidates and are not wired into menu rendering. The two
intro text PNGs are monochrome masks, not full VIC palette renders. Continue
with loader-state recovery and compare the third-party reference only after it
can be opened; the AmigaFrance image URLs currently return HTTP 500. Switch
artwork/color verification also remains open; station digits and train labels
are outside this pass.
