import assert from 'node:assert/strict'
import {Engine,STATION_WARNING_SECONDS} from '../src/game/engine/Engine'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let waitMin=Infinity,waitMax=0
for(let seed=1;seed<=100;seed++) {
 let state=seed, calls=0
 const rnd=()=>{if(calls++===0)return 0;state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const e=new Engine(1,0,ev,rnd,{ghost:true,infiniteTime:true});e.sourceTrafficEnabled=false;e.setPhase('running')
 let first=-1,arrival=-1,secondWarning=-1,second=-1,blink=-1
 for(let i=0;i<90*60&&second<0;i++) {
  e.step(1/60);const t=(i+1)/60
  if(blink<0&&e.pendingEntries.length)blink=t
  if(first<0&&e.robots.length){first=t;assert.equal(e.level.stations[e.robots[0].home].letter,'B');assert.equal(e.robots[0].destLetter,'A')}
  if(arrival<0&&e.delivered>0)arrival=t
  if(first>0&&secondWarning<0&&e.pendingEntries.length)secondWarning=t
  if(e.nextId>=3)second=t
 }
 assert.ok(first>0&&arrival>first&&secondWarning>arrival&&second>secondWarning,`seed ${seed}: ${JSON.stringify({first,arrival,secondWarning,second})}`)
 assert.ok(Math.abs((first-blink)-STATION_WARNING_SECONDS)<.05)
 const wait=secondWarning-arrival;waitMin=Math.min(waitMin,wait);waitMax=Math.max(waitMax,wait)
}
// The opening is not hard-gated on delivery; the game must not deadlock if
// the player stops, misroutes or crashes the first robot.
const stalled=new Engine(1,0,ev,()=>.1,{infiniteTime:true,ghost:true});stalled.sourceTrafficEnabled=false;stalled.setPhase('running')
for(let i=0;i<50*60&&stalled.nextId<3;i++) {stalled.step(1/60);if(stalled.robots[0])stalled.robots[0].holdT=1000}
assert.ok(stalled.nextId>=3,'second robot still appears if first is stuck')
console.log(`Legacy scheduler: 100 A1 first B→A ideal routes finish before next warning; wait ${waitMin.toFixed(2)}–${waitMax.toFixed(2)} s; no deadlock`)
