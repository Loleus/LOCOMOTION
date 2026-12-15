/** Audio facade for the selectable legacy WebAudio and original MOS SID music paths. */
import { soundEngine } from './soundEngine'
import { sidMusic, type SidProfile } from './audio/sidMusic'

class MusicEngine {
  private c64SoundEnabled = false
  private musicEnabled = false

  private syncMusicMode() {
    if (this.c64SoundEnabled) {
      soundEngine.setMusicEnabled(false)
      soundEngine.stopMusic()
      if (this.musicEnabled) sidMusic.start()
      else sidMusic.stop()
      return
    }

    sidMusic.stop()
    soundEngine.setMusicEnabled(this.musicEnabled)
    if (this.musicEnabled) {
      soundEngine.setMuted(false)
      soundEngine.resume(true)
      soundEngine.playMusic('menu')
    } else {
      soundEngine.stopMusic()
    }
  }

  start() {
    this.musicEnabled = true
    if (this.c64SoundEnabled) soundEngine.setSfxEnabled(false)
    this.syncMusicMode()
  }

  stop() {
    this.musicEnabled = false
    this.syncMusicMode()
  }

  setC64SoundEnabled(enabled: boolean) {
    if (this.c64SoundEnabled === enabled) return
    this.c64SoundEnabled = enabled
    this.syncMusicMode()
  }

  setSidProfile(profile: SidProfile) {
    sidMusic.setProfile(profile)
  }

  // The existing effects engine remains available as the non-SID audio path.
  unlockSfx() {
    soundEngine.setMuted(false)
    soundEngine.setSfxEnabled(true)
    soundEngine.resume(true)
  }

  setSfxEnabled(enabled: boolean) {
    soundEngine.setSfxEnabled(enabled)
  }

  get isPlaying(): boolean {
    return this.c64SoundEnabled ? sidMusic.isPlaying() : soundEngine.isMusicPlaying()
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

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    const hidden = document.visibilityState === 'hidden'
    soundEngine.setPageHidden(hidden)
    sidMusic.setPageHidden(hidden)
  })
  window.addEventListener('pagehide', () => {
    soundEngine.setPageHidden(true)
    sidMusic.setPageHidden(true)
  })
  window.addEventListener('pageshow', () => {
    soundEngine.setPageHidden(false)
    sidMusic.setPageHidden(false)
  })
}

export const music = new MusicEngine()
