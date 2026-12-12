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
line-5 compare and RTI/stack checks are verified for this startup phase; the
natural capture does not take the alternate gameplay branches. A separate
seeded model probe below now exercises several of them, without establishing
that those states occur in authentic gameplay. The longer run's later low-
memory continuation is still a diagnostic limitation, not evidence of an IRQ
or game defect.

## Seeded alternate IRQ path probe (not a boot trace)

`python3 tools/c64_raster_irq_branch_oracle.py` adds repeatable **model-only
instruction-path coverage** for the branch not reached by the natural intro
capture. The fixture raises a modelled line-5 compare, then enters the original
RAM vector `$8628`. Its explicitly seeded branch values are `$9F59=0`,
`$8626=$3B`, and `$9F58=0`: the source at `$8643-$8659` then reaches `$9504`
(sprite register updates), the two `$92C2` calls, `$87CD`, and the `$8680`
raster polling loop before acknowledging `$D019` and returning through
`$86B5`/RTI. With the image's `$9A97=0` and `$92B0=0`, it also reaches
`$91F7` once. The fixture checks sprite-register writes, four polling clears,
RTI register/status restoration, SP balance, and VIC acknowledgement. The
`$91F7` call reaches the diagnostic machine's KERNAL stub at `$EA87`; this
confirms instruction flow into the polling routine, not actual KERNAL keyboard
behavior.

A second fixture in the same script seeds `$9A96=1`, `$9A97=$40`,
`$9A98=0` (values associated with the `$9A5E/$9A92` setup) and runs 24
modelled raster IRQs against a tiny synthetic idle loop. It observes 23 calls
to `$9A4B`, after which that routine clears `$9A96/$9A97`; the 24th IRQ no
longer takes that sub-branch. All 24 entries return with balanced SP. This
extends coverage of the animation timer, but remains a seeded state-machine
test rather than a natural startup/gameplay trace.

A third fixture seeds a one-character keyboard buffer (`$C6=1`, `$0277=$0D`)
and `$92AF=1`. With the diagnostic `$EA87` KERNAL stub, `$91F7` parses the
queued Return byte and sets `$92B0` at `$9233`; the next modelled IRQ then takes
the opposite gate, skipping `$91F7` and `$87CD`. Both entries reach RTI with
balanced SP. This covers the parser transition from prepared RAM, not actual
KERNAL/CIA key acquisition or a naturally observed gameplay context.

A fourth fixture seeds `$939A=0` to follow the other `$92C2` path through the
`$DC00` port-A reads, the `$939A` state transition, and the return at `$9399`.
The current machine model supplies fixed `$FF` for CIA reads, so this is only
the model's no-input route; it does not establish real key/joystick handling.

These are **test inputs, not a captured original gameplay snapshot**: the
combined values are seeded to isolate the source branch, and the test does not
claim that this sequence occurs during an authentic C64 boot or gameplay. In
the source, `$9F59=0` is assigned at `$8044`, `$8626=$3B` at `$9E9A`, and
`$9F58=0` at `$85F5` (also `$9F29`); they have not been observed together on a
verified natural execution. `$9EA4` instead clears `$8626`, so it should not be
read as evidence for the combined fixture state. The probe establishes that
the present subset can execute the selected handler instructions coherently
under the fixture, not that its VIC line/pixel timing or hardware behavior is
cycle-exact.

The first one-IRQ fixture leaves the `$9A97`-gated `$9A4B` timer inactive; the
separate 24-IRQ fixture above covers that timer. Both sides of the `$92B0`
gate are covered, and the `$9233` producer is exercised from a seeded queue;
actual keyboard acquisition and its natural gameplay context remain
unverified. `$92C2` has model-only coverage for its fixed-`$FF` CIA input, not
for configurable peripheral states. The earlier million-instruction capture
still provides separate natural startup evidence. Keep these categories
distinct when interpreting future coverage.

