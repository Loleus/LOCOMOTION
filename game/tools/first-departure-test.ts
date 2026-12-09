import assert from 'node:assert/strict'
import { Engine } from '../src/game/engine/Engine'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const e=new Engine(1,0,ev,()=>.8); e.setPhase('running');e.spawnTimer=1000
const start=e.timeLeft
for(let i=0;i<300;i++) e.step(1/60)
assert.equal(e.timeLeft,start,'empty board does not start clock')
assert.ok(e.spawnRobot());const r=e.robots[0]
for(let i=0;i<170;i++) e.step(1/60)
assert.equal(e.timeLeft,start,'clock remains fixed during station hold')
assert.equal(r.hasDeparted,false,'robot has not yet moved')
while(!r.hasDeparted) e.step(1/60)
assert.equal(e.firstTrainDeparted,true)
assert.equal(e.timeLeft,start,'countdown starts after first movement tick')
e.step(1/60);assert.ok(e.timeLeft<start,'clock runs after departure')
// Blocking before any movement does not start the countdown either.
const blocked=new Engine(1,0,ev,()=>.8);blocked.setPhase('running');blocked.spawnTimer=1000;assert.ok(blocked.spawnRobot());const b=blocked.robots[0];b.holdT=0;b.state='blocked'
for(let i=0;i<120;i++)blocked.step(1/60)
assert.equal(blocked.timeLeft,blocked.params.time);assert.equal(b.hasDeparted,false)
console.log('Countdown and protection flash start only on actual first movement, not appearance, hold or blocked robot')
