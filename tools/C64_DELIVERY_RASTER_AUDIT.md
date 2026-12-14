# C64 station delivery, spawn collision, and switch-decision audit

## Original IRQ order and controlled delivery phase

The source `$6E0E` logic chain is:

`$6AB3` schedule/materialize → `$750E` move and process station markers → `$70CF` collision scan → `$7053` crash cleanup → `$7002` clock → `$6BA0` warning countdown.

`python3 tools/c64_delivery_raster_trace.py` follows the original A1 B→A path to its final destination marker, then enters the actual `$6DC0` IRQ at raster compare `$EA` with the logic divider due. The real 6502 delivery routine runs; it is not a TypeScript-generated expected trace. For this controlled phase, the instruction-start raster events are:

| Routine | Raster line | Cycle in line |
|---|---:|---:|
| `$6BAF` materialize/scheduler-side frame step | 135 | 46 |
| `$6AB3` scheduler | 137 | 5 |
| `$750E` movement | 137 | 28 |
| `$7559` successful destination delivery | 138 | 24 |
| `$70CF` collision scan | 142 | 62 |
| `$6E34` RTI | 174 | 20 |

The slot is freed and the delivery counter increments before the collision scan; in this correct-destination case, the just-delivered train is no longer an active collision candidate. The IRQ stack balances. `npm run test:c64:delivery-raster` pins this source order and trace.

**Timing limit:** timestamps are instruction-start estimates from the project's 63-cycle/312-line diagnostic machine. It does not model VIC DMA/badline steals, individual write-bus phases, or per-pixel fetch. This closes the controlled delivery IRQ's routine/raster ordering, not a cycle-exact display capture for every level or raster seed.

## Why a train can collide before its locomotive is visible

The original `$6AE5` materializer immediately changes a slot to active state (`$6C26+slot = 2`) and initializes its station hold to 80 logic ticks. The original `$70CF` overlap test does not exempt newly created/held trains: `tools/c64_spawn_contact_oracle.py` calls the real `$6AE5` twice and then the real `$70CF`; two A1 trains at the same station collide at relative X offsets −11, 0 and +9, but not −12 or +10. `game/tools/spawn-protection-test.ts` verifies that result and the playable engine's no-immunity behavior.

Visible sprite construction lags the logical slot. The source-spawn visibility regression against the original `[I]` VICE capture finds no sprite on the materialization IRQ or the following IRQ, destination-glyph-only pixels at +2, and the body from the first `$750E` body frame at +3. Thus an active train can participate in `$70CF` before its locomotive body is visible; at most its destination glyph may have appeared, depending on the raster phase. If the spawn is at/near an occupied station, a collision can legitimately remove it before the player sees a normal locomotive. This is original behavior in the examined path, not evidence of a missing source spawn call.

`tools/c64_delivery_raster_trace.py` now also traces the combined source IRQ. It follows a source-legal A→A route until the incoming train is at wrong-station B with `$FE` pending, sets one reserved B warning to expire, and enters the real `$6DC0` handler at `$EA`. The sprite builder runs on lines 31–36, before the warning materializes at `$6BAF` line 135; `$6AE5` creates the second B train at line 136; `$6AB3` schedules at line 146; `$750E` processes the incoming wrong-station marker at line 146; `$70CF` detects the overlap at line 155; `$7053` begins cleanup at line 177. Both slots end in crash state 3 with 31 ticks left, and active count is zero. The newborn is therefore created and destroyed in one IRQ before any sprite-builder pass can project it. This reproduces the reported “collision at the station but I never saw the new train” behavior in the original source. It is controlled (seeded board, one forced-expiring warning and prepared route), not a claim about how often normal play reaches it.

Distinguish a true destination arrival: `$7559` frees a correctly delivered train before `$70CF`, whereas a wrong-station pass remains active and can still be collision-tested. Both the successful delivery and the same-station spawn collision are pinned by `npm run test:c64:delivery-raster`.

## Switch choice point

`tools/c64_blocked_switch_oracle.py` executes the original `$7183` switch input routine and `$750E` movement. A train reaches closed switch tile 52 at logic tick 138 and stays at exactly `(40,145)` for repeated ticks. Opening the switch before the next route retry lets it leave on the next `$750E`. Once the source has loaded a nonzero path pointer for the next segment, toggling the switch again does not change that committed path.

The HD engine models the corresponding commit at the track-tile entry boundary: a closed route blocks/retries there; opening it before the next movement step permits a route; after `committed`/`forcedExit` is latched, a later toggle does not reroute the train mid-tile. `npm run test:c64:blocked-switch` compares this against the source oracle, including the pre-commit toggle and post-commit toggle cases.
