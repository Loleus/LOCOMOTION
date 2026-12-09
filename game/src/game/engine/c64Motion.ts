/** Isolated C64 $75C6 path interpreter. Positions are original 8-bit sprite
 * pixels, not web display pixels. $FE station arrival is deliberately not
 * implemented yet. This interpreter is not wired into gameplay. */
export class C64Motion {
  constructor(public pointer: number, public x: number, public y: number,
              public delay: number, public animation: number,
              private readonly read: (address: number) => number,
              public tileIndex?: number, public entry?: number) {}

  /** $75CA: read the current tile's entry pointer from the real path table.
   * High byte zero means a closed route: remain blocked and retry next tick. */
  private resolveTrack(): boolean {
    if (this.tileIndex === undefined || this.entry === undefined)
      throw new Error('C64 track state not supplied')
    const tile = this.read(0x78e5 + this.tileIndex) & 255
    const index = (tile * 2) & 255
    const relative = (this.read(0x6d3a + index) & 255) | ((this.read(0x6d3b + index) & 255) << 8)
    const location = (0xc979 + relative + this.entry) & 0xffff
    const low = this.read(location) & 255
    const high = this.read((location + 1) & 0xffff) & 255
    this.pointer = low | (high << 8)
    return high !== 0
  }

  tick(): void {
    if ((this.pointer >> 8) === 0 && !this.resolveTrack()) return
    for (let guard = 0; guard < 65536; guard++) {
      const op = this.read(this.pointer) & 255
      if (op === 0xfd) {
        this.delay = (this.delay - 1) & 255
        if (this.delay !== 0) return
        this.delay = 80
        this.pointer = (this.pointer + 1) & 0xffff
        continue // the original immediately executes the next byte this tick
      }
      if (op === 0xfe) throw new Error('C64 station arrival not implemented')
      if (op === 0xff) {
        if (this.tileIndex === undefined) throw new Error('C64 track state not supplied')
        this.tileIndex = (this.tileIndex + this.read((this.pointer + 1) & 0xffff)) & 255
        this.entry = this.read((this.pointer + 2) & 0xffff) & 255
        if (!this.resolveTrack()) return
        continue
      }
      if (op & 1) this.y = (this.y - 1) & 255
      if (op & 2) this.x = (this.x + 1) & 255
      if (op & 4) this.y = (this.y + 1) & 255
      if (op & 8) this.x = (this.x - 1) & 255
      this.animation = this.read((this.pointer + 1) & 0xffff) & 255
      this.pointer = (this.pointer + 2) & 0xffff
      return
    }
    throw new Error('C64 motion instruction loop')
  }
}
