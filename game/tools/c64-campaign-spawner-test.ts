import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Random} from '../src/game/engine/c64Random'
import {C64Spawner} from '../src/game/engine/c64Spawner'
import {C64Warnings} from '../src/game/engine/c64Warnings'
import {levelMeta} from '../src/game/level'

const out=spawnSync('python3',['../tools/c64_campaign_spawner_oracle.py'],{encoding:'utf8',maxBuffer:80*1024*1024})
assert.equal(out.status,0,out.stderr)
type Initial={interval:number;cap:number;divider:number;counters:number[];pointer:number;a:number;b:number}
type Row=[number[][],number,number,number,number,number[],number[],number,number,number,number,number]
const cases=JSON.parse(out.stdout) as {name:string;init:Initial;trace:Row[]}[]
assert.equal(cases.length,108)
let creations=0,overlaps=0,selfDestinations=0,changedDestination=0
for(const [index,c] of cases.entries()){
 const init=c.init
 assert.equal(levelMeta(index+1).maxRobots,init.cap,c.name)
 assert.equal(Math.round(levelMeta(index+1).tick!*100),init.divider,c.name)
 assert.equal(levelMeta(index+1).spawnInterval,init.interval,c.name)
 let liveByte=0
 const rng=new C64Random(init.pointer,init.a,init.b,()=>liveByte)
 const spawner=new C64Spawner(init.interval,init.counters,init.cap,()=>rng.next())
 const warnings=new C64Warnings(spawner.warnings),slotDest:(number|null)[]=Array(init.cap).fill(null)
 const warningDestination:(number|null)[]=init.counters.map(()=>null)
 let active=0,logicTimer=init.divider
 for(const [frame,expected] of c.trace.entries()){
  liveByte=expected[10]
  const released=expected[11]
  if(released>=0){assert.notEqual(slotDest[released],null);slotDest[released]=null;active--;spawner.reserved--}
  const created:number[][]=[]
  warnings.frame(station=>{
   const slot=slotDest.indexOf(null)
   if(slot>=0){slotDest[slot]=spawner.destination;active++;created.push([slot,spawner.destination]);creations++;if(station===spawner.destination)selfDestinations++;if(warningDestination[station]!==spawner.destination)changedDestination++;warningDestination[station]=null}
  })
  if(--logicTimer===0){
   logicTimer=init.divider
   const before=[...spawner.warnings]
   spawner.step();warnings.logicTick()
   for(let i=0;i<before.length;i++)if(before[i]===0 && spawner.warnings[i]>0)warningDestination[i]=spawner.destination
  }
  if(spawner.warnings.filter(Boolean).length>1)overlaps++
  const actual:Row=[created,spawner.timer,spawner.destination,spawner.reserved,active,spawner.counters,spawner.warnings,rng.pointer,rng.counterA,rng.counterB,liveByte,released]
  assert.deepEqual(actual,expected,`${c.name} frame ${frame}`)
 }
}
assert.ok(overlaps>0 && selfDestinations>0 && changedDestination>0)
console.log(`108 levels × 2500 frames match original initialization, RNG, scheduling, warnings and real materialization; ${creations} trains, ${overlaps} frames with overlapping warnings, ${selfDestinations} same-station destinations, ${changedDestination} destination changes during warning (artificial seeds). Synthetic releases; movement/collisions excluded.`)
