/** One courtyard: its plant, four things to do, one card for today, what happened lately.
 *  Its people, the grandparent and its settings are behind the button at the top right. */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../api'
import { useMe } from '../auth'
import { emit, on } from '../bus'
import type { ElderCard } from '../features/elder/types'
import { RingElder } from '../features/calls/RingElder'
import { WouldLike } from '../features/calls/Who'
import { Today } from '../features/courtyard/Today'
import { Tour } from '../features/courtyard/Tour'
import { Recent } from '../features/journal/Recent'
import { useUnread } from '../features/journal/unread'
import { expectContact, playContact, usePlants } from '../features/plant/store'
import { useQuest } from '../features/quest/quest'
import { useT } from '../i18n'
import { useHint, useLoad, useSync } from '../live'
import { type ContactKind, type TulsiState } from '../tulsi'
import { Button, Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { Mini, PlantStage, type PlantHandle } from '../ui/plant/stage'
import { Hd } from '../ui/screen'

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
  const { data: elder } = useLoad<ElderCard>(`/groups/${id}/elder`, ['elder'])
  const quest = useQuest(id)
  const [ringElder, setRingElder] = useState(false)
  const unread = useUnread([id])?.[id] ?? 0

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
  const how = useRef<HTMLDivElement>(null)
  /** The plant and "How it grows" fade as the page goes up: the button is gone before it
   *  would reach the round button in the corner. */
  const scrolling = () => {
    const page = scroll.current!
    const button = how.current!.querySelector('button')
    const plantBox = page.parentElement!.querySelector<HTMLElement>(':scope > .plant-scene')
    if (button) {
      const room = Math.max(40, button.offsetTop - 96)
      const left = Math.max(0, 1 - page.scrollTop / room)
      how.current!.style.opacity = String(left)
      how.current!.style.pointerEvents = left < 0.3 ? 'none' : ''
    }
    if (plantBox) plantBox.style.opacity = String(Math.max(0, 1 - page.scrollTop / (page.clientHeight * 0.36)))
    setScrolled(page.scrollTop > page.clientHeight * 0.32)
  }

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
  const alone = !group.members.some((p) => p.id !== me.id)
  // With nobody else in the app, a call to the group would ring for ever.
  const call = () => {
    if (!alone || calling) emit('open_call', { group_id: id })
    else if (elder?.name) setRingElder(true)
    else navigate(`/g/${id}/invite`)
  }
  const share = [
    { key: 'call', icon: <I.vid />, go: call },
    { key: 'moment', icon: <I.cam />, go: () => navigate(`/moments/new?g=${id}`) },
    { key: 'memory', icon: <I.mic />, go: () => navigate(`/memories/new?g=${id}`) },
    { key: 'chat', icon: <I.chat />, go: () => navigate(`/g/${id}/chat`) },
  ]

  return (
    <>
      {plant && <PlantStage plant={plant} height="42%" floor={0.7} clear={0.19} scroll={scroll} handle={stage} yard />}
      <div className="scr" ref={scroll} onScroll={scrolling}>
        <div className="plant-how" ref={how} onFocus={() => scroll.current!.scrollTo({ top: 0 })}>
          {plant && (
            <button type="button" className="chip" data-testid="plant.tile" onClick={() => navigate(`/g/${id}/plant`)}>
              {t('courtyard.how')}
            </button>
          )}
        </div>
        <div className="sheet" style={{ paddingBottom: 120 }}>
          <div className="z">
            {/* The four things to do, then what has been going on; the rest follows. */}
            <div className="court-do" role="group" aria-label={t('courtyard.do')}>
              {share.map(({ key, icon, go }) => (
                <button key={key} type="button" data-testid={key === 'call' ? 'calls.tile' : `courtyard.${key}`} className={key === 'call' ? `do-call ${calling ? 'live-now' : ''}` : undefined}
                  onClick={go}>
                  <span className="tl">{icon}{key === 'chat' && unread > 0 && <b className="dot-new pop" aria-hidden="true">{unread > 9 ? '9+' : unread}</b>}</span>
                  <span>{t(`courtyard.do_${key}`)}</span>
                </button>
              ))}
            </div>
            <div className="st in" style={{ marginTop: 14, '--d': 4 } as React.CSSProperties}>
              {group.has_elder && <WouldLike group={id} />}
              <Today group={id} name={group.name} quest={quest} />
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
            <Recent group={id} />
          </div>
        </div>
      </div>
      <Hd title={<Switcher name={group.name} id={id} plants={plants ?? []} />} back="/" clear={!scrolled} right={
        <button type="button" className="rd" aria-label={t('courtyard.settings')} data-testid="courtyard.settings" onClick={() => navigate(`/g/${id}/people`)}><I.gear /></button>
      } />
      {ringElder && elder && <RingElder group={id} elder={elder} onClose={() => setRingElder(false)} />}
      {calm && plant && <Tour group={group} alone={alone} />}
    </>
  )
}
