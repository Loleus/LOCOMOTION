/** Gameplay-only effects of a successful $7559 destination arrival.
 * Slot/pointer/sprite state is handled by the caller; score rendering, sound
 * and level transition presentation are outside this isolated port. */
export class C64Deliveries {
  constructor(public remaining:number, public reserved:number, public active:number,
              public tens:number, public ones:number, public result:number) {}
  deliver(): void {
    this.reserved=(this.reserved-1)&255
    this.active=(this.active-1)&255
    if (this.remaining !== 0) {
      this.ones=(this.ones+1)&255
      if(this.ones===10){this.ones=0;this.tens=(this.tens+1)&255}
      this.remaining=(this.remaining-1)&255
    }
    if(this.remaining===0)this.result=0x28
  }
}
