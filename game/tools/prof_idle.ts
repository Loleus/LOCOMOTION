// NO-INPUT IDLE TEST: 4 robots, no toggles, open switches. Log every visible
// stall of every robot: start tick, duration, WHERE (which vertex type).
// 'skacze/stopuje okresowo ~1s, kazdy robot w innym momencie' should appear
// here WITHOUT any player action.
import { Engine } from '../src/game/engine'
const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const prev = new Map<number, { t: number; fx: number; fy: number; tx: number; ty: number; hold: number; st: string; js: boolean }>()
let runStart = new Map<number, number>()
const stalls: string[] = []
for (let tick = 0; tick < 60000; tick++) {
  if ((e as any).phase !== 'running') break
  const before = new Map<number, any>()
  for (const r of e.robots) if (!r.dead) before.set(r.id, { t: r.t, fx: r.from.px, fy: r.from.py, tx: r.to.px, ty: r.to.py, hold: r.holdT ?? 0, st: r.state, js: r.justSpawned })
  e.step(1 / 60)
  for (const r of e.robots) {
    if (r.dead) { runStart.delete(r.id); continue }
    const b = before.get(r.id)
    if (!b) continue
    const moved = Math.abs(r.t - b.t) > 1e-9 || b.fx !== r.from.px || b.fy !== r.from.py || b.tx !== r.to.px || b.ty !== r.to.py
    if (!moved && (b.hold <= 0) && !b.js) {
      const n = (runStart.get(r.id) ?? 0) + 1
      runStart.set(r.id, n)
      if (n === 60) { // 1.0s stationary
        stalls.push(`robot ${r.id}: stopped >=1.0s at tick ${tick}, on=${b.st}, from=(${b.fx},${b.fy}) stationIdx=${r.from.stationIdx} junctionIdx=${r.from.junctionIdx} to=(${b.tx},${b.ty}) jIdx=${r.to.junctionIdx}`)
      }
    } else {
      runStart.delete(r.id)
    }
  }
}
console.log('IDLE STALLS >=1s (no player input at all):', stalls.length)
console.log(stalls.slice(0, 12).join('\n'))
