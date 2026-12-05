import type { Engine } from '../game/engine'

export interface BoardHint {
  id: number
  text: string
  x: number // board coords (px)
  y: number
}

/**
 * Contextual tutorial (board A1 only): hints fire ON the board, anchored at
 * the element they concern, WHEN the situation actually happens — they wait
 * for the blinking station, the materialized robot, the junction the robot
 * approaches, etc. Each hint shows once; the chip fades after a few seconds.
 */
export function computeBoardHint(engine: Engine, shown: Set<number>): BoardHint | null {
  const lv = engine.level
  const st = (i: number) => lv.stations[i].vertex
  const robots = engine.robots.filter((r) => !r.dead)
  const pick = (id: number, text: string, x: number, y: number): BoardHint | null =>
    shown.has(id) ? null : { id, text, x, y }

  // 1) an entry is announced — the station blinks ALONE
  const pend = engine.pendingEntries[0]
  if (pend) {
    const v = st(pend.station)
    const h = pick(0, 'Stacja MIGA — zaraz wjedzie robot. Ustaw zwrotnice na jego drogę.', v.px, v.py - 14)
    if (h) return h
  }
  // 2) a robot materialized and is holding on the station
  const holding = robots.find((r) => (r.holdT ?? 0) > 0)
  if (holding) {
    const h = pick(1, 'Robot stoi NA stacji — masz chwilę, żeby ustawić zwrotnice.', holding.from.px, holding.from.py - 14)
    if (h) return h
  }
  // 3) a robot is blocked at a junction
  const blocked = robots.find((r) => r.state === 'blocked')
  if (blocked) {
    const p = engine.robotPixel(blocked)
    const h = pick(2, 'Robot stoi zablokowany — kliknij zwrotnicę przed nim.', p.x, p.y - 14)
    if (h) return h
  }
  // 4) a robot approaches a junction
  for (const r of robots) {
    const p = engine.robotPixel(r)
    for (const j of lv.junctions) {
      if (Math.hypot(p.x - j.vertex.px, p.y - j.vertex.py) < 70) {
        const h = pick(3, 'Kliknij zwrotnicę, żeby przełączyć odnogi (klik cykluje 3 stany).', j.vertex.px, j.vertex.py - 14)
        if (h) return h
      }
    }
  }
  // 5) a robot approaches its destination station
  for (const r of robots) {
    const p = engine.robotPixel(r)
    const v = st(r.dest)
    if (Math.hypot(p.x - v.px, p.y - v.py) < 80) {
      const h = pick(4, 'Stacja z literą robota = dostawa. Dotrze tam i zjedzie z planszy.', v.px, v.py - 14)
      if (h) return h
    }
  }
  // 6) after the first delivery — the scoring rules
  if (engine.delivered >= 1) {
    const h = pick(5, 'Żółty pakunek = podwójne EXTRA. Zderzenie = −50 pkt.', lv.widthPx / 2, 26)
    if (h) return h
  }
  return null
}

/** Hint chip rendered ON the board, anchored at a board position. */
export function BoardHintChip({
  hint,
  canvasRef,
  engineRef,
  scaleRef,
}: {
  hint: BoardHint
  canvasRef: { current: HTMLCanvasElement | null }
  engineRef: { current: Engine | null }
  scaleRef: { current: number }
}) {
  const canvas = canvasRef.current
  const engine = engineRef.current
  if (!canvas || !engine) return null
  const lv = engine.level
  const rect = canvas.getBoundingClientRect()
  const scale = scaleRef.current
  const left = rect.width / 2 + (hint.x - lv.widthPx / 2) * scale
  const top = rect.height / 2 + (hint.y - lv.heightPx / 2) * scale
  // keep the chip inside the canvas
  const w = 240
  const x = Math.max(w / 2 + 6, Math.min(rect.width - w / 2 - 6, left))
  const y = Math.max(34, Math.min(rect.height - 16, top))
  return (
    <div className="boardhint" style={{ left: x, top: y }}>
      {hint.text}
    </div>
  )
}
