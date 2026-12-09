import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import { Engine, SPAWN_PROTECTION_SECONDS, STATION_HOLD_SECONDS } from '../src/game/engine/Engine'
import { contactPass } from '../src/game/engine/collisions'
import { drawRobot } from '../src/game/render/robot'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
;(globalThis as any).document = { createElement: () => createCanvas(1,1) }
const e=new Engine(1,0,ev,()=>.8,{infiniteTime:true});assert.ok(e.spawnRobot())
const r=e.robots[0]
assert.equal(r.spawnGrace, SPAWN_PROTECTION_SECONDS)
assert.equal(r.holdT, STATION_HOLD_SECONDS)
// Speed is the same in simulated seconds at every turbo setting. The margin
// restores approximately the previous distance (1.5s at ~1.015 tiles/s).
const protectedDistance=(SPAWN_PROTECTION_SECONDS-STATION_HOLD_SECONDS)*r.speed
assert.ok(protectedDistance>1.45 && protectedDistance<1.6,`protected distance ${protectedDistance}`)
r.holdT=0
const b={...r,id:r.id+1,holdT:0,spawnGrace:0,t:r.t+0.1}
let hits=0;contactPass([r,b],()=>hits++);assert.equal(hits,0)
r.spawnGrace=0;contactPass([r,b],()=>hits++);assert.equal(hits,1)
function imageInk(grace:number,time:number, departed=true){
 r.spawnGrace=grace; r.hasDeparted=departed
 const cv=createCanvas(160,160),ctx=cv.getContext('2d');ctx.scale(4,4)
 drawRobot(ctx as unknown as CanvasRenderingContext2D,r,20,20,1,0,1,time)
 assert.equal(ctx.globalAlpha,1,'drawing restores caller alpha')
 const data=ctx.getImageData(0,0,160,160).data; let sum=0
 for(let i=3;i<data.length;i+=4) sum+=data[i]
 return sum
}
const sim=new Engine(1,0,ev,()=>.8,{infiniteTime:true,ghost:true})
assert.ok(sim.spawnRobot()); sim.spawnTimer=1000; sim.setPhase('running')
const protectedRobot=sim.robots[0]
for(let i=0;i<400;i++) sim.step(1/60)
assert.ok(protectedRobot.spawnGrace>0, 'protection remains active near the end')
for(let i=0;i<20;i++) sim.step(1/60)
assert.ok(protectedRobot.spawnGrace<=0, 'protection expires after its allotted simulation time')
const low=imageInk(2,0),high=imageInk(2,.6),normal=imageInk(0,0)
assert.equal(imageInk(2,0,false),low,'robot blinks already while standing at the station')
assert.equal(imageInk(2,.2,false),low,'slow blink keeps its phase for half a second')
assert.ok(low<high && high<normal,`sprite alpha low=${low}, high=${high}, normal=${normal}`)
assert.ok(low>0 && high/normal<.9, 'protected sprite remains visible and translucent')
console.log({protectedDistance, duration:SPAWN_PROTECTION_SECONDS, ink:[low,high,normal]})
