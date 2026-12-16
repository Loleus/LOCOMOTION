/** Experimental gameplay subset of C64 materialisation $6AE5. The warning
 * scheduler reserves capacity separately; this routine only finds an idle
 * sprite slot and materialises it. Sprite drawing/audio are intentionally
 * omitted. Not yet wired into the web engine. */
export interface C64TrainSlot {
  state: number
  pointer: number
  tileIndex: number
  entry: number
  x: number
  y: number
  destination: number
  animation: number
  delay: number
  palette: number
}
export class C64TrainPool {
  constructor(readonly slots: C64TrainSlot[], public active: number,
              readonly palettes: number[], private readonly read: (address:number)=>number) {}

  /** Return allocated slot, or null when the original has no idle slot. */
  spawn(station: number, destination: number): number | null {
    const index=this.slots.findIndex(slot=>slot.state===1)
    if(index<0)return null
    const train=this.slots[index]
    const tileIndex=this.read(0x6c92+station)&255
    const tile=this.read(0x78e5+tileIndex)&255
    train.state=2
    train.x=(this.read(0xc768+tileIndex)+4)&255
    train.y=(this.read(0xc7d0+tileIndex)-1)&255
    train.pointer=(this.read(0xc957+tile)&255)|((this.read(0xc953+tile)&255)<<8)
    train.tileIndex=tileIndex
    train.destination=destination&255
    train.palette=this.palettes[0]
    this.palettes.unshift(this.palettes.pop()!)
    this.active=(this.active+1)&255
    return index
  }
}
