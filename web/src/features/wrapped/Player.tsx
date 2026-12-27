/** The week, one page at a time: photos, a voice note and the plant. */
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { GroupWithMembers } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { stateOf, useTulsis, type TulsiState } from '../../tulsi'
import { I } from '../../ui/icons'
import { PlantStage } from '../../ui/plant/stage'
import { Av, Hd, Listen, Scr } from '../../ui/screen'
import type { Notes, Received } from '../memories/voice'
import type { Slide, Wrapped } from './types'

const PAGEBG = ['#b81e5b', '#4b2bbd', '#9c3d00', '#0b6e60', '#1d5a3b']
const PHOTOS = 3
/** The server's title for a reply: it was said to you, so it is never the week's note. */
const REPLY = 'Reply'
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
/** Where the picture ends, on the real screen. */
const SPLIT = 'calc(var(--ky) * 470px)'

export function Player() {
  const t = useT()
  const { id = '' } = useParams()
  const group = useLoad<GroupWithMembers>(`/groups/${id}`)
  const week = useLoad<Wrapped>(`/groups/${id}/wrapped`, ['wrapped'])
  const { data: notes } = useLoad<Notes>('/voice')
  const { data: tulsis } = useTulsis()

  if (group.error || week.error)
    return (
      <>
        <Hd title={group.data?.name ?? ''} back="/memories" />
        <Scr>
          <p>{t('ui.memories.not_ready')}</p>
        </Scr>
      </>
    )
  if (!group.data || !week.data || !notes || !tulsis) return null
  return (
    <Show
      key={week.data.week_start}
      group={group.data}
      wrapped={week.data}
      received={notes.received}
      plant={tulsis.find((p) => p.group_id === id)}
    />
  )
}

type Page = {
  type: 'laughs' | 'loved' | 'person' | 'quiet' | 'voice' | 'plant'
  kind: string
  title: string
  text?: string
  photo?: string
  who?: string
}

/** The week runs up to Saturday evening, seven days after `week_start`. */
function noteOfWeek(received: Received[], group: GroupWithMembers, weekStart: string) {
  const start = new Date(`${weekStart}T20:00:00`).getTime()
  const members = new Set(group.members.map((m) => m.id))
  return received.find((note) => {
    const at = new Date(note.at).getTime()
    return members.has(note.from.id) && note.title !== REPLY && at > start && at <= start + WEEK_MS
  })
}

function plantPage(t: ReturnType<typeof useT>, group: string, slide: Slide, plant?: TulsiState): Page {
  const page = (title: string, text: string): Page => ({ type: 'plant', kind: t('ui.wrap.plant'), title, text })
  const state = plant && stateOf(plant.water).key
  if (state === 'drying') return page(t('ui.wrap.waiting'), t('ui.wrap.waiting_text'))
  if (state === 'dried') return page(t('ui.wrap.roots'), t('ui.wrap.roots_text'))
  const from = slide.from_stage ?? 0
  const to = slide.to_stage ?? 0
  if (to > from)
    return to === 4 && from === 3
      ? page(t('ui.wrap.flowered', { group }), t('ui.wrap.flowered_text'))
      : page(t('ui.wrap.grew', { group }), t('ui.wrap.grew_text'))
  if (to === 4) {
    const full = (plant?.pots.at(-1)?.g ?? 0) >= 700
    return page(t('ui.wrap.still_flower'), t(full ? 'ui.wrap.full_pot_text' : 'ui.wrap.still_flower_text'))
  }
  const stage = plant?.stage ?? to
  const title = stage === 4 ? t('ui.grow.flowered', { group }) : t('ui.grow.title', { group, stage: t(`ui.grow.stage_${stage}`) })
  return page(title, t(`ui.state.next_${stage}`))
}

