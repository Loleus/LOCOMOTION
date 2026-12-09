import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import C64Trial from './game/C64Trial'
import { BUILD_ID } from './game/build'
import './styles/01-base.css'
import './styles/02-loading.css'
import './styles/03-components.css'
import './styles/04-menu.css'
import './pwa/register'
import { platform } from './platform'

// portal SDKs (Poki/CrazyGames/Yandex) init here; on PWA/dev builds the
// adapter is `none` and this resolves immediately with no network
platform.init().catch(() => {})

// the boot sequence starts with the LOGO'S FONT: kick the Yarin load before
// anything else (the credit shows the moment it is ready; the asset
// preloads wait for its lukami-shown event — see App.tsx)
const creditsEl = document.getElementById('credits')
if (creditsEl) {
  let shown = false
  const showCredits = () => {
    if (shown) return
    shown = true
    creditsEl.style.visibility = 'visible'
    ;(window as unknown as { __lukamiShown?: boolean }).__lukamiShown = true
    window.dispatchEvent(new Event('lukami-shown'))
  }
  document.fonts.load('1em Yarin').then(showCredits).catch(showCredits)
  setTimeout(showCredits, 1200)
}

// BOOT SELF-HEAL: fetch the server's build identity (no-store = always
// fresh). A mismatch means THIS TAB runs a stale bundle (an old tab keeps
// its old JS no matter how often caches are cleared) — force ONE reload;
// the sessionStorage flag guards against reload loops.
fetch('build.json?nocache=' + Date.now(), { cache: 'no-store' })
  .then((r) => (r.ok ? r.json() : null))
  .then((j: { v?: string } | null) => {
    if (!j || !j.v || j.v === BUILD_ID) return
    if (sessionStorage.getItem('lb-heal') === j.v) return
    sessionStorage.setItem('lb-heal', j.v)
    location.reload()
  })
  .catch(() => {})

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {new URLSearchParams(location.search).has('c64') ? <C64Trial /> : <App />}
  </React.StrictMode>,
)
