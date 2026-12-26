/** A story shared with you. Love and reply go to its author alone. */
import { useState, type FormEvent } from 'react'
import { api, ApiError, type Person } from '../../api'
import { Slot } from '../../features'
import { useT } from '../../i18n'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { toast } from '../../ui'

export type StoryCard = {
  id: string
  from: Person
  locked: boolean
  text?: string
  lang?: string
  loved?: boolean
  is_new: boolean
}

export function Card({ card, fresh, onChange }: { card: StoryCard; fresh: boolean; onChange: () => unknown }) {
  const t = useT()
  const [pressed, setPressed] = useState<boolean>()
  const [replying, setReplying] = useState(false)
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const loved = pressed ?? card.loved ?? false
  const name = card.from.name

  const report = (problem: ApiError) => toast(t(problem.messageKey))
  const love = () => {
    setPressed(!loved)
    api('PUT', `/stories/${card.id}/love`, { on: !loved }).then(onChange, (problem: ApiError) => {
      setPressed(undefined)
      report(problem)
    })
  }
  const reply = (event: FormEvent) => {
    event.preventDefault()
    if (!text.trim()) return
    api('POST', `/stories/${card.id}/reply`, { text }).then(() => {
      setText('')
      setReplying(false)
      setSent(true)
    }, report)
  }

  return (
    <article className="card stack" data-testid="stories.card">
      <div className="stories-from">
        <b className="grow">{name}</b>
        {fresh && <span className="stories-new">{t('stories.new')}</span>}
      </div>
      {card.locked ? (
        <p className="hint">
          <span aria-hidden="true">🔒 </span>
          {t('stories.locked')}
        </p>
      ) : (
        <>
          <div>
            <p className="stories-words" dir="auto">{card.text}</p>
            <SeeTranslation kind="story" id={card.id} lang={card.lang} />
          </div>
          <div className="stories-actions">
            <button type="button" className="stories-action" data-testid="stories.love" aria-pressed={loved} onClick={love}>
              <span aria-hidden="true">{loved ? '❤️' : '🤍'} </span>
              {t('stories.love')}
            </button>
            <button type="button" className="stories-action" aria-expanded={replying}
              onClick={() => { setReplying(!replying); setSent(false) }}>
              <span aria-hidden="true">💬 </span>
              {t('stories.reply')}
            </button>
          </div>
          {replying && (
            <form className="stories-reply" onSubmit={reply}>
              <input
                autoFocus
                value={text}
                maxLength={200}
                autoComplete="off"
                data-testid="stories.reply"
                aria-label={t('stories.reply_to', { name })}
                placeholder={t('stories.reply_to', { name })}
                onChange={(event) => setText(event.target.value)}
              />
              <button type="submit" className="btn btn-ghost" data-testid="stories.send-reply">
                {t('stories.send')}
              </button>
            </form>
          )}
          {sent && <p role="status">{t('stories.sent', { name })}</p>}
          <Slot name="content_menu" kind="story" id={card.id} />
        </>
      )}
    </article>
  )
}
