/** An incoming call, for 45 seconds. Turning it away tells nobody, and nothing says who rang a group. */
import { useEffect, useRef } from 'react'
import type { Person } from '../../api'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { Night, Ringing, Round, SampleCall } from './Ringing'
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
      className="layer call-screen"
      aria-label={line}
      data-testid="calls.ring"
      onCancel={(event) => {
        event.preventDefault()
        onDismiss()
      }}
      onClose={reopen(ref)}
    >
      <Night />
      <div className="call-page">
        <Ringing kind={target.kind} id={target.id} name={target.name} members={members} line={line} />
        <SampleCall fake={false} />
        <div className="call-do two-of">
          <Round colour="end" size={76} testid="calls.dismiss" label={t('calls.dismiss')} word={t('calls.dismiss')} icon={<I.end />} onClick={onDismiss} />
          <Round colour="join" size={76} testid="calls.join" label={t('calls.join')} word={t('calls.join')} icon={<I.call />} onClick={onJoin} />
        </div>
      </div>
    </dialog>
  )
}
