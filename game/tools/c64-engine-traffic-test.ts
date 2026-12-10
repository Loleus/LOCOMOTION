import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64Random} from '../src/game/engine/c64Random'
import type {Robot} from '../src/game/engine/types'
const out=spawnSync('python3',['../tools/c64_campaign_spawner_oracle.py'],{encoding:'utf8',maxBuffer:80*1024*1024})
assert.equal(out.status,0,out.stderr)
type Init={interval:number;cap:number;divider:number;counters:number[];pointer:number;a:number;b:number}
type Row=[number[][],number,number,number,number,number[],number[],number,number,number,number,number]
const cases=JSON.parse(out.stdout) as {name:string;init:Init;trace:Row[]}[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let frames=0,created=0,overlap=0,remapped=0
for(const [idx,c] of cases.entries()){
 let liveByte=0, initDone=false
 const rng=new C64Random(c.init.pointer,c.init.a,c.init.b,()=>liveByte)
 const e=new Engine(idx+1,0,ev,()=>.8,{infiniteTime:true,ghost:true,trafficRandom:()=>initDone?rng.next()/256:0})
 const traffic=e.traffic!;traffic.spawner.counters.splice(0,traffic.spawner.counters.length,...c.init.counters);initDone=true
 e.setPhase('running');const slots:(Robot|null)[]=Array(c.init.cap).fill(null)
 for(const [frame,row] of c.trace.entries()){
  const [expectedCreated,timer,destination,reserved,active,counters,warnings,pointer,a,b,byte,released]=row
  liveByte=byte
  if(released>=0){const bot=slots[released];assert.ok(bot,`${c.name} ${frame} release slot ${released}`);e.robots=e.robots.filter(x=>x!==bot);slots[released]=null}
  const known=new Set(e.robots);e.step(.02)
  const births:number[][]=[], homes:number[]=[]
  for(const bot of e.robots){
   if(!known.has(bot)){const slot=slots.indexOf(null);assert.ok(slot>=0);slots[slot]=bot;births.push([slot,bot.dest]);homes.push(bot.home);created++}
   bot.holdT=1e9 // synthetic releases, not a movement or gameplay test
  }
  const p=traffic.spawner
  const adjusted=expectedCreated.map(([slot,dest],i)=>{
   if(dest===homes[i]) { remapped++; return [slot,(dest+1)%c.init.counters.length] }
   return [slot,dest]
  })
  assert.deepEqual(births,adjusted,`${c.name} ${frame} births (same-station safeguard)`)
  assert.ok(homes.every((home,i)=>births[i][1]!==home))
  assert.equal(p.timer,timer,`${c.name} ${frame} timer`);assert.equal(p.destination,destination,`${c.name} ${frame} destination`)
  assert.deepEqual(p.counters,counters,`${c.name} ${frame} counters`);assert.deepEqual(p.warnings,warnings,`${c.name} ${frame} warnings`)
  assert.equal(e.pendingEntries.length+e.liveCount(),reserved,`${c.name} ${frame} reserved`)
  assert.equal(e.liveCount(),active,`${c.name} ${frame} active`)
  assert.deepEqual([rng.pointer,rng.counterA,rng.counterB],[pointer,a,b],`${c.name} ${frame} RNG`)
  assert.deepEqual(e.pendingEntries.map(p=>p.station).sort((x,y)=>x-y),warnings.flatMap((v,i)=>v?[i]:[]))
  if(e.pendingEntries.length>1)overlap++;frames++
 }
}
assert.ok(remapped>0,'controlled oracle exercises safeguard')
console.log(`HD traffic matches original scheduler for ${frames} controlled PAL frames, ${created} births, ${remapped} intentionally remapped same-station destinations, ${overlap} overlapping-warning frames; synthetic releases, no motion/collisions`)
