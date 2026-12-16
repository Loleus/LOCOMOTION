import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Random} from '../src/game/engine/c64Random'
import {sourceRandomSnapshotByte} from '../src/game/engine/c64RandomSnapshot'
import {sourceBootstrapCounters} from '../src/game/engine/c64TrafficBootstrap'
import {accelerateOpening,MAX_INITIAL_WARNING_FRAMES} from '../src/game/engine/c64Opening'
import {C64Spawner} from '../src/game/engine/c64Spawner'
import {Engine} from '../src/game/engine/Engine'
const out=spawnSync('python3',['../tools/c64_rng_snapshot_oracle.py'],{encoding:'utf8',maxBuffer:2*1024*1024})
assert.equal(out.status,0,out.stderr)
const rows=JSON.parse(out.stdout) as {seed:number,stations:number,values:number[]}[]
for(const row of rows){
 const rng=new C64Random(0x6800+row.seed+row.stations,(row.seed+row.stations)&255,(27+row.stations)&255,address=>sourceRandomSnapshotByte(address,()=>{throw Error('unexpected snapshot fallback')}))
 assert.deepEqual(row.values.map(()=>rng.next()),row.values,`${row.seed}/${row.stations}`)
}
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
for(let level=1;level<=108;level++){
 const ref=new Engine(level,0,ev,()=>.5,{trafficBootstrapRaw:false}),n=ref.level.stations.length,divider=Math.round(ref.params.tick*100),interval=ref.traffic!.spawner.interval
 for(let entropy=0;entropy<256;entropy++){
  const original=sourceBootstrapCounters(n,entropy)
  const opening=accelerateOpening(original,interval,divider)
  const first=Math.min(...opening.counters.map(n=>n||256))
  assert.ok(first*(interval+1)*divider<=MAX_INITIAL_WARNING_FRAMES,`${level}/${entropy}`)
  // Skipping idle attempts must equal executing the real scheduler, without
  // warnings, RNG draws or reservations, and preserve destination phase.
  const spawner=new C64Spawner(interval,original,ref.params.maxRobots,()=>{throw Error('idle attempt drew RNG')})
  for(let i=0;i<opening.skipped*(interval+1);i++)spawner.step()
  assert.deepEqual(spawner.counters,opening.counters,`${level}/${entropy} counters`)
  assert.equal(spawner.destination,opening.destination,`${level}/${entropy} destination`)
  assert.ok(spawner.warnings.every(w=>w===0));assert.equal(spawner.reserved,0)
 }
 // An actual engine with each edge of the entropy range must produce a
 // warning within the cap; materialization/hold follow original timing.
 for(const entropy of [0,63,127,191,255]){
  const e=new Engine(level,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRandom:()=>entropy/256,trafficBootstrapRaw:false});e.setPhase('running')
  for(let frame=0;frame<MAX_INITIAL_WARNING_FRAMES;frame++)e.step(.02)
  assert.ok(e.pendingEntries.length||e.robots.length,`level ${level}, entropy ${entropy}: opening is not blank`)
 }
}
// Collision consumes exactly one RNG byte, and only after next scheduler tick.
{
 let draws=0
 const e=new Engine(1,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRandom:()=>0,trafficRandomByte:()=>{draws++;return 128}});e.setPhase('running');e.traffic!.spawner.timer=127
 assert.ok(e.spawnRobot());const a=e.robots[0],b={...a,id:a.id+1};e.robots.push(b)
 const internal=e as unknown as {crash(a:typeof a,b:typeof b):void}
 internal.crash(a,b);assert.equal(draws,0)
 e.step(.02);assert.equal(draws,0);e.step(.02);assert.equal(draws,1)
}
console.log(`${rows.length*24} original $71F1 snapshot outputs match; all 108 levels and 256 entropy values preserve scheduler state and warn within 100 frames; collision advances RNG`)
