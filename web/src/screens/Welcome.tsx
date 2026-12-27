/**
 * The signed-out screen, and its account form: create an account or sign in (R3).
 * No email or phone.
 */
import { useRef, useState, type FormEvent } from 'react'
import { api, ApiError } from '../api'
import { Slot } from '../features'
import { getLang, useT } from '../i18n'
import { Button } from '../ui'
import { Mark } from '../ui/icons'
import { PlantStage } from '../ui/plant/stage'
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
export function AccountForm({ token }: { token?: string }) {
  const t = useT()
  const [mode, setMode] = useState<'signup' | 'signin'>('signup')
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

export function Welcome() {
  const t = useT()
  const scroll = useRef<HTMLDivElement>(null)
  return (
    <>
      <PlantStage pose={{ h: 300, y: 214, s: 140 }} group={null} scroll={scroll} />
      <div ref={scroll} className="scr">
        <div style={{ height: 'calc(var(--ky) * 300px)' }} />
        <div className="z st" style={{ padding: '0 20px 24px' }}>
          <div className="rw" style={{ justifyContent: 'center' }}>
            <Mark size={48} a="#1d5a3b" b="#1d5a3b" />
            <h1>{t('core.app')}</h1>
          </div>
          <AccountForm />
          <WelcomeSlot />
        </div>
      </div>
    </>
  )
}
