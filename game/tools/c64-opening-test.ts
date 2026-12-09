import assert from 'node:assert/strict'
import {Engine} from '../src/game/engine/Engine'
const events={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const e=new Engine(1,0,events,()=>0.1,{infiniteTime:true,ghost:true}); e.setPhase('running')
let blink=-1,spawn=-1,depart=-1,second=-1,initial=0
for(let i=0;i<2400;i++) { e.step(1/60); const t=(i+1)/60; if(blink<0&&e.pendingEntries.length) blink=t; if(spawn<0&&e.robots.length){spawn=t;initial=e.robots[0].t} if(spawn>0&&depart<0&&e.robots[0]&&e.robots[0].t>initial) depart=t; if(spawn>0&&e.pendingEntries.length){second=t;break} }
assert.ok(blink>1.9&&blink<2.1);assert.ok(spawn-blink>4&&spawn-blink<4.4);assert.ok(depart-spawn>2.9&&depart-spawn<3.1);assert.ok(second-spawn>24&&second-spawn<26)
console.log({blink,spawn,depart,second});
