/** Composite a native-resolution C64 pixel layer without introducing blended
 * colors at fractional CSS/DPR scales. Drawing individual source pixels on a
 * scaled context lets Canvas antialias their edges; nearest-neighbor blitting
 * keeps switches, digits, glyphs and sprites on the same raster grid as the
 * captured board bitmap. */
export function blitC64Raster(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  width: number,
  height: number,
): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(source, 0, 0, width, height)
  ctx.restore()
}
