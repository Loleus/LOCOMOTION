import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createCanvas} from '@napi-rs/canvas'
import {Engine} from '../src/game/engine/Engine'
import {calculateC64Score} from '../src/game/engine/c64Score'
import {robotSprite} from '../src/game/render/robot'
const out=spawnSync('python3',['../tools/c64_turbo_clock_oracle.py'],{encoding:'utf8',maxBuffer:2*1024*1024})
assert.equal(out.status,0,out.stderr)
type Row={active:number;button:boolean;enabled:boolean;counter:number;turbo:number;time:number;expected:{counter:number;time:number;turbo:number;timeout:boolean}}
const rows=JSON.parse(out.stdout) as Row[]
assert.equal(rows.length,1920)
// The removed EXTRA parcel must not reappear in the shared HD robot sprite.
;(globalThis as any).document={createElement:()=>createCanvas(1,1)}
const robot=robotSprite(210,false,'A')
const robotPixels=robot.getContext('2d')!.getImageData(0,0,robot.width,robot.height).data
let parcelYellow=0,parcelRibbon=0
for(let i=0;i<robotPixels.length;i+=4){
 if(robotPixels[i]===255&&robotPixels[i+1]===211&&robotPixels[i+2]===77)parcelYellow++
 if(robotPixels[i]===138&&robotPixels[i+1]===106&&robotPixels[i+2]===28)parcelRibbon++
}
assert.equal(parcelYellow,0,'no yellow parcel pixels')
assert.equal(parcelRibbon,0,'no parcel ribbon pixels')
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(const [i,c] of rows.entries()){
 const e=new Engine(1,0,ev,()=>.8,{ghost:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 if(c.active){
  assert.ok(e.spawnRobot());const template=e.robots[0];template.holdT=1000
  e.robots=Array.from({length:c.active},(_,j)=>({...template,id:j+1}))
 }
 e.speedMultiplier=c.button&&c.enabled ? (i%2?2:4) : 1
 e.turboCount=c.turbo;e.timeLeft=c.time
 ;(e as unknown as {clockCounter:number}).clockCounter=c.counter
 e.step(.04)
 const actual={counter:(e as unknown as {clockCounter:number}).clockCounter,time:e.timeLeft,turbo:e.turboCount,timeout:e.phase==='resolving'}
 assert.deepEqual(actual,c.expected,JSON.stringify(c))
}
// Count only during active turbo; paused, idle and infinite-time trainer do not accrue.
const e=new Engine(1,100,ev,()=>.8,{ghost:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running');e.speedMultiplier=4
for(let i=0;i<100;i++)e.step(.04)
assert.equal(e.turboCount,0,'no active trains')
assert.ok(e.spawnRobot());e.robots[0].holdT=10000
e.setPhase('paused');for(let i=0;i<100;i++)e.step(.04);assert.equal(e.turboCount,0)
e.setPhase('running');e.setTrainers(true,true);for(let i=0;i<100;i++)e.step(.04);assert.equal(e.turboCount,0)
e.setTrainers(false,true);for(let i=0;i<50;i++)e.step(.04);assert.equal(e.turboCount,1)
e.speedMultiplier=1;for(let i=0;i<50;i++)e.step(.04);assert.equal(e.turboCount,1)
// Each mode changes simulation rate in useGameLoop, not the per-underflow
// award: after equal SIMULATED time, all level-dependent rates have identical counts.
for (const speed of [2,3,4,5] as const) {
 const x=new Engine(1,0,ev,()=>.8,{ghost:true});x.sourceTrafficEnabled=false;x.spawnTimer=1e6;x.setPhase('running');x.speedMultiplier=speed
 assert.ok(x.spawnRobot());x.robots[0].holdT=1000
 for(let realFrame=0;realFrame<120;realFrame++)for(let sim=0;sim<speed;sim++)x.step(1/60)
 assert.equal(x.turboCount,speed,`2 real seconds at ${speed}x`)
 assert.equal(x.timeLeft,145-speed)
}
// Delivery after the final order is removed but cannot add another delivery.
{
 const x=new Engine(1,0,ev,()=>.8,{ghost:true,infiniteTime:true});x.sourceTrafficEnabled=false;x.spawnTimer=1e6;x.setPhase('running');x.params.orders=1
 assert.ok(x.spawnRobot());const a=x.robots[0],station=x.level.stations[a.dest].vertex,edge=station.edges[0]
 a.edge=edge;a.from=edge.a===station?edge.b:edge.a;a.to=station;a.t=.999;a.holdT=0
 const b={...a,id:a.id+1};x.robots.push(b);x.step(1/60)
 assert.equal(x.delivered,1);assert.equal(x.liveCount(),0)
}
// Drive the real delivery -> resolving -> callback path; score is accumulated
// only at result time using the original C64 scoring components.
{
 let summary:any
 const x=new Engine(1,100,{...ev,onLevelClear(s){summary=s}},()=>.8,{ghost:true})
 x.sourceTrafficEnabled=false;x.spawnTimer=1e6;x.params.orders=1;x.timeLeft=74;x.crashesLeft=8;x.turboCount=9;x.setPhase('running')
 assert.ok(x.spawnRobot());const a=x.robots[0],station=x.level.stations[a.dest].vertex,edge=station.edges[0]
 a.edge=edge;a.from=edge.a===station?edge.b:edge.a;a.to=station;a.t=.999;a.holdT=0
 x.step(1/60);assert.equal(x.delivered,1);assert.equal(x.score,100);assert.equal(x.phase,'resolving')
 for(let i=0;i<80;i++)x.step(1/60)
 assert.equal(x.phase,'levelclear')
 assert.deepEqual(summary,calculateC64Score({success:true,time:74,crashes:8,delivered:1,turbo:9,prior:100}))
 assert.equal(x.score,345)
}
// Actual result integration, including failure and practice, from recorded inputs.
for(const success of [false,true])for(const scoring of [false,true]){
 let summary:any,gameOver=-1
 const x=new Engine(1,123,{...ev,onLevelClear(s){summary=s},onGameOver(s){gameOver=s}},()=>.8,{scoring})
 x.delivered=3;x.crashesLeft=8;x.timeLeft=74;x.turboCount=9
 const internal=x as unknown as {pendingResult:'levelclear'|'gameover';finishPendingResult():void}
 internal.pendingResult=success?'levelclear':'gameover';internal.finishPendingResult()
 const expected=calculateC64Score({success,time:74,crashes:8,delivered:3,turbo:9,prior:123})
 assert.equal(x.score,scoring?expected.cumulative:123)
 if(success)assert.deepEqual(summary,expected);else assert.equal(gameOver,x.score)
}
console.log('1920 original clock cases match HD turbo counter; level-dependent speeds, pause, trainer, success/failure scoring and practice verified')
