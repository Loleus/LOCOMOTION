import { Engine } from '../src/game/engine'
const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
// monkey-patch: wrap step to record per-robot from/to/t around the tick
const last = new Map<number, { f: number; t: number; tt: number; to: number }>()
let shown = 0
for (let tick = 0; tick < 20000; tick++) {
  e.step(1 / 60)
  if (tick % 72 === 0) {
    const js = (e as any).level.junctions
    let pick = Math.floor(Math.random() * js.length)
    for (const r of e.robots) {
      if (!r.dead && r.to && r.to.junctionIdx >= 0 && r.t > 0.05 && r.t < 0.6) { pick = r.to.junctionIdx; break }
    }
    const v = js[pick].vertex
    e.toggleAt(v.px, v.py)
  }
  for (const r of e.robots) {
    if (r.dead) { last.delete(r.id); continue }
    const key = (r.from as any).idx + '>' + (r.to as any).idx
    const pv = last.get(r.id)
    if (pv && key === pv.f + '>' + pv.t && r.t < pv.tt - 1e-9 && shown < 6) {
      shown++
      console.log(`SNAP tick=${tick} robot=${r.id} edge=${key} t: ${pv.tt.toFixed(3)}->${r.t.toFixed(3)} state=${r.state} justSpawned=${r.justSpawned} holdT=${r.holdT} bendN=${r.bendN}`)
      console.log(`   from=(${r.from.px},${r.from.py}) to=(${r.to.px},${r.to.py}) to.junctionIdx=${r.to.junctionIdx} to.deg=${r.to.deg} committed=${r.committed} forcedExit=${!!r.forcedExit}`)
      // what is the robot sitting on? inspect r.to station/junction details
      const v = r.to
      console.log(`   to: stationIdx=${v.stationIdx} crossing=${v.crossing} edges=${v.edges.length} edgeIdxs=${v.edges.map((x:any)=>x===undefined?'?':((x.a===v?'->':'<-'))).join('')}`)
    }
    last.set(r.id, { f: (r.from as any).idx, t: (r.to as any).idx, tt: r.t, to: (r.to as any).idx })
  }
}
