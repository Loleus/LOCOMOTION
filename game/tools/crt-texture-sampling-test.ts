import assert from 'node:assert/strict'
import { setCrtTextureSampling } from '../src/game/render/crtShader'

function recordedSampling(antialiasing: boolean) {
  const calls: number[][] = []
  const gl = {
    TEXTURE_2D: 0x0de1,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    NEAREST: 0x2600,
    LINEAR: 0x2601,
    texParameteri(target: number, name: number, value: number) {
      calls.push([target, name, value])
    },
  } as unknown as WebGLRenderingContext
  setCrtTextureSampling(gl, antialiasing)
  return calls
}

assert.deepEqual(recordedSampling(false), [
  [0x0de1, 0x2801, 0x2600], // minification: no blended colors in crisp C64 mode
  [0x0de1, 0x2800, 0x2600], // magnification
])
assert.deepEqual(recordedSampling(true), [
  [0x0de1, 0x2801, 0x2601],
  [0x0de1, 0x2800, 0x2601],
])
console.log('CRT crisp mode uses nearest sampling for both minification and magnification; AA mode remains linear')
