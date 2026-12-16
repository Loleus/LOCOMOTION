import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {accelerateOpening} from '../src/game/engine/c64Opening'
import {sourceBootstrapCounters} from '../src/game/engine/c64TrafficBootstrap'
import {levelMeta} from '../src/game/level'

/**
 * Startup order and scheduler frequency of the original A1 level.
 *
 * `tools/c64_startup_order.py` runs the real IRQ handler at $6DC0 once per
 * simulated frame after a full $6909 initialization and reports which source
 * routines the handler calls, in which order, and with which state. The frame
 * number is an index into the handler, not a hardware timestamp: no VIC, raster
 * IRQ or sprite DMA is modelled.
 *
 * The regression pins the order the HD engine has to reproduce:
 *   $6BAF materialise (every frame)
 *   $6AB3 schedule, $750E move, $70CF collide, $7053 crash, $7002 clock,
 *   $6BA0 warn (one logic chain every $6C17 frames)
 * and the frequency of the destination advance inside $6AB3 (once every
 * $3D+1 chain calls). It does not forbid any route: A→A is a legal original
 * first train and stays legal here.
 */
type Birth = {frame: number; slot: number; home: number; dest: number}
type Trace = {
  level: number
  seed: number
  initial: number[]
  interval: number
  divider: number
  required: number
  stations: number
  destination0: number
  frames: string[][]
  dest: number[]
  bodies: number
  births: Birth[]
}
const ev = {onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {}}
const CHAIN = ['schedule', 'move', 'collide', 'crash', 'clock', 'warn']
const SEEDS = [24, 132, 168, 25, 1, 2]
const FRAMES = 450

const out = spawnSync('python3', ['../tools/c64_startup_order.py', '--level', '1',
  '--seed-list', SEEDS.join(','), '--frames', String(FRAMES)],
  {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024})
assert.equal(out.status, 0, out.stderr)
const traces = JSON.parse(out.stdout) as Trace[]
assert.equal(traces.length, SEEDS.length)

const meta = levelMeta(1)
const divider = Math.round((meta.tick ?? 0.02) * 100)
const interval = meta.spawnInterval as number
assert.equal(meta.maxRobots, 3, 'A1 maxRobots is the source $6C18 in-flight limit')

let checkedChains = 0
let checkedBodies = 0
for (const trace of traces) {
  assert.equal(trace.interval, interval, 'seed ' + trace.seed + ' $3D')
  assert.equal(trace.divider, divider, 'seed ' + trace.seed + ' $6C17')
  assert.equal(trace.required, meta.maxRobots, 'seed ' + trace.seed + ' $6C18')
  assert.equal(trace.stations, 3)
  assert.equal(trace.destination0, 0, 'seed ' + trace.seed + ' $6C22 starts at zero')

  // $6BAF runs on every frame; the logic chain runs once per $6C17 frames.
  let chains = 0
  trace.frames.forEach((calls, index) => {
    const frame = index + 1
    assert.equal(calls[0], 'materialise', `seed ${trace.seed} frame ${frame} starts with $6BAF`)
    const rest = calls.slice(1)
    if (rest.length === 0) return
    // $71E0 advances the destination from inside $6AB3, so it follows
    // 'schedule' and precedes the movement.
    const advanced = rest.indexOf('destination')
    if (advanced >= 0) {
      assert.equal(advanced, 1, `seed ${trace.seed} frame ${frame} advances inside $6AB3`)
      rest.splice(advanced, 1)
    }
    assert.deepEqual(rest, CHAIN, `seed ${trace.seed} frame ${frame} chain order`)
    assert.equal(frame % trace.divider, 0, `seed ${trace.seed} frame ${frame} gate`)
    chains++
  })
  checkedChains += chains

  // $6AB3 advances $6C22 once every $3D+1 chain calls.
  const advances = trace.frames.reduce((n, calls) => n + calls.filter(c => c === 'destination').length, 0)
  assert.equal(advances, Math.floor(chains / (trace.interval + 1)),
    `seed ${trace.seed}: one destination advance per ${trace.interval + 1} chain calls`)
  assert.equal(trace.bodies, advances, `seed ${trace.seed} body count`)
  checkedBodies += advances

  // $6C22 is sampled at every $6BAF entry and wraps against $6C23.
  assert.equal(trace.dest.length, trace.frames.length)
  trace.dest.forEach((value, index) => {
    assert.ok(value < trace.stations, `seed ${trace.seed} frame ${index + 1} destination range`)
  })

  const birth = trace.births[0]
  assert.ok(birth, `seed ${trace.seed} produced a first train`)

  // $6AB3 scans $6C7E from $6C23 down to zero and stops at the first zero,
  // so the highest station index with the smallest counter warns first.
  const smallest = Math.min(...trace.initial)
  let home = 0
  trace.initial.forEach((value, index) => { if (value === smallest) home = index })
  assert.equal(birth.home, home, `seed ${trace.seed} first train leaves the smallest counter`)

  // The destination is the value $6AE5 reads at materialisation: the number
  // of $71E0 advances so far, modulo the station count.
  const advancesAtBirth = trace.frames
    .slice(0, birth.frame)
    .reduce((n, calls) => n + calls.filter(c => c === 'destination').length, 0)
  assert.equal(birth.dest, advancesAtBirth % trace.stations, `seed ${trace.seed} first destination`)

  // HD parity: the same counters, the same first train, the same delay.
  const counters = sourceBootstrapCounters(trace.stations, trace.seed, 0)
  assert.deepEqual(counters, trace.initial, `seed ${trace.seed} $6A76 counters`)
  const opening = accelerateOpening(counters, trace.interval, trace.divider)
  const skippedFrames = opening.skipped * (trace.interval + 1) * trace.divider

  const engine = new Engine(1, 0, ev, () => .5,
    {ghost: true, infiniteTime: true, trafficRandom: () => (trace.seed + 0.1) / 312})
  engine.setPhase('running')
  assert.equal(engine.traffic?.spawner.destination, opening.destination,
    `seed ${trace.seed} opening destination phase`)
  let hd: Birth | undefined
  for (let frame = 1; frame <= 4000 && !hd; frame++) {
    // $6BAF materialises before $6AB3 schedules, so the destination used by
    // the materialised train is the one the frame started with.
    const destination = engine.traffic!.spawner.destination
    const before = engine.nextId
    engine.step(.02)
    if (engine.nextId > before) {
      const robot = engine.robots[engine.robots.length - 1]
      hd = {frame, slot: 0, home: robot.home, dest: robot.dest}
      assert.equal(destination, birth.dest, `seed ${trace.seed} materialises before the scheduler`)
    }
  }
  assert.ok(hd, `seed ${trace.seed} HD produced a first train`)
  assert.equal(hd.home, birth.home, `seed ${trace.seed} HD first train home`)
  assert.equal(hd.dest, birth.dest, `seed ${trace.seed} HD first train destination`)
  assert.equal(hd.frame, birth.frame - skippedFrames, `seed ${trace.seed} HD first train frame`)
}
assert.ok(checkedChains > 100, 'the trace covers a whole warning period')
assert.ok(checkedBodies > 20, 'the trace covers several destination advances')

console.log(`Source startup order: $6BAF every frame, $6AB3/$750E/$70CF/$7053/$7002/$6BA0 every ` +
  `${divider} frames, one $71E0 advance per ${interval + 1} chain calls ` +
  `(${(interval + 1) * divider} frames); ${checkedChains} chains and ${checkedBodies} advances checked`)
console.log(`${traces.length} source A1 startups: full $6909 initialisation, IRQ handler order, ` +
  'HD counters, first train station and destination all agree')
