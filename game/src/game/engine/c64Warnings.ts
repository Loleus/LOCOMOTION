/** Station warning countdown $6BA0 and per-frame animation $6BAF.
 * `timers` are shared with C64Spawner; the caller supplies train creation.
 * Frame cadence is C64 PAL (50 Hz); logic ticks have their own divider.
 * Used by campaign traffic; rendering remains independent and smooth. */
export class C64Warnings {
  phase: number
  constructor(readonly timers: number[], phase = 2) { this.phase = phase }

  /** $6BAF, called every original video frame, before the logic tick. */
  frame(onReady: (station: number) => void): (number | null)[] {
    const colours: (number | null)[] = this.timers.map(() => null)
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const count = this.timers[i]
      if (!count) continue
      if (count === 1) {
        this.timers[i] = 0
        onReady(i)
        colours[i] = 7
      } else {
        colours[i] = this.phase < 15 ? 7 : 10
      }
    }
    this.phase = (this.phase - 1) & 255
    if (this.phase >= 128) this.phase = 29
    return colours
  }

  /** $6BA0, called at the end of a C64 logic tick. */
  logicTick(): void {
    for (let i = this.timers.length - 1; i >= 0; i--)
      if (this.timers[i] !== 0) this.timers[i] = (this.timers[i] - 1) & 255
  }
}
