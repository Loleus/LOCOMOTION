import assert from 'node:assert/strict'
import {Engine,c64StationHoldSeconds} from '../src/game/engine/Engine'
import {LEVEL_COUNT} from '../src/game/level'
const events={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(let level=1;level<=LEVEL_COUNT;level++){
 const e=new Engine(level,0,events,()=>.8,{infiniteTime:true,ghost:true})
 assert.ok(e.spawnRobot());e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 const bot=e.robots[0], t0=bot.t, hold=c64StationHoldSeconds(e.params.tick)
 let elapsed=0
 while(bot.t===t0 && elapsed<hold+0.1){e.step(1/60);elapsed+=1/60}
 assert.ok(bot.t!==t0,`level ${level}: starts moving`)
 // Web simulation uses 60 Hz, so this is not a PAL-phase assertion.
 assert.ok(elapsed>=hold-1e-8 && elapsed<=hold+2/60+1e-8,`level ${level}: ${elapsed} vs ${hold}`)
}
console.log(`Station hold uses 80 C64 logic periods on ${LEVEL_COUNT} levels; movement resumes within two 60 Hz steps`)
