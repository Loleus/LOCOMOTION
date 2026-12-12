import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {sourceBootstrapCounters} from '../src/game/engine/c64TrafficBootstrap'
import {C64Spawner} from '../src/game/engine/c64Spawner'
import {C64Warnings} from '../src/game/engine/c64Warnings'
import {Engine} from '../src/game/engine/Engine'
const out=spawnSync('python3',['../tools/c64_opening_rng_oracle.py'],{encoding:'utf8',maxBuffer:8*1024*1024})
assert.equal(out.status,0,out.stderr)
type Event={tick:number,station:number,destinationAtWarning:number,resetCounter:number}
type Row={level:number,seed:number,initial:number[],divider:number,interval:number,events:Event[]}
const rows=JSON.parse(out.stdout) as Row[];assert.equal(rows.length,512)
let overlap1=0,overlap2=0
for(const row of rows){
 const counters=sourceBootstrapCounters(row.initial.length,row.seed)
 assert.deepEqual(counters,row.initial,`initial ${row.level}/${row.seed}`)
 const e=new Engine(row.level,0,{onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}},()=>.5,{trafficRaster:{low:row.seed,control:0x1b},trafficBootstrapRaw:true})
 assert.deepEqual(e.traffic!.spawner.counters,row.initial,`engine ${row.level}/${row.seed}`)
 let event=0
 const p=new C64Spawner(row.interval,counters,e.params.maxRobots,()=>row.events[event].resetCounter)
 const warnings=new C64Warnings(p.warnings)
 for(let tick=1;tick<=row.events[row.events.length-1].tick;tick++){
  const before=p.warnings.slice();p.step()
  for(let i=0;i<before.length;i++)if(before[i]===0&&p.warnings[i]===100){
   assert.deepEqual({tick,station:i,destinationAtWarning:p.destination,resetCounter:p.counters[i]},row.events[event],`${row.level}/${row.seed} event ${event}`)
   event++
  }
  warnings.logicTick()
 }
 assert.equal(event,row.events.length)
 if(row.events.length===2&&row.events[1].tick-row.events[0].tick<99){if(row.level===1)overlap1++;else overlap2++}
}
assert.ok(overlap1>0&&overlap2>0)
console.log(`512 controlled original bootstrap and opening cases match; overlapping first warnings in ${overlap1} A1 / ${overlap2} A2 controlled seeds; no motion, hardware phase, or real-world probabilities`)
