import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { BUILD_ID } from './game/build'
import './styles/01-base.css'
import './styles/02-loading.css'
import './styles/03-components.css'
import './styles/04-menu.css'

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

// PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {})
  })
}

// the LUKAMI credit appears ONLY once it can appear STYLED and IN ITS FONT:
// gated on the Yarin @font-face actually loading (the user: "nic bez styli
// i fontów nie ma prawa się pokazać" — never a raw blue default link). It
// lives inside the opaque #boot layer, so until then it is simply not shown
// against black; the belt timeout guarantees it never stays hostage to a
// stalled font.
const creditsEl = document.getElementById('credits')
if (creditsEl) {
  let shown = false
  const showCredits = () => {
    if (shown) return
    shown = true
    creditsEl.style.visibility = 'visible'
  }
  document.fonts.load('1em Yarin').then(showCredits).catch(showCredits)
  setTimeout(showCredits, 1200)
}
