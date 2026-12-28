/**
 * /setup: two questions, after sign-up and nowhere else (R2): a name, typed or said, with a
 * photo if they like, and what the person enjoys. Both can be left out.
 */
import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, ApiError, type Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useHealth } from '../../i18n/server'
import { Button, toast } from '../../ui'
import { PhotoButton } from '../../screens/Settings'
import { Foot, Hd, Scr } from '../../ui/screen'
import { Interests } from '../connect/Interests'
import { TapToTalk } from '../../ui/TapToTalk'
import { Learning, ListenIn } from './voice'

export function Setup() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const health = useHealth()
  const [again] = useState(me.setup_done) // finished before this visit
  const [step, setStep] = useState<'name' | 'like'>('name')
  const [name, setName] = useState(me.name)
  const [busy, setBusy] = useState(false)

  // Someone who signed up from an invite link joins that group when these are done (R4).
  useEffect(() => {
    const token = sessionStorage.getItem('koodu_next')?.match(/^\/join\/([\w-]+)/)?.[1]
    if (token) sessionStorage.setItem('koodu_join', token)
  }, [])

  if (again) return <Navigate to="/" replace />

  const save = async (changes: Record<string, string | boolean>) => {
    setBusy(true)
    try {
      if (Object.keys(changes).length) await api('PATCH', '/me', changes)
      return true
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      return false
    } finally {
      setBusy(false)
    }
  }

  const named = async () => {
    const said = name.trim()
    if (await save(said ? { name: said } : {})) setStep('like')
  }

  const finish = async () => {
    if (!(await save({ setup_done: true }))) return
    setBusy(true)
    const token = sessionStorage.getItem('koodu_join')
    let to = '/'
    if (token) {
      try {
        const joined = await api<Group>('POST', `/invites/${token}/accept`)
        to = `/g/${joined.id}` // what they came for
        sessionStorage.removeItem('koodu_join')
        if (sessionStorage.getItem('koodu_next')?.split('?')[0] === `/join/${token}`)
          sessionStorage.removeItem('koodu_next')
      } catch {
        // Both are kept: from Home the join screen tries again, or says what is wrong.
      }
    }
    navigate(to)
  }

  if (step === 'name')
    return (
      <>
        <Hd title={<span data-testid="setup.question">{t('ui.name.title')}</span>} back={() => navigate('/language', { state: { from: '/setup' } })} />
        <Scr pad="0 20px 120px">
          <div className="st">
            <p>{t('ui.name.hint')}</p>
            <input type="text" value={name} maxLength={40} autoComplete="off" data-testid="setup.answer"
              aria-label={t('ui.name.label')} placeholder={t('ui.name.label')}
              onChange={(event) => setName(event.target.value)} />
            <div className="rw"><PhotoButton size={72} /><p className="g sm">{t('you.photo_optional')}</p></div>
            <TapToTalk label={t('ui.name.say')} onText={(text) => {
              // Speech is written down as a sentence: "Lakshmi."
              const heard = text.trim().replace(/[\s.,!?।॥۔…]+$/, '').slice(0, 40)
              setName(heard)
              // While speech is faked, say that this is a sample.
              if (health?.ai === 'fake') toast(t('ui.name.heard', { name: heard }))
            }} />
            <Learning lang={me.lang} />
            <ListenIn me={me} />
          </div>
        </Scr>
        <Foot plain>
          <Button data-testid="setup.send" disabled={busy} onClick={() => void named()}>
            {t('ui.common.continue')}
          </Button>
        </Foot>
      </>
    )

  return <Interests first onBack={() => setStep('name')} onDone={() => void finish()} />
}
