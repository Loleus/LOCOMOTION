import assert from 'node:assert/strict'
import { loadSave, submitBankScore, submitOwnBankScore, recordBankProgress, resetBankProgress, resetBankLevels, unlockBankLevels } from '../src/game/storage'

const store = new Map<string, string>()
globalThis.localStorage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value) },
  removeItem: (key: string) => { store.delete(key) },
  clear: () => store.clear(),
  key: (index: number) => [...store.keys()][index] ?? null,
  get length() { return store.size },
} as Storage

const save = loadSave()
submitBankScore(save, 'B', 1200, 18, 'MIRA')
submitBankScore(save, 'C', 700, 27, 'MIRA')
assert.deepEqual(save.scoresByBank.B.map((row) => [row.name, row.score]), [['MIRA', 1200]])
assert.deepEqual(save.scoresByBank.C.map((row) => [row.name, row.score]), [['MIRA', 700]],
  'the same nick is ranked independently in each bank')
submitBankScore(save, 'B', 1500, 18, 'MIRA')
submitBankScore(save, 'B', 800, 18, 'MIRA')
assert.deepEqual(save.scoresByBank.B.map((row) => [row.name, row.score]), [['MIRA', 1500]],
  'only the player best remains in that bank')
assert.deepEqual(loadSave().scoresByBank.C.map((row) => [row.name, row.score]), [['MIRA', 700]],
  'bank score tables round-trip through persistent save data')
assert.throws(() => submitBankScore(save, 'Y', 100, 1, 'BAD'), /Invalid C64 game bank/)
submitOwnBankScore(save, 'B', 2200, 11, 'MIRA')
assert.equal(save.scoresByBank.B[0].score, 1500, 'own-menu runs must not alter the original C64 hiscore table')
assert.equal(save.ownScoresByBank.B[0].score, 2200)

recordBankProgress(save, 'A', 1, 50)
assert.equal(save.bankProgress.A.furthestLevel, 1)
assert.equal(save.bankUnlocked.A, undefined, 'one cleared level does not unlock level selection')
recordBankProgress(save, 'A', 9, 900)
assert.equal(save.bankUnlocked.A, true, 'clearing the ninth level unlocks the bank levels')
assert.equal(save.bankProgress.A.score, 900)
assert.equal(save.bankProgress.B, undefined, 'progress stays scoped to the played bank')
resetBankProgress(save, 'A')
assert.equal(save.bankProgress.A.furthestLevel, 0)
assert.equal(save.bankUnlocked.A, true, 'progress reset does not silently relock levels')
resetBankLevels(save, 'A')
assert.equal(save.bankUnlocked.A, undefined)
assert.equal(save.bankProgress.A.furthestLevel, 0, 'level reset preserves progress-reset scope')
unlockBankLevels(save, 'X')
assert.equal(save.bankUnlocked.X, true, 'bank-scoped unlock accepts each visible bank slot')
console.log('C64 bank hiscores and bank-local campaign progress ok')
