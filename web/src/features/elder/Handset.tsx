/**
 * The call inside the app (R21): a basic phone on this screen, always labelled.
 * `fake` mode reads fixed lines and offers a sample reply; `web` mode talks to the agent.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av } from '../../ui/screen'
import { hush, speak } from '../../ui/speak'
import { SignedInBar } from '../../ui/StatusBar'
import type { Play } from './types'
import { start, type Session, type Turn } from './web'

type Step = 'ring' | 'live' | 'consent' | 'news' | 'confirm' | 'done'
type Said = { consent_given?: boolean; message?: string; wants_call?: boolean; stop?: boolean }

export function Handset({ call, name, onClose }: { call: Play; name: string; onClose: () => void }) {
  const t = useT()
  const [step, setStep] = useState<Step>('ring')
  const [last, setLast] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const started = useRef(0)
  const heard = useRef(false)
  const { lines } = call
  const web = call.mode === 'web'
  const [turn, setTurn] = useState('')
  const turns = useRef<Turn[]>([])
  const session = useRef<Session>(undefined)
  const ending = useRef(false)

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
    return () => {
      hush()
      void session.current?.stop().catch(() => {})
    }
  }, [])

  const news = [call.news, lines.ask_message].filter(Boolean).join(' ')
  const screen = {
    ring: t('elder.ringing'),
    live: turn || call.first_message,
    consent: call.first_message,
    news: call.kind === 'news' ? `${call.first_message} ${news}` : news,
    // The line around it ends the sentence itself.
    confirm: lines.read_back.replace('{message}', () => lines.sample_reply.replace(/[.।]+$/, '')),
    done: last,
  }[step]

  useEffect(() => {
    if (step !== 'ring' && !web) speak(screen, call.lang, { rate: 0.9 })
  }, [step, screen, call.lang, web])

  const show = (next: Step) => {
    if (next === 'news') heard.current = true
    setStep(next)
  }
  /** The agent ended the call, or the member did. Said once, and the transcript goes once. */
  const hangUp = () => {
    if (ending.current) return
    ending.current = true
    setBusy(true)
    void session.current?.stop().catch(() => {})
    api('POST', `/elder-calls/${call.call_id}/finish`, { transcript: turns.current.slice(-300) }).then(
      () => {
        setLast(lines.bye)
        setStep('done')
        setBusy(false)
      },
      (problem: ApiError) => {
        ending.current = false
        toast(t(problem.messageKey))
        setBusy(false)
      },
    )
  }

  const answer = () => {
    started.current = Date.now()
    if (!web) return show(call.kind)
    setStep('live')
    setBusy(true)
    const hear = (said: Turn) => {
      turns.current.push({ role: said.role, text: said.text.slice(0, 2000) })
      setTurn(said.text)
    }
    start(call, hear, hangUp).then(
      (opened) => {
        session.current = opened
        setBusy(false)
        // The screen was closed while the call was opening.
        if (!dialog.current?.isConnected || ending.current) void opened.stop().catch(() => {})
      },
      () => {
        toast(t('errors.unavailable'))
        onClose()
      },
    )
  }

  /** Hanging up and every ending come here: what was said, then the last line. */
  const end = (said: Said, closing: string) => {
    setBusy(true)
    api('POST', `/elder-calls/${call.call_id}/finish`, {
      connected: true,
      // A news call goes only to someone who has said yes already.
      consent_given: call.kind === 'news' || heard.current,
      heard_news: heard.current,
      message: said.message ?? '',
      message_confirmed: !!said.message,
      wants_call: said.wants_call ?? false,
      stop: said.stop ?? false,
      duration_s: Math.min(3600, Math.round((Date.now() - started.current) / 1000)),
      message_lang: call.sample_lang,
      ...(said.consent_given === false && { consent_given: false }),
    }).then(
      () => {
        setLast(closing)
        setStep('done')
        setBusy(false)
      },
      (problem: ApiError) => {
        toast(t(problem.messageKey))
        setBusy(false)
      },
    )
  }

  /** Closing the screen during a call hangs it up. */
  const close = () => {
    if (step === 'ring' || step === 'done') return onClose()
    if (step === 'live') return hangUp()
    end({}, lines.bye)
  }

  const button = (id: string, label: string, onClick: () => void, variant: 'primary' | 'ghost' = 'primary') => (
    <Button variant={variant} data-testid={id} disabled={busy} onClick={onClick}>{t(label)}</Button>
  )
  /** The prototype's round call button with its word under it. */
  const round = (id: string, label: string, onClick: () => void, colour: string, icon: ReactNode) => (
    <div>
      <button type="button" className="cb elder-round" style={{ background: colour }} data-testid={id}
        aria-label={t(label)} disabled={busy} onClick={onClick}>
        {icon}
      </button>
      <p className="cl" aria-hidden="true">{t(label)}</p>
    </div>
  )

  return (
    <dialog ref={dialog} className="layer dark elder-call" aria-label={t('elder.play')}
      onCancel={(event) => { event.preventDefault(); close() }}>
      <SignedInBar />
      <div className="elder-scroll">
        <div className="z">
          <div className="elder-who">
            <Av name={name} size={step === 'ring' ? 120 : 76} />
            <h1>{name}</h1>
          </div>
          <p className="sm ct" data-testid="elder.simulated">{t(web ? 'elder.here' : 'elder.simulated')}</p>
          <p className={`elder-screen ${step === 'ring' ? 'dot' : ''}`} data-testid="elder.screen"
            lang={step === 'ring' ? undefined : call.lang} aria-live="polite">{screen}</p>
          <div className="st">
            {step === 'consent' && (
              <>
                {button('elder.consent-yes', 'elder.yes', () => show('news'))}
                {button('elder.consent-no', 'elder.no', () => end({ consent_given: false }, lines.consent_no), 'ghost')}
              </>
            )}
            {step === 'news' && (
              <>
                {button('elder.reply', 'elder.reply', () => show('confirm'))}
                {button('elder.call-me', 'elder.call_me', () => end({ wants_call: true }, lines.bye))}
              </>
            )}
            {step === 'confirm' && (
              <>
                {button('elder.send-yes', 'elder.send', () => end({ message: lines.sample_reply }, `${lines.sent} ${lines.bye}`))}
                {button('elder.send-no', 'elder.dont', () => end({}, lines.bye), 'ghost')}
              </>
            )}
            {(step === 'consent' || step === 'news') && (
              <>
                {button('elder.again', 'elder.again', () => speak(screen, call.lang, { rate: 0.9 }), 'ghost')}
                {button('elder.stop', 'elder.stop_calls', () => end({ stop: true }, lines.bye), 'ghost')}
              </>
            )}
            {step === 'done' && button('elder.back', 'elder.back', onClose)}
          </div>
        </div>
      </div>
      {step !== 'done' && (
        <div className="elder-keys">
          {step === 'ring' ? (
            <>
              {round('elder.not-now', 'elder.not_now', onClose, '#c93c2b', <I.end />)}
              {round('elder.answer', 'elder.answer', answer, 'var(--go)', <I.call />)}
            </>
          ) : (
            round('elder.hangup', 'elder.hangup', () => (step === 'live' ? hangUp() : end({}, lines.bye)), '#c93c2b', <I.end />)
          )}
        </div>
      )}
    </dialog>
  )
}
