import type { SaveData } from './storage'

/** Only the current campaign frontier can earn points or advance progress.
 * Codes and unlock-all grant access, not campaign credit. */
export function isCampaignLevel(level: number, progressLevel: number, levelCount: number): boolean {
  return level >= 1 && level <= levelCount && level === progressLevel
}

/** Apply a campaign win only if it still belongs to the actual frontier. */
export function advanceCampaign(save: SaveData, level: number, score: number, levelCount: number): SaveData {
  if (!isCampaignLevel(level, save.progress.level, levelCount)) return save
  const next = Math.min(level + 1, levelCount)
  return { ...save, maxLevel: Math.max(save.maxLevel, next), progress: { level: next, score } }
}
