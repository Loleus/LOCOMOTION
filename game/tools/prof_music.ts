// 50ek: music loop resilience + physical off + restart-from-top (node-canvas
// free: only the scheduler logic is exercised via a stubbed AudioContext)
import { music } from '../src/game/audio'
const calls: string[] = []
const mkParam = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} })
const mkNode = (name: string) => ({
  type: '', frequency: mkParam(), gain: mkParam(), Q: mkParam(),
  buffer: null, connect(dest: unknown) { calls.push(`${name}->connect`); return dest }, disconnect() {},
  start() { calls.push(`${name}.start`) }, stop() { calls.push(`${name}.stop`) },
})
const ctx: any = {
  currentTime: 0, sampleRate: 44100, state: 'running',
  destination: mkNode('dest'),
  createGain: () => mkNode('gain'), createOscillator: () => mkNode('osc'),
  createBufferSource: () => mkNode('src'), createBiquadFilter: () => mkNode('filter'),
  createBuffer: () => ({ getChannelData: () => new Float32Array(100) }),
  resume: async () => { ctx.state = 'running' },
}
;(global as any).window = { setTimeout: (fn: () => void, ms: number) => { (global as any).__tick = fn; return 1 }, clearTimeout: () => {} }
;(music as any).ctx = ctx
;(music as any).master = mkNode('master')
;(music as any).noiseBuf = ctx.createBuffer()
// 1) start = loop armed, step from 0
music.start()
console.log('start: playing =', music.isPlaying, '| step reset =', (music as any).step === 0)
// 2) simulate a suspended context mid-play -> start() must recover
;(music as any).playing = true
ctx.state = 'suspended'
ctx.currentTime = 100
music.start()
console.log('resume after suspend: state =', ctx.state, '| nextTime resynced =', (music as any).nextTime >= 100)
// 3) stop = PHYSICAL: master gain 0 + scheduler off
ctx.state = 'running'
music.stop()
console.log('stop: playing =', music.isPlaying, '| master muted =', (music as any).master.gain.value === 0)
// 4) start again = from the very beginning
music.start()
console.log('restart: step =', (music as any).step, '(expect 0) | unmuted =', (music as any).master.gain.value > 0)
