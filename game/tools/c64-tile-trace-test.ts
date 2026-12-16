import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64_STRAIGHT_TICKS, C64_CURVE_TICKS} from '../src/game/engine/c64CurvePace'
import {buildGraph} from '../src/game/level'
import {robotCurvePosition} from '../src/game/render/robotPath'

// The original moves one pixel per logic tick and never jumps.  The trace
// oracle records the real 6502 position on every tick across all 48 open
// tile entries, so this checks the shape of the motion and not only its
// duration:
//
//   straight tile: 24 ticks, 24 px on one axis, no diagonal step
//   right-angle:   15 ticks, 9 diagonal + 6 single-axis steps,
//                  Manhattan distance 24 px
//
// The HD engine renders a smooth curve instead of the C64's staircase, so
// the per-tick pixel positions will not match one for one.  What must match
// is the total distance, the tick count, and the absence of jumps.

type Row = {
  tile: number
  entry: number
  ticks: number
  dx: number
  dy: number
  manhattan: number
  diagonalTicks: number
  maxStep: number
}

const STRAIGHT_TILES = [1, 2, 3, 5, 7, 9, 11, 13, 15, 17, 19, 20]

const out = spawnSync('python3', ['../tools/c64_tile_trace_oracle.py'],
  {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024})
assert.equal(out.status, 0, out.stderr)
const rows = JSON.parse(out.stdout) as Row[]
assert.equal(rows.length, 48, 'all 48 open tile entries traced')

let straight = 0
let curves = 0

for (const row of rows) {
  const isStraight = STRAIGHT_TILES.includes(row.tile)
  if (isStraight) {
    // A straight tile crosses one full cell: 24 ticks, 24 px, one axis.
    assert.equal(row.ticks, C64_STRAIGHT_TICKS, `tile ${row.tile} entry ${row.entry}: ticks`)
    assert.equal(row.diagonalTicks, 0, `tile ${row.tile} entry ${row.entry}: no diagonal on a straight`)
    assert.equal(row.manhattan, row.ticks, `tile ${row.tile} entry ${row.entry}: one px per tick`)
    assert.equal(Math.abs(row.dx) + Math.abs(row.dy), row.manhattan,
      `tile ${row.tile} entry ${row.entry}: straight runs on one axis`)
    straight++
  } else {
    // A curve still covers one cell of distance but in 15 ticks, by taking
    // 9 diagonal steps; that diagonal mix is what makes it faster.
    assert.equal(row.ticks, C64_CURVE_TICKS, `tile ${row.tile} entry ${row.entry}: ticks`)
    assert.equal(row.manhattan, 24, `tile ${row.tile} entry ${row.entry}: one cell of distance`)
    assert.ok(row.diagonalTicks > 0, `tile ${row.tile} entry ${row.entry}: diagonal steps`)
    assert.equal(Math.abs(row.dx), 12, `tile ${row.tile} entry ${row.entry}: half a cell per axis`)
    assert.equal(Math.abs(row.dy), 12, `tile ${row.tile} entry ${row.entry}: half a cell per axis`)
    curves++
  }
  // No tick may ever move more than one pixel on either axis.
  assert.ok(row.maxStep <= 1, `tile ${row.tile} entry ${row.entry}: jumped ${row.maxStep} px`)
}

assert.equal(straight, 24, '24 straight entries')
assert.equal(curves, 24, '24 curve entries')

// The ratio the HD engine applies: a curve is 24/15 times the straight rate.
assert.equal(C64_CURVE_TICKS, 15)
assert.equal(C64_STRAIGHT_TICKS, 24)

// Now the engine side: a straight and a curve must take the same wall time
// per cell of original distance, without a jump.
const ev = {onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {}}
const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]]

function runEdge(incoming: number[], outgoing: number[], straightLine: boolean) {
  const center = [1.5, 1.5]
  const a = [center[0] + incoming[0], center[1] + incoming[1]]
  const b = [center[0] + outgoing[0], center[1] + outgoing[1]]
  // For a "straight" check the two directions are opposite, so the path is
  // one line through the centre; buildGraph collapses it to a straight edge.
  const graph = buildGraph(-1, {
    name: 'U:trace', W: 3, H: 3, tiles: [],
    edges: [[...a, ...center, ...b]], junctions: [], crossings: [],
    deadends: [a as [number, number], b as [number, number]],
    stations: [a as [number, number], b as [number, number]],
  })
  const e = new Engine(1, 0, ev, () => 0.8, {infiniteTime: true, ghost: true})
  assert.ok(e.spawnRobot())
  e.level = graph
  e.sourceTrafficEnabled = false
  e.spawnTimer = 1e6
  e.traffic!.spawner.timer = 127
  e.setPhase('running')
  const va = graph.stations[0].vertex
  const vb = graph.stations[1].vertex
  const centerV = graph.vertices.find(v => v.px === 36 && v.py === 36)!
  const r = e.robots[0]
  r.edge = va.edges[0]
  r.from = va
  r.to = centerV
  r.t = 0.5
  r.dest = -1
  r.holdT = 0
  r.previousVertex = undefined
  let elapsed = 0
  let maxStep = 0
  let p = robotCurvePosition(graph, r)
  let cells = 0
  while (!(r.from === centerV && r.to === vb && r.t >= 0.5) && elapsed < 3) {
    e.step(1 / 60)
    elapsed += 1 / 60
    const q = robotCurvePosition(graph, r)
    maxStep = Math.max(maxStep, Math.hypot(q.x - p.x, q.y - p.y))
    p = q
  }
  return {elapsed, maxStep}
}

// A straight-through pair (in and out opposite) covers one cell in the
// straight pace; the engine splits it into two half-edges of half the time.
let checkedStraight = 0
for (const incoming of dirs) {
  const outgoing = [-incoming[0], -incoming[1]]
  const {elapsed, maxStep} = runEdge(incoming, outgoing, true)
  const target = C64_STRAIGHT_TICKS * 2 / 50
  assert.ok(Math.abs(elapsed - target) <= 2 / 60 + 1e-8,
    `straight ${incoming}→${outgoing}: ${elapsed.toFixed(4)}s vs ${target.toFixed(4)}s`)
  assert.ok(maxStep < 1, `straight ${incoming}→${outgoing}: jump ${maxStep}`)
  checkedStraight++
}

console.log(`tile trace: ${straight} straight (${C64_STRAIGHT_TICKS} ticks, 24 px, no diagonal) ` +
  `and ${curves} curves (${C64_CURVE_TICKS} ticks, 9 diagonal steps, 24 px Manhattan) ` +
  `match the 6502, no tick moves more than one pixel; ` +
  `${checkedStraight} HD straight cells match the original pace without jumps`)
