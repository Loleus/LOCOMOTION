import { useEffect, useRef } from 'react'
import { translate, type Language } from '../game/i18n'

interface Props {
  onMove: (dx: number, dy: number) => void
  onToggle: () => void
  language: Language
}

const REPEAT_MS = 100 // five PAL IRQ frames, as in the original cursor routine

type Direction = 'up' | 'down' | 'left' | 'right'

const ARROW_PATHS: Record<Direction, string> = {
  up: 'M16 26V6M7 15l9-9 9 9',
  down: 'M16 6v20m-9-9 9 9 9-9',
  left: 'M26 16H6m9-9-9 9 9 9',
  right: 'M6 16h20m-9-9 9 9-9 9',
}

function ArrowIcon({ direction }: { direction: Direction }) {
  return (
    <svg className="dpadIcon" viewBox="0 0 32 32" aria-hidden="true">
      <path d={ARROW_PATHS[direction]} />
    </svg>
  )
}

function FireIcon() {
  return (
    <svg className="dpadIcon" viewBox="0 0 32 32" aria-hidden="true">
      <circle className="dpadFireDot" cx="16" cy="16" r="8" />
    </svg>
  )
}

export function DPad({ onMove, onToggle, language }: Props) {
  const activePointer = useRef<number | null>(null)
  const repeatTimer = useRef<number | null>(null)
  useEffect(() => () => {
    if (repeatTimer.current !== null) window.clearInterval(repeatTimer.current)
  }, [])

  const stop = (pointerId: number) => {
    if (activePointer.current !== pointerId) return
    activePointer.current = null
    if (repeatTimer.current !== null) window.clearInterval(repeatTimer.current)
    repeatTimer.current = null
  }

  const holdDirection = (e: React.PointerEvent<HTMLButtonElement>, dx: number, dy: number) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (activePointer.current !== null) return
    activePointer.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    // Like the C64's five-IRQ poll, one deflection held down repeats one tile
    // at a time; releasing before the interval expires does not move a cell.
    repeatTimer.current = window.setInterval(() => onMove(dx, dy), REPEAT_MS)
  }

  const tap = (e: React.PointerEvent<HTMLButtonElement>, fn: () => void) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.pointerType === 'mouse' && e.button !== 0) return
    fn()
  }

  const directionEvents = (dx: number, dy: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => holdDirection(e, dx, dy),
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => stop(e.pointerId),
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => stop(e.pointerId),
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => stop(e.pointerId),
  })

  return (
    <div className="dpad" aria-label={translate(language, 'D-pad')}>
      <button className="empty" tabIndex={-1} aria-hidden="true" />
      <button {...directionEvents(0, -1)} aria-label={translate(language, 'Góra')}><ArrowIcon direction="up" /></button>
      <button className="empty" tabIndex={-1} aria-hidden="true" />
      <button {...directionEvents(-1, 0)} aria-label={translate(language, 'Lewo')}><ArrowIcon direction="left" /></button>
      <button onPointerDown={(e) => tap(e, onToggle)} title={translate(language, 'FIRE — przełącz zwrotnicę')} aria-label={translate(language, 'FIRE — przełącz zwrotnicę')}><FireIcon /></button>
      <button {...directionEvents(1, 0)} aria-label={translate(language, 'Prawo')}><ArrowIcon direction="right" /></button>
      <button className="empty" tabIndex={-1} aria-hidden="true" />
      <button {...directionEvents(0, 1)} aria-label={translate(language, 'Dół')}><ArrowIcon direction="down" /></button>
      <button className="empty" tabIndex={-1} aria-hidden="true" />
    </div>
  )
}
export default DPad
