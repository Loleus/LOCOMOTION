import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import type {Robot, Vertex} from '../src/game/engine/types'

/**
 * The HD engine against the original's own code, route by route.
 *
 * `game/tools/c64-route-parity-test.ts` proves that the HD *graph* routes
 * a train like the original does: it compares the wiring of every cell
 * with the wiring the ROM's tile scripts define.  This regression closes
 * the last gap: it runs the HD *engine* — the real movement, the real
 * junction decision, the real delivery and the real wrong-station
 * reversal — and compares the cells the robot visits with the cells the
 * original's 6502 code drives a train through.
 *
 * The reference comes from `tools/c64_route_execution.py`, which runs the
 * original itself: $6AE5 materialises a train on a station and $750E
 * moves it, and the tool records the map index the train really visits.
 * The train gets the destination the route ends at, so it delivers where
 * the original delivers.
 *
 * The HD engine stops a robot *before* a closed junction (at the cell
 * boundary) while the original's train already changed its map index to
 * that cell, so the cell a blocked robot faces is part of its route.
 *
 * Run it with `npm run test:routes:engine` from the `game/` directory.
 */

type Row = {
  level: number
  station: number
  cell: [number, number]
  destination: number
  executed: [number, number][]
  executedFinal: string
}

type Report = {
  levels: number
  routes: number
  cells: number
  mismatch: number
  rows: Row[]
}

const out = spawnSync('python3', ['../tools/c64_route_execution.py', '--full'],
  {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30 * 60 * 1000})
assert.equal(out.status, 0, out.stderr)
const report = JSON.parse(out.stdout) as Report
assert.equal(report.mismatch, 0, 'the reference itself must be clean')

const events = {
  onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {},
}

/** The map cell of an HD vertex. */
const cellOf = (v: Vertex): [number, number] => [(v.kx - 1) / 2, (v.ky - 1) / 2]

let checked = 0
let totalCells = 0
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
  let last = visited[0]
  let blocked = false
  for (let tick = 0; tick < 4000; tick++) {
    e.step(period)
    // the robot object outlives its removal from the engine
    const r = robot as Robot
    if (r.dead) {
      // delivered: the robot reached the station it was heading for
      const cell = cellOf(r.to)
      if (cell[0] !== last[0] || cell[1] !== last[1]) visited.push(cell)
      break
    }
    if (r.state === 'blocked') {
      // the robot stands in front of the closed junction; the original's
      // train has already changed its map index to that cell
      const cell = cellOf(r.to)
      if (cell[0] !== last[0] || cell[1] !== last[1]) visited.push(cell)
      blocked = true
      break
    }
    const cell = cellOf(r.from)
    if (cell[0] !== last[0] || cell[1] !== last[1]) {
      visited.push(cell)
      last = cell
    }
  }

  const label = `level ${row.level} station ${row.station} at ${row.cell}`
  const same = visited.length === row.executed.length &&
    visited.every((p, i) => p[0] === row.executed[i][0] && p[1] === row.executed[i][1])
  if (!same) {
    problems.push(`${label}: the original visits ${row.executed.length} cells, the HD ${visited.length}\n` +
      `  original ${JSON.stringify(row.executed)}\n  HD       ${JSON.stringify(visited)}`)
    continue
  }
  // the terminal must be the same: a delivery or a closed arm
  if (row.executedFinal === 'arrive' && blocked) {
    problems.push(`${label}: the original delivers, the HD robot is blocked`)
    continue
  }
  if (row.executedFinal === 'blocked' && !blocked) {
    problems.push(`${label}: the original stands still, the HD robot does not`)
    continue
  }
  checked++
  totalCells += visited.length
}

assert.deepEqual(problems, [], `HD engine route problems:\n${problems.join('\n')}`)
assert.equal(checked, 575, 'every station route of the campaign is driven by the HD engine')

console.log(`engine route ok: ${checked} station routes, ${totalCells} cells, ` +
  `the HD engine drives every robot like the original`)
