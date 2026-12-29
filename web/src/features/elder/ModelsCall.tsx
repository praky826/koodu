/**
 * `models` mode: the call held by Koodu itself (server/.../elder/talk.py). This screen only
 * plays each line and records the answer. On a laptop linked to a phone, the sound goes
 * to and from the call through whatever speaker and microphone the browser is given.
 */
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av } from '../../ui/screen'
import { hush, speak } from '../../ui/speak'
import { listen, type Listening } from './listen'
import { Meaning } from './Meaning'
import type { Play } from './types'

type Step = 'ring' | 'thinking' | 'speaking' | 'listening' | 'stuck' | 'done'
/** `answers`: only in a demo, for someone who does not speak the language or has no microphone. */
type Answer = { text: string; means: string }
type Line = { say: string; audio: string | null; listen: boolean; answers?: Answer[] }

export function ModelsCall({ call, name, onClose }: { call: Play; name: string; onClose: () => void }) {
  const t = useT()
  const [step, setStep] = useState<Step>('ring')
  const [text, setText] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const sound = useRef<HTMLAudioElement>(undefined)
  const ear = useRef<Listening>(undefined)
  const over = useRef(false)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [reply, setReply] = useState<Answer>()
  // Counts the turns, so that a microphone opened in an earlier one is not listened to.
  const turns = useRef(0)

  const quiet = () => {
    over.current = true
    hush()
    sound.current?.pause()
    ear.current?.cancel()
  }
  useEffect(() => {
    over.current = false
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
    return quiet
  }, [])

  const say = (line: Line) =>
    new Promise<void>((done) => {
      if (!line.audio) {
        if (!window.speechSynthesis) return done()
        return speak(line.say, call.lang, { rate: 0.9, done })
      }
      const player = new Audio(`data:audio/wav;base64,${line.audio}`)
      sound.current = player
      player.onended = player.onerror = () => done()
      player.play().catch(() => done())
    })

  /** Send what was heard (or that the call starts), say the next line, then listen. */
  const turn = async (form: FormData) => {
    turns.current++
    setStep('thinking')
    let line: Line
    try {
      line = await api<Line>('POST', `/elder-calls/${call.call_id}/turn`, form)
    } catch (problem) {
      if (over.current) return
      toast(t((problem as ApiError).messageKey))
      return setStep('stuck')
    }
    if (over.current) return
    setText(line.say)
    setAnswers(line.answers ?? [])
    setStep('speaking')
    await say(line)
    if (over.current) return
    if (!line.listen) return setStep('done')
    await hear(line.answers ?? [])
  }

  const hear = async (ready = answers) => {
    setStep('listening')
    const mine = turns.current
    try {
      const opened = await listen()
      if (over.current || mine !== turns.current) return opened.cancel()
      ear.current = opened
      const clip = await opened.done
      if (over.current || mine !== turns.current) return
      const form = new FormData()
      if (clip) form.set('audio', clip, 'answer.wav')
      await turn(form)
    } catch {
      if (over.current || mine !== turns.current) return
      if (!ready.length) toast(t('errors.unavailable'))
      setStep('stuck')
    }
  }

  /** A ready answer, tapped instead of spoken. */
  const tap = (ready: Answer) => {
    const form = new FormData()
    form.set('said', ready.text)
    setReply(ready)
    void turn(form)
    ear.current?.cancel()
  }

  const answer = () => {
    const form = new FormData()
    form.set('start', 'true')
    void turn(form)
  }

  const hangUp = () => {
    quiet()
    if (step === 'ring' || step === 'done') return onClose()
    api('POST', `/elder-calls/${call.call_id}/finish`, {}).then(onClose, onClose)
  }

  return (
    <dialog ref={dialog} className="layer dark elder-call" aria-label={t('elder.play')}
      onCancel={(event) => { event.preventDefault(); hangUp() }}>
      <div className="elder-scroll">
        <div className="z">
          <div className="elder-who">
            <Av name={name} size={step === 'ring' ? 120 : 76} />
            <h1>{name}</h1>
          </div>
          <p className="sm ct" data-testid="elder.simulated">{t('elder.here')}</p>
          <p className={`elder-screen ${step === 'ring' ? 'dot' : ''}`} data-testid="elder.screen"
            lang={step === 'ring' ? undefined : call.lang} aria-live="polite">
            {step === 'ring' ? t('elder.ringing') : text}
          </p>
          {step !== 'ring' && <Meaning call={call} said={text} reply={reply} />}
          <p className="sm ct" data-testid="elder.state">
            {step === 'listening' && t('elder.listening')}
            {step === 'speaking' && t('elder.speaking')}
            {step === 'thinking' && t('elder.thinking')}
          </p>
          <div className="st">
            {(step === 'listening' || step === 'stuck') && answers.map((ready) => (
              <Button key={ready.text} variant="ghost" className="elder-ready" data-testid="elder.ready" onClick={() => tap(ready)}>
                <span lang={call.lang}>{ready.text}</span>
                <span className="sm">{ready.means}</span>
              </Button>
            ))}
            {step === 'listening' && (
              <Button data-testid="elder.finished" onClick={() => ear.current?.finish()}>{t('elder.finished')}</Button>
            )}
            {step === 'stuck' && (
              <Button data-testid="elder.listen-again" onClick={() => void (text ? hear() : answer())}>
                {t('elder.listen_again')}
              </Button>
            )}
            {step === 'done' && <Button data-testid="elder.back" onClick={onClose}>{t('elder.back')}</Button>}
          </div>
        </div>
      </div>
      {step !== 'done' && (
        <div className="elder-keys">
          {step === 'ring' && (
            <div>
              <button type="button" className="cb elder-round" style={{ background: 'var(--go)' }}
                data-testid="elder.answer" aria-label={t('elder.answer')} onClick={answer}>
                <I.call />
              </button>
              <p className="cl" aria-hidden="true">{t('elder.answer')}</p>
            </div>
          )}
          <div>
            <button type="button" className="cb elder-round" style={{ background: '#c93c2b' }}
              data-testid="elder.hangup" aria-label={t('elder.hangup')} onClick={hangUp}>
              <I.end />
            </button>
            <p className="cl" aria-hidden="true">{t('elder.hangup')}</p>
          </div>
        </div>
      )}
    </dialog>
  )
}
