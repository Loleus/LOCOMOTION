/** C64 $7053 cleanup for crashing sprites. Runs after the collision scan on
 * every original logic tick. Presentation is separate; the lifetime affects
 * reserved capacity and the crash budget, so it is gameplay state. */
export interface C64ExplosionSlot {
  state:number
  x:number
  y:number
  animation:number
  explosionRemaining:number
  explosionDirection:number
}
export class C64Explosion {
  constructor(readonly slots:C64ExplosionSlot[],public reserved:number,
              public crashesLeft:number,public result:number) {}
  tick():void {
    for(let i=this.slots.length-1;i>=0;i--) {
      const s=this.slots[i]
      if(s.state!==3)continue
      s.animation=(s.animation+1)&255
      if(s.animation>=0x33)s.animation=0x21
      if(s.x!==0&&s.y!==0&&s.x!==255&&s.y!==255){
        if(s.explosionDirection&1)s.y=(s.y-1)&255
        if(s.explosionDirection&2)s.x=(s.x+1)&255
        if(s.explosionDirection&4)s.y=(s.y+1)&255
        if(s.explosionDirection&8)s.x=(s.x-1)&255
      }
      s.explosionRemaining=(s.explosionRemaining-1)&255
      if(s.explosionRemaining!==0)continue
      s.state=1;s.animation=0x34
      this.reserved=(this.reserved-1)&255
      s.x=0;s.y=0
      if(this.crashesLeft!==0)this.crashesLeft=(this.crashesLeft-1)&255
      if(this.crashesLeft===0)this.result=1
    }
  }
}
