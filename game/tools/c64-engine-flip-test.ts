import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import type {Robot, Vertex} from '../src/game/engine/types'

/**
 * The HD engine against the original when the player flips a switch.
 *
 * The core mechanic of the original is not the route but the switch: a
 * train that reaches a closed arm waits at the tile boundary until the
 * player flips that switch, and it then continues through the other arm.
 * The original reads the tile code again while the train is stopped, so
 * it sees the new state at the moment the train needs it.
 *
 * This regression runs the HD engine under that rule - when the robot
 * stands in front of a closed junction, the junction is toggled and the
 * robot goes on - and compares the cells the robot visits with the cells
 * the original's 6502 code drives the train through.
 *
 * The reference comes from `tools/c64_route_execution.py --flip`, which
 * runs the original itself: $6AE5 materialises a train, $750E moves it
 * and $7183 is the original's switch toggle.
 *
 * One interpretive difference is handled explicitly: the HD engine stops
 * a robot BEFORE a closed junction (at the cell boundary) while the
 * original's train has already changed its map index to that cell, so the
 * cell a blocked robot faces belongs to its route.
 *
 * Run it with `npm run test:routes:flip` from the `game/` directory.
 */

type Row = {
  level: number
  station: number
  cell: [number, number]
  destination: number
  executed: [number, number][]
  executedFinal: string
  executedFlips: [number, number][]
  cap: number
}

type Report = {
  levels: number
  routes: number
  cells: number
  mismatch: number
  flips: number
  digest: string
  rows: Row[]
}

const out = spawnSync('python3', ['../tools/c64_route_execution.py', '--flip', '--full'],
  {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30 * 60 * 1000})
assert.equal(out.status, 0, out.stderr)
const report = JSON.parse(out.stdout) as Report
assert.equal(report.mismatch, 0, 'the reference itself must be clean')

const events = {
  onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {},
}

/** The map cell of an HD vertex. */
const cellOf = (v: Vertex): [number, number] => [(v.kx - 1) / 2, (v.ky - 1) / 2]
const sameCell = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1]

let checked = 0
let totalCells = 0
let totalFlips = 0
const problems: string[] = []

for (const row of report.rows) {
  const e = new Engine(row.level, 0, events, () => 0.4, {infiniteTime: true})
  e.sourceTrafficEnabled = false
  e.spawnTimer = 1e9
  e.setPhase('running')
  const spawn = e as unknown as {spawnRobotAt(home: number, dest: number): boolean}
  e.robots = []
  if (!spawn.spawnRobotAt(row.station, row.destination)) {
    problems.push(`level ${row.level} station ${row.station}: the HD cannot spawn a robot`)
    continue
  }
  const robot = e.robots[0]
  const period = Math.round(e.params.tick * 100) / 50

  const visited: [number, number][] = [cellOf(robot.from)]
  const flips: [number, number][] = []
  let lastFrom = visited[0]
  let last = visited[0]
  for (let tick = 0; tick < 20000 && visited.length < row.cap; tick++) {
    e.step(period)
    const r = robot as Robot
    if (r.dead) {
      // delivered: the robot reached the station it was heading for
      const cell = cellOf(r.to)
      if (!sameCell(cell, last)) { visited.push(cell); last = cell }
      break
    }
    if (r.state === 'blocked') {
      // the robot stands in front of the closed junction; the original's
      // train has already changed its map index to that cell
      const cell = cellOf(r.to)
      if (!sameCell(cell, last)) { visited.push(cell); last = cell }
      if (flips.length >= 1) {
        // the player may flip the switch only once in this comparison
        break
      }
      const idx = r.to.junctionIdx
      if (idx < 0) {
        problems.push(`level ${row.level} station ${row.station}: the HD robot waits ` +
          `in front of ${JSON.stringify(cell)}, which is not a junction`)
        break
      }
      flips.push(cell)
      e.toggleJunction(idx)
      continue
    }
    // the robot enters a cell when it crosses the vertex it was heading to
    const cell = cellOf(r.from)
    if (!sameCell(cell, lastFrom)) {
      lastFrom = cell
      if (!sameCell(cell, last)) { visited.push(cell); last = cell }
    }
  }

  const expected = row.executed.slice(0, row.cap)
  const label = `level ${row.level} station ${row.station} at ${row.cell}`
  if (visited.length !== expected.length ||
      !visited.every((p, i) => sameCell(p, expected[i]))) {
    problems.push(`${label}: the original visits ${expected.length} cells, the HD ${visited.length}\n` +
      `  original ${JSON.stringify(expected)}\n  HD       ${JSON.stringify(visited)}`)
    continue
  }
  const expectedFlips = row.executedFlips
  if (flips.length !== expectedFlips.length ||
      !flips.every((p, i) => sameCell(p, expectedFlips[i]))) {
    problems.push(`${label}: the original flips ${JSON.stringify(expectedFlips)}, ` +
      `the HD ${JSON.stringify(flips)}`)
    continue
  }
  checked++
  totalCells += visited.length
  totalFlips += flips.length
}

assert.deepEqual(problems, [], `HD engine flip problems:\n${problems.join('\n')}`)
assert.equal(checked, 575, 'every station route of the campaign is driven by the HD engine')
assert.equal(totalFlips, report.flips, 'every switch of the original is flipped in the HD too')

console.log(`engine flip ok: ${checked} station routes, ${totalCells} cells, ` +
  `${totalFlips} switch flips, the HD engine reacts like the original`)
