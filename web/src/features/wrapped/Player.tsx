/** One courtyard's week, a page at a time: photos, a story, quests, a game, the plant. */
import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { useTulsis } from '../../tulsi'
import { I } from '../../ui/icons'
import { useCalled } from '../../ui/people'
import { PlantStage } from '../../ui/plant/stage'
import { Av, Hd, Sample, Scr } from '../../ui/screen'
import { useWordAudio } from '../../ui/Words'
import { span } from './dates'
import type { Part, Story, StorySlide } from './types'
import './wrapped.css'

type Page = StorySlide | { id: 'title' | 'end' | 'quiet'; type: 'title' | 'end' | 'quiet'; line: string }
const PART: Record<Part, keyof typeof I> = { branch: 'branch', leaf: 'leaf', stem: 'stem', trunk: 'trunk' }
const d = (n: number) => ({ '--d': n }) as CSSProperties

export function Player() {
  const t = useT()
  const { id = '' } = useParams()
  const [search] = useSearchParams()
  const week = search.get('week')
  const { data, error } = useLoad<Story>(`/groups/${id}/wrap-story${week ? `?week=${week}` : ''}`, ['wrapped'])
  const navigate = useNavigate()
  if (error)
    return (
      <>
        <Hd title="" back="/wraps" clear />
        <Scr>
          <div className="cd empty">
            <I.gift />
            <h3>{t('wrapped.gone')}</h3>
            <p style={{ marginTop: 6 }}>{t('wrapped.gone_text')}</p>
            <button type="button" className="bt b1" style={{ marginTop: 16 }} onClick={() => navigate('/memories?kind=wraps')}>
              {t('wrapped.back')}
            </button>
          </div>
        </Scr>
      </>
    )
  if (!data)
    return (
      <>
        <Hd title="" back="/wraps" clear />
        <Scr>
          <div className="skel" style={{ minHeight: 420 }} role="status" aria-label={t('wrapped.tab.wait')} />
        </Scr>
      </>
    )
  return <Show key={`${id} ${data.week_start}`} story={data} />
}

function Show({ story }: { story: Story }) {
  const t = useT()
  const navigate = useNavigate()
  const [at, setAt] = useState(0)
  const { data: tulsis } = useTulsis()
  const plant = tulsis?.find((p) => p.group_id === story.group_id)

  const pages = useMemo<Page[]>(() => {
    const only = story.slides.every((s) => s.type === 'grew' || s.type === 'closest')
    return [
      { id: 'title', type: 'title', line: `${story.name}. ${story.title}` },
      ...(only ? [{ id: 'quiet', type: 'quiet', line: '' } as Page] : []),
      ...story.slides,
      { id: 'end', type: 'end', line: '' },
    ]
  }, [story])
  const n = Math.min(at, pages.length - 1)
  const page = pages[n]
  const last = n === pages.length - 1
  const sound = useWordAudio('wrap', `${story.group_id}:${story.week_start}:${page.id}`)
  const leave = () => navigate('/memories?kind=wraps')
  const turn = (by: number) => {
    const next = n + by
    if (next < 0) return
    if (next >= pages.length) return leave()
    sound.stop()
    setAt(next)
  }

  useEffect(() => {
    if (!story.so_far) localStorage.setItem(`koodu_wrap_seen_${story.group_id}_${story.week_start}`, '1')
  }, [story])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') turn(1)
      if (e.key === 'ArrowLeft') turn(-1)
      if (e.key === 'Escape') leave()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

  // Another picture than the first page's, where there is one.
  const cover = story.slides.filter((s) => s.image && s.type !== 'missed').at(-1)?.image
  const image = page.type === 'title' ? cover : 'image' in page ? page.image : undefined
  const grew = page.type === 'grew'
  const bar = grew ? { back: '#0d1f1640', on: '#0d1f16' } : { back: '#ffffff47', on: '#fff' }
  const onPlant = page.type === 'end' || page.type === 'quiet' || (page.type === 'title' && !cover)
  const night = page.type === 'story' || page.type === 'quest' || page.type === 'closest'
  const sample = story.source === 'fake' && page.type !== 'end' && page.type !== 'quiet' && page.type !== 'missed' && page.type !== 'closest' && !grew

  return (
    <>
      {onPlant && plant && <PlantStage plant={plant} mood="dawn" floor={0.82} clear={0.36} />}
      {night && page.type !== 'closest' && plant && <PlantStage plant={plant} floor={0.86} clear={0.6} />}
      <div key={page.id} className={`wrap-page ${grew ? 'grew' : ''}`} style={page.type === 'closest' ? { background: 'linear-gradient(#2a2138, #0a120e 62%)' } : onPlant || (night && plant) ? { background: 'none' } : undefined} data-testid="wrapped.slide" data-type={page.type}>
        {image && (
          <>
            <img className="full lk" src={image} alt="" />
            <img className="wrap-photo kb" src={image} alt={('caption' in page && page.caption) || ''} />
          </>
        )}
        {(image || onPlant) && <div className="shade" style={{ background: 'linear-gradient(#0009,#0000 20%,#0000 50%,#000c 72%)' }} />}
        {night && page.type !== 'closest' && <div className="wrap-night" />}
        <PageWords page={page} story={story} onOpen={(to) => navigate(to)} sample={sample} />
      </div>
      <button type="button" className="wrap-turn" style={{ left: 0, width: '34%' }} aria-label={t('wrapped.prev')} disabled={n === 0} onClick={() => turn(-1)} />
      <button type="button" className="wrap-turn" style={{ right: 0, width: '66%' }} aria-label={t('wrapped.next_page')} data-testid="wrapped.next" onClick={() => turn(1)} />
      <div className="sgm wrap-bar" role="img" aria-label={t('ui.wrap.page', { n: n + 1, total: pages.length })}>
        {pages.map((p, i) => (
          <i key={p.id} style={{ background: bar.back }}>
            <b style={{ width: i <= n ? '100%' : 0, background: bar.on }} />
          </i>
        ))}
      </div>
      <div className="wrap-foot rw">
        {page.line ? (
          <button type="button" className="bt b4" aria-pressed={sound.playing} onClick={() => sound.play(page.line, 'en')}>
            {sound.playing ? <I.x /> : <I.snd />}
            {t(sound.playing ? 'wrapped.stop' : 'wrapped.hear')}
          </button>
        ) : null}
        <button type="button" className="bt b4" onClick={leave}>
          {t('wrapped.close')}
        </button>
        {!last && (
          <button type="button" className={`bt wrap-next ${grew ? 'on-light' : ''}`} aria-label={t('wrapped.next_page')} onClick={() => turn(1)}>
            <I.go />
          </button>
        )}
      </div>
    </>
  )
}

