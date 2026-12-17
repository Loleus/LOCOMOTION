/** Temporary runtime probe for transition stalls. In the browser console run
 *  `locoPerf()` after reproducing; only spans >= 20 ms are retained. */
export type PerfSample = { at: number; name: string; ms: number; detail?: string }
const samples: PerfSample[] = []
const MAX_SAMPLES = 120

function retain(sample: PerfSample) {
  samples.push(sample)
  if (samples.length > MAX_SAMPLES) samples.shift()
  if (sample.ms >= 50) {
    console.warn(`[locoPerf] ${sample.name}: ${sample.ms.toFixed(1)} ms${sample.detail ? ` (${sample.detail})` : ''}`)
  }
}

export function perfStart(): number {
  return performance.now()
}

export function perfEnd(name: string, startedAt: number, detail?: string): number {
  const ms = performance.now() - startedAt
  if (ms >= 20) retain({ at: performance.now(), name, ms, detail })
  return ms
}

if (typeof window !== 'undefined') {
  const debugWindow = window as Window & { locoPerf?: () => PerfSample[]; locoPerfReset?: () => void }
  debugWindow.locoPerf = () => samples.slice()
  debugWindow.locoPerfReset = () => { samples.length = 0 }
  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) retain({ at: entry.startTime, name: 'browser.longtask', ms: entry.duration })
      })
      observer.observe({ type: 'longtask', buffered: true })
    } catch { /* Long Tasks API is not available in every browser. */ }
  }
}
