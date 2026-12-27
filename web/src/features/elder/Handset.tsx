/**
 * The call inside the app (R21): the grandparent's keypad phone, drawn on this
 * screen and always labelled.
 * `fake` mode reads fixed lines and offers a sample reply; `web` mode talks to the agent.
 */
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { hush, speak } from '../../ui/speak'
import type { Play } from './types'
import { start, type Session, type Turn } from './web'

type Step = 'ring' | 'live' | 'consent' | 'news' | 'confirm' | 'done'
/** A number key: the digit, its test id, its words and what it does. */
type Option = [digit: string, id: string, label: string, act: () => void]
type Said = { consent_given?: boolean; message?: string; wants_call?: boolean; stop?: boolean }

const KEYS = [
  ['1', ''], ['2', 'abc'], ['3', 'def'],
  ['4', 'ghi'], ['5', 'jkl'], ['6', 'mno'],
  ['7', 'pqrs'], ['8', 'tuv'], ['9', 'wxyz'],
  ['*', ''], ['0', '+'], ['#', ''],
] as const

export function Handset({ call, onClose }: { call: Play; onClose: () => void }) {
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

  /** What the number keys do now. The screen lists them, as a keypad phone's menu does. */
  const again: Option = ['3', 'elder.again', 'elder.again', () => speak(screen, call.lang, { rate: 0.9 })]
  const stop: Option = ['9', 'elder.stop', 'elder.stop_calls', () => end({ stop: true }, lines.bye)]
  const options: Option[] = {
    ring: [],
    live: [],
    consent: [
      ['1', 'elder.consent-yes', 'elder.yes', () => show('news')],
      ['2', 'elder.consent-no', 'elder.no', () => end({ consent_given: false }, lines.consent_no)],
      again,
      stop,
    ] satisfies Option[],
    news: [
      ['1', 'elder.reply', 'elder.reply', () => show('confirm')],
      ['2', 'elder.call-me', 'elder.call_me', () => end({ wants_call: true }, lines.bye)],
      again,
      stop,
    ] satisfies Option[],
    confirm: [
      ['1', 'elder.send-yes', 'elder.send', () => end({ message: lines.sample_reply }, `${lines.sent} ${lines.bye}`)],
      ['2', 'elder.send-no', 'elder.dont', () => end({}, lines.bye)],
    ] satisfies Option[],
    done: [],
  }[step]

  /** A computer's own number keys work too. */
  const press = (key: string) => {
    if (!busy) options.find(([digit]) => digit === key)?.[3]()
  }

  const button = (id: string, label: string, onClick: () => void, variant: 'primary' | 'cta' | 'ghost' = 'primary') => (
    <Button variant={variant} data-testid={id} disabled={busy} onClick={onClick}>{t(label)}</Button>
  )

  return (
    <dialog ref={dialog} className="elder-full" aria-label={t('elder.play')}
      onKeyDown={(event) => { if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) press(event.key) }}
      onCancel={(event) => { event.preventDefault(); close() }}>
      <div className="elder-phone">
        <span className="elder-earpiece" aria-hidden="true" />
        <p className="elder-label" data-testid="elder.simulated">{t(web ? 'elder.here' : 'elder.simulated')}</p>
        <div className="elder-display">
          <p className="elder-screen" data-testid="elder.screen" lang={step === 'ring' ? undefined : call.lang}
            aria-live="polite" tabIndex={0}>{screen}</p>
          {options.length > 0 && (
            <div className="elder-menu">
              {options.map(([digit, id, label, act]) => (
                <button key={id} type="button" data-testid={id} disabled={busy} onClick={act}>
                  <b>{digit}</b> <span>{t(label)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="elder-calls">
          {step === 'ring' && (
            <>
              {button('elder.answer', 'elder.answer', answer)}
              {button('elder.not-now', 'elder.not_now', onClose, 'cta')}
            </>
          )}
          {step !== 'ring' && step !== 'done' &&
            button('elder.hangup', 'elder.hangup', () => (step === 'live' ? hangUp() : end({}, lines.bye)), 'cta')}
          {step === 'done' && button('elder.back', 'elder.back', onClose, 'ghost')}
        </div>
        <div className="elder-keys" dir="ltr">
          {KEYS.map(([key, letters]) => {
            const option = options.find(([digit]) => digit === key)
            return (
              <button key={key} type="button" data-testid={`elder.key-${key}`} disabled={busy || !option}
                aria-label={option ? `${key}, ${t(option[2])}` : key} onClick={() => press(key)}>
                <b>{key}</b>{letters && <span>{letters}</span>}
              </button>
            )
          })}
        </div>
      </div>
    </dialog>
  )
}
