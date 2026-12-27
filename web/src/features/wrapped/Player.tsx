/** The week, one slide at a time. Slides move on by themselves, and by Back and Next. */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError, type Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Header, toast } from '../../ui'
import { Plant } from '../../ui/plant/Plant'
import { kindOf, stageKey } from '../../ui/plant/kind'
import type { Moment, Slide, Wrapped } from './types'
import { useVoice } from './voice'

const SHOWN_MS = 8000
const AFTER_VOICE_MS = 1000

export function Player() {
  const t = useT()
  const { id = '' } = useParams()
  const { data: group } = useLoad<Group>(`/groups/${id}`)
  const { data, error, reload } = useLoad<Wrapped>(`/groups/${id}/wrapped`, ['wrapped'])

  if (error || !data || !group)
    return (
      <>
        <Header title={t('wrapped.title')} back={`/g/${id}`} />
        {error && <p className="hint">{t('wrapped.soon')}</p>}
      </>
    )
  return <Show key={data.week_start} group={group} wrapped={data} reload={reload} />
}

function Show({ group, wrapped, reload }: { group: Group; wrapped: Wrapped; reload: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [at, setAt] = useState(0)
  const { slides } = wrapped
  const n = Math.min(at, slides.length - 1)
  const slide = slides[n]
  const last = n === slides.length - 1
  const line = narration(t, group, slide)
  const voice = useVoice(group.id, n, line)
  const next = useCallback(() => setAt(n + 1), [n])

  useEffect(() => {
    if (last || (voice.on && !voice.done)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setTimeout(next, voice.on ? AFTER_VOICE_MS : SHOWN_MS)
    return () => clearTimeout(timer)
  }, [last, voice.on, voice.done, next])

  const send = () =>
    api('POST', `/groups/${group.id}/wrapped/pin`).then(
      () => {
        toast(t('wrapped.sent'))
        reload()
      },
      (problem: ApiError) => toast(t(problem.messageKey)),
    )

  return (
    <div className={`wrapped wrapped-${slide.type}`} role="dialog" aria-label={t('wrapped.title')}>
      <div className="wrapped-bars" aria-hidden="true">
        {slides.map((_, i) => (
          <i key={i} className={i <= n ? 'full' : ''} />
        ))}
      </div>
      <div className="wrapped-top">
        <b>{group.name}</b>
        <button type="button" className="round" aria-label={t('core.close')} onClick={() => navigate(`/g/${group.id}`)}>
          <span aria-hidden="true">✕</span>
        </button>
      </div>

      <div className="wrapped-slide" data-testid="wrapped.slide" data-type={slide.type} key={n}>
        <Body group={group} slide={slide} />
        {slide.type === 'summary' && (
          <Button variant="cta" disabled={wrapped.pinned} onClick={send}>
            {t('wrapped.send')}
          </Button>
        )}
      </div>

      <div className="wrapped-foot">
        {!voice.broken && (
          <Button variant="ghost" aria-pressed={voice.on} onClick={voice.toggle}>
            <span aria-hidden="true">🔊 </span>
            {t('core.hear')}
          </Button>
        )}
        {voice.on && voice.phone && <p>{t('wrapped.voice')}</p>}
        <div className="wrapped-moves">
          {n > 0 && (
            <Button variant="ghost" onClick={() => setAt(n - 1)}>
              {t('core.back')}
            </Button>
          )}
          {!last && (
            <Button variant="ghost" data-testid="wrapped.next" onClick={next}>
              {t('wrapped.next')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

type T = ReturnType<typeof useT>

/** The words for the phone's own voice; the server reads the same ones. */
function narration(t: T, group: Group, slide: Slide): string {
  if (slide.type === 'intro') return t('wrapped.intro')
  if (slide.type === 'person') return `${t('wrapped.person', { name: slide.name! })}. ${slide.title}`
  if (slide.type === 'plant') return `${t('wrapped.plant')}. ${t(stageKey(kindOf(group), slide.to_stage!))}`
  if (slide.type === 'summary') return t('wrapped.bye')
  return `${t(`wrapped.${slide.type}`)}. ${slide.name}`
}

function Picture({ group, moment }: { group: Group; moment: Moment }) {
  return (
    <figure className="wrapped-photo">
      <img src={`/api/groups/${group.id}/wrapped/image/${moment.photo_id}`} alt={moment.caption ?? moment.name} />
      <figcaption>
        <b>{moment.name}</b>
        {moment.caption && <span>{moment.caption}</span>}
      </figcaption>
    </figure>
  )
}

function Counts({ slide }: { slide: Slide }) {
  if (!slide.laughs && !slide.hearts) return null
  return (
    <p className="wrapped-counts">
      {[slide.laughs && `😂 ${slide.laughs}`, slide.hearts && `❤️ ${slide.hearts}`].filter(Boolean).join(' · ')}
    </p>
  )
}

function Body({ group, slide }: { group: Group; slide: Slide }) {
  const t = useT()
  if (slide.type === 'intro') return <h1 className="wrapped-huge">{t('wrapped.intro')}</h1>
  if (slide.type === 'plant') {
    const stage = (n: number) => t(stageKey(kindOf(group), n))
    return (
      <>
        <h1>{t('wrapped.plant')}</h1>
        <span className="wrapped-leaf">
          <Plant kind={kindOf(group)} stage={slide.to_stage!} unfurl />
        </span>
        <p className="wrapped-huge">
          {slide.from_stage === slide.to_stage
            ? stage(slide.to_stage!)
            : `${stage(slide.from_stage!)} → ${stage(slide.to_stage!)}`}
        </p>
      </>
    )
  }
  if (slide.type === 'summary')
    return (
      <>
        <h1>{t('wrapped.bye')}</h1>
        <ul className="list wrapped-rows">
          {slide.rows!.map((row) => (
            <li key={row.photo_id} className="card row">
              <img src={`/api/groups/${group.id}/wrapped/image/${row.photo_id}`} alt="" />
              <span className="grow">
                <span><b>{row.name}</b></span>
                <span>{row.title}</span>
              </span>
            </li>
          ))}
        </ul>
      </>
    )
  return (
    <>
      <h1>
        {slide.type === 'person' ? t('wrapped.person', { name: slide.name! }) : t(`wrapped.${slide.type}`)}
      </h1>
      {slide.type === 'person' && <p className="wrapped-huge">{slide.title}</p>}
      <Picture group={group} moment={slide as Moment} />
      <Counts slide={slide} />
    </>
  )
}
