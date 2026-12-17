import assert from 'node:assert/strict'
import { drawBoardPointer, drawJunctionHover } from '../src/game/render/boardPointer'

const calls: Array<[string, ...number[]]> = []
const ctx = {
  strokeStyle: '',
  lineWidth: 0,
  beginPath: () => calls.push(['beginPath']),
  moveTo: (x: number, y: number) => calls.push(['moveTo', x, y]),
  lineTo: (x: number, y: number) => calls.push(['lineTo', x, y]),
  arc: (x: number, y: number, r: number) => calls.push(['arc', x, y, r]),
  stroke: () => calls.push(['stroke']),
} as unknown as CanvasRenderingContext2D

drawBoardPointer(ctx, { x: 42, y: 30 })
assert.deepEqual(calls.filter(([name]) => name === 'moveTo' || name === 'lineTo'), [
  ['moveTo', 34, 30], ['lineTo', 50, 30],
  ['moveTo', 42, 22], ['lineTo', 42, 38],
], 'board pointer keeps the HD crosshair geometry')
assert.deepEqual(calls.find(([name]) => name === 'arc'), ['arc', 42, 30, 5], 'board pointer keeps the HD center ring')
assert.equal(ctx.strokeStyle, '#fff', 'HD pointer is fully opaque')
assert.equal(ctx.lineWidth, 1.5)

calls.length = 0
drawJunctionHover(ctx, { vertex: { px: 80, py: 64 } })
assert.deepEqual(calls.find(([name]) => name === 'arc'), ['arc', 80, 64, 10], 'switch target gets the HD hover halo')
assert.equal(ctx.strokeStyle, '#ffd34d', 'switch halo is fully opaque')
assert.equal(ctx.lineWidth, 2)
console.log('Shared board pointer: HD crosshair and clickable-junction halo preserved')
