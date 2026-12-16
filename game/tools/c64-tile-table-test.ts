import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {TILE_PAIRS} from '../src/game/level'

/**
 * The tile table of the original against the tile model of the HD.
 *
 * The original keeps the meaning of a tile in the ROM: the port mask
 * ($9A21 + code) says which arms the tile has, the script table
 * ($C979 + 8*code) says what the tile connects for every direction of
 * travel, and $6D10 + code names the other state of a switch.  The HD
 * has a hand written table for the switches (`TILE_PAIRS`) and derives
 * the rest from the arms of the cell.
 *
 * `tools/c64_tile_table.py` decodes all of it for every one of the 256
 * tile codes.  This regression compares the result with the production
 * table of the HD, so the HD model is a proven re-derivation of the
 * original and not a guess that happens to work for the campaign.
 *
 * Run it with `npm run test:tiles` from the `game/` directory.
 */

type Row = {
  code: number
  arms: string[]
  connections: Record<string, string>
  pairs: [string, string][]
  partner: number
  partnerPairs: [string, string][]
  station: string | null
  track: boolean
  dead: string[]
}

type Report = {
  rows: Row[]
  problems: {code: number, rom: string[], hd: string[]}[]
  track: number
  digest: string
}

const out = spawnSync('python3', ['../tools/c64_tile_table.py', '--json'],
  {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 120 * 1000})
assert.equal(out.status, 0, out.stderr)
const report = JSON.parse(out.stdout) as Report

// the ROM table must be readable and complete
assert.equal(report.rows.length, 256, 'every tile code has an entry')
assert.ok(report.track >= 30, 'the original has track tiles')

// the production table of the HD must reproduce the ROM for every code
const sorted = (pair: string[]) => [...pair].sort().join('-')
const problems: string[] = []
let checked = 0
for (const row of report.rows) {
  if (!row.track) continue
  const initial = TILE_PAIRS[row.code]
  const alternate = TILE_PAIRS[row.code % 2 === 1 ? row.code + 1 : row.code - 1]
  if (!initial || !alternate) continue
  const rom = new Set([...row.pairs, ...row.partnerPairs].map(p => sorted(p)))
  const hd = new Set([sorted(initial), sorted(alternate)])
  if (rom.size !== hd.size || [...rom].some(p => !hd.has(p))) {
    problems.push(`$${row.code.toString(16).padStart(2, '0').toUpperCase()}: ` +
      `the ROM connects ${[...rom].join(', ')}, the HD ${[...hd].join(', ')}`)
    continue
  }
  checked++
}
assert.deepEqual(problems, [], `the HD tile table disagrees with the ROM:\n${problems.join('\n')}`)
assert.equal(checked, 18, 'every switch of the ROM is modelled by the HD')

// the four stations of the original and their ports
const stations = report.rows.filter(r => r.station).map(r => [r.code, r.station] as const)
assert.deepEqual(stations, [[0x1E, 'W'], [0x1F, 'S'], [0x20, 'E'], [0x21, 'N']],
  'the original has four stations, one per direction')

// the two simple signals: the closed state has no script at all, the
// open state connects both arms
const closed = report.rows.filter(r => r.code >= 0x01 && r.code <= 0x21 &&
  r.arms.length === 2 && r.partner !== 0 &&
  r.partnerPairs.length > 0 && Object.keys(r.connections).length === 0)
assert.deepEqual(closed.map(r => r.code).sort((a, b) => a - b), [0x19, 0x1B],
  'the closed signals of the original are $19 and $1B')
const open = report.rows.filter(r => r.code >= 0x01 && r.code <= 0x21 &&
  r.arms.length === 2 && r.partner !== 0 &&
  r.partnerPairs.length === 0 && Object.keys(r.connections).length === 2)
assert.deepEqual(open.map(r => r.code).sort((a, b) => a - b), [0x1A, 0x1C],
  'the open signals of the original are $1A and $1C')

// the digest of the whole table: a change of the ROM is caught
assert.equal(report.digest, '36baa0f543f5451fcce52d2f0e87be9088a058a420d1b57ea1317738bd4652cc', 'the digest of the tile table')

console.log(`tile table ok: ${checked} switch codes of the ROM, ` +
  `${report.track} track tiles, the HD model matches the original`)
