// 50ee verification: the frame-locked recovery policy — replicate the App
// rAF loop math against the real engine and measure the WORST per-frame
// robot displacement (what the eye sees) across stall scenarios.
import { Engine, TICK_MS } from '../src/game/engine'
function lcg(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
const TICK = TICK_MS / 1000
function runSim(name: string, dts: number[]) {
  const e = new Engine(17, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, lcg(42), {})
  e.setPhase('running')
  let acc = 0
  let lastPos = new Map<number, { x: number; y: number }>()
  let worstJump = 0
  let worstFrameTicks = 0
  for (const dt of dts) {
    acc += dt
    let tickN = 0
    while (acc >= TICK && tickN < 4) { acc -= TICK; e.step(TICK); tickN++ }
    if (acc > TICK) acc = TICK * 0.999
    worstFrameTicks = Math.max(worstFrameTicks, tickN)
    const alpha = acc / TICK
    // displacement each robot THIS frame (render interpolation included)
    for (const r of e.robots) {
      const from = r.from
      const to = r.to
      const tt = Math.min(1, Math.max(0, r.t + alpha * r.speed * TICK))
      const x = from.px + (to.px - from.px) * tt
      const y = from.py + (to.py - from.py) * tt
      const prev = lastPos.get(r.id)
      if (prev) worstJump = Math.max(worstJump, Math.hypot(x - prev.x, y - prev.y))
      lastPos.set(r.id, { x, y })
    }
    // purge dead ids
    const alive = new Set(e.robots.map((r: any) => r.id))
    for (const k of [...lastPos.keys()]) if (!alive.has(k)) lastPos.delete(k)
  }
  console.log(`${name}: worst frame ticks=${worstFrameTicks}, worst per-frame robot jump=${worstJump.toFixed(1)}px (old policy would be ~216px on a stall)`)
}
// 1) smooth 60 FPS: 4 min
{ const d: number[] = []; for (let i = 0; i < 60 * 240; i++) d.push(1 / 60); runSim('smooth 60FPS 4min', d) }
// 2) a 2s stall mid-game (GC/tab-switch), then smooth
{ const d: number[] = []; for (let i = 0; i < 60 * 120; i++) d.push(1 / 60); d.push(2.0); for (let i = 0; i < 60 * 60; i++) d.push(1 / 60); runSim('2s stall at 2min', d) }
// 3) battery throttling: 5 FPS after 3 min (the user's scenario)
{ const d: number[] = []; for (let i = 0; i < 60 * 180; i++) d.push(1 / 60); for (let i = 0; i < 5 * 120; i++) d.push(0.2); runSim('throttle to 5FPS at 3min', d) }
// 4) repeated 300ms GC pauses every 5s for 2 min
{ const d: number[] = []; for (let i = 0; i < 240; i++) { d.push(0.3); for (let k = 0; k < 285; k++) d.push(1 / 60) } runSim('300ms GC every 5s x240', d) }
