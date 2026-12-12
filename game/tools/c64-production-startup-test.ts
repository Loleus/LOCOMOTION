import assert from 'node:assert/strict'
import {Engine} from '../src/game/engine/Engine'
import {accelerateOpening} from '../src/game/engine/c64Opening'
import {sourceBootstrapCounters} from '../src/game/engine/c64TrafficBootstrap'
import {levelMeta} from '../src/game/level'

/**
 * Production startup of A1 with a reproducible entropy byte.
 *
 * The browser cannot know the VIC phase, so the production engine samples a
 * PAL line as a bounded entropy surrogate (seed = line & 255). This test
 * records what the production path does for every one of those 256 seeds:
 * the station counters $6A76 drew, the idle attempts the HD skips, the
 * timestamps and routes of the first trains, and the highest number of trains
 * that are in flight at once.
 *
 * The original stops scheduling while $6C24 equals $6C18, so no level ever
 * holds more trains in flight than the level's $6C18. A1's $6C18 is 3 and the
 * HD level data carries the same value in maxRobots.
 */
const ev = {onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {}}
const meta = levelMeta(1)
const divider = Math.round((meta.tick ?? 0.02) * 100)
const interval = meta.spawnInterval as number
const period = (interval + 1) * divider

interface Run {
  seed: number
  counters: number[]
  skipped: number
  births: {frame: number; home: number; dest: number}[]
  liveMax: number
  flightMax: number
}
function run(seed: number, frames: number): Run {
  const e = new Engine(1, 0, ev, () => .5,
    {ghost: true, infiniteTime: true, trafficRandom: () => (seed + 0.1) / 312})
  e.setPhase('running')
  const counters = sourceBootstrapCounters(e.level.stations.length, seed, 0)
  const skipped = accelerateOpening(counters, interval, divider).skipped
  const births: Run['births'] = []
  let liveMax = 0
  let flightMax = 0
  for (let frame = 1; frame <= frames; frame++) {
    const before = e.nextId
    e.step(.02)
    if (e.nextId > before) {
      const robot = e.robots[e.robots.length - 1]
      births.push({frame, home: robot.home, dest: robot.dest})
      robot.holdT = 1e9
    }
    const live = e.liveCount()
    const warnings = e.traffic ? e.traffic.spawner.warnings.filter(w => w !== 0).length : 0
    liveMax = Math.max(liveMax, live)
    flightMax = Math.max(flightMax, live + warnings)
  }
  return {seed, counters, skipped, births, liveMax, flightMax}
}

// The whole production entropy range: every seed the browser can pick.
const routes = new Map<string, number>()
let firstBirthMax = 0
let firstBirthMin = Infinity
for (let seed = 0; seed < 256; seed++) {
  const run0 = run(seed, 4000)
  assert.ok(run0.births.length > 0, `seed ${seed} produced no train`)
  // $6C24 never exceeds $6C18, so neither the board nor the scheduler may
  // hold more trains than the level allows.
  assert.ok(run0.liveMax <= meta.maxRobots, `seed ${seed} live ${run0.liveMax}`)
  assert.ok(run0.flightMax <= meta.maxRobots, `seed ${seed} in flight ${run0.flightMax}`)
  const first = run0.births[0]
  const key = 'ABC'[first.home] + '→' + 'ABC'[first.dest]
  routes.set(key, (routes.get(key) ?? 0) + 1)
  firstBirthMax = Math.max(firstBirthMax, first.frame)
  firstBirthMin = Math.min(firstBirthMin, first.frame)
}
assert.equal(routes.size, 9, 'every original route occurs: ' + [...routes.keys()].join(' '))
assert.ok((routes.get('A→A') ?? 0) > 0, 'A→A is a legal original first train and stays legal')
assert.ok((routes.get('B→A') ?? 0) > 0, 'B→A occurs')
assert.ok((routes.get('C→C') ?? 0) > 0, 'C→C occurs')
// The distribution of the first train over the same 256 seeds in the
// original (tools/c64_first_trains_oracle.py --level 1 --seeds 256
// --control 0 --full-init). The HD reproduces it seed by seed.
const SOURCE_ROUTES: Record<string, number> = {
  'A→A': 24, 'A→B': 25, 'A→C': 27, 'B→A': 34, 'B→B': 30,
  'B→C': 29, 'C→A': 26, 'C→B': 35, 'C→C': 26,
}
assert.deepEqual(Object.fromEntries([...routes].sort()), SOURCE_ROUTES,
  'the HD production startup reproduces the original route distribution')

// A detailed run of one seed: skipped attempts, timestamps and routes.
const detail = run(1, 6000)
assert.equal(detail.skipped, 9, 'A1 seed 1 skips nine idle scheduler attempts')
assert.ok(detail.births.length >= 3, 'three trains were observed')
assert.equal(detail.births[0].frame, 387 - detail.skipped * period,
  'the first train matches the source frame minus the skipped idle time')
for (let i = 1; i < detail.births.length; i++) {
  const gap = detail.births[i].frame - detail.births[i - 1].frame
  assert.ok(gap > 0 && gap % period === 0, `train ${i} gap ${gap} is a scheduler period`)
}
assert.ok(detail.liveMax <= meta.maxRobots)
assert.ok(detail.flightMax <= meta.maxRobots)

console.log(`Production A1 startup over 256 entropy seeds: ${[...routes].sort().map(([k, v]) => `${k} ${v}`).join('; ')}`)
console.log(`First train after ${detail.skipped} skipped idle attempts (${detail.skipped * period} frames); ` +
  `routes ${detail.births.map(b => 'ABC'[b.home] + '→' + 'ABC'[b.dest]).join(' ')}; ` +
  `live maximum ${detail.liveMax}, in-flight maximum ${detail.flightMax} of $6C18 ${meta.maxRobots}`)
console.log(`First train between frame ${firstBirthMin} and ${firstBirthMax} across the entropy range`)
