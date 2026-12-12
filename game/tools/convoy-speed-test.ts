import assert from 'node:assert/strict'
import { Engine, c64StraightSpeed } from '../src/game/engine/Engine'
import { buildGraph, LEVEL_COUNT } from '../src/game/level'
import type { Robot } from '../src/game/engine/types'
const events = { onDeliver() {}, onCrash() {}, onTick() {}, onLevelClear() {}, onGameOver() {} }
let checked = 0
for (let level=1;level<=LEVEL_COUNT;level++) {
 let seed=level; const rnd=()=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
 const e=new Engine(level,0,events,rnd,{infiniteTime:true})
 for(let i=0;i<15;i++) e.spawnRobot()
 assert.ok(e.robots.length >= 3, `level ${level}: enough random spawns`)
 for(const r of e.robots) assert.equal(r.speed,c64StraightSpeed(e.params.tick),`level ${level}: common speed`)
 checked+=e.robots.length
}
// Two moving trains share a straight, cross several vertex boundaries, and
// retain a safe distance without using ghost mode or disabling collisions.
const graph=buildGraph(-1,{name:'U:convoy',W:10,H:2,tiles:[],edges:[[.5,.5,1.5,.5,2.5,.5,3.5,.5,4.5,.5,5.5,.5,6.5,.5,7.5,.5,8.5,.5,9.5,.5]],junctions:[],crossings:[],deadends:[],stations:[[.5,.5],[9.5,.5]]})
const e=new Engine(1,0,events,()=>.8,{infiniteTime:true})
assert.ok(e.spawnRobot())
const template=e.robots[0], edge=graph.edges[0],from=edge.a,to=edge.b
function bot(id:number,t:number):Robot{return {...template,id,edge,from,to,t,dest:-1,holdT:0,dead:false,state:'run',committed:false,forcedExit:undefined,previousVertex:undefined,justSpawned:false,rpX:from.px+(to.px-from.px)*t,rpY:from.py}}
e.level=graph;e.robots=[bot(1,.1),bot(2,.8)];e.sourceTrafficEnabled=false;e.spawnTimer=1000;e.setPhase('running')
const x=(r:Robot)=>r.from.px+(r.to.px-r.from.px)*r.t
const gap=x(e.robots[1])-x(e.robots[0]);let crossings=0
for(let i=0;i<6*60;i++) {
 e.step(1/60)
 assert.equal(e.crashes,0,`convoy crashed at tick ${i}`)
 assert.equal(e.robots.length,2)
 assert.ok(Math.abs((x(e.robots[1])-x(e.robots[0]))-gap)<1e-6,`gap changed at tick ${i}`)
 if(e.robots[0].from!==from)crossings++
}
assert.ok(crossings>0,'convoy crossed edge boundaries')
console.log(`Equal speed for ${checked} spawned robots on ${LEVEL_COUNT} levels; safe convoy keeps its gap over multiple edges with collisions enabled`)
