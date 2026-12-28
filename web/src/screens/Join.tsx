/**
 * /join/:token, signed out and signed in: the invite over the plant. Signed out, Join leads
 * to the language (if none is chosen) and then the account step, `?account`.
 */
import { useCallback, useEffect, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type Group } from '../api'
import { useAuth } from '../auth'
import { chosenLang, useT } from '../i18n'
import { Button } from '../ui'
import { known, type Species } from '../ui/plant/species'
import { PlantStage } from '../ui/plant/stage'
import { Foot, Hd, Scr } from '../ui/screen'
import { AccountForm, WelcomeSlot } from './Welcome'
import './entry.css'

type Invite = { group_name: string; inviter_name: string; type?: Group['type']; species: Species; day: number; stage: number; count: number; initials: string[] }

export function Join() {
  const t = useT()
  const navigate = useNavigate()
  const { token = '' } = useParams()
  const { me } = useAuth()
  const meId = me?.id
  const setupDone = me?.setup_done
  const accountStep = !me && new URLSearchParams(useLocation().search).has('account')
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
        // Before setup is finished, setup still has the "yes" and takes them on.
        if (!setupDone) return
        answered()
        if (sessionStorage.getItem('koodu_next')?.split('?')[0] === `/join/${token}`)
          sessionStorage.removeItem('koodu_next')
        navigate(`/g/${group.id}`, { replace: true })
      },
      (problem: ApiError) => {
        if (problem.status >= 400 && problem.status < 500) answered() // refused for good
        setError(problem.messageKey)
      },
    )
  }, [token, navigate, setupDone])

  useEffect(() => {
    // Signing up from this link already said yes to it.
    if (meId && sessionStorage.getItem('koodu_join') === token) {
      void accept()
      return
    }
    api<Invite>('GET', `/invites/${token}`).then(setInvite, (problem: ApiError) => {
      if (!meId) return setError(problem.messageKey)
      // A member can still follow a link that is used up or turned off.
      api<Group>('POST', `/invites/${token}/accept`).then(
        (group) => navigate(`/g/${group.id}`, { replace: true }),
        () => setError(problem.messageKey),
      )
    })
  }, [token, accept, navigate, meId])

  if (accountStep) {
    if (!chosenLang())
      return <Navigate to="/language" state={{ from: `/join/${token}?account` }} replace />
    return (
      <>
        <Hd title="" back={`/join/${token}`} />
        <Scr pad="0 20px 130px">
          <div className="st">
            <h1>{t('ui.account.title')}</h1>
            <AccountForm token={token} />
          </div>
        </Scr>
        <Foot>
          <WelcomeSlot />
        </Foot>
      </>
    )
  }

  const join = () => {
    if (me) return void accept()
    const next = `/join/${token}?account`
    if (chosenLang()) navigate(next)
    else navigate('/language', { state: { from: next } })
  }
  const group = invite?.group_name ?? ''

  return (
    <>
      {invite && <PlantStage plant={{ species: known(invite.species), day: invite.day }} mood="dawn" height="54%" floor={0.84} clear={0.14} />}
      {me && <Hd title="" back="/" clear />}
      <div className="abs entry-join">
        <div className="z st">
          {error ? (
            <p role="alert" style={{ fontSize: 19 }}>{t(error)}</p>
          ) : (
            invite && (
              <>
                <h1>{t('ui.join.title', { name: invite.inviter_name, group })}</h1>
                <div className="rw" style={{ gap: 10 }} data-testid="join.preview">
                  <span className="faces" aria-hidden="true">{invite.initials.map((letter, i) => <span key={i} className="av" style={{ width: 40, height: 40 }}>{letter}</span>)}</span>
                  <span className="mu">{invite.count === 1 ? t('courtyard.inside_one') : t('courtyard.inside', { n: invite.count })}</span>
                </div>
                <p>{t('courtyard.invited', { plant: t(`plant.${known(invite.species)}.name`) })}</p>
              </>
            )
          )}
        </div>
        <div style={{ marginTop: 'auto', paddingTop: 12 }}>
          {!error && invite && (
            <>
              <Button onClick={join}>{t('ui.join.button', { group })}</Button>
              {!me && <p className="ct sm" style={{ marginTop: 10 }}>{t('ui.join.no_phone')}</p>}
            </>
          )}
          {!me && (
            <div style={{ marginTop: 14 }}>
              <WelcomeSlot />
            </div>
          )}
        </div>
      </div>
    </>
  )
}
