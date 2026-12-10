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
  assert.equal(r.home,home);assert.notEqual(r.dest,home)
  assert.equal(r.dest,dest===home?(dest+1)%count:dest)
  assert.equal(r.destLetter,e.level.stations[r.dest].letter)
 }
}
console.log('Original C64 explicitly permits A→A/B→B/C→C; remake safeguard redirects only same-station targets across all 108 levels')
