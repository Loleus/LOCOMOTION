import { buildLevel, LEVEL_COUNT } from '../src/game/level'
import { Engine } from '../src/game/engine'

for (let i = 1; i <= LEVEL_COUNT; i++) {
  const g = buildLevel(i - 1)
  const degs = g.stations.map((s) => s.vertex.deg)
  const dists = g.stations.map((s) => Math.hypot(s.vertex.px - s.px, s.vertex.py - s.py).toFixed(1))
  console.log(`L${i}: station degs=[${degs}] snapDist=[${dists}]`)
}

// trace one fast robot on level 1
const g = buildLevel(0)
const e = new Engine(1, 0, { onDeliver() {}, onCrash() {}, onLevelClear() {}, onGameOver() {}, onTick() {} })
e.setPhase('running')
e.spawnRobot()
const r = e.robots[0]!
r.speed = 8
r.dest = r.home === 0 ? 1 : 0
console.log(`robot: home=${r.home} dest=${r.dest} from=(${r.from.x},${r.from.y}) to=(${r.to.x},${r.to.y})`)
let lastLog = ''
for (let t = 0; t < 60 * 20; t++) {
  e.step(1 / 60)
  const sig = `${r.from.x},${r.from.y}->${r.to.x},${r.to.y} t=${r.t.toFixed(2)} st=${r.state} dead=${r.dead}`
  if (sig !== lastLog && t % 6 === 0) {
    console.log(`t=${(t / 60).toFixed(1)}s ${sig}`)
    lastLog = sig
  }
  if (r.dead) { console.log('robot dead at', t / 60); break }
  if (e.delivered > 0) { console.log('DELIVERED at', t / 60); break }
}
