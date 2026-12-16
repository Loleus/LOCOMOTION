/** Pointer routing for the board canvas.
 *
 * The C64 uses fire to toggle a switch when pressed on it and to hold turbo
 * everywhere else. On mouse, left click follows that rule; right click remains
 * an alternate turbo-only control.
 *
 * Chromium reports `pointerdown` only when the FIRST mouse button goes down
 * (the pointer events of a mouse describe the whole button set, not a single
 * button), so the mouse is routed through the compatibility mouse events,
 * which carry one event per button. Touch and pen keep the pointer events.
 */
export type PointerAction = 'switch' | 'turbo' | 'switch-or-turbo' | 'none'

/** Action of a pointerdown for touch and pen: the primary contact toggles a
 * switch under the pointer and is a turbo hold anywhere else. */
export function resolvePointerAction(pointerType: string, button: number): PointerAction {
  if (pointerType === 'mouse') return 'none'
  if (button === 0 || button === -1) return 'switch-or-turbo'
  return 'none'
}

/** Left mouse follows C64 fire: switch on a junction, turbo elsewhere; right is turbo-only. */
export function resolveMouseAction(button: number): PointerAction {
  if (button === 0) return 'switch-or-turbo'
  if (button === 2) return 'turbo'
  return 'none'
}

/** True for the compatibility mouse events a touch produces. */
export function isTouchGeneratedMouse(native: MouseEvent): boolean {
  const caps = (native as unknown as {sourceCapabilities?: {firesTouchEvents?: boolean}}).sourceCapabilities
  return caps?.firesTouchEvents === true
}

export type PointerEffect = 'toggle-switch' | 'turbo'

/** Effects of a press for a given action and whether it hit a switch.
 *
 * Right mouse yields turbo regardless of position. Left mouse chooses between
 * toggling a switch and turbo based on the board tile under the pointer. */
export function pointerEffects(action: PointerAction, onSwitch: boolean): PointerEffect[] {
  switch (action) {
    case 'switch':
      return onSwitch ? ['toggle-switch'] : []
    case 'turbo':
      return ['turbo']
    case 'switch-or-turbo':
      return onSwitch ? ['toggle-switch'] : ['turbo']
    default:
      return []
  }
}

/** Full board routing for one press: the button decides the action, the
 * position decides whether a switch is under the pointer. */
export function boardPointerEffects(action: PointerAction, onSwitch: boolean): PointerEffect[] {
  return pointerEffects(action, onSwitch)
}

/** Run the effects of a press through the board handlers. */
export function applyPointerEffects(
  effects: PointerEffect[],
  handlers: {toggleSwitch: () => void; startTurbo: () => void},
): void {
  for (const effect of effects) {
    if (effect === 'toggle-switch') handlers.toggleSwitch()
    else handlers.startTurbo()
  }
}

/** The original turbo gate ($37).
 *
 * $717E runs on a fire press: with the cursor over a switch tile it toggles
 * that switch and leaves $37 = 0 (gated), otherwise it sets $37 = $FF. The
 * turbo decision at $6DF5 needs BOTH the held fire ($53) and $37 = $FF, so a
 * switch change and the turbo are mutually exclusive: changing a switch
 * releases the turbo, and the turbo only comes back with a fresh press.
 */
export class TurboGate {
  private gated = false

  /** A switch was changed: the gate closes ($37 = 0). */
  switchChanged(): void {
    this.gated = true
  }

  /** A fresh turbo press away from a switch opens the gate ($37 = $FF). */
  turboPressed(): void {
    this.gated = false
  }

  /** True while the turbo is blocked by the last switch change. */
  get isGated(): boolean {
    return this.gated
  }
}
