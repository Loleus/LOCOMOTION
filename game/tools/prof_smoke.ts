// SMOKE: boot all 108 levels (real mode, default path) + step 300 ticks,
// then A1 real-mode completion sanity (ghost patch must not touch defaults).
import { Engine } from '../src/game/engine'
function lcg(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
let bad = 0
for (let idx = 1; idx <= 108; idx++) {
  const e = new Engine(idx, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, lcg(idx), {})
  e.setPhase('running')
  for (let t = 0; t < 300; t++) e.step(1 / 60)
  if ((e as any).time < 4.9) { bad++; console.log('BAD', idx) }
}
console.log('smoke boot 108/108:', bad === 0 ? 'OK' : `${bad} FAILED`)
// A1 real-mode full run: must clear 5/5
{
  const e = new Engine(1, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, lcg(999), {})
  e.setPhase('running')
  for (let t = 0; t < 60 * 130 && (e as any).phase === 'running'; t++) e.step(1 / 60)
  console.log('A1 real-mode: delivered', e.delivered, '/5 phase', (e as any).phase)
}
