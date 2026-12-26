/**
 * /setup: the puppet's three questions, after sign-up and nowhere else (R2). Each can be
 * answered by voice, typing or tapping, or skipped. The third answer is only ever sent.
 */
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useMe } from '../../auth'
import { getLang, useT } from '../../i18n'
import { useHealth, useLanguages } from '../../i18n/server'
import { Button, Header, toast } from '../../ui'
import { HearIt } from '../../ui/HearIt'
import { TapToTalk } from '../../ui/TapToTalk'
import { tag } from './Language'
import { Puppet } from './Puppet'
import { Learning, ListenIn } from './voice'

const QUESTIONS = [
  { field: 'name', key: 'setup.q_name', max: 40 },
  { field: 'hobby', key: 'setup.q_hobby', max: 100 },
  { field: 'talk_to', key: 'setup.q_talk_to', max: 100 },
] as const

export function Setup() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const health = useHealth()
  const languages = useLanguages()
  const [again] = useState(me.setup_done) // finished before this visit
  const [step, setStep] = useState(0)
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [talking, setTalking] = useState(false)

  const question = QUESTIONS[step]
  const words = question ? t(question.key) : t('setup.done')
  const voice = languages?.find((l) => l.code === me.voice_lang)
  // While Sarvam is faked the browser reads the question, if the words are in that voice.
  const readAloud = health?.ai === 'fake' && voice?.set === 'A' && (voice.code === 'en' || voice.code === getLang())

  // Someone who signed up from an invite link goes on to that group after these
  // questions. The join screen takes them in without asking again (R4).
  useEffect(() => {
    const token = sessionStorage.getItem('koodu_next')?.match(/^\/join\/([\w-]+)/)?.[1]
    if (token) sessionStorage.setItem('koodu_join', token)
  }, [])

  useEffect(() => {
    if (again) return
    setTalking(true)
    const timer = setTimeout(() => setTalking(false), Math.max(2000, words.length * 80))
    return () => clearTimeout(timer)
  }, [words, again])

  useEffect(() => {
    if (again || !readAloud || !window.speechSynthesis) return
    const line = new SpeechSynthesisUtterance(words)
    line.lang = `${tag(me.voice_lang)}-IN`
    speechSynthesis.speak(line)
    return () => speechSynthesis.cancel()
  }, [words, readAloud, again, me.voice_lang])

  if (again) return <Navigate to="/" replace />

  /** Save what was said, if anything, and go on. The last step ends setup either way. */
  const next = async (said: string) => {
    const changes: Record<string, string | boolean> = {}
    if (said) changes[question.field] = said.slice(0, question.max)
    if (step === QUESTIONS.length - 1) changes.setup_done = true
    setBusy(true)
    try {
      if (Object.keys(changes).length) await api('PATCH', '/me', changes)
      setAnswer('')
      // Invited: straight on to the group, with no goodbye screen in between (R4).
      if (changes.setup_done && sessionStorage.getItem('koodu_join')) navigate('/')
      else setStep(step + 1)
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
    }
    setBusy(false)
  }

  const send = (event: FormEvent) => {
    event.preventDefault()
    if (answer.trim()) void next(answer.trim())
  }

  const chips =
    step === 1
      ? t('setup.hobbies').split(/[,،]/).map((word) => word.trim())
      : step === 2
        ? [t('core.family'), t('core.friends'), t('core.cousins')]
        : []

  return (
    <div className="stack setup-page">
      <Header title={t('setup.title')} />
      <Puppet talking={talking} label={t('setup.puppet')} />
      <p className="setup-bubble" aria-live="polite" data-testid="setup.question">{words}</p>
      <Learning lang={me.lang} />
      {question ? (
        <>
          <HearIt key={question.key} line={question.key} />
          <ListenIn me={me} />
          {chips.length > 0 && (
            <div className="setup-chips">
              {chips.map((chip) => (
                <button key={chip} type="button" className="setup-chip" disabled={busy} onClick={() => void next(chip)}>
                  {chip}
                </button>
              ))}
            </div>
          )}
          <TapToTalk key={step} onText={(text) => setAnswer(text.slice(0, question.max))} />
          <form className="setup-answer" onSubmit={send}>
            <input value={answer} maxLength={question.max} autoComplete="off" data-testid="setup.answer"
              aria-label={t('setup.answer')} placeholder={t('setup.answer')}
              onChange={(event) => setAnswer(event.target.value)} />
            <button type="submit" className="btn btn-primary" data-testid="setup.send" disabled={busy}>
              {t('setup.send')}
            </button>
          </form>
          <Button variant="ghost" data-testid="setup.skip" disabled={busy} onClick={() => void next('')}>
            {t('setup.skip')}
          </Button>
          {health?.ai === 'fake' && <p className="hint" data-testid="setup.simulated">{t('setup.simulated')}</p>}
        </>
      ) : (
        <Button onClick={() => navigate('/')}>{t('setup.go')}</Button>
      )}
    </div>
  )
}
