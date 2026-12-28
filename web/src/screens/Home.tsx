/** Home: your people's courtyards, what you missed, and one thing worth doing now. */
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, type Group } from '../api'
import { useMe } from '../auth'
import { WhoToRing } from '../features/calls/Who'
import { useUnread } from '../features/journal/unread'
import { usePlants } from '../features/plant/store'
import type { VoiceList } from '../features/tasks/quests'
import { useT } from '../i18n'
import { useHint, useLoad, useSync } from '../live'
import type { TulsiState } from '../tulsi'
import { wordOf } from '../tulsi'
import { Button, Sheet } from '../ui'
import { I } from '../ui/icons'
import { useSlide } from '../ui/motion'
import { Mini } from '../ui/plant/stage'
import { Top } from '../ui/screen'
import './entry.css'

type Wrap = { group_id: string; name: string; week_start: string | null; ready: boolean }
type Message = { id: string; group_id: string; elder_name: string; sent_at: string }
const DAY_MS = 24 * 60 * 60 * 1000

/** Grandparents' messages this person has not heard here. Only the server's last day of them is shown. */
function useMessages() {
  const [messages, setMessages] = useState<Message[]>([])
  const [again, setAgain] = useState(0)
  const { data: groups } = useLoad<Group[]>('/groups', ['elder'])
  const ids = groups?.filter((g) => g.has_elder).map((g) => g.id).join() ?? ''
  useHint((hint) => {
    if (hint.type === 'poll' || hint.type === 'elder' || hint.type === 'snaps') setAgain((n) => n + 1)
  })
  useEffect(() => {
    let gone = false
    const load = async (id: string) => {
      const { items } = await api<{ items: (Omit<Message, 'group_id'> & { kind: string })[] }>('GET', `/groups/${id}/snaps`)
      return items.filter((item) => item.kind === 'elder').map((note) => ({ ...note, group_id: id }))
    }
    void Promise.all(ids.split(',').filter(Boolean).map((id) => load(id).catch(() => []))).then(
      (found) => gone || setMessages(found.flat()),
    )
    return () => {
      gone = true
    }
  }, [ids, again])
  return messages
}

/** One thing that might be nice now, under the courtyards. Never more than one. */
function Suggestion({ quests, plants }: { quests?: { group_id: string; title: string; state: string; action: string }[]; plants: TulsiState[] }) {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const now = useSync()?.world.now
  if (!now) return null
  const quietOf = (id: string) => plants.find((p) => p.group_id === id)?.quiet ?? 0
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: me.tz }).format(new Date(now)))
  // One that ends in talking to somebody comes first; then the quieter courtyard.
  const calls = (q: { action: string }) => Number(q.action === 'call')
  const quest = quests?.filter((q) => q.state === 'open').sort((a, b) => calls(b) - calls(a) || quietOf(b.group_id) - quietOf(a.group_id))[0]
  const one =
    hour === 16
      ? { icon: <I.cup />, title: t('courtyard.note_chai'), text: t('courtyard.note_chai_text'), to: '/moments/new' }
      : quest
        ? { icon: <I.leaf />, title: quest.title, text: t('courtyard.note_quest', { group: plants.find((p) => p.group_id === quest.group_id)?.name ?? '' }), to: `/quest/${quest.group_id}` }
        : null
  if (!one) return null
  return (
    <section>
      <div className="sec"><h2>{t('courtyard.suggest')}</h2></div>
      <button type="button" className="li" data-testid="home.waiting" onClick={() => navigate(one.to)}>
        <span className="tl">{one.icon}</span>
        <span className="g"><b>{one.title}</b><span className="mu sm">{one.text}</span></span>
        <span className="go"><I.go /></span>
      </button>
    </section>
  )
}

/** Takes the whole link, or only its last part. */
export function JoinSheet({ onClose }: { onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const join = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const link = String(new FormData(event.currentTarget).get('link')).trim()
    const token = link.replace(/\/+$/, '').match(/(?:\/join\/|^)([\w-]+)$/)?.[1]
    if (token) navigate(`/join/${token}`)
    else setError('errors.invite')
  }
  return (
    <Sheet title={t('courtyard.join')} onClose={onClose}>
      <form onSubmit={join} className="stack">
        <label>
          {t('courtyard.join_hint')}
          <input type="text" name="link" required autoComplete="off" autoCapitalize="none" />
        </label>
        {error && <p role="alert" className="error">{t(error)}</p>}
        <Button type="submit">{t('courtyard.join')}</Button>
      </form>
    </Sheet>
  )
}

