// WHAT happens at station vertices over a long run: count per-event types
// and their total visible duration (robot standing OR crawling slowly).
import { Engine } from '../src/game/engine'
const e = new Engine(6, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
let stationHoldTicks = 0   // holdT at spawn
let stationArriveStop = 0  // stopped on a station tile (justSpawned cleared, hold<=0, standing? no such state...)
let wrongStationStop = 0
let toggles = 0
const kinds: Record<string, number> = {}
let prevPhase: string[] = []
for (let tick = 0; tick < 30000; tick++) {
  // record which robots are on a station vertex and NOT moving this tick
  const before = e.robots.map(r => ({ id: r.id, dead: r.dead, t: r.t, from: r.from.stationIdx, to: r.to.stationIdx, hold: r.holdT, js: r.justSpawned, st: r.state }))
  e.step(1 / 60)
  for (let i = 0; i < e.robots.length; i++) {
    const r = e.robots[i]
    if (r.dead) continue
    const b = before.find(q => q.id === r.id)
    if (!b) continue
    const moved = Math.abs(r.t - b.t) > 1e-9 || b.from !== r.from.stationIdx
    if (!moved) {
      const where = r.from.stationIdx >= 0 || r.to.stationIdx >= 0 ? 'station' : r.state === 'blocked' ? 'junction-blocked' : 'edge'
      kinds[where] = (kinds[where] ?? 0) + 1
    }
  }
  if (tick % 900 === 0) {
    const js = (e as any).level.junctions
    const v = js[Math.floor(Math.random() * js.length)].vertex
    e.toggleAt(v.px, v.py)
    toggles++
  }
  if ((e as any).phase !== 'running') { console.log('cleared at', tick); break }
}
console.log('stationary robot-ticks by place:', kinds)
const total = Object.values(kinds).reduce((a, b) => a + b, 0)
console.log('=> stationary per play-minute:', (total / ((e as any).time / 60)).toFixed(1), 'robot-ticks')
