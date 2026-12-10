import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'

/**
 * The oracle of the original against the original's own code.
 *
 * `tools/c64_route_oracle.py` is a Python re-implementation of the
 * original's tile script interpreter: the tile code of a cell owns a
 * script per heading, and the script walks the train to the next cell.
 * The route parity regression (`game/tools/c64-route-parity-test.ts`)
 * compares the HD graph with the routes of that oracle, so the whole
 * proof rests on the oracle being faithful.
 *
 * This regression closes that gap: `tools/c64_route_execution.py` runs
 * the ORIGINAL 6502 code ($6AE5 materialises a train on a station,
 * $750E moves every train one step) and records the map index the train
 * really visits.  The cells the original drives a train through must be
 * the cells the oracle computes, for every station of every campaign
 * level.
 *
 * The train gets the destination the oracle's route ends at, so it
 * delivers exactly where the route says; a route that ends at a closed
 * switch gets a destination the route never visits.  The wait at a
 * junction ($FD waits for the timer $77) does not change the route and
 * is shortened to one step, which keeps the run at about a minute.
 *
 * Run it with `npm run test:routes:execution` from the `game/` directory.
 */

type Row = {
  level: number
  station: number
  cell: [number, number]
  destination: number
  oracle: [number, number][]
  executed: [number, number][]
  oracleFinal: string
  executedFinal: string
  same: boolean
}

type Report = {
  levels: number
  routes: number
  cells: number
  mismatch: number
  digest: string
  rows: Row[]
}

/**
 * The digest of every route the original really drives a train through.
 * It changes when the source data or the original's routing changes; a
 * deliberate change has to update this constant with the review of the
 * diff.
 */
const EXECUTION_DIGEST =
  '6715c0c3a5e738b6886cd3a8a387ac82c51834bf13d873fa68c7e4c1dde7f15f'

const out = spawnSync('python3', ['../tools/c64_route_execution.py'],
  {encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 30 * 60 * 1000})
assert.equal(out.status, 0, out.stderr)
const report = JSON.parse(out.stdout) as Report

assert.equal(report.levels, 108, 'the whole campaign is covered')
assert.equal(report.routes, 575, 'every station of the campaign is driven')
assert.equal(report.mismatch, 0,
  `the original drives other routes than the oracle:\n${JSON.stringify(report.rows, null, 1)}`)
assert.equal(report.digest, EXECUTION_DIGEST,
  'the routes the original drives changed — review the source data and update the digest')

console.log(`route execution ok: ${report.routes} station routes of the original 6502 code, ` +
  `${report.cells} cells, ${report.mismatch} mismatches`)
