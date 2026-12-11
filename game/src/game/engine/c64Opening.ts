// Optional legacy HD usability policy retained for controlled comparisons.
// Production gameplay now keeps the original empty-board scheduler timing.
export const MAX_INITIAL_WARNING_FRAMES = 100
export function accelerateOpening(counters: number[], interval: number, divider: number) {
  // DEC zero wraps to 255: it needs 256 decrements to trigger.
  const first = Math.min(...counters.map(c => c || 256))
  const allowed = Math.max(1, Math.floor(MAX_INITIAL_WARNING_FRAMES / ((interval + 1) * divider)))
  const skipped = Math.max(0, first - allowed)
  return {
    counters: counters.map(c => (c - skipped) & 255),
    destination: skipped % counters.length,
    skipped,
  }
}
