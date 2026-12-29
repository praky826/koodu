/** The call, from the caller's ringing to the live screen. */
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { Live } from './Live'
import { Ringing } from './Ringing'
import type { Joined, OnTape } from './types'
import { reopen, useModal } from './useModal'

type Props = { call: Joined; onCancel: () => void; onLeave: () => void; onFail: () => void; onTape: (tape: OnTape | null) => void }

export function CallScreen({ call, onCancel, onLeave, onFail, onTape }: Props) {
  const t = useT()
  const ref = useModal()
  return (
    <dialog
      ref={ref}
      className="layer calls-full"
      aria-label={call.name}
      data-testid="calls.screen"
      onCancel={(event) => event.preventDefault()}
      onClose={reopen(ref)}
    >
      {call.phase === 'ringing' ? (
        <Ringing kind={call.kind} name={call.name} members={call.members} line={t('ui.call.ringing')}>
          <div>
            <button
              type="button"
              className="cb"
              style={{ background: '#c93c2b', width: 72, height: 72 }}
              aria-label={t('ui.call.cancel_call')}
              data-testid="calls.cancel"
              onClick={onCancel}
            >
              <I.end />
            </button>
            <p className="cl">{t('ui.call.cancel')}</p>
          </div>
        </Ringing>
      ) : (
        <Live call={call} onLeave={onLeave} onFail={onFail} onTape={onTape} />
      )}
    </dialog>
  )
}
