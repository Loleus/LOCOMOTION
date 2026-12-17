import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gfxUrl } from '../../game/render'
import { renderC64Crt, type CrtShaderParams } from '../../game/render/crtShader'

type Props = { onExit: () => void; onMenu: () => void; crt: CrtShaderParams }
type IntroPhase = { kind: 'text' | 'blank' | 'bitmap'; card?: 0 | 1; path?: string; duration: number }
type View = { phase: number; textStep: number }

const PAL_CLOCK_HZ = 985_248
const PAL_FRAME_CYCLES = 312 * 63
const PAL_FRAME_MS = PAL_FRAME_CYCLES * 1000 / PAL_CLOCK_HZ
const cyclesToMs = (cycles: number) => cycles * 1000 / PAL_CLOCK_HZ

// $9F43 table + $9F14 IRQ consumer, measured from the FLT post-depack image.
// One card spans 208 raster IRQs including initial setup; the 6-tick blank is
// the measured gap between the two calls to $8867.
const TEXT_COLOR_STEPS = [
  { color: 0x00, frames: 52 },
  { color: 0xB0, frames: 3 },
  { color: 0xC0, frames: 3 },
  { color: 0xF0, frames: 3 },
  { color: 0x10, frames: 87 },
  { color: 0xF0, frames: 3 },
  { color: 0xC0, frames: 3 },
  { color: 0xB0, frames: 3 },
  { color: 0x00, frames: 51 },
]
const TEXT_CARD_FRAMES = 208
const TEXT_GAP_FRAMES = 6
const TEXT_STATE_OPACITY: Record<number, number> = {
  0x00: 0, 0xB0: 0.36, 0xC0: 0.67,
  0xF0: 0.89, 0x10: 1,
}

// These busy-loop counts and source execution costs are pinned by
// tools/c64_intro_timing_audit.py. The $D000 card remains a source candidate:
// its RLE overrun prevents this FLT snapshot trace from proving natural display.
const D000_DECODE_CYCLES = 204_694
const PRESTIGE_PAGE_COPY_CYCLES = 19_719
const FINAL_PAGE_COPY_CYCLES = 19_974
const FINAL_RLE_CYCLES = 323_698
const SOURCE_PHASES: IntroPhase[] = [
  { kind: 'text', card: 0, duration: TEXT_CARD_FRAMES * PAL_FRAME_MS },
  { kind: 'blank', duration: TEXT_GAP_FRAMES * PAL_FRAME_MS },
  { kind: 'text', card: 1, duration: TEXT_CARD_FRAMES * PAL_FRAME_MS },
  { kind: 'blank', duration: PAL_FRAME_MS + cyclesToMs(D000_DECODE_CYCLES + PRESTIGE_PAGE_COPY_CYCLES) },
  { kind: 'bitmap', path: 'gfx/c64/intro/intro-logo-source-candidate.png', duration: cyclesToMs(2_882_313) }, // $857F, X=$0A
  { kind: 'blank', duration: PAL_FRAME_MS + cyclesToMs(FINAL_RLE_CYCLES + FINAL_PAGE_COPY_CYCLES + 786_089) }, // $9F88/$9EDE + $857F X=$02
  { kind: 'bitmap', path: 'gfx/c64/intro/intro-final-screen-source-candidate.png', duration: cyclesToMs(3_930_425) }, // $857F, X=$0E
  { kind: 'blank', duration: PAL_FRAME_MS + cyclesToMs(1_048_117) }, // $85BD sync + $857F, X=$03
]
const INTRO_ASSET_PATHS = [...new Set(SOURCE_PHASES.flatMap((phase) => phase.kind === 'text'
  ? [`gfx/c64/intro/intro-text-0${(phase.card ?? 0) + 1}-ink.png`]
  : phase.kind === 'bitmap' && phase.path ? [phase.path] : []))]

function textStepAt(elapsed: number): number {
  const frame = Math.max(0, Math.floor(elapsed / PAL_FRAME_MS))
  let end = 0
  for (let i = 0; i < TEXT_COLOR_STEPS.length; i++) {
    end += TEXT_COLOR_STEPS[i].frames
    if (frame < end) return i
  }
  return TEXT_COLOR_STEPS.length - 1
}

