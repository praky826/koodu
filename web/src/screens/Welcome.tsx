/**
 * The signed-out screen, and its account form: create an account or sign in (R3).
 * No email or phone.
 */
import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../api'
import { Slot } from '../features'
import { chosenLang, getLang, useT } from '../i18n'
import { Button } from '../ui'
import { Mark } from '../ui/icons'
import { PlantStage } from '../ui/plant/stage'
import { Hd, Scr } from '../ui/screen'
import { JoinSheet } from './Home'
import './entry.css'

/** The `welcome` slot (Try the demo), on every signed-out screen. */
export function WelcomeSlot() {
  return (
    <div className="entry-slot">
      <Slot name="welcome" />
    </div>
  )
}

/** `token`: signing up from this invite link also says yes to it. */
export function AccountForm({ token, start = 'signup' }: { token?: string; start?: 'signup' | 'signin' }) {
  const t = useT()
  const [mode, setMode] = useState(start)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const handle = String(form.get('handle'))
    const pin = String(form.get('pin'))
    setBusy(true)
    setError('')
    sessionStorage.removeItem('koodu_join') // only this sign-up can say yes
    try {
      if (mode === 'signin') await api('POST', '/auth/signin', { handle, pin })
      else {
        if (token) sessionStorage.setItem('koodu_join', token)
        await api('POST', '/auth/signup', {
          handle,
          pin,
          lang: getLang(),
          voice_lang: getLang(),
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
          adult: form.get('adult') === 'on',
          invite: token,
        })
      }
    } catch (problem) {
      setError((problem as ApiError).messageKey)
      setBusy(false)
    }
  }

  return (
    <div className="st entry-account">
      <form onSubmit={submit} className="st">
        <label>
          {t('core.handle')}
          <input type="text" name="handle" autoComplete="username" autoCapitalize="none" required maxLength={20}
            aria-describedby="handle-hint" />
        </label>
        {mode === 'signup' && <p id="handle-hint">{t('core.handle_hint')}</p>}
        <label>
          {t('core.pin')}
          <input name="pin" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
        </label>
        {mode === 'signup' && (
          <label className="entry-tick">
            <input type="checkbox" name="adult" required />
            <span>{t('core.adult')}</span>
          </label>
        )}
        {error && <p role="alert" className="entry-error">{t(error)}</p>}
        <Button type="submit" disabled={busy}>
          {t(mode === 'signup' ? 'core.signup' : 'core.signin')}
        </Button>
      </form>
      <Button variant="quiet" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError('') }}>
        {t(mode === 'signup' ? 'core.signin' : 'core.signup')}
      </Button>
    </div>
  )
}

/** Signed out: what Koodu is, and the three ways in. `/?account=create` is the account step. */
export function Welcome() {
  const t = useT()
  const navigate = useNavigate()
  const account = useSearchParams()[0].get('account')
  const [joining, setJoining] = useState(false)
  // The language comes first, once, so that the account form can be read.
  const next = (kind: 'create' | 'signin') => {
    const to = `/?account=${kind}`
    if (chosenLang()) navigate(to)
    else navigate('/language', { state: { from: to } })
  }

  if (account)
    return (
      <>
        <Hd title="" back={() => navigate('/', { replace: true })} />
        <Scr pad="0 20px 40px">
          <h1 style={{ marginBottom: 18 }}>{t(account === 'signin' ? 'courtyard.account_old' : 'courtyard.account_new')}</h1>
          <AccountForm start={account === 'signin' ? 'signin' : 'signup'} />
        </Scr>
      </>
    )
  return (
    <>
      <PlantStage pose={{ h: 520, y: 286, s: 184, m: 'dawn' }} group={null} />
      <div className="abs entry-welcome">
        <div className="rw" style={{ gap: 10 }}>
          <Mark size={40} />
          <b style={{ fontSize: 24 }}>{t('core.app')}</b>
        </div>
        <h1>{t('courtyard.welcome')}</h1>
        <p>{t('courtyard.welcome_sub')}</p>
        <div className="st" style={{ marginTop: 18 }}>
          <Button data-testid="welcome.create" onClick={() => next('create')}>{t('courtyard.create')}</Button>
          <Button variant="ghost" data-testid="welcome.join" onClick={() => setJoining(true)}>{t('courtyard.join')}</Button>
          <WelcomeSlot />
          <Button variant="quiet" data-testid="welcome.signin" onClick={() => next('signin')}>{t('courtyard.have')}</Button>
        </div>
      </div>
      {joining && <JoinSheet onClose={() => setJoining(false)} />}
    </>
  )
}
