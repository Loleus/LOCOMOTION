import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Motion} from '../src/game/engine/c64Motion'
const out=spawnSync('python3',['../tools/c64_motion_oracle.py'],{encoding:'utf8',maxBuffer:8*1024*1024})
assert.equal(out.status,0,out.stderr)
const cases=JSON.parse(out.stdout) as {start:number;script:number[];states:{pointer:number;x:number;y:number;delay:number;animation:number}[]}[]
let ticks=0
for(const c of cases){
 const motion=new C64Motion(c.start,100,100,80,52,address=>c.script[address-c.start])
 for(const original of c.states){motion.tick();ticks++;assert.deepEqual({pointer:motion.pointer,x:motion.x,y:motion.y,delay:motion.delay,animation:motion.animation},original,`tick ${ticks}`)}
}
console.log(`C64 $75C6 literal motion and $FD delay match ${ticks} actual 6502 ticks; junction and station instructions excluded`)
