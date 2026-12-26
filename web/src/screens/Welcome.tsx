/** The signed-out screen: create an account or sign in (R3). No email or phone. */
import { useEffect, useState, type FormEvent } from 'react'
import { useMatch } from 'react-router-dom'
import { api, ApiError } from '../api'
import { getLang, useT } from '../i18n'
import { Button } from '../ui'

export function Welcome() {
  const t = useT()
  const token = useMatch('/join/:token')?.params.token
  const [mode, setMode] = useState<'signup' | 'signin'>('signup')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState('')

  useEffect(() => {
    if (!token) return
    api<{ group_name: string; inviter_name: string }>('GET', `/invites/${token}`).then(
      (found) => setInvite(t('core.invited', { name: found.inviter_name, group: found.group_name })),
      () => setInvite(t('errors.invite')),
    )
  }, [token, t])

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
    <div className="welcome">
      <h1 className="brand">{t('core.app')}</h1>
      <p className="tagline">{t('core.tagline')}</p>
      {invite && <p className="card">{invite}</p>}
      <form onSubmit={submit} className="stack">
        <label>
          {t('core.handle')}
          <input name="handle" autoComplete="username" autoCapitalize="none" required maxLength={20}
            aria-describedby="handle-hint" />
        </label>
        {mode === 'signup' && <p id="handle-hint" className="hint">{t('core.handle_hint')}</p>}
        <label>
          {t('core.pin')}
          <input name="pin" type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
        </label>
        {mode === 'signup' && (
          <label className="tick">
            <input type="checkbox" name="adult" required />
            <span>{t('core.adult')}</span>
          </label>
        )}
        {error && <p role="alert" className="error">{t(error)}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {t(mode === 'signup' ? 'core.signup' : 'core.signin')}
        </button>
      </form>
      <Button variant="ghost" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setError('') }}>
        {t(mode === 'signup' ? 'core.signin' : 'core.signup')}
      </Button>
    </div>
  )
}
