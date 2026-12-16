import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { BUILD_ID } from './game/build'
import './styles/01-base.css'
import './styles/02-loading.css'
import './styles/03-components.css'
import './styles/04-menu.css'
import './styles/05-c64-intro.css'
import './pwa/register'
import { platform } from './platform'

// Reveal the loader credit only after its local face is ready, before asset
// preloads begin; the boot cover stays up until the app completes preloading.
let creditRevealed = false
const revealLoaderCredit = () => {
  if (creditRevealed) return
  creditRevealed = true
  document.documentElement.dataset.lukamiShown = '1'
  const credits = document.getElementById('credits')
  if (credits) credits.style.visibility = 'visible'
  window.dispatchEvent(new Event('lukami-shown'))
}
void document.fonts.load('1em Yarin', '©2026 LUKAMI').then(revealLoaderCredit, revealLoaderCredit)
window.setTimeout(revealLoaderCredit, 1200)

// portal SDKs (Poki/CrazyGames/Yandex) init here; on PWA/dev builds the
// adapter is `none` and this resolves immediately with no network
platform.init().catch(() => {})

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
    <App />
  </React.StrictMode>,
)
