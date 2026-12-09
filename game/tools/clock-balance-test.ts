import assert from 'node:assert/strict'
import {Engine} from '../src/game/engine/Engine'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let remaining:number[]=[]
for(let seed=1;seed<=30;seed++){
 let state=seed;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296}
 const e=new Engine(3,0,ev,rnd,{ghost:true});e.setPhase('running')
 for(let i=0;i<600*60&&e.phase==='running';i++)e.step(1/60)
 assert.equal(e.delivered,e.params.orders,'A3 must be achievable under ideal routing')
 remaining.push(e.timeLeft)
}
remaining.sort((a,b)=>a-b)
console.log(`A3 30 ideal-routing/no-collision runs: remaining cycles min=${remaining[0].toFixed(1)}, median=${remaining[15].toFixed(1)}, max=${remaining[29].toFixed(1)}; not a real-player balance guarantee`)
