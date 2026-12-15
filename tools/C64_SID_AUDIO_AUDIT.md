# SID-audio source audit — gameplay driver vs Fairlight intro/menu

This audit combines source tracing with the first SID playback port. The supplied `Locomotion.sid` is now bundled and rendered by the MOS 6581/8580 WebSid core adapted from the playback approach in `Loleus/wozzle-c64`; no Wozzle music or Wozzle effects are reused. The original game's gameplay audio remains a separate `$7Dxx` driver and is not yet reproduced by that PSID player. The traces below establish which source routines write SID registers; they do not by themselves constitute an audible comparison against a C64.

## Supplied `Locomotion.sid` file

The file supplied from the user's Google Drive folder is a 5,544-byte PSID v2 image: title **Locomotion**, author **Zsolt Szabó**, release **1992 Kingsoft**, `songs=1`, `startSong=1`. This confirms that the supplied file contains one subtune, not distinct victory, loss, or high-score songs. The app can play that subtune through the embedded WebSid core when the `C64 SOUND` option is on; the previous Locomotion audio path remains available when it is off. In Settings, enabling `C64 SOUND` reveals the 6581-R2 (default), 6581-R4, and 8580 chip selector. The file's SID metadata does not establish that the original game has no other music in its executable; the separate FLT intro/menu player and gameplay driver described below are still distinct sources to audit.

## Gameplay `$7D00` driver

The original gameplay image has a compact driver and data block at `$7D00–$7F7B`:

- `$6912` calls `$7D00` during game setup. `$7D15` initializes its state bytes and `$7D30–$7D57` initializes all 25 SID registers `$D400–$D418` (30 writes, including the repeated gate/filter writes).
- Every active game IRQ calls `$7D03` at `$6DCB`, before the normal scheduler/movement chain. `$7D03` jumps to `$7D5B`; this services the one-byte SFX request, updates its two sound lanes, advances its fractional clock, and services a separate continuous train loop. A nonzero IRQ guard at `$6DC7` branches around the normal audio tick.
- `$6DCE–$6DD1` copies `$6C24` to `$7D06` after that frame's audio service. `$6C24` is the reserved in-flight train-slot count, including slots retained during crash cleanup. `$7D80` uses this as the train-loop level: when nonzero it gates voice 1 and walks the pattern at `$7F59`, writing `$D401` (frequency high), `$D416` (filter cutoff), and, when the count changes, `$D406` (envelope). Thus train reservations directly affect the loop; this is not an unrelated leftover routine.
- `$7D08` is the audio clock increment. Level setup derives it from the level speed at `$6A63`; the active IRQ refreshes it from `$36` at `$6DF2`, or writes `$50` at `$6DFF` when both the turbo request `$53` and its gate `$37` are set. `$7D5B` accumulates `$7D08` into `$7D09/$7D0D`. So level speed and turbo affect the audio sequencer's pacing. This is a clear game → audio dependency.

The game also writes event IDs to the driver's single pending byte `$7D07`:

| `$7D07` | Source write | Source context |
|---:|---:|---|
| 1 | `$7168` | collision path in `$70CF` |
| 2 | `$7578` | correct-station delivery path in `$7559` |
| 3 | `$719A` | successful track/switch change |
| 4 | `$6B6D` | train materialization |

On the next `$7D03` service, `$7DE1` maps these IDs through `$7EAA/$7EAF` to instrument pairs: 1→(1,2), 2→(3,4), 3→(5,0), 4→(6,7). `$7DFF/$7E2F` load the corresponding envelopes/pulse parameters from the pointer table at `$7EB4` and the instrument data, and the `$7E5F` player writes the voice-2/voice-3 SID registers. `$7DFB` clears the pending byte after dispatch. Since the queue is one byte, multiple unserviced requests would overwrite rather than accumulate; the frequency/priority of that case has not been exhaustively measured. The tested back-to-back case around IRQs 3305–3307 is serviced in order because `$7D03` runs before that IRQ's movement/collision logic.

### Dynamic request-and-dispatch evidence

