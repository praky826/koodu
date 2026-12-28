/** /g/:id/invite: a link, sent the way people already talk. Koodu sends nothing itself. */
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type GroupWithMembers } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Mini } from '../../ui/plant/stage'
import { usePlants } from '../plant/store'
import { Foot, Hd, Scr } from '../../ui/screen'

export function Invite() {
  const t = useT()
  const navigate = useNavigate()
  const demo = useMe().is_demo
  const { id = '' } = useParams()
  const fresh = useSearchParams()[0].has('new')
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`)
  const plant = usePlants()?.find((p) => p.group_id === id)
  const [url, setUrl] = useState('')
  useEffect(() => {
    let gone = false
    api<{ url: string }>('POST', `/groups/${id}/invites`).then(
      (made) => gone || setUrl(made.url),
      (problem: ApiError) => gone || toast(t(problem.messageKey)),
    )
    return () => {
      gone = true
    }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <Hd title={t(error.messageKey)} back="/" />
  const words = group ? t('courtyard.invite_words', { group: group.name }) : ''
  const copy = () => navigator.clipboard.writeText(url).then(() => toast(t('ui.people.copied')), () => toast(t('courtyard.copy_self')))
  return (
    <>
      <Hd title={t('courtyard.invite')} back={fresh ? undefined : `/g/${id}/people`} />
      <Scr pad="0 18px 140px">
        {group && (
          <>
            <Mini plant={plant ?? { species: group.species, day: 1 }} w="100%" h={210} />
            <h1 style={{ marginTop: 20 }}>{t('courtyard.invite_title', { group: group.name })}</h1>
            <p style={{ margin: '8px 0 20px' }}>{t('ui.people.anyone', { group: group.name })}</p>
            {/* A demo's link opens nowhere else, so it is not offered for sending. */}
            {demo && (
              <div className="cd st" data-testid="invite.demo">
                <p>{t('courtyard.demo_link')}</p>
                <Button onClick={() => void api('POST', '/auth/signout').then(() => navigate('/?account=create'))}>{t('courtyard.demo_own')}</Button>
              </div>
            )}
            {!demo && <div className="st">
              <Button disabled={!url} data-testid="invite.whatsapp" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${words} ${url}`)}`, '_blank', 'noopener')}>
                <I.chat />{t('courtyard.by_whatsapp')}
              </Button>
              {'share' in navigator && (
                <Button variant="ghost" disabled={!url} onClick={() => void navigator.share({ text: words, url }).catch(() => {})}>
                  <I.send />{t('courtyard.by_share')}
                </Button>
              )}
              <Button variant="ghost" disabled={!url} data-testid="invite.copy" onClick={() => void copy()}><I.link />{t('courtyard.by_copy')}</Button>
            </div>}
            {!demo && url && <input type="text" readOnly value={url} aria-label={t('core.invite')} data-testid="core.invite-url" style={{ marginTop: 14 }} onFocus={(event) => event.target.select()} />}
          </>
        )}
      </Scr>
      <Foot>
        <Button variant={fresh ? 'ghost' : 'quiet'} data-testid="invite.done" onClick={() => navigate(`/g/${id}`, { replace: true })}>{t(fresh ? 'courtyard.to_courtyard' : 'ui.common.done')}</Button>
      </Foot>
    </>
  )
}
