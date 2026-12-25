/** One open photo. Moving on or closing removes it for this person. */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, ApiError, type Person } from '../../api'
import { Slot } from '../../features'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { useT } from '../../i18n'
import { Button, toast } from '../../ui'
import { show, viewing, type Open } from './store'

type Opened = {
  image_url: string
  caption: string | null
  caption_lang: string | null
  from: Person
  group_name: string
}

export function Viewer() {
  const open = viewing.use()
  return open ? <OpenPhoto key={open.queue[0]} open={open} /> : null
}

function OpenPhoto({ open }: { open: Open }) {
  const t = useT()
  const id = open.queue[0]
  const dialog = useRef<HTMLDialogElement>(null)
  const [photo, setPhoto] = useState<Opened>()
  const [text, setText] = useState('')
  const [replied, setReplied] = useState(false)

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])

  const next = () => show({ queue: open.queue.slice(1), laugh: false, heart: false })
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
    const now = { ...open, [which]: !open[which] }
    show(now)
    api('PUT', `/photos/${id}/reactions`, { laugh: now.laugh, heart: now.heart }).catch(() => show(open))
  }

  const reply = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    api('POST', `/photos/${id}/reply`, { text }).then(
      () => {
        setText('')
        setReplied(true)
      },
      (problem: ApiError) => toast(t(problem.messageKey)),
    )
  }

  return (
    <dialog
      ref={dialog}
      className="photos-viewer"
      data-testid="photos.viewer"
      aria-label={t('photos.photo')}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        moveOn()
      }}
    >
      <div className="photos-viewer-body">
        {photo && (
          <>
            <h2>{photo.from.name}</h2>
            <p className="hint">{photo.group_name}</p>
            <img src={photo.image_url} alt={t('photos.photo')} />
            {photo.caption && (
              <div>
                <p>{photo.caption}</p>
                <SeeTranslation kind="photo" id={id} lang={photo.caption_lang ?? undefined} />
              </div>
            )}
            <div className="photos-pair">
              {(['laugh', 'heart'] as const).map((which) => (
                <button
                  key={which}
                  type="button"
                  className="photos-react"
                  data-testid={`photos.${which}`}
                  aria-label={t(`photos.${which}`)}
                  aria-pressed={open[which]}
                  onClick={() => toggle(which)}
                >
                  <span aria-hidden="true">{which === 'laugh' ? '😂' : '❤️'}</span>
                </button>
              ))}
            </div>
            <form className="photos-reply" onSubmit={reply}>
              <input
                value={text}
                maxLength={200}
                autoComplete="off"
                data-testid="photos.reply"
                aria-label={t('photos.reply')}
                placeholder={t('photos.reply')}
                onChange={(event) => {
                  setText(event.target.value)
                  setReplied(false)
                }}
              />
              <button type="submit" className="btn btn-ghost" data-testid="photos.send-reply">
                {t('photos.send')}
              </button>
            </form>
            {replied && <p role="status">{t('photos.reply_sent')}</p>}
            <Slot name="content_menu" kind="photo" id={id} />
          </>
        )}
        <Button data-testid="photos.next" onClick={moveOn}>
          {open.queue.length > 1 ? t('photos.next') : t('core.close')}
        </Button>
      </div>
    </dialog>
  )
}
