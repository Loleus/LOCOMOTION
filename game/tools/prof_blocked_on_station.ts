// 'blocked-at-station-vertex' = 7798 ticks! A robot BLOCKED ON a station
// vertex: the boundary-read freezes it when the NEXT edge's junction is
// closed — but if the robot stands ON the station (t=0 of the outgoing
// edge = the platform), the player sees a robot PARKED on a station for
// seconds. Also 'standing-on-station' 6258. Trace a few: which t, which
// state, and does it FREEZE there periodically?
import { Engine } from '../src/game/engine'
const e = new Engine(6, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const samples: string[] = []
for (let tick = 0; tick < 60000; tick++) {
  if ((e as any).phase !== 'running') break
  const before = e.robots.map(r => ({ id: r.id, dead: r.dead, t: r.t, fsi: r.from.stationIdx, tsi: r.to.stationIdx, hold: r.holdT, st: r.state }))
  e.step(1 / 60)
  for (let i = 0; i < e.robots.length; i++) {
    const r = e.robots[i]
    if (r.dead) continue
    const b = before.find(q => q.id === r.id)
    if (!b) continue
    const moved = Math.abs(r.t - b.t) > 1e-9
    if (!moved && r.state === 'blocked' && (r.from.stationIdx >= 0 || r.to.stationIdx >= 0) && samples.length < 10) {
      samples.push(`tick=${tick} robot=${r.id} state=${r.state} fromStation=${r.from.stationIdx} toStation=${r.to.stationIdx} t=${r.t.toFixed(3)} holdT=${(r.holdT ?? 0).toFixed(2)} justSpawned=${r.justSpawned} committed=${r.committed}`)
    }
  }
  if (tick % 900 === 0) {
    const js = (e as any).level.junctions
    const v = js[Math.floor(Math.random() * js.length)].vertex
    e.toggleAt(v.px, v.py)
  }
}
console.log(samples.join('\n'))
