import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {sourceBootstrapCounters} from '../src/game/engine/c64TrafficBootstrap'
import {accelerateOpening} from '../src/game/engine/c64Opening'
import {Engine} from '../src/game/engine/Engine'
const run=(...args:string[])=>{
 const out=spawnSync('python3',args,{encoding:'utf8',maxBuffer:8*1024*1024})
 assert.equal(out.status,0,out.stderr);return JSON.parse(out.stdout)
}
const tuples=run('../tools/c64_bootstrap_control_oracle.py') as [number,number,number[]][]
assert.equal(tuples.length,1024)
for(const [seed,control,expected] of tuples){
 for(let n=1;n<=12;n++)assert.deepEqual(sourceBootstrapCounters(n,seed,control),expected.slice(-n),`${seed}/${control}/${n}`)
}
type Birth={frame:number;home:number;dest:number}
type Row={level:number;seed:number;initial:number[];interval:number;divider:number;births:Birth[]}
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let cases=0
for(const control of [0,128]){
 const rows=run('../tools/c64_first_trains_oracle.py','--seeds','64','--control',String(control)) as Row[]
 for(const row of rows){
  const e=new Engine(row.level,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRaster:{low:row.seed,control}})
  e.setPhase('running')
  const skipped=accelerateOpening(row.initial,row.interval,row.divider).skipped*(row.interval+1)*row.divider
  const actual:Birth[]=[]
  for(let frame=1;frame<=12000&&actual.length<row.births.length;frame++){
   const old=new Set(e.robots);e.step(.02)
   for(const r of e.robots){if(!old.has(r))actual.push({frame,home:r.home,dest:r.dest});r.holdT=1e9}
  }
  assert.deepEqual(actual,row.births.map(b=>({...b,frame:b.frame-skipped})),`${control}/${row.level}/${row.seed}`)
  cases++
 }
}
// The browser surrogate must select a coherent PAL line on both sides of
// 256, and the original control byte is always 0: $8591 zeroes $D011 before
// $6800 reads it, so the ninth raster bit never reaches $71F1.
for(const line of [0,255,256,311]){
 const e=new Engine(1,0,ev,()=>.5,{trafficRandom:()=>(line+.1)/312,trafficBootstrapRaw:true})
 assert.deepEqual(e.traffic!.spawner.counters,sourceBootstrapCounters(e.level.stations.length,line&255,0))
}
// The independent control byte stays injectable for boundary tests.
for(const control of [0,128]){
 const e=new Engine(1,0,ev,()=>.5,{trafficRaster:{low:7,control},trafficBootstrapRaw:true})
 assert.deepEqual(e.traffic!.spawner.counters,sourceBootstrapCounters(e.level.stations.length,7,control))
}
console.log(`${tuples.length*12} source bootstrap tuples, ${cases} original first-three sequences, PAL surrogate edges match; no hardware probability claimed`)