/** What is new to this person in one courtyard. `notice`: the first line the bell has for it. */
type News = { fresh: number; calling: boolean; messages: number; notice?: string }
const isNew = (news: News) => news.calling || news.fresh > 0 || news.messages > 0 || !!news.notice

/** Something new or changed in this courtyard, or nothing at all. */
function line(t: ReturnType<typeof useT>, plant: TulsiState, { fresh, calling, messages, notice }: News) {
  if (calling) return t('courtyard.call_open')
  if (fresh) return fresh === 1 ? t('courtyard.line_moment') : t('courtyard.line_moments', { n: fresh })
  if (messages) return messages === 1 ? t('journal.new_messages_one') : t('journal.new_messages', { n: messages })
  if (notice) return notice
  if (plant.vitality !== 'active') return t(`plant.v_${plant.recovering ? 'back' : wordOf(plant.vitality)}`)
  if (plant.pots.length <= 1 && !plant.pots[0]?.g) return t('courtyard.line_new')
  return ''
}

function Card({ plant, d, news }: { plant: TulsiState; d: number; news: News }) {
  const t = useT()
  const navigate = useNavigate()
  const fresh = isNew(news)
  const said = line(t, plant, news)
  return (
    <button type="button" className={`yard in ${fresh ? 'glow' : ''}`} data-id={plant.group_id} style={{ '--d': d } as React.CSSProperties} data-testid="core.group" data-species={plant.species}
      onClick={() => navigate(`/g/${plant.group_id}`)}>
      <Mini plant={plant} w="42%" h="100%" bare testid="plant.mini" />
      <span className="yard-words">
        <b>{plant.name}</b>
        <span className="yard-plant">{plant.count === 1 ? t('courtyard.people_one') : t('courtyard.people', { n: plant.count })} · {t('courtyard.stage_line', { plant: t(`plant.${plant.species}.name`), stage: t(`core.stage.${plant.stage}`).toLocaleLowerCase() })}</span>
        {said && (
          <span className={`home-line ${fresh ? 'on' : ''}`}>
            {fresh && <i className="new-dot" />} {said}
          </span>
        )}
      </span>
    </button>
  )
}

type Missed = { kind: 'joined' | 'memory' | 'moments' | 'bloom' | 'stage'; group_id: string; group: string; name?: string; ref?: string; voice?: boolean; n?: number }
const AWAY = 'koodu_away_since'

/** `group`: the courtyard it belongs to; without one it was sent to this person alone. */
type Line = { key: string; group?: string; icon: ReactNode; title: string; text: string; to: string }

/** What people sent this person, and what happened since they last put it away. What has been
 *  put away is known only to this browser. */
