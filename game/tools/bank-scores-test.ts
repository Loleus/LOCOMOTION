import assert from 'node:assert/strict'
import { loadSave, submitScore, submitBankScore, submitOwnBankScore, recordBankProgress, markBankLevelCleared, isBankLevelCompleted, shouldScoreBankLevel, isBankComplete, shouldShowLevelCompletionCheck, maxPlayableBankLevel, nextIncompleteBankLevel, getBankScore, resetBankProgress, resetBankLevels, unlockBankLevels, addPlayer, selectPlayer, checkpointBankProgress, lockBankPlayer, unlockBankPlayer, completeBankProgress } from '../src/game/storage'

const store = new Map<string, string>()
globalThis.localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value) },
  removeItem: (key: string) => { store.delete(key) },
  clear: () => store.clear(),
  key: (index: number) => [...store.keys()][index] ?? null,
  get length() { return store.size },
} as Storage

store.set('locobots-save-v2', JSON.stringify({
  playerName: 'OLD PLAYER',
  bankProgress: { B: { furthestLevel: 4, score: 700 } },
  bankUnlocked: {},
}))
const migrated = loadSave()
assert.equal(migrated.bankProgress.B.currentLevel, 5, 'legacy cleared-level progress migrates to the next resume level')
assert.deepEqual(migrated.bankProgress.B.completedLevels, [1, 2, 3, 4], 'legacy sequential progress migrates to per-level completion marks')
assert.equal(migrated.players[0].name, 'OLD PLAYER', 'legacy save becomes a selectable player profile')
store.clear()
store.set('locobots-save-v2', JSON.stringify({
  playerName: 'UNLOCKED', bankProgress: { A: { furthestLevel: 4, currentLevel: 5, score: 400 } }, bankUnlocked: { A: true },
}))
assert.deepEqual(loadSave().bankProgress.A.completedLevels, [4],
  'legacy all-unlocked progress cannot falsely mark unplayed lower levels as completed')
store.clear()

const firstRegistration = loadSave()
assert.deepEqual(firstRegistration.players.map((player) => player.name), ['PLAYER'])
addPlayer(firstRegistration, 'MIRA')
assert.deepEqual(firstRegistration.players.map((player) => player.name), ['MIRA'],
  'the first real nick replaces the unused PLAYER starter placeholder')
assert.equal(firstRegistration.playerName, 'MIRA')
store.clear()

const save = loadSave()
submitBankScore(save, 'B', 1200, 18, 'MIRA')
submitBankScore(save, 'C', 700, 27, 'MIRA')
assert.deepEqual(save.scoresByBank.B.map((row) => [row.name, row.score]), [['MIRA', 1200]])
assert.deepEqual(save.scoresByBank.C.map((row) => [row.name, row.score]), [['MIRA', 700]],
  'the same nick is ranked independently in each bank')
submitBankScore(save, 'B', 1500, 18, 'MIRA')
submitBankScore(save, 'B', 800, 18, 'MIRA')
assert.deepEqual(save.scoresByBank.B.map((row) => [row.name, row.score]), [['MIRA', 1500], ['MIRA', 1200], ['MIRA', 800]],
  'every run gets its own ranked row, including repeat runs under one nick')
assert.deepEqual(loadSave().scoresByBank.B.map((row) => [row.name, row.score]), [['MIRA', 1500], ['MIRA', 1200], ['MIRA', 800]],
  'same-nick rows survive loading saved scores')
assert.deepEqual(loadSave().scoresByBank.C.map((row) => [row.name, row.score]), [['MIRA', 700]],
  'bank score tables round-trip through persistent save data')
submitScore(save, 400, 1, 'MIRA')
submitScore(save, 600, 2, 'MIRA')
assert.deepEqual(loadSave().scores.map((row) => [row.name, row.score]), [['MIRA', 600], ['MIRA', 400]],
  'campaign scores also preserve each run with repeated nicknames')
