import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
const out=spawnSync('python3',['../tools/c64_completion_priority_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
const rows=JSON.parse(out.stdout) as {crash:boolean,timeout:boolean,delivery:number,cleanup:number,result:number,time:number}[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(const row of rows){
 const e=new Engine(1,0,ev,()=>.8,{ghost:true});e.params.orders=1;e.setPhase('running')
 // Prevent any spontaneous scheduler event in this controlled comparison.
 e.traffic!.spawner.timer=127
 assert.ok(e.spawnRobot());const r=e.robots[0],station=e.level.stations[r.dest].vertex,edge=station.edges[0]
 r.edge=edge;r.from=edge.a===station?edge.b:edge.a;r.to=station;r.t=.999;r.holdT=0
 // One other active train, held far from collisions.
 const other={...r,id:r.id+1,t:0,holdT:1000};e.robots.push(other)
 e.crashesLeft=row.crash?1:2;e.timeLeft=row.timeout?0:1
 const inner=e as unknown as {clockCounter:number,crashingSlots:{ticksLeft:number}[]}
 inner.clockCounter=0;if(row.crash)inner.crashingSlots.push({ticksLeft:1})
 e.step(.02)
 assert.equal(e.delivered,1);assert.equal(e.phase,'running','completion waits for logic boundary')
 e.setPhase('paused');e.step(1);assert.equal(e.phase,'paused');e.setPhase('running')
 e.step(.02)
 assert.equal(e.phase,'resolving')
 assert.equal(e.timeLeft,row.time)
 if(row.result!==40) assert.equal(e.overCause,row.result===17?'time':'crashes',JSON.stringify(row))
 for(let i=0;i<80;i++)e.step(1/60)
 assert.equal(e.phase,row.result===40?'levelclear':'gameover',JSON.stringify(row))
}
console.log('Original last-delivery, cleanup and clock priority matches campaign engine, including pause before boundary')
