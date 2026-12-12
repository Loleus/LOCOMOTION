import assert from 'node:assert/strict'
import { Engine } from '../src/game/engine/Engine'
import { buildGraph } from '../src/game/level'
import { robotCurvePosition } from '../src/game/render/robotPath'
import { curveBodyOverlap } from '../src/game/engine/collisions'
import type { Robot } from '../src/game/engine/types'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const directions = [[-1,0,0,-1], [0,-1,1,0], [1,0,0,1], [0,1,-1,0]]
for (const [ax,ay,bx,by] of directions) {
const graph=buildGraph(-1,{name:'U:curve-test',W:3,H:3,tiles:[],edges:[[1.5+ax,1.5+ay,1.5,1.5,1.5+bx,1.5+by]],junctions:[],crossings:[],deadends:[],stations:[[1.5+ax,1.5+ay],[1.5+bx,1.5+by]]})
const e=new Engine(1,0,ev,()=>.8,{infiniteTime:true});assert.ok(e.spawnRobot())
const template=e.robots[0], v=graph.vertices.find(v=>v.deg===2)!, [ea,eb]=v.edges
function incoming(edge:typeof ea,id:number):Robot {const from=edge.a===v?edge.b:edge.a;return {...template,id,edge,from,to:v,t:.5,dest:-1,holdT:0,hasDeparted:true,dead:false,state:'run',committed:false,forcedExit:undefined,previousVertex:undefined,justSpawned:false,bendN:0,rpX:from.px+(v.px-from.px)*.5,rpY:from.py+(v.py-from.py)*.5}}
const a=incoming(ea,1), b=incoming(eb,2);e.level=graph;e.robots=[a,b];e.sourceTrafficEnabled=false;e.spawnTimer=1000;e.setPhase('running')
let previousOverlap=-Infinity, first=0
for(let i=0;i<300 && !e.crashes;i++) {
 const pa=robotCurvePosition(graph,a),pb=robotCurvePosition(graph,b)
 assert.ok(pa.curved && pb.curved)
 const distance=Math.hypot(pa.x-pb.x,pa.y-pb.y)
 if(i===0) first=distance
 const overlap=curveBodyOverlap(graph,a,b).overlap
 assert.ok(overlap<0,`no crash yet while bodies have gap: ${overlap}`)
 previousOverlap=overlap;e.step(1/60)
}
assert.equal(e.crashes,1,'opposing trains collide on curve')
const pa=robotCurvePosition(graph,a),pb=robotCurvePosition(graph,b)
const last=Math.hypot(pa.x-pb.x,pa.y-pb.y)
const overlap=curveBodyOverlap(graph,a,b).overlap
assert.ok(first>12 && previousOverlap<0 && overlap>=0 && overlap<0.5 && last>8,`edge contact: before=${previousOverlap} overlap=${overlap} centre distance=${last}`)
console.log({first,previousOverlap,overlap,centreDistance:last})
}
// Repeat on the curved active route of a three-way switch; its committed
// route must use the same visible geometry and must not hit early either.
{
 const graph=buildGraph(-2,{name:'U:y-curve',W:3,H:3,tiles:[],edges:[[1.5,.5,1.5,1.5,1.5,2.5],[1.5,1.5,2.5,1.5]],junctions:[[1.5,1.5]],crossings:[],deadends:[],stations:[[1.5,.5],[1.5,2.5],[2.5,1.5]]})
 const j=graph.junctions[0];assert.ok(j)
 j.state=j.pairings.findIndex(pair=>{const [a,b]=pair.map(i=>{const ed=j.vertex.edges[i],v=ed.a===j.vertex?ed.b:ed.a;return {x:v.px-j.vertex.px,y:v.py-j.vertex.py}});return a.x*b.x+a.y*b.y===0})
 assert.ok(j.state>=0,'there is a curved switch route')
 const [ea,eb]=j.pairings[j.state].map(i=>j.vertex.edges[i]),v=j.vertex
 const e=new Engine(1,0,ev,()=>.8,{infiniteTime:true});assert.ok(e.spawnRobot());const template=e.robots[0]
 const make=(edge:typeof ea,exit:typeof ea,id:number):Robot=>{const from=edge.a===v?edge.b:edge.a;return {...template,id,edge,from,to:v,t:.5,dest:-1,holdT:0,hasDeparted:true,dead:false,state:'run',committed:true,forcedExit:exit,previousVertex:undefined,justSpawned:false,bendN:0,rpX:from.px+(v.px-from.px)*.5,rpY:from.py+(v.py-from.py)*.5}}
 const a=make(ea,eb,1),b=make(eb,ea,2);e.level=graph;e.robots=[a,b];e.sourceTrafficEnabled=false;e.spawnTimer=1000;e.setPhase('running')
 for(let i=0;i<300&&!e.crashes;i++) e.step(1/60)
 assert.equal(e.crashes,1,'curved switch collision')
 const pa=robotCurvePosition(graph,a),pb=robotCurvePosition(graph,b)
 const distance=Math.hypot(pa.x-pb.x,pa.y-pb.y)
 const overlap=curveBodyOverlap(graph,a,b).overlap
 assert.ok(distance>8 && overlap>=0 && overlap<.5,`switch edge contact distance=${distance} overlap=${overlap}`)
 console.log('Three-way switch edge contact', {distance,overlap})
}
