/** One courtyard: its plant, today's quest, ways to share, what happened lately, the people. */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers, Person } from '../api'
import { useMe } from '../auth'
import { emit, on } from '../bus'
import { Slot } from '../features'
import { Tour } from '../features/courtyard/Tour'
import { Talk } from '../features/connect/Talk'
import { expectContact, playContact, usePlants } from '../features/plant/store'
import { QuestCard, useQuest } from '../features/quest/quest'
import { elderTime, type Elder } from '../features/tasks/quests'
import { useT } from '../i18n'
import { useHint, useLoad, useSync } from '../live'
import { wordOf, type ContactKind, type TulsiState } from '../tulsi'
import { Button, Sheet, toast } from '../ui'
import { Tip } from '../ui/Tip'
import { I } from '../ui/icons'
import { Mini, PlantStage, type PlantHandle } from '../ui/plant/stage'
import { Av, Hd, Li } from '../ui/screen'

/** The stage and how far along it is. Never a number of points. */
function Stage({ plant }: { plant: TulsiState }) {
  const t = useT()
  const navigate = useNavigate()
  const { stage, progress, blooming, vitality, recovering } = plant
  const state = recovering ? 'back' : wordOf(vitality)
  const kind = t(`plant.${plant.species}.name`)
  return (
    <>
      <div className="rw" style={{ gap: 8 }}>
        <h1 className="g">{t(blooming ? 'plant.your_bloom' : `plant.your_${stage}`, { plant: kind })}</h1>
        <button type="button" data-testid="plant.tile" className="quest-link" style={{ padding: 0 }}
          onClick={() => navigate(`/g/${plant.group_id}/plant`)}>
          {t('courtyard.how')}
        </button>
      </div>
      <div className="dots" role="img" aria-label={t('courtyard.progress', { n: stage + 1 })}>
        {[0, 1, 2, 3, 4].map((n) => (
          <i key={n}>
            <b style={{ width: n < stage ? '100%' : n === stage ? `${Math.max(0.12, progress) * 100}%` : 0 }} />
          </i>
        ))}
      </div>
      <p style={{ marginTop: 8 }} data-testid="plant.vitality" data-vitality={vitality}>
        {state !== 'active' && stage > 0 ? t(`plant.lately_${state}`) : blooming ? t(`plant.${plant.species}.milestone`) : t(`plant.now_${stage}`)}
      </p>
    </>
  )
}