The checked snapshot also contains a separate trainer prompt at `$0121 →
$0F00` which asks two Y/N questions and patches the crash-budget and clock
code; see `C64_TRAINER_INPUT_ANALYSIS.md` and
`c64_trainer_prompt_oracle.py`. Raster captures here start at `$8000` and do
not traverse that prompt, so they are not full startup traces.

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
masks directly from source RAM and the active `$8867/$9699` blitter. Isolated
execution of `$9EA8/$9EDE` also confirms that their corresponding `$F000-$FFFF`
screen/color pages are actually read and copied to screen/Color RAM; see
`c64_intro_frame_page_audit.py`. The diagnostic natural path has not reached
those helpers, and the source pages have not been shown to be IRQ inputs.
Continue instrumenting the original bootstrap/IRQ and main path to establish
which code reads/writes the unclassified RAM, and whether the screen/color
pages are reached after authentic initialization. See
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
been preloaded by a disk loader. A newer instrumented SYS-entry probe now runs
the original PRG through `$0803`, relocation, `$0C00` initialization and the
first raster IRQ; its explicit limits and RAM trace are recorded below. It
still does not supply authentic BASIC/KERNAL/disk state, so it is not yet a
complete original boot. The earlier CPU-only probe that wandered to `$003A`
remains a failed/underspecified run, not evidence about original behavior.

The earlier `$9EA7 RTS` returning to `$3E9F` now has a candidate explanation
within the `$8000` diagnostic (the RLE overrun below corrupts live code and the
IRQ handler); whether that matches authentic PRG runtime is still unverified.
Do not patch or seed a guessed return address. Next, resolve the RLE
end-boundary mismatch, then repeat the embedded PRG/bootstrap run with
sufficiently faithful BASIC/KERNAL and memory setup. Record the actual
SP/stack and zero-page state at game entry. No menu dispatch, screen, or
transition has yet been observed, and no graphics or game behavior has been
changed.

## Embedded PRG SYS-entry and first-IRQ memory trace

`python3 tools/c64_prg_boot_irq_trace.py` starts the actual
`prg/LOCOMOTION   [I].PRG` at its BASIC SYS target `$0803`, rather than at the
unpacked `$8000` image. The harness uses a zero-filled 64KB baseline with the
PRG loaded at `$0801`, `$01=$37`, `SP=$FF`, and `V=0` at SYS entry. It executes
the PRG's own `$9D3F-$9E3E` relocation/depacking stage and reaches `$0C00`.
The program changes `$01` `$37 → $38 → $37 → $D6`, installs `$0314=$0C63`,
sets the raster/VIC registers, and waits at `$0C60`. The synthetic KERNAL
bridge supplies `$FFFE→$FF48`, saves A/X/Y, dispatches through `$0314`, and
restores registers/RTIs through `$EA31`; this is only the common IRQ calling
convention, not KERNAL/BASIC or disk services.

The first modeled IRQ interrupts `$0C60` at cycle 11,703,703 (model frame 595,
line 133) and dispatches to `$0C63`. In a 5,000,000-instruction span (about
1.9 million after that IRQ), the CPU remains in the startup/IRQ path at `$0C8B`,
with `$01=$D6`, `SP=$3B`; no completed IRQ `RTI` was observed. `$0C8B` is
currently polling `$D012` for raster line `$8A` (138) while the model is at line
116. The processor I flag stayed set after IRQ entry. This is not a verified
handler completion or evidence of an original-C64 defect: the power-on RAM
pattern and full BASIC/KERNAL/device state remain absent.

RAM-bus coverage for this bounded trace (instruction and operand fetches are
included; reads mapped to ROM/I/O are excluded; writes under ROM are still
RAM writes):

