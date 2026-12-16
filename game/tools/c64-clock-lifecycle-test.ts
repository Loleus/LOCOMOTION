import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import type {Robot} from '../src/game/engine/types'
const out=spawnSync('python3',['../tools/c64_clock_lifecycle_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={phase:string;active:number;reserved:number;counter:number;time:number;delivered:number}
const source=JSON.parse(out.stdout) as {initialCounter:number;firstMoveTick:number;trace:Row[]}
assert.equal(source.firstMoveTick,81)
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const e=new Engine(1,0,ev,()=>.8,{ghost:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e9;e.setPhase('running')
const intern=e as unknown as {clockCounter:number;crashingSlots:{ticksLeft:number}[];crash(a:Robot,b:Robot):void}
assert.equal(intern.clockCounter,source.initialCounter)
let prior='',heldTicks=0
for(const [i,c] of source.trace.entries()){
 if(c.phase==='warning'&&prior!=='warning') e.pendingEntries.push({station:1,total:1000,remaining:1000})
 if(c.phase==='birth') { e.pendingEntries.length=0;assert.ok(e.spawnRobot()) }
 else if(c.phase==='birth2'||c.phase==='birth3'||c.phase==='rebirth')assert.ok(e.spawnRobot())
 else {
  if(c.phase==='blocked'&&prior!=='blocked')e.robots[0].state='blocked'
  if(c.phase==='collision')intern.crash(e.robots[0],e.robots[1])
  if(c.phase==='delivery'){
   const r=e.robots[0],v=e.level.stations[r.dest].vertex,edge=v.edges[0]
   r.edge=edge;r.from=edge.a===v?edge.b:edge.a;r.to=v;r.t=.999;r.holdT=0
  }
  e.step(.04)
 }
 if(c.phase==='held'){heldTicks++;assert.equal(e.robots[0].hasDeparted,false,`hold ${heldTicks}`)}
 if(c.phase==='moving')assert.equal(e.robots[0].hasDeparted,true,'movement begins on the 81st tick')
 assert.deepEqual({phase:c.phase,active:e.liveCount(),reserved:e.liveCount()+intern.crashingSlots.length+e.pendingEntries.length,
   counter:intern.clockCounter,time:e.timeLeft,delivered:e.delivered},c,`${i} ${c.phase}`)
 prior=c.phase
}
assert.equal(heldTicks,80)
// Pausing freezes both PAL phase and counter; the time trainer freezes the
// counter even when robots exist. These controls are HD extensions.
{
 const x=new Engine(1,0,ev,()=>.8,{ghost:true});x.sourceTrafficEnabled=false;x.spawnTimer=1e9;x.setPhase('running')
 assert.ok(x.spawnRobot());x.robots[0].holdT=10000;x.step(.04)
 const p=x as unknown as {clockCounter:number;clockTickElapsed:number};const snap=[p.clockCounter,p.clockTickElapsed,x.timeLeft]
 x.setPhase('paused');x.step(10);assert.deepEqual([p.clockCounter,p.clockTickElapsed,x.timeLeft],snap)
 x.setPhase('running');x.setTrainers(true,true);x.step(1);assert.equal(p.clockCounter,snap[0]);assert.equal(x.timeLeft,snap[2])
}
console.log(`${source.trace.length} lifecycle observations match actual 6502, including idle/warning, held/blocked robots, 1–3 active, collisions, delivery and restart; pause/trainer checked`)

// Exercise the actual campaign warning -> materialization -> delivery path on
// every level/divider, without the fallback/manual scheduler. A warning alone
// reserves capacity but is not active. Materialization on a PAL frame begins
// counting at the next logic boundary, still during the 80-tick station hold.
for(let level=1;level<=108;level++){
 const x=new Engine(level,0,ev,()=>.8,{ghost:true,trafficBootstrapRaw:true});x.setPhase('running')
 const p=x.traffic!.spawner,divider=Math.round(x.params.tick*100)
 p.timer=127;p.warnings.fill(0);p.warnings[0]=2
 const state=x as unknown as {clockCounter:number}
 for(let frame=0;frame<divider;frame++){
  x.step(.02);assert.equal(x.liveCount(),0,`level ${level}, warning frame ${frame}`)
  assert.equal(state.clockCounter,49,`warning alone must not consume clock: ${level}`)
 }
 assert.equal(p.warnings[0],1)
 x.step(.02);assert.equal(x.liveCount(),1,`level ${level} birth`)
 const r=x.robots[0];assert.ok((r.holdT??0)>0);assert.equal(state.clockCounter,49)
 for(let i=1;i<divider;i++)x.step(.02)
 assert.equal(state.clockCounter,48,`level ${level}: materialized/held robot counts on next tick`)
 assert.equal(r.hasDeparted,false)
 const v=x.level.stations[r.dest].vertex,edge=v.edges[0]
 r.edge=edge;r.from=edge.a===v?edge.b:edge.a;r.to=v;r.t=.999;r.holdT=0
 x.step(.02);assert.equal(x.delivered,1);assert.equal(x.liveCount(),0)
 const counter=state.clockCounter,time=x.timeLeft
 for(let frame=0;frame<60;frame++)x.step(.02)
 assert.equal(state.clockCounter,counter,`level ${level}: empty accumulator is preserved`)
 assert.equal(x.timeLeft,time,`level ${level}: empty displayed clock is frozen`)
}
console.log('Actual campaign path: 108 levels freeze through warning, count the newborn during station hold at next tick, and freeze again on delivery')

// Constant occupancy rates, including zero. 6502 resets the accumulator to
// 49 on underflow, so non-divisors of 50 lose overshoot each cycle.
{
 const r=spawnSync('python3',['../tools/c64_clock_rate_oracle.py'],{encoding:'utf8'})
 assert.equal(r.status,0,r.stderr)
 const rows=JSON.parse(r.stdout) as {active:number;decrements:number[];counter:number;time:number}[]
 assert.equal(rows.length,8)
 for(const source of rows){
  const x=new Engine(1,0,ev,()=>.8,{ghost:true});x.sourceTrafficEnabled=false;x.spawnTimer=1e9;x.setPhase('running');x.timeLeft=999
  if(source.active){
   assert.ok(x.spawnRobot());const bot=x.robots[0];bot.holdT=1e6
   x.robots=Array.from({length:source.active},(_,i)=>({...bot,id:i+1}))
  }
  const times:number[]=[];let prev=999
  for(let tick=1;tick<=300;tick++){
   x.step(.04)
   if(x.timeLeft!==prev){times.push(tick);prev=x.timeLeft}
   if(times.length===3)break
  }
  assert.deepEqual(times,source.decrements,`${source.active} active`)
  assert.equal((x as unknown as {clockCounter:number}).clockCounter,source.counter)
  assert.equal(x.timeLeft,source.time)
  if(source.active){const period=Math.ceil(50/source.active);assert.deepEqual(times,[period,period*2,period*3])}
  else assert.equal(times.length,0)
 }
 console.log('Fixed active count 0–7: 6502 and HD underflows agree; periods 50, 25, 17, 13, 10, 9, 8 logic ticks')
}
