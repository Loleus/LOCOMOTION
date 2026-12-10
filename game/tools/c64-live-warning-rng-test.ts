import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Traffic} from '../src/game/engine/c64Traffic'
import {C64Random} from '../src/game/engine/c64Random'
import {sourceTrafficMemoryByte} from '../src/game/engine/c64RandomMemory'
const out=spawnSync('python3',['../tools/c64_live_warning_rng_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={initial:number;frame:number;phase:number;output:number}
const rows=JSON.parse(out.stdout) as Row[]
let traffic:C64Traffic|undefined,initial=-1
for(const row of rows){
 if(row.initial!==initial){
  initial=row.initial;traffic=new C64Traffic(4,6,6,()=>0);traffic.warnings.phase=initial
 }
 const t=traffic!
 t.frame(()=>{throw Error('unexpected spawn')})
 assert.equal(t.warnings.phase,row.phase,`${initial}/${row.frame} phase`)
 const rng=new C64Random(0x6c0f,0x53,0xa7,address=>sourceTrafficMemoryByte(address,t,2,()=>{throw Error('fallback')}))
 assert.equal(rng.next(),row.output,`${initial}/${row.frame} RNG`)
}
console.log(`${rows.length} original $6BAF phase and $71F1 reads match; controlled phase, no full IRQ`)
