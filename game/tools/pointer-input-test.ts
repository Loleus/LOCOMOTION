import assert from 'node:assert/strict'
import {
  resolvePointerAction,
  resolveMouseAction,
  pointerEffects,
  boardPointerEffects,
  applyPointerEffects,
  TurboGate,
} from '../src/game/engine/pointerInput'

// The C64 board uses the LEFT mouse button for the switches and the RIGHT
// button for the momentary turbo. Nothing else: the right button must never
// change a switch, the left button must never accelerate.
assert.equal(resolveMouseAction(0), 'switch')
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

// Left button: toggles a switch under the pointer, and never starts turbo.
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

console.log('Pointer routing: left button switches only, right button turbo only')
