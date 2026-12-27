/** My courtyards: every group and its tulsi, and at most one thing waiting for you. */
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError, type Group } from '../api'
import { useMe } from '../auth'
import { usePlants } from '../features/plant/store'
import type { VoiceList } from '../features/tasks/quests'
import { useT } from '../i18n'
import { useHint, useLoad, useSync } from '../live'
import type { TulsiState } from '../tulsi'
import { Button, Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { Mini } from '../ui/plant/stage'
import { Op } from '../ui/screen'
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
function Waiting() {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const now = useSync()?.world.now
  const messages = useMessages()
  const { data: wraps } = useLoad<Wrap[]>('/wraps', ['wrapped'])
  const { data: voice } = useLoad<VoiceList>('/voice', ['inbox'])
  if (!now) return null

  const at = new Date(now)
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: me.tz }).format(at))
  const message = messages.find(
    (m) => at.getTime() - new Date(m.sent_at).getTime() < DAY_MS && localStorage.getItem(`koodu_elder_heard_${m.id}`) === null,
  )
  const wrap = wraps?.find((w) => w.ready && localStorage.getItem(`koodu_wrap_seen_${w.group_id}_${w.week_start}`) === null)
  const note = voice?.received.find((n) => n.is_new)
  const one = message
    ? { icon: <I.call />, title: t('courtyard.note_elder', { name: message.elder_name }), text: t('courtyard.note_elder_text'), to: `/g/${message.group_id}/ajji` }
    : note
      ? { icon: <I.mic />, title: t('courtyard.note_voice', { name: note.from.name }), text: note.title, to: `/memories/note/${note.id}` }
      : wrap
        ? { icon: <I.gift />, title: t('courtyard.note_wrap', { group: wrap.name }), text: t('courtyard.note_wrap_text'), to: `/g/${wrap.group_id}/wrapped` }
        : hour === 16
          ? { icon: <I.cup />, title: t('courtyard.note_chai'), text: t('courtyard.note_chai_text'), to: '/moments/new' }
          : null
  if (!one) return null
  return (
    <button type="button" className="cd rw" style={{ background: 'var(--c2)', marginBottom: 14 }} data-testid="home.waiting" onClick={() => navigate(one.to)}>
      <span className="tl clay">{one.icon}</span>
      <span className="g">
        <b style={{ display: 'block' }}>{one.title}</b>
        <span className="mu sm">{one.text}</span>
      </span>
      <I.go />
    </button>
  )
}

