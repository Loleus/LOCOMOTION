import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import wipeSource from '../../data/c64MenuWipe.json'
import { gfxUrl } from '../../game/render'

type Props = {
  onExit: () => void
  onIntro: () => void
  onGame: () => void
  onEditor: () => void
  /** 0–22 shows the source reveal wipe; null/undefined shows the finished menu. */
  revealFrame?: number | null
  transitionOnly?: boolean
  palette?: 'color' | 'bw' | 'green'
}

type WipeSource = { frames: number[][]; rasterBands: number[] }
const wipe = wipeSource as WipeSource

export function C64OriginalMenu({ onExit, onIntro, onGame, onEditor, revealFrame = null, transitionOnly = false, palette = 'color' }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const gameRef = useRef<HTMLButtonElement | null>(null)
  const editorRef = useRef<HTMLButtonElement | null>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    const next = new Image()
    next.onload = () => setImage(next)
    next.src = gfxUrl('gfx/c64/menu-original-screen.png')
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !image) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, 320, 200)
    ctx.drawImage(image, 0, 0, 320, 200)

    if (revealFrame === null || revealFrame === undefined) return
    const frame = wipe.frames[Math.max(0, Math.min(wipe.frames.length - 1, revealFrame))]
    if (!frame) return
    const overlay = ctx.createImageData(320, 200)
    for (let band = 0; band < wipe.rasterBands.length; band++) {
      const y0 = wipe.rasterBands[band]
      for (let column = 0; column < 7; column++) {
        const x0 = column * 48
        for (let sy = 0; sy < 21; sy++) {
          for (let sx = 0; sx < 24; sx++) {
            const byte = frame[sy * 3 + (sx >> 3)]
            const sourceOn = !!(byte & (0x80 >> (sx & 7)))
            // $9A5E mode 2 inverts each original pattern. Sprite color 0 is
            // black; its transparent pixels expose the menu underneath.
            if (sourceOn) continue
            for (let dy = 0; dy < 2; dy++) {
              const y = y0 + sy * 2 + dy
              if (y >= 200) continue
              for (let dx = 0; dx < 2; dx++) {
                const x = x0 + sx * 2 + dx
                if (x >= 320) continue
                const p = (y * 320 + x) * 4
                overlay.data[p] = 0
                overlay.data[p + 1] = 0
                overlay.data[p + 2] = 0
                overlay.data[p + 3] = 255
              }
            }
          }
        }
      }
    }
    ctx.putImageData(overlay, 0, 0)
  }, [image, revealFrame])

  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const target = event.target as HTMLElement
    const editorFocused = target === editorRef.current
    if (editorFocused) gameRef.current?.focus()
    else editorRef.current?.focus()
  }

  return (
    <div className="c64OriginalShell" onKeyDown={onKeys}>
      <div className="c64OriginalScreen" data-c64-palette={palette} aria-label="Original C64 menu reference, English version">
        <canvas ref={canvasRef} width={320} height={200} aria-label="320 by 200 C64 menu raster" role="img" />
        {!transitionOnly && revealFrame == null && (
          <div className="c64OriginalHotspots" role="group" aria-label="Menu actions">
            <button ref={gameRef} className="c64OriginalHotspot c64OriginalGame" onClick={onGame} aria-label="GAME — start or continue the game" />
            <button ref={editorRef} className="c64OriginalHotspot c64OriginalEditor" onClick={onEditor} aria-label="EDITOR — open the level editor" />
          </div>
        )}
      </div>
      {!transitionOnly && revealFrame == null && (
        <>
          <p className="c64OriginalProvenance">English source raster (“GAME”); the German Fairlight label is “SPIEL”.</p>
          <nav className="c64OriginalControls" aria-label="C64 screen controls">
            <button type="button" onClick={onIntro}>REPLAY INTRO</button>
            <button type="button" onClick={onExit}>BACK TO MAIN MENU</button>
          </nav>
        </>
      )}
    </div>
  )
}