| Region | RAM reads | RAM writes |
| --- | ---: | ---: |
| `$0000-$0FFF` | 15,820,601 / 2,941 addresses | 1,859,329 / 3,333 addresses |
| `$1000-$1FFF` | 210,336 / 4,096 | 14,483 / 4,096 |
| `$2000-$2FFF` | 1,124,549 / 4,096 | 8,496 / 4,096 |
| `$3000-$3FFF` | 10,760 / 4,096 | 8,192 / 4,096 |
| `$4000-$4FFF` | 10,960 / 4,096 | 8,192 / 4,096 |
| `$5000-$5FFF` | 10,450 / 4,096 | 8,192 / 4,096 |
| `$6000-$6FFF` | 9,700 / 4,096 | 8,192 / 4,096 |
| `$7000-$7FFF` | 10,109 / 4,096 | 8,192 / 4,096 |
| `$8000-$8FFF` | 10,372 / 4,096 | 8,192 / 4,096 |
| `$9000-$9FFF` | 10,394 / 4,096 | 8,193 / 4,096 |
| `$A000-$AFFF` | 7,110 / 4,096 | 8,192 / 4,096 |
| `$B000-$BFFF` | 6,862 / 4,096 | 8,192 / 4,096 |
| `$C000-$CFFF` | 6,568 / 4,096 | 8,192 / 4,096 |
| `$D000-$DFFF` | 6,816 / 4,096 | 8,192 / 4,096 |
| `$E000-$EFFF` | 266 / 178 | 4,275 / 4,096 |
| `$F000-$FFFF` | 0 / 0 | 1,222 / 3 |

The four candidate screen/color pages had **zero reads from underlying RAM**
in this span. There were also zero writes in `$F000-$F7FF` and `$F800-$FBFF`;
all 1,222 writes in `$F000-$FFFF` fell in `$FC00-$FFFF`: 1,220 writes
were to `$FFFF`, plus one each at `$FD24` and `$FF79`. `$FFFF` was under the
visible KERNAL ROM at the time, so these writes are not reads or copies of the
color table.
RAM writes in `$D000-$DFFF` were attributed to instruction PCs `$000D` (4,096),
`$07A4` (2,704), and `$06EB` (1,392); writes in `$E000-$EFFF` were dominated
by `$000D` (4,096). These are address/access facts only; the trace does not
assign a purpose to those writes. The VIC registers were written repeatedly
in the bounded startup path: `$D011` 10,035 times, `$D012` 307, `$D016` 915,
`$D018` 1,523, `$D019` 1,828, and `$D01A` 3 times.

This original-PRG SYS-path probe therefore narrows the next question:
`$F000-$FFFF` is not read as RAM on the observed path through the first IRQ;
the isolated `$9EA8/$9EDE` tests establish only what their copy routines do
when called. Next improve the KERNAL/device environment and continue the
`$0C63` path only when its stack/RTI behavior can be checked against the source.
The probe is repeatable:

```sh
python3 tools/c64_prg_boot_irq_trace.py
```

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

## KERNAL IRQ dispatch: potwierdzenie źródła pętli, nie dowód bootu

Dodatkowe porównanie z listingiem KERNAL-u C64 potwierdza dokładny
kontrakt dispatchu: `$FF48` sprawdza B i dispatchuje przez `$0314` (BRK
przez `$0316`); domyślna ścieżka `$EA31` kończy skan CIA1 przez `$DC0D`,
a następnie `$EA81-$EA86` przywraca A/X/Y i wykonuje `RTI`. Nie czyści
ona VIC `$D019`. Pozostawiony aktywny raster IRQ może więc po `RTI`
wracać natychmiast przez `$FF48`; wcześniejsza pętla `$FF48/$EA31` po
usunięciu strażnika jest zgodna z brakiem potwierdzenia źródła, nie dowodzi
zagnieżdżonego IRQ w prawidłowym handlerze. Ścieżka IRQ bootstrapu ma
`INC $D019` pod `$0C97`; późniejszy handler gry ma analogiczny ack pod
`$6E23`.

To koryguje tylko interpretację eksperymentu, nie kończy rekonstrukcji.
Uproszczony mostek w `c64_prg_boot_irq_trace.py` nadal pomija BRK i pełne
usługi KERNAL/CIA; następne wiarygodne podejście ma sprawdzić tę samą ścieżkę
z zachowaniem oryginalnego dispatchu i potwierdzenia VIC, kontrolując SP,
ramkę IRQ oraz rzeczywisty `RTI`. RLE nadal wymaga osobnego wyjaśnienia:
strumień `$D000` przekracza dokładny cel `$3F40`, a adresu powrotu nie wolno
zgadywać ani wstawiać.