function Create({ onClose }: { onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [type, setType] = useState<Group['type']>('family')
  const [busy, setBusy] = useState(false)
  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    try {
      const name = new FormData(event.currentTarget).get('name')
      const group = await api<Group>('POST', '/groups', { name, type })
      navigate(`/g/${group.id}/about?new`)
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
    }
  }
  return (
    <Sheet title={t('courtyard.create')} onClose={onClose}>
      <form onSubmit={(event) => void create(event)} className="stack">
        <label>
          {t('courtyard.name')}
          <input type="text" name="name" required maxLength={40} autoComplete="off" placeholder={t('courtyard.name_eg')} />
        </label>
        <fieldset className="stack">
          <legend style={{ fontWeight: 600, marginBottom: 6 }}>{t('courtyard.who')}</legend>
          {(['family', 'friends', 'cousins'] as const).map((key) => (
            <Op key={key} on={type === key} onClick={() => setType(key)}>{t(`core.${key}`)}</Op>
          ))}
        </fieldset>
        <Button type="submit" disabled={busy}>{t('courtyard.create')}</Button>
      </form>
    </Sheet>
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
  if (plant.blooming) return t('courtyard.line_bloom')
  if (plant.pots.length <= 1 && !plant.pots[0]?.g) return t('courtyard.line_new')
  return plant.quiet === 0 ? t('courtyard.line_today') : t(`courtyard.next_${plant.stage}`)
}

function Card({ plant, d, news }: { plant: TulsiState; d: number; news: News }) {
  const t = useT()
  const navigate = useNavigate()
  return (
    <button type="button" className="gr in" style={{ '--d': d } as React.CSSProperties} data-testid="core.group"
      onClick={() => navigate(`/g/${plant.group_id}`)}>
      <Mini group={plant} w={116} h={138} testid="plant.mini" />
      <span className="tx">
        <b>{plant.name}</b>
        <span className="mu sm">
          {t(`core.stage.${plant.stage}`)} · {plant.count === 1 ? t('courtyard.people_one') : t('courtyard.people', { n: plant.count })}
        </span>
        <span className={`home-line ${news.fresh || news.calling ? 'on' : ''}`}>{line(t, plant, news)}</span>
      </span>
    </button>
  )
}

export function Home() {
  const t = useT()
  const plants = usePlants()
  const calls = useSync()?.calls
  const { data: moments } = useLoad<{ id: string; new: number }[]>('/moments', ['plant'])
  const { data: quests } = useLoad<{ group_id: string; title: string; lang: string; state: string }[]>('/quests/today', ['plant'])
  const newsOf = (id: string): News => ({
    fresh: moments?.find((m) => m.id === id)?.new ?? 0,
    calling: calls?.includes(id) ?? false,
    quest: quests?.find((q) => q.group_id === id && (q.state === 'open' || q.state === 'doing')),
  })
  // Someone who tapped "Create a courtyard" before signing up lands here to do it.
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<'add' | 'create' | 'join' | null>(params.get('account') === 'create' ? 'create' : null)
  useEffect(() => {
    if (params.has('account')) setParams({}, { replace: true })
  }, [params, setParams])

  return (
    <>
      <div className="scr" style={{ padding: 'calc(var(--sb) + 10px) 16px 130px' }}>
        <div className="z">
          <div className="rw">
            <h1 className="g">{t('courtyard.mine')}</h1>
            {!!plants?.length && (
              <button type="button" className="home-add" aria-label={t('courtyard.add')} data-testid="home.add" onClick={() => setOpen('add')}>
                <I.plus />
              </button>
            )}
          </div>
          <p style={{ margin: '6px 0 18px' }}>{t('courtyard.mine_hint')}</p>
          <Waiting />
          {!plants ? (
            <div className="st" aria-busy="true">
              <div className="skel" style={{ minHeight: 138 }} />
              <div className="skel" style={{ minHeight: 138 }} />
            </div>
          ) : plants.length ? (
            <div className="st">
              {plants.map((plant, d) => <Card key={plant.group_id} plant={plant} d={d} news={newsOf(plant.group_id)} />)}
            </div>
          ) : (
            <div className="cd empty">
              <I.pot />
              <h2>{t('courtyard.empty_title')}</h2>
              <p style={{ marginTop: 8 }}>{t('courtyard.empty')}</p>
            </div>
          )}
          {plants && (
            <div className="st" style={{ marginTop: 18 }}>
              <Button variant={plants.length ? 'ghost' : 'primary'} data-testid="home.create" onClick={() => setOpen('create')}>
                <I.plus />
                {t('courtyard.create')}
              </Button>
              <Button variant={plants.length ? 'quiet' : 'ghost'} data-testid="home.join" onClick={() => setOpen('join')}>
                {t('courtyard.join')}
              </Button>
            </div>
          )}
        </div>
      </div>
      {open === 'add' && (
        <Sheet title={t('courtyard.add')} onClose={() => setOpen(null)}>
          <Button onClick={() => setOpen('create')}>{t('courtyard.create')}</Button>
          <Button variant="ghost" onClick={() => setOpen('join')}>{t('courtyard.join')}</Button>
        </Sheet>
      )}
      {open === 'create' && <Create onClose={() => setOpen(null)} />}
      {open === 'join' && <JoinSheet onClose={() => setOpen(null)} />}
    </>
  )
}
