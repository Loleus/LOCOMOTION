import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {sourceRobotRingByte} from '../src/game/engine/c64RandomMemory'
import {sourceBootstrapCounters} from '../src/game/engine/c64TrafficBootstrap'
import {Engine} from '../src/game/engine/Engine'

const run=(...args:string[])=>{
  const out=spawnSync('python3',args,{encoding:'utf8',maxBuffer:8*1024*1024})
  assert.equal(out.status,0,out.stderr)
  return out.stdout
}

// 1) The original control byte ($5B) is always 0: $8591 zeroes $D011 before
// every $6800 call, so the ninth raster bit never reaches $71F1.
const controlReport=run('../tools/c64_control_byte_oracle.py')
assert.match(controlReport,/control byte is always 0/)

// 2) Inside the $71F1 pointer path the original only writes $68DE/$68DF
// (both 0 at run time) and the robot-value ring at $6B93-$6B9F.
const pointerReport=run('../tools/c64_rng_pointer_writes.py')
assert.match(pointerReport,/\$6B93/)
assert.match(pointerReport,/\$68DE/)

// 3) The ring rotates right by one per materialization ($6AE5).
const initial=[0x01,0x02,0x03,0x04,0x05,0x06,0x07,0x08,0x09,0x0a,0x0d,0x0e,0x0f]
for(let i=0;i<13;i++)assert.equal(sourceRobotRingByte(i,0),initial[i],`initial ${i}`)
for(let n=1;n<=13;n++){
  for(let i=0;i<13;i++){
    const expected=initial[(((i-n)%13)+13)%13]
    assert.equal(sourceRobotRingByte(i,n),expected,`ring ${i} after ${n}`)
  }
}
assert.deepEqual(Array.from({length:13},(_,i)=>sourceRobotRingByte(i,13)),initial,'the ring repeats after 13 spawns')

// 4) The HD reads the rotated ring bytes from the live RNG memory.
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const engine=new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRandom:()=>0.5})
engine.setPhase('running')
const intern=engine as unknown as {
  readC64RandomMemory(address:number,divider:number,fallback:()=>number):number
  sourceSpawnCount:number
}
const read=(address:number)=>intern.readC64RandomMemory(address,2,()=>0)
assert.equal(read(0x6b93),0x01,'the ring starts at the image value')
assert.equal(read(0x6b9f),0x0f)
for(let frame=1;frame<=400&&intern.sourceSpawnCount===0;frame++)engine.step(.02)
assert.ok(intern.sourceSpawnCount>0,'a train materializes')
assert.equal(read(0x6b93),0x0f,'one spawn rotates the ring head to the old tail')

// 5) Production seeds the RNG with control 0 on both sides of PAL line 256.
const countersFor=(line:number)=>{
  const e=new Engine(1,0,ev,()=>.5,{trafficRandom:()=>(line+.1)/312,trafficBootstrapRaw:true})
  return e.traffic!.spawner.counters
}
assert.deepEqual(countersFor(300),sourceBootstrapCounters(3,300&255,0))
assert.deepEqual(countersFor(44),sourceBootstrapCounters(3,44,0))

console.log('Original control byte is always 0; the $71F1 pointer path writes only $68DE/$68DF and the rotating robot ring $6B93-$6B9F, both live in HD')
