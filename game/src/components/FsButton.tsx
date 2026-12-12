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

export function FsButton({ inline = false }: { inline?: boolean }) {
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
    else window.alert('Ta przeglądarka (iPhone) nie pozwala na pełny ekran — dodaj Locomotion do ekranu początkowego: Udostępnij → Dodaj do ekranu początkowego.')
  }
  // two shapes: inline sits IN a button row (game sidebar, next to PAUZA —
  // never floating over the board); default is the wozzle corner glyph pinned
  // to the corner of the SCREEN (menu screens, where no button row exists)
  if (inline) {
    return (
      <button
        className="fsInline"
        onClick={toggle}
        title={active ? 'Zwykły ekran' : 'Pełny ekran'}
        aria-label={active ? 'Zwykły ekran' : 'Pełny ekran'}
      >
        {active ? '⤢' : '⛶'}
      </button>
    )
  }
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
