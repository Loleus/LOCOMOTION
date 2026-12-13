import type { C64Traffic } from './c64Traffic'

/** Source-derived live traffic and game fields read by $71F1. This is a small
 * mapping from game state, not C64 RAM or CPU emulation. Other mutable source
 * bytes remain approximated by the caller's static snapshot/fallback. */
export interface C64RandomGameState {
  remainingOrders: number
  crashesLeft: number
  timeLeft: number
  activeTrains: number
  displayedOrders: number
  displayedCrashes: number
  stationTiles: readonly number[]
  /** Number of source materializations ($6AE5) in the current C64 session. */
  spawnCount: number
}

/** $6B93-$6B9F holds the original's rotating robot-value ring. $6AE5 reads
 * the head ($6B93) for the new train and then shifts the ring one step, so
 * these bytes change with every spawn and the $71F1 pointer walks over them.
 * The initial content is the program image at $6B93. */
const ROBOT_RING = [0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0d, 0x0e, 0x0f]

export function sourceRobotRingByte(index: number, spawnCount: number): number {
  const n = ROBOT_RING.length
  return ROBOT_RING[(((index - spawnCount) % n) + n) % n]
}

export function sourceTrafficMemoryByte(address: number, traffic: C64Traffic, divider: number, fallback: () => number, game?: C64RandomGameState): number {
  const p = traffic.spawner
  if (game) {
    if (address === 0x6c19) return game.remainingOrders & 255
    if (address === 0x6c1a) return game.crashesLeft & 255
    if (address === 0x6c25) return game.activeTrains & 255
    // $6D96 prepares decimal display digits once per PAL frame, before
    // $6AB3, motion and collision cleanup; they can lag their counters.
    if (address === 0x6c1b) return Math.floor(game.displayedOrders / 10)
    if (address === 0x6c1c) return game.displayedOrders % 10
    if (address === 0x6c1d) return Math.floor(game.displayedCrashes / 10)
    if (address === 0x6c1e) return game.displayedCrashes % 10
    // $7321 writes station index -> 13-column tile and tile -> station.
    // $69D8 clears the unused entries; they are not arbitrary snapshot RAM.
    if (address >= 0x6c92 && address < 0x6ca6) return game.stationTiles[address - 0x6c92] ?? 0
    if (address >= 0x6ca6 && address < 0x6d0e) {
      const station = game.stationTiles.indexOf(address - 0x6ca6)
      return station < 0 ? 0 : station
    }
    // $6AE5 rotates the robot-value ring on every materialization.
    if (address >= 0x6b93 && address < 0x6ba0) return sourceRobotRingByte(address - 0x6b93, game.spawnCount)
    const seconds = Math.max(0, Math.floor(game.timeLeft))
    if (address === 0x6c1f) return Math.floor(seconds / 100) % 10
    if (address === 0x6c20) return Math.floor(seconds / 10) % 10
    if (address === 0x6c21) return seconds % 10
  }
  // $6BAF advances the shared station blink phase every PAL frame.
  if (address === 0x6c0f) return traffic.warnings.phase & 255
  if (address === 0x6c10) return traffic.warnings.lastStation & 255
  if (address === 0x6c17) return divider & 255
  if (address === 0x6c18) return p.cap & 255
  if (address === 0x6c22) return p.destination & 255
  if (address === 0x6c23) return (p.counters.length - 1) & 255
  if (address === 0x6c24) return p.reserved & 255
  if (address >= 0x6c6a && address < 0x6c6a + p.warnings.length) return p.warnings[address - 0x6c6a] & 255
  if (address >= 0x6c7e && address < 0x6c7e + p.counters.length) return p.counters[address - 0x6c7e] & 255
  return fallback()
}
