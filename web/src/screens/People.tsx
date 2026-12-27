/** /g/:id/people: who is here, the invite link, and on a tap what can be done about a person. */
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers, type Person } from '../api'
import { useMe } from '../auth'
import { Slot } from '../features'
import { elderTime, type Elder } from '../features/tasks/quests'
import { getLang, useT } from '../i18n'
import { useLoad } from '../live'
import { Button, Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { Av, Hd, Scr } from '../ui/screen'

/** A language's name in the person's own language. */
function languageName(code: string) {
  const tag = (c: string) => (c === 'od' ? 'or' : c)
  return new Intl.DisplayNames([tag(getLang()), 'en'], { type: 'language' }).of(tag(code)) ?? code
}

export function People() {
  const t = useT()
  const { id = '' } = useParams()
  const me = useMe()
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`, ['plant'])
  const { data: elder } = useLoad<Elder>(`/groups/${id}/elder`, ['elder'])
  const [picked, setPicked] = useState<Person | null>(null)
  const [url, setUrl] = useState('')

  if (error) return <Hd title={t(error.messageKey)} back="/" />
  const head = <Hd title={t('ui.people.title')} back={`/g/${id}`} />
  if (!group) return head

  const report = (problem: ApiError) => toast(t(problem.messageKey))
  const invite = () =>
    api<{ url: string }>('POST', `/groups/${id}/invites`).then(async (made) => {
      try {
        await navigator.clipboard.writeText(made.url)
        setUrl('')
        toast(t('ui.people.copied'))
      } catch {
        setUrl(made.url)
      }
    }, report)
  const revoke = () =>
    api('DELETE', `/groups/${id}/invites`).then(() => {
      setUrl('')
      toast(t('core.revoked'))
    }, report)

  // Gone from the list once removed or blocked: the sheet goes with them.
  const shown = picked && group.members.find((p) => p.id === picked.id)

  return (
    <>
      {head}
      <Scr pad="6px 18px 40px">
        <Button onClick={() => void invite()}>
          <I.link />
          {t('ui.people.invite')}
        </Button>
        {url && (
          <input type="text" readOnly value={url} aria-label={t('core.invite')} data-testid="core.invite-url"
            style={{ marginTop: 10 }} onFocus={(event) => event.target.select()} />
        )}
        <p className="sm" style={{ margin: '10px 2px 20px' }}>{t('ui.people.anyone', { group: group.name })}</p>
        <div className="st">
        {[...group.members].sort((a, b) => Number(a.id === me.id) - Number(b.id === me.id)).map((person) =>
          person.id === me.id ? (
            <div key={person.id} className="cd rw" data-testid="core.member">
              <Av name={t('ui.common.you')} />
              <b className="g">{t('ui.common.you')}</b>
              <Slot name="member" group={group} person={person} />
            </div>
          ) : (
            <button type="button" key={person.id} className="cd rw" data-testid="core.member"
              onClick={() => setPicked(person)}>
              <Av name={person.name} />
              <b className="g">{person.name}</b>
              <I.go />
            </button>
          ),
        )}
        {elder && elder.status !== 'none' && (
          <div className="cd rw">
            <Av name={elder.name} />
            <span className="g">
              <b>{elder.name}</b>
              <span className="mu sm">
                {t('ui.people.elder', { time: elderTime(t, elder.hour), lang: languageName(elder.lang) })}
              </span>
            </span>
          </div>
        )}
        </div>
        <p className="sm ct" style={{ marginTop: 18 }} data-testid="core.count">{t('core.people', { n: group.count })}</p>
        {group.is_creator && (
          <Button variant="quiet" onClick={() => void revoke()}>{t('core.revoke')}</Button>
        )}
      </Scr>
      {shown && (
        <Sheet title={shown.name} onClose={() => setPicked(null)}>
          <Slot name="member" group={group} person={shown} />
        </Sheet>
      )}
    </>
  )
}
