import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64Random} from '../src/game/engine/c64Random'
const out=spawnSync('python3',['../tools/c64_live_game_rng_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={phase:string;time:number;remaining:number;crashes:number;values:number[]}
const rows=JSON.parse(out.stdout) as Row[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const e=new Engine(1,0,ev,()=>.5,{ghost:true,trafficBootstrapRaw:true})
type Intern={readC64RandomMemory(a:number,d:number,f:()=>number):number;trafficDrawingBeforeMotion:boolean;trafficDeferredCountedDeliveries:number}
const intern=e as unknown as Intern
const addresses=[0x6c19,0x6c1a,0x6c1f,0x6c20,0x6c21]
for(const row of rows){
 e.timeLeft=row.time;e.crashesLeft=row.crashes;e.delivered=e.params.orders-row.remaining
 const actual=addresses.map(a=>new C64Random(a,0x53,0xa7,address=>intern.readC64RandomMemory(address,2,()=>{throw Error('fallback')})).next())
 assert.deepEqual(actual,row.values,row.phase)
}
// A smooth delivery occurs just before a PAL boundary in HD. The original
// scheduler runs before the source movement/delivery routine on that tick.
const x=new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficBootstrapRaw:true});x.setPhase('running')
assert.ok(x.spawnRobot());const bot=x.robots[0],v=x.level.stations[bot.dest].vertex,edge=v.edges[0]
bot.edge=edge;bot.from=edge.a===v?edge.b:edge.a;bot.to=v;bot.t=.999;bot.holdT=0
const xi=x as unknown as Intern
const p=x.traffic!.spawner;p.timer=0;p.counters.splice(0,p.counters.length,...p.counters.map((_,i)=>i===0?1:100));p.warnings.fill(0)
let values:number[]=[]
;(p as unknown as {randomByte:()=>number}).randomByte=()=>{values=[0x6c19,0x6c24,0x6c25,0x6c1b,0x6c1c,0x6c1d,0x6c1e].map(a=>xi.readC64RandomMemory(a,2,()=>0));return 128}
x.step(.04)
assert.equal(x.delivered,1)
const order=spawnSync('python3',['../tools/c64_delivery_rng_order_oracle.py'],{encoding:'utf8'})
assert.equal(order.status,0,order.stderr)
const expected=JSON.parse(order.stdout) as {address:number;scheduler:number;after:number;nextFrame:number}[]
assert.deepEqual(values,expected.map(r=>r.scheduler),'scheduler reads before same-tick delivery')
assert.deepEqual(expected.map(r=>xi.readC64RandomMemory(r.address,2,()=>0)),expected.map(r=>r.after),'later reads see completed delivery and previous HUD digits')
x.step(.02)
assert.deepEqual(expected.map(r=>xi.readC64RandomMemory(r.address,2,()=>0)),expected.map(r=>r.nextFrame),'next PAL frame refreshes HUD digits')
console.log(`${rows.length*addresses.length} real $7002/$7559/$7053/$71F1 reads match live HD counters; same-tick delivery ordering verified`)
