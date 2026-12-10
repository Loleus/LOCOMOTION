/** Original C64 result-screen arithmetic ($84C9 and $9B14).
 * HD maps either 2x or 4x to the original binary turbo-enabled flag;
 * exact 50 Hz input phase and C64's single acceleration mode differ. */
export interface C64ScoreInput {
  success: boolean
  time: number
  crashes: number
  delivered: number
  turbo: number
  prior: number
}
export interface C64ScoreResult {
  level: number
  timePoints: number
  crashPoints: number
  deliveryPoints: number
  turboPoints: number
  cumulative: number
}
const MAX = 1_000_000
export function calculateC64Score(input: C64ScoreInput): C64ScoreResult {
  const timePoints = input.success ? input.time * 2 : 0
  const crashPoints = input.success ? input.crashes * 10 : 0
  const deliveryPoints = input.delivered * 8
  const turboPoints = input.turbo
  const level = (timePoints + crashPoints + deliveryPoints + turboPoints) % MAX
  return {level,timePoints,crashPoints,deliveryPoints,turboPoints,cumulative:(input.prior+level)%MAX}
}
