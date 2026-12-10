import type { C64Traffic } from './c64Traffic'

/** Source-derived live scheduler fields read by $71F1. This is a small
 * mapping from game state, not C64 RAM or CPU emulation. Other mutable source
 * bytes remain approximated by the caller's static snapshot/fallback. */
export function sourceTrafficMemoryByte(address: number, traffic: C64Traffic, divider: number, fallback: () => number): number {
  const p = traffic.spawner
  if (address === 0x6c17) return divider & 255
  if (address === 0x6c18) return p.cap & 255
  if (address === 0x6c22) return p.destination & 255
  if (address === 0x6c23) return (p.counters.length - 1) & 255
  if (address === 0x6c24) return p.reserved & 255
  if (address >= 0x6c6a && address < 0x6c6a + p.warnings.length) return p.warnings[address - 0x6c6a] & 255
  if (address >= 0x6c7e && address < 0x6c7e + p.counters.length) return p.counters[address - 0x6c7e] & 255
  return fallback()
}
