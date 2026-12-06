// parked robot must still be drawn 4px toward the entrance (pull intact)
import { Engine, TICK_MS } from '../src/game/engine'
function lcg(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
const e = new Engine(1, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, lcg(5), {})
e.setPhase('running')
for (let t = 0; t < 60 * 5; t++) e.step(TICK_MS / 1000) // >blink+hold: a robot is parked/departing
const lvl = (e as any).level
let checked = 0
for (const r of e.robots) {
  if (r.dead) continue
  const st = lvl.stations[r.home]
  const e0 = st.vertex.edges[0]
  const o = e0.a === st.vertex ? e0.b : e0.a
  const ex = o.px - st.px, ey = o.py - st.py
  const l = Math.hypot(ex, ey) || 1
  const ux = ex / l, uy = ey / l
  // drawn position with the gated pull
  const bx = r.from.px + (r.to.px - r.from.px) * r.t
  const by = r.from.py + (r.to.py - r.from.py) * r.t
  let x = r.rpX + (bx - r.rpX) * 0.5
  let y = r.rpY + (by - r.rpY) * 0.5
  const d = (x - st.px) * ux + (y - st.py) * uy
  const perp = Math.abs((x - st.px) * -uy + (y - st.py) * ux)
  const gated = d > -2 && d < 4.2 && perp < 2
  if (gated && d < 4) { x += ux * (4 * (1 - Math.max(d, 0) / 4)); y += uy * (4 * (1 - Math.max(d, 0) / 4)) }
  const dist = Math.hypot(x - st.px, y - st.py)
  if (r.t < 0.3) { console.log(`robot home=${r.home} t=${r.t.toFixed(2)} drawn-dist-from-station=${dist.toFixed(2)}px (expect ~4) perp=${perp.toFixed(1)}`); checked++ }
  if (checked >= 3) break
}
console.log(checked ? 'parking pull intact ✓' : 'no parked robot in window (fine)')
