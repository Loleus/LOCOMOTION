// REAL reproduction with the App loop EXACTLY (no artificial pauses): the
// only confounder left is the engine's own stepping pattern. Track a robot's
// rendered position across 60s and log every >=50ms visible stall.
import { Engine } from '../src/game/engine'
const e = new Engine(5, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const TICK = 1 / 60
let acc = 0
let now = 0
let lastT = 0
const TWO_LOOPS = process.env.TWO_LOOPS === '1'
const renderX: number[] = []
for (let f = 0; f < 3600; f++) { // 60s
  now += 16.667
  // realistic frame jitter: 16.7ms ± 3ms, occasional 35ms
  let dt = 0.0167 + (Math.random() * 6 - 3) / 1000
  if (Math.random() < 0.02) dt = 0.035
  // STRICTMODE: TWO rAF loops driving ONE engine (React 18 dev mounts the
  // effect twice) — the engine steps twice as often, each loop's `last`
  // timestamp fights the other's, alpha collapses to 0 every other frame
  // = periodic periodic position FREEZE with robot-dependent phase!
  if (TWO_LOOPS) { acc += dt; while (acc >= TICK) { acc -= TICK; e.step(TICK) } }
  if (!TWO_LOOPS) acc += Math.min(dt, 0.25)
  let steps = 0
  while (acc >= TICK && steps < 15) { acc -= TICK; e.step(TICK); steps++ }
  const alpha = acc / TICK
  // track the first robot that is ACTUALLY MOVING (past hold, off-vertex):
  // spawn-hold/blocked standing is not a stall
  const r = e.robots.find(q => !q.dead && (q.holdT ?? 0) <= 0 && q.state !== 'blocked' && Math.hypot(q.from.px + (q.to.px - q.from.px) * q.t - q.from.px, q.from.py + (q.to.py - q.from.py) * q.t - q.from.py) > 3)
  if (r) {
    const ax = r.rpX, ay = r.rpY
    const bx = r.from.px + (r.to.px - r.from.px) * r.t
    const by = r.from.py + (r.to.py - r.from.py) * r.t
    let x: number, y: number
    if (r.bendN === 0) { x = ax + (bx - ax) * alpha; y = ay + (by - ay) * alpha }
    else {
      const c1x = r.b1x, c1y = r.b1y
      const e2x = r.bendN === 2 ? r.b2x : bx, e2y = r.bendN === 2 ? r.b2y : by
      const l1 = Math.hypot(c1x - ax, c1y - ay)
      const l2 = Math.hypot(e2x - c1x, e2y - c1y)
      const l3 = r.bendN === 2 ? Math.hypot(bx - r.b2x, by - r.b2y) : 0
      let d = alpha * (l1 + l2 + l3)
      let pxs = ax, pys = ay, qxs = c1x, qys = c1y, seg = l1
      if (d > seg) { d -= seg; pxs = c1x; pys = c1y; qxs = e2x; qys = e2y; seg = l2
        if (d > seg) { d -= seg; pxs = e2x; pys = e2y; qxs = bx; qys = by; seg = l3 } }
      const ff = seg > 0 ? Math.min(1, d / seg) : 1
      x = pxs + (qxs - pxs) * ff
      y = pys + (qys - pys) * ff
    }
    renderX.push(Math.hypot(x, y))
  }
  if (now - lastT > 900) { lastT = now; const js = (e as any).level.junctions; const v = js[Math.floor(Math.random() * js.length)].vertex; e.toggleAt(v.px, v.py) }
}
let stallRun = 0, maxRun = 0, runs: string[] = []
for (let i = 1; i < renderX.length; i++) {
  if (Math.abs(renderX[i] - renderX[i - 1]) < 0.02) {
    stallRun++
    if (stallRun >= 3 && !runs.includes(`f${i}`)) runs.push(`f${i}`)
    if (stallRun > maxRun) maxRun = stallRun
  } else stallRun = 0
}
console.log('visible stalls (>=3 frames):', runs.length, '| longest:', maxRun, 'frames =', (maxRun * 16.7).toFixed(0), 'ms')
console.log('at frames:', runs.slice(0, 10).join(','))
