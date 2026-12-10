// HD usability policy: fast-forward only empty original scheduler attempts so
// the first station starts warning within 100 PAL frames. Nothing is spawned,
// and no RNG byte is consumed, during those skipped attempts. This changes
// only the initial idle time; it is not a claim about the C64 raster phase.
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