function useNotices(plants: TulsiState[]) {
  const t = useT()
  const me = useMe()
  const now = useSync()?.world.now
  const key = `${AWAY}_${me.id}`
  const [since, setSince] = useState(() => localStorage.getItem(key))
  const [gone, setGone] = useState<string[]>(() => JSON.parse(localStorage.getItem(`${key}_lines`) ?? '[]'))
  const { data } = useLoad<{ now: string; items: Missed[] }>(`/away${since ? `?since=${encodeURIComponent(since)}` : ''}`)
  const { data: wraps } = useLoad<Wrap[]>('/wraps', ['wrapped'])
  const { data: voice } = useLoad<VoiceList>('/voice', ['inbox'])
  const messages = useMessages()
  const kind = (id: string) => t(`plant.${plants.find((p) => p.group_id === id)?.species ?? 'tulsi'}.name`)
  const at = now ? new Date(now).getTime() : 0
  const say = (m: Missed) => {
    if (m.kind === 'joined') return t('courtyard.away_joined', { name: m.name ?? '' })
    if (m.kind === 'memory') return t(m.voice ? 'courtyard.away_voice' : 'courtyard.away_memory', { name: m.name ?? '' })
    if (m.kind === 'moments') return m.n === 1 ? t('courtyard.line_moment') : t('courtyard.line_moments', { n: m.n ?? 0 })
    return t(m.kind === 'bloom' ? 'courtyard.away_bloom' : 'courtyard.away_stage', { plant: kind(m.group_id) })
  }
  const ICON = { joined: <I.call />, memory: <I.mic />, moments: <I.cam />, bloom: <I.leaf />, stage: <I.pot /> }
  const ready = (wraps ?? []).filter((w) => {
    const seen = localStorage.getItem(`koodu_wrap_seen_${w.group_id}_${w.week_start}`) !== null
    return w.ready && !seen && !gone.some((line) => line.split('|').includes(`wrap ${w.group_id} ${w.week_start}`))
  })
  const lines: Line[] = [
    ...messages
      .filter((m) => at - new Date(m.sent_at).getTime() < DAY_MS && localStorage.getItem(`koodu_elder_heard_${m.id}`) === null)
      .map((m) => ({ key: `elder ${m.id}`, group: m.group_id, icon: <I.call />, title: t('courtyard.note_elder', { name: m.elder_name }), text: '', to: `/g/${m.group_id}/ajji` })),
    ...(voice?.received ?? [])
      .filter((n) => n.is_new)
      .map((n) => ({ key: `voice ${n.id}`, icon: <I.mic />, title: t('courtyard.note_voice', { name: n.from.name }), text: n.title, to: `/memories/note/${n.id}` })),
    // Every courtyard's wrap comes on the same day: one line for them all.
    ...(ready.length > 1
      ? [{ key: ready.map((w) => `wrap ${w.group_id} ${w.week_start}`).join('|'), icon: <I.gift />, title: t('courtyard.note_wraps', { n: ready.length }), text: '', to: '/wraps' }]
      : ready.map((w) => ({ key: `wrap ${w.group_id} ${w.week_start}`, group: w.group_id, icon: <I.gift />, title: t('courtyard.note_wrap', { group: w.name }), text: '', to: `/g/${w.group_id}/wrapped` }))),
    ...(data?.items ?? []).map((m) => ({
      key: '', group: m.group_id, icon: ICON[m.kind], title: say(m), text: '',
      to: m.kind === 'joined' ? `/g/${m.group_id}/people` : m.kind === 'memory' ? `/memories/${m.ref}` : m.kind === 'moments' ? `/moments/g/${m.group_id}` : `/g/${m.group_id}/plant`,
    })),
  ].filter((line) => !gone.includes(line.key))
  const seen = () => {
    if (data) {
      localStorage.setItem(key, data.now)
      setSince(data.now)
    }
    const all = [...gone, ...lines.map((line) => line.key).filter(Boolean)].slice(-60)
    localStorage.setItem(`${key}_lines`, JSON.stringify(all))
    setGone(all)
  }
  return { lines, seen, ready: !!data }
}

