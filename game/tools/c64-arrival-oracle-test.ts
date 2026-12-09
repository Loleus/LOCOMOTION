import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Motion} from '../src/game/engine/c64Motion'
import {C64Deliveries} from '../src/game/engine/c64Deliveries'
type State={pointer:number;x:number;y:number;delay:number;animation:number;slot:number;remaining:number;reserved:number;active:number;tens:number;ones:number;result:number}
const out=spawnSync('python3',['../tools/c64_arrival_oracle.py'],{encoding:'utf8',maxBuffer:4*1024*1024})
assert.equal(out.status,0,out.stderr)
const cases=JSON.parse(out.stdout) as {pointer:number;script:number[];tile:number;station:number;destination:number;initial:State;states:State[]}[]
let ticks=0,delivered=0,wrong=0
for(const c of cases){
 const s=c.initial,book=new C64Deliveries(s.remaining,s.reserved,s.active,s.tens,s.ones,s.result)
 let slot=s.slot
 const motion=new C64Motion(s.pointer,s.x,s.y,s.delay,s.animation,address=>c.script[address-c.pointer],c.tile,0,tile=>{
  assert.equal(tile,c.tile)
  if(c.station!==c.destination){wrong++;return false}
  book.deliver();slot=1;delivered++;return true
 })
 for(const original of c.states){
  motion.tick();ticks++
  const actual={pointer:motion.pointer,x:motion.x,y:motion.y,delay:motion.delay,animation:motion.animation,
    slot,remaining:book.remaining,reserved:book.reserved,active:book.active,tens:book.tens,ones:book.ones,result:book.result}
  assert.deepEqual(actual,original,`case ${c.pointer} tick ${ticks}`)
 }
}
assert.ok(wrong>0 && delivered>0)
console.log(`C64 $FE arrival: ${delivered} deliveries, ${wrong} wrong-station passes, ${ticks} ticks match 6502`)
