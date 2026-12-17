import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import wipeSource from '../../data/c64MenuWipe.json'
import { gfxUrl } from '../../game/render'
import { renderC64Crt, type CrtShaderParams } from '../../game/render/crtShader'

type Props = {
  onExit: () => void
  onStartBank: (bank: string) => void
  onScores: (bank: string) => void
  onEditor: () => void
  initialBank: string
  onBankChange: (bank: string) => void
  /** 0–22 shows the source reveal wipe; null/undefined shows the finished menu. */
  revealFrame?: number | null
  transitionOnly?: boolean
  crt: CrtShaderParams
}

type WipeSource = { frames: number[][]; rasterBands: number[] }
type MenuView = 'main' | 'selection' | 'editor' | 'parameters'
type MenuImages = Partial<Record<MenuView, HTMLImageElement>>
const wipe = wipeSource as WipeSource
const BANKS = 'ABCDEFGHIJKLMNOPQRSTUVWX'.split('')
const SCREEN_ASSETS: Record<MenuView, string> = {
  main: 'gfx/c64/menu-original-screen.png',
  selection: 'gfx/c64/game-selection-screen.png',
  editor: 'gfx/c64/editor-menu-source.png',
  parameters: 'gfx/c64/editor-parameter-source.png',
}

/** Authentic C64 menu and all of its captured subpages stay on ONE source
 *  canvas. Hotspots are transparent DOM controls; they do not create another
 *  screen canvas, and the CRT overlay is attached once to this canvas host. */
