import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {C64Random} from '../src/game/engine/c64Random'
import {C64Spawner} from '../src/game/engine/c64Spawner'
import {sourceRandomSnapshotByte} from '../src/game/engine/c64RandomSnapshot'
import {sourceBootstrapCounters} from '../src/game/engine/c64TrafficBootstrap'
import {Engine} from '../src/game/engine/Engine'
import {buildLevel, levelMeta} from '../src/game/level'

const out=spawnSync('python3',['../tools/c64_campaign_startup_oracle.py'],{encoding:'utf8',maxBuffer:64*1024*1024})
assert.equal(out.status,0,out.stderr)

type Warning={station:number;counter:number;destination:number;reserved:number;pointer:number;
 counterA:number;counterB:number;rawDraw:number;drawByte:number;pointerBefore:number;counterABefore:[number,number];
 firings?:number;logicTicks?:number}
type Seed={seed:number;counters:number[];reads:number[];pointer:number;counterA:number;counterB:number;
 warning:Warning;natural:Warning|null}
type Case={level:number;name:string;stations:number;interval:number;cap:number;divider:number;
 rngPath:string;seeds:Seed[];
 transition:{level:number;seed:number;stations:number;counters:number[];pointer:number;counterA:number;counterB:number}|null}

const cases=JSON.parse(out.stdout) as Case[]
assert.equal(cases.length,108)

// The original's RNG read path $6800-$6BFF is program memory: it must be
// identical for every campaign level, otherwise one bootstrap table could
// not describe the whole campaign.
const paths=new Set(cases.map(c=>c.rngPath))
assert.equal(paths.size,1,'the original RNG read path differs between campaign levels')

let tuples=0
for(const c of cases){
  const stations=buildLevel(c.level-1).stations.length
  assert.equal(stations,c.stations,`station count ${c.name}`)
  const meta=levelMeta(c.level)
  assert.equal(meta.spawnInterval,c.interval,`spawn interval ${c.name}`)
  assert.equal(Math.round(meta.tick!*100),c.divider,`logic divider ${c.name}`)
  assert.equal(meta.maxRobots,c.cap,`robot cap ${c.name}`)
  for(const s of c.seeds){
    // $6A76 fills the station counters in descending station order.
    assert.deepEqual(sourceBootstrapCounters(c.stations,s.seed,0),s.counters,`bootstrap counters ${c.name}/${s.seed}`)
    // The RNG state after the bootstrap: pointer, $5A and $5B.
    assert.equal((0x6800+s.seed+c.stations)&0xffff,s.pointer,`pointer ${c.name}/${s.seed}`)
    assert.equal((s.seed+c.stations)&255,s.counterA,`$5A ${c.name}/${s.seed}`)
    assert.equal(c.stations&255,s.counterB,`$5B ${c.name}/${s.seed}`)
    // The program bytes the original read on the way.
    for(let k=0;k<c.stations;k++)
      assert.equal(sourceRandomSnapshotByte(0x6800+s.seed+k,()=>0),s.reads[k],`RNG read ${c.name}/${s.seed}/${k}`)
    // The first draw of the scheduler is the next byte of the same path.
    const rng=new C64Random(s.pointer,s.counterA,s.counterB,a=>sourceRandomSnapshotByte(a,()=>0))
    assert.equal(rng.next(),s.warning.rawDraw,`RNG draw ${c.name}/${s.seed}`)
    assert.equal(rng.pointer,s.warning.pointer,`pointer after draw ${c.name}/${s.seed}`)
    assert.equal(rng.counterA,s.warning.counterA,`$5A after draw ${c.name}/${s.seed}`)
    assert.equal(rng.counterB,s.warning.counterB,`$5B after draw ${c.name}/${s.seed}`)
    assert.equal(s.warning.counter,s.warning.rawDraw|0x80,`warning counter ${c.name}/${s.seed}`)
    tuples++
  }
}

// The playable engine must reproduce the same start for every level: the
// bootstrap counters, the scheduler's first warning and its drawn counter.
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
/** The original decrements every counter per firing, so the first warning
 *  needs min(counters) firings; a zero counter wraps to $FF instead. */
