export interface GridCursorPoint {
  x: number
  y: number
}

/** Return the board-pixel center of a cell. */
export function gridCellCenter(column: number, row: number, cellSize = 24): GridCursorPoint {
  return { x: (column + 0.5) * cellSize, y: (row + 0.5) * cellSize }
}

/** Snap a board point to the center of the cell beneath it. */
export function snapGridCursor(point: GridCursorPoint, columns: number, rows: number, cellSize = 24): GridCursorPoint {
  const column = Math.max(0, Math.min(columns - 1, Math.floor(point.x / cellSize)))
  const row = Math.max(0, Math.min(rows - 1, Math.floor(point.y / cellSize)))
  return gridCellCenter(column, row, cellSize)
}

/** Move a tile-grid cursor by one cell, clamped to the board, and snap it to
 * the destination cell center. A missing cursor starts at the source's (0,0). */
export function stepGridCursor(
  point: GridCursorPoint | null,
  columns: number,
  rows: number,
  dx: number,
  dy: number,
  cellSize = 24,
): GridCursorPoint {
  const column = point ? Math.floor(point.x / cellSize) : 0
  const row = point ? Math.floor(point.y / cellSize) : 0
  const nextColumn = Math.max(0, Math.min(columns - 1, column + Math.sign(dx)))
  const nextRow = Math.max(0, Math.min(rows - 1, row + Math.sign(dy)))
  return gridCellCenter(nextColumn, nextRow, cellSize)
}
