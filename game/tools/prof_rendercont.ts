// 50eh: RENDER-SPACE CONTINUITY DETECTOR — replicates renderFrame's exact
// robot position math (bend walk + station pull + alpha) and measures the
// per-frame drawn-position delta. The sim-space snap detector cannot see
// render-only seams; this one can. Cadences: 60Hz, 144Hz, 165Hz, irregular.
import { Engine, TICK_MS } from '../src/game/engine'
import { paramsForLevel } from '../src/game/engine'
import { levelMeta } from '../src/game/level'
function lcg(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
const TICK = TICK_MS / 1000
const CELL = 24

function detect(levelIdx1: number, cadenceMs: (i: number) => number, frames: number, label: string) {
  const e = new Engine(levelIdx1, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, lcg(31), {})
  e.setPhase('running')
  const lvl = (e as any).level
  // replicate station-pull data (deg-1 stations + entrance axis)
  const pulls = lvl.stations.filter((st: any) => st.vertex.edges.length === 1).map((st: any) => {
    const e0 = st.vertex.edges[0]
    const o = e0.a === st.vertex ? e0.b : e0.a
    const ex = o.px - st.px, ey = o.py - st.py
    const l = Math.hypot(ex, ey) || 1
    return { px: st.px, py: st.py, ux: ex / l, uy: ey / l }
  })
  const drawn = new Map<number, { x: number; y: number }>()
  let acc = 0
  let worst = 0
  let worstAt = ''
  let sum = 0
  let n = 0
  for (let f = 0; f < frames; f++) {
    const dt = cadenceMs(f) / 1000
    acc += dt
    let tickN = 0
    while (acc >= TICK && tickN < 4) { acc -= TICK; e.step(TICK); tickN++ }
    if (acc > TICK) acc = TICK * 0.999
    const alpha = acc / TICK
    for (const r of e.robots) {
      if (r.dead) continue
      // === exact copy of render.ts robot position math ===
      const ax = r.rpX, ay = r.rpY
      const bx = r.from.px + (r.to.px - r.from.px) * r.t
      const by = r.from.py + (r.to.py - r.from.py) * r.t
      let x: number, y: number
      if (r.bendN === 0) {
        x = ax + (bx - ax) * alpha
        y = ay + (by - ay) * alpha
      } else {
        const c1x = r.b1x, c1y = r.b1y
        const l1 = Math.hypot(c1x - ax, c1y - ay)
        const e2x = r.bendN === 2 ? r.b2x : bx
        const e2y = r.bendN === 2 ? r.b2y : by
        const l2 = Math.hypot(e2x - c1x, e2y - c1y)
        let l3 = 0
        if (r.bendN === 2) l3 = Math.hypot(bx - r.b2x, by - r.b2y)
        let d = alpha * (l1 + l2 + l3)
        let pxs = ax, pys = ay, qxs = c1x, qys = c1y, seg = l1
        if (d > seg) {
          d -= seg; pxs = c1x; pys = c1y; qxs = e2x; qys = e2y; seg = l2
          if (d > seg) { d -= seg; pxs = e2x; pys = e2y; qxs = bx; qys = by; seg = l3 }
        }
        const ff = seg > 0 ? Math.min(1, d / seg) : 1
        x = pxs + (qxs - pxs) * ff
        y = pys + (qys - pys) * ff
      }
      for (const st of pulls) {
        const dd = (x - st.px) * st.ux + (y - st.py) * st.uy
        const perp = Math.abs((x - st.px) * -st.uy + (y - st.py) * st.ux)
        if (dd > -2 && dd < 4.2 && perp < 2) {
          const pull = 4 * Math.max(0, 1 - Math.max(dd, 0) / 4)
          x += st.ux * pull
          y += st.uy * pull
          break
        }
      }
      const prev = drawn.get(r.id)
      if (prev) {
        const delta = Math.hypot(x - prev.x, y - prev.y)
        sum += delta; n++
        // a robot may move at most (4 ticks + alpha) * speed * CELL per frame
        const cap = (tickN + 1) * r.speed * TICK * CELL * 1.05
        if (delta > cap && delta > worst) { worst = delta; worstAt = `f=${f} delta=${delta.toFixed(2)}px cap=${cap.toFixed(2)} ticks=${tickN} bendN=${r.bendN}` }
      }
      drawn.set(r.id, { x, y })
    }
    const alive = new Set(e.robots.map((r: any) => r.id))
    for (const k of [...drawn.keys()]) if (!alive.has(k)) drawn.delete(k)
  }
  console.log(`${label}: worst illegal frame delta = ${worst.toFixed(2)}px ${worstAt ? `(${worstAt})` : ''} | avg/frame ${n ? (sum / n).toFixed(3) : '?'}px`)
}

const steady = (ms: number) => () => ms
const irregular = (i: number) => (i % 3 === 0 ? 25 : i % 3 === 1 ? 8.3 : 16.6) // Firefox-style jitter
const bursty = (i: number) => (i % 4 === 3 ? 33.4 : 8.3) // 3 fast + 1 slow

for (const lvl of [1, 17, 46]) {
  console.log(`--- level #${lvl} ---`)
  detect(lvl, steady(16.667), 60 * 120, '60Hz steady 2min')
  detect(lvl, steady(6.944), 144 * 60, '144Hz steady 1min')
  detect(lvl, steady(6.06), 165 * 60, '165Hz steady 1min')
  detect(lvl, irregular, 60 * 120, 'irregular 25/8/16ms')
  detect(lvl, bursty, 60 * 120, 'bursty 3x8+33ms')
}
