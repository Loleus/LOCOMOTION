/** Port of the C64 $71F1 routine. Memory must be the live C64 address space,
 * not a standalone pseudo-random seed: the original reads successive bytes
 * and XORs two wrapping zero-page counters. Not yet wired to gameplay. */
export class C64Random {
  constructor(public pointer: number, public counterA: number, public counterB: number, private readonly read: (address: number) => number) {
    this.pointer &= 0xffff
    this.counterA &= 0xff
    this.counterB &= 0xff
  }
  next(): number {
    const value = (this.read(this.pointer) ^ this.counterA ^ this.counterB) & 0xff
    this.pointer = (this.pointer + 1) & 0xffff
    this.counterA = (this.counterA + 1) & 0xff
    this.counterB = (this.counterB + 1) & 0xff
    return value
  }
}
