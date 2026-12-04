import { useEffect, useRef } from 'react'

/**
 * In-game tutorial: a step-by-step hint bar shown during the first level.
 * Steps advance on player actions (toggle / deliver / crash) or with the
 * DALEJ button; the whole thing can be dismissed (also via USTAWIENIA).
 */
export const TUT_STEPS = [
  'Na starcie plansza jest pusta. Stacja najpierw MIGA ~3 s — zapowiedź przyjazdu. Robot pojawia się NA stacji, chwilę stoi, potem rusza. Litera na tabliczce = cel.',
  'Klikaj zwrotnice (kropka z odnogami): zielone odnogi są połączone, czerwona przerywana = zamknięta. Klik cykluje 3 stany.',
  'Ustaw zwrotnice tak, by robot dojechał do stacji o swojej literze — dotrze tam i zostanie dostarczony.',
  'Dostawa = punkty, żółty pakunek = podwójne EXTRA. Zderzenie = −50. Zawracające roboty mają chwilę ochrony.',
  'To wszystko! Wskazówki wyłączysz przyciskiem ✕ lub w USTAWIENIACH. Powodzenia, botmistrzu!',
]

export function Tutorial({
  step,
  onNext,
  onDismiss,
}: {
  step: number
  onNext: () => void
  onDismiss: () => void
}) {
  const timerRef = useRef(0)
  useEffect(() => {
    // auto-advance: welcome hint after 7s, closing hint fades itself out
    if (step === 0 || step === TUT_STEPS.length - 1) {
      timerRef.current = window.setTimeout(onNext, step === 0 ? 7000 : 9000)
      return () => window.clearTimeout(timerRef.current)
    }
  }, [step, onNext])

  if (step >= TUT_STEPS.length) return null
  return (
    <div className="tutbar">
      <span className="tuttext">
        <b>PODPOWIEDŹ {step + 1}/{TUT_STEPS.length}: </b>
        {TUT_STEPS[step]}
      </span>
      <span className="tutbtns">
        <button onClick={onNext}>DALEJ →</button>
        <button onClick={onDismiss} title="wyłącz podpowiedzi">✕</button>
      </span>
    </div>
  )
}
