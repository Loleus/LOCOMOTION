import assert from 'node:assert/strict'
import data from '../src/data/levels.json'
import { LEVEL_COUNT, levelMeta, registerCustomLevel, type RawLevel } from '../src/game/level'
import { Engine } from '../src/game/engine/Engine'
import { CLOCK_CYCLES_PER_SIM_SECOND, paramsForLevel } from '../src/game/engine/types'

const events = { onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {} }
assert.equal(LEVEL_COUNT, 108)
assert.equal(levelMeta(1).time, 135)
assert.equal(levelMeta(2).time, 270)
for (let i = 1; i <= LEVEL_COUNT; i++) {
 const original = data.levels[i - 1].time
 const time = i === 1 ? 135 : i === 2 ? 270 : original
 assert.equal(levelMeta(i).time, time, `${i}: menu metadata`)
 assert.equal(paramsForLevel(i).time, time, `${i}: engine parameters`)
 const e = new Engine(i, 0, events)
 assert.equal(e.timeLeft, time, `${i}: starting clock`)
}
const custom = { name:'U:time-test', W:2,H:2,tiles:[],edges:[],junctions:[],crossings:[],deadends:[],stations:[] } as RawLevel
const id = registerCustomLevel(custom)
assert.equal(levelMeta(id).time, 150)
assert.equal(paramsForLevel(id).time, 150)
const e = new Engine(1,0,events,()=>0.1);e.firstTrainDeparted=true;e.setPhase('running');e.step(1)
assert.equal(CLOCK_CYCLES_PER_SIM_SECOND, 0.5)
assert.equal(e.timeLeft, 134.5, 'one normal simulation second consumes half a cycle')
e.setTrainers(true,true);e.step(1);assert.equal(e.timeLeft,134.5,'infinite clock still freezes')
console.log('A1 135, A2 270; all levels and custom boards use a half-cycle per simulated second')
