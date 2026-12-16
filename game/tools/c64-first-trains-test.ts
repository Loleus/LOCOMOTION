import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {accelerateOpening} from '../src/game/engine/c64Opening'
const out=spawnSync('python3',['../tools/c64_first_trains_oracle.py'],{encoding:'utf8',maxBuffer:2*1024*1024})
assert.equal(out.status,0,out.stderr)
type Birth={frame:number;home:number;dest:number}
type Row={level:number;seed:number;initial:number[];interval:number;divider:number;births:Birth[];randoms:number[]}
const rows=JSON.parse(out.stdout) as Row[];assert.equal(rows.length,128)
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let self=0,consecutive=0
for(const row of rows){
 let randomIndex=0
 const e=new Engine(row.level,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRaster:{low:row.seed,control:0x1b},trafficRandomByte:()=>{
  assert.ok(randomIndex<row.randoms.length,`unexpected RNG draw ${row.level}/${row.seed}`)
  return row.randoms[randomIndex++]
 }})
 e.setPhase('running')
 const skipped=accelerateOpening(row.initial,row.interval,row.divider).skipped*(row.interval+1)*row.divider
 const actual:Birth[]=[]
 for(let frame=1;frame<=12000&&actual.length<row.births.length;frame++){
  const old=new Set(e.robots);e.step(.02)
  for(const r of e.robots){if(!old.has(r))actual.push({frame,home:r.home,dest:r.dest});r.holdT=1e9}
 }
 assert.deepEqual(actual,row.births.map(b=>({...b,frame:b.frame-skipped})),`A${row.level}, seed ${row.seed}`)
 for(let i=0;i<row.births.length;i++){
  const b=row.births[i];if(b.home===b.dest){self++;if(i&&row.births[i-1].home===row.births[i-1].dest)consecutive++}
 }
}
assert.ok(self>0&&consecutive>0,'original code can generate consecutive same-station orders')
console.log(`128 controlled original A1/A2 starts, first three births and destinations match after skipping idle ticks; ${self} same-station cases, ${consecutive} consecutive pairs; no movement/collision or real raster probabilities`)