export function C64OriginalMenu({ onExit, onStartBank, onScores, onEditor, initialBank, onBankChange, revealFrame = null, transitionOnly = false, crt }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const gameRef = useRef<HTMLButtonElement | null>(null)
  const editorRef = useRef<HTMLButtonElement | null>(null)
  const transitionAction = useRef<(() => void) | null>(null)
  const transitioning = useRef(false)
  const [images, setImages] = useState<MenuImages>({})
  const [openingFrame, setOpeningFrame] = useState<number | null>(() => revealFrame == null ? 0 : null)
  const [closingFrame, setClosingFrame] = useState<number | null>(null)
  const [view, setView] = useState<MenuView>('main')
  const [notice, setNotice] = useState(false)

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
    setNotice(false)
    setView('main')
  }

  useEffect(() => {
    for (const [key, path] of Object.entries(SCREEN_ASSETS) as [MenuView, string][]) {
      const image = new Image()
      image.onload = () => setImages((previous) => ({ ...previous, [key]: image }))
      image.src = gfxUrl(path)
    }
  }, [])

  useEffect(() => {
    if (openingFrame === null || !images.main) return
    const timer = window.setTimeout(() => {
      setOpeningFrame(openingFrame >= wipe.frames.length - 1 ? null : openingFrame + 1)
    }, 20)
    return () => window.clearTimeout(timer)
  }, [openingFrame, images.main])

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
      transitioning.current = false
    }, 20)
    return () => window.clearTimeout(timer)
  }, [closingFrame])

  const frameToRender = closingFrame ?? openingFrame ?? revealFrame
  const image = images[view]

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !image) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, 320, 200)
    ctx.drawImage(image, 0, 0, 320, 200)

    if (view === 'selection') {
      const pixels = ctx.getImageData(0, 0, 320, 200)
      const data = pixels.data
      const green = [101, 205, 101]
      const pink = [191, 87, 191]
      const selected = BANKS.indexOf(initialBank)
      for (let bank = 0; bank < BANKS.length; bank++) {
        const row = Math.floor(bank / 12)
        const col = bank % 12
        const x0 = 16 + col * 24
        const y0 = 48 + row * 24
        const replacement = bank === selected ? green : pink
        for (let y = y0; y < y0 + 24; y++) {
          for (let x = x0; x < x0 + 24; x++) {
            const p = (y * 320 + x) * 4
            const isFill = (data[p] === green[0] && data[p + 1] === green[1] && data[p + 2] === green[2]) ||
              (data[p] === pink[0] && data[p + 1] === pink[1] && data[p + 2] === pink[2])
            if (!isFill) continue
            data[p] = replacement[0]
            data[p + 1] = replacement[1]
            data[p + 2] = replacement[2]
          }
        }
      }
      ctx.putImageData(pixels, 0, 0)
      if (notice) {
        ctx.fillStyle = '#000'
        ctx.fillRect(76, 78, 168, 44)
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 1
        ctx.strokeRect(76.5, 78.5, 167, 43)
        ctx.fillStyle = '#fff'
        ctx.font = '8px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(`BANK ${initialBank} NICHT VERFUEGBAR`, 160, 96)
        ctx.fillText('PRESS FIRE', 160, 111)
      }
    }

    if (view === 'main' && frameToRender !== null && frameToRender !== undefined) {
      const frame = wipe.frames[Math.max(0, Math.min(wipe.frames.length - 1, frameToRender))]
      if (frame) {
        const overlay = ctx.createImageData(320, 200)
        for (let band = 0; band < wipe.rasterBands.length; band++) {
          const y0 = wipe.rasterBands[band]
          for (let column = 0; column < 7; column++) {
            const x0 = column * 48
            for (let sy = 0; sy < 21; sy++) {
              for (let sx = 0; sx < 24; sx++) {
                const byte = frame[sy * 3 + (sx >> 3)]
                if (byte & (0x80 >> (sx & 7))) continue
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
      }
    }

    // Apply once, after the selected screen and any source-authored overlays.
    renderC64Crt(canvas, crt)
  }, [image, view, initialBank, frameToRender, notice, crt.enabled, crt.antialiasing, crt.rasterWidth, crt.intensity, crt.colorMode, crt.palette])

  const onKeys = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      if (view === 'main') closeThroughWipe(onExit)
      else if (view === 'parameters') setView('editor')
      else returnToC64Main()
      return
    }
    if (view === 'main' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault()
      if (event.target === editorRef.current) gameRef.current?.focus()
      else editorRef.current?.focus()
      return
    }
    if (view !== 'selection') return
    const current = Math.max(0, BANKS.indexOf(initialBank))
    let next = current
    if (event.key === 'ArrowLeft') next = current % 12 === 0 ? current : current - 1
    else if (event.key === 'ArrowRight') next = current % 12 === 11 ? current : current + 1
    else if (event.key === 'ArrowUp') next = current >= 12 ? current - 12 : current
    else if (event.key === 'ArrowDown') next = current < 12 ? current + 12 : current
    else return
    event.preventDefault()
    onBankChange(BANKS[next])
  }

  const screenLabel = view === 'main' ? 'Original C64 menu'
    : view === 'selection' ? `SPIEL-AUSWAHL, Bank ${initialBank}`
      : view === 'editor' ? 'Original C64 editor menu' : 'Original C64 editor parameters'
  const selectStart = () => {
    if (initialBank >= 'A' && initialBank <= 'L') onStartBank(initialBank)
    else setNotice(true)
  }

  return (
    <div className="c64OriginalShell" onKeyDown={onKeys}>
      <div className="c64OriginalScreen" aria-label={screenLabel}>
        <canvas ref={canvasRef} width={320} height={200} aria-label="Authentic C64 menu canvas" role="img" />
        {!transitionOnly && (
          <div className="c64OriginalHotspots" role="group" aria-label={screenLabel}>
            {view === 'main' && frameToRender == null && !transitioning.current && <>
              <button ref={gameRef} className="c64OriginalHotspot c64OriginalGame" onClick={() => closeThroughWipe(() => setView('selection'))} aria-label="SPIEL — Bank auswählen" />
              <button ref={editorRef} className="c64OriginalHotspot c64OriginalEditor" onClick={() => closeThroughWipe(() => setView('editor'))} aria-label="EDITOR — original C64 editor menu" />
            </>}
            {view === 'selection' && <>
              {BANKS.map((bank, index) => {
                const row = Math.floor(index / 12)
                const col = index % 12
                return <button key={bank} type="button" className="c64OriginalHotspot c64BankTile"
                  style={{ left: `${(16 + col * 24) / 320 * 100}%`, top: `${(48 + row * 24) / 200 * 100}%`, width: '7.5%', height: '12%' }}
                  aria-label={`Bank ${bank}`} aria-pressed={initialBank === bank} onClick={() => onBankChange(bank)} />
              })}
              <button type="button" className="c64OriginalHotspot c64SelectStart" aria-label={`START Bank ${initialBank}`} onClick={selectStart} />
              <button type="button" className="c64OriginalHotspot c64SelectScores" aria-label={`HIGSCORES Bank ${initialBank}`} onClick={() => onScores(initialBank)} />
              <button type="button" className="c64OriginalHotspot c64SelectBack" aria-label="ZURÜCK do menu C64" onClick={returnToC64Main} />
              {notice && <button type="button" className="c64OriginalHotspot c64NoticeDismiss" aria-label="OK" onClick={() => setNotice(false)} />}
            </>}
            {view === 'editor' && <>
              <button type="button" className="c64OriginalHotspot" style={{ left: '5.3%', top: '44.5%', width: '41.5%', height: '11%' }} aria-label="BRETT EDITOR" onClick={onEditor} />
              <button type="button" className="c64OriginalHotspot" style={{ left: '52.8%', top: '44.5%', width: '41.8%', height: '11%' }} aria-label="PARAMETER" onClick={() => setView('parameters')} />
              <button type="button" className="c64OriginalHotspot" style={{ left: '5.3%', top: '64.5%', width: '41.5%', height: '11%' }} aria-label="BRETTER TEST" onClick={onEditor} />
              <button type="button" className="c64OriginalHotspot" style={{ left: '52.8%', top: '64.5%', width: '41.8%', height: '11%' }} aria-label="SPEICHERN" onClick={onEditor} />
              <button type="button" className="c64OriginalHotspot c64SourceBack" aria-label="ZURÜCK zum C64-Menü" onClick={returnToC64Main} />
            </>}
            {view === 'parameters' && <>
              <button type="button" className="c64OriginalHotspot" style={{ left: '65.3%', top: '28.5%', width: '24.4%', height: '11%' }} aria-label="TEST" onClick={onEditor} />
              <button type="button" className="c64OriginalHotspot" style={{ left: '65.3%', top: '48.5%', width: '24.4%', height: '11%' }} aria-label="ZURÜCK" onClick={() => setView('editor')} />
            </>}
          </div>
        )}
      </div>
      <button type="button" className="authC64MenuExit" onClick={() => closeThroughWipe(onExit)} title="Wróć do mojego menu" aria-label="Wyjście do mojego menu">MENU</button>
    </div>
  )
}
