import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {CELL} from '../src/game/level'
import {accelerateOpening} from '../src/game/engine/c64Opening'
type Row={seed:number;initial:number[];interval:number;divider:number;stations:{x:number;y:number}[];births:{frame:number;home:number;dest:number}[]}
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const counts=new Map<string,number>()
let total=0
for(const [control,n] of [[0,256],[128,56]] as const){
 const out=spawnSync('python3',['../tools/c64_first_trains_oracle.py','--level','1','--births','1','--full-init','--seeds',String(n),'--control',String(control)],{encoding:'utf8',maxBuffer:2*1024*1024})
 assert.equal(out.status,0,out.stderr)
 const rows=JSON.parse(out.stdout) as Row[];assert.equal(rows.length,n)
 for(const row of rows){
  // Production's line selection, not the controlled-seed override. The
  // original control byte is always 0 ($8591 zeroes $D011), so a non-zero
  // control can only be tested through the independent injection.
  const line=row.seed+(control?256:0)
  const e=control
   ? new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRaster:{low:row.seed,control}})
   : new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRandom:()=>(line+0.1)/312})
  e.setPhase('running')
  assert.deepEqual(e.level.stations.map(s=>({x:s.px/CELL-.5,y:s.py/CELL-.5})),row.stations,'source station ordering')
  assert.deepEqual(e.level.stations.map(s=>s.letter),['A','B','C'])
  const skipped=accelerateOpening(row.initial,row.interval,row.divider).skipped*(row.interval+1)*row.divider
  let birth:{frame:number;home:number;dest:number}|undefined
  for(let frame=1;frame<=1000&&!birth;frame++){
   e.step(.02)
   if(e.robots.length){const r=e.robots[0];assert.equal(r.destLetter,e.level.stations[r.dest].letter);birth={frame,home:r.home,dest:r.dest}}
  }
  assert.deepEqual(birth,{...row.births[0],frame:row.births[0].frame-skipped},`line ${line}`)
  const source=row.births[0], key='ABC'[source.home]+'→'+'ABC'[source.dest]
  counts.set(key,(counts.get(key)??0)+1);total++
 }
}
assert.equal(total,312)
assert.ok((counts.get('B→A')??0)>0)
// The original never forbids a train to its own station. The regression pins
// the routes the source produces, it does not forbid A→A.
for(const key of ['A→A','A→B','A→C','B→B','B→C','C→A','C→B','C→C'])
  assert.ok((counts.get(key)??0)>0,`${key} occurs in the controlled source startup`)
console.log('312 controlled A1 first routes: full $6909 source startup matches HD, station labels and skipped idle time; no VIC/IRQ timing modeled')
console.log([...counts].sort().map(([k,v])=>`${k} ${v}`).join('; '))
