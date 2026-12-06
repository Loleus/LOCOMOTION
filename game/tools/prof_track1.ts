// Track ONE robot's full timeline: every tick, its t + edge + state. Find
// the visible-stop pattern the user sees: periodic ~1s stops on the run.
import { Engine } from '../src/game/engine'
const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const TICK = 1 / 60
let acc = 0
let now = 0
let target = -1
const timeline: string[] = []
let lastState = ''
let stateStart = 0
for (let f = 0; f < 18000; f++) { // 5 min
  now += 16.667
  let dt = 0.0167 + (Math.random() * 6 - 3) / 1000
  if (Math.random() < 0.05) dt = 0.033
  acc += Math.min(dt, 0.25)
  let steps = 0
  while (acc >= TICK && steps < 15) { acc -= TICK; e.step(TICK); steps++ }
  if (target < 0 || !e.robots.find(q => q.id === target && !q.dead)) {
    const c = e.robots.find(q => !q.dead && !q.justSpawned)
    if (c) target = c.id
    continue
  }
  const r = e.robots.find(q => q.id === target)!
  const sig = `${r.state}|edge:${r.from.px},${r.from.py}->${r.to.px},${r.to.py}`
  if (sig !== lastState) {
    if (lastState) timeline.push(`${((f - stateStart) * 16.7 / 1000).toFixed(2)}s ${lastState}`)
    lastState = sig
    stateStart = f
  }
  if ((e as any).phase !== 'running') break
}
console.log('entries:', timeline.length)
console.log(timeline.slice(-25).join('\n'))
