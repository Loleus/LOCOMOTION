// B17 (=B8, level 17): can the level be finished within 140s with PERFECT
// play (all switches preset, zero waits)? Simulate optimal-ish routing:
// robots pick the BFS-shortest path at each junction (the engine already
// closes the route at crossings; at Y-junctions the pairing decides).
// We toggle junctions to always favor the tracked robot's route? That's
// complex — instead measure the PIPELINE ceiling: spawn cadence + travel.
import { Engine } from '../src/game/engine'
const e = new Engine(17, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, (() => {
  let s = 424242
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
})())
console.log('params.time:', (e as any).params.time, 'orders:', (e as any).params.orders)
e.setPhase('running')
// "perfect player": every 0.5s, for each live robot, try toggling junctions
// on its route so the pairing matches its BFS route (greedy preset)
const g = (e as any).level
for (let tick = 0; tick < 60 * 200; tick++) {
  if ((e as any).phase !== 'running') break
  e.step(1 / 60)
  if ((e as any).phase !== 'running') break
  if (tick % 30 === 0) {
    for (const r of e.robots) {
      if (r.dead) continue
      // route map = BFS distances to dest
      const dmap = (e as any).routeMapFor(r)
      for (const j of g.junctions) {
        const v = j.vertex
        if (r.to !== v && r.from !== v) continue
        // pick pairing whose exit is closer to dest
        const exitFor = (p: number[]) => {
          const idx = p[0] === v.edges.indexOf(r.edge) ? p[1] : p[0]
          const o = v.edges[idx]
          return dmap.get(o.a === v ? o.b : o.a) ?? 9999
        }
        const scores = j.pairings.map((p: number[]) => exitFor(p))
        const best = scores.indexOf(Math.min(...scores))
        if (j.state !== best) e.toggleAt(v.px, v.py)
      }
    }
  }
}
const timeUsed = 200 - (e as any).timeLeft
console.log('phase:', (e as any).phase, '| delivered:', e.delivered, '/', (e as any).params.orders, '| time used:', timeUsed.toFixed(0), 's of', (e as any).params.time)
console.log('timeLeft:', ((e as any).timeLeft).toFixed(0), 's')