| Index | Event | Source request | Observed dispatch |
|---:|---|---|---|
| 1 | collision | `$7168`, level 2 / seed 1, IRQs 2878 and 3306 | `$7DE1`, IRQs 2879 and 3307 |
| 2 | correct station arrival | `$7578`, controlled level 2 station 0→2, IRQ 306 | `$7DE1`, IRQ 307 |
| 3 | switch changed | `$719A`, source joystick FIRE at A1 cell `(1,0)`, trace frame 6 | `$7DE1`, frame 7 |
| 4 | train materialized | `$6B6D`, level 2 / seed 1, first request IRQ 365 | `$7DE1`, IRQ 366 |

So all four mailbox IDs are now observed reaching the original driver, not only found in static code. Collision/materialization use a natural source gameplay trace; switch and station arrival use deterministic source scenarios (the latter selects the station target directly). None of this renders SID audio.

`python3 tools/c64_sid_audio_trace.py --frames 600` runs the original A1 setup and 600 IRQs, recording SID writes and driver-mailbox writes. For seed 1 the trace observed 30 SID initialization writes, 1,629 gameplay SID writes, and the materialization request at `$6B6D` with ID 4. The event trace now records the source IRQ frame for each mailbox write.

A longer natural source run (`--level 2 --seed 1 --frames 3400`) observed five train-materialization requests and **two actual collision requests** from `$7168`, ID 1. Across those frames the reserved-train count ranged from 0 to 4; no input or memory patch was used to synthesize collisions. Both collision IDs were dispatched by `$7DE1` on the next IRQ: request frames **2878 and 3306**, dispatch frames **2879 and 3307**. On IRQ 3306 the audio service first dispatches the train-materialization request from frame 3305, then the later collision path writes index 1; the collision is consumed on IRQ 3307. So this tested close pair does not overwrite the one-byte mailbox. This moves collision SFX from static call-site identification to a dynamically observed request-and-dispatch sequence; it still does not synthesize or perceptually compare the sound.

The trace can also use the original active-low CIA joystick path to move and fire on one board cell, without directly changing game RAM: `python3 tools/c64_sid_audio_trace.py --switch-cell 1,0`. It starts from source A1 setup, moves the cursor to `(1,0)`, and fires through the original IRQ/input routines. The source rotates the map tile at `$78E6` from `$0F` to `$10` and writes SFX index 3 from `$719A` in trace frame 6. This confirms the switch-change sound request on a controlled source-input path. The chosen cell is a trace fixture, not a claim that this is the only switch-capable cell or a full route solution.

A controlled station delivery now also runs through the original game IRQ and audio driver: `python3 tools/c64_sid_audio_trace.py --level 2 --delivery 0,2`. It starts at source station index 0 `(2,1)`, sets the deterministic target to station index 2, spawns via `$6AE5`, then runs the complete original `$6DC0` IRQ chain, including its `$7D03` audio service and `$750E` movement. The source train follows `(2,1)→(2,2)→(2,3)→(2,4)`. The correct-arrival write from `$7578` sets index 2 on IRQ 306; the next IRQ dispatches it at `$7D03` on IRQ 307. The trace also sees and dispatches the preceding materialization SFX. This is a controlled source fixture: station and destination are selected directly, and the train is materialized through `$6AE5` rather than waiting for natural scheduler selection. It proves the arrival call path and driver consumption under the real IRQ ordering, not natural campaign timing or audible output.

## Separate Fairlight FLT intro/menu player

The natural post-depack FLT path is a **different** audio implementation. In the raster IRQ, `$8628` calls `$A4CE` at `$8640` when its `$8627` service divider expires. The player updates SID voices and volume/filter registers from its own `$A0xx` state/data; it is not the gameplay `$7Dxx` driver. The menu exporter runs this real IRQ path from `$8000` through the intro cards, bitmap cards, menu draw, and 23-frame wipe.

