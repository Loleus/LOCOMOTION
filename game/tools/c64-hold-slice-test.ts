import assert from 'node:assert/strict'
import {Engine} from '../src/game/engine/Engine'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
function setup(hold:number,traffic:boolean){
 const e=new Engine(1,0,ev,()=>.8,{ghost:true,infiniteTime:true});e.sourceTrafficEnabled=traffic;e.spawnTimer=1e6;e.traffic!.spawner.timer=127;e.setPhase('running')
 assert.ok(e.spawnRobot());const r=e.robots[0];r.holdT=hold;r.speed=.1;return e
}
for(const traffic of [false,true])for(const hold of [.205,.213,.237]){
 const a=setup(hold,traffic),b=setup(hold,traffic)
 for(let i=0;i<60;i++)a.step(1/60)
 for(let i=0;i<50;i++)b.step(.02)
 const x=a.robots[0],y=b.robots[0]
 assert.equal(x.from,y.from);assert.equal(x.to,y.to)
 assert.ok(Math.abs(x.t-y.t)<1e-9,`hold ${hold}, traffic=${traffic}: ${x.t} vs ${y.t}`)
 assert.ok(Math.abs(x.t-(.02+(1-hold)*.1))<1e-9)
}
// Pausing during the hold cannot consume it or start movement.
const e=setup(.205,true);e.step(.1);const r=e.robots[0],t=r.t,hold=r.holdT
e.setPhase('paused');e.step(5);assert.equal(r.t,t);assert.equal(r.holdT,hold)
e.setPhase('running');e.step(.11);assert.ok(r.t>t)
console.log('Continuous departure preserves fractional hold remainder at 50/60 Hz and through pause; campaign and fallback')
