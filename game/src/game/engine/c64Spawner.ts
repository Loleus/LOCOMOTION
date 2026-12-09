/** Experimental direct port of C64 $6AB3. This is not wired into the game
 *  loop yet: the warning pipeline, train creation and RNG need their own
 *  cycle-by-cycle validation first. `randomByte` supplies the byte from $71F1. */
export class C64Spawner {
  timer: number
  destination = 0
  reserved = 0
  readonly counters: number[]
  readonly warnings: number[]
  constructor(readonly interval: number, counters: number[], readonly cap: number, private readonly randomByte: () => number) {
    this.timer = interval & 255
    this.counters = counters.map(x => x & 255)
    this.warnings = counters.map(() => 0)
  }
  /** Run one C64 game tick, matching byte arithmetic and signed BPL. */
  step(): void {
    this.timer = (this.timer - 1) & 255
    if (this.timer < 128) return
    this.timer = this.interval & 255
    if (this.reserved === this.cap) return
    this.destination = (this.destination + 1) % this.counters.length
    for (let i = this.counters.length - 1; i >= 0; i--) {
      this.counters[i] = (this.counters[i] - 1) & 255
      if (this.counters[i] === 0) {
        this.counters[i] = (this.randomByte() | 0x80) & 255
        this.reserved++
        this.warnings[i] = 100
        return
      }
    }
  }
}
