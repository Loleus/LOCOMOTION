/** Station warning countdown $6BA0 and per-frame animation $6BAF.
 * `timers` are shared with C64Spawner; the caller supplies train creation.
 * Frame cadence is C64 PAL (50 Hz); logic ticks have their own divider.
 * Rendering consumes the last source palette index, not VIC pixels or DMA. */
export interface C64WarningMemory {
  phase: number
  lastStation: number
}

export class C64Warnings {
  readonly memory: C64WarningMemory
  /** Colors written by the most recent $6BAF frame; later $6AB3/$6BA0 work
   * in the same Engine.step must not make a newly announced station blink early. */
  frameColors: (number | null)[]
  constructor(readonly timers: number[], phase = 2, memory?: C64WarningMemory) {
    this.memory = memory ?? { phase, lastStation: 0 }
    this.frameColors = Array<number | null>(timers.length).fill(null)
  }
  get phase(): number { return this.memory.phase }
  set phase(value: number) { this.memory.phase = value & 255 }
  get lastStation(): number { return this.memory.lastStation }

  /** $6BAF, called every original video frame, before the logic tick. */
  frame(onReady: (station: number) => void): (number | null)[] {
    const colours: (number | null)[] = this.timers.map(() => null)
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const count = this.timers[i]
      if (!count) continue
      if (count === 1) {
        this.timers[i] = 0
        // $6BCB records X before $6AE5, even if no slot is free.
        this.memory.lastStation = i
        onReady(i)
        colours[i] = 7
      } else {
        colours[i] = this.phase < 15 ? 7 : 10
      }
    }
    this.phase = (this.phase - 1) & 255
    if (this.phase >= 128) this.phase = 29
    this.frameColors = colours
    return colours
  }

  /** $6BA0, called at the end of a C64 logic tick. */
  logicTick(): void {
    for (let i = this.timers.length - 1; i >= 0; i--)
      if (this.timers[i] !== 0) this.timers[i] = (this.timers[i] - 1) & 255
  }
}
