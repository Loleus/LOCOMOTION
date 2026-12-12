import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {buildGraph} from '../src/game/level'
const out=spawnSync('python3',['../tools/c64_phase_order_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={kind:'spawn'|'delivery';before:boolean;counter:number;time:number;active:number;delivered:number}
const rows=JSON.parse(out.stdout) as Row[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(const c of rows){
 const e=new Engine(1,0,ev,()=>0,{ghost:true});e.setPhase('running');e.sourceTrafficEnabled=false;e.spawnTimer=1e6
 // Two 60 Hz frames place us at 0.0333 s, just before the 0.040 s
 // A1 logic boundary. The next web step ends at 0.050 s.
 e.step(1/60);e.step(1/60)
 ;(e as unknown as {clockCounter:number}).clockCounter=0
 const delay=c.before?.003:.012
 if(c.kind==='spawn')e.pendingEntries.push({station:1,remaining:delay,total:1})
 else {
  assert.ok(e.spawnRobot());const r=e.robots[0],station=e.level.stations[r.dest].vertex,edge=station.edges[0]
  r.edge=edge;r.to=station;r.from=edge.a===station?edge.b:edge.a;r.t=1-r.speed*delay;r.holdT=0
 }
 e.step(1/60)
 assert.deepEqual({counter:(e as unknown as {clockCounter:number}).clockCounter,time:e.timeLeft,active:e.liveCount(),delivered:e.delivered},
  {counter:c.counter,time:c.time,active:c.active,delivered:c.delivered},`${c.kind}, event ${c.before?'before':'after'} boundary`)
}
// Preserve the interpolator's start position and bend when a turn happens in
// the first PAL slice and the same 60 Hz step has a second slice.
{
 const center=[1.5,1.5],a=[.5,1.5],b=[1.5,.5]
 const graph=buildGraph(-1,{name:'U:phase-curve',W:3,H:3,tiles:[],edges:[[...a,...center,...b]],junctions:[],crossings:[],deadends:[],stations:[a as [number,number],b as [number,number]]})
 const e=new Engine(1,0,ev,()=>.8,{ghost:true,infiniteTime:true});e.setPhase('running');e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.step(1/60);e.step(1/60)
 assert.ok(e.spawnRobot());e.level=graph
 const r=e.robots[0],v=graph.vertices.find(v=>v.px===36&&v.py===36)!,start=graph.stations[0].vertex
 r.edge=start.edges[0];r.from=start;r.to=v;r.t=.997;r.dest=-1;r.holdT=0;r.bendN=0;r.previousVertex=undefined
 const startX=r.from.px+(r.to.px-r.from.px)*r.t,startY=r.from.py+(r.to.py-r.from.py)*r.t
 e.step(1/60)
 assert.equal(r.from,v);assert.equal(r.bendN,1);assert.equal(r.b1x,v.px);assert.equal(r.b1y,v.py)
 assert.equal(r.rpX,startX);assert.equal(r.rpY,startY)
}
// Splitting an outer frame must not duplicate the public onTick callback.
{
 let ticks=0
 const e=new Engine(1,0,{...ev,onTick(){ticks++}},()=>.8,{ghost:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 e.step(.03);e.step(1/60);assert.equal(ticks,2)
 e.step(.1);assert.equal(ticks,3)
}
// Pauses do not move the boundary; resuming preserves its phase.
{
 const e=new Engine(1,0,ev,()=>.8,{ghost:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running');e.step(.03)
 const phase=(e as unknown as {clockTickElapsed:number}).clockTickElapsed
 e.setPhase('paused');e.step(20);assert.equal((e as unknown as {clockTickElapsed:number}).clockTickElapsed,phase)
 e.setPhase('running');e.step(.01);assert.ok(Math.abs((e as unknown as {clockTickElapsed:number}).clockTickElapsed)<1e-8)
}
console.log('6502 creation/delivery before and after clock: HD samples correct PAL boundary; curve interpolation and pause phase preserved')
