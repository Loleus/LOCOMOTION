import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine,c64WarningSeconds} from '../src/game/engine/Engine'
import {LEVEL_COUNT} from '../src/game/level'
const oracle=spawnSync('python3',['../tools/c64_warning_duration_oracle.py'],{encoding:'utf8'})
assert.equal(oracle.status,0,oracle.stderr)
for(const c of JSON.parse(oracle.stdout) as {divider:number;frames:number;station:number}[]){
 assert.equal(c.station,0)
 assert.equal(c64WarningSeconds(c.divider/100),c.frames/50,`6502 divider ${c.divider}`)
}
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(let i=1;i<=LEVEL_COUNT;i++){
 let seed=i;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const e=new Engine(i,0,ev,random,{infiniteTime:true,ghost:true});e.setPhase('running');e.sourceTrafficEnabled=false;e.spawnTimer=0
 e.step(1/60);assert.equal(e.pendingEntries.length,1,`level ${i}: warning`)
 const expected=c64WarningSeconds(e.params.tick);let elapsed=0
 while(e.robots.length===0 && elapsed<expected+0.1){e.step(1/60);elapsed+=1/60}
 assert.equal(e.robots.length,1,`level ${i}: spawn`)
 assert.ok(Math.abs(elapsed-expected)<=1/60+1e-8,`level ${i}: ${elapsed} vs ${expected}`)
}
console.log(`Original $6BA0/$6BAF durations match six PAL dividers; HD engine uses same duration on ${LEVEL_COUNT} levels within one web tick`)
