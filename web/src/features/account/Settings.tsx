/** Blocked people, the privacy page and deleting the account. */
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError, type Person } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet, toast } from '../../ui'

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
    <div className="stack">
      {!!blocked?.length && (
        <>
          <h2>{t('account.blocked')}</h2>
          {blocked.map((person) => (
            <Button key={person.id} variant="ghost" data-testid="account.unblock" onClick={() => void unblock(person)}>
              {t('account.unblock', { name: person.name })}
            </Button>
          ))}
        </>
      )}
      <Link to="/privacy" className="btn btn-ghost account-link" data-testid="account.privacy">
        {t('account.privacy')}
      </Link>
      <Button variant="ghost" className="account-danger" data-testid="account.delete" onClick={() => setDeleting(true)}>
        {t('account.delete')}
      </Button>
      {deleting && (
        <Sheet title={t('account.delete')} onClose={close}>
          <form className="stack" onSubmit={remove} noValidate>
            <p>{t('account.delete_ask')}</p>
            <label>
              {t('core.pin')}
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={6}
                value={pin}
                data-testid="account.pin"
                onChange={(event) => setPin(event.target.value)}
              />
            </label>
            {error && <p role="alert" className="error">{t(error)}</p>}
            <button type="submit" className="btn btn-cta" data-testid="account.confirm" disabled={busy}>
              {t('account.delete')}
            </button>
          </form>
        </Sheet>
      )}
    </div>
  )
}
