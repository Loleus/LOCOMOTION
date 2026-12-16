import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Motion} from '../src/game/engine/c64Motion'
type State={pointer:number;x:number;y:number;delay:number;animation:number;tileIndex:number;entry:number}
type Frame=State & {click:{tile:number;before:number;after:number}|null}
const out=spawnSync('python3',['../tools/c64_station_motion_oracle.py'],{encoding:'utf8',maxBuffer:1024*1024})
assert.equal(out.status,0,out.stderr)
const c=JSON.parse(out.stdout) as {memory:string;initial:State;states:Frame[]}
const memory=Buffer.from(c.memory,'base64')
const s=c.initial,motion=new C64Motion(s.pointer,s.x,s.y,s.delay,s.animation,address=>memory[address],s.tileIndex,s.entry)
let clicks=0
for(const [i,frame] of c.states.entries()) {
 const {click,...expected}=frame
 if(click){
  assert.equal(memory[0x78e5+click.tile],click.before)
  memory[0x78e5+click.tile]=click.after
  clicks++
 }
 motion.tick()
 assert.deepEqual({pointer:motion.pointer,x:motion.x,y:motion.y,delay:motion.delay,animation:motion.animation,tileIndex:motion.tileIndex,entry:motion.entry},expected,`tick ${i+1}`)
}
assert.ok(clicks >= 3,`original click handler toggles several blocked switches: ${clicks}`)
const firstMove=c.states.findIndex(x=>x.x!==s.x||x.y!==s.y)+1
assert.equal(firstMove,81,'B→A original first movement after 80 ticks standing')
console.log(`Actual C64 A1 B→A: first movement on logic tick ${firstMove}; ${c.states.length} movement, track and switch clicks match`)
