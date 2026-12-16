import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64_STRAIGHT_TICKS,C64_CURVE_TICKS} from '../src/game/engine/c64CurvePace'
import {buildGraph} from '../src/game/level'
import {robotCurvePosition} from '../src/game/render/robotPath'
const out=spawnSync('python3',['../tools/c64_tile_duration_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
const rows=JSON.parse(out.stdout) as {tile:number;entry:number;ticks:number}[]
assert.equal(rows.length,48)
for(const row of rows)assert.equal(row.ticks,[1,2,3,5,7,9,11,13,15,17,19,20].includes(row.tile)?C64_STRAIGHT_TICKS:C64_CURVE_TICKS,`tile ${row.tile}, entry ${row.entry}`)
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const dirs=[[0,-1],[1,0],[0,1],[-1,0]]
for(const sourceTraffic of [false,true])for(const incoming of dirs)for(const outgoing of dirs){
 if(incoming[0]*outgoing[0]+incoming[1]*outgoing[1]!==0)continue
 const center=[1.5,1.5],a=[center[0]+incoming[0],center[1]+incoming[1]],b=[center[0]+outgoing[0],center[1]+outgoing[1]]
 const graph=buildGraph(-1,{name:'U:curve-pace',W:3,H:3,tiles:[],edges:[[...a,...center,...b]],junctions:[],crossings:[],deadends:[],stations:[a as [number,number],b as [number,number]]})
 const e=new Engine(1,0,ev,()=>.8,{infiniteTime:true,ghost:true});assert.ok(e.spawnRobot());e.level=graph;e.sourceTrafficEnabled=sourceTraffic;e.spawnTimer=1e6;e.traffic!.spawner.timer=127;e.setPhase('running')
 const va=graph.stations[0].vertex,vb=graph.stations[1].vertex,centerV=graph.vertices.find(v=>v.px===36&&v.py===36)!
 const r=e.robots[0];r.edge=va.edges[0];r.from=va;r.to=centerV;r.t=.5;r.dest=-1;r.holdT=0;r.previousVertex=undefined
 let elapsed=0,maxStep=0,p=robotCurvePosition(graph,r)
 while(!(r.from===centerV&&r.to===vb&&r.t>=.5)&&elapsed<2){
  e.step(1/60);elapsed+=1/60
  const q=robotCurvePosition(graph,r);maxStep=Math.max(maxStep,Math.hypot(q.x-p.x,q.y-p.y));p=q
 }
 const target=C64_CURVE_TICKS*2/50
 assert.ok(Math.abs(elapsed-target)<=2/60+1e-8,`curve ${incoming}→${outgoing}: ${elapsed} vs ${target}`)
 assert.ok(maxStep<1,`smooth HD curve max step ${maxStep}`)
}
console.log('6502: 24 straight / 15 curve ticks across 48 route entries; all 8 smooth HD curves match duration without jumps, with and without source traffic')
