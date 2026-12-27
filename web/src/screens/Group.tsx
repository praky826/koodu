/** One group: its plant, today's ways to keep in touch, new photos and the people. */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../api'
import { useMe } from '../auth'
import { emit, on } from '../bus'
import { Slot } from '../features'
import { expectContact, playContact, usePlants } from '../features/plant/store'
import { elderTime, nextQuest, useQuests, type Elder } from '../features/tasks/quests'
import { useT } from '../i18n'
import { useLoad, useSync } from '../live'
import { marked, stateOf, type ContactKind, type TulsiState } from '../tulsi'
import { toast } from '../ui'
import { I } from '../ui/icons'
import { PlantStage, type PlantHandle } from '../ui/plant/stage'
import { Hd, Li } from '../ui/screen'

/** The state word, the water and what they mean. */
function Status({ plant }: { plant: TulsiState }) {
  const t = useT()
  const navigate = useNavigate()
  const { water, quiet, stage } = plant
  const state = stateOf(water)
  const days = quiet === 1 ? t('ui.common.day_one') : t('ui.common.days', { n: quiet })
  // A group that has never had a contact has not been in touch today either.
  const never = plant.pots.length <= 1 && !plant.pots[0]?.g
  const line =
    quiet === 0
      ? never
        ? ''
        : t(water >= 70 ? 'ui.state.today_fresh' : 'ui.state.today_low')
      : t(`ui.state.quiet_${state.key}`, { days })
  return (
    <>
      <div className="rw" style={{ gap: 8 }}>
        <h1 className="g" style={{ color: state.ink }}>{t(`ui.state.${state.key}`)}</h1>
        <button type="button" data-testid="plant.tile" style={{ minHeight: 52, color: 'var(--go)', fontWeight: 650 }}
          onClick={() => navigate(`/g/${plant.group_id}/plant`)}>
          {t('ui.state.how')}
        </button>
      </div>
      <div className="br" aria-hidden="true">
        <i style={{ width: `${Math.max(water, 3)}%`, background: state.bar }} />
      </div>
      {line && <p style={{ marginTop: 10 }}>{line}</p>}
      {water >= 40 && (
        <p style={{ marginTop: 4 }}>{t(`core.stage.${stage}`)}. {t(`ui.state.next_${stage}`)}</p>
      )}
    </>
  )
}

export function Group() {
  const t = useT()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const me = useMe()
  const sync = useSync()
  const now = sync?.world.now
  const { data: group, error } = useLoad<GroupWithMembers>(`/groups/${id}`, ['plant', 'elder', 'wrapped'])
  const { data: elder } = useLoad<Elder>(`/groups/${id}/elder`, ['elder'])
  const quest = nextQuest(useQuests(id).data)

  // A contact made on another screen, or heard about on the bus. Each is played once.
  const [pending, setPending] = useState<{ kind: ContactKind; delay: number } | null>(() => {
    const kind = (location.state as { contact?: ContactKind } | null)?.contact
    if (kind) expectContact(id)
    return kind ? { kind, delay: 600 } : null
  })
  const plant = usePlants()?.find((p) => p.group_id === id)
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
    if (!played) return
    const { before, after, had, apply } = played
    const said =
      after.pots.length > before.pots.length
        ? t('ui.state.said_pot')
        : had
          ? t('ui.state.said_again')
          : t(`ui.state.said_${kind}`, { group: group.name, name: elder?.name ?? '' })
    const later = (run: () => void, ms: number) => timers.current.push(setTimeout(run, ms))
    later(() => stage.current?.play(kind), delay)
    later(() => toast(said), apply)
    if (after.stage > before.stage) later(() => navigate(`/g/${id}/grow`), delay + 4600)
  }, [pending, ready]) // eslint-disable-line react-hooks/exhaustive-deps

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
  const grows = (done: boolean, key: string) =>
    done ? (
      <em>{t('ui.common.done_today')}</em>
    ) : (
      <em style={{ color: 'var(--mute)', fontWeight: 500 }}>{t(key)}</em>
    )
  const hasElder = !!elder && elder.status !== 'none'
  const others = group.members.filter((p) => p.id !== me.id).map((p) => p.name)

  return (
    <>
      {plant && <PlantStage pose={{ h: 400, y: 292, s: 158, live: 1 }} group={plant} scroll={scroll} handle={stage} />}
      <div className="scr" ref={scroll} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 330)}>
        <div style={{ height: 'calc(var(--ky) * 392px)' }} />
        <div className="sheet">
          <div className="z">
            {plant && <Status plant={plant} />}
            <h2 style={{ margin: '26px 0 0' }}>{t('ui.group.keep')}</h2>
            <p className="sm">{t('ui.group.enough')}</p>
            <Li icon={<I.vid />} testid="calls.tile" title={t('ui.group.call', { group: group.name })}
              sub={calling ? t('calls.open') : t('ui.group.call_text')}
              extra={grows(marked(id, 'call', now), 'ui.group.grows_call')}
              onClick={() => emit('open_call', { group_id: id })} />
            <Li icon={<I.cam />} title={t('ui.group.photo')} sub={t('ui.group.photo_text')}
              extra={grows(!!plant?.mine.photo, 'ui.group.grows_photo')}
              onClick={() => navigate(`/camera?group=${id}`, { state: { from: `/g/${id}` } })} />
            <Li icon={<I.chk />} testid="tasks.tile" title={t('ui.group.quest')}
              sub={quest ? t(`task.${quest.task_id}.title`) : ''}
              extra={grows(!!plant?.mine.task, 'ui.group.grows_task')}
              to={`/g/${id}/quest`} />
            {hasElder ? (
              <Li icon={<I.call />} testid="elder.tile" title={t('ui.group.ajji', { name: elder.name })}
                sub={t('ui.group.ajji_text', { time: elderTime(t, elder.hour) })}
                extra={grows(marked(id, 'elder', now), 'ui.group.grows_elder')}
                to={`/g/${id}/ajji`} />
            ) : (
              elder && group.type === 'family' && (
                <Li icon={<I.call />} testid="elder.tile" title={t('ui.ajji.add')} to={`/g/${id}/ajji`} />
              )
            )}
            <h2 style={{ margin: '28px 0 0' }}>{t('ui.group.new_photos')}</h2>
            <Slot name="group" group={group} />
            <h2 style={{ margin: '28px 0 0' }}>{t('ui.group.in_group')}</h2>
            <Li icon={<I.users />}
              title={group.members.length === 1 ? t('ui.group.people_one') : t('ui.group.people', { n: group.members.length })}
              sub={others.length ? t('ui.group.and_you', { names: others.join(', ') }) : t('ui.common.you')}
              to={`/g/${id}/people`} />
          </div>
        </div>
      </div>
      <Hd title={group.name} back="/" clear={!scrolled} />
    </>
  )
}
