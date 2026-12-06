import { Engine, Robot } from '../src/game/engine'

// SNAP DETECTOR: any regression of a robot's along-edge position (same edge)
// or a big arc-length regression across an arrival = a visible teleport.
const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const last = new Map<number, { ek: string; t: number; fx: number; fy: number; tx: number; ty: number }>()
const siteCount: Record<string, number> = {}
let snaps = 0
let toggles = 0
for (let tick = 0; tick < 60000; tick++) {
  e.step(1 / 60)
  // toggle at a rate a busy player would: every ~1.2s, at a junction a robot is heading to
  if (tick % 72 === 0) {
    const js = (e as any).level.junctions
    // prefer a junction that some robot is approaching (to between 0.05 and 0.6)
    let pick = Math.floor(Math.random() * js.length)
    for (const r of e.robots) {
      if (!r.dead && r.to && r.to.junctionIdx >= 0 && r.t > 0.05 && r.t < 0.6) { pick = r.to.junctionIdx; break }
    }
    const v = js[pick].vertex
    e.toggleAt(v.px, v.py)
    toggles++
  }
  for (const r of e.robots) {
    if (r.dead) { last.delete(r.id); continue }
    const ek = r.from.px + ',' + r.from.py + '>' + r.to.px + ',' + r.to.py
    const pv = last.get(r.id)
    // legit events that reset t: crossing a vertex (from==previous to) or a deliberate reverse (to==previous from)
    const crossed = pv && Math.abs(r.from.px - pv.tx) < 1 && Math.abs(r.from.py - pv.ty) < 1
    const reversed = pv && Math.abs(r.to.px - pv.fx) < 1 && Math.abs(r.to.py - pv.fy) < 1
    if (pv && pv.ek === ek && r.t < pv.t - 1e-9 && (r.state as string) !== 'reversing') {
      snaps++
      const site = (r as any).snapSite ?? 'unknown'
      siteCount[site] = (siteCount[site] ?? 0) + 1
      if (snaps < 12) console.log(`SNAP robot ${r.id} t ${pv.t.toFixed(3)} -> ${r.t.toFixed(3)} site=${site} state=${r.state} blocked?=${r.state === 'blocked'} tick=${tick}`)
    }
    last.set(r.id, { ek, t: r.t, fx: r.from.px, fy: r.from.py, tx: r.to.px, ty: r.to.py })
    void crossed; void reversed
    // edge change where the new t is NOT near the start = teleport across the junction
    if (pv && pv.ek !== ek) {
      const crossed = Math.hypot(r.from.px - pv.tx, r.from.py - pv.ty) < 1 // new from == previous to (normal arrival)
      if (!crossed) {
        snaps++
        siteCount['edge-change-from-far'] = (siteCount['edge-change-from-far'] ?? 0) + 1
        if (snaps < 8) console.log(`EDGE-FAR tick=${tick} robot=${r.id} prevFrom=(${pv.fx},${pv.fy}) prevTo=(${pv.tx},${pv.ty}) newFrom=(${r.from.px},${r.from.py}) newTo=(${r.to.px},${r.to.py}) t=${r.t.toFixed(3)} state=${r.state}`)
      }
    }
  }
}
console.log(`\ntoggles: ${toggles}, snaps: ${snaps}`)
console.log('sites:', siteCount)
