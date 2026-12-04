interface Props {
  onMove: (dx: number, dy: number) => void
  onToggle: () => void
}

export function DPad({ onMove, onToggle }: Props) {
  const press = (e: React.PointerEvent, fn: () => void) => {
    e.preventDefault()
    e.stopPropagation()
    fn()
  }
  return (
    <div className="dpad" aria-label="D-pad">
      <button className="empty" tabIndex={-1} />
      <button onPointerDown={(e) => press(e, () => onMove(0, -1))}>▲</button>
      <button className="empty" tabIndex={-1} />
      <button onPointerDown={(e) => press(e, () => onMove(-1, 0))}>◀</button>
      <button onPointerDown={(e) => press(e, onToggle)} title="przełącz zwrotnicę">⟳</button>
      <button onPointerDown={(e) => press(e, () => onMove(1, 0))}>▶</button>
      <button className="empty" tabIndex={-1} />
      <button onPointerDown={(e) => press(e, () => onMove(0, 1))}>▼</button>
      <button className="empty" tabIndex={-1} />
    </div>
  )
}
