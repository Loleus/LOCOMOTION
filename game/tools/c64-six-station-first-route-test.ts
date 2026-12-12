import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {CELL} from '../src/game/level'
import {accelerateOpening} from '../src/game/engine/c64Opening'
type Birth={frame:number;home:number;dest:number}
type Row={seed:number;initial:number[];interval:number;divider:number;stations:{x:number;y:number}[];births:Birth[]}
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const counts=new Map<string,number>();let self=0,total=0
for(const [control,n] of [[0,256],[128,56]] as const){
 const out=spawnSync('python3',['../tools/c64_first_trains_oracle.py','--level','46','--births','1','--full-init','--seeds',String(n),'--control',String(control)],{encoding:'utf8',maxBuffer:2*1024*1024})
 assert.equal(out.status,0,out.stderr)
 const rows=JSON.parse(out.stdout) as Row[];assert.equal(rows.length,n)
 for(const row of rows){
  // The original control byte is always 0 ($8591 zeroes $D011 before the
  // $6809 read), so a non-zero control is only reachable through the
  // independent injection.
  const line=row.seed+(control?256:0)
  const e=control
   ? new Engine(46,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRaster:{low:row.seed,control}})
   : new Engine(46,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRandom:()=>(line+.1)/312})
  e.setPhase('running')
  assert.equal(e.level.stations.length,6)
  assert.deepEqual(e.level.stations.map(s=>({x:s.px/CELL-.5,y:s.py/CELL-.5})),row.stations,'station ordering')
  assert.deepEqual(e.level.stations.map(s=>s.letter),['A','B','C','D','E','F'])
  const skipped=accelerateOpening(row.initial,row.interval,row.divider).skipped*(row.interval+1)*row.divider
  let birth:Birth|undefined
  for(let frame=1;frame<=1200&&!birth;frame++){
   e.step(.02)
   if(e.robots.length){const r=e.robots[0];assert.equal(r.destLetter,e.level.stations[r.dest].letter);birth={frame,home:r.home,dest:r.dest}}
  }
  assert.deepEqual(birth,{...row.births[0],frame:row.births[0].frame-skipped},`line ${line}`)
  const b=row.births[0],key='ABCDEF'[b.home]+'→'+'ABCDEF'[b.dest]
  counts.set(key,(counts.get(key)??0)+1)
  if(b.home===b.dest)self++
  total++
 }
}
assert.equal(total,312)
console.log(`F1 (6 stations, up to 6 trains): ${total} controlled full-init first births match original, including station labels; same-station ${self}/${total}`)
console.log('Same-station counts: '+['A','B','C','D','E','F'].map(c=>`${c}→${c} ${counts.get(c+'→'+c)??0}`).join('; '))
console.log('Controlled PAL line sampling, not real hardware statistics; no movement, IRQ or exact raster phase')
