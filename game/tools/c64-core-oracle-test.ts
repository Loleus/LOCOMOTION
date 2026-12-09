import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Core,type C64CoreInitial} from '../src/game/engine/c64Core'
type Frame=C64CoreInitial & {click:{tile:number;before:number;after:number}|null}
const out=spawnSync('python3',['../tools/c64_core_oracle.py'],{encoding:'utf8',maxBuffer:32*1024*1024})
assert.equal(out.status,0,out.stderr)
const cases=JSON.parse(out.stdout) as {seed:number;memory:string;initial:C64CoreInitial;trace:Frame[]}[]
let frames=0, clicks=0, deliveries=0
for(const c of cases){
 const memory=Buffer.from(c.memory,'base64')
 const core=new C64Core(c.initial,address=>memory[address],(address,value)=>{memory[address]=value})
 for(const f of c.trace){
  const beforeRemaining=core.remaining
  if(f.click){assert.equal(memory[0x78e5+f.click.tile],f.click.before);assert.equal(core.toggleTile(f.click.tile),f.click.before!==f.click.after);assert.equal(memory[0x78e5+f.click.tile],f.click.after);clicks++}
  core.frame();frames++
  if(core.remaining<beforeRemaining)deliveries++
  const state={slots:core.slots,palettes:core.pool.palettes,counters:core.spawner.counters,warnings:core.spawner.warnings,
   rasterPointer:core.rng.pointer,rngA:core.rng.counterA,rngB:core.rng.counterB,
   spawnInterval:core.initial.spawnInterval,spawnTimer:core.spawner.timer,spawnDestination:core.spawner.destination,
   reserved:core.spawner.reserved,active:core.pool.active,warningPhase:core.warnings.phase,
   logicDivider:core.initial.logicDivider,logicTimer:core.logicTimer,time:core.time,clockCounter:core.clockCounter,
   remaining:core.remaining,tens:core.tens,ones:core.ones,crashesLeft:core.crashesLeft,result:core.result}
  const {click,...expected}=f
  assert.deepEqual(state,expected,`seed ${c.seed}, frame ${frames}`)
 }
}
assert.ok(deliveries>0,'trace must contain an actual delivery')
console.log(`Combined C64 gameplay components match original 6502 for ${frames} frames, ${clicks} switch clicks, ${deliveries} deliveries; no hardware input or rendering`)
