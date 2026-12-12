import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Traffic} from '../src/game/engine/c64Traffic'
import {C64Random} from '../src/game/engine/c64Random'
import {sourceTrafficMemoryByte} from '../src/game/engine/c64RandomMemory'
const out=spawnSync('python3',['../tools/c64_live_rng_scheduler_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={address:number;destination:number;reserved:number;counters:number[];warnings:number[]}
const rows=JSON.parse(out.stdout) as Row[]
for(const row of rows){
 let traffic:C64Traffic
 const rng=new C64Random(row.address,5,7,address=>sourceTrafficMemoryByte(address,traffic,2,()=>{throw Error('unexpected address')}))
 traffic=new C64Traffic(4,3,4,()=>rng.next(),[4,1,8])
 traffic.spawner.destination=1;traffic.spawner.timer=0
 traffic.spawner.warnings.splice(0,3,7,0,9)
 traffic.beginLogic(1)
 assert.deepEqual({destination:traffic.spawner.destination,reserved:traffic.spawner.reserved,counters:traffic.spawner.counters,warnings:traffic.spawner.warnings},
  {destination:row.destination,reserved:row.reserved,counters:row.counters,warnings:row.warnings},`address ${row.address.toString(16)}`)
}
console.log(`${rows.length} original $6AB3 -> $71F1 mutable scheduler reads and write ordering match`)
