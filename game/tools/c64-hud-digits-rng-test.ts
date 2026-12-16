import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64Random} from '../src/game/engine/c64Random'
import type {Robot} from '../src/game/engine/types'
const out=spawnSync('python3',['../tools/c64_hud_digits_rng_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={orders:number;crashes:number;digits:number[];values:number[]}
const rows=JSON.parse(out.stdout) as Row[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const e=new Engine(1,0,ev,()=>.5,{ghost:true})
const x=e as unknown as {readC64RandomMemory(a:number,d:number,f:()=>number):number;trafficDisplayedOrders:number;trafficDisplayedCrashes:number}
for(const row of rows){
 x.trafficDisplayedOrders=row.orders;x.trafficDisplayedCrashes=row.crashes
 const addresses=[0x6c1b,0x6c1c,0x6c1d,0x6c1e]
 assert.deepEqual(addresses.map(a=>x.readC64RandomMemory(a,2,()=>{throw Error('fallback')})),row.digits)
 assert.deepEqual(addresses.map(a=>new C64Random(a,0x53,0xa7,addr=>x.readC64RandomMemory(addr,2,()=>0)).next()),row.values)
}
// $6D96 runs before $7053; the display bytes do not change until next frame.
const phase=spawnSync('python3',['../tools/c64_hud_crash_phase_oracle.py'],{encoding:'utf8'})
assert.equal(phase.status,0,phase.stderr)
const original=JSON.parse(phase.stdout) as Record<'before'|'after'|'nextFrame',{remaining:number;digits:number[]}>
const g=new Engine(46,0,ev,()=>.25,{ghost:true,infiniteTime:true,trafficBootstrapRaw:true});g.setPhase('running')
assert.ok(g.spawnRobot());assert.ok(g.spawnRobot())
const z=g as unknown as {readC64RandomMemory(a:number,d:number,f:()=>number):number;crash(a:Robot,b:Robot):void;crashingSlots:{ticksLeft:number}[]}
const state=()=>({remaining:g.crashesLeft,digits:[0x6c1d,0x6c1e].map(a=>z.readC64RandomMemory(a,3,()=>0))})
assert.deepEqual(state(),original.before)
z.crash(g.robots[0],g.robots[1]);for(const slot of z.crashingSlots)slot.ticksLeft=1
g.traffic!.spawner.timer=127
g.step(.06);assert.deepEqual(state(),original.after)
g.step(.02);assert.deepEqual(state(),original.nextFrame)
console.log(`${rows.length*4} original $6D96 decimal digits and $71F1 reads match; source crash cleanup HUD phase matches`)
