import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {TurboGate} from '../src/game/engine/pointerInput'
import {c64TurboMultiplier} from '../src/game/engine/Engine'

// The original turbo gate, checked against the real 6502.
//
// The IRQ handler at $6DF5 opens the turbo only when BOTH the fire button
// is held ($53 = $FF, set from $DC00 bit 4 by $6E44) AND the gate is open
// ($37 = $FF, set by $7183/$71A0).  A switch change closes the gate.
//
// The oracle runs the real handler for every (divider, held, gate) triple
// and reports how many times the logic block $6E09 was entered.  The
// TypeScript model must agree: turbo means one logic tick per frame, and
// that is exactly `c64TurboMultiplier` applied to the divider.

type Row = {
  divider: number
  held: boolean
  gate: boolean
  frames: number
  logicTicks: number
  expectedNormal: number
  expectedTurbo: number
}

const out = spawnSync('python3', ['../tools/c64_turbo_gate_oracle.py'],
  {encoding: 'utf8', maxBuffer: 16 * 1024 * 1024})
assert.equal(out.status, 0, out.stderr)
const rows = JSON.parse(out.stdout) as Row[]

// All six dividers in the table, times both button states and both gate
// states.
assert.equal(rows.length, 24)

let turboCases = 0
let normalCases = 0

for (const row of rows) {
  const turbo = row.held && row.gate

  // The original: an open gate gives one tick per frame, a closed one
  // gives one every `divider` frames.
  const want = turbo ? row.frames : Math.floor(row.frames / row.divider)
  assert.equal(row.logicTicks, want,
    `6502: divider ${row.divider}, held ${row.held}, gate ${row.gate}`)

  // The product: the gate is modelled by TurboGate, the pace by the
  // multiplier.  A closed gate must leave the multiplier at 1.
  const gate = new TurboGate()
  assert.equal(gate.isGated, false, 'a fresh gate is open')

  // A switch change closes the gate and a fresh press opens it again.
  gate.switchChanged()
  assert.equal(gate.isGated, true, 'a switch change closes the gate')
  if (row.gate) gate.turboPressed()
  assert.equal(gate.isGated, !row.gate,
    `gate state must follow the original $37 (want ${row.gate})`)

  // The speed the model would apply: turbo only with the button held AND
  // the gate open.
  // `params.tick` is the divider divided by 100 (types.ts), so the helper
  // takes 0.06 for divider 6 -- not 6.
  const multiplier = row.held && !gate.isGated ? c64TurboMultiplier(row.divider / 100) : 1
  if (turbo) {
    assert.equal(multiplier, row.divider,
      `turbo must bypass the divider: ${multiplier} != ${row.divider}`)
    turboCases++
  } else {
    assert.equal(multiplier, 1, 'no turbo without the button and the gate')
    normalCases++
  }
}

// The divider table the original uses ($6C11): 6, 5, 4, 3, 2, 1.
const dividers = [...new Set(rows.map(r => r.divider))].sort((a, b) => b - a)
assert.deepEqual(dividers, [6, 5, 4, 3, 2, 1])

console.log(`turbo gate matches the original 6502 for ${rows.length} ` +
  `(divider, button, gate) cases (${turboCases} turbo, ${normalCases} normal); ` +
  `turbo needs both the held button and an open gate`)
