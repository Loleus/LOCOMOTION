import { Engine } from '../src/game/engine'

function lcg(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff
    return s / 0x7fffffff
  }
}

const failures: string[] = []
const tight: string[] = []
for (let idx = 1; idx <= 108; idx++) {
  const e = new Engine(idx, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }, lcg(1000 + idx), { ghost: true })
  e.setPhase('running')
  const budget = (e as any).params.time as number
  let lastDel = 0
  for (let tick = 0; tick < 60 * (budget + 5); tick++) {
    if ((e as any).phase !== 'running') break
    e.step(1 / 60)
    if (e.delivered > lastDel) lastDel = e.delivered
  }
  const cleared = (e as any).phase === 'levelclear' || e.delivered >= (e as any).params.orders
  const tag = `${(e as any).level.name} (#${idx})`
  if (!cleared) failures.push(`${tag}: ${e.delivered}/${(e as any).params.orders} in ${budget}s (ghost ceiling)`)
  else if ((e as any).time > budget * 0.85) tight.push(`${tag}: cleared at ${((e as any).time).toFixed(0)}s / ${budget}s (${Math.round(100 * ((e as any).time / budget))}%)`)
}
console.log('FAILURES (impossible even with ghost robots, BFS-optimal routing):')
console.log(failures.length ? failures.join('\n') : '  none')
console.log('TIGHT (>85% budget used):')
console.log(tight.length ? tight.join('\n') : '  none')
