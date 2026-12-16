import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Random} from '../src/game/engine/c64Random'
const out=spawnSync('python3',['../tools/c64_rng_bootstrap_oracle.py'],{encoding:'utf8',maxBuffer:10*1024*1024})
assert.equal(out.status,0,out.stderr)
type State=[number,number,number]
type Call=[number,number,number,number,number]
const cases=JSON.parse(out.stdout) as {raster:number;control:number;stages:{initial:State;calls:Call[]}[]}[]
assert.equal(cases.length,512)
let calls=0
for(const c of cases){
 let source=0
 const rng=C64Random.firstLevel(c.raster,c.control,()=>source)
 for(const [n,stage] of c.stages.entries()){
  if(n)rng.resetScreen()
  assert.deepEqual([rng.pointer,rng.counterA,rng.counterB],stage.initial,`raster=${c.raster} control=${c.control} screen reset=${n}`)
  for(const [byte,value,pointer,a,b] of stage.calls){
   source=byte;assert.equal(rng.next(),value)
   assert.deepEqual([rng.pointer,rng.counterA,rng.counterB],[pointer,a,b]);calls++
  }
 }
}
console.log(`RNG startup and four screen resets match 6502 for 512 VIC inputs and ${calls} calls; live memory bytes supplied by oracle`)
