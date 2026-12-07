/*
 * Platform adapters for game portals (Poki, CrazyGames, Yandex Games) —
 * the revolve_dev model. The adapter is picked by the Vite MODE of the
 * build (import.meta.env.MODE, a build-time constant), so a Poki build
 * contains only the Poki adapter. Every method is safe to call when the
 * SDK is missing (local preview, PWA, itch.io, Gryfek): it simply does
 * nothing — the game never waits on or talks to any network it does not
 * need.
 */

export interface PlatformSDK {
  readonly name: string
  init(): Promise<void>
  loadingFinished(): void
  gameplayStart(): void
  gameplayStop(): void
  commercialBreak(): Promise<void>
}

const noop = (): void => {}
const done = (): Promise<void> => Promise.resolve()
const win = (): any => window as any

const none: PlatformSDK = {
  name: 'none',
  init: done,
  loadingFinished: noop,
  gameplayStart: noop,
  gameplayStop: noop,
  commercialBreak: done,
}

// Poki SDK v2 — https://sdk.poki.com/sdk-documentation
const poki: PlatformSDK = {
  name: 'poki',
  init() {
    const sdk = win().PokiSDK
    return sdk ? Promise.resolve(sdk.init()).then(noop, noop) : done()
  },
  loadingFinished() {
    win().PokiSDK?.gameLoadingFinished()
  },
  gameplayStart() {
    win().PokiSDK?.gameplayStart()
  },
  gameplayStop() {
    win().PokiSDK?.gameplayStop()
  },
  commercialBreak() {
    const sdk = win().PokiSDK
    return sdk ? Promise.resolve(sdk.commercialBreak()).then(noop, noop) : done()
  },
}

// CrazyGames SDK v3 — window.CrazyGames.SDK
const crazyGamesSdk = (): any => win().CrazyGames?.SDK
const crazygames: PlatformSDK = {
  name: 'crazygames',
  init() {
    const sdk = crazyGamesSdk()
    if (!sdk) return done()
    return Promise.resolve(sdk.init()).then(noop, noop)
  },
  loadingFinished() {
    crazyGamesSdk()?.game?.loadingStop?.()
  },
  gameplayStart() {
    crazyGamesSdk()?.game?.gameplayStart?.()
  },
  gameplayStop() {
    crazyGamesSdk()?.game?.gameplayStop?.()
  },
  commercialBreak() {
    const ad = crazyGamesSdk()?.ad
    if (!ad) return done()
    return new Promise<void>((resolve) => {
      const finish = () => resolve()
      try {
        ad.requestAd('midgame', { adFinished: finish, adError: finish, adStarted: noop })
      } catch {
        finish()
      }
    })
  },
}

// Yandex Games SDK v2 — window.YaGames (script /sdk.js, injected by the build)
const yandexSdk = async (): Promise<any> => {
  if (!win().YaGames) return undefined
  return win().YaGames.init().catch(() => undefined)
}
let yandexInstance: any = undefined
const yandex: PlatformSDK = {
  name: 'yandex',
  init() {
    return yandexSdk().then((sdk) => {
      yandexInstance = sdk
    })
  },
  loadingFinished() {
    try {
      yandexInstance?.features?.LoadingAPI?.ready?.()
    } catch {
      /* the adapter never throws */
    }
  },
  gameplayStart() {
    try {
      yandexInstance?.features?.GameplayAPI?.start?.()
    } catch {
      /* noop */
    }
  },
  gameplayStop() {
    try {
      yandexInstance?.features?.GameplayAPI?.stop?.()
    } catch {
      /* noop */
    }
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

const ADAPTERS: Record<string, PlatformSDK> = { none, poki, crazygames, yandex }

// the MODE is a build-time constant: default/dev/pwa builds ship the `none`
// adapter — ZERO network and ZERO external code (the offline guarantee)
export const platform: PlatformSDK = ADAPTERS[import.meta.env.MODE] ?? none
