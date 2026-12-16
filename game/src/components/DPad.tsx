import { useEffect, useRef } from 'react'

interface Props {
  onMove: (dx: number, dy: number) => void
  onToggle: () => void
}

const REPEAT_MS = 100 // five PAL IRQ frames, as in the original cursor routine

export function DPad({ onMove, onToggle }: Props) {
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
    <div className="dpad" aria-label="D-pad">
      <button className="empty" tabIndex={-1} />
      <button {...directionEvents(0, -1)}>▲</button>
      <button className="empty" tabIndex={-1} />
      <button {...directionEvents(-1, 0)}>◀</button>
      <button onPointerDown={(e) => tap(e, onToggle)} title="przełącz zwrotnicę">⟳</button>
      <button {...directionEvents(1, 0)}>▶</button>
      <button className="empty" tabIndex={-1} />
      <button {...directionEvents(0, 1)}>▼</button>
      <button className="empty" tabIndex={-1} />
    </div>
  )
}
export default DPad