assert.throws(() => submitBankScore(save, 'Y', 100, 1, 'BAD'), /Invalid C64 game bank/)
submitOwnBankScore(save, 'B', 2200, 11, 'MIRA')
submitOwnBankScore(save, 'B', 2400, 11, 'MIRA')
assert.equal(save.scoresByBank.B[0].score, 1500, 'own-menu runs must not alter the original C64 hiscore table')
assert.deepEqual(save.ownScoresByBank.B.map((row) => [row.name, row.score]), [['MIRA', 2400], ['MIRA', 2200]],
  'own-menu runs also add one row per attempt for the same nick')
checkpointBankProgress(save, 'B', 4, 3200)
submitBankScore(save, 'B', 3200, 18, 'MIRA')
checkpointBankProgress(save, 'B', 4, 0)
assert.deepEqual(save.scoresByBank.B.map((row) => [row.name, row.score]), [['MIRA', 3200], ['MIRA', 1500], ['MIRA', 1200], ['MIRA', 800]],
  'new run appends a row and leaves previous hiscore rows untouched')
assert.equal(save.bankProgress.B.score, 0, 'the next run starts at zero carried points')
assert.equal(save.bankProgress.B.currentLevel, 4, 'the player can continue from the saved bank level')
checkpointBankProgress(save, 'D', 2, 1250)
const carriedScore = getBankScore(save, 'D')
checkpointBankProgress(save, 'D', 8, carriedScore)
assert.equal(getBankScore(save, 'D'), 1250, 'changing to another level preserves the bank score')

assert.equal(maxPlayableBankLevel(save, 'A'), 1, 'the first play exposes only the first level')
assert.equal(nextIncompleteBankLevel(save, 'A'), 1)
recordBankProgress(save, 'A', 1, 50)
assert.equal(save.bankProgress.A.furthestLevel, 1)
assert.equal(maxPlayableBankLevel(save, 'A'), 2, 'the first run reveals the next level sequentially')
assert.equal(nextIncompleteBankLevel(save, 'A'), 2)
assert.deepEqual(save.bankProgress.A.completedLevels, [1])
assert.equal(shouldScoreBankLevel(save, 'A', 1), false, 'a completed level can be replayed without scoring')
assert.equal(shouldScoreBankLevel(save, 'A', 2), true, 'the next uncleared level remains scoreable')
assert.equal(isBankLevelCompleted(save, 'A', 1), true)
assert.equal(isBankComplete(save, 'A'), false)
assert.equal(shouldShowLevelCompletionCheck(save, 'A', 1), true, 'in an incomplete bank, a cleared level keeps its green check')
assert.equal(shouldShowLevelCompletionCheck(save, 'A', 2), false, 'uncleared levels have no completion check')
assert.equal(save.bankUnlocked.A, undefined, 'one cleared level does not unlock level selection')
recordBankProgress(save, 'A', 9, 900)
assert.equal(save.bankUnlocked.A, true, 'clearing the ninth level unlocks the bank levels')
assert.deepEqual(save.bankProgress.A.completedLevels, [1, 9], 'clears may be recorded out of order after unlock')
assert.equal(maxPlayableBankLevel(save, 'A'), 9)
assert.equal(nextIncompleteBankLevel(save, 'A'), 2, 'when all stages are revealed, progression can skip already-cleared stages')
assert.equal(isBankComplete(save, 'A'), false, 'one or more missing clears keep the bank incomplete')
assert.equal(shouldScoreBankLevel(save, 'A', 9), false)
assert.equal(save.bankProgress.A.score, 900)
markBankLevelCleared(save, 'A', 1)
assert.equal(save.bankProgress.A.score, 900, 'replaying a completed level does not alter the carried score')
assert.equal(save.bankProgress.B.currentLevel, 4, 'the failed-run checkpoint remains bank-local')
assert.equal(save.bankProgress.B.score, 0, 'bank B carries no points after a loss')
unlockBankLevels(save, 'C')
recordBankProgress(save, 'C', 7, 700)
assert.equal(isBankComplete(save, 'C'), false, 'clearing an unlocked stage out of order does not complete the bank')
assert.equal(nextIncompleteBankLevel(save, 'C'), 1)
for (let level = 1; level <= 9; level++) recordBankProgress(save, 'C', level, level * 100)
assert.equal(isBankComplete(save, 'C'), true, 'the bank completes only after all nine distinct levels are cleared')
assert.equal(Array.from({ length: 9 }, (_, index) => index + 1).every((level) =>
  !shouldShowLevelCompletionCheck(save, 'C', level)), true, 'hide all level-list checks after the whole bank is complete')
