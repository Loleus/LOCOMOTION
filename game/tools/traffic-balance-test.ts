import assert from 'node:assert/strict'
import {Engine,STATION_WARNING_SECONDS,STATION_HOLD_SECONDS} from '../src/game/engine/Engine'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
assert.equal(STATION_WARNING_SECONDS,3.94)
assert.equal(STATION_HOLD_SECONDS,3.2)
// Legacy editor-scheduler best-case regression only: routing is ideal and collisions disabled, so
// these numbers are not a claim about a human run or exact Amiga behaviour.
for(const lvl of [1,2]) {
 let completed=0,sum=0,solo=0,gap=0
 const remaining:number[]=[]
 for(let seed=1;seed<=30;seed++) {
  let state=seed;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  const e=new Engine(lvl,0,ev,rnd,{ghost:true});e.sourceTrafficEnabled=false;e.setPhase('running')
  let occupancy=0,ticks=0,soloTicks=0,spawns:number[]=[],seen=0
  for(let t=0;t<2000*60 && e.phase==='running';t++) {
   e.step(1/60);const n=e.liveCount()
   if(e.nextId>seen+1){spawns.push((t+1)/60);seen=e.nextId-1}
   if(n===1)soloTicks++
   occupancy+=n;ticks++
  }
  if(e.delivered>=e.params.orders) { completed++;remaining.push(e.timeLeft) }
  assert.ok(spawns.length>=2)
  gap+=spawns[1]-spawns[0];solo+=soloTicks/60;sum+=occupancy/ticks
 }
 const meanGap=gap/30,meanSolo=solo/30,meanActive=sum/30
 assert.equal(completed,30,`level ${lvl} ideal routing feasible`)
 assert.ok(lvl === 1 ? meanGap>26 && meanGap<29 : meanGap>9 && meanGap<17,`level ${lvl} spawn gap ${meanGap}`)
 assert.ok(meanSolo>10,`level ${lvl} extended single-train periods ${meanSolo}`)
 assert.ok(meanActive<2.5,`level ${lvl} not at max trains continuously ${meanActive}`)
 remaining.sort((a,b)=>a-b)
 console.log({level:lvl,completed,meanGap,meanSolo,meanActive,remainingMin:remaining[0],remainingMedian:remaining[15],remainingMax:remaining.at(-1)})
}
// One deterministic best-case check across every campaign level, to catch
// budgets made impossible solely by spawn frequency and transit time.
import { LEVEL_COUNT } from '../src/game/level'
const failed: string[]=[]
for(let level=1;level<=LEVEL_COUNT;level++) {
 let state=level;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const e=new Engine(level,0,ev,rnd,{ghost:true});e.sourceTrafficEnabled=false;e.setPhase('running')
 for(let i=0;i<2000*60&&e.phase==='running';i++)e.step(1/60)
 if(e.delivered<e.params.orders) failed.push(`${level} (${e.level.name}) ${e.delivered}/${e.params.orders}`)
}
console.log(`Legacy scheduler ideal-route sweep: ${LEVEL_COUNT-failed.length}/${LEVEL_COUNT} complete, failures: ${failed.join(", ")}; real play may be slower`)
