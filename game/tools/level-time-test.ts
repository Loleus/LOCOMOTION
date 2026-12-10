import assert from 'node:assert/strict'
import data from '../src/data/levels.json'
import { LEVEL_COUNT, levelMeta, registerCustomLevel, type RawLevel } from '../src/game/level'
import { Engine } from '../src/game/engine/Engine'
import { paramsForLevel } from '../src/game/engine/types'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
assert.equal(LEVEL_COUNT,108)
assert.deepEqual(data.levels.slice(0,9).map(l=>l.time),[145,270,270,250,220,240,335,290,320])
for(let i=1;i<=LEVEL_COUNT;i++) {
 const time=data.levels[i-1].time
 assert.equal(levelMeta(i).time,time);assert.equal(paramsForLevel(i).time,time)
 assert.equal(new Engine(i,0,ev).timeLeft,time)
}
const custom={name:'U:time-test',W:2,H:2,tiles:[],edges:[],junctions:[],crossings:[],deadends:[],stations:[]} as RawLevel
assert.equal(levelMeta(registerCustomLevel(custom)).time,150)
function make(n:number,level=1) {
 const e=new Engine(level,0,ev,()=>.8,{ghost:true});e.setPhase('running');e.sourceTrafficEnabled=false;e.spawnTimer=1e6
 for(let i=0;i<n;i++) {assert.ok(e.spawnRobot());const r=e.robots[e.robots.length-1];r.holdT=1e6;r.speed=0}
 return e
}
function step(e:Engine,seconds:number){for(let i=0;i<seconds*60;i++)e.step(1/60)}
for(const [n,seconds,loss] of [[0,10,0],[1,2,1],[2,2,2],[3,2,2],[4,2,3]] as const) {
 const e=make(n),start=e.timeLeft;step(e,seconds)
 assert.equal(e.timeLeft,start-loss,`${n} active trains for ${seconds}s`)
}
// N=3 resets at 17 original ticks; discarded remainder means 2 units in 50 ticks.
const e=make(3),start=e.timeLeft;step(e,0.68);assert.equal(e.timeLeft,start-1)
step(e,0.68);assert.equal(e.timeLeft,start-2)
// Station hold is active, empty track and dead robots do not count.
const held=make(1);step(held,2);assert.equal(held.timeLeft,144);assert.equal(held.robots[0].hasDeparted,false)
held.robots[0].dead=true;step(held,4);assert.equal(held.timeLeft,144)
// A4 divider=3, 50/3 ticks/s, unlike A1 divider=2.
const slow=make(1,4);step(slow,3);assert.equal(slow.timeLeft,249)
const trainer=make(2);step(trainer,0.5);trainer.setTrainers(true,true);step(trainer,5);assert.equal(trainer.timeLeft,145)
trainer.setTrainers(false,true);step(trainer,0.5);assert.equal(trainer.timeLeft,144)
const end=make(1);end.timeLeft=1;step(end,2);assert.equal(end.timeLeft,0);assert.equal(end.phase,'running','zero still allows play until next underflow');step(end,2);assert.equal(end.overCause,'time');assert.equal(end.phase,'resolving')
console.log('C64 initial budgets and active-train accumulator, per-level tick cadence, holds, deaths, trainer and timeout verified')
