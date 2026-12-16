import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
const out=spawnSync('python3',['../tools/c64_blocked_switch_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
const original=JSON.parse(out.stdout) as {blocked:{tick:number;tile:number;x:number;y:number};wait:number[][];opened:{x:number;y:number;pointer:number};closedAfterEntry:{x:number;y:number;pointer:number}}
assert.equal(original.blocked.tile,52)
assert.ok(original.wait.every(([x,y,p])=>x===original.blocked.x&&y===original.blocked.y&&p===0))
assert.ok(original.opened.pointer>0&&original.closedAfterEntry.pointer>0)
assert.notEqual(original.opened.x,original.blocked.x)
const events={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const e=new Engine(1,0,events,()=>0,{infiniteTime:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
const find=(x:number,y:number)=>e.level.junctions.find(j=>j.vertex.px===(x+.5)*24&&j.vertex.py===(y+.5)*24)!
const first=find(2,3),closed=find(0,4);assert.ok(first&&closed)
first.state=1;closed.state=0
assert.ok(e.spawnRobot());const r=e.robots[0];assert.equal(r.home,1);assert.equal(r.dest,0)
let elapsed=0
for(let i=0;i<60*10&&r.state!=='blocked';i++){e.step(1/60);elapsed+=1/60}
assert.equal(r.state,'blocked')
assert.equal(r.to,closed.vertex)
const x=()=>r.from.px+(r.to.px-r.from.px)*r.t
const y=()=>r.from.py+(r.to.py-r.from.py)*r.t
// Original C64 sprite origin converted to the board coordinate system, not
// copied as a render position: 16 px horizontally and 37 px vertically.
assert.ok(Math.abs(x()-(original.blocked.x-16))<1e-6)
assert.ok(Math.abs(y()-(original.blocked.y-37))<1e-6)
assert.ok(Math.abs(elapsed-original.blocked.tick*2/50)<.08,`blocked ${elapsed} vs original ${original.blocked.tick*2/50}`)
const position=[x(),y()]
for(let i=0;i<30;i++)e.step(1/60)
assert.deepEqual([x(),y()],position,'closed switch does not push or rewind the robot')
// Opening and closing again before the next step must still be blocked.
e.toggleJunction(closed.idx);e.toggleJunction(closed.idx);e.step(1/60)
assert.equal(r.state,'blocked');assert.deepEqual([x(),y()],position)
e.toggleJunction(closed.idx)
e.step(1/60)
assert.ok(r.committed&&r.forcedExit,'opening selects the exit on the next movement step')
const selected=r.forcedExit,oldT=r.t
e.toggleJunction(closed.idx)
e.step(1/60)
assert.ok(r.t>oldT,'train continues even if switch is changed after entry')
assert.equal(r.forcedExit,selected)
console.log('Original $75CA and HD: closed switch stops at tile boundary; retry, opening and committed exit verified')
