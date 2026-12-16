import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
const out=spawnSync('python3',['../tools/c64_station_departure_oracle.py'],{encoding:'utf8',maxBuffer:2*1024*1024})
assert.equal(out.status,0,out.stderr)
type Row={name:string,stations:{station:number,tile:number,tick:number,dx:number,dy:number}[]}
const rows=JSON.parse(out.stdout) as Row[];assert.equal(rows.length,108)
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let checked=0
for(const [idx,row] of rows.entries()){
 const e=new Engine(idx+1,0,ev,()=>.4,{ghost:true,infiniteTime:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e9;e.setPhase('running')
 assert.equal(e.level.stations.length,row.stations.length,row.name)
 const spawn=e as unknown as {spawnRobotAt(home:number,dest:number):boolean}
 for(const original of row.stations){
  e.robots=[];assert.ok(spawn.spawnRobotAt(original.station,(original.station+1)%row.stations.length))
  const r=e.robots[0],t=r.t
  const dx=Math.sign(r.to.px-r.from.px),dy=Math.sign(r.to.py-r.from.py)
  assert.deepEqual([dx,dy],[original.dx,original.dy],`${row.name} station ${original.station}, tile ${original.tile}`)
  const period=Math.round(e.params.tick*100)/50
  for(let tick=0;tick<80;tick++)e.step(period)
  assert.ok(Math.abs(r.t-t)<1e-9,`${row.name} station ${original.station} hold`)
  e.step(period);assert.equal(original.tick,81);assert.ok(r.t>t,`${row.name} station ${original.station} departure`)
  checked++
 }
}
console.log(`${checked} original station departures across 108 levels: hold and all four departure directions match smooth HD engine`)
