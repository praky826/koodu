/**
 * The call inside the app (R21), on the grandparent's keypad phone, always labelled.
 * `fake` mode reads fixed lines and offers a sample reply; `web` mode talks to the agent.
 */
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { hush, speak } from '../../ui/speak'
import { Keypad, type Option } from './Keypad'
import type { Play } from './types'
import { start, type Session, type Turn } from './web'

type Step = 'ring' | 'live' | 'consent' | 'hello' | 'news' | 'confirm' | 'done'
type Closing = 'consent_no' | 'later' | 'sent' | 'bye'
type Said = { consent_given?: boolean; message?: string; wants_call?: boolean; stop?: boolean }

export function Handset({ call, name, photo, onClose }: { call: Play; name: string; photo?: string; onClose: () => void }) {
  const t = useT()
  const [step, setStep] = useState<Step>('ring')
  /** The closing words: which of the fixed lines. */
  const [last, setLast] = useState<Closing[]>([])
  const [busy, setBusy] = useState(false)
  const open = useRef(true)
  const started = useRef(0)
  const heard = useRef(false)
  const { lines } = call
  const web = call.mode === 'web'
  const [turn, setTurn] = useState('')
  const turns = useRef<Turn[]>([])
  const session = useRef<Session>(undefined)
  const ending = useRef(false)

  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
      hush()
      void session.current?.stop().catch(() => {})
    }
  }, [])

  /** The words of this step, in either language. */
  const words = ({ lines, first_message, news, starter }: Pick<Play, 'lines' | 'first_message' | 'news' | 'starter'>) => {
    const told = [news, starter, lines.ask_message].filter(Boolean).join(' ')
    return {
      ring: '',
      live: turn ? '' : first_message,
      consent: first_message,
      hello: first_message,
      news: told,
      // The line around it ends the sentence itself.
      confirm: lines.read_back.replace('{message}', () => lines.sample_reply.replace(/[.।]+$/, '')),
      done: last.map((key) => lines[key]).join(' '),
    }[step]
  }
  const screen = step === 'ring' ? t('elder.ringing') : words(call) || turn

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
        setLast(['bye'])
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
    if (!web) return show(call.kind === 'news' ? 'hello' : 'consent')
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
        if (!open.current || ending.current) void opened.stop().catch(() => {})
      },
      () => {
        toast(t('errors.unavailable'))
        onClose()
      },
    )
  }

  /** Hanging up and every ending come here: what was said, then the last line. */
  const end = (said: Said, ...closing: Closing[]) => {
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
    end({}, 'bye')
  }

  /** What the number keys do now. The display lists them, as a keypad phone's menu does. */
  const again: Option = ['3', 'elder.again', 'elder.again', () => speak(screen, call.lang, { rate: 0.8 })]
  const stop: Option = ['9', 'elder.stop', 'elder.stop_calls', () => end({ stop: true }, 'consent_no')]
  const menus: Record<Step, Option[]> = {
    ring: [],
    live: [],
    consent: [
      ['1', 'elder.consent-yes', 'elder.yes', () => show('news')],
      ['2', 'elder.consent-no', 'elder.no', () => end({ consent_given: false }, 'consent_no')],
      again,
      stop,
    ],
    hello: [
      ['1', 'elder.hear-news', 'elder.yes', () => show('news')],
      ['2', 'elder.no-news', 'elder.not_now', () => end({}, 'later', 'bye')],
      again,
      stop,
    ],
    news: [
      ['1', 'elder.reply', 'elder.reply', () => show('confirm')],
      // 2 is "no" on every other menu, so it must not ask for anything here.
      ['2', 'elder.nothing', 'elder.nothing', () => end({}, 'bye')],
      again,
      ['4', 'elder.call-me', 'elder.call_me', () => end({ wants_call: true }, 'sent', 'bye')],
      stop,
    ],
    confirm: [
      ['1', 'elder.send-yes', 'elder.send', () => end({ message: lines.sample_reply }, 'sent', 'bye')],
      ['2', 'elder.send-no', 'elder.dont', () => end({}, 'bye')],
    ],
    done: [],
  }

  return (
    <Keypad
      name={name}
      photo={photo}
      label={t(web ? 'elder.here' : 'elder.simulated')}
      text={screen}
      lang={step === 'ring' ? undefined : call.lang}
      subtitle={call.subtitles && step !== 'ring' ? words(call.subtitles) : undefined}
      ringing={step === 'ring'}
      busy={busy}
      options={menus[step]}
      onAnswer={step === 'ring' ? answer : undefined}
      onHangUp={
        step === 'ring'
          ? { id: 'elder.not-now', label: 'elder.not_now', act: onClose }
          : step === 'done'
            ? undefined
            : { id: 'elder.hangup', label: 'elder.hangup', act: () => (step === 'live' ? hangUp() : end({}, 'bye')) }
      }
      onClose={close}
    >
      {step === 'done' && <Button data-testid="elder.back" onClick={onClose}>{t('elder.back')}</Button>}
    </Keypad>
  )
}
