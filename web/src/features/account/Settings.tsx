/** Blocked people, the privacy page and deleting the account. */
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
    <div style={{ marginTop: 20 }}>
      {!!blocked?.length && (
        <section className="st" style={{ marginBottom: 14 }}>
          <b style={{ display: 'block' }}>{t('account.blocked')}</b>
          {blocked.map((person) => (
            <Button key={person.id} variant="ghost" data-testid="account.unblock" onClick={() => void unblock(person)}>
              {t('account.unblock', { name: person.name })}
            </Button>
          ))}
        </section>
      )}
      <Li icon={<I.shield />} title={t('account.privacy')} to="/privacy" testid="account.privacy" />
      <Button variant="danger" data-testid="account.delete" style={{ marginTop: 12 }} onClick={() => setDeleting(true)}>
        {t('account.delete')}
      </Button>
      {deleting && (
        <Sheet title={t('account.delete')} onClose={close}>
          <form className="st" onSubmit={remove} noValidate>
            <p>{t('account.delete_ask')}</p>
            <label className="account-field">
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
            {error && <p role="alert" className="account-error">{t(error)}</p>}
            <Button type="submit" variant="danger" data-testid="account.confirm" disabled={busy}>
              {t('account.delete')}
            </Button>
          </form>
        </Sheet>
      )}
    </div>
  )
}
