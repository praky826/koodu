/** Writing this week's story, with an optional closer version and who gets which. */
import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { useHint } from '../../live'
import { Button, toast } from '../../ui'
import { Sample } from '../../ui/screen'
import { TapToTalk } from '../../ui/TapToTalk'

type CloserTo = 'closest' | 'close'
type Preview = { for: string; closer: string[]; everyone: string[] }

const joined = (before: string, said: string) => (before.trim() ? `${before.trim()} ${said}` : said)

export function Answer({ circlesMoved, onPosted }: { circlesMoved: number; onPosted: () => unknown }) {
  const t = useT()
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [closer, setCloser] = useState('')
  const [closerTo, setCloserTo] = useState<CloserTo>('closest')
  const [preview, setPreview] = useState<Preview>()
  const [polls, setPolls] = useState(0)
  const [sending, setSending] = useState(false)
  const [heard, setHeard] = useState<string>()

  // Only a written closer version is sent, so only then does the preview split people.
  const to = open && closer.trim() ? closerTo : null

  useHint((hint) => hint.type === 'poll' && setPolls((n) => n + 1))
  useEffect(() => {
    let gone = false
    api<Omit<Preview, 'for'>>('POST', '/stories/preview', to ? { closer_to: to } : {}).then(
      (found) => gone || setPreview({ ...found, for: to ?? '' }),
      () => {},
    )
    return () => {
      gone = true
    }
  }, [to, circlesMoved, polls])

  const names = (list: string[]) => list.join(', ') || t('stories.nobody')
  const shown = preview?.for === (to ?? '') ? preview : undefined

  const post = (event: FormEvent) => {
    event.preventDefault()
    setSending(true)
    api('POST', '/stories', { text, ...(to && { closer_text: closer, closer_to: to }) }).then(
      () => onPosted(),
      (problem: ApiError) => {
        setSending(false)
        toast(t(problem.messageKey))
        onPosted()
      },
    )
  }

  return (
    <form className="st" onSubmit={post}>
      <div className="st">
        <textarea
          rows={3}
          maxLength={600}
          value={text}
          data-testid="stories.answer"
          aria-label={t('stories.answer')}
          placeholder={t('stories.answer')}
          onChange={(event) => setText(event.target.value)}
        />
        <TapToTalk
          tidy
          onText={(said, source) => {
            setHeard(source)
            setText((before) => joined(before, said))
          }}
        />
        <Sample source={heard}>{t('stories.sample_words')}</Sample>
      </div>
      <Button
        variant="ghost"
        data-testid="stories.closer"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t('stories.add_closer')}
      </Button>
      {open && (
        <div className="st">
          <textarea
            rows={3}
            maxLength={600}
            value={closer}
            data-testid="stories.closer-text"
            aria-label={t('stories.closer_text')}
            placeholder={t('stories.closer_text')}
            onChange={(event) => setCloser(event.target.value)}
          />
          <TapToTalk
            tidy
            onText={(said, source) => {
              setHeard(source)
              setCloser((before) => joined(before, said))
            }}
          />
          <label>
            {t('stories.closer_to')}
            <select
              value={closerTo}
              data-testid="stories.closer-to"
              onChange={(event) => setCloserTo(event.target.value as CloserTo)}
            >
              <option value="closest">{t('stories.closest')}</option>
              <option value="close">{t('stories.both')}</option>
            </select>
          </label>
        </div>
      )}
      {shown && (
        <div className="sm" data-testid="stories.preview">
          {to ? (
            <>
              <p>{t('stories.gets_closer', { names: names(shown.closer) })}</p>
              <p>{t('stories.gets_other', { names: names(shown.everyone) })}</p>
            </>
          ) : (
            <p>{t('stories.goes_to', { names: names(shown.everyone) })}</p>
          )}
        </div>
      )}
      <Button type="submit" data-testid="stories.post" disabled={sending || !text.trim() || !shown}>
        {t('stories.share')}
      </Button>
    </form>
  )
}
