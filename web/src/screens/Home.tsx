/** Today: the one suggestion the clock and the plants decide on, and your groups. */
import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, type Group, type GroupWithMembers } from '../api'
import { useMe } from '../auth'
import { emit } from '../bus'
import { usePlants } from '../features/plant/store'
import { elderTime, nextQuest, type Elder, type Quest, type VoiceList } from '../features/tasks/quests'
import type { Wrapped } from '../features/wrapped/types'
import { useT } from '../i18n'
import { useHint, useLoad, useSync } from '../live'
import { stateOf, type TulsiState } from '../tulsi'
import { Button, Sheet, toast } from '../ui'
import { I } from '../ui/icons'
import { Mini } from '../ui/plant/stage'
import { Listen } from '../ui/screen'

type Wrap = { group_id: string; name: string; week_start: string | null; ready: boolean }
type Message = { id: string; group_id: string; elder_name: string; sent_at: string; hour: number }
type Card = { title: string; text: string; button: string; go: () => void }
const DAY_MS = 24 * 60 * 60 * 1000

const days = (t: ReturnType<typeof useT>, n: number) =>
  n === 1 ? t('ui.common.day_one') : t('ui.common.days', { n })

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
      const { items } = await api<{ items: (Omit<Message, 'group_id' | 'hour'> & { kind: string })[] }>('GET', `/groups/${id}/snaps`)
      const notes = items.filter((item) => item.kind === 'elder')
      if (!notes.length) return []
      const { hour } = await api<Elder>('GET', `/groups/${id}/elder`)
      return notes.map((note) => ({ ...note, group_id: id, hour }))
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

/** The first ready wrap not opened in this browser, with the number of pages it has. */
function useWrap() {
  const { data } = useLoad<Wrap[]>('/wraps', ['wrapped'])
  const wrap = data?.find(
    (w) => w.ready && localStorage.getItem(`koodu_wrap_seen_${w.group_id}_${w.week_start}`) === null,
  )
  const [pages, setPages] = useState<{ key: string; n: number; note: boolean }>()
  const key = wrap ? `${wrap.group_id}_${wrap.week_start}` : ''
  const id = wrap?.group_id
  const week = wrap?.week_start
  useEffect(() => {
    if (!id) return
    let gone = false
    void Promise.all([
      api<Wrapped>('GET', `/groups/${id}/wrapped`),
      api<VoiceList>('GET', '/voice'),
      api<GroupWithMembers>('GET', `/groups/${id}`),
    ]).then(([{ slides }, voice, group]) => {
      if (gone) return
      // The same pages as the player makes: up to three photos, the week's note and the plant.
      const photos = new Set(
        slides.filter((s) => ['laughs', 'loved', 'person'].includes(s.type)).map((s) => s.photo_id),
      ).size
      const start = new Date(`${week}T20:00:00`).getTime()
      const note = voice.received.some((v) => {
        const at = new Date(v.at).getTime()
        return v.title !== 'Reply' && at > start && at <= start + 7 * DAY_MS && group.members.some((m) => m.id === v.from.id)
      })
      const n = Math.max(1, Math.min(3, photos)) + (note ? 1 : 0) + (slides.some((s) => s.type === 'plant') ? 1 : 0)
      setPages({ key: `${id}_${week}`, n, note })
    }, () => {})
    return () => {
      gone = true
    }
  }, [id, week])
  return wrap && pages?.key === key ? { ...wrap, ...pages } : undefined
}

function Today({ plants }: { plants: TulsiState[] }) {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const now = useSync()?.world.now
  const [other, setOther] = useState(0)
  const wrap = useWrap()
  const messages = useMessages()
  const { data: voice } = useLoad<VoiceList>('/voice', ['inbox'])
  const first = plants[0]
  const [quest, setQuest] = useState<Quest>()
  useEffect(() => {
    if (first?.group_id)
      api<Quest[]>('GET', `/groups/${first.group_id}/tasks`).then((list) => setQuest(nextQuest(list)), () => {})
  }, [first?.group_id])

  if (!now) return null
  const hour = Number(
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: me.tz }).format(new Date(now)),
  )
  const cards: Card[] = []

  if (wrap)
    cards.push({
      title: t('ui.card.week_title', { group: wrap.name }),
      text: t(wrap.note ? 'ui.card.week_text' : 'ui.card.week_text_no_note', { n: wrap.n }),
      button: t('ui.card.week_button'),
      go: () => navigate(`/g/${wrap.group_id}/wrapped`),
    })

  const message = messages.find(
    (m) =>
      new Date(now).getTime() - new Date(m.sent_at).getTime() < DAY_MS &&
      localStorage.getItem(`koodu_elder_heard_${m.id}`) === null,
  )
  if (message)
    cards.push({
      title: t('ui.card.ajji_title', { name: message.elder_name }),
      text: t('ui.card.ajji_text', { time: elderTime(t, message.hour) }),
      button: t('ui.card.ajji_button', { name: message.elder_name }),
      go: () => navigate(`/g/${message.group_id}/ajji`),
    })

  const note = voice?.received.find((n) => n.is_new)
  if (note)
    cards.push({
      title: t('ui.card.story_title', { name: note.from.name }),
      text: t(note.len === 1 ? 'ui.card.story_text_one' : 'ui.card.story_text', { title: note.title, n: note.len }),
      button: t('ui.card.story_button'),
      go: () => navigate(`/memories/note/${note.id}`),
    })

  if (hour >= 16 && hour < 19)
    cards.push({
      title: t('ui.card.photo_title'),
      text: t('ui.card.photo_text'),
      button: t('ui.card.photo_button'),
      go: () => navigate('/camera', { state: { from: '/' } }),
    })

  // The one with the most water among those whose plant is drying.
  const dry = plants.filter((p) => p.water < 40).sort((a, b) => b.water - a.water)[0]
  const quiet: Card | undefined = dry && {
    title: t('ui.card.quiet_title', { group: dry.name }),
    text: t('ui.card.quiet_text', { days: days(t, dry.quiet) }),
    button: t('ui.card.quiet_button', { group: dry.name }),
    go: () => emit('open_call', { group_id: dry.group_id }),
  }
  const todays: Card | undefined =
    first && quest && !quest.done
      ? {
          title: t(`task.${quest.task_id}.title`),
          text: t('ui.card.quest_text', { group: first.name, title: t(`task.${quest.task_id}.hint`) }),
          button: t('ui.card.quest_button'),
          go: () => navigate(`/g/${first.group_id}/quest`),
        }
      : undefined
  for (const card of hour < 16 ? [quiet, todays] : [todays, quiet]) if (card) cards.push(card)

  if (!cards.length) return null
  const card = cards[other % cards.length]
  return (
    <div className="now">
      <div style={{ display: 'flex', gap: 4 }}>
        <h2 className="g" style={{ fontSize: 25, paddingTop: 4 }}>{card.title}</h2>
        <span style={{ margin: '-6px -10px 0 0' }}>
          <Listen text={`${card.title}. ${card.text}`} />
        </span>
      </div>
      <p style={{ margin: '4px 0 16px' }}>{card.text}</p>
      <Button onClick={card.go}>{card.button}</Button>
      <Button variant="quiet" onClick={() => setOther(other + 1)}>{t('ui.card.other')}</Button>
    </div>
  )
}

