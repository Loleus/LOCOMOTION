import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {Engine} from '../src/game/engine/Engine'
import {C64Random} from '../src/game/engine/c64Random'
const out=spawnSync('python3',['../tools/c64_station_rng_memory_oracle.py'],{encoding:'utf8',maxBuffer:2*1024*1024})
assert.equal(out.status,0,out.stderr)
type Row={level:number;count:number;stationTiles:number[];tileStations:number[]}
const rows=JSON.parse(out.stdout) as Row[];assert.equal(rows.length,108)
const ev={onDeliver(){},onCrash(){},onTick(){},onLevelClear(){},onGameOver(){}}
let bytes=0
for(const row of rows){
 const e=new Engine(row.level,0,ev,()=>.5,{trafficBootstrapRaw:true})
 assert.equal(e.level.stations.length,row.count)
 const internal=e as unknown as {readC64RandomMemory(a:number,d:number,f:()=>number):number}
 const divider=Math.round(e.params.tick*100)
 const expected=[...row.stationTiles,...row.tileStations]
 for(let i=0;i<expected.length;i++){
  const address=0x6c92+i
  assert.equal(internal.readC64RandomMemory(address,divider,()=>{throw Error('fallback')}),expected[i],`level ${row.level}, $${address.toString(16)}`)
  const rng=new C64Random(address,0x53,0xa7,a=>internal.readC64RandomMemory(a,divider,()=>0))
  assert.equal(rng.next(),expected[i]^0x53^0xa7)
  bytes++
 }
}
console.log(`${bytes} original initialized station table bytes match HD on 108 levels; $71F1 arithmetic checked`)
