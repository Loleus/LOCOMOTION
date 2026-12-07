/*
 * Platform adapters for game portals (Poki, CrazyGames, Yandex Games) —
 * the revolve_dev / wozzle-c64 model. The adapter is picked by the Vite
 * MODE of the build (import.meta.env.MODE, a build-time constant), so a
 * Poki build contains only the Poki adapter. Every method is safe to call
 * when the SDK is missing (local preview, PWA, itch.io, Gryfek): it simply
 * does nothing — the game never waits on or talks to any network it does
 * not need.
 *
 * The wozzle-c64 adapter behaviours, shared by every real SDK via
 * makeLifecycle(): a portal REJECTS duplicate start/start and stop/stop
 * calls, the "loaded" signal is reported exactly ONCE, and gameplay is
 * reported PAUSED while the tab is hidden (visibilitychange) — resuming
 * automatically when the tab comes back. An SDK throwing outside its own
 * domain never stops the game.
 */

export interface PlatformSDK {
  readonly name: string
  init(): Promise<void>
  loadingFinished(): void
  gameplayStart(): void
  gameplayStop(): void
  commercialBreak(): Promise<void>
}

const done = (): Promise<void> => Promise.resolve()
const win = (): any => window as any

function makeLifecycle() {
  let wantPlaying = false
  let reportedPlaying = false
  let loadedReported = false
  let api: { loaded: () => void; start: () => void; stop: () => void } | null = null
  const safe = (fn?: () => void) => {
    try {
      fn?.()
    } catch {
      /* an SDK throwing outside its own domain must never stop the game */
    }
  }
  const sync = () => {
    if (!api) return
    if (!loadedReported) {
      loadedReported = true
      safe(api.loaded)
    }
    const playing = wantPlaying && !document.hidden
    if (playing !== reportedPlaying) {
      reportedPlaying = playing
      safe(playing ? api.start : api.stop)
    }
  }
  document.addEventListener('visibilitychange', sync)
  return {
    setApi(a: { loaded: () => void; start: () => void; stop: () => void }) {
      api = a
    },
    loaded: sync,
    gameplayStart() {
      wantPlaying = true
      sync()
    },
    gameplayStop() {
      wantPlaying = false
      sync()
    },
  }
}

const none: PlatformSDK = {
  name: 'none',
  init: done,
  loadingFinished: () => {},
  gameplayStart: () => {},
  gameplayStop: () => {},
  commercialBreak: done,
}

// Poki SDK v2 — https://sdk.poki.com/sdk-documentation
// a REJECTED init (e.g. an adblocker) still lets the game run — the Poki
// docs say to continue
const poki: PlatformSDK = {
  name: 'poki',
  init() {
    const lc = makeLifecycle()
    pokiLifecycle = lc
    const sdk = win().PokiSDK
    if (sdk) {
      lc.setApi({
        loaded: () => sdk.gameLoadingFinished(),
        start: () => sdk.gameplayStart(),
        stop: () => sdk.gameplayStop(),
      })
      lc.loaded() // the SDK script is already in <head> at this point
      return Promise.resolve(sdk.init()).then(() => lc.loaded(), () => lc.loaded())
    }
    return done()
  },
  loadingFinished() {
    pokiLifecycle?.loaded()
  },
  gameplayStart() {
    pokiLifecycle?.gameplayStart()
  },
  gameplayStop() {
    pokiLifecycle?.gameplayStop()
  },
  commercialBreak() {
    const sdk = win().PokiSDK
    return sdk ? Promise.resolve(sdk.commercialBreak()).then(() => {}, () => {}) : done()
  },
}
let pokiLifecycle: ReturnType<typeof makeLifecycle> | null = null

// CrazyGames SDK v3 — window.CrazyGames.SDK
const crazyGamesSdk = (): any => win().CrazyGames?.SDK
const crazygames: PlatformSDK = {
  name: 'crazygames',
  init() {
    const lc = makeLifecycle()
    crazygamesLifecycle = lc
    const sdk = crazyGamesSdk()
    if (!sdk) return done()
    lc.setApi({
      loaded: () => sdk.game?.loadingStop?.(),
      start: () => sdk.game?.gameplayStart?.(),
      stop: () => sdk.game?.gameplayStop?.(),
    })
    return Promise.resolve(sdk.init()).then(() => lc.loaded(), () => lc.loaded())
  },
  loadingFinished() {
    crazygamesLifecycle?.loaded()
  },
  gameplayStart() {
    crazygamesLifecycle?.gameplayStart()
  },
  gameplayStop() {
    crazygamesLifecycle?.gameplayStop()
  },
  commercialBreak() {
    const ad = crazyGamesSdk()?.ad
    if (!ad) return done()
    return new Promise<void>((resolve) => {
      const finish = () => resolve()
      try {
        ad.requestAd('midgame', { adFinished: finish, adError: finish, adStarted: () => {} })
      } catch {
        finish()
      }
    })
  },
}
let crazygamesLifecycle: ReturnType<typeof makeLifecycle> | null = null

// Yandex Games SDK v2 — window.YaGames (script /sdk.js, injected by the build)
const yandex: PlatformSDK = {
  name: 'yandex',
  init() {
    const lc = makeLifecycle()
    yandexLifecycle = lc
    if (!win().YaGames) return done()
    return Promise.resolve(win().YaGames.init().catch(() => undefined)).then((sdk) => {
      yandexInstance = sdk
      lc.setApi({
        loaded: () => sdk?.features?.LoadingAPI?.ready?.(),
        start: () => sdk?.features?.GameplayAPI?.start?.(),
        stop: () => sdk?.features?.GameplayAPI?.stop?.(),
      })
      lc.loaded()
    })
  },
  loadingFinished() {
    yandexLifecycle?.loaded()
  },
  gameplayStart() {
    yandexLifecycle?.gameplayStart()
  },
  gameplayStop() {
    yandexLifecycle?.gameplayStop()
  },
  commercialBreak() {
    return new Promise<void>((resolve) => {
      try {
        yandexInstance?.adv?.showFullscreenAdv?.({ callbacks: { onClose: () => resolve(), onError: () => resolve() } }) ?? resolve()
      } catch {
        resolve()
      }
    })
  },
}
let yandexLifecycle: ReturnType<typeof makeLifecycle> | null = null
let yandexInstance: any = undefined

const ADAPTERS: Record<string, PlatformSDK> = { none, poki, crazygames, yandex }

// the MODE is a build-time constant: default/dev/pwa builds ship the `none`
// adapter — ZERO network and ZERO external code (the offline guarantee)
export const platform: PlatformSDK = ADAPTERS[import.meta.env.MODE] ?? none