function firingsToWarning(counters:number[]):number{
  return Math.min(...counters.map(v=>v>0?v:256))
}
let engineCases=0
for(const c of cases){
  const fast=c.seeds.map(s=>({s,f:firingsToWarning(s.counters)})).sort((a,b)=>a.f-b.f).slice(0,2)
  for(const {s,f} of fast){
    const e=new Engine(c.level,0,ev,()=>.5,{ghost:true,infiniteTime:true,trafficRaster:{low:s.seed,control:0},trafficBootstrapRaw:true})
    e.setPhase('running')
    const spawner=e.traffic!.spawner
    assert.deepEqual(spawner.counters,s.counters,`engine bootstrap counters ${c.name}/${s.seed}`)
    assert.equal(spawner.timer,c.interval,`engine scheduler timer ${c.name}/${s.seed}`)
    assert.equal(spawner.destination,0,`engine destination ${c.name}/${s.seed}`)
    const before=spawner.counters.slice()
    let station=-1
    let frame=-1
    for(let i=0;i<20000&&station<0;i++){
      e.step(1/50)
      for(let k=0;k<spawner.counters.length;k++)
        if(spawner.counters[k]>before[k]){station=k;frame=i+1;break}
    }
    assert.ok(station>=0,`no station warning in ${c.name}/${s.seed}`)
    assert.equal(spawner.counters[station],s.warning.counter,`engine warning counter ${c.name}/${s.seed}`)
    assert.equal(spawner.destination,s.warning.destination,`engine destination at warning ${c.name}/${s.seed}`)
    // The warning needs f scheduler firings, each interval+1 logic ticks.
    const expectedFrames=f*(c.interval+1)*c.divider
    assert.ok(Math.abs(frame-expectedFrames)<=c.divider,`engine warning frame ${c.name}/${s.seed}: ${frame} vs ${expectedFrames}`)
    engineCases++
  }
}
assert.ok(tuples===108*256)
assert.equal(engineCases,108*2)

// The natural first warning, driven by the production scheduler class: the
// original waits min(counters) firings, every firing is interval+1 ticks.
let natural=0
for(const c of cases){
  for(const s of c.seeds){
    const expected=s.natural
    if(!expected) continue
    const spawner=new C64Spawner(c.interval,s.counters,c.cap,()=>expected.rawDraw)
    let station=-1
    let steps=0
    for(let i=0;i<40000&&station<0;i++){
      spawner.step();steps++
      const hit=spawner.warnings.findIndex(v=>v>0)
      if(hit>=0)station=hit
    }
    assert.ok(station>=0,`no warning in ${c.name}/${s.seed}`)
    assert.equal(station,expected.station,`natural warning station ${c.name}/${s.seed}`)
    assert.equal(spawner.counters[station],expected.counter,`natural warning counter ${c.name}/${s.seed}`)
    assert.equal(spawner.destination,expected.destination,`natural destination ${c.name}/${s.seed}`)
    assert.equal(steps,expected.logicTicks,`natural warning ticks ${c.name}/${s.seed}`)
    natural++
  }
}
assert.equal(natural,108*32)

// The campaign transition: the next level starts on the same machine and
// re-seeds the generator instead of continuing the previous level's draw.
let transitions=0
for(const c of cases){
  const t=c.transition
  if(!t) continue
  assert.equal(buildLevel(t.level-1).stations.length,t.stations,`next station count ${c.name}`)
  assert.deepEqual(sourceBootstrapCounters(t.stations,t.seed,0),t.counters,`transition counters ${c.name}`)
  assert.equal((0x6800+t.seed+t.stations)&0xffff,t.pointer,`transition pointer ${c.name}`)
  assert.equal((t.seed+t.stations)&255,t.counterA,`transition $5A ${c.name}`)
  assert.equal(t.stations&255,t.counterB,`transition $5B ${c.name}`)
  transitions++
}
assert.equal(transitions,107)

// The static RNG snapshot must cover the whole read path of a level. The
// pointer is reset by the seeding routine at every level start and advances
// by one per draw; a level can create at most orders+maxRobots trains, each
// with one warning draw and at most one collision draw per two trains.
// $6B93 is the first byte the original changes at runtime, so a level that
// stays below it reads program memory only.
const SNAPSHOT_END=0x7200
const FIRST_LIVE_BYTE=0x6B93
for(const c of cases){
  const meta=levelMeta(c.level)
  const trains=meta.orders+meta.maxRobots
  const draws=c.stations+trains+Math.ceil(trains/2)
  assert.ok(0x6800+255+draws<SNAPSHOT_END,`the RNG pointer could leave the snapshot in ${c.name}`)
  assert.ok(0x6800+255+draws<FIRST_LIVE_BYTE,`the RNG pointer could reach live memory in ${c.name}`)
  for(const s of c.seeds){
    assert.ok(s.warning.pointer<SNAPSHOT_END,`the RNG draw left the snapshot in ${c.name}/${s.seed}`)
    assert.ok(s.warning.pointer<FIRST_LIVE_BYTE,`the RNG draw reached live memory in ${c.name}/${s.seed}`)
  }
}
console.log(`${cases.length} campaign levels x 256 raster bytes match the original start ($6802 seeding, $6A76 counters, RNG pointer/$5A/$5B, program bytes, first draw); ${engineCases} playable-engine starts reproduce the first station warning; ${transitions} level transitions re-seed the generator; no hardware probability claimed`)
