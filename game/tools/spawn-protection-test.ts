import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createCanvas} from '@napi-rs/canvas'
import {Engine} from '../src/game/engine/Engine'
import {drawRobot} from '../src/game/render/robot'
const out=spawnSync('python3',['../tools/c64_spawn_contact_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
const cases=JSON.parse(out.stdout) as {dx:number;before:{states:number[];delays:number[];active:number};states:number[];active:number}[]
for(const c of cases){
 assert.deepEqual(c.before,{states:[2,2],delays:[80,80],active:2})
 const hit=c.dx>=-11&&c.dx<=9
 assert.deepEqual(c.states,hit?[3,3]:[2,2],`6502 newborn collision dx ${c.dx}`)
 assert.equal(c.active,hit?0:2)
}
const events={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
function setup(collisionsEnabled:boolean){
 const e=new Engine(1,0,events,()=>.8,{infiniteTime:true,collisionsEnabled});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 assert.ok(e.spawnRobot());const r=e.robots[0];assert.ok((r.holdT??0)>0)
 const q={...r,id:r.id+1,t:r.t+0.1};e.robots.push(q)
 return e
}
const e=setup(true);e.step(1/60)
assert.equal(e.crashes,1,'two newly materialised robots collide during the station hold')
// A robot already approaching B contacts a new robot on the very step its
// warning expires. Neither can wait for the station hold or departure.
const arrival=new Engine(1,0,events,()=>.8,{infiniteTime:true});arrival.setPhase('running');arrival.sourceTrafficEnabled=false;arrival.spawnTimer=1e6
assert.ok(arrival.spawnRobot());const incoming=arrival.robots[0],home=incoming.home
const origin=incoming.from;incoming.from=incoming.to;incoming.to=origin;incoming.t=.6;incoming.holdT=0;incoming.dest=-1
arrival.pendingEntries.push({station:home,remaining:0,total:1})
arrival.step(1/60)
assert.equal(arrival.crashes,1,'incoming robot can collide as the new robot materializes')
const trainer=setup(false);trainer.step(1/60)
assert.equal(trainer.crashes,0,'collision trainer still disables collision')
;(globalThis as any).document={createElement:()=>createCanvas(1,1)}
const r=setup(true).robots[0]
function image(time:number){
 const cv=createCanvas(160,160),ctx=cv.getContext('2d');ctx.scale(4,4)
 drawRobot(ctx as unknown as CanvasRenderingContext2D,r,20,20,1,0,1,time)
 assert.equal(ctx.globalAlpha,1)
 return Buffer.from(ctx.getImageData(0,0,160,160).data)
}
assert.deepEqual(image(0),image(.6),'newborn robot is fully visible and does not blink')
console.log('Original $6AE5/$70CF: newly created trains have no collision immunity; HD collisions and visibility match the rule')