/** The viewer's own page: who the shared echoes bring them together with. */
function Closest({ page, group, onOpen }: { page: StorySlide; group: string; onOpen: (to: string) => void }) {
  const t = useT()
  const called = useCalled(group)
  const name = called({ id: page.person_id!, name: page.name! })
  return (
    <div className="wrap-top ct" data-testid="wrapped.closest">
      <p className="wrap-kind" style={{ color: 'var(--bloom)' }}>{t('wrapped.kind.closest')}</p>
      <div className="wrap-face in">
        <Av id={page.person_id} name={page.name!} size={116} />
      </div>
      <h1 className="in" style={{ ...d(2), fontSize: 42, lineHeight: 1.08 }}>{name}</h1>
      <p className="in" style={{ ...d(3), fontSize: 20, marginTop: 8 }}>{t('wrapped.line.closest', { name, n: page.n! })}</p>
      <button type="button" className="wrap-echo in" style={d(4)} onClick={() => onOpen(`/memories/${page.memory_id}`)}>
        <q dir="auto" lang={page.lang}>{page.quote}</q>
        <span className="sm">{t('wrapped.by', { name: page.by! })}</span>
      </button>
      {!!page.also?.length && (
        <div className="wrap-also in" style={d(6)}>
          <span className="sm">{t('wrapped.closest_also')}</span>
          {page.also.map((one) => (
            <span key={one.id} className="rw">
              <Av id={one.id} name={one.name} size={36} />
              <b>{called(one)}</b>
            </span>
          ))}
        </div>
      )}
      <p className="in sm" style={{ ...d(7), marginTop: 18 }}>{t('wrapped.closest_only')}</p>
    </div>
  )
}

