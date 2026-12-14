import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { ScoreEntry } from '../../game/storage'
import { gfxUrl } from '../../game/render'
import { renderC64Crt, type CrtShaderParams } from '../../game/render/crtShader'

const BANKS = 'ABCDEFGHIJKLMNOPQRSTUVWX'.split('')
type Props = { crt: CrtShaderParams }

type SelectionProps = Props & {
  selectedBank: string
  bankAvailable: boolean
  onSelectBank: (bank: string) => void
  onStart: () => void
  onScores: () => void
  onBack: () => void
}

export function C64BankSelection({ selectedBank, bankAvailable, onSelectBank, onStart, onScores, onBack, crt }: SelectionProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [notice, setNotice] = useState(false)
  const [image, setImage] = useState<HTMLImageElement | null>(null)

  useEffect(() => {
    const img = new Image()
    img.onload = () => setImage(img)
    img.src = gfxUrl('gfx/c64/game-selection-screen.png')
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !image) return
    ctx.imageSmoothingEnabled = false
    ctx.clearRect(0, 0, 320, 200)
    ctx.drawImage(image, 0, 0, 320, 200)
    const pixels = ctx.getImageData(0, 0, 320, 200)
    const data = pixels.data
    const green = [101, 205, 101]
    const pink = [191, 87, 191]
    const selected = BANKS.indexOf(selectedBank)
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
    renderC64Crt(canvas, crt)
  }, [image, selectedBank, crt.enabled, crt.antialiasing, crt.rasterWidth, crt.intensity, crt.colorMode])

  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onBack()
      return
    }
    const current = Math.max(0, BANKS.indexOf(selectedBank))
    let next = current
    if (event.key === 'ArrowLeft') next = (current % 12 === 0) ? current : current - 1
    else if (event.key === 'ArrowRight') next = (current % 12 === 11) ? current : current + 1
    else if (event.key === 'ArrowUp') next = current >= 12 ? current - 12 : current
    else if (event.key === 'ArrowDown') next = current < 12 ? current + 12 : current
    else return
    event.preventDefault()
    onSelectBank(BANKS[next])
  }

  return (
    <div className="c64OriginalShell" onKeyDown={onKeys}>
      <div className="c64OriginalScreen" aria-label={`SPIEL-AUSWAHL, Bank ${selectedBank}`}>
        <canvas ref={canvasRef} width={320} height={200} aria-label="C64 bank selection screen" role="img" />
        <div className="c64OriginalHotspots" role="group" aria-label="Bank selection">
          {BANKS.map((bank, index) => {
            const row = Math.floor(index / 12)
            const col = index % 12
            return <button key={bank} type="button"
              className="c64OriginalHotspot c64BankTile"
              style={{ left: `${(16 + col * 24) / 320 * 100}%`, top: `${(48 + row * 24) / 200 * 100}%`, width: '7.5%', height: '12%' }}
              aria-label={`Bank ${bank}`} aria-pressed={selectedBank === bank}
              onClick={() => onSelectBank(bank)} />
          })}
          <button type="button" className="c64OriginalHotspot c64SelectStart" aria-label={`START Bank ${selectedBank}`} onClick={() => bankAvailable ? onStart() : setNotice(true)} />
          <button type="button" className="c64OriginalHotspot c64SelectScores" aria-label={`HIGSCORES Bank ${selectedBank}`} onClick={onScores} />
          <button type="button" className="c64OriginalHotspot c64SelectBack" aria-label="ZURÜCK zum Menü" onClick={onBack} />
        </div>
        {notice && <div className="c64BankNotice" role="dialog" aria-modal="true">
          <p>Bank {selectedBank} ist in diesen Spieldaten nicht enthalten.</p>
          <button type="button" onClick={() => setNotice(false)}>OK</button>
        </div>}
      </div>
    </div>
  )
}

type HighScoreProps = Props & { bank: string; scores: ScoreEntry[]; onBack: () => void }

export function C64BankHighScores({ bank, scores, onBack, crt }: HighScoreProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  useEffect(() => {
    const img = new Image()
    img.onload = () => setImage(img)
    img.src = gfxUrl('gfx/c64/highscore-screen-frame-unverified.png')
  }, [])
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx || !image) return
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 320, 200)
    ctx.drawImage(image, 30, 8, 260, 184)

    // This backdrop is an unverified visual reconstruction, not a recovered
    // original HISCORES raster. Keep the disclaimer true until the source
    // LOAD/ROM path is emulated and captured; live rows remain bank-specific.
    ctx.fillStyle = '#5dfafa'
    ctx.fillRect(75, 66, 170, 88)
    ctx.fillStyle = '#263cff'
    ctx.fillRect(76, 39, 168, 12)
    ctx.fillStyle = '#000'
    ctx.font = 'bold 8px monospace'
    ctx.textBaseline = 'middle'
    ctx.fillText('BESTEN-LISTE', 80, 44)
    ctx.fillText(`SPIEL ${bank}`, 190, 44)
    ctx.font = 'bold 8px monospace'
    for (let i = 0; i < 10; i++) {
      const entry = scores[i]
      if (!entry) continue
      const y = 71 + i * 8
      ctx.fillText(entry.name.toUpperCase().slice(0, 17), 80, y)
      ctx.textAlign = 'right'
      ctx.fillText(String(entry.score).slice(0, 9), 240, y)
      ctx.textAlign = 'left'
    }
    renderC64Crt(canvas, crt)
  }, [image, bank, scores, crt.enabled, crt.antialiasing, crt.rasterWidth, crt.intensity, crt.colorMode])

  return (
    <div className="c64OriginalShell" onKeyDown={(event) => {
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onBack()
      }
    }}>
      <button className="c64OriginalScreen c64HighScoreBack" type="button" onClick={onBack} aria-label={`HIGHSCORES Bank ${bank}; zurück zur Bankauswahl`}>
        <canvas ref={canvasRef} width={320} height={200} aria-label={`Besten-Liste Spiel ${bank}`} />
      </button>
    </div>
  )
}
