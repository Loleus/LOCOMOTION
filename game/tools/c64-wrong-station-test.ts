import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {buildGraph} from '../src/game/level'
import {robotDrawHeading} from '../src/game/render/robot'
const out=spawnSync('python3',['../tools/c64_wrong_station_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Case={tile:number;correct:boolean;stepsToMarker:number;before:{x:number;y:number;delay:number;pointer:number};after:{x:number;y:number;delay:number;pointer:number;state:number;remaining:number}}
const cases=JSON.parse(out.stdout) as Case[]
assert.equal(cases.length,8)
for(const c of cases){
 assert.equal(c.stepsToMarker,12)
 if(c.correct){assert.equal(c.after.state,1);assert.equal(c.after.remaining,1)}
 else{
  assert.equal(c.after.state,2);assert.equal(c.after.remaining,2)
  assert.equal(c.after.delay,c.before.delay)
  assert.equal(c.after.pointer,c.before.pointer+3)
  assert.equal(Math.abs(c.after.x-c.before.x)+Math.abs(c.after.y-c.before.y),1)
 }
}
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
 const center=[1.5,1.5],station=[center[0]+dx,center[1]+dy]
 const graph=buildGraph(-1,{name:'U:wrong-station',W:3,H:3,tiles:[],edges:[[...center,...station]],junctions:[],crossings:[],deadends:[],stations:[station as [number,number],center as [number,number]]})
 const e=new Engine(1,0,ev,()=>0,{infiniteTime:true,ghost:true});assert.ok(e.spawnRobot());e.level=graph;e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 const r=e.robots[0],target=graph.stations[0].vertex,origin=graph.stations[1].vertex
 r.edge=target.edges[0];r.from=origin;r.to=target;r.t=.999;r.dest=-1;r.holdT=0;r.justSpawned=true;r.previousVertex=undefined
 const incomingAngle=Math.atan2(dy,dx);r.angle=incomingAngle
 const angleError=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
 e.step(1/60)
 assert.equal(r.from,target);assert.equal(r.to,origin);assert.equal(r.t,0)
 assert.ok(Math.abs((r.holdT??0)-2/60)<1e-10,'wrong-station arrival pauses briefly at the station')
 assert.equal(e.delivered,0);assert.ok(!r.dead)
 assert.equal(r.backingUp,true)
 assert.ok(Math.abs((r.backingUpArrivalAngle??0)-incomingAngle)<1e-10,'capture the facing before reversing')
 assert.ok(angleError(robotDrawHeading(r,dx,dy),incomingAngle)<1e-10,'stale arrival-frame tangent must not trigger a one-frame reversal flash')
 assert.ok(angleError(robotDrawHeading(r,-dx,-dy),incomingAngle)<1e-10,'HD sprite must face forward while stopped and then backing away')
 const stoppedWobble=r.wobble
 e.step(1/60)
 assert.ok((r.holdT??0)>0);assert.equal(r.t,0);assert.equal(r.wobble,stoppedWobble,'tread animation freezes during the station pause')
 e.step(1/60)
 assert.equal(r.holdT,0);assert.equal(r.t,0);assert.equal(r.wobble,stoppedWobble,'tread animation stays frozen until movement resumes')
 e.step(1/60)
 assert.ok(r.t>0);assert.ok(r.wobble>stoppedWobble,'tread animation resumes with backward motion')
 // Repeat wrong-station arrivals on the same train. There must be no hit-count
 // limit or one-shot state that makes a later arrival turn normally.
 for(let hit=0;hit<4;hit++){
  r.from=origin;r.to=target;r.edge=target.edges[0];r.t=.999;r.holdT=0;r.justSpawned=true;r.state='run';r.backingUp=true;r.angle=incomingAngle+Math.PI
  e.step(1/60)
  assert.equal(r.from,target);assert.equal(r.to,origin);assert.equal(r.backingUp,true,`wrong-station hit ${hit+1} keeps backing mode`)
  assert.ok(angleError(r.backingUpArrivalAngle??0,incomingAngle+Math.PI)<1e-10,`wrong-station hit ${hit+1} preserves existing facing`)
  assert.ok(angleError(robotDrawHeading(r,dx,dy),incomingAngle+Math.PI)<1e-10,`wrong-station hit ${hit+1} does not flip on the stale tangent`)
 }
 r.angle=0;r.wobble=0;r.holdT=0;r.state='run'
 const reverseX=-dx,reverseY=-dy
 const diagonalX=(reverseX-reverseY)*Math.SQRT1_2,diagonalY=(reverseX+reverseY)*Math.SQRT1_2
 const expectedCurveHeading=Math.atan2(diagonalY,diagonalX)+Math.PI
 assert.ok(angleError(robotDrawHeading(r,diagonalX,diagonalY),expectedCurveHeading)<1e-10,'backing sprite must follow the projected curve tangent, not snap to the stored straight-segment angle')
}
// HD fixes are deliberately not applied to the C64 simulation path.
{
 const origin:[number,number]=[1.5,1.5],target:[number,number]=[2.5,1.5]
 const graph=buildGraph(-1,{name:'U:c64-wrong-station',W:3,H:3,tiles:[],edges:[[...origin,...target]],junctions:[],crossings:[],deadends:[],stations:[target,origin]})
 const e=new Engine(1,0,ev,()=>0,{infiniteTime:true,ghost:true,graphicsMode:'c64'});assert.ok(e.spawnRobot());e.level=graph;e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 const r=e.robots[0],wrong=graph.stations[0].vertex,home=graph.stations[1].vertex
 r.edge=wrong.edges[0];r.from=home;r.to=wrong;r.t=.999;r.dest=-1;r.holdT=0;r.justSpawned=true
 e.step(1/60)
 assert.equal(r.from,wrong);assert.equal(r.to,home);assert.equal(r.backingUp,undefined);assert.equal(r.holdT,0)
}
// The backward-facing state must survive the next ordinary track vertex too;
// otherwise the rover simply turns around one segment later.
{
 const origin:[number,number]=[1.5,2.5],middle:[number,number]=[2.5,2.5],target:[number,number]=[3.5,2.5]
 const graph=buildGraph(-1,{name:'U:wrong-station-chain',W:5,H:5,tiles:[],edges:[[...origin,...middle],[...middle,...target]],junctions:[],crossings:[],deadends:[],stations:[target,origin]})
 const e=new Engine(1,0,ev,()=>0,{infiniteTime:true,ghost:true});assert.ok(e.spawnRobot());e.level=graph;e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 const r=e.robots[0],wrong=graph.stations[0].vertex,home=graph.stations[1].vertex,via=graph.vertices.find(v=>v.stationIdx<0&&v.deg===2)
 assert.ok(via,'the route needs an ordinary vertex between its stations')
 r.edge=wrong.edges.find(edge=>edge.a===via||edge.b===via)!;r.from=via;r.to=wrong;r.t=.999;r.dest=-1;r.holdT=0;r.justSpawned=false;r.angle=0
 e.step(1/60)
 for(let i=0;i<120&&!(r.from===via&&r.to===home);i++)e.step(1/60)
 assert.equal(r.from,via);assert.equal(r.to,home)
 assert.equal(r.backingUp,true,'robot must remain in reverse-facing mode after the intermediate vertex')
 assert.ok(Math.abs(r.angle??0)<1e-6,'robot must keep facing back toward the wrong station while reversing toward home')
}
console.log('Wrong-station retreat preserves HD facing through all directions and the next track vertex')
