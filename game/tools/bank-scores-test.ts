import assert from 'node:assert/strict'
import { loadSave, submitBankScore } from '../src/game/storage'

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
console.log('C64 bank hiscores ok: independent A–X tables, per-bank nick best and persistence')
