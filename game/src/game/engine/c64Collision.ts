/** C64 $70CF/$7104 train collision scan, in original sprite pixel units.
 * A crashing train remains reserved until the later explosion cleanup pass.
 * This isolated port is not wired into the web game. */
export interface C64CollisionSlot {
  state:number
  x:number
  y:number
  explosionRemaining:number
  explosionDirection:number
}
const FIRST=[9,3,12,6]
const SECOND=[6,12,3,9]
function within(a:number,b:number):boolean {
  // C64's unsigned SBC/CMP accepts 0..9 and 245..255 (-11..-1).
  const delta=(a-b)&255
  return delta<10 || delta>=245
}
export class C64Collision {
  constructor(readonly slots:C64CollisionSlot[], public active:number, private readonly randomByte:()=>number) {}
  checkAll(): void {
    for(let a=0;a<this.slots.length-1;a++) for(let b=a+1;b<this.slots.length;b++) {
      const x=this.slots[a],y=this.slots[b]
      if(!within(x.x,y.x)||!within(x.y,y.y)||x.state!==2||y.state!==2)continue
      x.state=3;y.state=3
      x.explosionRemaining=32;y.explosionRemaining=32
      const direction=this.randomByte()&3
      x.explosionDirection=FIRST[direction];y.explosionDirection=SECOND[direction]
      this.active=(this.active-2)&255
    }
  }
}
