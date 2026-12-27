/** Home: your people's courtyards, what you missed, and one thing worth doing now. */
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, type Group } from '../api'
import { useMe } from '../auth'
import { usePlants } from '../features/plant/store'
import type { VoiceList } from '../features/tasks/quests'
import { useT } from '../i18n'
import { useHint, useLoad, useSync } from '../live'
import type { TulsiState } from '../tulsi'
import { Button, Sheet } from '../ui'
import { I } from '../ui/icons'
import { Mini } from '../ui/plant/stage'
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

/** The one thing worth a look now, if there is any. */
function Waiting({ quests, plants }: { quests?: { group_id: string; title: string; state: string }[]; plants: TulsiState[] }) {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const now = useSync()?.world.now
  const messages = useMessages()
  const { data: wraps } = useLoad<Wrap[]>('/wraps', ['wrapped'])
  const { data: voice } = useLoad<VoiceList>('/voice', ['inbox'])
  if (!now) return null
  const quietOf = (id: string) => plants.find((p) => p.group_id === id)?.quiet ?? 0

  const at = new Date(now)
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: me.tz }).format(at))
  const message = messages.find(
    (m) => at.getTime() - new Date(m.sent_at).getTime() < DAY_MS && localStorage.getItem(`koodu_elder_heard_${m.id}`) === null,
  )
  const wrap = wraps?.find((w) => w.ready && localStorage.getItem(`koodu_wrap_seen_${w.group_id}_${w.week_start}`) === null)
  const note = voice?.received.find((n) => n.is_new)
  // A courtyard with fewer things going on is where a small nudge helps most.
  const quest = quests?.filter((q) => q.state === 'open').sort((a, b) => quietOf(b.group_id) - quietOf(a.group_id))[0]
  const one = message
    ? { icon: <I.call />, title: t('courtyard.note_elder', { name: message.elder_name }), text: t('courtyard.note_elder_text'), to: `/g/${message.group_id}/ajji` }
    : note
      ? { icon: <I.mic />, title: t('courtyard.note_voice', { name: note.from.name }), text: note.title, to: `/memories/note/${note.id}` }
      : wrap
        ? { icon: <I.gift />, title: t('courtyard.note_wrap', { group: wrap.name }), text: t('courtyard.note_wrap_text'), to: `/g/${wrap.group_id}/wrapped` }
        : hour === 16
          ? { icon: <I.cup />, title: t('courtyard.note_chai'), text: t('courtyard.note_chai_text'), to: '/moments/new' }
          : quest
            ? { icon: <I.leaf />, title: quest.title, text: t('courtyard.note_quest', { group: plants.find((p) => p.group_id === quest.group_id)?.name ?? '' }), to: `/quest/${quest.group_id}` }
            : null
  if (!one) return null
  return (
    <button type="button" className="cd rw" style={{ background: 'var(--c2)', width: '100%' }} data-testid="home.waiting" onClick={() => navigate(one.to)}>
      <span className="tl clay">{one.icon}</span>
      <span className="g">
        <b style={{ display: 'block' }}>{one.title}</b>
        <span className="mu sm">{one.text}</span>
      </span>
      <I.go />
    </button>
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

type News = { fresh: number; calling: boolean; quest?: { title: string; lang: string } }

/** The most useful true thing about this courtyard now, and never the same filler on each. */
function line(t: ReturnType<typeof useT>, plant: TulsiState, { fresh, calling, quest }: News) {
  if (calling) return t('courtyard.call_open')
  if (fresh) return fresh === 1 ? t('courtyard.line_moment') : t('courtyard.line_moments', { n: fresh })
  if (quest) return t('courtyard.line_quest', { title: quest.title })
  if (plant.pots.length <= 1 && !plant.pots[0]?.g) return t('courtyard.line_new')
  return plant.quiet === 0 ? t('courtyard.line_today') : t(`plant.now_${plant.stage}`)
}

function Card({ plant, d, news }: { plant: TulsiState; d: number; news: News }) {
  const t = useT()
  const navigate = useNavigate()
  const fresh = news.fresh > 0 || news.calling
  return (
    <button type="button" className="yard in" style={{ '--d': d } as React.CSSProperties} data-testid="core.group" data-species={plant.species}
      onClick={() => navigate(`/g/${plant.group_id}`)}>
      <Mini plant={plant} w="42%" h="100%" bare testid="plant.mini" />
      <span className="yard-words">
        <span className="mu sm">{t(`core.${plant.type}`)} · {plant.count === 1 ? t('courtyard.people_one') : t('courtyard.people', { n: plant.count })}</span>
        <b>{plant.name}</b>
        <span className="yard-plant">{t(plant.blooming ? 'plant.is_bloom' : `plant.is_${plant.stage}`, { plant: t(`plant.${plant.species}.name`) })}</span>
        <span className={`home-line ${fresh ? 'on' : ''}`}>
          {fresh && <i className="new-dot" />} {line(t, plant, news)}
        </span>
      </span>
    </button>
  )
}

type Missed = { kind: 'memory' | 'moments' | 'bloom' | 'stage'; group_id: string; group: string; name?: string; ref?: string; voice?: boolean; n?: number }
const AWAY = 'koodu_away_since'

/** At most four lines about what happened since they last put this away. */
function Away({ plants }: { plants: TulsiState[] }) {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const key = `${AWAY}_${me.id}`
  const [since, setSince] = useState(() => localStorage.getItem(key))
  const { data } = useLoad<{ now: string; items: Missed[] }>(`/away${since ? `?since=${encodeURIComponent(since)}` : ''}`)
  if (!data?.items.length) return null
  const away = () => {
    localStorage.setItem(key, data.now)
    setSince(data.now)
  }
  const kind = (id: string) => t(`plant.${plants.find((p) => p.group_id === id)?.species ?? 'tulsi'}.name`)
  const say = (m: Missed) => {
    if (m.kind === 'memory') return t(m.voice ? 'courtyard.away_voice' : 'courtyard.away_memory', { name: m.name ?? '' })
    if (m.kind === 'moments') return m.n === 1 ? t('courtyard.line_moment') : t('courtyard.line_moments', { n: m.n ?? 0 })
    return t(m.kind === 'bloom' ? 'courtyard.away_bloom' : 'courtyard.away_stage', { plant: kind(m.group_id) })
  }
  const go = (m: Missed) =>
    navigate(m.kind === 'memory' ? `/memories/${m.ref}` : m.kind === 'moments' ? `/moments/g/${m.group_id}` : `/g/${m.group_id}/plant`)
  const ICON = { memory: I.mic, moments: I.cam, bloom: I.leaf, stage: I.pot }
  return (
    <section className="cd away" data-testid="home.away" aria-label={t('courtyard.away')}>
      <div className="rw">
        <h3 className="g">{t('courtyard.away')}</h3>
        <button type="button" className="chip" data-testid="home.away-dismiss" onClick={away}>{t('courtyard.away_done')}</button>
      </div>
      {data.items.map((m, i) => {
        const Icon = ICON[m.kind]
        return (
          <button key={i} type="button" className="away-line" onClick={() => go(m)}>
            <Icon />
            <span className="g"><b>{say(m)}</b> <span className="mu sm">{m.group}</span></span>
          </button>
        )
      })}
    </section>
  )
}

export function Home() {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const plants = usePlants()
  const calls = useSync()?.calls
  const { data: moments } = useLoad<{ id: string; new: number }[]>('/moments', ['plant'])
  const { data: quests } = useLoad<{ group_id: string; title: string; lang: string; state: string }[]>('/quests/today', ['plant'])
  const newsOf = (id: string): News => ({
    fresh: moments?.find((m) => m.id === id)?.new ?? 0,
    calling: calls?.includes(id) ?? false,
    quest: quests?.find((q) => q.group_id === id && (q.state === 'open' || q.state === 'doing')),
  })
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
        <span><b>{t('courtyard.create')}</b><span className="mu sm">{t('courtyard.create_text')}</span></span>
      </button>
      <button type="button" className="big-choice" data-testid="home.join" onClick={() => setOpen('join')}>
        <span className="tl"><I.link /></span>
        <span><b>{t('courtyard.join')}</b><span className="mu sm">{t('courtyard.join_text')}</span></span>
      </button>
    </div>
  )
  return (
    <>
      <div className="scr" style={{ padding: 'calc(var(--sb) + 14px) 18px 120px', '--col': '1080px' } as React.CSSProperties}>
        <div className="z">
          <div className="rw" style={{ marginBottom: 18 }}>
            <span className="g">
              <h1>{me.name ? t('courtyard.hello', { name: me.name }) : t('courtyard.hello_plain')}</h1>
              <p style={{ marginTop: 6 }}>{t(plants?.length ? 'courtyard.hello_text' : 'courtyard.empty')}</p>
            </span>
            {!!plants?.length && (
              <button type="button" className="home-add" aria-label={t('courtyard.add')} data-testid="home.add" onClick={() => setOpen('add')}>
                <I.plus />
              </button>
            )}
          </div>
          {!plants ? (
            <div className="cols yards" aria-busy="true">
              <div className="skel" style={{ minHeight: 190 }} />
              <div className="skel" style={{ minHeight: 190 }} />
            </div>
          ) : plants.length ? (
            <>
              <Away plants={plants} />
              <Waiting quests={quests} plants={plants} />
              <h2 style={{ margin: '24px 0 12px' }}>{t('courtyard.mine')}</h2>
              <div className="cols yards">
                {plants.map((plant, d) => <Card key={plant.group_id} plant={plant} d={d} news={newsOf(plant.group_id)} />)}
              </div>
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
