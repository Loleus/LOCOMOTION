/**
 * LOCOBOTS audio facade — jelly_lifting soundEngine behind the classic
 * `music` API. Music = the MENU track (the only one), looped by the engine's
 * worker-ticker pump. EFEKTY (crash/deliver/toggleJunction) ride the sfx bus,
 * so music OFF and EFEKTY ON coexist. MUSIC setting drives start/stop only.
 */
import { soundEngine } from './soundEngine'

class MusicEngine {
  private open = false

  // master chain + context + unlock + preload — idempotent, safe on every
  // pointerdown kick; resume(true) is the gesture-scoped restart
  private openUp() {
    if (this.open) return
    this.open = true
    soundEngine.setMuted(false)
    soundEngine.resume(true)
  }

  async start() {
    this.openUp()
    // EVERY start attempt is also the gesture-scoped recovery (jelly:
    // onGesture -> resume(true) on every pointerdown): a context created
    // before any gesture (mount with music ON persisted across a reload)
    // stays suspended and the watchdog flags it stalled — resume(true)
    // rebuilds it inside the current gesture, so the first click after a
    // reload always un-mutes the loop
    soundEngine.resume(true)
    soundEngine.playMusic('menu')
  }

  stop() {
    // music only — the sfx bus and the master chain stay open
    soundEngine.stopMusic()
  }

  get isPlaying(): boolean {
    return soundEngine.isMusicPlaying()
  }

  crash() {
    this.openUp()
    soundEngine.playBonk()
  }

  deliver() {
    this.openUp()
    soundEngine.playCoin()
  }

  toggleJunction() {
    this.openUp()
    soundEngine.playLever()
  }
}

// tab lifecycle mirrors the jelly App wiring: hidden pauses the music bus,
// returning resumes it; a stalled context is rebuilt on the next gesture
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    soundEngine.setPageHidden(document.visibilityState === 'hidden')
  })
  window.addEventListener('pagehide', () => soundEngine.setPageHidden(true))
  window.addEventListener('pageshow', () => soundEngine.setPageHidden(false))
}

export const music = new MusicEngine()
