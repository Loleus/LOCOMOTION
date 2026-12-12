import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
const source=spawnSync('python3',['../tools/c64_same_station_oracle.py'],{encoding:'utf8'})
assert.equal(source.status,0,source.stderr)
const rows=JSON.parse(source.stdout) as {origin:number,stationId:number,destination:number,glyphMatches:boolean,moved:boolean,ordersBefore:number,ordersAfter:number,state:number}[]
assert.equal(rows.length,3)
for(const x of rows){assert.equal(x.origin,x.stationId);assert.equal(x.destination,x.origin);assert.ok(x.glyphMatches&&x.moved);assert.equal(x.ordersAfter,x.ordersBefore-1);assert.equal(x.state,1)}
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(let n=1;n<=108;n++){
 const e=new Engine(n,0,ev,()=>.5,{ghost:true});const count=e.level.stations.length
 assert.ok(count>=2,`${n} has at least two stations`)
 const spawn=e as unknown as {spawnRobotAt(home:number,dest:number):boolean}
 for(let home=0;home<count;home++)for(let dest=0;dest<count;dest++){
  e.robots=[];assert.ok(spawn.spawnRobotAt(home,dest));const r=e.robots[0]
  assert.equal(r.home,home);assert.equal(r.dest,dest)
  assert.equal(r.destLetter,e.level.stations[r.dest].letter)
 }
}
// A train assigned its own station is not delivered at creation or while held.
// Inject a later return to the original station; the full route is not modeled here.
for(const row of rows){
 const e=new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 const spawn=e as unknown as {spawnRobotAt(home:number,dest:number):boolean}
 assert.ok(spawn.spawnRobotAt(row.origin,row.origin));const r=e.robots[0]
 for(let i=0;i<80;i++)e.step(.04)
 assert.equal(e.delivered,0);assert.equal(e.liveCount(),1)
 e.step(.04);assert.ok(r.hasDeparted)
 const station=e.level.stations[row.origin].vertex,edge=station.edges[0]
 r.edge=edge;r.from=edge.a===station?edge.b:edge.a;r.to=station;r.t=.999;r.holdT=0;r.justSpawned=false
 e.step(.04);assert.equal(e.delivered,1);assert.equal(e.liveCount(),0)
}
console.log('Original C64 explicitly permits A→A/B→B/C→C; all original destination choices are preserved across 108 levels')
