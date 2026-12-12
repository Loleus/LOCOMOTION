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

## Original PRG bootstrap and reconstruction boundary

The available `prg/LOCOMOTION   [I].PRG` is a 38,464-byte PRG loading at
`$0801` (payload `$0801–$9E3E`) with a BASIC `SYS 2051` line. The SYS trampoline
enters at `$0803`; its `BVC` lands at `$080B`. That bootstrap copies setup bytes
from `$9D1D/$9D23`, relocates the full 256-byte block `$9D3F–$9E3E` to
`$06E8–$07E7`, then jumps to `$0707`. The relocated block does contain the
helpers at `$07BB/$07CD` (their source bytes are at `$9E12/$9E24`), so they are
not missing external code. The original PRG has a self-contained low-memory
bootstrap/loader stage.

This corrects the earlier inference that `$0707` and its helpers must have
been preloaded by a disk loader. What remains unmodeled is the authentic
execution context and behavior of this bootstrap, not its relocated code: the
existing `$8000` diagnostic starts inside the reconstructed image and skips
this initialization, while the attempted PRG run used simplified ROM/device
stubs and wandered to `$003A`. That endpoint is not evidence about the real
program and its cause has not yet been isolated.

The earlier `$9EA7 RTS` returning to `$3E9F` now has a candidate explanation
within the `$8000` diagnostic (the RLE overrun below corrupts live code and the
IRQ handler); whether that matches authentic PRG runtime is still unverified.
Do not patch or seed a guessed return address. Next, resolve the RLE
end-boundary mismatch, then repeat the embedded PRG/bootstrap run with
sufficiently faithful BASIC/KERNAL and memory setup. Record the actual
SP/stack and zero-page state at game entry. No menu dispatch, screen, or
transition has yet been observed, and no graphics or game behavior has been
changed.

## First bitmap RLE overrun in the diagnostic path

The two observed `$9E88` intro-text calls are the only static `JSR $9E88`
references (`$9E1C` and `$9E2E`). After the second wait, execution proceeds at
`$9E3C` into the first bitmap routine `$9F88`; the later `$9EA7 RTS` seen in the
long trace is **not** a third verified call to `$9E88`.

A bounded source-level audit (`python3 tools/c64_intro_rle_bounds_audit.py`)
found a concrete mismatch in the first bitmap stream. `$9F88` starts output at
`$2000` and tests for the exact endpoint `$3F40`. The `$D000` stream's final
run starts at output offset 7,925 and is `$19 $FF $FF`: 255 bytes. The visible
8,000-byte bitmap ends after 75 bytes of that run, but the 6502 run loop writes
the whole run before it tests the endpoint. An instruction-by-instruction CPU
probe reproduces the first padding write `$3F40=$FF` at `$9FBD` (Y=`$4B`).
Completing that final run produces 8,180 output bytes before the source
cursor reaches `$D7DC`—180 past the visible bitmap. The existing PNG decoder
deliberately truncates to the first 8,000 visible bytes; that is valid for
extracting visible pixels but does not prove
the original routine returns normally.

In the longer diagnostic execution, the routine continues beyond the expected
bitmap boundary, eventually writes through live RAM including the IRQ code at
`$8628`, and the later IRQ/stack trace becomes invalid; `$9EA7` then pops
`$3E9F` and reaches `$3EA0`. This explains the *diagnostic* bad continuation
without attributing it to a missing external loader or a genuine third text
call. It is not yet proof that the original C64 run does the same: the next
step is to reconcile the source bytes, runtime bank/state, and exact intended
RLE boundary before drawing conclusions about a game bug or trying to bound the
run artificially. The regression checks the first boundary crossing and keeps
the 8,000-visible-byte extraction distinct from full routine behavior.
