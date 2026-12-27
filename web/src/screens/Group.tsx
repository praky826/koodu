/** One courtyard: its tulsi, today's quest, ways to share, what happened lately, the people. */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../api'
import { useMe } from '../auth'
import { emit, on } from '../bus'
import { Slot } from '../features'
import { Lately } from '../features/courtyard/Lately'
import { Tour } from '../features/courtyard/Tour'
import { expectContact, playContact, usePlants } from '../features/plant/store'
import { Ideas, QuestCard, useQuest } from '../features/quest/quest'
import { elderTime, type Elder } from '../features/tasks/quests'
import { useT } from '../i18n'
import { useLoad, useSync } from '../live'
import type { ContactKind, TulsiState } from '../tulsi'
import { Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { Mini, PlantStage, type PlantHandle } from '../ui/plant/stage'
import { Hd, Li } from '../ui/screen'

/** The stage and how far along it is. Never a number of points. */
function Stage({ plant }: { plant: TulsiState }) {
  const t = useT()
  const navigate = useNavigate()
  const { stage, progress, blooming } = plant
  return (
    <>
      <div className="rw" style={{ gap: 8 }}>
        <h1 className="g">{t(`core.stage.${stage}`)}</h1>
        <button type="button" data-testid="plant.tile" style={{ minHeight: 52, color: 'var(--go)', fontWeight: 600 }}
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
      <p style={{ marginTop: 10 }}>{blooming ? t('courtyard.bloom') : t(`courtyard.next_${stage}`)}</p>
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
                <Mini group={p} w={58} h={66} />
                <span className="g">
                  <b>{p.name}</b>
                  <span className="mu sm">{t(`core.stage.${p.stage}`)}</span>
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
  const scroll = useRef<HTMLDivElement>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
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

  const ready = !!plant && !!group
  useEffect(() => {
    if (!pending || !ready) return
    setPending(null)
    const { kind, delay } = pending
    const played = playContact(id, kind, delay)
    const later = (run: () => void, ms: number) => timers.current.push(setTimeout(run, ms))
    const said = kind === 'snap' || kind === 'instant' ? 'photo' : kind === 'task' ? 'quest' : kind
    later(() => stage.current?.play(kind), delay)
    later(() => toast(t(`courtyard.said_${said}`, { group: group.name, name: elder?.name ?? '' })), played?.apply ?? delay)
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

  const calling = sync?.calls.includes(id) ?? false
  const call = () => emit('open_call', { group_id: id })
  const hasElder = !!elder && elder.status !== 'none'
  const others = group.members.filter((p) => p.id !== me.id).map((p) => p.name)
  const alone = others.length === 0
  const share = [
    { key: 'moment', icon: <I.cam />, go: () => navigate(`/moments/new?g=${id}`) },
    { key: 'memory', icon: <I.mic />, go: () => navigate(`/memories/new?g=${id}`) },
    { key: 'call', icon: <I.vid />, go: call },
    { key: 'game', icon: <I.pic />, go: () => navigate(`/play/new?g=${id}`) },
  ]

  return (
    <>
      {plant && <PlantStage pose={{ h: 400, y: 276, s: 160, m: 'night', live: 1 }} group={plant} scroll={scroll} handle={stage} />}
      <div className="scr" ref={scroll} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 296)}>
        <div style={{ height: 'calc(var(--ky) * 364px)' }} />
        <div className="sheet">
          <div className="z">
            {plant && <Stage plant={plant} />}
            <div className="st" style={{ marginTop: 16 }}>
              {calling && (
                <button type="button" className="cd rw" onClick={call}>
                  <span className="tl clay"><I.vid /></span>
                  <span className="g">
                    <b>{t('courtyard.call_open')}</b>
                    <span className="mu sm" style={{ display: 'block' }}>{t('courtyard.call_open_text')}</span>
                  </span>
                  <I.go />
                </button>
              )}
              {alone && (
                <button type="button" className="cd rw" onClick={() => navigate(`/g/${id}/people`)}>
                  <span className="tl clay"><I.link /></span>
                  <span className="g">
                    <b>{t('courtyard.invite')}</b>
                    <span className="mu sm" style={{ display: 'block' }}>{t('courtyard.invite_text')}</span>
                  </span>
                  <I.go />
                </button>
              )}
              <QuestCard groupId={id} today={today} />
            </div>
            <Ideas groupId={id} today={today} />
            <div className="sec"><h2>{t('courtyard.do')}</h2></div>
            <div className="court-do">
              {share.map(({ key, icon, go }) => (
                <button key={key} type="button" data-testid={key === 'call' ? 'calls.tile' : `courtyard.${key}`} onClick={go}>
                  <span className="tl">{icon}</span>
                  <span>{t(`courtyard.do_${key}`)}</span>
                </button>
              ))}
            </div>
            <div className="sec">
              <h2>{t('courtyard.recent')}</h2>
              <button type="button" className="chip" onClick={() => navigate(`/moments/g/${id}`)}>{t('courtyard.see_moments')}</button>
            </div>
            <div style={{ marginBottom: 14 }}>
              <Slot name="group" group={group} />
            </div>
            <Lately groupId={id} />
            <div className="sec" style={{ marginBottom: 0 }}><h2>{t('courtyard.here')}</h2></div>
            <Li icon={<I.users />}
              title={alone ? t('ui.group.people_one') : t('ui.group.people', { n: group.members.length })}
              sub={alone ? t('ui.common.you') : t('ui.group.and_you', { names: others.join(', ') })}
              to={`/g/${id}/people`} />
            {hasElder ? (
              <Li icon={<I.call />} testid="elder.tile" title={t('ui.group.ajji', { name: elder.name })}
                sub={t('ui.group.ajji_text', { time: elderTime(t, elder.hour) })} to={`/g/${id}/ajji`} />
            ) : (
              elder && group.type === 'family' && (
                <Li icon={<I.call />} testid="elder.tile" title={t('ui.ajji.add')} to={`/g/${id}/ajji`} />
              )
            )}
            <Li icon={<I.heart />} title={t('courtyard.about')} sub={t('courtyard.about_text')} to={`/g/${id}/about`} />
          </div>
        </div>
      </div>
      <Hd title={<Switcher name={group.name} id={id} plants={plants ?? []} />} back="/" clear={!scrolled} />
      {calm && plant && <Tour group={group} />}
    </>
  )
}
