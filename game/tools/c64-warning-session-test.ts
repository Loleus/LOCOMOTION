import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64Random} from '../src/game/engine/c64Random'
const out=spawnSync('python3',['../tools/c64_warning_session_oracle.py'],{encoding:'utf8'})
assert.equal(out.status,0,out.stderr)
type Row={ready:number[];before:number[];after:number[];rng:number}
const rows=JSON.parse(out.stdout) as Row[]
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(const row of rows){
 const shared={phase:7,lastStation:9}
 const first=new Engine(46,0,ev,()=>.5,{trafficWarningMemory:shared,trafficBootstrapRaw:true})
 const traffic=first.traffic!
 traffic.spawner.warnings.splice(0,6,...Array.from({length:6},(_,i)=>row.ready.includes(i)?1:0))
 const callbackOrder:number[]=[]
 traffic.frame(station=>{assert.equal(shared.lastStation,station,'source stores station before $6AE5');callbackOrder.push(station)})
 assert.deepEqual(callbackOrder,[...row.ready].sort((a,b)=>b-a))
 assert.deepEqual([shared.phase,shared.lastStation],row.before)
 // A new level/Engine reuses just the two semantic fields; it does not run a CPU.
 const next=new Engine(1,0,ev,()=>.5,{trafficWarningMemory:shared,trafficBootstrapRaw:true})
 assert.deepEqual([next.traffic!.warnings.phase,next.traffic!.warnings.lastStation],row.after)
 const internal=next as unknown as {readC64RandomMemory(a:number,d:number,f:()=>number):number}
 const rng=new C64Random(0x6c10,0x53,0xa7,a=>internal.readC64RandomMemory(a,2,()=>{throw Error('fallback')}))
 assert.equal(rng.next(),row.rng)
}
// Separate sessions/previews have independent state.
const a=new Engine(1,0,ev),b=new Engine(1,0,ev)
a.traffic!.warnings.phase=12
assert.equal(b.traffic!.warnings.phase,2)
console.log(`${rows.length} original $6BAF/full $6909 cases preserve phase and last station; $71F1 reads match across levels`)
