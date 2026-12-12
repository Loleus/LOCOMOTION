/** Port of the C64 $71F1 routine. Memory must be the live C64 address space,
 * not a standalone pseudo-random seed: the original reads successive bytes
 * and XORs two wrapping zero-page counters. The host supplies memory bytes. */
export class C64Random {
  constructor(public pointer: number, public counterA: number, public counterB: number, private readonly read: (address: number) => number) {
    this.pointer &= 0xffff
    this.counterA &= 0xff
    this.counterB &= 0xff
  }
  /** $6802–$680C seeds both counters and the low pointer byte from VIC.
   * $69D8 supplies $68 as the pointer high byte for the first level. The
   * caller supplies the actual two reads; no raster timing is simulated. */
  static firstLevel(rasterLow: number, rasterControl: number, read: (address: number) => number): C64Random {
    return new C64Random(0x6800 | (rasterLow & 255), rasterLow, rasterControl, read)
  }
  /** $69D8 resets only $59 during an in-session screen reset/reload. It
   * does NOT reseed $58/$5A/$5B. A normal new level calls $6800 again and
   * therefore needs fresh VIC reads via firstLevel(), not this method. */
  resetScreen(): void { this.pointer = 0x6800 | (this.pointer & 255) }
  next(): number {
    const value = (this.read(this.pointer) ^ this.counterA ^ this.counterB) & 0xff
    this.pointer = (this.pointer + 1) & 0xffff
    this.counterA = (this.counterA + 1) & 0xff
    this.counterB = (this.counterB + 1) & 0xff
    return value
  }
}
