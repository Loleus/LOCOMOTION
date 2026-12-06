import { Engine } from '../src/game/engine'
const e = new Engine(6, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
let blocked = 0
for (let t = 0; t < 60000; t++) {
  if ((e as any).phase !== 'running') break
  e.step(1 / 60)
  for (const r of e.robots) if (!r.dead && r.state === 'blocked') blocked++
  if (t % 300 === 0) {
    const js = (e as any).level.junctions
    const v = js[Math.floor(Math.random() * js.length)].vertex
    e.toggleAt(v.px, v.py)
  }
}
console.log('blocked robot-ticks:', blocked, 'phase:', (e as any).phase, 'time:', (e as any).time.toFixed(0))
