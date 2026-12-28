/** An incoming call, for 45 seconds. Turning it away tells nobody, and nothing says who rang a group. */
import { useEffect, useRef } from 'react'
import type { Person } from '../../api'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { Ringing } from './Ringing'
import { startRinging } from './sound'
import type { Target } from './types'
import { reopen, useModal } from './useModal'

const RING_MS = 45000

type Props = { target: Target; members: Person[]; onJoin: () => void; onDismiss: () => void }

export function Ring({ target, members, onJoin, onDismiss }: Props) {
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
  }, [target.id])

  const line = target.kind === 'group' ? t('ui.call.incoming_group') : t('ui.call.incoming', { name: target.name })
  return (
    <dialog
      ref={ref}
      className="layer calls-full"
      aria-label={line}
      data-testid="calls.ring"
      onCancel={(event) => {
        event.preventDefault()
        onDismiss()
      }}
      onClose={reopen(ref)}
    >
      <Ringing kind={target.kind} id={target.id} name={target.name} members={members} line={line}>
        <div style={{ flex: 1 }}>
          <button type="button" className="cb" data-testid="calls.dismiss" aria-label={t('calls.dismiss')} style={{ background: '#c93c2b', width: 72, height: 72 }} onClick={onDismiss}>
            <I.end />
          </button>
          <p className="cl" aria-hidden="true">
            {t('calls.dismiss')}
          </p>
        </div>
        <div style={{ flex: 1 }}>
          <button type="button" className="cb" data-testid="calls.join" aria-label={t('calls.join')} style={{ background: '#2f7d42', width: 72, height: 72 }} onClick={onJoin}>
            <I.call />
          </button>
          <p className="cl" aria-hidden="true">
            {t('calls.join')}
          </p>
        </div>
      </Ringing>
    </dialog>
  )
}
