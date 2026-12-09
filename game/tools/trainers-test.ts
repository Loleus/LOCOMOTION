import assert from 'node:assert/strict'
import { Engine } from '../src/game/engine'
import { effectiveTrainers } from '../src/game/trainers'
import { loadSaveChecked, persist, loadSave, submitScore } from '../src/game/storage'
const map = new Map<string,string>()
;(globalThis as any).localStorage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k:string,v:string) => map.set(k,v), removeItem: (k:string) => map.delete(k) }
let save = loadSave()
save.progress = {level: 24, score: 1234}; save.maxLevel = 108
save.scores = [{ name: 'TEST', score: 99, level: 10, date: 1 }]
persist(save)
map.delete('locobots-highscore-wipe-50h84') // existing save from before this release
const clean = loadSaveChecked()
assert.deepEqual(clean.scores, [])
assert.deepEqual(clean.progress, {level:24, score:1234})
assert.equal(clean.maxLevel,108)
submitScore(clean, 150, 24, 'NEW')
assert.equal(loadSaveChecked().scores[0].score, 150, 'wipe only happens once')
const settings = { ...clean.settings, trainerTime: true, trainerNoCollisions: true }
assert.deepEqual(effectiveTrainers(settings, true), {infiniteTime:true, collisionsEnabled:false})
assert.deepEqual(effectiveTrainers(settings, true, false, false), {infiniteTime:false, collisionsEnabled:true})
assert.deepEqual(effectiveTrainers(settings, false, false, false), {infiniteTime:true, collisionsEnabled:false})
for (const scoring of [true, false]) {
 const events = {onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {}}
 const engine = new Engine(1, 0, events, () => 0.5, {scoring, infiniteTime:true, collisionsEnabled:false})
 engine.setPhase('running')
 const start = engine.timeLeft
 engine.step(1/60)
 assert.equal(engine.timeLeft,start, 'infinite time freezes clock')
 engine.setTrainers(false,false)
 assert.ok(engine.spawnRobot())
 const held=engine.robots[0];held.holdT=1000
 for(let i=0;i<120;i++)engine.step(1/60)
 assert.ok(engine.timeLeft < start, 'clock resumes live with an active train')
 const a = engine.robots[0]
 a.spawnGrace = 0; a.holdT = 0; a.t = 0.2; a.speed = 0
 const b = {...a, id:a.id + 1, t:0.3}
 engine.robots.push(b)
 engine.step(1/60)
 assert.equal(engine.crashes,0, 'collisions disabled')
 assert.equal(engine.robots.length,2)
 engine.setTrainers(false,true)
 engine.step(1/60)
 assert.equal(engine.crashes,1, 'collisions resume live')
 assert.equal(engine.robots.length,0)
}
console.log('Highscore one-time wipe, trainer policies, live timer and collision toggles verified in scored/practice runs')
