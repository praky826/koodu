/** The full-screen ring, for 45 seconds. Turning it away tells nobody. */
import { useEffect, useRef } from 'react'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { startRinging } from './sound'
import { reopen, useModal } from './useModal'

const RING_MS = 45000

export function Ring({ group, onJoin, onDismiss }: { group: Group; onJoin: () => void; onDismiss: () => void }) {
  const t = useT()
  const ref = useModal()
  const dismiss = useRef(onDismiss)
  dismiss.current = onDismiss

  useEffect(() => {
    const stop = startRinging()
    const timer = setTimeout(() => dismiss.current(), RING_MS)
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [group.id])

  return (
    <dialog
      ref={ref}
      className="calls-full"
      aria-label={t('calls.ring')}
      data-testid="calls.ring"
      onCancel={(event) => {
        event.preventDefault()
        onDismiss()
      }}
      onClose={reopen(ref)}
    >
      <div className="calls-body">
        <span className="calls-bell" aria-hidden="true">📞</span>
        <h2>{group.name}</h2>
        <p>{t('calls.ring')}</p>
        <div className="calls-actions">
          <Button variant="cta" data-testid="calls.join" onClick={onJoin}>{t('calls.join')}</Button>
          <Button className="calls-quiet" data-testid="calls.dismiss" onClick={onDismiss}>{t('calls.dismiss')}</Button>
        </div>
      </div>
    </dialog>
  )
}
