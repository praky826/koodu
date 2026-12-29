/** /g/:id/people: who is here, each with a handset; a tap on the person shows what else can be
 *  done. Then what can be set for the courtyard, and last of all leaving it. */
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers, type Person } from '../api'
import { useMe } from '../auth'
import { Slot } from '../features'
import { ringPerson } from '../features/calls/ringPerson'
import { RingElder } from '../features/calls/RingElder'
import type { ElderCard } from '../features/elder/types'
import { elderTime } from '../features/tasks/quests'
import { useT } from '../i18n'
import { languageName } from '../i18n/server'
import { useLoad } from '../live'
import { Button, Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { useReloadPeople } from '../ui/people'
import { Av, Hd, Li, Scr, Wait } from '../ui/screen'

/** "Paati", "Nani", "Dada": your own word, shown to nobody else. */
function Called({ person, onSaved }: { person: Person; onSaved: () => void }) {
  const t = useT()
  const reload = useReloadPeople()
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const word = String(new FormData(event.currentTarget).get('word'))
    api('PUT', `/people/${person.id}/called`, { word }).then(() => { void reload(); onSaved() }, (problem: ApiError) => toast(t(problem.messageKey)))
  }
  return (
    <form onSubmit={save}>
      <label>{t('courtyard.called')}
        <span className="field-do">
          <input type="text" name="word" maxLength={30} defaultValue={person.called ?? ''} autoComplete="off" placeholder={t('courtyard.called_eg')} data-testid="people.called" />
          <Button type="submit" variant="ghost">{t('courtyard.save')}</Button>
        </span>
      </label>
      <p className="sm" style={{ marginTop: 8 }}>{t('courtyard.called_text')}</p>
    </form>
  )
}

/** Links stop working at once and for everybody, so it asks first. */
function TurnOff({ group, onClose }: { group: string; onClose: () => void }) {
  const t = useT()
  const revoke = () =>
    api('DELETE', `/groups/${group}/invites`).then(() => { onClose(); toast(t('core.revoked')) }, (problem: ApiError) => toast(t(problem.messageKey)))
  return (
    <Sheet title={t('core.revoke')} onClose={onClose}
      foot={<Button variant="danger" data-testid="people.revoke-yes" onClick={() => void revoke()}>{t('core.revoke')}</Button>}>
      <p>{t('core.revoke_text')}</p>
    </Sheet>
  )
}

export function People() {
  const t = useT()
  const { id = '' } = useParams()
  const me = useMe()
  const load = useLoad<GroupWithMembers>(`/groups/${id}`, ['plant'])
  const { data: group, reload } = load
  const navigate = useNavigate()
  const { data: elder } = useLoad<ElderCard>(`/groups/${id}/elder`, ['elder'])
  const [picked, setPicked] = useState<Person | null>(null)
  const [ringing, setRinging] = useState(false)
  const [turningOff, setTurningOff] = useState(false)

  const head = (
    <Hd title={t('courtyard.here')} back={`/g/${id}`}
      small={group && <span data-testid="core.count">{group.count === 1 ? t('courtyard.people_one') : t('courtyard.people', { n: group.count })}</span>} />
  )
  if (!group) return <>{head}<Scr><Wait load={load} heights={[72, 72, 72, 72]} /></Scr></>

  // Gone from the list once removed or blocked: the sheet goes with them.
  const shown = picked && group.members.find((p) => p.id === picked.id)
  const others = group.members.filter((person) => person.id !== me.id)
  const mine = group.members.find((person) => person.id === me.id)
  const ring = (person: Person) => ringPerson({ id: person.id, name: person.called || person.name, group: id })
  const handset = (name: string, onClick: () => void, testid: string) => (
    <button type="button" className="rd ring-disc" aria-label={t('calls.call_one', { name })} data-testid={testid} onClick={onClick}><I.call /></button>
  )

  return (
    <>
      {head}
      <Scr pad="12px 20px 32px">
        <div className="list people">
          {elder && elder.status !== 'none' && (
            <div className="li">
              <button type="button" className="rw g" data-testid="elder.tile" onClick={() => navigate(`/g/${id}/ajji`)}>
                <Av name={elder.name} src={elder.photo} size={56} />
                <span className="g">
                  <b>{elder.name}</b>
                  <span className="mu sm">{t('ui.people.elder', { time: elderTime(t, elder.hour), lang: languageName(elder.lang) })}</span>
                </span>
              </button>
              {handset(elder.name, () => setRinging(true), 'people.ring-elder')}
            </div>
          )}
          {others.map((person) => (
            <div key={person.id} className="li" data-testid="core.member">
              <button type="button" className="rw g" onClick={() => setPicked(person)}>
                <Av id={person.id} name={person.name} size={56} />
                <span className="g"><b>{person.called || person.name}</b>{person.called && <span className="mu sm">{person.name}</span>}</span>
              </button>
              {handset(person.called || person.name, () => ring(person), 'people.ring')}
            </div>
          ))}
          <div className="li" data-testid="core.member">
            <Av id={me.id} name={t('ui.common.you')} size={56} />
            <b className="g">{t('ui.common.you')}</b>
          </div>
          {others.length > 0 && (
            <button type="button" className="li" data-testid="people.invite" onClick={() => navigate(`/g/${id}/invite`)}>
              <span className="tl round"><I.plus /></span>
              <span className="g"><b>{t('ui.people.invite')}</b><span className="mu sm">{t('ui.people.anyone', { group: group.name })}</span></span>
              <span className="go"><I.go /></span>
            </button>
          )}
        </div>
        {others.length === 0 && (
          <div style={{ marginTop: 16 }}>
            <Button data-testid="people.invite" onClick={() => navigate(`/g/${id}/invite`)}><I.link />{t('ui.people.invite')}</Button>
            <p className="sm ct" style={{ marginTop: 12 }}>{t('ui.people.anyone', { group: group.name })}</p>
          </div>
        )}
        <div className="sec"><h2>{t('courtyard.settings')}</h2></div>
        <div className="list">
          {elder?.status === 'none' && (group.type === 'family' || group.type === 'cousins') && (
            <Li icon={<I.call />} testid="elder.tile" title={t('ui.ajji.add')} to={`/g/${id}/ajji`} />
          )}
          <Li icon={<I.leaf />} title={t('courtyard.our_plant')} sub={t(`plant.${group.species}.name`)} to={`/g/${id}/plant`} />
          <Li icon={<I.heart />} title={t('courtyard.about')} to={`/g/${id}/about`} />
          {group.is_creator && <Li icon={<I.link />} title={t('core.revoke')} testid="people.revoke" onClick={() => setTurningOff(true)} />}
        </div>
        {mine && <div style={{ marginTop: 24 }}><Slot name="member" group={group} person={mine} /></div>}
      </Scr>
      {ringing && elder && <RingElder group={id} elder={elder} onClose={() => setRinging(false)} />}
      {turningOff && <TurnOff group={id} onClose={() => setTurningOff(false)} />}
      {shown && (
        <Sheet title={shown.called || shown.name} face={<Av id={shown.id} name={shown.name} size={56} />} onClose={() => setPicked(null)}>
          <Button variant="ghost" className="to-ring" data-testid="people.call" onClick={() => { setPicked(null); ring(shown) }}>
            <I.call />{t('calls.call_one', { name: shown.called || shown.name })}
          </Button>
          <Called person={shown} onSaved={() => { void reload(); setPicked(null) }} />
          <Slot name="member" group={group} person={shown} />
        </Sheet>
      )}
    </>
  )
}
