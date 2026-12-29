/**
 * Asks each person whether they may be recorded, shows everyone that a recording is on, and
 * lets anyone stop it. A no is told to nobody, not even the server.
 */
import { useEffect, useRef, useState } from 'react'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { Button, Sheet, toast } from '../../ui'
import { tape as record, type Tape } from './tape'
import type { OnTape } from './types'

type Props = {
  groupId: string
  tape: OnTape | null
  muted: boolean
  /** A copy of the microphone the call uses, or nothing when the call has none of its own. */
  mine: () => MediaStream | undefined
  changed: (tape: OnTape | null) => void
}

export function Recording({ groupId, tape, muted, mine, changed }: Props) {
  const t = useT()
  const [asked, setAsked] = useState<string>() // the recording I answered about
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const taking = useRef<{ id: string; tape: Tape }>(undefined)
  const path = `/groups/${groupId}/call/tape`
  const id = tape?.id

  const end = () => {
    taking.current?.tape.stop()
    taking.current = undefined
  }
  useEffect(() => {
    if (taking.current && taking.current.id !== id) end()
    if (!id) setOpen(false)
  }, [id])
  useEffect(() => end, [])
  useEffect(() => taking.current?.tape.mute(muted), [muted])

  const answer = async (yes: boolean) => {
    if (!yes && !taking.current) {
      setAsked(id)
      return setOpen(false)
    }
    setBusy(true)
    let stream: MediaStream | undefined
    try {
      if (yes) stream = mine() ?? (await navigator.mediaDevices.getUserMedia({ audio: true }))
    } catch {
      toast(t('calls.no_mic'))
      return setBusy(false)
    }
    try {
      if (!yes) end()
      const found = await api<{ tape: OnTape | null }>('POST', path, { yes })
      if (stream && found.tape) {
        end()
        taking.current = { id: found.tape.id, tape: record(groupId, found.tape.id, stream, muted) }
      }
      setAsked(found.tape?.id)
      changed(found.tape)
      setOpen(false)
    } catch (problem) {
      stream?.getTracks().forEach((track) => track.stop())
      toast(t((problem as ApiError).messageKey ?? 'calls.unavailable'))
    } finally {
      setBusy(false)
    }
  }
  const stop = async () => {
    setBusy(true)
    try {
      await api('POST', `${path}/stop`)
      end()
      changed(null)
      setOpen(false)
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
    } finally {
      setBusy(false)
    }
  }

  const inIt = !!tape && taking.current?.id === tape.id
  const asking = !!tape && !inIt && asked !== tape.id
  return (
    <>
      <button type="button" className={`cb calls-rec ${tape ? 'on' : ''}`} data-testid="calls.record" aria-label={t(tape ? 'calls.recording' : 'calls.record')} onClick={() => setOpen(true)}>
        <span aria-hidden="true" />
      </button>
      <p className="cl">{t(tape ? 'calls.recording' : 'calls.record')}</p>
      {tape && (
        <p className="calls-sign" role="status" data-testid="calls.sign">
          <span aria-hidden="true" />
          {t(inIt ? 'calls.sign_in' : 'calls.sign_out')}
        </p>
      )}
      {(asking || open) && (
        <Sheet x title={t(inIt ? 'calls.recording' : tape ? 'calls.ask_title' : 'calls.start_title')} onClose={() => { setAsked(id); setOpen(false) }}>
          {inIt ? (
            <>
              <p>{t('calls.in_text')}</p>
              <Button disabled={busy} data-testid="calls.tape-stop" onClick={() => void stop()}>{t('calls.stop')}</Button>
              <Button variant="ghost" disabled={busy} data-testid="calls.tape-back" onClick={() => void answer(false)}>{t('calls.take_back')}</Button>
            </>
          ) : (
            <>
              <p>{t('calls.ask_what')}</p>
              <p>{t('calls.ask_after')}</p>
              <p className="mu sm">{t('calls.ask_no')}</p>
              <Button disabled={busy} data-testid="calls.tape-yes" onClick={() => void answer(true)}>{t('calls.yes')}</Button>
              <Button variant="ghost" disabled={busy} data-testid="calls.tape-no" onClick={() => void answer(false)}>{t('calls.no')}</Button>
              {tape && <Button variant="quiet" disabled={busy} data-testid="calls.tape-stop" onClick={() => void stop()}>{t('calls.stop')}</Button>}
            </>
          )}
        </Sheet>
      )}
    </>
  )
}
