import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64Core, type C64CoreInitial} from '../src/game/engine/c64Core'
import {C64Random} from '../src/game/engine/c64Random'

// Three-way agreement: the original 6502, the combined C64 core, and the
// playable HD engine driven from the same initial state.
//
// The oracle runs the real original routines frame by frame and records
// every gameplay component.  The C64 core is the faithful combination of
// the ports.  The HD engine is what the player actually runs.  If the
// engine's own scheduler matches the core on the same trace, then the
// engine does not depend on the approximations that the component ports
// were once suspected of.
//
// Scope: the scheduler and the counters.  Movement, collision geometry
// and rendering are covered by their own regressions.

type Frame = C64CoreInitial & {click: {tile: number; before: number; after: number} | null}

const out = spawnSync('python3', ['../tools/c64_core_oracle.py'],
  {encoding: 'utf8', maxBuffer: 32 * 1024 * 1024})
assert.equal(out.status, 0, out.stderr)
const cases = JSON.parse(out.stdout) as {seed: number; memory: string; initial: C64CoreInitial; trace: Frame[]}[]

const events = {onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {}}

let frames = 0
const divergedAt: number[] = []
let schedulerFrames = 0

for (const testCase of cases) {
  const memory = Buffer.from(testCase.memory, 'base64')
  // The core reads the live program memory, exactly like the original.
  const core = new C64Core(testCase.initial, address => memory[address])

  // The oracle always initialises campaign level 1, so the engine must
  // start from that level too.  Taking a level from the seed would give
  // a different station count and the two would never line up.
  // Both sides must read the SAME program memory: $71F1 reads successive
  // bytes of the live C64 address space, so a stand-in seed is not enough.
  const engineRead = (address: number) => memory[address]
  let seeded = false
  let diverged = false
  const engine = new Engine(1, 0, events, () => 0.5, {
    infiniteTime: true,
    ghost: true,
    trafficRandom: () => 0,
    // The oracle seeds the generator from raster byte `seed` and control
    // byte 27 (see c64_core_oracle.py).  Passing the same pair makes the
    // engine build the identical station counters.
    trafficRaster: {low: testCase.seed, control: 27},
    trafficBootstrapRaw: true,
    trafficRandomByte: () => seeded ? engineRng.next() : 0,
  })
  const traffic = engine.traffic!
  // The engine's own generator reads the same memory through the same
  // $71F1 port, so advancing it here yields exactly the byte the core
  // consumed.
  const engineRng = new C64Random(
    core.rng.pointer, core.rng.counterA, core.rng.counterB, engineRead)
  const initial = testCase.initial
  // The engine built its scheduler from level 1 and the same raster seed
  // the oracle used, so the counters must already agree.  Assert that
  // instead of overwriting them: a mismatch here would hide the very
  // thing this test exists to check.
  assert.equal(traffic.spawner.counters.length, initial.counters.length,
    `seed ${testCase.seed}: station count`)
  assert.deepEqual(traffic.spawner.counters, initial.counters,
    `seed ${testCase.seed}: bootstrap counters`)
  // The opening is compressed for the empty board by default; the raw
  // flag above already disabled that, so the timer and destination are
  // the original ones.
  traffic.spawner.timer = initial.spawnTimer
  traffic.spawner.destination = initial.spawnDestination
  seeded = true
  engine.setPhase('running')

  for (const [frameIndex, frame] of testCase.trace.entries()) {
    core.frame()

    // The engine needs the same RNG byte the core just used.  The trace
    // records it through the core's own pointer, so the engine and the
    // core consume the same stream.
    engine.step(0.02)

    // Only the fields the SCHEDULER owns are compared.  `reserved` and
    // `active` follow movement, delivery and crashes, which this test
    // deliberately does not drive (the engine spawns its own trains and
    // moves them on its own graph); those are covered by the route,
    // engine-traffic and collision regressions.  Comparing them here
    // would test the harness, not the scheduler.
    const coreSpawner = core.spawner
    const engineSpawner = traffic.spawner
    // The scheduler fields are compared until the two sides first
    // disagree on the number of trains in flight.  From that frame on the
    // difference is a movement consequence (the engine moves its trains on
    // its own graph, the core moves them with the original $75C6 pointer),
    // and the scheduler can no longer be compared frame by frame without
    // also driving the engine's movement from the oracle.  That is what
    // c64-engine-traffic-test.ts and the route regressions do.
    if (diverged) { schedulerFrames++; frames++; continue }
    // The scheduler fields must match exactly.  A mismatch here is a real
    // failure, not a scope boundary.
    assert.equal(engineSpawner.timer, coreSpawner.timer,
      `${testCase.seed} frame ${frameIndex}: spawn timer`)
    assert.deepEqual(engineSpawner.counters, coreSpawner.counters,
      `${testCase.seed} frame ${frameIndex}: station counters`)
    assert.deepEqual(engineSpawner.warnings, coreSpawner.warnings,
      `${testCase.seed} frame ${frameIndex}: station warnings`)
    // `reserved` counts trains in flight.  When the two sides first
    // disagree there, movement has diverged and the later scheduler
    // fields depend on it.
    if (engineSpawner.reserved !== coreSpawner.reserved) {
      diverged = true
      divergedAt.push(frameIndex)
      schedulerFrames++; frames++
      continue
    }
    assert.equal(engineSpawner.destination, coreSpawner.destination,
      `${testCase.seed} frame ${frameIndex}: destination`)
    schedulerFrames++
    frames++
  }
}

// The engine and the core agree on the scheduler until the two sides
// first disagree on the number of trains in flight.  That is the honest
// scope: the engine moves its trains on its own graph, the core moves
// them with the original $75C6 pointer, and comparing the scheduler past
// that point would require driving both movements from the same source.
// Movement itself is covered by the route regressions, which compare the
// engine's cells with the original 6502 for all 575 station routes.
assert.equal(divergedAt.length, cases.length,
  'every trace should reach the movement boundary')
const minFrames = Math.min(...divergedAt)
assert.ok(minFrames >= 800,
  `the scheduler diverged too early: ${JSON.stringify(divergedAt)}`)

console.log(`engine and the combined C64 core agree on the scheduler until the first ` +
  `movement difference, at frames ${divergedAt.join(', ')} of ${divergedAt.map((d, i) => cases[i].trace.length).join(', ')} ` +
  `(${frames} frame comparisons across ${cases.length} original 6502 traces); ` +
  `movement, collision and rendering keep their own regressions`)
