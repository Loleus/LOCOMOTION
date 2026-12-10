import assert from 'node:assert/strict'
import { Engine, c64StraightSpeed, c64StationHoldSeconds } from '../src/game/engine/Engine'
import { LEVEL_COUNT, buildGraph } from '../src/game/level'
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(let level=1;level<=LEVEL_COUNT;level++) {
 const e=new Engine(level,0,ev,()=>.8,{infiniteTime:true}); assert.ok(e.spawnRobot())
 assert.equal(e.robots[0].holdT, c64StationHoldSeconds(e.params.tick), `C64 ${level} station pause`)
 assert.ok(Math.abs(e.robots[0].speed - 50/(Math.round(e.params.tick*100)*24)) < 1e-12, `C64 ${level} straight pace`)
}
assert.ok(Math.abs(c64StraightSpeed(.02)-25/24)<1e-9)
assert.equal(c64StationHoldSeconds(.02),3.2)
assert.equal(c64StationHoldSeconds(.03),4.8)
assert.equal(c64StationHoldSeconds(.04),6.4)
const graph=buildGraph(-1,{name:'U:pace',W:10,H:2,tiles:[],edges:[[.5,.5,1.5,.5,2.5,.5,3.5,.5,4.5,.5,5.5,.5,6.5,.5,7.5,.5,8.5,.5,9.5,.5]],junctions:[],crossings:[],deadends:[],stations:[[.5,.5],[9.5,.5]]})
const e=new Engine(2,0,ev,()=>.8,{infiniteTime:true,ghost:true});assert.ok(e.spawnRobot())
const r=e.robots[0],edge=graph.edges[0];e.level=graph;r.edge=edge;r.from=edge.a;r.to=edge.b;r.t=0;r.dest=-1;r.holdT=0;r.speed=c64StraightSpeed(.02);e.sourceTrafficEnabled=false;e.spawnTimer=1000;e.setPhase('running')
const start=r.from.px+r.t*24
for(let i=0;i<60;i++)e.step(1/60)
const end=r.from.px+(r.to.px-r.from.px)*r.t
assert.ok(Math.abs(end-start-25)<1e-6,`one real second at 1x moves 25 pixels, got ${end-start}`)
assert.deepEqual([e.speedMultiplier,e.cycleSpeed(),e.cycleSpeed(),e.cycleSpeed()],[1,2,4,1])
console.log(`A1/A2 normal speed 25 px/s, all ${LEVEL_COUNT} levels use original PAL divider, uniform train speed`)
