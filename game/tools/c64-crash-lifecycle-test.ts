import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import type {Robot} from '../src/game/engine/types'
const oracle=spawnSync('python3',['../tools/c64_crash_budget_oracle.py'],{encoding:'utf8'})
assert.equal(oracle.status,0,oracle.stderr)
const cases=JSON.parse(oracle.stdout) as {budget:number;trace:{reserved:number;crashesLeft:number;result:number}[]}[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(const c of cases){
 const e=new Engine(1,0,ev,()=>.8,{infiniteTime:true,ghost:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running');e.crashesLeft=c.budget
 assert.ok(e.spawnRobot());const a=e.robots[0],b={...a,id:a.id+1};e.robots.push(b)
 const internal=e as unknown as {crash(a:Robot,b:Robot):void;crashingSlots:{ticksLeft:number}[]}
 internal.crash(a,b)
 assert.equal(e.liveCount(),0);assert.equal(e.crashesLeft,c.budget)
 for(let i=0;i<c.trace.length;i++){
  e.step(.04)
  const expected=c.trace[i]
  assert.equal(e.crashesLeft,expected.crashesLeft,`budget ${c.budget} tick ${i+1}`)
  assert.equal(internal.crashingSlots.length,expected.reserved,`reserved tick ${i+1}`)
  assert.equal(e.phase==='resolving',expected.result===1,`result tick ${i+1}`)
 }
}
const cap=new Engine(1,0,ev,()=>.8,{infiniteTime:true,ghost:true});cap.setPhase('running');cap.params.maxRobots=2
assert.ok(cap.spawnRobot());const first=cap.robots[0],second={...first,id:first.id+1};cap.robots.push(second)
const privateCap=cap as unknown as {crash(a:Robot,b:Robot):void;crashingSlots:{ticksLeft:number}[]}
privateCap.crash(first,second);cap.sourceTrafficEnabled=false;cap.spawnTimer=0
for(let i=0;i<31;i++){cap.step(.04);assert.equal(cap.pendingEntries.length,0,`crash slots still reserved tick ${i+1}`)}
cap.setPhase('paused');cap.step(1);assert.equal(privateCap.crashingSlots.length,2,'pause freezes crash cleanup')
cap.setPhase('running');cap.step(.04);assert.equal(privateCap.crashingSlots.length,0)
cap.step(.04);assert.equal(cap.pendingEntries.length,1,'capacity released after cleanup')
console.log('Collision cleanup matches original $7053 for 32 ticks, including per-robot budget and game-over')
