/** The end of You: how it works, privacy, blocked people, signing out, and deleting the account. */
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, type Person } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Li } from '../../ui/screen'

export function Settings() {
  const t = useT()
  const navigate = useNavigate()
  const { data: blocked, reload } = useLoad<Person[]>('/blocks')
  const [deleting, setDeleting] = useState(false)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const unblock = (person: Person) =>
    api('DELETE', `/blocks/${person.id}`).then(reload, (problem: ApiError) => toast(t(problem.messageKey)))

  const close = () => {
    setDeleting(false)
    setPin('')
    setError('')
  }
  const remove = (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    api('DELETE', '/me', { pin }).then(
      () => navigate('/', { replace: true }),
      (problem: ApiError) => {
        setError(problem.messageKey)
        setBusy(false)
      },
    )
  }

  return (
    <>
      <div className="list" style={{ marginTop: 32 }}>
        <Li icon={<I.info />} title={t('you.how')} to="/help" testid="you.help" />
        <Li icon={<I.shield />} title={t('account.privacy')} to="/privacy" testid="account.privacy" />
      </div>
      {!!blocked?.length && (
        <section>
          <div className="sec"><h2>{t('account.blocked')}</h2></div>
          <div className="list">
            {blocked.map((person) => (
              <div key={person.id} className="li">
                <b className="g">{person.name}</b>
                <button type="button" className="chip" data-testid="account.unblock" onClick={() => void unblock(person)}>{t('account.unblock', { name: person.name })}</button>
              </div>
            ))}
          </div>
        </section>
      )}
      <Button variant="ghost" style={{ marginTop: 32 }} data-testid="core.signout" onClick={() => void api('POST', '/auth/signout')}>
        {t('core.signout')}
      </Button>
      <Button variant="quiet" className="leave" data-testid="account.delete" style={{ marginTop: 24 }} onClick={() => setDeleting(true)}>
        {t('account.delete')}
      </Button>
      {deleting && (
        <Sheet title={t('account.delete')} onClose={close}
          foot={
            <Button type="submit" form="delete-account" variant="danger" data-testid="account.confirm" disabled={busy}>
              {t('account.delete')}
            </Button>
          }>
          <form id="delete-account" className="stack" onSubmit={remove} noValidate>
            <p className="lead">{t('account.delete_ask')}</p>
            <label>
              {t('core.pin')}
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={6}
                value={pin}
                data-testid="account.pin"
                aria-describedby={error ? 'delete-error' : undefined}
                onChange={(event) => setPin(event.target.value)}
              />
            </label>
            {error && <p id="delete-error" role="alert" className="error">{t(error)}</p>}
          </form>
        </Sheet>
      )}
    </>
  )
}
