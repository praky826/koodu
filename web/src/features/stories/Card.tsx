/** A story shared with you. Love and reply go to its author alone. */
import { useState, type FormEvent } from 'react'
import { api, ApiError, type Person } from '../../api'
import { Slot } from '../../features'
import { useT } from '../../i18n'
import { SeeTranslation } from '../../i18n/SeeTranslation'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { Av } from '../../ui/screen'

export type StoryCard = {
  id: string
  from: Person
  locked: boolean
  text?: string
  lang?: string
  loved?: boolean
  is_new: boolean
}

type Props = { card: StoryCard; fresh: boolean; onChange: () => unknown }

export function Card({ card, fresh, onChange }: Props) {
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
    <article className="st" data-testid="stories.card" style={{ padding: '16px 0', borderBottom: '1px solid var(--line)' }}>
      <div className="rw">
        <Av name={name} />
        <b className="g">{name}</b>
        {fresh && (
          <span className="sm" style={{ background: 'var(--go)', color: 'var(--dk)', borderRadius: 999, padding: '0 12px', fontWeight: 600 }}>
            {t('stories.new')}
          </span>
        )}
      </div>
      {card.locked ? (
        <p className="rw" style={{ gap: 8 }}>
          <I.lock />
          {t('stories.locked')}
        </p>
      ) : (
        <>
          <div>
            <p style={{ whiteSpace: 'pre-wrap', color: 'var(--ink)' }} dir="auto">
              {card.text}
            </p>
            <SeeTranslation kind="story" id={card.id} lang={card.lang} />
          </div>
          <div className="rw" style={{ gap: 10 }}>
            <Button
              variant="ghost"
              data-testid="stories.love"
              aria-pressed={loved}
              style={loved ? { background: 'var(--soft)', boxShadow: 'inset 0 0 0 2.5px var(--go)' } : undefined}
              onClick={love}
            >
              <I.heart style={loved ? { fill: 'currentColor' } : undefined} />
              {t('stories.love')}
              {loved && <I.chk />}
            </Button>
            <Button
              variant="ghost"
              aria-expanded={replying}
              onClick={() => {
                setReplying(!replying)
                setSent(false)
              }}
            >
              {t('stories.reply')}
            </Button>
          </div>
          {replying && (
            <form className="st" onSubmit={reply}>
              <input
                autoFocus
                type="text"
                value={text}
                maxLength={200}
                autoComplete="off"
                data-testid="stories.reply"
                aria-label={t('stories.reply_to', { name })}
                placeholder={t('stories.reply_to', { name })}
                onChange={(event) => setText(event.target.value)}
              />
              <Button type="submit" variant="ghost" data-testid="stories.send-reply">
                {t('stories.send')}
              </Button>
            </form>
          )}
          {sent && <p role="status">{t('stories.sent', { name })}</p>}
          <Slot name="content_menu" kind="story" id={card.id} />
        </>
      )}
    </article>
  )
}