/** A new group, or one joined by its link. */
function Add({ onClose }: { onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      const group = await api<Group>('POST', '/groups', { name: form.get('name'), type: form.get('type') })
      navigate(`/g/${group.id}`)
    } catch (problem) {
      toast(t((problem as ApiError).messageKey))
    }
  }

  const join = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const link = String(new FormData(event.currentTarget).get('link')).trim()
    const token = link.replace(/\/+$/, '').match(/\/join\/([\w-]+)$/)?.[1]
    if (token) navigate(`/join/${token}`)
    else setError('errors.invite')
  }

  return (
    <Sheet title={t('ui.home.new_group')} onClose={onClose}>
      <form onSubmit={create} className="stack">
        <h2>{t('core.new_group')}</h2>
        <label>
          {t('core.group_name')}
          <input name="name" required maxLength={40} autoComplete="off" />
        </label>
        <fieldset>
          {(['family', 'friends', 'cousins'] as const).map((type, n) => (
            <label key={type} className="tick">
              <input type="radio" name="type" value={type} defaultChecked={n === 0} />
              <span>{t(`core.${type}`)}</span>
            </label>
          ))}
        </fieldset>
        <Button type="submit">{t('core.create')}</Button>
      </form>
      <form onSubmit={join} className="stack">
        <h2>{t('core.join_link')}</h2>
        <label>
          {t('core.paste_link')}
          <input name="link" required autoComplete="off" autoCapitalize="none" />
        </label>
        {error && <p role="alert" className="error">{t(error)}</p>}
        <Button type="submit">{t('core.join')}</Button>
      </form>
    </Sheet>
  )
}

export function Home() {
  const t = useT()
  const navigate = useNavigate()
  const plants = usePlants()
  const [adding, setAdding] = useState(false)

  return (
    <>
      <div className="scr" style={{ padding: 'calc(var(--sb) + 6px) 20px 120px' }}>
        <div className="z">
          <div className="rw" style={{ minHeight: 56 }}>
            <h1 className="g">{t('ui.home.title')}</h1>
            <button type="button" className="rd" aria-label={t('ui.home.settings')} style={{ marginRight: -12 }}
              onClick={() => navigate('/settings')}>
              <I.gear />
            </button>
          </div>
          {plants && <Today plants={plants} />}
          <h2 style={{ margin: '28px 0 4px' }}>{t('ui.home.groups')}</h2>
          {plants?.map((plant) => {
            const state = stateOf(plant.water)
            const never = plant.pots.length <= 1 && !plant.pots[0]?.g
            return (
              <button type="button" key={plant.group_id} className="li" data-testid="core.group"
                onClick={() => navigate(`/g/${plant.group_id}`)}>
                <Mini group={plant} testid="plant.mini" />
                <span className="g">
                  <b>{plant.name}</b>
                  <span style={{ color: state.ink, fontWeight: 600 }}>{t(`ui.state.${state.key}`)}</span>
                  <span className="mu sm" style={{ display: 'block' }}>
                    {plant.quiet
                      ? t('ui.home.quiet_for', { days: days(t, plant.quiet) })
                      : !never && t('ui.home.in_touch')}
                  </span>
                </span>
                <span className="go">
                  <I.go />
                </span>
              </button>
            )
          })}
          <button type="button" className="li" style={{ minHeight: 70 }} onClick={() => setAdding(true)}>
            <I.plus />
            <b className="g" style={{ color: 'var(--go)' }}>{t('ui.home.new_group')}</b>
          </button>
        </div>
      </div>
      {adding && <Add onClose={() => setAdding(false)} />}
    </>
  )
}
