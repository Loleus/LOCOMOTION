// burst-render test: render step length distribution
import { Engine } from '../src/game/engine'
const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const TICK = 1 / 60
let acc = 0
let now = 0
let TRACK_ID = -1
const stepLens: number[] = []
let lastR = null as null | { x: number; y: number }
for (let f = 0; f < 7200; f++) { // 2 min
  now += 16.667
  let dt = 0.0167 + (Math.random() * 6 - 3) / 1000
  if (Math.random() < 0.05) dt = 0.033 // 30fps hitch every ~2s (GC/iframe)
  acc += Math.min(dt, 0.25)
  let steps = 0
  while (acc >= TICK && steps < 15) { acc -= TICK; e.step(TICK); steps++ }
  const alpha = acc / TICK
  const r = e.robots.find(q => !q.dead && q.id === TRACK_ID)
      ?? e.robots.find(q => !q.dead && (q.holdT ?? 0) <= 0 && q.state !== 'blocked' && !q.justSpawned)
  if (r && TRACK_ID < 0) TRACK_ID = r.id
  if (r) {
    const ax = r.rpX, ay = r.rpY
    const bx = r.from.px + (r.to.px - r.from.px) * r.t
    const by = r.from.py + (r.to.py - r.from.py) * r.t
    let x: number, y: number
    if (r.bendN === 0) { x = ax + (bx - ax) * alpha; y = ay + (by - ay) * alpha }
    else { x = bx; y = by }
    if (lastR) {
      const d = Math.hypot(x - lastR.x, y - lastR.y)
      stepLens.push(d)
    }
    lastR = { x, y }
  }
}
stepLens.sort((a, b) => a - b)
const med = stepLens[Math.floor(stepLens.length / 2)]
const p95 = stepLens[Math.floor(stepLens.length * 0.95)]
const zeros = stepLens.filter(d => d < 0.02).length
console.log('render step px: median', med.toFixed(2), '| p95', p95.toFixed(2), '| near-zero (visible stops):', zeros, '/', stepLens.length)
console.log('-> burst frames run', (p95 / Math.max(med, 0.01)).toFixed(1), 'x median speed')
