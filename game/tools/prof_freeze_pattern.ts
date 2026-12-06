// 'blocked-heading-to-junction': 43022 ticks = robots STANDING because a
// junction ahead is closed. How LONG does each block last? If ~1s and each
// robot at a DIFFERENT time => exactly the user's report! The player leaves
// junctions closed; robots queue and wait. Measure block durations.
import { Engine } from '../src/game/engine'
const e = new Engine(6, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, Math.random)
e.setPhase('running')
const blockRun = new Map<number, number>()
const durations: number[] = []
let blockedTicks = 0, blockedRobots = 0
for (let tick = 0; tick < 60000; tick++) {
  e.step(1 / 60)
  if ((e as any).phase !== 'running') break
  const seen = new Set<number>()
  for (const r of e.robots) {
    if (r.dead) continue
    seen.add(r.id)
    if (r.state === 'blocked') {
      blockedTicks++
      blockedRobots++
      const n = (blockRun.get(r.id) ?? 0) + 1
      blockRun.set(r.id, n)
    } else {
      const n = blockRun.get(r.id)
      if (n) {
        durations.push(n)
        blockRun.delete(r.id)
      }
    }
  }
  for (const id of [...blockRun.keys()]) if (!seen.has(id)) { const n = blockRun.get(id)!; if (n) durations.push(n); blockRun.delete(id) }
  // NO TOGGLES: pure idle play — do robots stall on their own?
}
for (const [id, n] of blockRun) durations.push(n)
durations.sort((a, b) => b - a)
const med = durations[Math.floor(durations.length / 2)] ?? 0
const over1s = durations.filter(d => d >= 60).length
console.log('blocked ticks total:', blockedTicks, '| block events:', durations.length, '| median:', med, 'ticks =', (med * 16.7).toFixed(0), 'ms | >1s blocks:', over1s, '| longest:', durations[0], 'ticks =', (durations[0] * 16.7 / 1000).toFixed(1), 's')
console.log('time blocked per play-minute:', (durations.reduce((a, b) => a + b, 0) / 60 / ((e as any).time / 60)).toFixed(1), 'robot-seconds')
