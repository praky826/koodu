/**
 * Ringing the grandparent's real phone: the pop-up from the tap to what became of the call.
 * Every state comes from the server, which asks Sarvam; nothing here guesses.
 */
import { useEffect, useState } from 'react'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { Sheet } from '../../ui'
import { Av } from '../../ui/screen'
import type { RingState } from './types'

const EVERY_MS = 5000
/** Longer than the server waits before it says `unknown`, for when the server is not there. */
const MOST_ASKS = 100

type T = ReturnType<typeof useT>
type Refused = { refused: string }

export function useRing(path: string) {
  const [state, setState] = useState<RingState | Refused>()
  const [open, setOpen] = useState(false)
  const [placed, setPlaced] = useState(false)

  // It goes on when the pop-up is closed: the page then says how it ended.
  useEffect(() => {
    if (!placed) return
    let timer: ReturnType<typeof setTimeout>
    let gone = false
    let asks = 0
    const settle = (found: RingState) => {
      setState(found)
      setPlaced(false)
    }
    const again = () => {
      if (++asks < MOST_ASKS) timer = setTimeout(ask, EVERY_MS)
      else settle('unknown')
    }
    const ask = () =>
      api<{ state: RingState }>('GET', `${path}/ring`).then(
        (found) => {
          if (gone) return
          if (found.state === 'calling') again()
          else settle(found.state)
        },
        (problem: ApiError) => {
          if (gone) return
          if (problem.status === 404) settle('unknown') // the server has restarted
          else again()
        },
      )
    timer = setTimeout(ask, EVERY_MS)
    return () => {
      gone = true
      clearTimeout(timer)
    }
  }, [placed, path])

  return {
    state,
    open,
    show: () => setOpen(!!state),
    close: () => setOpen(false),
    begin: () => {
      setPlaced(false)
      setState('calling')
      setOpen(true)
    },
    placed: () => setPlaced(true),
    clear: () => {
      setState(undefined)
      setOpen(false)
    },
    /** No call was made, and the page says why. */
    skipped: (messageKey: string) => setState({ refused: messageKey }),
    /** With no answer at all from the server, the call may still have gone out. */
    refused: (problem: ApiError) => setState(problem.status === 0 ? 'unknown' : { refused: problem.messageKey }),
    line: (t: T, name: string) => {
      if (!state) return ''
      if (typeof state === 'object') return t(state.refused)
      return t(state === 'calling' ? 'ui.ajji.calling' : `ui.ajji.ring_${state}`, { name })
    },
  }
}

const NOTE: Partial<Record<RingState, string>> = {
  calling: 'ui.ajji.ring_wait',
  no_answer: 'ui.ajji.ring_declined',
  busy: 'ui.ajji.ring_declined',
}

export function RingPopup({ ring, name }: { ring: ReturnType<typeof useRing>; name: string }) {
  const t = useT()
  const { state } = ring
  const note = typeof state === 'string' ? NOTE[state] : undefined
  return (
    <Sheet title={t('ui.ajji.title', { name })} onClose={ring.close}>
      <div className="elder-who" data-testid="elder.ring" data-state={typeof state === 'object' ? 'refused' : state}
        role="status" style={{ padding: '14px 0 20px' }}>
        <Av name={name} size={76} />
        <p style={{ fontSize: 22, lineHeight: 1.4, color: 'var(--ink)' }}>{ring.line(t, name)}</p>
        {note && <p className="sm">{t(note)}</p>}
      </div>
    </Sheet>
  )
}
