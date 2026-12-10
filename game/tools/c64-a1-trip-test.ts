import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
const out=spawnSync('python3',['../tools/c64_a1_trip_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
const original=JSON.parse(out.stdout) as {route:number[][];switches:{x:number;y:number;tile:number}[];firstMoveTick:number;deliveryTick:number;transitions:{tick:number;tile:number}[]}
const events={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const e=new Engine(1,0,events,()=>0,{infiniteTime:true});e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
for(const sw of original.switches){
 const j=e.level.junctions.find(j=>j.vertex.px===(sw.x+.5)*24&&j.vertex.py===(sw.y+.5)*24)
 assert.ok(j,`junction ${sw.x},${sw.y}`)
 const base=e.level.tiles[sw.y][sw.x]
 j.state=base===sw.tile?0:1
}
assert.ok(e.spawnRobot());const r=e.robots[0]
assert.equal(r.home,1);assert.equal(r.dest,0)
let firstMove=-1,delivery=-1
const visited:number[]=[4*13+2], checkpoints:{tile:number;time:number}[]=[]
let previous=r.from
for(let i=1;i<60*40;i++){
 e.step(1/60)
 if(firstMove<0&&r.hasDeparted)firstMove=i/60
 if(r.from!==previous){previous=r.from;visited.push(Math.floor(r.from.py/24)*13+Math.floor(r.from.px/24))}
 if(!r.dead&&r.t>=.5){const tile=Math.floor(r.to.py/24)*13+Math.floor(r.to.px/24);if(!checkpoints.some(c=>c.tile===tile))checkpoints.push({tile,time:i/60})}
 if(e.delivered){delivery=i/60;visited.push(Math.floor(r.to.py/24)*13+Math.floor(r.to.px/24));break}
}
console.log({originalFirst:original.firstMoveTick*2/50,originalDelivery:original.deliveryTick*2/50,webFirst:firstMove,webDelivery:delivery})
assert.ok(delivery>0,'HD train reaches destination on the same configured route')
assert.deepEqual(visited,original.route.map(([x,y])=>y*13+x),'same path through every tile')
assert.ok(Math.abs(firstMove-original.firstMoveTick*2/50)<=.04,'first movement within one PAL logic tick')
assert.ok(Math.abs(delivery-original.deliveryTick*2/50)<=.04,'delivery within one PAL logic tick')
for(const orig of original.transitions){
 const hd=checkpoints.find(c=>c.tile===orig.tile)
 assert.ok(hd,`missing tile ${orig.tile}`)
 assert.ok(Math.abs(hd.time-orig.tick*2/50)<=.08,`tile ${orig.tile}: HD ${hd.time}, C64 ${orig.tick*2/50}`)
}
console.log(`A1 B→A: ${original.transitions.length} tile entry times within two PAL ticks; first movement and delivery within one`)


// Turbo advances the same fixed 60 Hz steps at two/four times the real rate.
for(const multiplier of [2,4]){
 const sim=new Engine(1,0,events,()=>0,{infiniteTime:true});sim.sourceTrafficEnabled=false;sim.spawnTimer=1e6;sim.setPhase('running')
 for(const sw of original.switches){
  const j=sim.level.junctions.find(j=>j.vertex.px===(sw.x+.5)*24&&j.vertex.py===(sw.y+.5)*24)!
  j.state=sim.level.tiles[sw.y][sw.x]===sw.tile?0:1
 }
 assert.ok(sim.spawnRobot());sim.cycleSpeed();if(multiplier===4)sim.cycleSpeed()
 assert.equal(sim.speedMultiplier,multiplier)
 let wall=0
 for(let frame=0;frame<60*20&&!sim.delivered;frame++){
  for(let step=0;step<sim.speedMultiplier&&!sim.delivered;step++)sim.step(1/60)
  wall=(frame+1)/60
 }
 assert.equal(sim.delivered,1,`${multiplier}x must deliver`)
 assert.ok(Math.abs(wall-delivery/multiplier)<=1/60+1e-8,`${multiplier}x wall time ${wall}`)
}
console.log('Same trip also takes 1/2 and 1/4 real time at 2x and 4x')
