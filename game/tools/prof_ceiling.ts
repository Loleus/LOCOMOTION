// PIPELINE CEILING: how fast can 20 deliveries land if travel were FREE?
import { Engine } from '../src/game/engine'
const e = new Engine(17, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
// teleport every robot to its destination every tick (speed of light)
for (let tick = 0; tick < 60 * 200; tick++) {
  if ((e as any).phase !== 'running') break
  e.step(1 / 60)
  for (const r of e.robots) {
    if (r.dead) continue
    const goal = (e as any).level.stations[r.dest]?.vertex
    if (r.to === goal && r.t > 0.5) r.t = 0.999
  }
}
console.log('TELEPORT ceiling: delivered', e.delivered, '/20 in', (200 - (e as any).timeLeft).toFixed(0), 's (budget 140)')
