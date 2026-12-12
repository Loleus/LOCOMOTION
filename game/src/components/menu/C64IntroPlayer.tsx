import { useEffect, useRef, useState } from 'react'
import { gfxUrl } from '../../game/render'
import { C64OriginalMenu } from './C64OriginalMenu'

type Props = { onExit: () => void; onMenu: () => void; palette?: 'color' | 'bw' | 'green' }
type IntroPhase = { kind: 'text' | 'blank' | 'bitmap' | 'wipe'; card?: 0 | 1; path?: string; duration: number }
type View = { phase: number; textStep: number; wipeFrame: number }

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
  { kind: 'wipe', duration: 23 * PAL_FRAME_MS },
]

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
  return a.phase === b.phase && a.textStep === b.textStep && a.wipeFrame === b.wipeFrame
}

export function C64IntroPlayer({ onExit, onMenu, palette = 'color' }: Props) {
  const [view, setView] = useState<View>({ phase: 0, textStep: 0, wipeFrame: 0 })
  const endRef = useRef(onMenu)
  endRef.current = onMenu

  useEffect(() => {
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
        wipeFrame: spec.kind === 'wipe'
          ? Math.min(22, Math.floor(phaseElapsed / PAL_FRAME_MS))
          : 0,
      }
      setView((current) => sameView(current, next) ? current : next)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      finished = true
      cancelAnimationFrame(raf)
    }
  }, [])

  const phase = SOURCE_PHASES[view.phase]
  const textOpacity = phase.kind === 'text'
    ? TEXT_STATE_OPACITY[TEXT_COLOR_STEPS[view.textStep].color]
    : 0

  return (
    <main className="c64IntroShell">
      <div className="c64IntroTopControls">
        <button type="button" onClick={onExit}>EXIT INTRO</button>
        <button type="button" onClick={onMenu}>SKIP TO C64 MENU</button>
      </div>
      {phase.kind === 'text' && (
        <div className="c64IntroRaster c64IntroText" data-c64-palette={palette} aria-label={phase.card === 0 ? 'KINGSOFT PRESENTS' : 'A GAME BY'}>
          <img
            src={gfxUrl(`gfx/c64/intro/intro-text-0${(phase.card ?? 0) + 1}-ink.png`)}
            alt=""
            draggable={false}
            style={{ opacity: textOpacity }}
          />
        </div>
      )}
      {phase.kind === 'bitmap' && (
        <div className="c64IntroRaster" data-c64-palette={palette} aria-label={phase.path?.includes('final') ? 'LOCOMOTION final title card' : 'PRESTIGE source candidate'}>
          <img src={gfxUrl(phase.path ?? '')} alt="" draggable={false} />
        </div>
      )}
      {phase.kind === 'wipe' && (
        <C64OriginalMenu
          onExit={onExit}
          onIntro={onExit}
          onGame={onExit}
          onEditor={onExit}
          revealFrame={view.wipeFrame}
          transitionOnly
          palette={palette}
        />
      )}
      {(phase.kind === 'blank') && <div className="c64IntroBlank" aria-hidden="true" />}
      <p className="c64IntroEvidenceNote">
        Source-timed FLT reconstruction. PRESTIGE uses the RLE run recovered from the seeded loaded state ($D123/$D124); the later snapshot had changed it. The [I] PRG is separate.
      </p>
    </main>
  )
}
