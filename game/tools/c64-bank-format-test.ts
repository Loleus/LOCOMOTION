import {
  C64_BANK_BYTES,
  C64_BANK_LETTERS,
  C64_BANK_LEVEL_OFFSET,
  C64_BANK_SHAPE_SELECTOR_OFFSET,
  c64BankBoard,
  c64BankLevelWords,
  c64BankShapeSelector,
  emptyC64BankStore,
  isC64BankStore,
  normalizeC64BankStore,
  writeC64BankBoard,
  writeC64BankLevelWords,
} from '../src/game/c64Banks'
import { loadSave, persist } from '../src/game/storage'

const bank = Array.from({ length: C64_BANK_BYTES }, (_, i) => i & 0xff)
if (c64BankBoard(bank, 0).length !== 80 || c64BankBoard(bank, 2)[0] !== bank[160]) {
  throw new Error('C64 banks must expose three row-major 80-byte board records')
}
const replacement = Array.from({ length: 80 }, (_, i) => 0x21 - (i % 0x22))
const withBoard = writeC64BankBoard(bank, 1, replacement)
if (c64BankBoard(withBoard, 1).some((value, i) => value !== replacement[i]) ||
    c64BankBoard(withBoard, 0).some((value, i) => value !== bank[i])) {
  throw new Error('writing one C64 board must preserve the other two')
}

const words = [0x0001, 0x0203, 0x4567, 0x89ab, 0xcdef, 0x1000, 0x7fff, 0xffff]
const withLevel = writeC64BankLevelWords(bank, 8, words)
if (c64BankLevelWords(withLevel, 8).some((value, i) => value !== words[i])) {
  throw new Error('C64 level words must round-trip as big-endian 16-bit values')
}
const recordOffset = C64_BANK_LEVEL_OFFSET + 8 * 24
if (withLevel[recordOffset + 16] !== bank[recordOffset + 16]) {
  throw new Error('the unused half of each 24-byte level record must be preserved')
}

const selectorBank = [...bank]
selectorBank[C64_BANK_SHAPE_SELECTOR_OFFSET + 2 * 2] = 6
if (c64BankShapeSelector(selectorBank, 2) !== 6) throw new Error('shape selectors use the source 2-byte stride')

const store = emptyC64BankStore()
store.M = bank
store.X = withLevel
const decoded = JSON.parse(JSON.stringify(store)) as unknown
if (!isC64BankStore(decoded) || normalizeC64BankStore(decoded).M?.length !== C64_BANK_BYTES ||
    normalizeC64BankStore(decoded).X?.[recordOffset] !== withLevel[recordOffset]) {
  throw new Error('all M-X bank slots must survive JSON serialization')
}
if (C64_BANK_LETTERS.length !== 12 || C64_BANK_LETTERS[0] !== 'M' || C64_BANK_LETTERS[11] !== 'X') {
  throw new Error('bank set must be exactly M-X')
}
const malformed = { ...store, N: [1, 2, 3] }
if (isC64BankStore(malformed)) throw new Error('short native bank data must be rejected')

const localData = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => localData.get(key) ?? null,
    setItem: (key: string, value: string) => { localData.set(key, value) },
    removeItem: (key: string) => { localData.delete(key) },
  },
})
const save = loadSave()
if (C64_BANK_LETTERS.some((letter) => save.c64Banks[letter] !== null)) {
  throw new Error('new browser saves must leave uninitialized native banks empty')
}
save.c64Banks.M = bank
persist(save)
const reloadedBank = loadSave().c64Banks.M
if (!reloadedBank || reloadedBank.some((byte, index) => byte !== bank[index])) {
  throw new Error('all native bank bytes must persist unchanged in browser localStorage')
}

console.log('C64 native banks: M-X slots, exact 462-byte format, localStorage persistence and JSON round-trip')
