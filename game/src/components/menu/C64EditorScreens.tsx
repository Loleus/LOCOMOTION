import { useState, type KeyboardEvent } from 'react'
import { gfxUrl } from '../../game/render'

/** Source captures of the original editor menu and parameter page. Hotspots
 * follow the original 320×200 button bounds; the images themselves are not
 * redrawn or retouched. */
export function C64EditorScreens({ onExit, onOpenEditor }: { onExit: () => void; onOpenEditor: () => void }) {
  const [view, setView] = useState<'menu' | 'parameters'>('menu')
  const backToEditorMenu = () => setView('menu')
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    if (view === 'parameters') backToEditorMenu()
    else onExit()
  }

  return (
    <div className="c64OriginalShell" onKeyDown={onKeyDown}>
      <div className="c64OriginalScreen" aria-label={view === 'menu' ? 'Original C64 editor menu' : 'Original C64 editor parameters'}>
        <img className="c64SourceScreenImage" src={gfxUrl(view === 'menu' ? 'gfx/c64/editor-menu-source.png' : 'gfx/c64/editor-parameter-source.png')} alt="" />
        {view === 'menu' ? <div className="c64OriginalHotspots" role="group" aria-label="Editor controls">
          <button type="button" className="c64OriginalHotspot" style={{ left: '5.3%', top: '44.5%', width: '41.5%', height: '11%' }} aria-label="BRETT EDITOR" onClick={onOpenEditor} />
          <button type="button" className="c64OriginalHotspot" style={{ left: '52.8%', top: '44.5%', width: '41.8%', height: '11%' }} aria-label="PARAMETER" onClick={() => setView('parameters')} />
          <button type="button" className="c64OriginalHotspot" style={{ left: '5.3%', top: '64.5%', width: '41.5%', height: '11%' }} aria-label="BRETTER TEST" onClick={onOpenEditor} />
          <button type="button" className="c64OriginalHotspot" style={{ left: '52.8%', top: '64.5%', width: '41.8%', height: '11%' }} aria-label="SPEICHERN" onClick={onOpenEditor} />
          <button type="button" className="c64OriginalHotspot c64SourceBack" aria-label="ZURÜCK zum C64-Menü" onClick={onExit} />
        </div> : <div className="c64OriginalHotspots" role="group" aria-label="Parameter controls">
          <button type="button" className="c64OriginalHotspot" style={{ left: '65.3%', top: '28.5%', width: '24.4%', height: '11%' }} aria-label="TEST" onClick={onOpenEditor} />
          <button type="button" className="c64OriginalHotspot" style={{ left: '65.3%', top: '48.5%', width: '24.4%', height: '11%' }} aria-label="ZURÜCK" onClick={backToEditorMenu} />
        </div>}
      </div>
    </div>
  )
}
