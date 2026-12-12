/** Native Locomotion editor bank layout recovered from the C64 save/load code.
 *
 * SAVE writes $7B00 through (but not including) $7CCE: 3 × 80 board cells,
 * 9 × 24-byte level records, and six trailing bytes. The latter are preserved
 * byte-for-byte; selectors are read from $7CC9 + 2*board.
 */
export const C64_BANK_LETTERS = [
  'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X',
] as const

export type C64BankLetter = (typeof C64_BANK_LETTERS)[number]
export type C64BankStore = Record<C64BankLetter, number[] | null>

export const C64_BANK_BYTES = 0x1ce
export const C64_BANK_BOARD_OFFSET = 0x000
export const C64_BANK_BOARD_BYTES = 0x50
export const C64_BANK_BOARD_COUNT = 3
export const C64_BANK_LEVEL_OFFSET = 0x0f0
export const C64_BANK_LEVEL_BYTES = 0x18
export const C64_BANK_LEVEL_COUNT = 9
export const C64_BANK_LEVEL_WORDS = 8
export const C64_BANK_TAIL_OFFSET = 0x1c8
export const C64_BANK_SHAPE_SELECTOR_OFFSET = 0x1c9

export function emptyC64BankStore(): C64BankStore {
  return Object.fromEntries(C64_BANK_LETTERS.map((letter) => [letter, null])) as C64BankStore
}

export function isC64BankBytes(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === C64_BANK_BYTES &&
    value.every((byte) => Number.isInteger(byte) && byte >= 0 && byte <= 0xff)
}

/** Sanitizes persisted/imported JSON without inventing bytes for empty slots. */
export function isC64BankStore(value: unknown): value is C64BankStore {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const source = value as Record<string, unknown>
  return C64_BANK_LETTERS.every((letter) => source[letter] === null || isC64BankBytes(source[letter]))
}

export function normalizeC64BankStore(value: unknown): C64BankStore {
  const out = emptyC64BankStore()
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out
  const source = value as Record<string, unknown>
  for (const letter of C64_BANK_LETTERS) {
    const bytes = source[letter]
    if (bytes === null || bytes === undefined) continue
    if (isC64BankBytes(bytes)) out[letter] = [...bytes]
  }
  return out
}

export function c64BankBoard(bytes: readonly number[], boardIndex: number): number[] {
  assertBankAndIndex(bytes, boardIndex, C64_BANK_BOARD_COUNT)
  const start = C64_BANK_BOARD_OFFSET + boardIndex * C64_BANK_BOARD_BYTES
  return bytes.slice(start, start + C64_BANK_BOARD_BYTES)
}

export function writeC64BankBoard(bytes: readonly number[], boardIndex: number, board: readonly number[]): number[] {
  assertBankAndIndex(bytes, boardIndex, C64_BANK_BOARD_COUNT)
  if (board.length !== C64_BANK_BOARD_BYTES || board.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 0xff)) {
    throw new Error('C64 board data must contain exactly 80 bytes')
  }
  const out = [...bytes]
  const start = C64_BANK_BOARD_OFFSET + boardIndex * C64_BANK_BOARD_BYTES
  out.splice(start, C64_BANK_BOARD_BYTES, ...board)
  return out
}

/** Eight 16-bit big-endian words from one original 24-byte level record. */
export function c64BankLevelWords(bytes: readonly number[], levelIndex: number): number[] {
  assertBankAndIndex(bytes, levelIndex, C64_BANK_LEVEL_COUNT)
  const start = C64_BANK_LEVEL_OFFSET + levelIndex * C64_BANK_LEVEL_BYTES
  return Array.from({ length: C64_BANK_LEVEL_WORDS }, (_, word) =>
    (bytes[start + word * 2] << 8) | bytes[start + word * 2 + 1])
}

export function writeC64BankLevelWords(bytes: readonly number[], levelIndex: number, words: readonly number[]): number[] {
  assertBankAndIndex(bytes, levelIndex, C64_BANK_LEVEL_COUNT)
  if (words.length !== C64_BANK_LEVEL_WORDS || words.some((word) => !Number.isInteger(word) || word < 0 || word > 0xffff)) {
    throw new Error('C64 level records must contain exactly eight 16-bit words')
  }
  const out = [...bytes]
  const start = C64_BANK_LEVEL_OFFSET + levelIndex * C64_BANK_LEVEL_BYTES
  words.forEach((word, index) => {
    out[start + index * 2] = word >> 8
    out[start + index * 2 + 1] = word & 0xff
  })
  return out
}

export function c64BankShapeSelector(bytes: readonly number[], boardIndex: number): number {
  assertBankAndIndex(bytes, boardIndex, C64_BANK_BOARD_COUNT)
  return bytes[C64_BANK_SHAPE_SELECTOR_OFFSET + boardIndex * 2]
}

function assertBankAndIndex(bytes: readonly number[], index: number, count: number): void {
  if (bytes.length !== C64_BANK_BYTES || bytes.some((byte) => !Number.isInteger(byte) || byte < 0 || byte > 0xff)) {
    throw new Error(`C64 bank must contain exactly ${C64_BANK_BYTES} bytes`)
  }
  if (!Number.isInteger(index) || index < 0 || index >= count) throw new Error(`bad C64 bank index ${index}`)
}
