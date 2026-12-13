import { C64_PALETTE_RGB, c64StationMarkerPosition, c64StationWarningColor, drawC64StationMarker } from '../src/game/render/c64Train'

const checks = [
  { name: 'A', station: [228, 12] as const, track: [0, 24] as const, expected: { x: 220, y: 11 } },
  { name: 'B', station: [60, 108] as const, track: [0, -24] as const, expected: { x: 52, y: 107 } },
  { name: 'C', station: [108, 108] as const, track: [24, 0] as const, expected: { x: 108, y: 99 } },
]

for (const check of checks) {
  const [sx, sy] = check.station
  const [tx, ty] = check.track
  const marker = c64StationMarkerPosition(sx, sy, tx, ty)
  if (JSON.stringify(marker) !== JSON.stringify(check.expected)) {
    throw new Error(`${check.name}: marker position ${JSON.stringify(marker)} != ${JSON.stringify(check.expected)}`)
  }
  const calls: Array<{ color: string; rect: number[] }> = []
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push({ color: this.fillStyle, rect: [x, y, w, h] })
    },
  } as unknown as CanvasRenderingContext2D
  drawC64StationMarker(ctx, check.name, marker.x, marker.y)
  if (calls.length === 0 || calls.some(call => call.color !== '#e2e256')) {
    throw new Error(`${check.name}: dynamic station overlay must draw only source-yellow glyph pixels; backing belongs to the source board raster`)
  }
}

for (const [phase, paletteIndex] of [[0, 7], [15, 10]] as const) {
  const color = c64StationWarningColor(1, phase)
  if (color !== C64_PALETTE_RGB[paletteIndex]) {
    throw new Error(`warning phase ${phase}: expected source palette ${paletteIndex}, got ${color}`)
  }
  const calls: Array<{ color: string; rect: number[] }> = []
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, w: number, h: number) {
      calls.push({ color: this.fillStyle, rect: [x, y, w, h] })
    },
  } as unknown as CanvasRenderingContext2D
  drawC64StationMarker(ctx, 'A', 220, 11, color!)
  if (calls.length === 0 || calls.some(call => call.color !== color)) {
    throw new Error(`warning phase ${phase}: overlay must recolor only glyph pixels and leave source backing untouched`)
  }
}

console.log('C64 station overlay preserves source-board backing and recolors only glyph pixels with $6BAF colors 7/10')
