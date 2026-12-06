// THE IDLE ROBOT 4 CASE: state=run, NOT moving, mid-edge between two
// junctions (from jIdx 9 -> to jIdx 10). No toggle happened. WHAT keeps
// t frozen in state=run? The QUEUE-KEEPING 'wait' path (continue without
// moving) — the leader robot 3 blocks it... but robot 3 got unblocked.
// Extend the log: track WHO it waits for and for how long, + all stalls
// with run-leader info.
import { Engine } from '../src/game/engine'
const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const stall = new Map<number, { start: number; lastWho: number; lastEdge: string }>()
const done: string[] = []
for (let tick = 0; tick < 60000; tick++) {
  if ((e as any).phase !== 'running') break
  const before = new Map<number, any>()
  for (const r of e.robots) if (!r.dead) before.set(r.id, { t: r.t, fx: r.from.px, fy: r.from.py, tx: r.to.px, ty: r.to.py, hold: r.holdT ?? 0, st: r.state, js: r.justSpawned })
  e.step(1 / 60)
  for (const r of e.robots) {
    if (r.dead) { stall.delete(r.id); continue }
    const b = before.get(r.id)
    if (!b) continue
    const moved = Math.abs(r.t - b.t) > 1e-9 || b.fx !== r.from.px || b.fy !== r.from.py
    if (!moved && b.hold <= 0 && !b.js) {
      const s = stall.get(r.id) ?? { start: tick, lastWho: -1, lastEdge: `${b.fx},${b.fy}>${b.tx},${b.ty}` }
      // who is ahead on this edge?
      let leader = -1
      for (const q of e.robots) {
        if (q !== r && !q.dead && q.from.px === r.from.px && q.from.py === r.from.py && q.to.px === r.to.px && q.to.py === r.to.py && q.t > r.t) leader = q.id
      }
      s.lastWho = leader
      stall.set(r.id, s)
    } else {
      const s = stall.get(r.id)
      if (s && tick - s.start >= 40) {
        done.push(`robot ${r.id}: ${((tick - s.start) * 16.7 / 1000).toFixed(1)}s stopped (state ended ${b.st}) at ${s.lastEdge}, leader=${s.lastWho}, ended tick ${tick}`)
      }
      stall.delete(r.id)
    }
  }
}
console.log('ALL stalls >=0.7s:', done.length)
console.log(done.slice(0, 15).join('\n'))
