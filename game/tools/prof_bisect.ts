// Compare per-frame ctx-op counts and step time: OLD render semantics (52b1350)
// vs CURRENT — by measuring the shared engine over the same workload.
import { Engine } from '../src/game/engine'
const e = new Engine(3, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const t0 = Date.now()
let steps = 0
for (let t = 0; t < 60000; t++) { // 20 min of sim on the busier level C
  e.step(1 / 60)
  steps++
}
console.log(`${steps} steps in ${Date.now() - t0} ms`)
console.log('robots at end:', (e as any).robots.length, 'delivered:', e.delivered)
