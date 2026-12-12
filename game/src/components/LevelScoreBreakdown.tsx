import type { C64ScoreResult } from '../game/engine/c64Score'

export interface LevelScoreSummary extends C64ScoreResult {
  remainingTime: number
  remainingCrashes: number
}

/** Actual remaining counters and their C64 point conversions are distinct. */
export function LevelScoreBreakdown({ summary }: { summary: LevelScoreSummary }) {
  return <p>
    Punkty za dostawy: {summary.deliveryPoints} pkt<br />
    Pozostały czas: {summary.remainingTime} × 2 = {summary.timePoints} pkt<br />
    Pozostały limit kolizji: {summary.remainingCrashes} × 10 = {summary.crashPoints} pkt<br />
    Bonus turbo: {summary.turboPoints} pkt
  </p>
}
