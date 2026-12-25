/**
 * One group. Features fill the `group` slot; the grid has two columns and an item with
 * class "wide" takes both. A tile with class "tile" matches the placeholders.
 */
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers } from '../api'
import { fills, Slot } from '../features'
import { useT } from '../i18n'
import { useLoad } from '../live'
import { Button, Header, Sheet, toast } from '../ui'

const PLACEHOLDERS = [
  ['plant', 'core.plant'],
  ['calls', 'core.call'],
  ['tasks', 'core.tasks'],
  ['photos', 'core.snaps'],
] as const

export function Group() {
  const t = useT()
  const { id = '' } = useParams()
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`, ['plant', 'elder', 'wrapped'])
  const [invite, setInvite] = useState(false)
  const [url, setUrl] = useState('')

  if (error)
    return (
      <>
        <Header title="" back="/" />
        <p role="alert">{t(error.messageKey)}</p>
      </>
    )
  if (!group) return null

  const report = (problem: unknown) => toast(t((problem as ApiError).messageKey))
  const getLink = () =>
    api<{ url: string }>('POST', `/groups/${group.id}/invites`).then((r) => setUrl(r.url), report)
  const revoke = () =>
    api('DELETE', `/groups/${group.id}/invites`).then(() => {
      setUrl('')
      toast(t('core.revoked'))
    }, report)
  const copy = () =>
    navigator.clipboard?.writeText(url).then(() => toast(t('core.copied')), () => {})

  return (
    <>
      <Header title={group.name} back="/" />
      <div className="group-grid">
        <Slot name="group" group={group} />
        {PLACEHOLDERS.filter(([feature]) => !fills(feature, 'group')).map(([feature, key]) => (
          <div key={feature} className="tile" data-testid={`core.tile-${feature}`}>
            {t(key)}
          </div>
        ))}
      </div>
      <Button variant="ghost" onClick={() => setInvite(true)}>{t('core.invite')}</Button>
      <h2>{t('core.members')}</h2>
      <p data-testid="core.count">{t('core.people', { n: group.count })}</p>
      <ul className="list">
        {group.members.map((person) => (
          <li key={person.id} className="card row" data-testid="core.member">
            <span className="grow">{person.name}</span>
            <Slot name="member" group={group} person={person} />
          </li>
        ))}
      </ul>

      {invite && (
        <Sheet title={t('core.invite')} onClose={() => { setInvite(false); setUrl('') }}>
          {url ? (
            <>
              <input readOnly value={url} aria-label={t('core.invite')} data-testid="core.invite-url"
                onFocus={(event) => event.target.select()} />
              <Button onClick={copy}>{t('core.copy')}</Button>
            </>
          ) : (
            <Button onClick={getLink}>{t('core.get_link')}</Button>
          )}
          {group.is_creator && <Button variant="ghost" onClick={revoke}>{t('core.revoke')}</Button>}
        </Sheet>
      )}
    </>
  )
}
