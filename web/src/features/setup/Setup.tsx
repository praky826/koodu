/**
 * /setup: two questions, after sign-up and nowhere else (R2): a name, typed or said,
 * and one thing the person enjoys. Both can be left out.
 */
import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { english } from '../../i18n/merge'
import { useHealth } from '../../i18n/server'
import { Button, toast } from '../../ui'
import { Foot, Hd, Op, Scr } from '../../ui/screen'
import { TapToTalk } from '../../ui/TapToTalk'
import { Learning, ListenIn } from './voice'

const LIKES = ['cooking', 'music', 'sport', 'films', 'gardening', 'computers']

export function Setup() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const health = useHealth()
  const [again] = useState(me.setup_done) // finished before this visit
  const [step, setStep] = useState<'name' | 'like'>('name')
  const [name, setName] = useState(me.name)
  const [like, setLike] = useState(-1)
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
    // The hobby is saved in English, whatever language it was picked in.
    if (!(await save({ setup_done: true, ...(like >= 0 && { hobby: english[`ui.like.${LIKES[like]}`] }) }))) return
    setBusy(true)
    const token = sessionStorage.getItem('koodu_join')
    if (token) {
      try {
        await api('POST', `/invites/${token}/accept`)
        sessionStorage.removeItem('koodu_join')
        if (sessionStorage.getItem('koodu_next')?.split('?')[0] === `/join/${token}`)
          sessionStorage.removeItem('koodu_next')
      } catch {
        // Both are kept: from Home the join screen tries again, or says what is wrong.
      }
    }
    navigate('/')
    const said = name.trim()
    toast(said ? t('ui.like.welcome_name', { name: said }) : t('ui.like.welcome'))
  }

  if (step === 'name')
    return (
      <>
        <Hd title="" back={() => navigate('/language', { state: { from: '/setup' } })} />
        <Scr pad="0 20px 120px">
          <div className="st">
            <p>{t('ui.name.step')}</p>
            <h1 style={{ marginTop: 4 }} data-testid="setup.question">{t('ui.name.title')}</h1>
            <p>{t('ui.name.hint')}</p>
            <input type="text" value={name} maxLength={40} autoComplete="off" data-testid="setup.answer"
              aria-label={t('ui.name.label')} placeholder={t('ui.name.label')}
              onChange={(event) => setName(event.target.value)} />
            <TapToTalk label={t('ui.name.say')} onText={(text) => {
              const heard = text.slice(0, 40)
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

  return (
    <>
      <Hd title="" back={() => setStep('name')} />
      <Scr pad="0 20px 170px">
        <div className="st">
          <p>{t('ui.like.step')}</p>
          <h1 style={{ marginTop: 4 }} data-testid="setup.question">{t('ui.like.title')}</h1>
          <p>{t('ui.like.hint')}</p>
          {LIKES.map((key, index) => (
            <Op key={key} on={like === index} onClick={() => setLike(index)}>
              {t(`ui.like.${key}`)}
            </Op>
          ))}
        </div>
      </Scr>
      <Foot style={{ paddingTop: 12, paddingBottom: 'max(30px, env(safe-area-inset-bottom))' }}>
        <Button data-testid={like < 0 ? 'setup.skip' : 'setup.send'} disabled={busy} onClick={() => void finish()}>
          {t(like < 0 ? 'ui.like.skip' : 'ui.common.continue')}
        </Button>
      </Foot>
    </>
  )
}
