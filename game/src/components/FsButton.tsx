import { useEffect, useState } from 'react'

/**
 * PEŁNY EKRAN button: standard Fullscreen API + webkit prefixes (Safari /
 * iPadOS). iPhone Safari cannot script real fullscreen for pages — there we
 * tell the user the one working route (Add to Home Screen).
 */
function fsElement(): Element | null {
  const doc = document as Document & { webkitFullscreenElement?: Element }
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null
}

export function FsButton() {
  const [active, setActive] = useState(false)
  useEffect(() => {
    const sync = () => setActive(!!fsElement())
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
    }
  }, [])
  const toggle = () => {
    const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> }
    const el = doc.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }
    if (fsElement()) {
      if (doc.exitFullscreen) void doc.exitFullscreen()
      else void doc.webkitExitFullscreen?.()
      return
    }
    if (el.requestFullscreen) void el.requestFullscreen().catch(() => {})
    else if (el.webkitRequestFullscreen) void el.webkitRequestFullscreen()
    else window.alert('Ta przeglądarka (iPhone) nie pozwala na pełny ekran — dodaj LOCO BOTS do ekranu początkowego: Udostępnij → Dodaj do ekranu początkowego.')
  }
  // wozzle pattern: a small square glyph button pinned to the CORNER OF THE
  // SCREEN (App level, rendered on every screen), never inside the menu card
  return (
    <button
      className="fsCorner"
      onClick={toggle}
      title={active ? 'Zwykły ekran' : 'Pełny ekran'}
      aria-label={active ? 'Zwykły ekran' : 'Pełny ekran'}
    >
      {active ? '⤢' : '⛶'}
    </button>
  )
}
