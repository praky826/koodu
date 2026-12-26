/** /join/:token when signed in. */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type Group } from '../api'
import { useT } from '../i18n'
import { Button, Header } from '../ui'

type Invite = { group_name: string; inviter_name: string }

export function Join() {
  const t = useT()
  const navigate = useNavigate()
  const { token = '' } = useParams()
  const [invite, setInvite] = useState<Invite>()
  const [error, setError] = useState('')

  const accept = useCallback(() => {
    // The "yes" is kept until the server has answered it, so a reload or a lost
    // connection does not lose it. Accepting twice is harmless.
    const answered = () => {
      if (sessionStorage.getItem('koodu_join') === token) sessionStorage.removeItem('koodu_join')
    }
    return api<Group>('POST', `/invites/${token}/accept`).then(
      (group) => {
        answered()
        navigate(`/g/${group.id}`, { replace: true })
      },
      (problem: ApiError) => {
        if (problem.status >= 400 && problem.status < 500) answered() // refused for good
        setError(problem.messageKey)
      },
    )
  }, [token, navigate])

  useEffect(() => {
    // Signing up from this link already said yes to it.
    if (sessionStorage.getItem('koodu_join') === token) {
      void accept()
      return
    }
    api<Invite>('GET', `/invites/${token}`).then(setInvite, (problem: ApiError) => {
      // A member can still follow a link that is used up or turned off.
      api<Group>('POST', `/invites/${token}/accept`).then(
        (group) => navigate(`/g/${group.id}`, { replace: true }),
        () => setError(problem.messageKey),
      )
    })
  }, [token, accept, navigate])

  return (
    <>
      <Header title={t('core.join')} back="/" />
      {error ? (
        <p role="alert">{t(error)}</p>
      ) : (
        invite && (
          <>
            <p className="card">
              {t('core.invited', { name: invite.inviter_name, group: invite.group_name })}
            </p>
            <Button onClick={accept}>{t('core.join')}</Button>
          </>
        )
      )}
    </>
  )
}
