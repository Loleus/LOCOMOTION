import { C64_PALETTE_RGB, c64StationMarkerPosition, c64StationWarningColor, drawC64StationMarker } from '../src/game/render/c64Train'

const checks = [
  { name: 'A', station: [228, 12] as const, track: [0, 24] as const, expected: { x: 220, y: 11, plateWidth: 10 }, plate: [216, 8, 10, 7] as const },
  { name: 'B', station: [60, 108] as const, track: [0, -24] as const, expected: { x: 52, y: 107, plateWidth: 10 }, plate: [48, 104, 10, 7] as const },
  { name: 'C', station: [108, 108] as const, track: [24, 0] as const, expected: { x: 108, y: 99, plateWidth: 8 }, plate: [104, 96, 8, 7] as const },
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
  drawC64StationMarker(ctx, check.name, marker.x, marker.y, marker.plateWidth)
  const first = calls[0]
  if (!first || first.color !== '#000000' || JSON.stringify(first.rect) !== JSON.stringify(check.plate)) {
    throw new Error(`${check.name}: missing source black cell ${JSON.stringify(check.plate)}`)
  }
  if (calls.length < 2 || calls.slice(1).some(call => call.color !== '#e2e256')) {
    throw new Error(`${check.name}: expected the extracted glyph in source yellow after its backing cell`)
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
  drawC64StationMarker(ctx, 'A', 220, 11, 10, color!)
  if (calls.slice(1).length === 0 || calls.slice(1).some(call => call.color !== color)) {
    throw new Error(`warning phase ${phase}: station glyph did not use flashing palette color ${color}`)
  }
}

console.log('C64 A1 station markers match capture geometry and source $6BAF warning colors 7/10')
