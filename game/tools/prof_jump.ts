import { Engine } from '../src/game/engine'

// reproduce the App loop exactly and detect render-position discontinuities
const e = new Engine(2, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const TICK = 1000 / 60 // ms — TICK_RATE=60
let acc = 0
let now = 0
const prevRender = new Map<number, { x: number; y: number }>()
let jumps = 0
let maxJump = 0
for (let f = 0; f < 36000; f++) { // 10 min at 60fps
  now += 16.667 + (Math.random() < 0.02 ? 45 : 0) // occasional 45ms GC hitch
  let dt = (now - (now - 16.667)) / 1000
  acc += dt
  let alpha = 0
  let n = 0
  while (acc >= TICK / 1000) {
    acc -= TICK / 1000
    e.step(TICK / 1000)
    n++
    if (n > 5) { acc = 0 } // runaway guard like a real loop would need
  }
  alpha = acc / (TICK / 1000)
  // compute rendered positions exactly like renderFrame
  for (const r of e.robots) {
    if (r.dead) continue
    const ax = r.rpX, ay = r.rpY
    const bx = r.from.px + (r.to.px - r.from.px) * r.t
    const by = r.from.py + (r.to.py - r.from.py) * r.t
    let x: number, y: number
    if (r.bendN === 0) { x = ax + (bx - ax) * alpha; y = ay + (by - ay) * alpha }
    else {
      // walk segments like the renderer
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
    const pv = prevRender.get(r.id)
    if (pv && pv.x === pv.x) {
      const j = Math.hypot(x - pv.x, y - pv.y)
      const maxOk = (e as any).params.speed * 24 * 0.75 + 4 // generous: px per 16.7ms frame
      if (j > maxOk && j < 60) { // 60+: teleport across board (crash/despawn) — exclude
        jumps++
        maxJump = Math.max(maxJump, j)
        if (jumps < 8) console.log(`jump ${j.toFixed(1)}px at frame ${f}, robot ${r.id} t=${r.t.toFixed(2)} bendN=${r.bendN} alpha=${alpha.toFixed(2)} steps=${n}`)
      }
    }
    prevRender.set(r.id, { x, y })
  }
  // drop dead robots from the map
  for (const id of [...prevRender.keys()]) {
    const r = e.robots.find(q => q.id === id)
    if (!r || r.dead) prevRender.delete(id)
  }
  if ((f & 1023) === 0) {
    // random junction toggle like a player
    const jl = (e as any).level.junctions
    const v = jl[Math.floor(Math.random() * jl.length)].vertex
    e.toggleAt(v.px, v.py)
  }
}
console.log(`jumps: ${jumps}, max: ${maxJump.toFixed(1)}px`)
