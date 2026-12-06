// B8 (#17) ghost ceiling: with infinite time, when does delivery #20 land?
// Plus ghost time-used/budget for the neighbours to see the campaign slack.
import { Engine } from '../src/game/engine'
function lcg(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
function ghostRun(idx: number, seedOff = 0) {
  const e = new Engine(idx, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, lcg(1000 + idx + seedOff), { ghost: true, infiniteTime: true })
  e.setPhase('running')
  const stamps: number[] = []
  let last = 0
  for (let tick = 0; tick < 60 * 900 && e.delivered < (e as any).params.orders; tick++) {
    e.step(1 / 60)
    if (e.delivered > last) { last = e.delivered; stamps.push((e as any).time) }
  }
  const budget = (e as any).params.time as number
  const t20 = stamps.length ? stamps[stamps.length - 1] : -1
  return `${(e as any).level.name} (#${idx}): orders ${(e as any).params.orders}, budget ${budget}s, ghost-ceiling ${t20.toFixed(0)}s, slack ${Math.round(100 * (1 - t20 / budget))}%`
}
for (let sd = 0; sd < 5; sd++) console.log('seed+' + sd, ghostRun(17, sd * 7))
console.log(ghostRun(17))  // B8 = B17 the user reports
console.log(ghostRun(16))  // B7
console.log(ghostRun(18))  // B9
console.log(ghostRun(11))  // B2
console.log(ghostRun(14))  // B5
console.log(ghostRun(1))   // A1
console.log(ghostRun(27))  // C3
