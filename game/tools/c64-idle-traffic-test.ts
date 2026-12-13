import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine, c64TurboMultiplier} from '../src/game/engine/Engine'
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
// Whenever gameplay leaves an empty board, the next warning is bounded at
// normal speed with both normal clock and infinite-time trainer. Test both the
// opening state and a later post-materialization empty state across all levels.
for(let level=1;level<=108;level++)for(const infiniteTime of [false,true])for(const spawnCount of [0,1]){
 const e=new Engine(level,0,ev,()=>.5,{ghost:true,infiniteTime});e.setPhase('running')
 const p=e.traffic!.spawner;p.timer=Math.floor(p.interval/2);p.destination=(p.counters.length-1);p.counters.fill(200);p.warnings.fill(0)
 ;(e as unknown as {sourceSpawnCount:number}).sourceSpawnCount=spawnCount
 const t=e.timeLeft
 for(let frame=0;frame<MAX_INITIAL_WARNING_FRAMES;frame++)e.step(.02)
 assert.ok(e.pendingEntries.length||e.robots.length,`level ${level}, trainer=${infiniteTime}, spawnCount=${spawnCount}`)
 assert.equal(e.timeLeft,t,`idle clock must remain frozen: ${level}`)
}
// No acceleration while paused, a robot exists, an announcement is pending,
// a collision is reserved, or a just-delivered slot has yet to be released.
for(const reason of ['paused','robot','warning','crash','delivery','collision-rng','reservation'] as const){
 const e=new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true});e.setPhase('running')
 const p=e.traffic!.spawner;p.counters.fill(200);p.timer=3;p.destination=1
 const intern=e as unknown as {crashingSlots:{ticksLeft:number}[],trafficDeferredDeliveries:number,pendingCollisionRandomDraws:number}
 if(reason==='paused')e.setPhase('paused')
 if(reason==='robot')assert.ok(e.spawnRobot())
 if(reason==='warning')p.warnings[0]=42
 if(reason==='crash')intern.crashingSlots.push({ticksLeft:1})
 if(reason==='delivery')intern.trafficDeferredDeliveries=1
 if(reason==='collision-rng')intern.pendingCollisionRandomDraws=1
 if(reason==='reservation')p.reserved=1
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
 e.step(.001);assert.deepEqual(p.counters,before,'stale source reservation is released at the next logic boundary')
 e.step(.04);assert.notDeepEqual(p.counters,before,'idle compression begins after crash/reservation cleanup')
}
// Reproduce the browser's fixed-step cadence at 60 rendered frames per second:
// held turbo must advance source traffic before release, and a release frame
// must not consume a hidden backlog (the render loop drops any excess).
for(const divider of [2,3,4,5]){
 const level=Array.from({length:108},(_,i)=>i+1).find(n=>Math.round(new Engine(n,0,ev,()=>.5,{ghost:true}).params.tick*100)===divider)!
 const e=new Engine(level,0,ev,()=>.5,{ghost:true,infiniteTime:true});e.setPhase('running')
 const p=e.traffic!.spawner;p.timer=Math.floor(p.interval/2);p.destination=p.counters.length-1;p.counters.fill(200);p.warnings.fill(0)
 ;(e as unknown as {sourceSpawnCount:number}).sourceSpawnCount=1
 const pace=c64TurboMultiplier(e.params.tick),tick=1/60
 let acc=0
 const frame=(multiplier:number)=>{
  acc+=tick*multiplier;let count=0
  while(acc>=tick&&count<8){acc-=tick;e.step(tick);count++}
  if(acc>tick)acc=tick*.999
  return count
 }
 for(let raf=0;raf<300;raf++)frame(pace)
 assert.ok(e.sourceMaterializationCount>1,`divider ${divider}: traffic should progress during held turbo`)
 const before=e.sourceMaterializationCount
 assert.equal(frame(1),1,`divider ${divider}: release must not catch up dropped turbo backlog`)
 assert.ok(e.sourceMaterializationCount>=before)
 // With a train already active, idle compression is disabled; the normal
 // scheduler must nevertheless continue to warn/materialize during turbo.
 const busy=new Engine(level,0,ev,()=>.5,{ghost:true,infiniteTime:true});busy.setPhase('running')
 assert.ok(busy.spawnRobot())
 const bp=busy.traffic!.spawner;bp.timer=bp.interval;bp.counters.fill(1);bp.warnings.fill(0)
 busy.speedMultiplier=pace
 for(let raf=0;raf<300;raf++)for(let step=0;step<pace;step++)busy.step(tick)
 assert.ok(busy.sourceMaterializationCount>0,`divider ${divider}: active-board scheduler must spawn during held turbo`)
}
// Also saturate the render cap: at 20 FPS, 5x requests 15 fixed steps/frame,
// but only eight are run and the remainder is dropped. Releasing must resume at
// the 20 FPS pace (three steps), not replay the lost turbo time.
{
 const level=Array.from({length:108},(_,i)=>i+1).find(n=>Math.round(new Engine(n,0,ev,()=>.5,{ghost:true}).params.tick*100)===5)!
 const e=new Engine(level,0,ev,()=>.5,{ghost:true,infiniteTime:true});e.setPhase('running')
 const p=e.traffic!.spawner;p.timer=Math.floor(p.interval/2);p.destination=p.counters.length-1;p.counters.fill(200);p.warnings.fill(0)
 ;(e as unknown as {sourceSpawnCount:number}).sourceSpawnCount=1
 const tick=1/60,dt=1/20;let acc=0
 const frame=(multiplier:number)=>{
  acc+=dt*multiplier;let count=0
  while(acc>=tick&&count<8){acc-=tick;e.step(tick);count++}
  if(acc>tick)acc=tick*.999
  return count
 }
 for(let raf=0;raf<100;raf++)assert.equal(frame(5),8)
 assert.ok(e.sourceMaterializationCount>1,'traffic continues even while turbo render cap is saturated')
 assert.equal(frame(1),3,'release discards, rather than catches up, the capped turbo backlog')
}
console.log(`${rows.length} controlled original idle scheduler cases match; all 108 levels warn within 100 PAL frames on empty board, including post-spawn idle and trainer; sustained 2x–5x turbo materializes traffic before release, including active-board spawns and a saturated 20 FPS cap with no catch-up burst`)
