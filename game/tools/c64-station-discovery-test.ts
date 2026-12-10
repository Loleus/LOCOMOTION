import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {levelMeta} from '../src/game/level'
import {BOARDS, RAW_LEVELS} from '../src/game/level'

/**
 * Station discovery of the original, against the whole campaign.
 *
 * $6909 calls $7321 right before it drops into $6A76. $7321 walks the tile
 * map at $78E5 and treats every entry between $1E and $21 as a station: it
 * counts them into $6C23, which is the modulus the destination index wraps
 * against in $71E0, and it stores the map index of each station in $6C92.
 *
 * The tile map is a copy of the level chunk at $7B00, made by $7856 with a
 * stride of 13 bytes per row over 10 columns. The chunk offset comes from
 * the level parameter record through $6A6D. The station tile code carries
 * the port mask of the station in the $9A21 table: $1E=$08 (left), $1F=$04
 * (down), $20=$02 (right), $21=$01 (up).
 *
 * The regression runs the original for all 108 campaign levels and compares
 * the station count, the station positions, the station order and the level
 * parameters with the HD data.
 */
type Source = {
  level: number
  stations: number
  addrs: number[]
  positions: [number, number][]
  geometry: [number, number][]
  tiles: number[]
  masks: number[]
  maxRobots: number
  spawnInterval: number
  divider: number
}

const out = spawnSync('python3', ['../tools/c64_station_audit.py'],
  {encoding: 'utf8', maxBuffer: 32 * 1024 * 1024})
assert.equal(out.status, 0, out.stderr)
const rows = JSON.parse(out.stdout) as Source[]
assert.equal(rows.length, 108, 'the audit covers the whole campaign')

const boards = new Map(BOARDS.map(b => [b.name, b]))
let stations = 0
for (const row of rows) {
  const level = RAW_LEVELS[row.level - 1]
  const board = boards.get(level.board)
  assert.ok(board, `level ${row.level} board ${level.board}`)

  // The station count of the original is $6C23 plus one.
  assert.equal(row.stations, board.stations.length,
    `level ${row.level} station count`)

  // The original keeps its own pixel geometry for the 104 map slots in the
  // tables $C768 (x) and $C7D0 (y), and $6AFD reads them with the map index
  // of the station.  That geometry is the authoritative position, and it
  // agrees with the 13 byte stride of the tile map at $78E5.
  assert.deepEqual(row.geometry, row.positions,
    `level ${row.level} geometry tables against the 13 byte stride`)

  // The original stores the station in scan order of the tile map, which is
  // top to bottom and left to right. The HD stores the position in cell
  // units, so the tile column is the cell column minus one.
  const hd = board.stations.map(([x, y]) => [x - 0.5, y - 0.5] as [number, number])
  assert.deepEqual(row.positions, hd, `level ${row.level} station positions`)

  // Every station carries a station tile code, which encodes the port mask
  // of the station in the $9A21 table.
  for (const tile of row.tiles) {
    assert.ok(tile >= 0x1E && tile <= 0x21,
      `level ${row.level} station tile $${tile.toString(16)}`)
  }
  for (const mask of row.masks) {
    assert.ok([0x08, 0x04, 0x02, 0x01].includes(mask),
      `level ${row.level} station port mask $${mask.toString(16)}`)
  }

  // The campaign parameters of the original and the HD agree.
  const meta = levelMeta(row.level)
  assert.equal(row.maxRobots, meta.maxRobots, `level ${row.level} maxRobots`)
  assert.equal(row.spawnInterval, meta.spawnInterval, `level ${row.level} spawnInterval`)
  assert.equal(row.divider, Math.round((meta.tick ?? 0) * 100),
    `level ${row.level} tick divisor`)

  stations += row.stations
}

// The station tiles of A1 in the original: A leaves downwards, B upwards,
// C to the right.
assert.deepEqual(rows[0].tiles, [0x1F, 0x21, 0x20], 'A1 station tiles')
assert.deepEqual(rows[0].masks, [0x04, 0x01, 0x02], 'A1 station port masks')
assert.deepEqual(rows[0].positions, [[9, 0], [2, 4], [4, 4]], 'A1 station positions')
assert.deepEqual(rows[0].addrs, [9, 54, 56], 'A1 station map indexes')
assert.equal(rows[0].stations, 3)
assert.equal(rows[0].maxRobots, 3)
assert.equal(rows[0].spawnInterval, 4)
assert.equal(rows[0].divider, 2)

console.log(`Station discovery: $7321 scans the $78E5 tile map for codes $1E..$21, ` +
  `counts them into $6C23 and stores their map index in $6C92; ` +
  `${rows.length} levels and ${stations} stations agree with the HD data`)
