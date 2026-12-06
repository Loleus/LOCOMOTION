// 50ed verification: UNFALL-ZAEHLER — crash counter decrement + game over at 0.
import { Engine } from '../src/game/engine'
function lcg(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
}
const evts = { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} }

// A) crashesLeft initialised from ORIGINAL data (A1=10, B8=6, K9=10, H2=4?)
{
  const params = [1, 17, 99].map((i) => {
    const e = new Engine(i, 0, evts, lcg(i), {})
    return `${(e as any).level.name}: crashes=${e.crashesLeft}`
  })
  console.log('init from data:', params.join(' | '))
}

// B) forced head-on crash at crashesLeft=1 -> gameover('crashes'), both dead
{
  const e = new Engine(1, 0, evts, lcg(7), {})
  e.setPhase('running')
  for (let t = 0; t < 60 * 6; t++) e.step(1 / 60) // let the first robot materialise (blink+hold ~3s)
  const before = e.crashesLeft
  e.crashesLeft = 1
  // find two vertices of some edge and fabricate a head-on pair on it
  const g = (e as any).level
  const ed = g.vertices.length ? null : null
  const edge = (e as any).level.stations && (e as any).level.graph ? null : null
  // use engine's own robots: take the first live robot, mirror it on its edge
  const r = e.robots.find((x: any) => !x.dead)
  if (!r) throw new Error('no live robot to clone')
  const clone: any = Object.create(Object.getPrototypeOf(r))
  Object.assign(clone, r)
  clone.id = 999
  clone.from = r.to
  clone.to = r.from
  clone.t = Math.max(0, r.t)
  clone.state = 'running'
  clone.spawnGrace = 0
  clone.holdT = 0
  clone.dead = false
  r.spawnGrace = 0
  r.holdT = 0
  e.robots.push(clone)
  let goFired = 0
  ;(e as any).events.onGameOver = () => { goFired++ }
  for (let t = 0; t < 120 && (e as any).phase === 'running'; t++) e.step(1 / 60)
  console.log(`forced head-on: crashesLeft ${before}->1->${e.crashesLeft} | phase=${(e as any).phase} | overCause=${e.overCause} | onGameOver fired=${goFired} | both dead=${r.dead && clone.dead}`)
}

// C) ghost mode never decrements (crash pass skipped)
{
  const e = new Engine(1, 0, evts, lcg(7), { ghost: true })
  e.setPhase('running')
  for (let t = 0; t < 60 * 60; t++) e.step(1 / 60)
  console.log(`ghost 60s: crashesLeft=${e.crashesLeft} (must stay 10)`)
}

// D) real-mode A1 random play: crashes happen and decrement; run may end by crashes OR time
{
  for (let seed = 0; seed < 4; seed++) {
    const e = new Engine(1, 0, evts, lcg(100 + seed), {})
    e.setPhase('running')
    for (let t = 0; t < 60 * 130 && (e as any).phase === 'running'; t++) e.step(1 / 60)
    console.log(`A1 seed${seed}: delivered=${e.delivered}/5 crashes=${e.crashes} left=${e.crashesLeft} cause=${e.overCause} phase=${(e as any).phase}`)
  }
}
