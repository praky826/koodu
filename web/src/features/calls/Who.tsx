/**
 * The first thing on Home: who would like a call, or something to ask, then everyone's faces.
 * Those this person has not talked to for longest come first. Only this browser knows that
 * order, and nothing on the screen says it.
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { api, type Group } from '../../api'
import { useHint, useLoad } from '../../live'
import { I } from '../../ui/icons'
import { useNear } from '../../ui/people'
import { Av, Li, Strip } from '../../ui/screen'
import type { ElderCard } from '../elder/types'
import { RingElder } from './RingElder'
import { lastTalked } from './kept'
import { useQuestion } from './question'
import { ringPerson } from './ringPerson'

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

/** The big card: who asked, their words, and one bar of clay. All of it is one button, which
 *  opens the sheet; the bar is only its look. */
function Request({ group, elder }: { group: string; elder: ElderCard }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const also = useSampleWords(group, elder)
  const { name, call_time } = elder
  return (
    <>
      <button type="button" className="call-hero" data-testid="calls.would-like" onClick={() => setOpen(true)}>
        <span className="hero-who">
          <Av name={name} src={elder.photo} size={88} />
          <span className="g">{t('elder.wants_call', { name })}</span>
        </span>
        {call_time && <span className="lead said" lang={call_time.lang} dir="auto">{call_time.text}</span>}
        {also && <span className="mu sm">{also}</span>}
        <span className="bt bc"><I.call />{t('calls.call_one', { name })}</span>
      </button>
      {open && <RingElder group={group} elder={elder} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Another grandparent who asked, under the first. */
function Also({ group, elder }: { group: string; elder: ElderCard }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="call-also" data-testid="calls.also-like" onClick={() => setOpen(true)}>
        <Av name={elder.name} src={elder.photo} size={52} />
        <span className="g">
          <b>{t('elder.wants_call', { name: elder.name })}</b>
          {elder.call_time && <span className="mu sm said" lang={elder.call_time.lang} dir="auto">{elder.call_time.text}</span>}
        </span>
        <span className="call-disc"><I.call /></span>
      </button>
      {open && <RingElder group={group} elder={elder} onClose={() => setOpen(false)} />}
    </>
  )
}

/** In a courtyard: its grandparent's request, or nothing. */
export function WouldLike({ group }: { group: string }) {
  const { data: elder } = useLoad<ElderCard>(`/groups/${group}/elder`, ['elder'])
  return elder?.wants_call ? <Request group={group} elder={elder} /> : null
}

function ElderFace({ group, elder }: { group: string; elder: ElderCard }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" data-testid="calls.elder" aria-label={t('calls.call_one', { name: elder.name })} onClick={() => setOpen(true)}>
        <Av name={elder.name} src={elder.photo} size={72} />
        <span>{elder.name.split(' ')[0]}</span>
      </button>
      {open && <RingElder group={group} elder={elder} onClose={() => setOpen(false)} />}
    </>
  )
}

/** Before anybody is here: who they would like to hear more of. */
function NobodyYet({ group }: { group: string }) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <section className="call-hero calm" data-testid="calls.nobody">
      <h2>{t('calls.who_more')}</h2>
      <div>
        <Li icon={<span className="tl"><I.call /></span>} title={t('calls.elder')} sub={t('calls.elder_text')} onClick={() => navigate(`/g/${group}/ajji`)} />
        <Li icon={<span className="tl"><I.users /></span>} title={t('calls.app')} sub={t('calls.app_text')} onClick={() => navigate(`/g/${group}/invite`)} />
      </div>
    </section>
  )
}

/** The grandparents of these courtyards, by courtyard; undefined until all have been asked for. */
function useElders(ids?: string[]) {
  const key = ids?.join()
  const [cards, setCards] = useState<Record<string, ElderCard>>()
  const load = useCallback(async () => {
    if (key === undefined) return
    const found = await Promise.all(key.split(',').filter(Boolean).map((id) =>
      api<ElderCard>('GET', `/groups/${id}/elder`).then((card) => [id, card] as const, () => undefined)))
    // One that could not be fetched stays as it was.
    setCards((was) => ({ ...was, ...Object.fromEntries(found.filter((one) => one !== undefined)) }))
  }, [key])
  useEffect(() => void load(), [load])
  useHint((hint) => {
    if (hint.type === 'elder' || hint.type === 'poll') void load()
  })
  return cards
}

/** Home's first card and everyone's faces. Nobody is ever pointed at: without a request it is
 *  the day's question, and the person chooses whom to ask. */
export function WhoToRing() {
  const t = useT()
  const me = useMe()
  const near = useNear()
  const question = useQuestion()
  const { data: groups } = useLoad<Group[]>('/groups', ['elder'])
  const cards = useElders(groups?.filter((g) => g.has_elder).map((g) => g.id))
  // Fixed while the page is open, so that nobody moves under a finger.
  const [order] = useState(() => new Map<string, number>())
  const last = (id: string) => {
    if (!order.has(id)) order.set(id, lastTalked(id))
    return order.get(id)!
  }
  // It keeps its height, so that nothing below moves when it is there.
  if (!groups || !cards) return <div className="skel" style={{ minHeight: 300 }} aria-busy="true" />
  const elders = groups.filter((g) => g.has_elder && cards[g.id]?.name).map((g) => ({ group: g.id, elder: cards[g.id]! }))
  const asked = elders.filter(({ elder }) => elder.wants_call)
  const people = Object.entries(near)
    .filter(([id]) => id !== me.id)
    .map(([id, person]) => ({ id, ...person }))
    .sort((a, b) => last(a.id) - last(b.id) || a.name.localeCompare(b.name))
    .slice(0, FACES)
  if (!elders.length && !people.length) return groups[0] ? <NobodyYet group={groups[0].id} /> : null
  const faces = (
    <Strip className="who">
      {elders.filter(({ elder }) => !elder.wants_call).map((one) => <ElderFace key={one.group} {...one} />)}
      {people.map((person) => (
        <button key={person.id} type="button" data-testid="calls.face" aria-label={t('calls.call_one', { name: person.called || person.name })}
          onClick={() => ringPerson({ id: person.id, name: person.called || person.name, group: person.groups[0] })}>
          <Av id={person.id} name={person.name} size={72} />
          <span>{person.called || person.name.split(' ')[0]}</span>
        </button>
      ))}
    </Strip>
  )
  if (!asked.length)
    return (
      <section className="call-hero calm" data-testid="calls.who">
        <p className="sm">{t('calls.ask')}</p>
        <p className="lead">{t(question)}</p>
        <h2>{t('calls.who')}</h2>
        {faces}
      </section>
    )
  return (
    <section data-testid="calls.who">
      <Request key={asked[0].group} {...asked[0]} />
      {asked.slice(1).map((one) => <Also key={one.group} {...one} />)}
      {(people.length > 0 || elders.length > asked.length) && (
        <div className="call-faces">
          <h2>{t('calls.who')}</h2>
          {faces}
        </div>
      )}
    </section>
  )
}