function PageWords({ page, story, sample, onOpen }: { page: Page; story: Story; sample: boolean; onOpen: (to: string) => void }) {
  const t = useT()
  const label = sample && (
    <div style={{ marginTop: 12 }}>
      <Sample source="fake">{t('wrapped.sample')}</Sample>
    </div>
  )
  switch (page.type) {
    case 'title':
      return (
        <div className="wrap-low">
          <p style={{ fontSize: 21, color: '#ffe9cb' }}>{span(story.from, story.to)}</p>
          <h1 className="in" style={{ fontSize: 44, lineHeight: 1.04 }}>{t(story.so_far ? 'wrapped.intro_so_far' : 'wrapped.intro_week', { group: story.name })}</h1>
          {!story.so_far && <p className="in" style={{ ...d(3), fontSize: 19, marginTop: 12 }}>{story.title}</p>}
          {!story.so_far && label}
        </div>
      )
    case 'quiet':
      return (
        <div className="wrap-top ct">
          <h1 className="in" style={{ fontSize: 34 }}>{t('wrapped.nothing')}</h1>
          <p className="in" style={{ ...d(2), fontSize: 20, marginTop: 8 }}>{t('wrapped.nothing_text')}</p>
        </div>
      )
    case 'end':
      return (
        <div className="wrap-top ct">
          <h1 className="in" style={{ fontSize: 34 }}>{t('wrapped.end')}</h1>
          <p className="in" style={{ ...d(2), fontSize: 20, marginTop: 8 }}>{t('wrapped.end_text')}</p>
          <button type="button" className="bt b1 in" style={{ ...d(4), marginTop: 22 }} onClick={() => onOpen(`/g/${story.group_id}`)}>
            {t('wrapped.to_courtyard')}
          </button>
        </div>
      )
    case 'grew':
      return (
        <div className="wrap-top">
          <h1 className="in" style={{ fontSize: 34 }}>{t('wrapped.grew')}</h1>
          <p className="in" style={{ ...d(1), fontSize: 20, margin: '8px 0 16px' }}>{page.line}</p>
          {(page.parts ?? []).map((part, n) => {
            const Icon = I[PART[part]]
            return (
              <div key={part} className="wrap-got in" style={d(3 + n * 4)}>
                <Icon />
                <span className="g">
                  {t(`wrapped.did.${part}`)}
                  <br />
                  <b>{t(`wrapped.got.${part}`)}</b>
                </span>
              </div>
            )
          })}
          {!page.parts?.length && <p style={{ fontSize: 20 }}>{t('wrapped.grew_none')}</p>}
        </div>
      )
    case 'story':
      return (
        <div className="wrap-top">
          <p className="wrap-kind" style={{ color: 'var(--bloom)' }}>{t('wrapped.kind.story')}</p>
          <div className="rw in" style={{ margin: '14px 0 18px' }}>
            <Av name={page.name ?? ''} size={64} />
            <b className="g" style={{ fontSize: 18 }}>{t('wrapped.by', { name: page.name ?? '' })}</b>
          </div>
          <h1 className="in" style={{ ...d(2), fontSize: 36, lineHeight: 1.1 }}>{page.title}</h1>
          <p className="wrap-quote in" style={d(4)}>{page.line}</p>
          {label}
          {page.memory_id && (
            <button type="button" className="bt b2" style={{ marginTop: 20 }} onClick={() => onOpen(`/memories/${page.memory_id}`)}>
              <I.book />
              {t('wrapped.read_story')}
            </button>
          )}
        </div>
      )
    case 'closest':
      return <Closest page={page} group={story.group_id} onOpen={onOpen} />
    case 'quest':
      return (
        <div className="wrap-top">
          <p className="wrap-kind" style={{ color: 'var(--clay)' }}>{t('wrapped.kind.quest')}</p>
          <span className="num in" style={{ fontSize: 150, display: 'block', margin: '26px 0 20px', color: 'var(--clay)' }}>{page.n}</span>
          <h2 className="in" style={{ ...d(3), fontSize: 25 }}>{page.line}</h2>
          {label}
        </div>
      )
    default:
      return (
        <div className="wrap-low">
          <p className="wrap-kind">{t(`wrapped.kind.${page.type}`)}</p>
          <h1 className="in" style={{ fontSize: page.caption && page.caption.length > 40 ? 32 : 42 }}>
            {page.caption ? `“${page.caption}”` : t('ui.wrap.photo_title', { name: page.name ?? '' })}
          </h1>
          {page.line && <p className="in" style={{ ...d(3), marginTop: 10, fontSize: 20 }}>{page.line}</p>}
          {page.caption && <p className="in sm" style={{ ...d(4), marginTop: 6 }}>{t('wrapped.by', { name: page.name ?? '' })}</p>}
          {label}
        </div>
      )
  }
}
