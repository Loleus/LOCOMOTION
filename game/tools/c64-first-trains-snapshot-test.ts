import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {accelerateOpening} from '../src/game/engine/c64Opening'
const out=spawnSync('python3',['../tools/c64_first_trains_oracle.py'],{encoding:'utf8',maxBuffer:2*1024*1024})
assert.equal(out.status,0,out.stderr)
type Birth={frame:number;home:number;dest:number}
type Row={level:number;seed:number;initial:number[];interval:number;divider:number;births:Birth[]}
const rows=JSON.parse(out.stdout) as Row[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let matches=0
for(const row of rows){
 const e=new Engine(row.level,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRaster:{low:row.seed,control:0x1b}})
 e.setPhase('running');const skipped=accelerateOpening(row.initial,row.interval,row.divider).skipped*(row.interval+1)*row.divider
 const actual:Birth[]=[]
 for(let frame=1;frame<=12000&&actual.length<row.births.length;frame++){
  const old=new Set(e.robots);e.step(.02)
  for(const r of e.robots){if(!old.has(r))actual.push({frame,home:r.home,dest:r.dest});r.holdT=1e9}
 }
 if(JSON.stringify(actual)===JSON.stringify(row.births.map(b=>({...b,frame:b.frame-skipped}))))matches++
}
assert.equal(matches,rows.length,`${rows.length-matches} snapshots differ from controlled CPU`)
console.log(`${matches} controlled A1/A2 first-three sequences match actual source without injected RNG draws; no movement/collision or real raster probabilities`)
