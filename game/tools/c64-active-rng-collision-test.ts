import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import type {Robot} from '../src/game/engine/types'
const out=spawnSync('python3',['../tools/c64_active_rng_collision_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={initial:number;reads:{address:number;value:number;active:number}[];after:number}
const rows=JSON.parse(out.stdout) as Row[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
type Intern={readC64RandomMemory(a:number,d:number,f:()=>number):number;crash(a:Robot,b:Robot):void;trafficNextRandom:()=>number}
for(const row of rows){
 const e=new Engine(46,0,ev,()=>.25,{ghost:true,infiniteTime:true,trafficBootstrapRaw:true});e.setPhase('running')
 for(let i=0;i<row.initial;i++)assert.ok(e.spawnRobot())
 const intern=e as unknown as Intern
 const bots=[...e.robots]
 for(let i=0;i<bots.length;i+=2)intern.crash(bots[i],bots[i+1])
 const observed:number[]=[]
 intern.trafficNextRandom=()=>{const v=intern.readC64RandomMemory(0x6c25,3,()=>{throw Error('fallback')});observed.push(v);return v}
 const p=e.traffic!.spawner;p.timer=127
 e.step(.06)
 assert.deepEqual(observed,row.reads.map(r=>r.active),`${row.initial} collision ordering`)
 assert.equal(intern.readC64RandomMemory(0x6c25,3,()=>0),row.after)
}
// Before $70CF, $6AB3 must also see the still-active collision pairs.
{
 const e=new Engine(46,0,ev,()=>.25,{ghost:true,infiniteTime:true,trafficBootstrapRaw:true});e.setPhase('running')
 for(let i=0;i<4;i++)assert.ok(e.spawnRobot())
 const intern=e as unknown as Intern,bots=[...e.robots]
 intern.crash(bots[0],bots[1]);intern.crash(bots[2],bots[3])
 let seen=-1
 const p=e.traffic!.spawner;p.timer=0;p.counters.splice(0,6,1,100,100,100,100,100);p.warnings.fill(0)
 ;(p as unknown as {randomByte:()=>number}).randomByte=()=>{seen=intern.readC64RandomMemory(0x6c25,3,()=>0);return 128}
 intern.trafficNextRandom=()=>0
 e.step(.06)
 assert.equal(seen,4,'scheduler draw precedes both collision draws')
}
console.log('Original $70CF RNG reads and HD active count agree for 2/4/6 colliding trains; scheduler-before-collision order checked')
