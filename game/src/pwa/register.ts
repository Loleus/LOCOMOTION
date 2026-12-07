/* Service-worker registration + silent PWA updates — the wozzle model.

   Update flow:
   1. every CHECK_EVERY_MS, on returning to the tab and on network recovery
      we ask for a new sw.js (fetched bypassing the HTTP cache, so hosting
      headers are irrelevant);
   2. the new worker installs itself (full precache), takes over the pages
      and removes the old cache;
   3. the page reloads ONLY in a safe scene (the menu). A reload mid-game
      would destroy the run — then we wait for the player to leave the game.
   The current screen is exposed as <html data-screen> and the
   `locobots:screen` event (App.tsx). */

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  const CHECK_EVERY_MS = 15 * 60 * 1000
  const MIN_GAP_MS = 60 * 1000

  let hadController = !!navigator.serviceWorker.controller
  let updateReady = false
  let reloading = false
  let registration: ServiceWorkerRegistration | null = null
  let lastCheck = 0

  // WHITELIST (woozle-c64): only the menu may reload — any future screen
  // added to the game defaults to update-blocked, never the other way round
  const isSafeScene = () => (document.documentElement.dataset.screen || 'menu') === 'menu'

  const applyUpdate = () => {
    if (!updateReady || reloading || !isSafeScene()) return
    reloading = true
    location.reload()
  }

  const checkForUpdate = (force: boolean) => {
    const now = Date.now()
    if (!registration || (!force && now - lastCheck < MIN_GAP_MS)) return
    lastCheck = now
    registration.update().catch(() => {})
  }

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // first install: the page is already current, nothing to reload
    if (!hadController) {
      hadController = true
      return
    }
    updateReady = true
    applyUpdate()
  })

  window.addEventListener('locobots:screen', applyUpdate)
  window.addEventListener('online', () => checkForUpdate(false))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate(false)
  })

  const register = () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        registration = reg
        lastCheck = Date.now()
        setInterval(() => checkForUpdate(true), CHECK_EVERY_MS)
      })
      .catch(() => {})
  }

  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register)
}
