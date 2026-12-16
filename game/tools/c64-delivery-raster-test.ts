import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

type Event={routine:string;pc:number;line:number;cycle:number;absoluteCycle:number}
type Trace={
 pending:{directMoveTicks:number;marker:number;station:number;destination:number;slotState?:number;incomingSlot?:number}
 irqEntryLine:number
 irqEvents:Event[]
 deliveryCount?:number
 slotAfterIRQ?:number
 irqBalanced:boolean
 statesAfterIRQ?:number[]
 crashTimers?:number[]
 activeAfterIRQ?:number
 newbornSpriteProjectedBeforeCollision?:boolean
 scope:string
}
const out=spawnSync('python3',['../tools/c64_delivery_raster_trace.py'],{encoding:'utf8',maxBuffer:1024*1024})
assert.equal(out.status,0,out.stderr)
const traces=JSON.parse(out.stdout) as {delivery:Trace;sameStationSpawnCollision:Trace}

const delivery=traces.delivery
assert.deepEqual(delivery.pending,{directMoveTicks:482,marker:0xfe,station:0,destination:0,slotState:2})
assert.equal(delivery.irqEntryLine,234)
assert.deepEqual(delivery.irqEvents.map(e=>[e.routine,e.line,e.cycle]),[
 ['warning_materialize',135,46],
 ['schedule',137,5],
 ['move',137,28],
 ['deliver',138,24],
 ['collision_scan',142,62],
 ['rti',174,20],
])
assert.equal(delivery.deliveryCount,1)
assert.equal(delivery.slotAfterIRQ,1)
assert.equal(delivery.irqBalanced,true)
assert.match(delivery.scope,/no VIC DMA steals or pixel fetch/)

const collision=traces.sameStationSpawnCollision
assert.deepEqual(collision.pending,{directMoveTicks:482,marker:0xfe,station:1,destination:0,incomingSlot:0})
const eventOrder=collision.irqEvents.map(e=>e.routine)
assert.ok(eventOrder.indexOf('sprite_builder')<eventOrder.indexOf('warning_materialize'))
assert.ok(eventOrder.indexOf('warning_materialize')<eventOrder.indexOf('train_create'))
assert.ok(eventOrder.indexOf('train_create')<eventOrder.indexOf('schedule'))
assert.ok(eventOrder.indexOf('schedule')<eventOrder.indexOf('move'))
assert.ok(eventOrder.indexOf('move')<eventOrder.indexOf('collision_scan'))
assert.ok(eventOrder.indexOf('collision_scan')<eventOrder.indexOf('crash_cleanup'))
assert.ok(eventOrder.indexOf('crash_cleanup')<eventOrder.indexOf('rti'))
const first=(name:string)=>collision.irqEvents.find(e=>e.routine===name)!
assert.deepEqual([first('warning_materialize').line,first('train_create').line,first('collision_scan').line,first('crash_cleanup').line],
 [135,136,155,177])
assert.deepEqual(collision.statesAfterIRQ,[3,3])
assert.deepEqual(collision.crashTimers,[31,31])
assert.equal(collision.activeAfterIRQ,0)
assert.equal(collision.newbornSpriteProjectedBeforeCollision,false)
assert.equal(collision.irqBalanced,true)
assert.match(collision.scope,/no VIC DMA steals or pixel fetch/)
console.log('Original raster trace: $7559 frees a delivered train before $70CF; an expiring station warning can also spawn a train that $70CF crashes before sprite projection')
