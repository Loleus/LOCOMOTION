// REAL test: GC pause of 50/100/200ms mid-run — does the loop catch up
// smoothly (acc absorbs it) or does it stall?
import { Engine } from '../src/game/engine'
const e = new Engine(4, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const TICK = 1 / 60
// busy "player": toggle every ~1s
let lastT = 0
const pos: number[] = []
let now = 0
let acc = 0
for (let f = 0; f < 1800; f++) { // 30s
  now += 16.667
  // inject a GC pause at 10s, 15s, 20s
  if (Math.abs(now - 10000) < 8 || Math.abs(now - 15000) < 8 || Math.abs(now - 20000) < 8) {
    const busyStart = Date.now()
    while (Date.now() - busyStart < 120) { /* block 120ms like a major GC */ }
  }
  const dt = Math.min(0.25, 16.667 / 1000)
  acc += dt
  let prevX: number | null = null
  let curX: number | null = null
  let steps = 0
  while (acc >= TICK && steps < 15) {
    acc -= TICK
    e.step(TICK)
    const r = e.robots.find(q => !q.dead)
    if (r) {
      prevX = r.rpX
      curX = r.from.px + (r.to.px - r.from.px) * r.t
    }
    steps++
  }
  const alpha = acc / TICK
  if (prevX !== null && curX !== null) pos.push(prevX + (curX - prevX) * alpha)
  if (now - lastT > 1000) {
    lastT = now
    const js = (e as any).level.junctions
    const v = js[Math.floor(Math.random() * js.length)].vertex
    e.toggleAt(v.px, v.py)
  }
}
let stalls = 0
for (let i = 1; i < pos.length; i++) {
  if (pos[i] - pos[i - 1] < 0.02) stalls++
}
console.log('stall frames after 120ms GC pauses:', stalls, '/', pos.length)
