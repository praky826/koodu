/** A courtyard's moments, one at a time. They stay; opening one changes only your own "new". */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { calmNow } from '../../ui/motion'
import { Av, Missing, NoteBar, Sample, useBack } from '../../ui/screen'
import { Words } from '../../ui/Words'
import type { ElderCard } from '../elder/types'
import { AskMark, Question } from './Question'
import { useReact } from './react'
import { Replies } from './Replies'
import { ago, type Moment } from './types'

/** How far a finger goes before the next photo comes, and the phone's own edge for Back. */
const SWIPE = 48
const EDGE = 24

export function Viewer() {
  const t = useT()
  const { id = '' } = useParams()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const now = useSync()?.world.now
  const { data: group } = useLoad<Group>(`/groups/${id}`)
  const { data: elder } = useLoad<ElderCard>(`/groups/${id}/elder`)
  const { data, error, failed, reload } = useLoad<Moment[]>(`/groups/${id}/moments`, ['plant'])
  // The order is fixed when the screen opens, so a new one never moves what you look at.
  const [order, setOrder] = useState<string[]>()
  const [at, setAt] = useState(0)
  const [asking, setAsking] = useState(false)
  const [talking, setTalking] = useState(false)
  const [question, setQuestion] = useState(false)
  const [ringing, setRinging] = useState(false)
  const [playing, setPlaying] = useState(false)
  const audio = useRef<HTMLAudioElement>(undefined)
  const photo = useRef<HTMLImageElement>(null)
  const ask = useRef<HTMLButtonElement>(null)
  /** Which way the last step went, so that the new photo comes from that side. */
  const way = useRef(0)
  const drag = useRef<{ x: number; y: number; on: boolean }>(undefined)
  const moved = useRef(false)

  const goBack = useBack()
  const close = () => goBack(from ?? `/g/${id}`)
  useEffect(() => {
    if (!data || order) return
    const list = [...data].reverse() // oldest first
    const asked = list.findIndex((moment) => moment.id === query.get('at'))
    const fresh = list.findIndex((moment) => moment.new)
    setOrder(list.map((moment) => moment.id))
    setAt(asked >= 0 ? asked : fresh >= 0 ? fresh : Math.max(0, list.length - 1))
  }, [data, order, query])

  const list = order?.flatMap((one) => data?.find((moment) => moment.id === one) ?? []) ?? []
  const moment = list[Math.min(at, list.length - 1)] as Moment | undefined
  const current = moment?.id
  const { on, count, react } = useReact(moment, reload)

  useEffect(() => {
    if (current) void api('POST', `/moments/${current}/seen`).catch(() => {})
    return () => {
      audio.current?.pause()
      audio.current = undefined
      setPlaying(false)
    }
  }, [current])

  /** The first and the last photo stay where they are, and give a little. */
  const go = (step: number) => {
    const next = Math.min(at, list.length - 1) + step
    if (next >= 0 && next < list.length) {
      way.current = step
      return setAt(next)
    }
    if (!calmNow()) photo.current?.animate([{ translate: '0' }, { translate: `${-14 * step}px` }, { translate: '0' }], { duration: 220 })
  }
  const closeQuestion = () => {
    setQuestion(false)
    requestAnimationFrame(() => ask.current?.focus({ preventScroll: true }))
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (asking || talking || ringing) return
      if (event.key === 'ArrowRight') go(1)
      if (event.key === 'ArrowLeft') go(-1)
      if (event.key === 'Escape') question ? closeQuestion() : close()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const after = list[Math.min(at, list.length - 1) + 1]?.image_url
  useEffect(() => {
    if (after) new Image().src = after
  }, [after])

  const swipe = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      const box = e.currentTarget.getBoundingClientRect()
      moved.current = false
      drag.current = e.button || e.clientX - box.left < EDGE || box.right - e.clientX < EDGE ? undefined : { x: e.clientX, y: e.clientY, on: false }
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const from = drag.current
      if (!from) return
      const [dx, dy] = [e.clientX - from.x, e.clientY - from.y]
      if (!from.on && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        from.on = moved.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      const end = dx < 0 ? at + 1 >= list.length : at === 0
      if (from.on && photo.current) photo.current.style.translate = `${end ? dx / 4 : dx}px`
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      const from = drag.current
      letGo()
      const dx = from?.on ? e.clientX - from.x : 0
      if (Math.abs(dx) >= SWIPE && list[at + (dx < 0 ? 1 : -1)]) go(dx < 0 ? 1 : -1)
    },
    onPointerCancel: () => letGo(),
    /** A tap on its right half shows the next one, on its left third the one before. */
    onClick: (e: React.MouseEvent<HTMLDivElement>) => {
      if (moved.current || (e.target as Element).closest('button')) return
      const box = e.currentTarget.getBoundingClientRect()
      const where = (e.clientX - box.left) / box.width
      if (where > 0.5) go(1)
      else if (where < 0.3) go(-1)
    },
  }
  function letGo() {
    drag.current = undefined
    if (photo.current) photo.current.style.translate = ''
  }

  const hear = () => {
    if (audio.current) return audio.current.pause()
    const sound = (audio.current = new Audio(moment!.voice_url!))
    const over = () => {
      if (audio.current !== sound) return
      audio.current = undefined
      setPlaying(false)
    }
    sound.onended = sound.onpause = over
    setPlaying(true)
    sound.play().catch(() => {
      over()
      toast(t('moments.no_play'))
    })
  }
  const remove = () => {
    setAsking(false)
    api('DELETE', `/moments/${moment!.id}`).then(
      () => {
        toast(t('moments.deleted'))
        if (list.length < 2) return close()
        setOrder(order!.filter((one) => one !== moment!.id))
        setAt(Math.min(at, list.length - 2))
      },
      (problem: ApiError) => toast(t(problem.messageKey)),
    )
  }

  const x = <button type="button" className="rd" aria-label={t('ui.common.close')} onClick={close}><I.x /></button>
  if (!moment)
    return (
      <div className="full dark mv">
        <div className="mv-top"><div className="rw"><span className="g" />{x}</div></div>
        {error || failed ? <Missing error={error} retry={reload} /> : data && order ? (
          <div className="missing">
            <I.pic />
            <h2>{t('moments.empty')}</h2>
            <p>{t('moments.empty_help')}</p>
            <Button onClick={() => navigate(`/moments/new?g=${id}`)}><I.cam />{t('moments.take')}</Button>
          </div>
        ) : <div className="mv-stage" aria-busy="true"><div className="skel mv-wait" /></div>}
      </div>
    )

  const name = moment.mine ? t('ui.common.you') : moment.from.name
  const n = Math.min(at, list.length - 1)
  const words = moment.caption || moment.voice_url || moment.transcript || moment.mine
  return (
    <div className="full dark mv" data-testid="moments.viewer">
      <img className="mv-behind" src={moment.image_url} alt="" />
      <div className="mv-top">
        <div className="sgm" role="img" aria-label={t('moments.position', { n: n + 1, all: list.length })}>
          {list.map((one, i) => <i key={one.id}><b style={{ width: i <= n ? '100%' : 0 }} /></i>)}
        </div>
        <div className="rw">
          <Av id={moment.from.id} name={moment.from.name} size={48} />
          <span className="g">
            <b>{name}</b>
            <span className="cap">{ago(moment.at, now)}{group && ` · ${group.name}`}</span>
          </span>
          {x}
        </div>
      </div>

      <div className="mv-stage" {...swipe}>
        <img key={moment.id} ref={photo} className="mv-photo" data-way={way.current} draggable={false} src={moment.image_url}
          alt={t('moments.photo_from', { name, when: ago(moment.at, now) })} />
        {n > 0 && <button type="button" className="rd mv-go" aria-label={t('moments.previous')} onClick={() => go(-1)}><I.back /></button>}
        {n + 1 < list.length && <button type="button" className="rd mv-go next" aria-label={t('moments.next_one')} onClick={() => go(1)}><I.go /></button>}
      </div>
      <p className="sr" role="status">{t('moments.position', { n: n + 1, all: list.length })}</p>

      {question && elder?.name ? (
        <Question group={id} moment={moment.id} elder={elder} onClose={closeQuestion} onRing={setRinging} />
      ) : (
        <div className="mv-low">
          {words && (
            <div className="mv-words" key={moment.id}>
              {moment.caption && <Words kind="moment" id={moment.id} text={moment.caption} lang={moment.lang} className="lead" />}
              {moment.voice_url && (
                <NoteBar len={moment.voice_len ?? 0} playing={playing} onToggle={hear} label={t(playing ? 'ui.words.stop' : 'ui.viewer.voice', { name })} />
              )}
              {moment.transcript && (
                <div>
                  {moment.caption ? (
                    <p dir="auto" lang={moment.lang}>{moment.transcript}</p>
                  ) : (
                    <Words kind="moment" id={moment.id} text={moment.transcript} lang={moment.lang} listen={false} className="lead" />
                  )}
                  <Sample source={moment.source} />
                </div>
              )}
              {moment.mine && (
                <div className="rw mv-mine">
                  <p className="cap g">{moment.groups && moment.groups.length > 1 && t('moments.also_in', { groups: moment.groups.join(', ') })}</p>
                  <button type="button" className="quest-link" data-testid="moments.delete" onClick={() => setAsking(true)}>{t('moments.delete')}</button>
                </div>
              )}
            </div>
          )}
          <div className="mv-do">
            {([['love', I.heart, 'ui.viewer.love'], ['laugh', I.laugh, 'moments.laugh']] as const).map(([kind, Icon, label]) => (
              <button key={kind} type="button" data-testid={`moments.${kind}`} aria-pressed={on(kind)} onClick={() => react(kind)}>
                <span><Icon />{count(kind) > 0 && <b>{count(kind)}</b>}</span>
                {t(label)}
              </button>
            ))}
            <button type="button" data-testid="moments.reply" aria-label={moment.replies ? `${t('moments.reply')}. ${moment.replies === 1 ? t('moments.replies_one') : t('moments.replies', { n: moment.replies })}` : undefined} onClick={() => setTalking(true)}>
              <span><I.chat />{!!moment.replies && <b>{moment.replies}</b>}</span>
              {t('moments.reply')}
            </button>
            {elder?.name && (
              <button ref={ask} type="button" data-testid="elder.ask" aria-expanded={false} aria-label={t('elder.ask_about', { name: elder.name })} onClick={() => setQuestion(true)}>
                <span><AskMark /></span>
                {t('moments.question')}
              </button>
            )}
          </div>
        </div>
      )}

      {talking && <Replies moment={moment.id} g={id} group={group?.name ?? ''} onClose={() => { setTalking(false); void reload() }} />}
      {asking && (
        <Sheet title={t('moments.delete_ask')} onClose={() => setAsking(false)}
          foot={<Button variant="danger" data-testid="moments.delete-yes" onClick={remove}>{t('moments.delete_yes')}</Button>}>
          <p>{t('moments.delete_help')}</p>
        </Sheet>
      )}
    </div>
  )
}