`python3 tools/c64_flt_sid_audio_trace.py` repeats that natural source path and records writes. For the checked FLT route it reaches the menu after **5,173,736 instructions**, runs **969 raster IRQs**, calls `$A4CE` **894** times, and records **16,782 writes** to SID registers. This confirms active SID playback across the audited FLT intro/menu route.

The new `--start-game` option follows the same natural source path through joystick `SPIEL → START`, then executes five million more source instructions to the reproducible board-state-6 sample (`PC=$7730`). This segment totals 2,038 raster IRQs and 25,551 SID writes. After the START selection, **240 further IRQ entries** still take the FLT handler `$8628` and call `$A4CE`. The last player call is at IRQ 1396, raster 5. At raster 121 in that same IRQ, source `$6845/$684A` replaces the hardware IRQ vector `$FFFE/$FFFF` with `$6DBE`; at raster 304, `$6912 → $7D00` performs the 30-write gameplay SID initialization. The next IRQ, 1397, enters the new gameplay handler at `$6DBE` (which proceeds to `$6DC0`); over the rest of this sample it runs 642 times and calls `$7D03` 642 times, with no further `$A4CE` calls. This pins the handoff order: one already-running FLT IRQ finishes its player/update and setup work, installs the new vector, initializes gameplay SID, then the next IRQ uses the game handler. The active gameplay path shows the train loop and event SFX, not a distinct continuing FLT music player. This is source-call/write evidence only, not synthesized sound or cycle-exact SID/VIC output.

In the active gameplay-handler interval, every SID writer observed came from `$7Dxx` (for example `$7D87`, `$7D8D`, `$7DAB`, `$7DB3`, `$7DB7`, and the `$7E..` SFX-lane writers). The IRQ enters `$7D03` at `$6DCB`; the FLT `$A4CE` player is no longer called after the handoff. The observation is bounded to this natural post-depack FLT route and the sampled board state; title/menu transitions, game-over, inter-board transitions, and other program variants still need separate traces before concluding no other track exists anywhere.

The FLT player is called from the raster IRQ, so its instruction time is part of the original IRQ's CPU/raster timing. Our existing raster model accounts for instruction cycles but does not emulate SID output, sprite DMA steals, or cycle-exact VIC pixels. Removing or replacing the player can therefore change timing even if the visible game state is otherwise the same.

## Does audio drive game rules, or vice versa?

Confirmed direction: game events, the reserved train count, the level speed, and turbo write inputs that the gameplay audio driver consumes. In the inspected gameplay path, SID writes are outputs; no readback path from SID registers into score, routing, collisions, or RNG has been found. The driver's RAM variables are otherwise local to the sound code except for the explicit inputs listed above. That supports “gameplay drives the sound,” not “sound controls train rules,” while remaining short of a whole-program proof for other loaded screens.

The FLT music player runs before screen/menu work inside the raster IRQ; its cycle cost can affect raster phase. The gameplay player also runs before the scheduler and movement code. Neither trace is cycle-exact hardware output, so the sound routine's exact effect on raster-visible timing is not fully quantified. No sound code should be labelled garbage: both paths have active register-write routines, structured state/data, and deliberate call sites.

## Port of the original gameplay SFX to WebSID

The four `$7D07` request IDs are now rendered through the existing embedded WebSid MOS core, not through the legacy procedural SFX and not through Wozzle audio. `game/src/game/audio/sidEffectsData.ts` holds the direct register-write sequences observed in the original `$7E5F` instrument player. For sequence capture, the source A1 level is initialized through `$6909`, one mailbox ID is placed in `$7D07`, and the normal IRQ/audio driver is run; source event call-sites and dispatch order are independently exercised by the scenarios above. The register streams preserve the original two-lane voice-2/voice-3 writes and omit the separate voice-1 train loop.

| Mailbox ID | Original event/source | Instrument pair | SID ticks | Captured writes |
|---:|---|---:|---:|---:|
| 1 | collision `$7168` | 1/2 | 5 | 24 |
| 2 | correct delivery `$7578` | 3/4 | 5 | 22 |
| 3 | switch changed `$719A` | 5/0 | 9 | 21 |
| 4 | train materialized `$6B6D` | 6/7 | 19 | 68 |

