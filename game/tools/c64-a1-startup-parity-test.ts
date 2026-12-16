import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {accelerateOpening} from '../src/game/engine/c64Opening'

/**
 * Every entropy seed of the production start, compared with the original.
 *
 * `tools/c64_first_trains_oracle.py` runs the original $6A76, $6AB3, $6BA0
 * and $6BAF after a full $6909 initialization and reports the station
 * counters, the first three materializations and their frames. The HD engine
 * is run with the same seed (the production entropy byte is the PAL line and
 * the line & 255 is the seed the original reads) and the same idle time
 * compression, so the HD frames are the source frames minus the skipped idle
 * attempts.
 *
 * The control byte is 0: the original always zeroes $D011 before the seed
 * read, so the ninth raster bit never reaches $71F1.
 */
type Birth = {frame: number; home: number; dest: number}
type Row = {seed: number; initial: number[]; interval: number; divider: number; births: Birth[]}
const ev = {onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {}}

const out = spawnSync('python3', ['../tools/c64_first_trains_oracle.py', '--level', '1',
  '--births', '3', '--full-init', '--seeds', '256', '--control', '0'],
  {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024})
assert.equal(out.status, 0, out.stderr)
const rows = JSON.parse(out.stdout) as Row[]
assert.equal(rows.length, 256)

let mismatching = 0
const routes = new Map<string, number>()
for (const row of rows) {
  const engine = new Engine(1, 0, ev, () => .5,
    {ghost: true, infiniteTime: true, trafficRandom: () => (row.seed + 0.1) / 312})
  engine.setPhase('running')
  const skipped = accelerateOpening(row.initial, row.interval, row.divider).skipped
    * (row.interval + 1) * row.divider
  const actual: Birth[] = []
  for (let frame = 1; frame <= 20000 && actual.length < 3; frame++) {
    const before = engine.nextId
    engine.step(.02)
    if (engine.nextId > before) {
      const robot = engine.robots[engine.robots.length - 1]
      actual.push({frame, home: robot.home, dest: robot.dest})
      // Hold the train at its station so the next one is not blocked.
      robot.holdT = 1e9
    }
  }
  const want = row.births.map(b => ({...b, frame: b.frame - skipped}))
  if (JSON.stringify(actual) !== JSON.stringify(want)) {
    mismatching++
    if (mismatching <= 6) console.log(`seed ${row.seed}: HD ${JSON.stringify(actual)} vs source ${JSON.stringify(want)}`)
  }
  const first = row.births[0]
  const key = 'ABC'[first.home] + '→' + 'ABC'[first.dest]
  routes.set(key, (routes.get(key) ?? 0) + 1)
}
assert.equal(mismatching, 0, 'every production seed reproduces the original first three trains')
assert.equal(routes.size, 9, 'all nine original routes occur: ' + [...routes.keys()].join(' '))
console.log('256 production seeds: HD counters, frames, stations and destinations match the original ' +
  'after the skipped idle time; first routes ' + [...routes].sort().map(([k, v]) => `${k} ${v}`).join('; '))
