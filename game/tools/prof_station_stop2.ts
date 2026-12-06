// WHY do robots stand 16050 ticks on stations? levelClear blocks the phase —
// measure only while running, and classify: justSpawned-hold vs parked-delivered
// vs waiting-for-entry (pendingEntries blink) vs blocked-at-junction.
import { Engine } from '../src/game/engine'
const e = new Engine(6, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const kinds: Record<string, number> = {}
for (let tick = 0; tick < 60000; tick++) {
  if ((e as any).phase !== 'running') break
  const before = e.robots.map(r => ({ id: r.id, dead: r.dead, t: r.t, fsi: r.from.stationIdx, tsi: r.to.stationIdx, hold: r.holdT, js: r.justSpawned, st: r.state }))
  e.step(1 / 60)
  for (let i = 0; i < e.robots.length; i++) {
    const r = e.robots[i]
    if (r.dead) continue
    const b = before.find(q => q.id === r.id)
    if (!b) continue
    const moved = Math.abs(r.t - b.t) > 1e-9 || b.fsi !== r.from.stationIdx || b.tsi !== r.to.stationIdx
    if (!moved) {
      let kind = 'other'
      if ((r.holdT ?? 0) > 0 || b.hold > 0) kind = 'spawn-hold'
      else if (r.state === 'blocked') kind = 'blocked' + (r.to.junctionIdx >= 0 ? '-heading-to-junction' : r.from.junctionIdx >= 0 ? '-leaving-junction' : '-mid-edge')
      else if (r.from.stationIdx >= 0) kind = 'standing-on-station-departing'
      else if (r.to.stationIdx >= 0) kind = 'approaching-station'
      else kind = 'standing-mid-edge'
      kinds[kind] = (kinds[kind] ?? 0) + 1
    }
  }
  if (tick % 900 === 0) {
    const js = (e as any).level.junctions
    const v = js[Math.floor(Math.random() * js.length)].vertex
    e.toggleAt(v.px, v.py)
  }
}
console.log('stationary robot-ticks by kind:', kinds)
const mins = (e as any).time / 60
console.log('play minutes:', mins.toFixed(1))
