import assert from 'node:assert/strict'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { Engine } from '../src/game/engine/Engine'

let count = 0
for (let i = 0; i < LEVEL_COUNT; i++) {
  const level = buildLevel(i)
  for (const v of level.vertices) {
    if (v.deg !== 4 || v.stationIdx >= 0) continue
    const j = level.junctions[v.junctionIdx]
    assert.ok(j && j.vertex === v, `${level.name}: four-way node must be switchable`)
    assert.equal(j.pairings.length, 6)
    assert.equal(new Set(j.pairings.map(p => p.join(','))).size, 6)
    assert.equal(v.crossing, false)
    count++
  }
}
const e = new Engine(1, 0, {onDeliver(){}, onCrash(){}, onTick(){}, onLevelClear(){}, onGameOver(){}}, () => 0.1, {infiniteTime:true})
e.setPhase('running'); e.spawnTimer = 999
e.spawnRobot()
const r = e.robots[0]
const j = e.level.junctions.find(j => j.vertex.deg === 4)!
assert.ok(j, 'A1 has a four-way switch')
const v = j.vertex
const setIncoming = (idx: number) => {
  r.edge = v.edges[idx]; r.to = v; r.from = r.edge.a === v ? r.edge.b : r.edge.a
  r.t = 0; r.holdT = 0; r.state = 'run'; r.committed = false; r.forcedExit = undefined
}
setIncoming(2)
for (let i = 0; i < 60 && r.state !== 'blocked'; i++) e.step(1/60)
assert.equal(r.state, 'blocked', 'closed arm blocks the train')
while (!j.pairings[j.state].includes(2)) e.toggleJunction(j.idx)
assert.equal(r.state, 'run', 'toggling wakes blocked train')
setIncoming(j.pairings[j.state][0])
r.t = 0.49
for (let i = 0; i < 5 && !r.committed; i++) e.step(1/60)
assert.ok(r.committed)
const chosen = r.forcedExit
assert.ok(chosen)
e.toggleJunction(j.idx)
;(e as any).arriveVertex(r)
assert.equal(r.edge, chosen, 'train keeps committed exit after toggle')
for (let i = 0; i < j.pairings.length; i++) e.toggleJunction(j.idx)
console.log(`Verified four-way switches across ${LEVEL_COUNT} levels (${count} level instances), blocking, wakeup and committed route`)