function sameView(a: View, b: View) {
  return a.phase === b.phase && a.textStep === b.textStep
}

export function C64IntroPlayer({ onExit, onMenu, crt }: Props) {
  const [view, setView] = useState<View>({ phase: 0, textStep: 0 })
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({})
  const [assetsReady, setAssetsReady] = useState(false)
  const rasterCanvasRef = useRef<HTMLCanvasElement | null>(null)
  const endRef = useRef(onMenu)
  endRef.current = onMenu

  // Preload all source cards and the menu raster before playback so phase
  // changes never expose an empty canvas or recreate the CRT surface.
  useEffect(() => {
    let cancelled = false
    const loaded: Record<string, HTMLImageElement> = {}
    Promise.all(INTRO_ASSET_PATHS.map((path) => new Promise<void>((resolve) => {
      const image = new Image()
      image.onload = () => { loaded[path] = image; resolve() }
      image.onerror = () => resolve()
      image.src = gfxUrl(path)
    }))).then(() => {
      if (cancelled) return
      setImages(loaded)
      setAssetsReady(true)
    })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!assetsReady) return
    const started = performance.now()
    let raf = 0
    let finished = false
    const tick = (now: number) => {
      if (finished) return
      const elapsed = Math.max(0, now - started)
      let phase = 0
      let phaseStart = 0
      while (phase < SOURCE_PHASES.length && elapsed >= phaseStart + SOURCE_PHASES[phase].duration) {
        phaseStart += SOURCE_PHASES[phase].duration
        phase++
      }
      if (phase >= SOURCE_PHASES.length) {
        finished = true
        endRef.current()
        return
      }
      const phaseElapsed = elapsed - phaseStart
      const spec = SOURCE_PHASES[phase]
      const next: View = {
        phase,
        textStep: spec.kind === 'text' ? textStepAt(phaseElapsed) : 0,
      }
      setView((current) => sameView(current, next) ? current : next)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      finished = true
      cancelAnimationFrame(raf)
    }
  }, [assetsReady])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.code === 'Space' || event.key === ' ') {
        event.preventDefault()
        onExit()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onExit])

  const phase = SOURCE_PHASES[view.phase]
  const textOpacity = phase.kind === 'text'
    ? TEXT_STATE_OPACITY[TEXT_COLOR_STEPS[view.textStep].color]
    : 0
  const label = phase.kind === 'text'
    ? (phase.card === 0 ? 'KINGSOFT PRESENTS' : 'A GAME BY')
    : phase.kind === 'bitmap'
      ? (phase.path?.includes('final') ? 'LOCOMOTION title card' : 'PRESTIGE title card')
      : 'C64 intro pause'

  useLayoutEffect(() => {
    if (!assetsReady) return
    const canvas = rasterCanvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    ctx.imageSmoothingEnabled = false
    ctx.globalAlpha = 1
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, 320, 200)

    if (phase.kind === 'text') {
      const path = `gfx/c64/intro/intro-text-0${(phase.card ?? 0) + 1}-ink.png`
      const image = images[path]
      if (image) {
        ctx.globalAlpha = textOpacity
        ctx.drawImage(image, 0, 0, 320, 200)
        ctx.globalAlpha = 1
      }
    } else if (phase.kind === 'bitmap') {
      const image = phase.path ? images[phase.path] : undefined
      if (image) ctx.drawImage(image, 0, 0, 320, 200)
    }

    renderC64Crt(canvas, crt)
  }, [assetsReady, images, phase.kind, phase.kind === 'text' ? phase.card : phase.kind === 'bitmap' ? phase.path : '', view.textStep, textOpacity, crt.enabled, crt.antialiasing, crt.rasterWidth, crt.intensity, crt.colorMode, crt.palette])

  return (
    <main className="c64IntroShell" onMouseDown={onExit}>
      <div className="c64IntroRaster" aria-label={label}>
        <canvas ref={rasterCanvasRef} width={320} height={200} aria-hidden="true" />
      </div>
    </main>
  )
}
