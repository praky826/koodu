/**
 * Something to ask a grandparent about a photo, in their language. It is made the first time
 * anybody opens it and kept with the photo, so nothing is asked of a model just by scrolling.
 */
import { useEffect, useState } from 'react'
import { api } from '../../api'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { Sample } from '../../ui/screen'
import { Words } from '../../ui/Words'
import type { Starter } from './types'
import './elder.css'

/** `bare`: under a heading that already says what it is. */
export function AskAbout({ group, moment, name, open = false, bare = false }: { group: string; moment: string; name: string; open?: boolean; bare?: boolean }) {
  const t = useT()
  const [shown, setShown] = useState(open)
  const [starter, setStarter] = useState<Starter | null>()
  useEffect(() => {
    if (!shown) return
    let gone = false
    api<Starter>('POST', `/groups/${group}/elder/starters/${moment}`).then(
      (found) => gone || setStarter(found),
      () => gone || setStarter(null),
    )
    return () => {
      gone = true
    }
  }, [shown, group, moment])

  // A question is an extra: without one, nothing is missing.
  if (starter === null) return null
  if (!shown)
    return (
      <button type="button" className="bt moments-react" style={{ marginTop: 10 }} data-testid="elder.ask" onClick={() => setShown(true)}>
        <I.call />
        {t('elder.ask_about', { name })}
      </button>
    )
  return (
    <div className={bare ? 'elder-asked' : 'elder-ask'} data-testid="elder.starter" aria-live="polite">
      {!bare && <span className="mu sm">{t('elder.ask_about', { name })}</span>}
      {!starter && <p className="sm">{t('elder.thinking')}</p>}
      {starter?.id && <Words kind="starter" id={starter.id} text={starter.text} lang={starter.lang} />}
      {starter && !starter.id && <p lang={starter.lang} dir="auto" style={{ color: 'var(--ink)' }}>{starter.text}</p>}
      {starter && <Sample source={starter.source === 'fake' ? 'fake' : ''} />}
    </div>
  )
}
