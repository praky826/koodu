/**
 * The first thing on Home: who would like a call, then everyone's faces, one tap from ringing.
 * Those this person has not talked to for longest come first. Only this browser knows that
 * order, and nothing on the screen says it.
 */
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { api, type Group } from '../../api'
import { useLoad } from '../../live'
import { I } from '../../ui/icons'
import { useNear } from '../../ui/people'
import { Av, Li } from '../../ui/screen'
import type { ElderCard } from '../elder/types'
import { RingElder } from './RingElder'
import { lastTalked } from './kept'
import { ringPerson } from './ringPerson'
import './calls.css'

/** Faces shown; the rest are on each courtyard's own page. */
const FACES = 12

/** In the demo their words are shown in the viewer's language at once; it is a stored sample.
 *  Elsewhere a translation is made only when somebody asks for it. */
function useSampleWords(group: string, elder?: ElderCard) {
  const me = useMe()
  const [words, setWords] = useState('')
  const wanted = me.is_demo && !!elder?.call_time && elder.call_time.lang !== me.lang
  useEffect(() => {
    if (wanted) api<{ text: string }>('GET', `/words/call_time/${group}?lang=${me.lang}`).then((found) => setWords(found.text.startsWith('[') ? '' : found.text), () => {}) // no sample in this language
  }, [wanted, group, me.lang])
  return wanted ? words : ''
}

/** A grandparent who asked to be called, in their own words. */
export function WouldLike({ group }: { group: string }) {
  const t = useT()
  const { data: elder } = useLoad<ElderCard>(`/groups/${group}/elder`, ['elder'])
  const [open, setOpen] = useState(false)
  const also = useSampleWords(group, elder)
  if (!elder?.wants_call) return null
  return (
    <>
      <button type="button" className="would-like glow warm" data-testid="calls.would-like" onClick={() => setOpen(true)}>
        <Av name={elder.name} src={elder.photo} size={62} />
        <span className="g">
          <b>{t('elder.wants_call', { name: elder.name })}</b>
          {elder.call_time && <span className="would-said" lang={elder.call_time.lang} dir="auto">“{elder.call_time.text}”</span>}
          {also && <span className="would-also">{also}</span>}
        </span>
        <span className="would-ring" aria-hidden="true"><I.call /></span>
      </button>
      {open && <RingElder group={group} elder={elder} onClose={() => setOpen(false)} />}
    </>
  )
}

function ElderFace({ group }: { group: string }) {
  const t = useT()
  const { data: elder } = useLoad<ElderCard>(`/groups/${group}/elder`, ['elder'])
  const [open, setOpen] = useState(false)
  if (!elder?.name) return null
  return (
    <>
      <button type="button" data-testid="calls.elder" aria-label={t('calls.call_one', { name: elder.name })} onClick={() => setOpen(true)}>
        <Av name={elder.name} src={elder.photo} size={68} />
        <span>{elder.name.split(' ')[0]}</span>
      </button>
      {open && <RingElder group={group} elder={elder} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Before anybody is here: who they would like to hear more of. */
function NobodyYet({ group }: { group?: string }) {
  const t = useT()
  const navigate = useNavigate()
  if (!group) return null
  return (
    <section data-testid="calls.nobody">
      <h2 style={{ margin: '18px 0 12px' }}>{t('calls.who_more')}</h2>
      <Li icon={<I.call />} title={t('calls.elder')} sub={t('calls.elder_text')} onClick={() => navigate(`/g/${group}/ajji`)} />
      <Li icon={<I.link />} title={t('calls.app')} sub={t('calls.app_text')} onClick={() => navigate(`/g/${group}/invite`)} />
    </section>
  )
}

export function WhoToRing() {
  const t = useT()
  const me = useMe()
  const near = useNear()
  const { data: groups } = useLoad<Group[]>('/groups', ['elder'])
  // Fixed while the page is open, so that nobody moves under a finger.
  const [order] = useState(() => new Map<string, number>())
  const last = (id: string) => {
    if (!order.has(id)) order.set(id, lastTalked(id))
    return order.get(id)!
  }
  const elders = groups?.filter((g) => g.has_elder) ?? []
  const people = Object.entries(near)
    .filter(([id]) => id !== me.id)
    .map(([id, person]) => ({ id, ...person }))
    .sort((a, b) => last(a.id) - last(b.id) || a.name.localeCompare(b.name))
    .slice(0, FACES)
  if (!groups) return null
  if (!elders.length && !people.length) return <NobodyYet group={groups[0]?.id} />
  return (
    <section data-testid="calls.who">
      {elders.map((g) => <WouldLike key={g.id} group={g.id} />)}
      <h2 style={{ margin: '18px 0 12px' }}>{t('calls.who')}</h2>
      <div className="strip who">
        {elders.map((g) => <ElderFace key={g.id} group={g.id} />)}
        {people.map((person) => (
          <button key={person.id} type="button" data-testid="calls.face" aria-label={t('calls.call_one', { name: person.called || person.name })}
            onClick={() => ringPerson({ id: person.id, name: person.called || person.name, group: person.groups[0] })}>
            <Av id={person.id} name={person.name} size={68} />
            <span>{person.called || person.name.split(' ')[0]}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
