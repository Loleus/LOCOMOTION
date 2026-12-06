// measured pipeline on B17, no toggles
const SEED = Number(process.env.SEED || 0)
function lcg2(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
import { Engine } from '../src/game/engine'
const e = new Engine(1, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, lcg2(700 + SEED))
e.setPhase('running')
const events: string[] = []
let lastDeliveries = 0
for (let tick = 0; tick < 60 * 300; tick++) {
  if ((e as any).phase !== 'running') break
  e.step(1 / 60)
  // perfect preset: every 15 ticks, set each junction to the pairing that
  // serves the most robots best (BFS-wise), preferring robots in transit
  if (tick % 15 === 0) {
    const g = (e as any).level
    const votes: number[][] = g.junctions.map(() => [0, 0, 0])
    for (const r of e.robots) {
      if (r.dead) continue
      const dmap = (e as any).routeMapFor(r)
      for (const v of [r.from, r.to]) {
        if (v.junctionIdx < 0 || v.deg !== 3) continue
        const j = g.junctions[v.junctionIdx]
        const entryEdge = v === r.to ? r.edge : null
        for (let pi = 0; pi < j.pairings.length; pi++) {
          const p = j.pairings[pi]
          if (entryEdge && !p.includes(v.edges.indexOf(entryEdge))) continue
          const exitIdx = p[0] === (entryEdge ? v.edges.indexOf(entryEdge) : p[0]) ? p[1] : p[0]
          const o = v.edges[exitIdx]
          const sc = dmap.get(o.a === v ? o.b : o.a) ?? 999
          votes[v.junctionIdx][pi] += 100 - Math.min(100, sc)
        }
      }
    }
    for (const j of g.junctions) {
      const vs = votes[j.idx]
      const best = vs.indexOf(Math.max(...vs))
      if (best !== j.state) e.toggleAt(j.vertex.px, j.vertex.py)
    }
  }
  if (e.delivered > lastDeliveries) {
    lastDeliveries = e.delivered
    events.push(`#${e.delivered} at t=${((e as any).time).toFixed(1)}s`)
  }
}
console.log('delivered:', e.delivered, '/ 5 | phase:', (e as any).phase)
console.log('delivery times:', events.join(', '))
