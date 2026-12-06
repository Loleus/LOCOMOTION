// THE PERIODIC PER-ROBOT STOP TEST: how often do robots arrive at a WRONG
// station (=> instant stop + full-edge reverse ~1.6s of crawling back)?
// 'each robot stops ~1s at a different moment' = this pattern!
import { Engine } from '../src/game/engine'
const e = new Engine(5, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
let reverses = 0, deliveries = 0, reverseTicks = 0
let lastT = 0
let prevDest: number[] = []
for (let tick = 0; tick < 60000; tick++) {
  const before = e.delivered
  const robotsBefore = e.robots.filter(q => !q.dead).length
  const st0 = e.robots.map(q => q.dest)
  e.step(1 / 60)
  if (e.delivered > before) deliveries++
  // a FULL reverse event = robot's edge flipped (from/to swap) while alive
  for (const r of e.robots) {
    if (r.dead) continue
    const pd = prevDest[r.id]
    if (pd !== undefined && r.from.stationIdx >= 0 && (r.holdT ?? 0) <= 0 && !r.justSpawned && r.t < 0.15) {
      reverses++
    }
    prevDest[r.id] = r.dest
    // time spent reversing = robot heading from a station vertex outward
    if (r.from.stationIdx >= 0 && !r.justSpawned && (r.holdT ?? 0) <= 0) reverseTicks++
  }
  if (tick % 1000 === 0) {
    const js = (e as any).level.junctions
    const v = js[Math.floor(Math.random() * js.length)].vertex
    e.toggleAt(v.px, v.py)
  }
  // keep orders flowing: level 5 ends after 'orders' deliveries (levelClear);
  // restart the sim if the level cleared
  if ((e as any).phase !== 'running') {
    console.log('LEVEL CLEARED at tick', tick, '— deliveries done')
    break
  }
}
console.log('full reverse events:', reverses, '| ticks crawling out of stations (reverse travel):', reverseTicks, '=', (reverseTicks / 60).toFixed(1), 's of reverse crawling per', ((e as any).time).toFixed(0), 's of play')
