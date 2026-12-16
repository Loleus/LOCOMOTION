import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64TrainPool, type C64TrainSlot} from '../src/game/engine/c64TrainPool'
type Snapshot={slots:C64TrainSlot[];active:number;palettes:number[]}
type Frame=Snapshot & {station:number;destination:number;release:number|null;allocated:number|null}
const out=spawnSync('python3',['../tools/c64_train_spawn_oracle.py'],{encoding:'utf8',maxBuffer:4*1024*1024})
assert.equal(out.status,0,out.stderr)
const c=JSON.parse(out.stdout) as {memory:string;initial:Snapshot;trace:Frame[]}
const memory=Buffer.from(c.memory,'base64')
const pool=new C64TrainPool(c.initial.slots,c.initial.active,c.initial.palettes,address=>memory[address])
let allocations=0,releases=0,full=0
for(const f of c.trace){
 if(f.release!==null){pool.slots[f.release].state=1;pool.active--;releases++}
 const allocated=pool.spawn(f.station,f.destination)
 if(allocated===null)full++;else allocations++
 assert.equal(allocated,f.allocated)
 assert.deepEqual({slots:pool.slots,active:pool.active,palettes:pool.palettes},{slots:f.slots,active:f.active,palettes:f.palettes})
}
assert.ok(allocations>5 && releases>5 && full>0)
console.log(`C64 $6AE5 train creation: ${allocations} spawns, ${releases} synthetic releases and ${full} full-pool cases match 6502`)
