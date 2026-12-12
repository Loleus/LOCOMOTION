import assert from 'node:assert/strict'
import {Engine} from '../src/game/engine/Engine'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const e=new Engine(1,0,ev,()=>.8);e.setPhase('running');e.sourceTrafficEnabled=false;e.spawnTimer=1000
for(let i=0;i<300;i++)e.step(1/60)
assert.equal(e.timeLeft,145,'empty board does not consume time')
assert.ok(e.spawnRobot());const r=e.robots[0]
for(let i=0;i<120;i++)e.step(1/60)
assert.equal(r.hasDeparted,false)
assert.equal(e.timeLeft,144,'C64 clock counts materialised robot during station hold')
while(!r.hasDeparted)e.step(1/60)
console.log('C64 clock is idle on empty board and starts when a robot appears, before departure')
