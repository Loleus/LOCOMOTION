import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Spawner} from '../src/game/engine/c64Spawner'
import {C64Warnings} from '../src/game/engine/c64Warnings'
import {C64Random} from '../src/game/engine/c64Random'
const result=spawnSync('python3',['../tools/c64_pipeline_oracle.py'],{encoding:'utf8',maxBuffer:20*1024*1024})
assert.equal(result.status,0,result.stderr)
type Frame={released:boolean;logic:boolean;colors:(number|null)[];created:number[];timer:number;destination:number;reserved:number;active:number;counters:number[];warnings:number[];phase:number;pointer:number;a:number;b:number}
const data=JSON.parse(result.stdout) as {memory:number[];cases:{size:number;raster:number;control:number;interval:number;cap:number;init:number[];trace:Frame[]}[]}
let frames=0,creation=0
for(const c of data.cases) {
 const random=new C64Random(0x6800|c.raster,c.raster,c.control,address=>data.memory[address-0x6800])
 const counters=Array(c.size).fill(0)
 for(let i=c.size-1;i>=0;i--)counters[i]=random.next()
 assert.deepEqual(counters,c.init)
 const spawn=new C64Spawner(c.interval,counters,c.cap,()=>random.next())
 const warning=new C64Warnings(spawn.warnings)
 let active=0
 for(const original of c.trace) {
  if(original.released){active--;spawn.reserved--}
  const created:number[]=[]
  const colors=warning.frame(i=>{created.push(i);active++})
  if(original.logic){spawn.step();warning.logicTick()}
  const actual={colors,created,timer:spawn.timer,destination:spawn.destination,reserved:spawn.reserved,
   active,counters:spawn.counters,warnings:spawn.warnings,phase:warning.phase,pointer:random.pointer,a:random.counterA,b:random.counterB}
  const {released,logic,...expected}=original
  assert.deepEqual(actual,expected,`frame ${frames}`)
  frames++;creation+=created.length
 }
}
console.log(`Combined C64 initialisation, true RNG, spawner, warnings: ${frames} frames match original 6502, ${creation} stubbed spawns`)
