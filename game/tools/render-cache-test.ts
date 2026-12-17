import assert from 'node:assert/strict'
import {
  commitStaticLayer,
  getStaticLayer,
  invalidateStatic,
  staticLayerStale,
} from '../src/game/render/state'

const layer = (name: string) => ({ name }) as unknown as HTMLCanvasElement
const menuBoard = layer('menu')
const gameBoard = layer('game')

invalidateStatic()
assert.equal(staticLayerStale(1, 2, 'hd'), true)
commitStaticLayer(menuBoard, 1, 2, 'hd')
commitStaticLayer(gameBoard, 1, 1.25, 'hd')
assert.equal(staticLayerStale(1, 2, 'hd'), false)
assert.equal(staticLayerStale(1, 1.25, 'hd'), false)
assert.equal(getStaticLayer(1, 2, 'hd'), menuBoard)
assert.equal(getStaticLayer(1, 1.25, 'hd'), gameBoard)
assert.equal(staticLayerStale(1, 1.25, 'c64'), true)

// Asset replacement and user-authored board edits must invalidate all variants.
invalidateStatic()
assert.equal(staticLayerStale(1, 2, 'hd'), true)
assert.equal(staticLayerStale(1, 1.25, 'hd'), true)
console.log('Static-render cache preserves menu/game rasters and clears on invalidation.')
