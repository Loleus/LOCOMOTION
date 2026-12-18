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
 r.edge=target.edges[0];r.from=origin;r.to=target;r.t=.999;r.dest=-1;r.holdT=0;r.justSpawned=false;r.previousVertex=undefined
 const incomingAngle=Math.atan2(dy,dx);r.angle=incomingAngle
 const expected=r.t+r.speed/60-1
 e.step(1/60)
 assert.equal(r.from,target);assert.equal(r.to,origin);assert.equal(r.holdT,0)
 assert.equal(e.delivered,0);assert.ok(!r.dead)
 assert.equal(r.backingUp,true)
 assert.ok(Math.abs((r.angle??0)-incomingAngle)<1e-10,'wrong-station retreat must preserve the original facing')
 assert.ok(Math.abs(robotDrawHeading(r,-dx,-dy)-(incomingAngle+Math.sin(r.wobble)*0.025))<1e-10,'HD sprite must face forward while moving backwards')
 e.step(1/60)
 assert.ok(Math.abs((r.angle??0)-incomingAngle)<1e-10,'heading must not turn during the backward retreat')
 assert.ok(Math.abs(r.t-expected-r.speed/60)<1e-10,`preserve reverse movement at ${dx},${dy}: ${r.t} vs ${expected+r.speed/60}`)
}
console.log('Wrong-station retreat preserves HD facing while robots move backwards in all four directions')
