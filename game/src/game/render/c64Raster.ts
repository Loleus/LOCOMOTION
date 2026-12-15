/** Return the backing-store dimensions for a native C64 raster at the same
 * effective scale used by its static and dynamic layers. Keep this calculation
 * shared: nested rounding through a CSS-sized canvas can add a pixel on some
 * fractional scale/DPR combinations and make the overlay drift against the
 * captured board. */
export function c64RasterBackingSize(
  width: number,
  height: number,
  scale: number,
  dpr = 1,
): { width: number; height: number } {
  return {
    width: Math.ceil(width * scale * dpr),
    height: Math.ceil(height * scale * dpr),
  }
}

/** Composite a native-resolution C64 pixel layer without introducing blended
 * colors at fractional CSS/DPR scales. Drawing individual source pixels on a
 * scaled context lets Canvas antialias their edges; nearest-neighbor blitting
 * keeps switches, digits, glyphs and sprites on the same raster grid as the
 * captured board. */
export function blitC64Raster(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  width: number,
  height: number,
  sourceRect?: { x: number; y: number; width: number; height: number },
): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.imageSmoothingEnabled = false
  if (sourceRect) {
    ctx.drawImage(source, sourceRect.x, sourceRect.y, sourceRect.width, sourceRect.height, 0, 0, width, height)
  } else {
    ctx.drawImage(source, 0, 0, width, height)
  }
  ctx.restore()
}
