/** Three short cards on the first visit to any courtyard. Can be left at any point. */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'

const SEEN = 'koodu_tour_seen'
const ICONS = [I.leaf, I.chk, I.cam]

export function Tour({ group }: { group: { id: string; name: string } }) {
  const t = useT()
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState(() => (localStorage.getItem(SEEN) ? 0 : 1))
  useEffect(() => {
    if (step && !dialog.current?.open) dialog.current?.showModal()
  }, [step])
  if (!step) return null
  const end = () => {
    localStorage.setItem(SEEN, '1')
    setStep(0)
  }
  const Icon = ICONS[step - 1]
  return (
    <dialog ref={dialog} className="layer under" aria-label={t(`courtyard.tour_${step}`)} onClose={end}>
      <div className="panel" data-testid="courtyard.tour">
        <div className="rw">
          <span className="tl"><Icon /></span>
          <span className="g mu">{t('courtyard.tour_step', { n: step })}</span>
        </div>
        <h2 aria-live="polite">{t(`courtyard.tour_${step}`)}</h2>
        <p style={{ minHeight: 76 }}>{t(`courtyard.tour_${step}_text`, { group: group.name })}</p>
        {step < 3 ? (
          <Button onClick={() => setStep(step + 1)}>{t('courtyard.tour_next')}</Button>
        ) : (
          <Button onClick={() => { end(); navigate(`/moments/new?g=${group.id}`) }}>{t('courtyard.tour_go')}</Button>
        )}
        <Button variant="quiet" data-testid="courtyard.tour_skip" onClick={end}>{t('courtyard.tour_skip')}</Button>
      </div>
    </dialog>
  )
}
