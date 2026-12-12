import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Explosion,type C64ExplosionSlot} from '../src/game/engine/c64Explosion'
type State={slots:C64ExplosionSlot[];reserved:number;crashesLeft:number;result:number}
const out=spawnSync('python3',['../tools/c64_explosion_oracle.py'],{encoding:'utf8',maxBuffer:8*1024*1024})
assert.equal(out.status,0,out.stderr)
const cases=JSON.parse(out.stdout) as {seed:number;initial:State;trace:State[]}[]
let ticks=0
for(const c of cases){
 const s=c.initial,cleanup=new C64Explosion(s.slots,s.reserved,s.crashesLeft,s.result)
 for(const expected of c.trace){
  cleanup.tick();ticks++
  assert.deepEqual({slots:cleanup.slots,reserved:cleanup.reserved,crashesLeft:cleanup.crashesLeft,result:cleanup.result},expected,`seed ${c.seed}, tick ${ticks}`)
 }
}
console.log(`C64 crash cleanup $7053 matches 6502 for ${ticks} varying-state logic ticks`)
