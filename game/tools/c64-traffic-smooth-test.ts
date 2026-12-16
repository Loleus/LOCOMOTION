import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
function setup(){
 const e=new Engine(1,0,ev,()=>.3,{ghost:true,infiniteTime:true,trafficRandom:()=>.75,trafficBootstrapRaw:true});e.setPhase('running')
 const p=e.traffic!.spawner;p.counters.splice(0,p.counters.length,1,1,1);p.timer=0
 return e
}
function hold(e:Engine){for(const r of e.robots)r.holdT=1e6}
function state(e:Engine){const p=e.traffic!.spawner;return {timer:p.timer,dest:p.destination,counters:p.counters.slice(),warnings:p.warnings.slice(),robots:e.robots.map(r=>[r.home,r.dest]),pending:e.pendingEntries.map(x=>x.station)}}
// Compare ordinary 60 Hz presentation with five PAL frames, at aligned times.
const a=setup(),b=setup()
let sawOverlap=false,sawSameStation=false
for(let group=0;group<400;group++){
 for(let i=0;i<6;i++){a.step(1/60);hold(a)}
 for(let i=0;i<5;i++){b.step(.02);hold(b)}
 assert.deepEqual(state(a),state(b),`phase group ${group}`)
 if(a.pendingEntries.length>1)sawOverlap=true
 if(a.robots.some(r=>r.home===r.dest))sawSameStation=true
}
assert.ok(sawOverlap,'several warnings can coexist')
assert.ok(sawSameStation,'original same-station destinations are preserved')
// Turbo changes how many ordinary smooth simulation steps are consumed per
// wall-clock frame, not the traffic rules themselves.
for(const speed of [2,3,4,5] as const){
 const fast=setup(),normal=setup();fast.speedMultiplier=speed
 for(let frame=0;frame<500;frame++){
  for(let i=0;i<speed;i++){fast.step(1/60);hold(fast);normal.step(1/60);hold(normal)}
 }
 assert.deepEqual(state(fast),state(normal),`${speed}x identical simulation sequence`)
}
// No scheduler ticks while paused; phase and existing warning both persist.
{
 const e=setup();e.step(.04);const snapshot=state(e);e.setPhase('paused');e.step(10)
 assert.deepEqual(state(e),snapshot);e.setPhase('running');e.step(.04);assert.notDeepEqual(state(e),snapshot)
}
// A delivery on the same logic tick cannot retroactively free a reserved slot
// for $6AB3, which runs before the original movement/delivery routine.
{
 const e=setup();const p=e.traffic!.spawner;p.counters.splice(0,3,1,1,1)
 assert.ok(e.spawnRobot());const r=e.robots[0],v=e.level.stations[r.dest].vertex,edge=v.edges[0]
 r.edge=edge;r.from=edge.a===v?edge.b:edge.a;r.to=v;r.t=.999;r.holdT=0
 e.robots.push({...r,id:2,holdT:1000,dest:-1},{...r,id:3,holdT:1000,dest:-1})
 const out=spawnSync('python3',['../tools/c64_reservation_order_oracle.py'],{encoding:'utf8'});assert.equal(out.status,0,out.stderr)
 const trace=JSON.parse(out.stdout) as {timer:number;destination:number;active:number;warnings:number[];delivered:number}[]
 for(const [tick,original] of trace.entries()){
  e.step(.04)
  assert.deepEqual({timer:p.timer,destination:p.destination,active:e.liveCount(),warnings:p.warnings,delivered:e.delivered},original,`reservation tick ${tick}`)
 }
}
console.log('Integrated traffic remains equivalent across 50/60 Hz, pause and C64 level-dependent turbo rates; reservations obey tick order')
