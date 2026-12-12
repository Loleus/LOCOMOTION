import assert from 'node:assert/strict'
import { Engine } from '../src/game/engine/Engine'
import { buildGraph } from '../src/game/level'
import type { Robot } from '../src/game/engine/types'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const graph=buildGraph(-1,{name:'U:blocked-rear',W:6,H:3,tiles:[],edges:[[4.5,1.5,3.5,1.5,2.5,1.5,1.5,1.5],[2.5,1.5,2.5,.5]],junctions:[[2.5,1.5]],crossings:[],deadends:[],stations:[[4.5,1.5],[1.5,1.5],[2.5,.5]]})
const j=graph.junctions[0],v=j.vertex
const east=v.edges.find(e=>(e.a===v?e.b:e.a).px>v.px)!
const eastIndex=v.edges.indexOf(east)
j.state=j.pairings.findIndex(pair=>!pair.includes(eastIndex));assert.ok(j.state>=0)
const e=new Engine(1,0,ev,()=>.8,{infiniteTime:true});assert.ok(e.spawnRobot());const template=e.robots[0];e.level=graph;e.sourceTrafficEnabled=false;e.spawnTimer=1000;e.setPhase('running')
const origin=east.a===v?east.b:east.a
const prev=origin.edges.find(edge=>edge!==east)!,far=prev.a===origin?prev.b:prev.a
const bot=(id:number,edge:typeof east,from:typeof v,to:typeof v,t:number,state:'run'|'blocked'):Robot=>({...template,id,edge,from,to,t,dest:-1,holdT:0,hasDeparted:true,dead:false,state,committed:false,forcedExit:undefined,previousVertex:undefined,justSpawned:false,bendN:0,rpX:from.px+(to.px-from.px)*t,rpY:from.py+(to.py-from.py)*t})
const leader=bot(1,east,origin,v,.083333,'blocked'),follower=bot(2,prev,far,origin,.50,'run')
e.robots=[leader,follower]
const distance=()=>Math.abs((follower.from.px+(follower.to.px-follower.from.px)*follower.t)-(leader.from.px+(leader.to.px-leader.from.px)*leader.t))
assert.ok(distance()>12)
for(let i=0;i<180&&!e.crashes;i++) e.step(1/60)
assert.equal(e.crashes,1,'rear end collision against blocked robot across edge boundary')
assert.equal(leader.state,'blocked','leader never had to restart')
assert.ok(distance()<12.1,`hit at contact: ${distance()}`)
// Already on the same approach, a second train must not wait forever at the
// early switch stop line while the first is blocked further along that edge.
const f=bot(3,east,origin,v,.0,'run'), l=bot(4,east,origin,v,.55,'blocked')
const e2=new Engine(1,0,ev,()=>.8,{infiniteTime:true});e2.level=graph;e2.robots=[l,f];e2.sourceTrafficEnabled=false;e2.spawnTimer=1000;e2.setPhase('running')
for(let i=0;i<240&&!e2.crashes;i++) e2.step(1/60)
assert.equal(e2.crashes,1,'rear end collision on same approach')
assert.equal(l.state,'blocked')
console.log('Follower hits stationary switch-blocked robot on same or adjacent edge, without waiting for leader to move')
const e3=new Engine(1,0,ev,()=>.8,{infiniteTime:true,collisionsEnabled:false});e3.level=graph;e3.robots=[bot(5,east,origin,v,.55,'blocked'),bot(6,east,origin,v,0,'run')];e3.sourceTrafficEnabled=false;e3.spawnTimer=1000;e3.setPhase('running')
for(let i=0;i<240;i++)e3.step(1/60)
assert.equal(e3.crashes,0,'collision OFF trainer still suppresses rear-end collisions')
console.log('Collision OFF trainer still works for blocked rear ends')
