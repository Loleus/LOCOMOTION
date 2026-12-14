import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import wipeSource from '../../data/c64MenuWipe.json'
import { gfxUrl } from '../../game/render'
import { renderC64Crt, type CrtShaderParams } from '../../game/render/crtShader'
import type { ScoreEntry } from '../../game/storage'
import { C64BankHighScores, C64BankSelection } from './C64BankScreens'
import { C64EditorScreens } from './C64EditorScreens'

type Props = {
  onExit: () => void
  onStartBank: (bank: string) => void
  onEditor: () => void
  initialBank: string
  onBankChange: (bank: string) => void
  scoresByBank: Record<string, ScoreEntry[]>
  /** 0–22 shows the source reveal wipe; null/undefined shows the finished menu. */
  revealFrame?: number | null
  transitionOnly?: boolean
  crt: CrtShaderParams
}

type WipeSource = { frames: number[][]; rasterBands: number[] }
const wipe = wipeSource as WipeSource

export function C64OriginalMenu({ onExit, onStartBank, onEditor, initialBank, onBankChange, scoresByBank, revealFrame = null, transitionOnly = false, crt }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const gameRef = useRef<HTMLButtonElement | null>(null)
  const editorRef = useRef<HTMLButtonElement | null>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  // The original 23-frame sprite wipe reveals the menu on entry and runs in
  // reverse after FIRE/ESC before handing control to the selected screen.
  const [openingFrame, setOpeningFrame] = useState<number | null>(() => revealFrame == null ? 0 : null)
  const [closingFrame, setClosingFrame] = useState<number | null>(null)
  const [view, setView] = useState<'main' | 'selection' | 'scores' | 'editor'>('main')
  const transitionAction = useRef<(() => void) | null>(null)
  const transitioning = useRef(false)

  const closeThroughWipe = (action: () => void) => {
    if (transitioning.current) return
    transitioning.current = true
    transitionAction.current = action
    setClosingFrame(wipe.frames.length - 1)
  }

  const returnToC64Main = () => {
    transitionAction.current = null
    transitioning.current = false
    setClosingFrame(null)
    setOpeningFrame(null)
    setView('main')
  }

  useEffect(() => {
    if (openingFrame === null || !image) return
    const timer = window.setTimeout(() => {
      setOpeningFrame(openingFrame >= wipe.frames.length - 1 ? null : openingFrame + 1)
    }, 20)
    return () => window.clearTimeout(timer)
  }, [openingFrame, image])

  useEffect(() => {
    if (closingFrame === null) return
    const timer = window.setTimeout(() => {
      if (closingFrame > 0) {
        setClosingFrame(closingFrame - 1)
        return
      }
      setClosingFrame(null)
      transitionAction.current?.()
      transitionAction.current = null
    }, 20)
    return () => window.clearTimeout(timer)
  }, [closingFrame])

  const frameToRender = closingFrame ?? openingFrame ?? revealFrame

  useEffect(() => {
    const next = new Image()
    next.onload = () => setImage(next)
    next.src = gfxUrl('gfx/c64/menu-original-screen.png')
  }, [])

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      if (view === 'main') closeThroughWipe(onExit)
      else if (view === 'selection') returnToC64Main()
      else if (view === 'scores') setView('selection')
      else returnToC64Main()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [view, onExit])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !image) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, 320, 200)
    ctx.drawImage(image, 0, 0, 320, 200)
    renderC64Crt(canvas, crt)

    if (frameToRender === null || frameToRender === undefined) return
    const frame = wipe.frames[Math.max(0, Math.min(wipe.frames.length - 1, frameToRender))]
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
  }, [image, view, frameToRender, crt.enabled, crt.antialiasing, crt.rasterWidth, crt.intensity, crt.colorMode])

  const onKeys = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeThroughWipe(onExit)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    const target = event.target as HTMLElement
    const editorFocused = target === editorRef.current
    if (editorFocused) gameRef.current?.focus()
    else editorRef.current?.focus()
  }

  if (view === 'selection') return <C64BankSelection
    selectedBank={initialBank}
    bankAvailable={initialBank >= 'A' && initialBank <= 'L'}
    onSelectBank={onBankChange}
    onStart={() => onStartBank(initialBank)}
    onScores={() => setView('scores')}
    onBack={returnToC64Main}
    crt={crt}
  />
  if (view === 'scores') return <C64BankHighScores
    bank={initialBank}
    scores={scoresByBank[initialBank] ?? []}
    onBack={() => setView('selection')}
    crt={crt}
  />
  if (view === 'editor') return <C64EditorScreens onExit={returnToC64Main} onOpenEditor={onEditor} />

  return (
    <div className="c64OriginalShell" onKeyDown={onKeys}>
      <div className="c64OriginalScreen" aria-label="Original C64 menu">
        <canvas ref={canvasRef} width={320} height={200} aria-label="320 by 200 C64 menu raster" role="img" />
        {!transitionOnly && frameToRender == null && !transitioning.current && (
          <div className="c64OriginalHotspots" role="group" aria-label="Menu actions">
            <button ref={gameRef} className="c64OriginalHotspot c64OriginalGame" onClick={() => closeThroughWipe(() => setView('selection'))} aria-label="SPIEL — Bank auswählen" />
            <button ref={editorRef} className="c64OriginalHotspot c64OriginalEditor" onClick={() => closeThroughWipe(() => setView('editor'))} aria-label="EDITOR — original C64 editor menu" />
          </div>
        )}
      </div>

    </div>
  )
}
