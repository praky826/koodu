/**
 * `models` mode: the call held by Koodu itself (server/.../elder/talk.py). This screen only
 * plays each line and records the answer. On a laptop linked to a phone, the sound goes
 * to and from the call through whatever speaker and microphone the browser is given.
 */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { hush, speak } from '../../ui/speak'
import { Keypad } from './Keypad'
import { listen, type Listening } from './listen'
import type { Play } from './types'

type Step = 'ring' | 'thinking' | 'speaking' | 'listening' | 'stuck' | 'done'
/** `under`: the line in the language of whoever holds the phone, when only the server knows it. */
type Line = { say: string; audio: string | null; listen: boolean; under?: string }

export function ModelsCall({ call, name, onClose }: { call: Play; name: string; onClose: () => void }) {
  const t = useT()
  const [step, setStep] = useState<Step>('ring')
  const [text, setText] = useState('')
  const [below, setBelow] = useState<string>()
  const [typing, setTyping] = useState('')
  const [writing, setWriting] = useState(false)
  const typed = useRef('')
  const sound = useRef<HTMLAudioElement>(undefined)
  const ear = useRef<Listening>(undefined)
  const over = useRef(false)

  const quiet = () => {
    over.current = true
    hush()
    sound.current?.pause()
    ear.current?.cancel()
  }
  useEffect(() => {
    over.current = false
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
    setBelow(line.under)
    setStep('speaking')
    await say(line)
    if (over.current) return
    if (!line.listen) return setStep('done')
    await hear()
  }

  const hear = async () => {
    setStep('listening')
    try {
      ear.current = await listen()
      if (over.current) return ear.current.cancel()
      const clip = await ear.current.done
      if (over.current) return
      const form = new FormData()
      if (typed.current) form.set('text', typed.current)
      else if (clip) form.set('audio', clip, 'answer.wav')
      typed.current = ''
      await turn(form)
    } catch {
      if (over.current) return
      toast(t('errors.unavailable'))
      setStep('stuck')
    }
  }

  const answer = () => {
    const form = new FormData()
    form.set('start', 'true')
    void turn(form)
  }

  /** Their words typed for them: without a microphone, or when it does not hear them. */
  const type = (event: FormEvent) => {
    event.preventDefault()
    const words = typing.trim()
    if (!words) return
    setTyping('')
    if (step === 'listening' && ear.current) {
      typed.current = words
      return ear.current.cancel()
    }
    const form = new FormData()
    form.set('text', words)
    void turn(form)
  }

  const hangUp = () => {
    quiet()
    if (step === 'ring' || step === 'done') return onClose()
    api('POST', `/elder-calls/${call.call_id}/finish`, {}).then(onClose, onClose)
  }

  // The server says whole lines; those it can know beforehand have their translation here.
  const under = () => {
    const theirs = call.subtitles
    if (!theirs || step === 'ring') return undefined
    if (below) return below
    let words = text
    const swap = (from: string, to: string) => from && (words = words.replace(from, () => to))
    swap(call.first_message, theirs.first_message)
    swap(call.news, theirs.news)
    swap(call.starter ?? '', theirs.starter ?? '')
    for (const key of Object.keys(call.lines) as (keyof Play['lines'])[]) {
      // Around their own words, which stay as they said them.
      const there = theirs.lines[key].split('{message}')
      call.lines[key].split('{message}').forEach((part, n) => swap(part.trim(), (there[n] ?? '').trim()))
    }
    return words === text ? undefined : words
  }

  return (
    <Keypad
      name={name}
      label={t('elder.here')}
      text={step === 'ring' ? t('elder.ringing') : text}
      lang={step === 'ring' ? undefined : call.lang}
      subtitle={under()}
      ringing={step === 'ring'}
      onAnswer={step === 'ring' ? answer : undefined}
      onHangUp={step === 'done' ? undefined : { id: 'elder.hangup', label: step === 'ring' ? 'elder.not_now' : 'elder.hangup', act: hangUp }}
      onClose={hangUp}
    >
      <p className={`elder-state ${step}`} data-testid="elder.state">
        {step === 'listening' && t('elder.listening')}
        {step === 'speaking' && t('elder.speaking')}
        {step === 'thinking' && t('elder.thinking')}
      </p>
      {step === 'listening' && (
        <Button data-testid="elder.finished" onClick={() => ear.current?.finish()}>{t('elder.finished')}</Button>
      )}
      {step === 'stuck' && (
        <Button data-testid="elder.listen-again" onClick={() => void (text ? hear() : answer())}>{t('elder.listen_again')}</Button>
      )}
      {(step === 'listening' || (step === 'stuck' && text)) && !writing && (
        <Button variant="quiet" data-testid="elder.type-open" onClick={() => setWriting(true)}><I.pen />{t('elder.type')}</Button>
      )}
      {(step === 'listening' || (step === 'stuck' && text)) && writing && (
        <form className="elder-type" onSubmit={type}>
          <input autoFocus value={typing} maxLength={500} data-testid="elder.type" aria-label={t('elder.type')} placeholder={t('elder.type')} onChange={(event) => setTyping(event.target.value)} />
          <button type="submit" className="rd" aria-label={t('elder.type_send')} disabled={!typing.trim()}><I.go /></button>
        </form>
      )}
      {step === 'done' && <Button data-testid="elder.back" onClick={onClose}>{t('elder.back')}</Button>}
    </Keypad>
  )
}
