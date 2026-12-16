import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Collision,type C64CollisionSlot} from '../src/game/engine/c64Collision'
type State={active:number;slots:C64CollisionSlot[]}
const out=spawnSync('python3',['../tools/c64_collision_oracle.py'],{encoding:'utf8',maxBuffer:4*1024*1024})
assert.equal(out.status,0,out.stderr)
const cases=JSON.parse(out.stdout) as {seed:number;initial:State;expected:State;calls:number}[]
let collisions=0
for(const c of cases){
 let value=c.seed&255,calls=0
 const collision=new C64Collision(c.initial.slots,c.initial.active,()=>{calls++;value=(value*73+41)&255;return value})
 collision.checkAll()
 assert.equal(calls,c.calls,`RNG calls, case ${c.seed}`)
 assert.deepEqual({active:collision.active,slots:collision.slots},c.expected,`case ${c.seed}`)
 collisions+=calls
}
assert.ok(collisions>10)
console.log(`C64 collision scan matches 6502 in ${cases.length} seven-slot cases with ${collisions} collisions`)
