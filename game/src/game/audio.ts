/**
 * Locomotion audio facade — jelly_lifting soundEngine behind the `music` API.
 * NOTHING plays on its own: the audio context opens only when an audio
 * toggle is PRESSED (setSettings in App, inside the click call stack) —
 * iOS keeps the context closed until a real gesture, so the press IS the
 * required unlock. Every page open starts music OFF and fx OFF.
 */
import { soundEngine } from './soundEngine'

class MusicEngine {
  // MUZYKA pressed ON: open the context in-gesture + start the one menu loop
  start() {
    soundEngine.setMuted(false)
    soundEngine.resume(true)
    soundEngine.playMusic('menu')
  }

  // MUZYKA pressed OFF: music only — the sfx bus and master stay open,
  // EFEKTY keep working
  stop() {
    soundEngine.stopMusic()
  }

  // EFEKTY pressed ON: open the context so the first fx sounds immediately
  unlockSfx() {
    soundEngine.setMuted(false)
    soundEngine.resume(true)
  }

  get isPlaying(): boolean {
    return soundEngine.isMusicPlaying()
  }

  crash() {
    soundEngine.playBonk()
  }

  deliver(extra = false) {
    if (extra) soundEngine.playCheckpoint()
    else soundEngine.playCoin()
  }

  spawn() {
    soundEngine.playBallBounce()
  }

  toggleJunction() {
    soundEngine.playLand(0.7)
    soundEngine.playLever(0.35)
  }

  win() {
    soundEngine.playWin()
  }

  gameOver() {
    soundEngine.playGameOver()
  }
}

// tab lifecycle mirrors the jelly App wiring: hidden pauses the music bus,
// returning resumes it — continuity of what the user already enabled by a
// press; a stalled context rebuilds on the next audio press
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    soundEngine.setPageHidden(document.visibilityState === 'hidden')
  })
  window.addEventListener('pagehide', () => soundEngine.setPageHidden(true))
  window.addEventListener('pageshow', () => soundEngine.setPageHidden(false))
}

export const music = new MusicEngine()
