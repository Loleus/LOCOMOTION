import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64Random} from '../src/game/engine/c64Random'
import type {Robot} from '../src/game/engine/types'
type Init={interval:number;cap:number;divider:number;counters:number[];pointer:number;a:number;b:number}
type Row=[number[][],number,number,number,number,number[],number[],number,number,number,number,number]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let births=0,self=0,peak=0
for(const seed of [9,180]){
 const out=spawnSync('python3',['../tools/c64_campaign_spawner_oracle.py','--level','46','--frames','15000','--seed',String(seed),'--control','0','--release-period','750','--release-after-full','--include-home'],{encoding:'utf8',maxBuffer:15*1024*1024})
 assert.equal(out.status,0,out.stderr)
 const cases=JSON.parse(out.stdout) as {name:string;init:Init;trace:Row[]}[]
 assert.equal(cases.length,1);const c=cases[0];assert.equal(c.init.cap,6);assert.equal(c.init.counters.length,6)
 let liveByte=0
 const rng=new C64Random(c.init.pointer,c.init.a,c.init.b,()=>liveByte)
 const e=new Engine(46,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficBootstrapRaw:true,trafficRandomByte:()=>rng.next()})
 const traffic=e.traffic!,p=traffic.spawner
 p.counters.splice(0,p.counters.length,...c.init.counters)
 e.setPhase('running');const slots:(Robot|null)[]=Array(c.init.cap).fill(null)
 for(const [frame,row] of c.trace.entries()){
  const [expected,timer,destination,reserved,active,counters,warnings,pointer,a,b,byte,released]=row
  liveByte=byte
  if(released>=0){const bot=slots[released];assert.ok(bot);e.robots=e.robots.filter(r=>r!==bot);slots[released]=null}
  const known=new Set(e.robots);e.step(.02)
  const created:number[][]=[]
  for(const bot of e.robots){
   if(!known.has(bot)){
    const slot=slots.indexOf(null);assert.ok(slot>=0);slots[slot]=bot
    created.push([slot,bot.dest,bot.home]);births++;if(bot.dest===bot.home)self++
   }
   bot.holdT=1e9
  }
  peak=Math.max(peak,active)
  assert.deepEqual(created,expected,`seed ${seed} frame ${frame} births`)
  assert.deepEqual([p.timer,p.destination,e.pendingEntries.length+e.liveCount(),e.liveCount()],
   [timer,destination,reserved,active],`seed ${seed} frame ${frame} state`)
  assert.deepEqual(p.counters,counters);assert.deepEqual(p.warnings,warnings)
  assert.deepEqual([rng.pointer,rng.counterA,rng.counterB],[pointer,a,b])
 }
}
assert.equal(peak,6,'controlled scenarios reach six active trains')
console.log(`F1: 30000 controlled frames match original scheduler and materializations, peak ${peak}, ${births} births, ${self} same station; synthetic releases and injected original RNG bytes, no real-play distribution`)
