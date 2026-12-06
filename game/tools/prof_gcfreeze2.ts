// Same GC-pause test but rendering positions through the ACTUAL render path
// (rpX/rpY + alpha) — measures what the EYE sees, not the sim
import { Engine } from '../src/game/engine'
const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const TICK = 1 / 60
let now = 0
let acc = 0
const pos: number[] = []
let lastT = 0
for (let f = 0; f < 1800; f++) { // 30s at 60fps
  now += 16.667
  if (Math.abs(now - 10000) < 8 || Math.abs(now - 15000) < 8 || Math.abs(now - 20000) < 8) {
    const b = Date.now()
    while (Date.now() - b < 120) {} // GC pause 120ms
  }
  const dt = Math.min(0.25, 16.667 / 1000)
  acc += dt
  let steps = 0
  while (acc >= TICK && steps < 15) {
    acc -= TICK
    e.step(TICK)
    steps++
  }
  const alpha = acc / TICK
  const r = e.robots.find(q => !q.dead)
  if (r) {
    // polyline walk exactly as the renderer does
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
    pos.push(Math.hypot(x, y))
  }
  if (now - lastT > 1000) { lastT = now; const js = (e as any).level.junctions; const v = js[Math.floor(Math.random() * js.length)].vertex; e.toggleAt(v.px, v.py) }
}
let stalls = 0
let stallRun = 0, maxRun = 0, maxRunAt = 0
for (let i = 1; i < pos.length; i++) {
  if (Math.abs(pos[i] - pos[i - 1]) < 0.02) { stalls++; stallRun++; if (stallRun > maxRun) { maxRun = stallRun; maxRunAt = i } } else stallRun = 0
}
console.log('render-path stall frames:', stalls, '/', pos.length, '| longest run:', maxRun, 'frames =', (maxRun * 16.7).toFixed(0), 'ms at frame', maxRunAt, '≈ second', (maxRunAt / 60).toFixed(1))
// per-pause breakdown: frames 580-640 = after pause@10s, etc
for (const [name, lo, hi] of [['pause@10s', 590, 660], ['pause@15s', 890, 960], ['pause@20s', 1190, 1260]] as const) {
  let st = 0
  for (let i = lo; i < hi; i++) if (Math.abs(pos[i] - pos[i - 1]) < 0.02) st++
  console.log(name, 'window stalls:', st)
}
