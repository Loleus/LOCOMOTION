import type { C64ScoreResult } from '../game/engine/c64Score'
import { translate, type Language } from '../game/i18n'

export interface LevelScoreSummary extends C64ScoreResult {
  remainingTime: number
  remainingCrashes: number
}

/** Actual remaining counters and their C64 point conversions are distinct. */
export function LevelScoreBreakdown({ summary, language = 'pl' }: { summary: LevelScoreSummary; language?: Language }) {
  const t = (phrase: string) => translate(language, phrase)
  return <p>
    {t('Punkty za dostawy')}: {summary.deliveryPoints} {t('pkt')}<br />
    {t('Pozostały czas')}: {summary.remainingTime} × 2 = {summary.timePoints} {t('pkt')}<br />
    {t('Pozostały limit kolizji')}: {summary.remainingCrashes} × 10 = {summary.crashPoints} {t('pkt')}<br />
    {t('Bonus turbo')}: {summary.turboPoints} {t('pkt')}
  </p>
}
