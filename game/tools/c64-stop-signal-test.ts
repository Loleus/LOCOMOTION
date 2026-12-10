import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {buildGraph,buildLevel} from '../src/game/level'
const out=spawnSync('python3',['../tools/c64_stop_signal_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type State={tile:number;pointer:number;x:number;y:number}
type Row={closed:number;open:number;entry:number;blocked:State;retry:State;opened:State;closedAfterEntry:State}
const rows=JSON.parse(out.stdout) as Row[]
assert.equal(rows.length,4)
for(const c of rows){
 assert.equal(c.blocked.pointer,0);assert.deepEqual(c.retry,c.blocked)
 assert.equal(c.opened.tile,c.open);assert.ok(c.opened.pointer>0)
 assert.equal(Math.abs(c.opened.x-c.blocked.x)+Math.abs(c.opened.y-c.blocked.y),1)
 assert.equal(c.closedAfterEntry.tile,c.closed);assert.ok(c.closedAfterEntry.pointer>0)
 assert.equal(Math.abs(c.closedAfterEntry.x-c.opened.x)+Math.abs(c.closedAfterEntry.y-c.opened.y),1)
}
// Authentic J2 board is used by J2, J5 and J8.
for(const level of [83,86,89]){
 const graph=buildLevel(level-1),v=graph.vertices.find(v=>v.px===5.5*24&&v.py===3.5*24)!
 assert.equal(graph.tiles[3][5],27);assert.equal(v.deg,2);assert.ok(v.junctionIdx>=0)
 const j=graph.junctions[v.junctionIdx];assert.deepEqual(j.pairings,[[-1,-1],[0,1]])
}
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
// Both horizontal and vertical directions, initially closed and open.
for(const tile of [25,26,27,28])for(const incoming of [0,1]){
 const horizontal=tile<27
 const center=[1.5,1.5],a=horizontal?[.5,1.5]:[1.5,.5],b=horizontal?[2.5,1.5]:[1.5,2.5]
 const tiles=Array.from({length:3},()=>[0,0,0]);tiles[1][1]=tile
 const graph=buildGraph(-1,{name:`U:signal-${tile}`,W:3,H:3,tiles,edges:[[...a,...center,...b]],junctions:[],crossings:[],deadends:[],stations:[a as [number,number],b as [number,number]]})
 const v=graph.vertices.find(v=>v.px===36&&v.py===36)!,j=graph.junctions[v.junctionIdx]
 assert.ok(j);assert.equal(j.state,0);assert.equal(j.pairings[0][0]<0,tile%2===1)
 // Start closed independent of original initial state.
 j.state=tile%2===1?0:1
 const e=new Engine(1,0,ev,()=>.8,{infiniteTime:true});assert.ok(e.spawnRobot());e.level=graph;e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 const r=e.robots[0],edge=v.edges[incoming];r.edge=edge;r.from=edge.a===v?edge.b:edge.a;r.to=v;r.t=.49;r.dest=-1;r.holdT=0;r.state='run';r.committed=false;r.justSpawned=false
 e.step(1/60);assert.equal(r.state,'blocked');assert.ok(Math.abs(r.t-.5)<1e-9)
 for(let n=0;n<10;n++)e.step(1/60)
 assert.equal(r.state,'blocked');assert.equal(r.t,.5)
 e.toggleJunction(j.idx);e.step(1/60);assert.equal(r.state,'run');assert.ok(r.committed&&r.forcedExit);const forced=r.forcedExit
 const t=r.t;e.toggleJunction(j.idx);e.step(1/60)
 assert.ok(r.t>t);assert.equal(r.forcedExit,forced)
}
// An approaching train must collide with one waiting at a closed signal;
// the signal is not a protective shield or a queue that delays the follower.
{
 const raw={name:'U:rear-signal',W:5,H:3,tiles:[[0,0,0,0,0],[0,0,0,25,0],[0,0,0,0,0]],edges:[[.5,1.5,1.5,1.5,2.5,1.5,3.5,1.5,4.5,1.5]],junctions:[],crossings:[],deadends:[],stations:[[.5,1.5],[4.5,1.5]] as [number,number][]}
 const graph=buildGraph(-1,raw),v=graph.vertices.find(v=>v.px===3.5*24)!,edge=v.edges.find(e=>(e.a===v?e.b:e.a).px<v.px)!
 const from=edge.a===v?edge.b:edge.a
 const e=new Engine(1,0,ev,()=>.8,{infiniteTime:true});assert.ok(e.spawnRobot());e.level=graph;e.sourceTrafficEnabled=false;e.spawnTimer=1e6;e.setPhase('running')
 const template=e.robots[0],leader={...template,id:1,edge,from,to:v,t:.5,dest:-1,state:'blocked' as const,holdT:0,justSpawned:false},follower={...template,id:2,edge,from,to:v,t:0,dest:-1,state:'run' as const,holdT:0,justSpawned:false}
 e.robots=[leader,follower]
 for(let i=0;i<60&&!e.crashes;i++)e.step(1/60)
 assert.equal(e.crashes,1,'follower hits the stationary train at the closed signal')
}
console.log('6502 stop signals 25–28: closed routes block both entries, opening retries immediately, committed train continues after closing; HD matches all directions; J2/J5/J8 wired')
