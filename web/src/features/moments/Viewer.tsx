/** A courtyard's moments, one at a time. They stay; opening one changes only your own "new". */
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, type ApiError, type Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad, useSync } from '../../live'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av, NoteBar, Sample } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { AskAbout } from '../elder/AskAbout'
import type { ElderCard } from '../elder/types'
import { Replies } from './Replies'
import { ago, type Moment, type Reaction } from './types'

export function Viewer() {
  const t = useT()
  const { id = '' } = useParams()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const now = useSync()?.world.now
  const { data: group } = useLoad<Group>(`/groups/${id}`)
  const { data: elder } = useLoad<ElderCard>(`/groups/${id}/elder`)
  const { data, error, reload } = useLoad<Moment[]>(`/groups/${id}/moments`, ['plant'])
  // The order is fixed when the screen opens, so a new one never moves what you look at.
  const [order, setOrder] = useState<string[]>()
  const [at, setAt] = useState(0)
  const [asking, setAsking] = useState(false)
  const [talking, setTalking] = useState(false)
  const [playing, setPlaying] = useState(false)
  const audio = useRef<HTMLAudioElement>(undefined)

  const close = () => navigate(from ?? `/g/${id}`)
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

  useEffect(() => {
    if (current) void api('POST', `/moments/${current}/seen`).catch(() => {})
    return () => {
      audio.current?.pause()
      audio.current = undefined
      setPlaying(false)
    }
  }, [current])

  const go = (step: number) => {
    if (at + step >= list.length) return close()
    setAt(Math.max(0, at + step))
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (asking || talking) return
      if (event.key === 'ArrowRight') go(1)
      if (event.key === 'ArrowLeft') go(-1)
      if (event.key === 'Escape') close()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })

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
  const react = (kind: Reaction) =>
    api(moment!.my[kind] ? 'DELETE' : 'PUT', `/moments/${moment!.id}/react/${kind}`).then(reload, (problem: ApiError) =>
      toast(t(problem.messageKey)),
    )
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

  if (!moment)
    return (
      <div className="full dark">
        <div className="hd">
          <button type="button" className="rd" aria-label={t('ui.common.close')} onClick={close}>
            <I.x />
          </button>
        </div>
        {(error || (data && order)) && (
          <div className="abs ct st" style={{ left: 24, right: 24, top: '34%' }}>
            <h2>{t('moments.empty')}</h2>
            <p>{t('moments.empty_help')}</p>
            {!error && (
              <Button onClick={() => navigate(`/moments/new?g=${id}`)}>
                <I.cam />
                {t('moments.take')}
              </Button>
            )}
          </div>
        )}
      </div>
    )

  const name = moment.mine ? t('ui.common.you') : moment.from.name
  return (
    <div className="full dark moments-viewer" data-testid="moments.viewer">
      <img className="full lk" src={moment.image_url} alt="" style={{ opacity: 0.55 }} />
      <img key={moment.id} className="full moments-shown" src={moment.image_url} alt={t('moments.photo_from', { name, when: ago(moment.at, now) })} />
      <div className="shade" style={{ pointerEvents: 'none' }} />
      <div className="moments-dim" />

      <div className="abs sgm" style={{ top: 'calc(var(--sb) + 6px)', left: 16, right: 16 }} role="img" aria-label={t('moments.position', { n: at + 1, all: list.length })}>
        {list.map((one, i) => (
          <i key={one.id}>
            <b style={{ width: i <= at ? '100%' : 0 }} />
          </i>
        ))}
      </div>
      <div className="hd" style={{ top: 'calc(var(--sb) + 14px)', padding: '0 14px', gap: 10 }}>
        <Av id={moment.from.id} name={moment.from.name} size={44} />
        <span className="g">
          <b>{name}</b>
          <br />
          <span className="sm">{ago(moment.at, now)}{group && ` · ${group.name}`}</span>
        </span>
        {moment.mine && (
          <button type="button" className="chip" onClick={() => setAsking(true)}>
            {t('moments.delete')}
          </button>
        )}
        <button type="button" className="rd" aria-label={t('ui.common.close')} onClick={close}>
          <I.x />
        </button>
      </div>

      <button type="button" className="moments-zone" disabled={at === 0} aria-label={t('moments.previous')} onClick={() => go(-1)}>
        <span className="rd">
          <I.back />
        </span>
      </button>
      <button type="button" className="moments-zone right" aria-label={t(at + 1 < list.length ? 'moments.next_one' : 'ui.common.close')} onClick={() => go(1)}>
        {at + 1 < list.length && (
          <span className="rd">
            <I.go />
          </span>
        )}
      </button>

      <div className="abs moments-foot">
        {moment.caption && <Words key={moment.id} kind="moment" id={moment.id} text={moment.caption} lang={moment.lang} style={{ fontSize: 19 }} />}
        {moment.voice_url && (
          <NoteBar len={moment.voice_len ?? 0} playing={playing} onToggle={hear} label={t(playing ? 'ui.words.stop' : 'ui.viewer.voice', { name })} />
        )}
        {moment.transcript && (
          <div style={{ marginTop: 10 }}>
            <Sample source={moment.source} />
            {moment.caption ? (
              <p dir="auto" lang={moment.lang}>
                {moment.transcript}
              </p>
            ) : (
              <Words kind="moment" id={moment.id} text={moment.transcript} lang={moment.lang} listen={false} />
            )}
          </div>
        )}
        <div className="rw" style={{ gap: 10, marginTop: 14 }}>
          {(
            [
              ['love', I.heart, 'ui.viewer.love'],
              ['laugh', I.laugh, 'ui.viewer.funny'],
            ] as const
          ).map(([kind, Icon, label]) => (
            <button
              key={kind}
              type="button"
              className={`bt ${moment.my[kind] ? 'b1' : 'moments-react'}`}
              data-testid={`moments.${kind}`}
              aria-pressed={moment.my[kind]}
              onClick={() => void react(kind)}
            >
              <Icon />
              {t(label)}
              {moment.counts[kind] > 0 && <span>{moment.counts[kind]}</span>}
            </button>
          ))}
        </div>
        <button type="button" className="bt moments-react" style={{ marginTop: 10 }} data-testid="moments.reply" onClick={() => setTalking(true)}>
          <I.chat />
          {moment.replies ? (moment.replies === 1 ? t('moments.replies_one') : t('moments.replies', { n: moment.replies })) : t('moments.reply')}
        </button>
        {elder?.name && <AskAbout key={moment.id} group={id} moment={moment.id} name={elder.name} />}
        {moment.groups && moment.groups.length > 1 && (
          <p className="ct sm" style={{ marginTop: 10 }}>
            {t('moments.also_in', { groups: moment.groups.join(', ') })}
          </p>
        )}
      </div>

      {talking && <Replies moment={moment.id} g={id} group={group?.name ?? ''} onClose={() => { setTalking(false); void reload() }} />}
      {asking && (
        <Sheet title={t('moments.delete_ask')} onClose={() => setAsking(false)}>
          <p>{t('moments.delete_help')}</p>
          <Button variant="danger" data-testid="moments.delete-yes" onClick={remove}>
            {t('moments.delete_yes')}
          </Button>
        </Sheet>
      )}
    </div>
  )
}
