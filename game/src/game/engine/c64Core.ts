import { C64Random } from './c64Random'
import { C64Spawner } from './c64Spawner'
import { C64Warnings } from './c64Warnings'
import { C64TrainPool, type C64TrainSlot } from './c64TrainPool'
import { C64Motion } from './c64Motion'
import { C64Deliveries } from './c64Deliveries'
import { C64Collision, type C64CollisionSlot } from './c64Collision'
import { C64Explosion, type C64ExplosionSlot } from './c64Explosion'

/** Gameplay state for a C64 sprite slot. All positions are C64 pixels. */
export interface C64CoreSlot extends C64TrainSlot, C64CollisionSlot, C64ExplosionSlot {}
export interface C64CoreInitial {
  slots:C64CoreSlot[]; palettes:number[]; counters:number[]; warnings:number[]
  rasterPointer:number; rngA:number; rngB:number
  spawnInterval:number; spawnTimer:number; spawnDestination:number; reserved:number; active:number
  warningPhase:number; logicDivider:number; logicTimer:number
  time:number; clockCounter:number; remaining:number; tens:number; ones:number; crashesLeft:number; result:number
}

/** Experimental PAL gameplay core; frames are explicitly 1/50 of a second.
 * It starts from a validated C64 snapshot; initialisation, real input handling,
 * live memory banking and the production adapter are not implemented yet. */
export class C64Core {
  readonly slots:C64CoreSlot[]
  readonly rng:C64Random
  readonly spawner:C64Spawner
  readonly warnings:C64Warnings
  readonly pool:C64TrainPool
  logicTimer:number
  clockCounter:number
  time:number
  remaining:number
  tens:number
  ones:number
  crashesLeft:number
  result:number
  constructor(readonly initial:C64CoreInitial, private readonly read:(address:number)=>number,
              private readonly write?: (address:number, value:number)=>void) {
    this.slots=initial.slots.map(s=>({...s}))
    this.rng=new C64Random(initial.rasterPointer,initial.rngA,initial.rngB,read)
    this.spawner=new C64Spawner(initial.spawnInterval,initial.counters,initial.slots.filter(s=>s.state===1).length,()=>this.rng.next())
    this.spawner.timer=initial.spawnTimer;this.spawner.destination=initial.spawnDestination;this.spawner.reserved=initial.reserved
    for(let i=0;i<initial.warnings.length;i++)this.spawner.warnings[i]=initial.warnings[i]
    this.warnings=new C64Warnings(this.spawner.warnings,initial.warningPhase)
    this.pool=new C64TrainPool(this.slots,initial.active,[...initial.palettes],read)
    this.logicTimer=initial.logicTimer;this.clockCounter=initial.clockCounter;this.time=initial.time
    this.remaining=initial.remaining;this.tens=initial.tens;this.ones=initial.ones;this.crashesLeft=initial.crashesLeft;this.result=initial.result
  }
  /** Accepted board click at $7183. Input scanning is handled by the host.
   * The C64 changes the tile through its $6D10 lookup; zero means no switch. */
  toggleTile(tileIndex:number):boolean {
    if (!this.write) throw new Error('C64 core requires writable board memory for input')
    if (!Number.isInteger(tileIndex) || tileIndex < 0 || tileIndex >= 104) return false
    const address=0x78e5+tileIndex
    const tile=this.read(address)&255
    const next=this.read(0x6d10+tile)&255
    if (next===0) return false
    this.write(address,next)
    return true
  }
  /** One PAL frame. Audio, input scanning and graphics are deliberately absent. */
  frame():void {
    this.warnings.frame(station=>this.pool.spawn(station,this.spawner.destination))
    this.logicTimer=(this.logicTimer-1)&255
    if(this.logicTimer!==0)return
    this.logicTimer=this.initial.logicDivider&255
    // Original IRQ $6E0E–$6E1D: spawn, movement, collision, cleanup, clock, warning timer.
    this.spawner.step()
    for(const slot of this.slots) {
      if(slot.state!==2)continue
      const motion=new C64Motion(slot.pointer,slot.x,slot.y,slot.delay,slot.animation,this.read,slot.tileIndex,slot.entry,tile=>{
        if((this.read(0x6ca6+tile)&255)!==slot.destination)return false
        const delivery=new C64Deliveries(this.remaining,this.spawner.reserved,this.pool.active,this.tens,this.ones,this.result)
        delivery.deliver();this.remaining=delivery.remaining;this.spawner.reserved=delivery.reserved;this.pool.active=delivery.active
        this.tens=delivery.tens;this.ones=delivery.ones;this.result=delivery.result;slot.state=1
        return true
      })
      motion.tick()
      slot.pointer=motion.pointer;slot.x=motion.x;slot.y=motion.y;slot.delay=motion.delay;slot.animation=motion.animation
      slot.tileIndex=motion.tileIndex!;slot.entry=motion.entry!
    }
    const collision=new C64Collision(this.slots,this.pool.active,()=>this.rng.next())
    collision.checkAll();this.pool.active=collision.active
    const explosion=new C64Explosion(this.slots,this.spawner.reserved,this.crashesLeft,this.result)
    explosion.tick();this.spawner.reserved=explosion.reserved;this.crashesLeft=explosion.crashesLeft;this.result=explosion.result
    if(this.result!==0x11){
      this.clockCounter-=this.pool.active
      if(this.clockCounter<0){this.clockCounter=49;if(this.time>0)this.time--;if(this.time===0)this.result=0x11}
    }
    this.warnings.logicTick()
  }
}
