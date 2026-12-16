import assert from 'node:assert/strict'
import { renderC64Crt } from '../src/game/render/crtShader'

;(globalThis as any).window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 }
const host = {} as HTMLElement
const canvas = {
  parentElement: host,
  clientWidth: 640,
  clientHeight: 400,
  width: 640,
  height: 400,
  className: 'hd-canvas',
  getBoundingClientRect() { throw new Error('inactive HD render must not measure or initialize CRT') },
} as unknown as HTMLCanvasElement

assert.doesNotThrow(() => renderC64Crt(canvas, {
  // In HD, renderFrame can pass enabled=true from a persisted C64 palette,
  // but forces the actual palette to current and leaves effects disabled.
  enabled: true,
  effectsEnabled: false,
  antialiasing: false,
  colorMode: 'color',
  palette: 'current',
  rasterWidth: 1.4,
  intensity: 0,
}))
console.log('Inactive ROBOT HD render skips CRT/WebGL initialization.')
