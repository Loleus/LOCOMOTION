import { Engine } from '../src/game/engine'

// profile: run levels 1..6 for 3000 ticks each, measure wall time of step()
const t0 = Date.now()
let steps = 0
for (let li = 1; li <= 6; li++) {
  const e = new Engine(li, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
  e.setPhase('running')
  for (let t = 0; t < 3000; t++) {
    e.step(0.02)
    steps++
    if (t % 200 === 0) {
      const j = Math.floor(Math.random() * (e as any).level.junctions.length)
      const v = (e as any).level.junctions[j].vertex
      e.toggleAt(v.px, v.py)
    }
  }
}
const t1 = Date.now()
console.log(`${steps} steps in ${t1 - t0} ms -> ${((t1 - t0) / steps * 1000).toFixed(1)} us/step (budget 20000)`)