The browser renderer feeds these writes to the same WebSid core at 50 Hz, using the selected MOS profile and original gameplay driver's SID routing/volume startup values (`$D417=$A1`, `$D418=$5F`), then renders a 36-tick release tail after the driver stops writing so the SID envelope can decay naturally. A minimal inert PSID clock lets the core render the direct writes without starting another tune.

The separate train loop is also now present. `$7D80` gates voice 1 while `$7D06` is nonzero, advances the 31-value pattern at `$7F59` (the next byte, `$FF`, wraps the index), writes `$D401/$D416`, and changes the voice-1 envelope `$D406` to `$7D06 × 16` when the train count changes. `$6DCB` calls `$7D03` once per active PAL IRQ, and `$7D5B` calls `$7D80` once per `$7D03` service, so the source pattern advances once per PAL frame. With 312 lines × 63 cycles/line and 985,248 CPU cycles/s, the source SID rate is 50.12454 Hz and its 31-entry loop lasts 0.61846 seconds; there is no extra 15 Hz source step in `$7D80`. Independently, `$750E` moves one pixel per logic tick and a straight tile takes 24 ticks; normal/turbo dividers determine the wall-clock tile duration. These movement counts do not prove that the SID pattern should be synchronized to one tile. The earlier 64.74420 Hz one-loop-per-turbo-tile mapping was an unsupported assumption and has been removed. Browser audio is synthesized from source register writes through WebSID; it is not a captured original PCM recording, and audible parity still requires a direct source/VICE audio comparison. A level-2/seed-1 source trace pins the timing: the first station warning and `$6C24=1` appear in IRQ frame 168; the gameplay driver opens the loop voice and writes `$D406=$10` in frame 170; the first train-materialization mailbox request is not until frame 365. The app therefore drives the loop from the source reservation count (live trains + flashing warning reservations + crash-retained slots), not from the later rendered/live-train count. The browser sends the table/register writes to a continuously running WebSid core in contiguous two-frame PCM chunks, keeping the SID oscillator state across chunk boundaries instead of repeating a pre-rendered sample. The count changes update `$D406`; the stream fades when reservations reach zero, the game pauses, or it exits to a menu. This is a source-register render rather than full CPU/raster emulation. `game/tools/sid-effects-test.ts` renders all four streams to PCM and asserts that they are non-silent; the last run reported peaks of 0.331, 0.120, 0.100, and 0.115 respectively. This is a signal-generation test, not a listening test on a physical/browser SID or cycle-exact comparison against a C64. A further source-code check of `$7DA5-$7DB7` corrected the high-byte mapping in the port: a zero pattern byte branches to `$7DAB` and writes `$D401=0`; any nonzero pattern byte branches to `$7DB3` and writes `$D401=$FF`, followed by `$D416=patternByte`. The port now uses that mapping. The SID regression asserts this mapping for every pattern entry, and passes; it still does not establish perceptual parity or compare against an original gameplay recording.

`audio.ts` now routes collision, delivery, junction, and spawn to IDs 1, 2, 3, and 4 when `C64 SOUND` and FX are selected. In the legacy mode, the existing `soundEngine` effects remain available. Music and FX are gated mutually exclusively; toggling the C64 chip does not enable both. The gameplay driver's audited mailbox contains no distinct win/game-over IDs. Those two cues remain available only in legacy mode and are deliberately silent in C64 mode until their original source path is traced; no unrelated or Wozzle sound has been substituted.

## Scope still open

- Trace the original win/game-over/result-screen audio paths and identify whether there are additional Locomotion SID cues to port; do not infer them from the FLT intro/menu player or the `$7Dxx` gameplay driver.
- The separate music path specifically used between game boards has not yet been traced end-to-end.
- Perform a listening check in the browser for each generated SFX and the music/FX exclusion when the preview is available; current automated verification checks generated PCM levels and settings behavior.
- Full boot variants beyond the audited post-depack FLT path, plus cycle-exact SID/VIC output, remain outside this pass.