assert.equal(nextIncompleteBankLevel(save, 'C'), null)
completeBankProgress(save, 'C')
assert.equal(isBankComplete(save, 'C'), true, 'bank completion remains visible after the result screen')
resetBankProgress(save, 'C')
assert.equal(isBankComplete(save, 'C'), false, 'resetting bank progress clears its completion set')
resetBankProgress(save, 'A')
assert.equal(save.bankProgress.A.furthestLevel, 0)
assert.equal(save.bankUnlocked.A, true, 'progress reset does not silently relock levels')
resetBankLevels(save, 'A')
assert.equal(save.bankUnlocked.A, undefined)
assert.equal(save.bankProgress.A.furthestLevel, 0, 'level reset preserves progress-reset scope')
unlockBankLevels(save, 'A')
unlockBankLevels(save, 'X')
assert.equal(save.bankUnlocked.X, true, 'bank-scoped unlock accepts each visible bank slot')

addPlayer(save, 'mira')
assert.equal(save.playerName, 'MIRA', 'adding a nick selects the saved player profile')
assert.equal(save.bankProgress.A, undefined, 'new players do not inherit another player bank progress')
assert.equal(save.bankUnlocked.A, undefined, 'new players start with all extra bank levels locked')
selectPlayer(save, 'PLAYER')
assert.equal(save.bankUnlocked.A, true, 'the original player retains their own unlocked bank levels')
selectPlayer(save, 'MIRA')
assert.equal(save.bankUnlocked.A, undefined, 'another player cannot see levels unlocked by PLAYER')
recordBankProgress(save, 'B', 4, 850)
assert.equal(save.bankProgress.B.currentLevel, 5, 'clearing B4 checkpoints resume at B5')
assert.equal(loadSave().bankProgress.B.currentLevel, 5, 'player bank checkpoint persists across reload')
addPlayer(save, 'OLA')
checkpointBankProgress(save, 'A', 3, 420)
assert.equal(save.bankProgress.A.currentLevel, 3)
assert.equal(save.bankProgress.B, undefined, 'different players have independent bank records')
selectPlayer(save, 'MIRA')
assert.equal(save.bankProgress.B.currentLevel, 5, 'switching back restores MIRA bank B checkpoint')
lockBankPlayer(save, 'B')
assert.equal(loadSave().activeBankLock?.playerName, 'MIRA', 'the active bank run survives reload')
assert.equal(selectPlayer(save, 'OLA').playerName, 'OLA', 'player selection remains available during an unfinished bank')
assert.equal(save.activeBankLock, null, 'switching player clears the previous active bank lock')
assert.equal(addPlayer(save, 'JAN').players.some((player) => player.name === 'JAN'), true, 'a new player can be added during an unfinished bank')
assert.equal(save.playerName, 'JAN', 'adding a player selects the new profile immediately')
selectPlayer(save, 'MIRA')
assert.equal(save.bankProgress.B.currentLevel, 5, 'switching back restores MIRA bank B checkpoint')
lockBankPlayer(save, 'B')
completeBankProgress(save, 'B')
assert.equal(save.activeBankLock, null, 'finishing the active bank clears its run marker')
assert.equal(save.bankProgress.B.currentLevel, 1, 'completed bank can be replayed from its beginning')
lockBankPlayer(save, 'B')
unlockBankPlayer(save)
assert.equal(save.activeBankLock, null, 'leaving an unfinished bank clears its run marker')
addPlayer(save, 'JAN')
assert.equal(save.playerName, 'JAN', 'an existing player can be selected after leaving a bank run')
for (let i = 0; i < 100; i++) addPlayer(save, `PLAYER ${String(i).padStart(3, '0')}`)
assert.equal(save.players.length, 104, 'player profiles have no small fixed roster cap')
assert.equal(loadSave().players.length, 104, 'large player rosters persist and can populate the selector dropdown')
selectPlayer(save, 'PLAYER 099')
assert.equal(save.playerName, 'PLAYER 099', 'any saved player can be selected and resume their own run')
console.log('C64 bank highscores, player switching, and expandable player roster ok')