/** The name, which opens the list of the person's other courtyards. */
function Switcher({ name, id, plants }: { name: string; id: string; plants: TulsiState[] }) {
  const t = useT()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  if (plants.length < 2) return <>{name}</>
  return (
    <>
      <button type="button" className="court-name" data-testid="courtyard.switch" aria-haspopup="dialog"
        aria-label={`${name}. ${t('courtyard.switch')}`} onClick={() => setOpen(true)}>
        <span>{name}</span>
        <I.go />
      </button>
      {open && (
        <Sheet title={t('courtyard.switch_to')} onClose={() => setOpen(false)}>
          <div>
            {plants.map((p) => (
              <button key={p.group_id} type="button" className="li" aria-current={p.group_id === id}
                onClick={() => { setOpen(false); if (p.group_id !== id) navigate(`/g/${p.group_id}`) }}>
                <Mini plant={p} w={62} h={70} />
                <span className="g">
                  <b>{p.name}</b>
                  <span className="mu sm">{t(p.blooming ? 'plant.is_bloom' : `plant.is_${p.stage}`, { plant: t(`plant.${p.species}.name`) })}</span>
                </span>
                {p.group_id === id && <I.chk />}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  )
}

/** Who is here: faces only, in no order that means anything. */
function Faces({ members, onOpen }: { members: Person[]; onOpen: () => void }) {
  const t = useT()
  const shown = members.slice(0, 7)
  return (
    <button type="button" className="faces" aria-label={t('ui.people.title')} onClick={onOpen}>
      {shown.map((person) => <Av key={person.id} id={person.id} name={person.name} size={40} />)}
      {members.length > shown.length && <span className="av more">+{members.length - shown.length}</span>}
    </button>
  )
}

export function Group() {
  const { id = '' } = useParams()
  return <Courtyard key={id} id={id} />
}

function Courtyard({ id }: { id: string }) {
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const me = useMe()
  const sync = useSync()
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`, ['plant', 'elder', 'wrapped'])
  const { data: elder } = useLoad<Elder>(`/groups/${id}/elder`, ['elder'])
  const today = useQuest(id)

  // A contact made on another screen, or heard about on the bus. Each is played once.
  const [pending, setPending] = useState<{ kind: ContactKind; delay: number } | null>(() => {
    const kind = (location.state as { contact?: ContactKind } | null)?.contact
    if (kind) expectContact(id)
    return kind ? { kind, delay: 600 } : null
  })
  const [calm] = useState(!pending) // nothing just happened, so the first-visit cards may show
  const plants = usePlants()
  const plant = plants?.find((p) => p.group_id === id)
  const stage = useRef<PlantHandle>(null)
  const own = useRef(0)
  // Something happened here just now. What this person did themself has its own reaction.
  useHint((hint) => {
    if (hint.type === 'plant' && hint.group_id === id && Date.now() - own.current > 5000) stage.current?.stir()
  })
  const scroll = useRef<HTMLDivElement>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const [unasked, setUnasked] = useState(() => localStorage.getItem(`koodu_plant_asked_${id}`) !== null)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    if ((location.state as { contact?: ContactKind } | null)?.contact)
      navigate(location.pathname + location.search, { replace: true, state: null })
  }, [location, navigate])

  useEffect(
    () =>
      on('contact', (c) => {
        if (c.group_id !== id) return
        expectContact(id)
        setPending({ kind: c.kind, delay: 0 })
      }),
    [id],
  )

  // Every task finished here waters the plant: yours, and anyone else's once you see it.
  const done = plant?.done ?? 0
  const date = plant?.date
  useEffect(() => {
    const key = `koodu_mark_watered_${id}` // the date, and how many have been watered on it
    const [on, watered] = localStorage.getItem(key)?.split(' ') ?? []
    if (!date || done <= (on === date ? Number(watered) : 0)) return
    const timer = setTimeout(() => {
      localStorage.setItem(key, `${date} ${done}`)
      stage.current?.water()
    }, 500)
    return () => clearTimeout(timer)
  }, [done, date, id])

  const ready = !!plant && !!group
  useEffect(() => {
    if (!pending || !ready) return
    setPending(null)
    own.current = Date.now()
    const { kind, delay } = pending
    const newborn = !plant!.pots[0]?.g && plant!.pots.length < 2
    const played = playContact(id, kind, delay)
    const later = (run: () => void, ms: number) => timers.current.push(setTimeout(run, ms))
    const said = kind === 'snap' || kind === 'instant' ? 'photo' : kind === 'task' ? 'quest' : kind
    later(() => stage.current?.play(kind), delay)
    later(() => toast(t(newborn ? 'courtyard.said_first' : `courtyard.said_${said}`, { group: group.name, name: elder?.name ?? '' })), played?.apply ?? delay)
  }, [pending, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // The server says when a stage is reached; the new stage then gets its own screen.
  const reached = useRef<number>(undefined)
  const now = plant?.stage
  useEffect(() => {
    if (now === undefined) return
    const before = reached.current
    reached.current = now
    if (before !== undefined && now > before) timers.current.push(setTimeout(() => navigate(`/g/${id}/grow`), 1600))
  }, [now, id, navigate])

  useEffect(() => {
    const list = timers.current
    return () => list.forEach(clearTimeout)
  }, [])

  if (error)
    return (
      <>
        <Hd title="" back="/" />
        <p role="alert" className="abs ct" style={{ top: 'calc(var(--sb) + 80px)', left: 20, right: 20 }}>
          {t(error.messageKey)}
        </p>
      </>
    )
  if (!group) return <Hd title="" back="/" clear />

  const first = plant && !plant.chosen && group.is_creator && !unasked
  const calling = sync?.calls.includes(id) ?? false
  const call = () => emit('open_call', { group_id: id })
  const hasElder = !!elder && elder.status !== 'none'
  const others = group.members.filter((p) => p.id !== me.id).map((p) => p.name)
  const alone = others.length === 0
  const share = [
    { key: 'moment', icon: <I.cam />, go: () => navigate(`/moments/new?g=${id}`) },
    { key: 'memory', icon: <I.mic />, go: () => navigate(`/memories/new?g=${id}`) },
    { key: 'call', icon: <I.vid />, go: call },
    { key: 'journal', icon: <I.chat />, go: () => navigate(`/g/${id}/journal`) },
  ]

  return (
    <>
      {plant && <PlantStage plant={plant} height="42%" floor={0.88} clear={0.24} scroll={scroll} handle={stage} />}
      <div className="scr" ref={scroll} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > e.currentTarget.clientHeight * 0.32)}>
        <div style={{ height: '38%' }} />
        <div className="sheet" style={{ paddingBottom: 120 }}>
          <div className="z">
            {plant && <Stage plant={plant} />}
            <div className="st" style={{ marginTop: 16 }}>
              {calling && (
                <button type="button" className="cd rw" onClick={call}>
                  <span className="tl clay"><I.vid /></span>
                  <span className="g">
                    <b>{t('courtyard.call_open')}</b>
                  </span>
                  <I.go />
                </button>
              )}
              {alone && (
                <button type="button" className="cd rw" onClick={() => navigate(`/g/${id}/invite`)}>
                  <span className="tl clay"><I.link /></span>
                  <span className="g">
                    <b>{t('courtyard.invite')}</b>
                  </span>
                  <I.go />
                </button>
              )}
              <QuestCard groupId={id} today={today} />
              {first && (
                <div className="cd" data-testid="plant.ask">
                  <h3>{t('plant.ask')}</h3>
                  <p style={{ marginTop: 4 }}>{t('plant.ask_text')}</p>
                  <div className="two" style={{ marginTop: 12 }}>
                    <Button variant="ghost" onClick={() => navigate(`/g/${id}/choose`)}>{t('plant.ask_yes')}</Button>
                    <Button variant="quiet" onClick={() => { localStorage.setItem(`koodu_plant_asked_${id}`, '1'); setUnasked(true) }}>{t('plant.ask_no')}</Button>
                  </div>
                </div>
              )}
            </div>
            <div className="court-do" role="group" aria-label={t('courtyard.do')}>
              {share.map(({ key, icon, go }) => (
                <button key={key} type="button" data-testid={key === 'call' ? 'calls.tile' : `courtyard.${key}`} onClick={go}>
                  <span className="tl">{icon}</span>
                  <span>{t(key === 'journal' ? 'journal.title' : `courtyard.do_${key}`)}</span>
                </button>
              ))}
            </div>
            <Slot name="group" group={group} />
            <Talk groupId={id} />
            <div className="sec" style={{ marginBottom: 0 }}><h2>{t('courtyard.here')}</h2></div>
            {!alone && <Tip id="courtyard" />}
            <Faces members={group.members} onOpen={() => navigate(`/g/${id}/people`)} />
            <Li icon={<I.users />}
              title={alone ? t('ui.group.people_one') : t('ui.group.people', { n: group.members.length })}
              sub={alone ? t('ui.common.you') : t('ui.group.and_you', { names: others.join(', ') })}
              to={`/g/${id}/people`} />
            {hasElder ? (
              <Li icon={<I.call />} testid="elder.tile" title={t('ui.group.ajji', { name: elder.name })}
                sub={t('ui.group.ajji_text', { time: elderTime(t, elder.hour) })} to={`/g/${id}/ajji`} />
            ) : (
              elder && (group.type === 'family' || group.type === 'cousins') && (
                <Li icon={<I.call />} testid="elder.tile" title={t('ui.ajji.add')} to={`/g/${id}/ajji`} />
              )
            )}
            <Li icon={<I.heart />} title={t('courtyard.about')} to={`/g/${id}/about`} />
          </div>
        </div>
      </div>
      <Hd title={<Switcher name={group.name} id={id} plants={plants ?? []} />} back="/" clear={!scrolled} right={
        <button type="button" className="rd" aria-label={t('courtyard.settings')} data-testid="courtyard.settings" onClick={() => navigate(`/g/${id}/people`)}><I.gear /></button>
      } />
      {calm && plant && <Tour group={group} />}
    </>
  )
}
