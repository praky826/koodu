/**
 * The call inside the app (R21): a basic phone on this screen, always labelled.
 * `fake` mode reads fixed lines and offers a sample reply.
 */
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import type { Play } from './types'

type Step = 'ring' | 'consent' | 'news' | 'confirm' | 'done'
type Said = { consent_given?: boolean; message?: string; wants_call?: boolean; stop?: boolean }

/** The browser's own voice, when it has one. */
function speak(text: string, lang: string) {
  const synth = window.speechSynthesis
  if (!synth) return
  synth.cancel()
  const line = new SpeechSynthesisUtterance(text)
  line.lang = lang === 'od' ? 'or-IN' : `${lang}-IN`
  line.rate = 0.9
  synth.speak(line)
}

export function Handset({ call, onClose }: { call: Play; onClose: () => void }) {
  const t = useT()
  const [step, setStep] = useState<Step>('ring')
  const [last, setLast] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const started = useRef(0)
  const heard = useRef(false)
  const { lines } = call

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
    return () => window.speechSynthesis?.cancel()
  }, [])

  const news = [call.news, lines.ask_message].filter(Boolean).join(' ')
  const screen = {
    ring: t('elder.ringing'),
    consent: call.first_message,
    news: call.kind === 'news' ? `${call.first_message} ${news}` : news,
    confirm: lines.read_back.replace('{message}', () => lines.sample_reply),
    done: last,
  }[step]

  useEffect(() => {
    if (step !== 'ring') speak(screen, call.lang)
  }, [step, screen, call.lang])

  const show = (next: Step) => {
    if (next === 'news') heard.current = true
    setStep(next)
  }
  const answer = () => {
    started.current = Date.now()
    show(call.kind)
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
    end({}, lines.bye)
  }

  const button = (id: string, label: string, onClick: () => void, variant: 'primary' | 'cta' | 'ghost' = 'primary') => (
    <Button variant={variant} data-testid={id} disabled={busy} onClick={onClick}>{t(label)}</Button>
  )

  return (
    <dialog ref={dialog} className="elder-full" aria-label={t('elder.play')}
      onCancel={(event) => { event.preventDefault(); close() }}>
      <div className="elder-phone">
        <p className="elder-label" data-testid="elder.simulated">{t('elder.simulated')}</p>
        <p className="elder-screen" data-testid="elder.screen" lang={step === 'ring' ? undefined : call.lang}
          aria-live="polite">{screen}</p>
        {step === 'ring' && (
          <>
            {button('elder.answer', 'elder.answer', answer)}
            {button('elder.not-now', 'elder.not_now', onClose, 'ghost')}
          </>
        )}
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
            {button('elder.again', 'elder.again', () => speak(screen, call.lang), 'ghost')}
            {button('elder.stop', 'elder.stop_calls', () => end({ stop: true }, lines.bye), 'ghost')}
          </>
        )}
        {step !== 'ring' && step !== 'done' && button('elder.hangup', 'elder.hangup', () => end({}, lines.bye), 'cta')}
        {step === 'done' && button('elder.back', 'elder.back', onClose)}
      </div>
    </dialog>
  )
}
