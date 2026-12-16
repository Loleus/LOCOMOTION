import assert from 'node:assert/strict'
import { gridCellCenter, snapGridCursor, stepGridCursor } from '../src/game/engine/cursorGrid'
import {
  resolvePointerAction,
  resolveMouseAction,
  pointerEffects,
  boardPointerEffects,
  applyPointerEffects,
  TurboGate,
} from '../src/game/engine/pointerInput'

// Tile cursor movement is discrete and lands at cell centers, clamped to the board.
assert.deepEqual(gridCellCenter(0, 0), { x: 12, y: 12 })
assert.deepEqual(snapGridCursor({ x: 35, y: 15 }, 10, 8), { x: 36, y: 12 },
  'authentic pointer movement sticks to the center of each tile')
assert.deepEqual(stepGridCursor(null, 10, 8, 1, 0), { x: 36, y: 12 },
  'the source cursor starts at cell 0,0 and moves one centered cell per repeat')
assert.deepEqual(stepGridCursor({ x: 130, y: 102 }, 10, 8, 1, -1), { x: 156, y: 84 },
  'off-center pointer input snaps the next d-pad step to the destination cell center')
assert.deepEqual(stepGridCursor({ x: 12, y: 12 }, 10, 8, -1, 0), { x: 12, y: 12 },
  'cursor remains centered and clamped at the board edge')

// Left fire toggles switches or holds turbo away from them; right mouse is
// an alternate turbo-only control.
assert.equal(resolveMouseAction(0), 'switch-or-turbo')
assert.equal(resolveMouseAction(2), 'turbo')
assert.equal(resolveMouseAction(1), 'none')

// Touch and pen keep the tap-to-toggle / hold-to-turbo behaviour.
assert.equal(resolvePointerAction('touch', 0), 'switch-or-turbo')
assert.equal(resolvePointerAction('pen', 0), 'switch-or-turbo')
assert.equal(resolvePointerAction('touch', 2), 'none')
// A mouse is routed through the mouse events: its pointer events describe
// the whole button set, so they never carry a single button.
assert.equal(resolvePointerAction('mouse', 0), 'none')
assert.equal(resolvePointerAction('mouse', 2), 'none')

// Left fire: toggles a switch under the pointer; away from a switch it holds turbo.
assert.deepEqual(boardPointerEffects(resolveMouseAction(0), true), ['toggle-switch'])
assert.deepEqual(boardPointerEffects(resolveMouseAction(0), false), ['turbo'])
assert.deepEqual(pointerEffects('switch', true), ['toggle-switch'])
assert.deepEqual(pointerEffects('switch', false), [])

// Right button: turbo only, even when the pointer sits on a switch.
assert.deepEqual(pointerEffects('turbo', true), ['turbo'])
assert.deepEqual(pointerEffects('turbo', false), ['turbo'])

// Touch: switch under the pointer toggles, anywhere else is turbo.
assert.deepEqual(pointerEffects('switch-or-turbo', true), ['toggle-switch'])
assert.deepEqual(pointerEffects('switch-or-turbo', false), ['turbo'])
assert.deepEqual(pointerEffects('none', true), [])

// The board routing is the same decision, ready to use.
assert.deepEqual(boardPointerEffects('switch', true), ['toggle-switch'])
assert.deepEqual(boardPointerEffects('turbo', true), ['turbo'])

// The effects run through the board handlers in order.
const calls: string[] = []
applyPointerEffects(pointerEffects('switch', true), {
  toggleSwitch: () => calls.push('switch'),
  startTurbo: () => calls.push('turbo'),
})
assert.deepEqual(calls, ['switch'])
calls.length = 0
applyPointerEffects(pointerEffects('turbo', true), {
  toggleSwitch: () => calls.push('switch'),
  startTurbo: () => calls.push('turbo'),
})
assert.deepEqual(calls, ['turbo'])

// The original turbo gate ($37): $717E toggles the switch under the cursor
// and clears the gate, so the turbo ($6DF5 needs $53 AND $37) is released
// and needs a fresh press.
const gate = new TurboGate()
assert.equal(gate.isGated, false)
gate.switchChanged()
assert.equal(gate.isGated, true, 'a switch change closes the gate')
gate.turboPressed()
assert.equal(gate.isGated, false, 'a fresh press opens the gate again')

console.log('Pointer routing: left fire switches or turbo; right button turbo only')
