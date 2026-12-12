import { C64Spawner } from './c64Spawner'
import { C64Warnings, type C64WarningMemory } from './c64Warnings'

/** C64 traffic rules as ordinary game logic. Random bytes are injected, not
 * CPU, raster, program-memory or sprite emulation. The browser supplies its
 * own entropy, so exact original random sequences/distribution are not claimed. */
export class C64Traffic {
  readonly spawner: C64Spawner
  readonly warnings: C64Warnings
  constructor(interval: number, stations: number, cap: number, randomByte: () => number, initialCounters?: number[], warningMemory?: C64WarningMemory) {
    const counters = initialCounters ? [...initialCounters] : Array<number>(stations).fill(0)
    if (!initialCounters) for (let i = stations - 1; i >= 0; i--) counters[i] = randomByte() & 255
    this.spawner = new C64Spawner(interval, counters, cap, randomByte)
    this.warnings = new C64Warnings(this.spawner.warnings, 2, warningMemory)
  }
  /** $6BAF runs on every PAL frame before the optional logic tick. */
  frame(onSpawn: (station: number, destination: number) => void): void {
    this.warnings.frame(station => onSpawn(station, this.spawner.destination))
  }
  /** $6AB3; caller supplies live + crashing + warning reservations. */
  beginLogic(reserved: number): void {
    this.spawner.reserved = reserved
    this.spawner.step()
  }
  /** $6BA0, after motion, collision, cleanup and clock. */
  endLogic(): void { this.warnings.logicTick() }
}
