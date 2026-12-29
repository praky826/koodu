/** One courtyard: its plant, calling and three things to share, one card for today, what
 *  happened lately. Its people, the grandparent and its settings are behind the button at the top right. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../api'
import { on } from '../bus'
import type { ElderCard } from '../features/elder/types'
import { RingElder } from '../features/calls/RingElder'
import { WouldLike } from '../features/calls/Who'
import { Today } from '../features/courtyard/Today'
import { Tour } from '../features/courtyard/Tour'
import { Recent } from '../features/journal/Recent'
import { useUnread } from '../features/journal/unread'
import { KindDay } from '../features/plant/KindDay'
import { expectContact, growNow, playContact, usePlants } from '../features/plant/store'
import { useQuest } from '../features/quest/quest'
import { useT } from '../i18n'
import { useHint, useLoad } from '../live'
import { type ContactKind, type TulsiState } from '../tulsi'
import { Button, Sheet } from '../ui'
import { I } from '../ui/icons'
import { Mini, PlantStage, type PlantHandle } from '../ui/plant/stage'
import { calmNow } from '../ui/motion'
import { Hd, Li, Missing, Scr, Wait } from '../ui/screen'
import { useYardTime } from '../ui/Yard'
import { useGroupCall } from './useGroupCall'
import { useYardScroll } from './useYardScroll'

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
          <div className="list on-sheet">
            {plants.map((p) => (
              <button key={p.group_id} type="button" className={`li court-one ${p.group_id === id ? 'here' : ''}`} aria-current={p.group_id === id}
                onClick={() => { setOpen(false); if (p.group_id !== id) navigate(`/g/${p.group_id}`) }}>
                <Mini plant={p} w={60} h={64} />
                <span className="g">
                  <b>{p.name}</b>
                  <span className="mu sm"><KindDay plant={p} /></span>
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
  const mood = useYardTime()
  const load = useLoad<GroupWithMembers>(`/groups/${id}`, ['plant', 'elder', 'wrapped'])
  const { data: group } = load
  const { call, calling, alone, sheet } = useGroupCall(group)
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
  const { scroll, onScroll, covered } = useYardScroll()
  /** After a contact made here: the sheet makes room under the plant, for these words. */
  const [said, setSaid] = useState<string>()
  const [aside, setAside] = useState(0)
  const saying = useRef<HTMLDivElement>(null)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const [unasked, setUnasked] = useState(() => localStorage.getItem(`koodu_plant_asked_${id}`) !== null)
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
    const what = kind === 'snap' || kind === 'instant' ? 'photo' : kind === 'task' ? 'quest' : kind
    const words = t(newborn ? 'courtyard.said_first' : `courtyard.said_${what}`, { group: group.name, name: elder?.name ?? '' })
    const later = (run: () => void, ms: number) => timers.current.push(setTimeout(run, ms))
    scroll.current?.scrollTo({ top: 0 })
    later(() => setAside(130), Math.min(delay, 250))
    if (kind === 'call')
      void growNow(id, calmNow() ? 0 : 1000).then((grew) => {
        if (grew) stage.current?.swell()
        setSaid(grew ? words : t('ui.call.good'))
      })
    else {
      playContact(id, kind, delay)
      // After a quest the plant has its rain (Rain.tsx); these are only its words.
      later(() => stage.current?.play(kind), delay)
      later(() => setSaid(words), delay)
    }
  }, [pending, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // More room for longer words. They stay until the next tap, scroll or key, which also does what
  // it would have done.
  useLayoutEffect(() => {
    if (said) setAside(Math.max(130, saying.current!.firstElementChild!.clientHeight + 48))
  }, [said])
  useEffect(() => {
    if (!said) return
    const end = () => {
      if (document.querySelector('dialog[open]')) return
      setSaid(undefined)
      setAside(0)
    }
    const signs = ['click', 'wheel', 'touchmove', 'keydown'] as const
    signs.forEach((sign) => window.addEventListener(sign, end, { passive: true }))
    return () => signs.forEach((sign) => window.removeEventListener(sign, end))
  }, [said])

  // The server says when a stage is reached; the new stage then gets its own screen, once what
  // is on this one has ended.
  const reached = useRef<number>(undefined)
  const now = plant?.stage
  useEffect(() => {
    if (now === undefined) return
    const before = reached.current
    reached.current = now
    if (before === undefined || now <= before) return
    // Under the rain or a sheet it waits, and then leaves time to read what is said here.
    let waited = false
    const go = () => {
      const under = !!document.querySelector('dialog[open]')
      if (under || waited) timers.current.push(setTimeout(go, under ? 500 : 3000))
      else navigate(`/g/${id}/grow`)
      waited = under
    }
    timers.current.push(setTimeout(go, calmNow() ? 1600 : 3200))
  }, [now, id, navigate])

  useEffect(() => {
    const list = timers.current
    return () => list.forEach(clearTimeout)
  }, [])

  if (!group) return <><Hd title="" back="/" /><Scr><Wait load={load} heights={[230, 60, 96, 120]} /></Scr></>

  const first = plant && !plant.chosen && group.is_creator && !unasked
  // At most one thing here is in the colour of calling: a grandparent who asked comes first.
  const asked = group.has_elder && !!elder?.wants_call
  const share = [
    { key: 'moment', icon: <I.cam />, word: t('journal.chip_photo'), to: `/moments/new?g=${id}` },
    { key: 'memory', icon: <I.mic />, word: t('memories.one'), to: `/memories/new?g=${id}` },
    { key: 'chat', icon: <I.chat />, word: t('courtyard.chat'), to: `/g/${id}/chat` },
  ]

  return (
    <>
      {plant && <PlantStage plant={plant} mood={mood} height="42%" floor={0.7} clear={0.24} scroll={scroll} handle={stage} yard />}
      <div className="scr" ref={scroll} onScroll={onScroll}>
        <div className="yard-free" />
        <div className="court-said" ref={saying} role="status" style={{ height: aside ? aside - 20 : undefined }}>{said && <p>{said}</p>}</div>
        <div className="sheet on-yard" style={{ transform: aside ? `translateY(${aside}px)` : undefined }}>
          {plant && (
            <button key={aside ? plant.day : 0} type="button" className={`yard-pill ${aside ? 'news' : ''}`} data-testid="plant.tile" aria-description={t('courtyard.how')} onClick={() => navigate(`/g/${id}/plant`)}>
              <I.leaf /><KindDay plant={plant} />
            </button>
          )}
          <div className="z">
            {alone && (
              <section className="court-begin">
                <h2>{t('calls.who_more')}</h2>
                <div className="list">
                  {elder?.name
                    ? !asked && <button type="button" className="li" data-testid="calls.elder" onClick={() => setRingElder(true)}><span className="tl round clay"><I.call /></span><span className="g"><b>{t('calls.call_one', { name: elder.name })}</b></span><span className="go"><I.go /></span></button>
                    : <Li icon={<span className="tl round"><I.call /></span>} title={t('calls.elder')} sub={t('calls.elder_text')} to={`/g/${id}/ajji`} />}
                  <Li icon={<span className="tl round"><I.link /></span>} title={t('calls.app')} sub={t('calls.app_text')} to={`/g/${id}/invite`} />
                </div>
              </section>
            )}
            <div className="court-do" role="group" aria-label={t('courtyard.do')}>
              {alone && !calling ? (
                <Button variant="ghost" data-testid="calls.tile" onClick={call}><I.link />{t('courtyard.invite')}</Button>
              ) : (
                <Button variant={asked && !calling ? 'ghost' : 'call'} className={asked && !calling ? 'to-ring' : ''} data-testid="calls.tile" aria-description={calling ? t('courtyard.call_open') : undefined} onClick={call}>
                  <I.vid />{t(calling ? 'calls.join' : 'courtyard.do_call')}
                </Button>
              )}
              <div className="court-three">
                {share.map(({ key, icon, word, to }) => (
                  <button key={key} type="button" data-testid={`courtyard.${key}`} aria-description={t(`courtyard.do_${key}`)} onClick={() => navigate(to)}>
                    <span className="tl round">{icon}{key === 'chat' && unread > 0 && <b className="dot-new" aria-label={t(unread === 1 ? 'journal.new_messages_one' : 'journal.new_messages', { n: unread })}>{unread > 9 ? '9+' : unread}</b>}</span>
                    <span>{word}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="st" style={{ marginTop: 16 }}>
              {group.has_elder && <WouldLike group={id} />}
              <Today group={id} name={group.name} quest={quest} />
              {first && (
                <div className="cd" data-testid="plant.ask">
                  <h3>{t('plant.ask')}</h3>
                  <p style={{ marginTop: 4 }}>{t('plant.ask_text')}</p>
                  <div className="pair" style={{ marginTop: 12 }}>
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
      <Hd title={<Switcher name={group.name} id={id} plants={plants ?? []} />} back="/" over className={covered ? 'solid' : 'scene'} right={
        <button type="button" className="rd" aria-label={t('courtyard.settings')} data-testid="courtyard.settings" onClick={() => navigate(`/g/${id}/people`)}><I.users /></button>
      } />
      {sheet}
      {ringElder && elder && <RingElder group={id} elder={elder} onClose={() => setRingElder(false)} />}
      {calm && plant && <Tour group={group} alone={alone} />}
    </>
  )
}
