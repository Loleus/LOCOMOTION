import type { C64CrashSprite } from './types'

/** Presentation state recovered from the original C64 collision path.
 * $70CF selects opposite directions from $7176/$717A; $7053 advances
 * sprite frames $21-$32, moves one pixel per logic tick, and clears each
 * slot after 32 ticks. This does not decide collision/gameplay outcomes. */
export type C64CrashPair = readonly [C64CrashSprite, C64CrashSprite]

const FIRST_DIRECTION = [0x09, 0x03, 0x0c, 0x06] as const
const OPPOSITE_DIRECTION = [0x06, 0x0c, 0x03, 0x09] as const

export function createC64CrashSprite(x: number, y: number, paletteIndex: number): C64CrashSprite {
  return {x, y, previousX: x, previousY: y, frame: 0x20, direction: 0, ticksRemaining: 32, paletteIndex}
}

/** Exact direction pair selected by $70CF from one $71F1 random byte. */
export function setC64CrashDirections(pair: C64CrashPair, randomByte: number): void {
  const index = randomByte & 3
  pair[0].direction = FIRST_DIRECTION[index]
  pair[1].direction = OPPOSITE_DIRECTION[index]
}

/** One $7053 call. Returns false on the 32nd tick when the source clears it. */
export function tickC64CrashSprite(sprite: C64CrashSprite): boolean {
  sprite.previousX = sprite.x
  sprite.previousY = sprite.y
  sprite.frame++
  if (sprite.frame >= 0x33) sprite.frame = 0x21

  // The source performs the diagonal move only when both VIC coordinates
  // are away from their zero/255 sentinels.
  if (sprite.x !== 0 && sprite.x !== 255 && sprite.y !== 0 && sprite.y !== 255) {
    if (sprite.direction & 0x01) sprite.y = (sprite.y - 1) & 255
    if (sprite.direction & 0x02) sprite.x = (sprite.x + 1) & 255
    if (sprite.direction & 0x04) sprite.y = (sprite.y + 1) & 255
    if (sprite.direction & 0x08) sprite.x = (sprite.x - 1) & 255
  }
  sprite.ticksRemaining = (sprite.ticksRemaining - 1) & 255
  if (sprite.ticksRemaining === 0) {
    sprite.frame = 0x34
    sprite.x = 0
    sprite.y = 0
    sprite.previousX = 0
    sprite.previousY = 0
    return false
  }
  return true
}
