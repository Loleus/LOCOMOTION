import assert from 'node:assert/strict'
import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { Engine } from '../src/game/engine/Engine'

let four = 0, three = 0, signals = 0
// $C979 movement-pointer pairs, in tile-ID order (01–12).
const original = ['EW','NS','NS','ES','NS','SW','NS','EN','NS','NW','EW','SW','EW','NW','EW','ES','EW','EN']
const dirs = (j: ReturnType<typeof buildLevel>['junctions'][number], p: [number, number]) => p.map(i => {
  const e = j.vertex.edges[i], o = e.a === j.vertex ? e.b : e.a
  return o.px > j.vertex.px ? 'E' : o.px < j.vertex.px ? 'W' : o.py > j.vertex.py ? 'S' : 'N'
}).sort().join('')
for (let i = 0; i < LEVEL_COUNT; i++) {
  const level = buildLevel(i)
  for (const j of level.junctions) {
    assert.equal(j.pairings.length, 2)
    const tile = level.tiles[Math.floor(j.vertex.ky / 2)]?.[Math.floor(j.vertex.kx / 2)]
    if (tile >= 1 && tile <= 18) {
      assert.equal(dirs(j, j.pairings[0]), original[tile - 1], `${level.name} tile ${tile} initial`)
      assert.equal(dirs(j, j.pairings[1]), original[(tile % 2 ? tile + 1 : tile - 1) - 1], `${level.name} tile ${tile} alternate`)
    }
    if (j.vertex.deg === 4) {
      assert.deepEqual(j.pairings.map(p => dirs(j,p)).sort(), ['EW','NS'])
      assert.equal(j.vertex.crossing, false)
      four++
    } else if (j.vertex.deg === 2) {
      assert.ok(tile >= 25 && tile <= 28)
      assert.deepEqual(j.pairings.filter(p => p[0] < 0), [[-1,-1]])
      assert.deepEqual(j.pairings.filter(p => p[0] >= 0), [[0,1]])
      signals++
    } else {
      assert.equal(j.vertex.deg, 3)
      assert.equal(j.pairings[0].filter(n => j.pairings[1].includes(n)).length, 1, 'fixed common stem')
      three++
    }
  }
}
const e = new Engine(1, 0, {onDeliver(){}, onCrash(){}, onTick(){}, onLevelClear(){}, onGameOver(){}}, () => 0.1, {infiniteTime:true})
e.setPhase('running'); e.sourceTrafficEnabled=false;e.spawnTimer=999; e.spawnRobot()
const r = e.robots[0], j = e.level.junctions.find(j => j.vertex.deg === 4)!, v = j.vertex
assert.ok(j, 'A1 has a four-way switch')
assert.equal(dirs(j, j.pairings[0]), 'EW', 'A1 original tile 01 starts horizontal')
const setIncoming = (idx: number) => {
  r.edge = v.edges[idx]; r.to = v; r.from = r.edge.a === v ? r.edge.b : r.edge.a
  r.t = 0; r.holdT = 0; r.state = 'run'; r.committed = false; r.forcedExit = undefined
}
const closed = v.edges.findIndex((_, i) => !j.pairings[j.state].includes(i))
setIncoming(closed)
for (let i = 0; i < 60 && r.state !== 'blocked'; i++) e.step(1/60)
assert.equal(r.state, 'blocked')
e.toggleJunction(j.idx)
assert.equal(r.state, 'run')
setIncoming(j.pairings[j.state][0]); r.t = 0.49
for (let i = 0; i < 5 && !r.committed; i++) e.step(1/60)
assert.ok(r.committed)
const chosen = r.forcedExit
assert.ok(chosen)
e.toggleJunction(j.idx)
;(e as any).arriveVertex(r)
assert.equal(r.edge, chosen, 'train keeps committed exit after toggle')
console.log(`Verified ${four} four-way, ${three} three-way switches and ${signals} straight stop signals; blocking, wakeup and committed route`)
