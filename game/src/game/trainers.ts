/** Set either flag to false to forbid that trainer in scoring campaign runs.
 * Practice remains unrestricted. Saved settings are ignored while forbidden. */
export const ALLOW_INFINITE_TIME_IN_SCORED_GAME: boolean = true
export const ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME: boolean = true

import type { Settings } from './storage'

export function effectiveTrainers(settings: Settings, scoring: boolean,
  allowTime = ALLOW_INFINITE_TIME_IN_SCORED_GAME, allowNoCollisions = ALLOW_DISABLE_COLLISIONS_IN_SCORED_GAME) {
  return {
    infiniteTime: settings.trainerTime && (!scoring || allowTime),
    collisionsEnabled: !settings.trainerNoCollisions || (scoring && !allowNoCollisions),
  }
}
