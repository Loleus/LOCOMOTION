import { Engine } from '../src/game/engine/Engine'
import { music } from '../src/game/audio'

const originalSetTrainCount = music.setTrainCount.bind(music)
const received: number[] = []
music.setTrainCount = (count: number) => { received.push(count) }
try {
  const noop = () => {}
  const engine = new Engine(1, 0, {
    onDeliver: noop,
    onCrash: noop,
    onLevelClear: noop,
    onGameOver: noop,
    onTick: noop,
  }, () => 0.5, { ghost: true, infiniteTime: true })
  engine.sourceTrafficEnabled = false
  engine.setPhase('running')
  for (let frame = 0; frame < 120; frame++) engine.step(1 / 60)
  if (received.length !== 1 || received[0] !== 0) {
    throw new Error(`Unchanged train occupancy should notify SID once, got ${JSON.stringify(received)}`)
  }
  engine.robots.push({ dead: false } as never)
  engine.setPhase('paused')
  engine.setPhase('running')
  if (received.join(',') !== '0,1') {
    throw new Error(`A changed active-train count should sync once, got ${JSON.stringify(received)}`)
  }
  engine.setPhase('paused')
  if (received.join(',') !== '0,1,0') {
    throw new Error(`A changed phase/count should reach SID exactly once, got ${JSON.stringify(received)}`)
  }
  console.log('SID train-count sync skips unchanged per-frame updates and sends changed occupancy.')
} finally {
  music.setTrainCount = originalSetTrainCount
}