function Show({
  group,
  wrapped,
  received,
  plant,
}: {
  group: GroupWithMembers
  wrapped: Wrapped
  received: Received[]
  plant?: TulsiState
}) {
  const t = useT()
  const navigate = useNavigate()
  const [at, setAt] = useState(0)

  useEffect(() => {
    localStorage.setItem(`koodu_wrap_seen_${group.id}_${wrapped.week_start}`, '1')
  }, [group.id, wrapped.week_start])

  const of = (type: Slide['type']) => wrapped.slides.filter((s) => s.type === type)
  const winners = [...of('laughs'), ...of('loved')]
  const others = of('person').filter((s) => !winners.some((w) => w.photo_id === s.photo_id || w.name === s.name))

  const pages: Page[] = [...winners, ...others].slice(0, PHOTOS).map((slide) => {
    const own = t('ui.wrap.photo_title', { name: slide.name ?? '' })
    const type = slide.type as 'laughs' | 'loved' | 'person'
    return {
      type,
      photo: slide.photo_id,
      kind: type === 'person' ? (slide.title ?? '') : t(`ui.wrap.${type}`),
      title: slide.caption ?? own,
      text: type === 'person' ? (slide.caption ? own : undefined) : t(`ui.wrap.${type}_text`, { group: group.name }),
    }
  })
  if (!pages.length)
    pages.push({ type: 'quiet', kind: t('ui.wrap.quiet'), title: t('ui.wrap.no_photos'), text: t('ui.wrap.no_photos_text'), who: t('ui.wrap.hi') })
  const note = noteOfWeek(received, group, wrapped.week_start)
  if (note)
    pages.push({
      type: 'voice',
      kind: t('ui.wrap.voice'),
      title: note.title,
      text: t('ui.wrap.voice_text', { name: note.from.name }),
      who: note.from.name,
    })
  const growth = of('plant')[0]
  if (growth) pages.push(plantPage(t, group.name, growth, plant))

  const n = Math.min(at, pages.length - 1)
  const page = pages[n]
  const last = n === pages.length - 1
  const onPhoto = !!page.photo

  return (
    <>
      {page.type === 'plant' && plant && <PlantStage pose={{ h: 470, y: 348, s: 196, week: 1 }} group={plant} />}
      <div className="abs" style={{ inset: 0 }} data-testid="wrapped.slide" data-type={page.type}>
        <div className="abs" style={{ left: 0, right: 0, top: SPLIT, bottom: 0, background: PAGEBG[n % PAGEBG.length] }} />
        {page.photo && (
          <div className="abs" style={{ top: 0, left: 0, right: 0, height: SPLIT, overflow: 'hidden' }}>
            <img className="full" src={`/api/groups/${group.id}/wrapped/image/${page.photo}`} alt={page.title} />
            <div className="shade" style={{ background: 'linear-gradient(#0007,#0000 24%)' }} />
          </div>
        )}
        {page.who && (
          <div className="abs" style={{ top: 0, left: 0, right: 0, height: SPLIT, background: 'var(--soft)', display: 'grid', placeItems: 'center' }}>
            <Av name={page.who} size={150} />
          </div>
        )}
        <div className="hd" style={{ justifyContent: 'flex-end', color: onPhoto ? '#fff' : undefined }}>
          <button
            type="button"
            className="rd"
            aria-label={t('ui.common.close')}
            style={{ background: onPhoto ? '#0c1712b3' : undefined }}
            onClick={() => navigate('/memories')}
          >
            <I.x />
          </button>
        </div>
        <div className="abs" style={{ top: `calc(${SPLIT} + 20px)`, left: 20, right: 20, color: '#fff' }}>
          <div className="sgs w" role="img" aria-label={t('ui.wrap.page', { n: n + 1, total: pages.length })}>
            {pages.map((_, i) => (
              <i key={i} className={i <= n ? 'on' : ''} />
            ))}
          </div>
          <div className="rw" style={{ marginTop: 14 }}>
            <p className="g" style={{ color: '#fff', fontWeight: 650 }}>
              {t('ui.wrap.header', { group: group.name, title: page.kind })}
            </p>
            <Listen color="#fff" text={[page.kind, page.title, page.text].filter(Boolean).join('. ')} />
          </div>
          <h1 style={{ fontSize: 36 }}>{page.title}</h1>
          {page.text && <p style={{ marginTop: 8, color: '#fff' }}>{page.text}</p>}
        </div>
        <div className="abs rw" style={{ left: 20, right: 20, bottom: 'max(28px, env(safe-area-inset-bottom))', gap: 10 }}>
          {n > 0 && (
            <button type="button" className="bt" style={{ flex: 1, color: '#fff', boxShadow: 'inset 0 0 0 2px #fff' }} onClick={() => setAt(n - 1)}>
              {t('ui.common.back')}
            </button>
          )}
          <button
            type="button"
            className="bt"
            style={{ flex: 2, background: '#fff', color: '#15231b' }}
            data-testid={last ? undefined : 'wrapped.next'}
            onClick={() => (last ? navigate('/memories') : setAt(n + 1))}
          >
            {t(last ? 'ui.common.done' : 'ui.wrap.next')}
          </button>
        </div>
      </div>
    </>
  )
}
