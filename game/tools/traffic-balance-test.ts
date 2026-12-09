import assert from 'node:assert/strict'
import {Engine,STATION_WARNING_SECONDS,STATION_HOLD_SECONDS,SPAWN_PROTECTION_SECONDS} from '../src/game/engine/Engine'
import { CLOCK_CYCLES_PER_SIM_SECOND } from '../src/game/engine/types'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
assert.equal(STATION_WARNING_SECONDS,4)
assert.equal(STATION_HOLD_SECONDS,3)
assert.ok(SPAWN_PROTECTION_SECONDS<6.8 && SPAWN_PROTECTION_SECONDS>STATION_HOLD_SECONDS)
assert.ok(CLOCK_CYCLES_PER_SIM_SECOND<.5)
// Best-case traffic probe only: routing is ideal and collisions disabled, so
// these numbers are not a claim about a human run or exact Amiga behaviour.
for(const lvl of [1,2]) {
 let completed=0,sum=0,solo=0,gap=0
 for(let seed=1;seed<=30;seed++) {
  let state=seed;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
  const e=new Engine(lvl,0,ev,rnd,{ghost:true});e.setPhase('running')
  let occupancy=0,ticks=0,soloTicks=0,spawns:number[]=[],seen=0
  for(let t=0;t<e.params.time/CLOCK_CYCLES_PER_SIM_SECOND*60 && e.phase==='running';t++) {
   e.step(1/60);const n=e.liveCount()
   if(e.nextId>seen+1){spawns.push((t+1)/60);seen=e.nextId-1}
   if(n===1)soloTicks++
   occupancy+=n;ticks++
  }
  if(e.delivered>=e.params.orders) completed++
  assert.ok(spawns.length>=2)
  gap+=spawns[1]-spawns[0];solo+=soloTicks/60;sum+=occupancy/ticks
 }
 const meanGap=gap/30,meanSolo=solo/30,meanActive=sum/30
 assert.equal(completed,30,`level ${lvl} ideal routing feasible`)
 assert.ok(meanGap>11 && meanGap<19,`level ${lvl} spawn gap ${meanGap}`)
 assert.ok(meanSolo>10,`level ${lvl} extended single-train periods ${meanSolo}`)
 assert.ok(meanActive<2.5,`level ${lvl} not at max trains continuously ${meanActive}`)
 console.log({level:lvl,completed,meanGap,meanSolo,meanActive})
}
// One deterministic best-case check across every campaign level, to catch
// budgets made impossible solely by spawn frequency and transit time.
import { LEVEL_COUNT } from '../src/game/level'
for(let level=1;level<=LEVEL_COUNT;level++) {
 let state=level;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const e=new Engine(level,0,ev,rnd,{ghost:true});e.setPhase('running')
 for(let i=0;i<(e.params.time/CLOCK_CYCLES_PER_SIM_SECOND+15)*60&&e.phase==='running';i++)e.step(1/60)
 assert.equal(e.delivered,e.params.orders,`level ${level}: ideal run can meet budget`)
}
console.log(`Ideal-route feasibility checked on ${LEVEL_COUNT} levels; real play may be slower`)
