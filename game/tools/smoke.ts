import { Engine } from '../src/game/engine'
import { LEVEL_COUNT, buildLevel } from '../src/game/level'

let failures = 0
let totalDelivered = 0
const assert = (cond: boolean, msg: string) => {
  if (!cond) {
    failures++
    console.error('FAIL:', msg)
  }
}

// graph sanity for all levels
for (let i = 1; i <= LEVEL_COUNT; i++) {
  const g = buildLevel(i - 1)
  assert(g.stations.length >= 2, `level ${i}: stations >= 2`)
  assert(g.junctions.length >= 3, `level ${i}: junctions >= 3 (${g.junctions.length})`)
  for (const st of g.stations) assert(st.vertex.deg > 0, `level ${i}: station ${st.letter} on rail`)
  assert(g.stations.every((s, ii) => g.stations.findIndex((q) => q.vertex === s.vertex) === ii), `level ${i}: unique station vertices`)
  const e = new Engine(i, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, (() => {
    let s = 12345 + i * 7
    return () => {
      s = (s * 1103515245 + 12345) & 0x7fffffff
      return s / 0x7fffffff
    }
  })())
  e.setPhase('running')
  let toggles = 0
  let maxLive = 0

  for (let t = 0; t < 60 * 120; t++) {
    e.step(1 / 60)
    if (t % 23 === 0 && e.level.junctions.length > 0) {
      e.toggleJunction(Math.floor(Math.random() * e.level.junctions.length))
      toggles++
    }
    // player-sim: free robots stuck at junctions (every ~0.5s one rescue)
    if (t % 20 === 0) {
      const blocked = e.robots.filter((r) => r.state === 'blocked' && r.to.junctionIdx >= 0)
      if (blocked.length > 0) {
        e.toggleJunction(blocked[Math.floor(Math.random() * blocked.length)].to.junctionIdx)
        toggles++
      }
    }
    maxLive = Math.max(maxLive, e.robots.filter((r) => !r.dead).length)
    for (const r of e.robots) {
      const p = e.robotPixel(r)
      assert(Number.isFinite(p.x) && Number.isFinite(p.y), `level ${i}: robot pos finite`)
      assert(p.x >= -1 && p.x <= g.widthPx + 1 && p.y >= -1 && p.y <= g.heightPx + 1, `level ${i}: robot in bounds (${p.x},${p.y})`)
    }
    assert(e.score >= 0, `level ${i}: score >= 0`)
    if (e.phase === 'levelclear' || e.phase === 'gameover') break
  }
  const delivered = e.delivered
  console.log(`level ${i}: ok — junctions=${e.level.junctions.length} stations=${e.level.stations.length} delivered=${delivered} crashes=${e.crashes} phase=${e.phase} toggles=${toggles}`)
  assert(maxLive > 0, `level ${i}: robots spawned`)
  totalDelivered += delivered
}
assert(totalDelivered > 0, `across all levels some deliveries happened (${totalDelivered})`)

// deterministic delivery: place a robot one edge away from its destination station
{
  const e = new Engine(1, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} })
  e.setPhase('running')
  const st = e.level.stations[1]
  // find a neighbor vertex of the station vertex
  const nb = st.vertex.edges[0]
  const from = nb.a === st.vertex ? nb.b : nb.a
  e.robots.push({
    id: 999, edge: nb, from, to: st.vertex, t: 0.5,
    speed: 2, dest: 1, destLetter: st.letter, home: 0,
    state: 'run', waitT: 0, spawnGrace: 0, bonus: true,
    dead: false, wobble: 0, jitter: 0, justSpawned: false,
  })
  for (let t = 0; t < 120 && e.delivered === 0; t++) e.step(1 / 60)
  console.log(`delivery test: delivered=${e.delivered} extra=${e.extraPoints} orderPts=${e.orderPoints} score=${e.score}`)
  assert(e.delivered === 1, 'delivery registered')
  assert(e.extraPoints === 100, 'bonus EXTRA points awarded (100)')
  assert(e.orderPoints === 200, 'order points 200 for bonus robot')
  assert(e.score === 200, 'score incremented')
}

if (failures > 0) {
  console.error(`SMOKE FAILED: ${failures} failures`)
  process.exit(1)
} else {
  console.log('SMOKE OK')
}
