/**
 * Source `$6AE5` writes the destination letter into the sprite at train birth.
 * On boards with `$3E=0`, `$753A/$754D` clears those sprite bytes at the first
 * 80-step cleanup (observed on update 81 in the instruction-level probe).
 */
export function c64DestinationGlyphVisible(showFlag: boolean, ticksSinceBirth: number | undefined): boolean {
  return showFlag || ticksSinceBirth === undefined || ticksSinceBirth < 81
}
