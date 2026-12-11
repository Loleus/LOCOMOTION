import assert from 'node:assert/strict'
import {Engine} from '../src/game/engine/Engine'
import {sourceBootstrapCounters} from '../src/game/engine/c64TrafficBootstrap'
import {accelerateOpening} from '../src/game/engine/c64Opening'
import {c64CollisionCoordinatesOverlap} from '../src/game/engine/collisions'

const events={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
const raw=new Engine(1,0,events,()=>0.5,{trafficRaster:{low:37,control:0}})
assert.deepEqual(raw.traffic!.spawner.counters,sourceBootstrapCounters(raw.level.stations.length,37,0), 'production startup retains the original scheduler counters')
raw.setPhase('running')
const before=raw.traffic!.spawner.counters.slice()
raw.step(0.001)
assert.deepEqual(raw.traffic!.spawner.counters,before,'empty-board time is not fast-forwarded in production')

const acceleratedSeed=Array.from({length:256},(_,i)=>i).find(seed=>accelerateOpening(sourceBootstrapCounters(raw.level.stations.length,seed,0),raw.traffic!.spawner.interval,Math.round(raw.params.tick*100)).skipped>0)
assert.notEqual(acceleratedSeed,undefined,'test seed exercises the legacy adaptation')
const legacy=new Engine(1,0,events,()=>0.5,{trafficRaster:{low:acceleratedSeed!,control:0},trafficBootstrapRaw:false})
assert.ok(accelerateOpening(legacy.traffic!.spawner.counters,legacy.traffic!.spawner.interval,Math.round(legacy.params.tick*100)).skipped===0, 'legacy opt-in starts from the already-accelerated opening')
assert.notDeepEqual(legacy.traffic!.spawner.counters,sourceBootstrapCounters(legacy.level.stations.length,acceleratedSeed!,0),'legacy acceleration is available only by explicit opt-in')

assert.equal(c64CollisionCoordinatesOverlap(20,20,29,29),true, 'C64 positive 9-pixel boundary')
assert.equal(c64CollisionCoordinatesOverlap(30,20,20,20),false, 'C64 positive 10-pixel boundary')
assert.equal(c64CollisionCoordinatesOverlap(31,20,20,20),false, 'outside positive window')
assert.equal(c64CollisionCoordinatesOverlap(245,255,0,0),true, 'unsigned coordinate wrap uses the original negative window')
assert.equal(c64CollisionCoordinatesOverlap(0,0,244,0),false, 'negative 12 is outside the source window')

const sourceCollision=new Engine(1,0,events,()=>0.5,{c64CollisionGeometry:true}) as unknown as {c64CollisionGeometry:boolean}
assert.equal(sourceCollision.c64CollisionGeometry,true, 'campaign play can select the original collision geometry')
console.log('production startup keeps original scheduler delay; explicit legacy fast-forward isolated; exact C64 byte collision window verified')
