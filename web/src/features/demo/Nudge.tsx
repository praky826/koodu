/** The lock screen at 4 pm, drawn here: a sandbox never sends a push. */
import { useEffect, useRef } from 'react'
import { useT } from '../../i18n'
import { Button } from '../../ui'

export function Nudge({ ready, onOpen, onClose }: { ready: boolean; onOpen: () => void; onClose: () => void }) {
  const t = useT()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [])
  return (
    <dialog ref={ref} className="demo-lock" aria-label={t('demo.four_pm')}
      onCancel={(event) => { event.preventDefault(); onClose() }}>
      <div>
        <p className="demo-clock">4:00</p>
        {ready && (
          <button type="button" className="demo-nudge" data-testid="demo.nudge" onClick={onOpen}>
            <span aria-hidden="true">☕</span>
            <span>
              <b>{t('notif.chai.1.title')}</b>
              <span>{t('notif.chai.1.body')}</span>
              <span>{t('demo.tap')}</span>
            </span>
          </button>
        )}
        <Button variant="ghost" onClick={onClose}>{t('demo.close')}</Button>
      </div>
    </dialog>
  )
}
