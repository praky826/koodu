/** /g/:id/people: who is here, the invite link, and on a tap what can be done about a person. */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers, type Person } from '../api'
import { useMe } from '../auth'
import { Slot } from '../features'
import { KinForm, useKinLabel } from '../features/courtyard/Kin'
import { elderTime, type Elder } from '../features/tasks/quests'
import { getLang, useT } from '../i18n'
import { useLoad } from '../live'
import { Button, Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { Av, Hd, Li, Scr } from '../ui/screen'

/** A language's name in the person's own language. */
function languageName(code: string) {
  const tag = (c: string) => (c === 'od' ? 'or' : c)
  return new Intl.DisplayNames([tag(getLang()), 'en'], { type: 'language' }).of(tag(code)) ?? code
}

export function People() {
  const t = useT()
  const { id = '' } = useParams()
  const me = useMe()
  const { data: group, error, reload } = useLoad<GroupWithMembers>(`/groups/${id}`, ['plant'])
  const navigate = useNavigate()
  const { data: elder } = useLoad<Elder>(`/groups/${id}/elder`, ['elder'])
  const kin = useKinLabel()
  const [picked, setPicked] = useState<Person | null>(null)

  if (error) return <Hd title={t(error.messageKey)} back="/" />
  const head = <Hd title={t('courtyard.settings')} back={`/g/${id}`} />
  if (!group) return head

  const report = (problem: ApiError) => toast(t(problem.messageKey))
  const revoke = () =>
    api('DELETE', `/groups/${id}/invites`).then(() => {
      toast(t('core.revoked'))
    }, report)

  // Gone from the list once removed or blocked: the sheet goes with them.
  const shown = picked && group.members.find((p) => p.id === picked.id)

  return (
    <>
      {head}
      <Scr pad="6px 20px 40px">
        <Button data-testid="people.invite" onClick={() => navigate(`/g/${id}/invite`)}>
          <I.link />
          {t('ui.people.invite')}
        </Button>
        <p className="sm" style={{ margin: '10px 2px 20px' }}>{t('ui.people.anyone', { group: group.name })}</p>
        <div className="st">
        {[...group.members].sort((a, b) => Number(a.id === me.id) - Number(b.id === me.id)).map((person) =>
          person.id === me.id ? (
            <div key={person.id} className="cd rw" data-testid="core.member">
              <Av id={me.id} name={t('ui.common.you')} />
              <b className="g">{t('ui.common.you')}</b>
              <Slot name="member" group={group} person={person} />
            </div>
          ) : (
            <button type="button" key={person.id} className="cd rw" data-testid="core.member"
              onClick={() => setPicked(person)}>
              <Av id={person.id} name={person.name} />
              <span className="g"><b>{person.called || person.name}</b>{(person.called || kin(person.kin)) && <span className="mu sm">{[person.called && person.name, kin(person.kin)].filter(Boolean).join(' · ')}</span>}</span>
              <I.go />
            </button>
          ),
        )}
        {elder && elder.status !== 'none' && (
          <button type="button" className="cd rw" data-testid="elder.tile" onClick={() => navigate(`/g/${id}/ajji`)}>
            <Av name={elder.name} />
            <span className="g">
              <b>{elder.name}</b>
              <span className="mu sm">
                {t('ui.people.elder', { time: elderTime(t, elder.hour), lang: languageName(elder.lang) })}
              </span>
            </span>
            <I.call />
          </button>
        )}
        </div>
        <div style={{ marginTop: 18 }}>
          {elder?.status === 'none' && (group.type === 'family' || group.type === 'cousins') && (
            <Li icon={<I.call />} testid="elder.tile" title={t('ui.ajji.add')} to={`/g/${id}/ajji`} />
          )}
          <Li icon={<I.leaf />} title={t('courtyard.our_plant')} sub={t(`plant.${group.species}.name`)} to={`/g/${id}/plant`} />
          <Li icon={<I.heart />} title={t('courtyard.about')} to={`/g/${id}/about`} />
        </div>
        <p className="sm ct" style={{ marginTop: 18 }} data-testid="core.count">{t('core.people', { n: group.count })}</p>
        {group.is_creator && (
          <Button variant="quiet" onClick={() => void revoke()}>{t('core.revoke')}</Button>
        )}
      </Scr>
      {shown && (
        <Sheet title={shown.called || shown.name} onClose={() => setPicked(null)}>
          {group.type === 'family' && <KinForm person={shown} onSaved={() => { void reload(); setPicked(null) }} />}
          <Slot name="member" group={group} person={shown} />
        </Sheet>
      )}
    </>
  )
}
