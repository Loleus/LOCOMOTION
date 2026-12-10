import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const out=spawnSync('python3',['../tools/c64_clock_zero_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
const expected=JSON.parse(out.stdout) as {counter:number;time:number;result:number}[]
const e=new Engine(1,0,ev,()=>.8,{ghost:true});e.setPhase('running');e.sourceTrafficEnabled=false;e.spawnTimer=1e6
assert.ok(e.spawnRobot());e.robots[0].holdT=1e6;e.timeLeft=1
for(let i=0;i<100;i++) {
 e.step(.04)
 const state=e as unknown as {clockCounter:number}
 assert.equal(state.clockCounter,expected[i].counter,`counter tick ${i+1}`)
 assert.equal(e.timeLeft,expected[i].time,`display tick ${i+1}`)
 assert.equal(e.phase==='resolving',expected[i].result===0x11,`result tick ${i+1}`)
}
// With the accumulator at zero, creation and arrival on a logic tick must
// affect occupancy before the clock. The browser simulation is not PAL-phase exact.
const spawned=new Engine(1,0,ev,()=>.8,{ghost:true});spawned.setPhase('running');spawned.sourceTrafficEnabled=false;spawned.spawnTimer=100
spawned.pendingEntries.push({station:1,remaining:0,total:1})
;(spawned as unknown as {clockCounter:number}).clockCounter=0
spawned.step(.04)
assert.equal(spawned.liveCount(),1);assert.equal(spawned.timeLeft,144,'spawn counts on this tick')
const delivered=new Engine(1,0,ev,()=>.8,{ghost:true});delivered.setPhase('running');delivered.sourceTrafficEnabled=false;delivered.spawnTimer=100
assert.ok(delivered.spawnRobot())
const r=delivered.robots[0],station=delivered.level.stations[r.dest].vertex,edge=station.edges[0]
r.edge=edge;r.to=station;r.from=edge.a===station?edge.b:edge.a;r.t=.999;r.holdT=0
;(delivered as unknown as {clockCounter:number}).clockCounter=0
delivered.step(.04)
assert.equal(delivered.delivered,1);assert.equal(delivered.liveCount(),0)
assert.equal(delivered.timeLeft,145,'delivery removes occupancy before clock')
console.log('C64 zero countdown matches 100 original ticks; HD clock counts materialization and delivery before subtraction')
