import assert from 'node:assert/strict'
import { isCampaignLevel, advanceCampaign } from '../src/game/campaign'
import { loadSave, persist, resetLevels } from '../src/game/storage'
import { Engine } from '../src/game/engine'

const data = new Map<string, string>()
;(globalThis as any).localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v), removeItem: (k: string) => data.delete(k) }
const count = 108
function play(save: ReturnType<typeof loadSave>, level: number, earned: number) {
  const scoring = isCampaignLevel(level, save.progress.level, count)
  return scoring ? advanceCampaign(save, level, save.progress.score + earned, count) : advanceCampaign(save, level, earned, count)
}
let save = loadSave()
save.maxLevel = count
save = play(save, 62, 500)
assert.deepEqual(save.progress, { level: 1, score: 0 })
persist(save)
save = resetLevels()
assert.equal(save.maxLevel, 1)
assert.deepEqual(save.progress, { level: 1, score: 0 })
// Reach the 24th frontier honestly, unlock all, then clear 71 in practice.
for (let level = 1; level < 24; level++) save = play(save, level, 10)
assert.deepEqual(save.progress, { level: 24, score: 230 })
save.maxLevel = count
save = play(save, 71, 900)
assert.deepEqual(save.progress, { level: 24, score: 230 })
persist(save)
save = resetLevels()
assert.equal(save.maxLevel, 24)
assert.deepEqual(save.progress, { level: 24, score: 230 })
assert.equal(isCampaignLevel(23, 24, count), false)
assert.equal(isCampaignLevel(71, 24, count), false)
assert.equal(isCampaignLevel(24, 24, count), true)
assert.equal(isCampaignLevel(109, 109, count), false)
save = play(save, 24, 10)
assert.deepEqual(save.progress, { level: 25, score: 240 })
assert.equal(save.maxLevel, 25)
let summary: any
const en = new Engine(62, 0, { onResultPending() {}, onDeliver() {}, onCrash() {}, onTick() {}, onGameOver() {}, onLevelClear(s) { summary = s } }, Math.random, { scoring: false })
;(en as any).pendingResult = 'levelclear'
;(en as any).orderPoints = 500
;(en as any).finishPendingResult()
assert.equal(en.score, 0)
assert.equal(summary.timeBonus, 0)
console.log('Campaign progression, unlock-all/reset, practice score, replay and sequential frontier verified')
