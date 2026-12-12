# Trainer Y/N prompts in the checked memory image

## What the image shows

This analysis is about the checked-in `tools/unpacked_game.bin` snapshot. It
is static/source-image evidence for this image, not proof that every supplied
PRG variant takes the same loader path or that the prompts were observed on
an original C64.

The low-memory image has a direct handoff at `$0121`:

```text
0121  JMP $0F00
```

At `$0F00`, code configures the display, calls KERNAL `$E544` to clear the
screen, and copies 40-byte screen-code rows to `$0400`. It then calls KERNAL
`GETIN` at `$FFE4` in two separate loops:

- `$0F20` accepts only `Y` (`$59`) or `N` (`$4E`); other returned characters
  go back to the same `GETIN` loop.
- `$0F46` repeats the same Y/N-only test for the second question.

The two 40-byte rows are `$0F5F-$0F86` and `$0F87-$0FAE`. A best-effort
screen-code reading is **“UNLIMITED CRASHS WANTED?”** followed by **“WHY NOT
STOPING THE TIME?”**; the stored text appears to spell `CRASHS` and `STOPING`
that way. After the second answer, either path jumps to `$7FE0`, then continues
toward the game's `$7FF6/$8000` initialization. The bounded raster capture
that starts at `$8000` skips this prompt stage.

## What Y changes

| Prompt | Y action in the source | Original bytes | Bytes after Y | Source-level effect |
|---|---|---|---|---|
| Unlimited crashes | `$0F27-$0F29` writes `$2C` to `$70C2` | `$CE $1A $6C` = `DEC $6C1A` | `$2C $1A $6C` = `BIT $6C1A` | Stops decrementing the remaining crash budget while it is nonzero. `$6C1A` is identified as the remaining crash limit in `C64_STARTUP_ORDER.md` and `TIMING_C64.md`. |
| Stop time | `$0F4D-$0F4F` writes `$2C` to `$6E1A` | `$20 $02 $70` = `JSR $7002` | `$2C $02 $70` = `BIT $7002` | Replaces the regular call to the clock routine at `$7002`, so that call no longer advances the game clock. |

N leaves the corresponding instruction bytes unchanged. The patch sites are
self-modifying code in the game image, not flags in the trainer screen. `BIT
abs` is a three-byte instruction, so it consumes the old two operand bytes
without calling `$7002` or decrementing `$6C1A`; it still affects processor
flags, so this source reading does not claim a full patched-game execution
trace.

## Repeatable branch check and limits

`python3 tools/c64_trainer_prompt_oracle.py` runs the actual `$0121 → $0F00`
source path from the memory image and supplies scripted answers at the KERNAL
`GETIN` boundary. It checks Y/Y, N/N, Y/N, and that SPACE is ignored until a
Y or N arrives; it verifies both patch sites and the handoff to `$7FE0`. This
is a small input-hook test, **not** a KERNAL/keyboard-matrix model or a full
C64 boot.

The trainer loops themselves test only Y and N. SPACE is consumed as an
unrecognized answer there. No Commodore-key or level-skip check appears in
these two routines. The other observed `$DC00` reads belong to CIA/joystick
paths; they are not evidence of a Commodore-key scan. The proposed separate
Commodore/level-skip behavior remains open and should be tied to its own source
routine or an authentic input trace before attributing it to this trainer.