/** The bell: the notices courtyard by courtyard, in the order of the courtyards below. */
function Bell({ plants, lines, seen }: { plants: TulsiState[]; lines: Line[]; seen: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const sections = [
    ...plants.map((p) => ({ id: p.group_id, name: p.name, lines: lines.filter((line) => line.group === p.group_id) })),
    { id: 'you', name: t('courtyard.bell_you'), lines: lines.filter((line) => !plants.some((p) => p.group_id === line.group)) },
  ].filter((section) => section.lines.length)
  return (
    <>
      <button type="button" className={`home-add home-bell ${lines.length ? 'ring' : ''}`} data-testid="home.bell" onClick={() => setOpen(true)}
        aria-label={lines.length ? `${t('courtyard.bell')}: ${t('courtyard.away_n', { n: lines.length })}` : t('courtyard.bell')}>
        <I.bell />
        {lines.length > 0 && <b aria-hidden="true">{lines.length > 9 ? '9+' : lines.length}</b>}
      </button>
      {open && (
        <Sheet x title={t('courtyard.bell')} onClose={() => setOpen(false)}>
          <div className="away" data-testid="home.away">
            {!sections.length && <p>{t('courtyard.bell_none')}</p>}
            {sections.map((section) => (
              <section key={section.id} data-testid="home.away-group" aria-label={section.name}>
                <h3>{section.name}</h3>
                {section.lines.map((line, i) => (
                  <button key={i} type="button" className="away-line" onClick={() => navigate(line.to)}>
                    {line.icon}
                    <span className="g">{line.title}{line.text && <span className="mu sm"> · {line.text}</span>}</span>
                    <I.go />
                  </button>
                ))}
              </section>
            ))}
            {lines.length > 0 && <Button variant="ghost" style={{ marginTop: 12 }} data-testid="home.away-dismiss" onClick={seen}><I.chk />{t('courtyard.away_done')}</Button>}
          </div>
        </Sheet>
      )}
    </>
  )
}

export function Home() {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const plants = usePlants()
  const calls = useSync()?.calls
  const { data: moments } = useLoad<{ id: string; new: number }[]>('/moments', ['plant'])
  const { data: quests } = useLoad<{ group_id: string; title: string; lang: string; state: string; action: string }[]>('/quests/today', ['plant'])
  const ids = useMemo(() => plants?.map((p) => p.group_id), [plants])
  const unread = useUnread(ids)
  const { lines, seen, ready } = useNotices(plants ?? [])
  const newsOf = (id: string): News => ({
    fresh: moments?.find((m) => m.id === id)?.new ?? 0,
    calling: calls?.includes(id) ?? false,
    messages: unread?.[id] ?? 0,
    notice: lines.find((line) => line.group === id)?.title,
  })
  // Those with something new first; otherwise the order they always have. The cards wait a
  // moment for the news, so that they do not change places just after they appear.
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), 1500)
    return () => clearTimeout(timer)
  }, [])
  const known = waited || (!!moments && !!unread && ready)
  const sorted = known && plants ? [...plants].sort((a, b) => Number(isNew(newsOf(b.group_id))) - Number(isNew(newsOf(a.group_id)))) : undefined
  const slide = useSlide(sorted?.map((p) => p.group_id).join() ?? '')
  // Someone who tapped "Create" or "Join" before signing up lands here to do it.
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<'add' | 'join' | null>(params.get('account') === 'join' ? 'join' : null)
  useEffect(() => {
    if (params.has('account')) setParams({}, { replace: true })
  }, [params, setParams])

  const choices = (
    <div className="two">
      <button type="button" className="big-choice" data-testid="home.create" onClick={() => navigate('/new')}>
        <span className="tl"><I.plus /></span>
        <b>{t('courtyard.create')}</b>
      </button>
      <button type="button" className="big-choice" data-testid="home.join" onClick={() => setOpen('join')}>
        <span className="tl"><I.link /></span>
        <b>{t('courtyard.join')}</b>
      </button>
    </div>
  )
  return (
    <>
      <div className="scr" style={{ padding: 'var(--sb) 20px 120px', '--col': '1080px' } as React.CSSProperties}>
        <div className="z">
          <Top className="greet" title={me.name ? t('courtyard.hello', { name: me.name }) : t('courtyard.hello_plain')}>
            {!!plants?.length && <Bell plants={sorted ?? plants} lines={lines} seen={seen} />}
            {!!plants?.length && (
              <button type="button" className="home-add" aria-label={t('courtyard.add')} data-testid="home.add" onClick={() => setOpen('add')}>
                <I.plus />
              </button>
            )}
          </Top>
          {plants?.length === 0 && <p style={{ margin: '4px 0 18px' }}>{t('courtyard.empty')}</p>}
          {!plants || (plants.length > 0 && !sorted) ? (
            <div className="cols yards" aria-busy="true">
              <div className="skel" style={{ minHeight: 190 }} />
              <div className="skel" style={{ minHeight: 190 }} />
            </div>
          ) : plants.length ? (
            <>
              <WhoToRing />
              <h2 style={{ margin: '26px 0 14px' }}>{t('courtyard.mine')}</h2>
              <div className="cols yards" ref={slide}>
                {sorted!.map((plant, d) => <Card key={plant.group_id} plant={plant} d={d} news={newsOf(plant.group_id)} />)}
              </div>
              <Suggestion quests={quests} plants={plants} />
            </>
          ) : (
            choices
          )}
          <div data-home-end />
        </div>
      </div>
      {open === 'add' && <Sheet title={t('courtyard.add')} onClose={() => setOpen(null)}>{choices}</Sheet>}
      {open === 'join' && <JoinSheet onClose={() => setOpen(null)} />}
    </>
  )
}
