import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {MAX_INITIAL_WARNING_FRAMES} from '../src/game/engine/c64Opening'
const out=spawnSync('python3',['../tools/c64_idle_scheduler_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={n:number,interval:number,divider:number,timer:number,destination:number,counters:number[],skipped:number,expected:{timer:number,destination:number,counters:number[],reserved:number,warnings:number[],rng:number[]}}
const rows=JSON.parse(out.stdout) as Row[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(const c of rows){
 let draws=0
 const e=new Engine(c.n===3?1:2,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRandomByte:()=>{draws++;return 42}});e.setPhase('running')
 const p=e.traffic!.spawner;p.timer=c.timer;p.destination=c.destination;p.counters.splice(0,c.n,...c.counters);p.warnings.fill(0)
 e.step(.001) // no PAL/logic boundary; only idle acceleration
 assert.deepEqual({timer:p.timer,destination:p.destination,counters:p.counters,reserved:0,warnings:p.warnings},
  {timer:c.expected.timer,destination:c.expected.destination,counters:c.expected.counters,reserved:c.expected.reserved,warnings:c.expected.warnings},JSON.stringify(c))
 assert.deepEqual(c.expected.rng,[37,0x68,37,27]);assert.equal(draws,0,'empty skipped attempts never draw randomness')
}
// After gameplay empties, next warning is bounded at normal speed with both
// normal clock and the infinite-time trainer. Exercise all 108 real levels.
for(let level=1;level<=108;level++)for(const infiniteTime of [false,true]){
 const e=new Engine(level,0,ev,()=>.5,{ghost:true,infiniteTime});e.setPhase('running')
 const p=e.traffic!.spawner;p.timer=Math.floor(p.interval/2);p.destination=(p.counters.length-1);p.counters.fill(200);p.warnings.fill(0)
 const t=e.timeLeft
 for(let frame=0;frame<MAX_INITIAL_WARNING_FRAMES;frame++)e.step(.02)
 assert.ok(e.pendingEntries.length||e.robots.length,`level ${level}, trainer=${infiniteTime}`)
 assert.equal(e.timeLeft,t,`idle clock must remain frozen: ${level}`)
}
// No acceleration while paused, a robot exists, an announcement is pending,
// a collision is reserved, or a just-delivered slot has yet to be released.
for(const reason of ['paused','robot','warning','crash','delivery','collision-rng'] as const){
 const e=new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true});e.setPhase('running')
 const p=e.traffic!.spawner;p.counters.fill(200);p.timer=3;p.destination=1
 const intern=e as unknown as {crashingSlots:{ticksLeft:number}[],trafficDeferredDeliveries:number,pendingCollisionRandomDraws:number}
 if(reason==='paused')e.setPhase('paused')
 if(reason==='robot')assert.ok(e.spawnRobot())
 if(reason==='warning')p.warnings[0]=42
 if(reason==='crash')intern.crashingSlots.push({ticksLeft:1})
 if(reason==='delivery')intern.trafficDeferredDeliveries=1
 if(reason==='collision-rng')intern.pendingCollisionRandomDraws=1
 const before=[...p.counters],dest=p.destination
 e.step(.001)
 assert.deepEqual(p.counters,before,reason);assert.equal(p.destination,dest,reason)
}
// Drive a real non-final delivery: hold the slot until the scheduler has
// sampled the delivery boundary, then accelerate the genuinely empty board.
{
 let draws=0
 const e=new Engine(1,0,ev,()=>.8,{ghost:true,infiniteTime:true,trafficRandomByte:()=>{draws++;return 128}});e.setPhase('running')
 const p=e.traffic!.spawner;p.timer=4;p.counters.fill(200);p.warnings.fill(0)
 assert.ok(e.spawnRobot());const r=e.robots[0],v=e.level.stations[r.dest].vertex,edge=v.edges[0]
 r.edge=edge;r.from=edge.a===v?edge.b:edge.a;r.to=v;r.t=.999;r.holdT=0
 e.step(.02);assert.equal(e.delivered,1);assert.equal(e.liveCount(),0)
 const before=p.counters.slice();e.step(.02)
 assert.deepEqual(p.counters,before,'do not bypass the delivery reservation boundary')
 e.step(.001);assert.notDeepEqual(p.counters,before,'empty board now skips only idle attempts')
 assert.equal(draws,0)
 for(let frame=0;frame<MAX_INITIAL_WARNING_FRAMES;frame++)e.step(.02)
 assert.ok(e.pendingEntries.length||e.robots.length,'new warning after actual delivery')
}
// Crash reservations must complete their original cleanup before idle skip.
{
 const e=new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true});e.setPhase('running')
 const p=e.traffic!.spawner;p.timer=4;p.counters.fill(200);p.warnings.fill(0)
 const intern=e as unknown as {crashingSlots:{ticksLeft:number}[]};intern.crashingSlots.push({ticksLeft:2})
 const before=p.counters.slice();e.step(.04);assert.deepEqual(p.counters,before)
 e.step(.04);assert.deepEqual(p.counters,before);assert.equal(intern.crashingSlots.length,0)
 e.step(.001);assert.notDeepEqual(p.counters,before,'idle compression begins after crash cleanup')
}
console.log(`${rows.length} controlled original idle scheduler cases match; all 108 levels warn within 100 PAL frames on empty board, including trainer; active/reserved/paused states excluded`)
