/** One open photo after another. Moving on or closing removes it for this person. */
import { useEffect, useRef, useState } from 'react'
import { api, ApiError, type Person } from '../../api'
import { getLang, useT } from '../../i18n'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { useSync } from '../../live'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { SignedInBar } from '../../ui/StatusBar'
import { hush, speak } from '../../ui/speak'
import { show, viewing, type Open } from './store'

type Opened = {
  image_url: string
  caption: string | null
  caption_lang: string | null
  voice_url?: string
  from: Person
}

export function Viewer() {
  const open = viewing.use()
  return open ? <OpenPhoto key={open.queue[0]} open={open} /> : null
}

function OpenPhoto({ open }: { open: Open }) {
  const t = useT()
  const id = open.queue[0]
  const now = useSync()?.world.now
  const dialog = useRef<HTMLDialogElement>(null)
  const sound = useRef<HTMLAudioElement>(null)
  const [photo, setPhoto] = useState<Opened>()

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
    return () => {
      sound.current?.pause()
      hush()
    }
  }, [])

  const next = () => show({ ...open, queue: open.queue.slice(1), laugh: false, heart: false })
  const moveOn = () => {
    void api('POST', `/photos/${id}/close`).catch(() => {})
    next()
  }

  useEffect(() => {
    api<Opened>('POST', `/photos/${id}/open`).then(setPhoto, (problem: ApiError) => {
      // Finished or not ours: move on. Otherwise the network: put it away unopened.
      if (problem.status === 404 || problem.status === 410) next()
      else {
        toast(t(problem.messageKey))
        show(null)
      }
    })
  }, [id])

  const toggle = (which: 'laugh' | 'heart') => {
    const chosen = { ...open, [which]: !open[which] }
    show(chosen)
    api('PUT', `/photos/${id}/reactions`, { laugh: chosen.laugh, heart: chosen.heart }).catch(() => show(open))
  }

  /** The sender's voice if there is one, else the words read by the browser. */
  const hear = () => {
    if (photo?.voice_url) {
      const audio = (sound.current ??= new Audio(photo.voice_url))
      if (audio.paused) void audio.play().catch(() => {})
      else audio.pause()
      return
    }
    const synth = window.speechSynthesis
    if (!synth) return toast(t('ui.common.no_read_aloud'))
    if (synth.speaking) return synth.cancel()
    speak(photo!.caption!, photo!.caption_lang ?? getLang(), { rate: 0.92 })
  }

  const hours = Math.floor((Date.parse(now ?? '') - Date.parse(open.sent[id])) / 3600000)
  const ago = !(hours >= 1)
    ? t('ui.viewer.just_now')
    : hours === 1
      ? t('ui.viewer.hour_ago')
      : t('ui.viewer.hours_ago', { n: hours })
  const at = open.total - open.queue.length

  return (
    <dialog
      ref={dialog}
      className="layer"
      data-testid="photos.viewer"
      aria-label={t('photos.photo')}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        moveOn()
      }}
    >
      <div className="full dark">
        {photo && <img className="full" src={photo.image_url} alt={t('photos.photo')} />}
        <div className="shade" />
      </div>
      <div style={{ color: '#fff' }}>
        <SignedInBar />
        <div className="abs sgs w" style={{ top: 'calc(var(--sb) - 4px)', left: 16, right: 16 }}>
          {Array.from({ length: open.total }, (_, i) => (
            <i key={i} className={i <= at ? 'on' : ''} />
          ))}
        </div>
        <div className="hd" style={{ paddingLeft: 18, top: 'calc(var(--sb) + 6px)' }}>
          <span className="g">
            {photo && (
              <>
                <b style={{ fontSize: 20 }}>{photo.from.name}</b>
                <br />
                <span className="sm">{ago}</span>
              </>
            )}
          </span>
          <button type="button" className="rd" data-testid="photos.next" aria-label={t('ui.common.close')} onClick={moveOn}>
            <I.x />
          </button>
        </div>
        {photo && (
          <div className="abs st" style={{ left: 20, right: 20, bottom: 'max(28px, env(safe-area-inset-bottom))' }}>
            {(photo.voice_url || photo.caption) && (
              <button type="button" className="rw" style={{ width: '100%', textShadow: '0 1px 5px #000' }} onClick={hear}>
                <span className="cb" style={{ margin: 0, background: 'var(--sprout)', color: 'var(--dk)', flex: 'none' }}>
                  <I.play />
                </span>
                <span className="g" style={{ fontSize: 20, fontWeight: 600, lineHeight: 1.3 }}>
                  {photo.caption ?? t('ui.viewer.voice', { name: photo.from.name })}
                </span>
              </button>
            )}
            {photo.caption && <SeeTranslation kind="photo" id={id} lang={photo.caption_lang ?? undefined} />}
            <div className="rw" style={{ gap: 10, marginTop: 18 }}>
              {(
                [
                  ['heart', I.heart, 'ui.viewer.love'],
                  ['laugh', I.laugh, 'ui.viewer.funny'],
                ] as const
              ).map(([which, Icon, label]) => (
                <button
                  key={which}
                  type="button"
                  className="bt"
                  data-testid={`photos.${which}`}
                  aria-pressed={open[which]}
                  style={{ flex: 1, width: 'auto', background: open[which] ? 'var(--sprout)' : 'var(--night)', color: open[which] ? 'var(--dk)' : '#fff' }}
                  onClick={() => toggle(which)}
                >
                  <Icon />
                  {t(label)}
                </button>
              ))}
            </div>
            <p className="ct sm" style={{ color: '#fff' }}>
              {t('ui.viewer.only', { name: photo.from.name })}
            </p>
          </div>
        )}
      </div>
    </dialog>
  )
}
