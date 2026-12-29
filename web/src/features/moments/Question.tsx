/**
 * Something to ask a grandparent about this photo, in their language, and the button that rings
 * them. It rises under the photo. The question is made the first time anybody opens it and kept
 * with the photo, so nothing is asked of a model just by looking.
 */
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Av, Sample } from '../../ui/screen'
import { Words } from '../../ui/Words'
import { RingElder } from '../calls/RingElder'
import type { ElderCard, Starter } from '../elder/types'

/** A speech bubble with a question mark: it asks, it does not ring. */
export const AskMark = () => (
  <svg className="i" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M4 4.500h16v12h-8.500L7 20v-3.500H4zM9.800 8.600a2.200 2.200 0 1 1 3.300 1.900c-.8.5-1.100.8-1.100 1.500M12 14v.1" />
  </svg>
)

export function Question({ group, moment, elder, onClose, onRing }: { group: string; moment: string; elder: ElderCard; onClose: () => void; onRing: (open: boolean) => void }) {
  const t = useT()
  const [starter, setStarter] = useState<Starter | null>()
  const [ringing, setRinging] = useState(false)
  const [tries, setTries] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    let gone = false
    setStarter(undefined)
    api<Starter>('POST', `/groups/${group}/elder/starters/${moment}`).then(
      (found) => gone || setStarter(found),
      () => gone || setStarter(null),
    )
    return () => {
      gone = true
    }
  }, [group, moment, tries])
  const ring = (open: boolean) => {
    setRinging(open)
    onRing(open)
  }
  const { name } = elder
  return (
    <section className="mv-ask" aria-labelledby="mv-ask" data-testid="elder.starter">
      <div className="rw mv-ask-head">
        <Av name={name} src={elder.photo} size={44} />
        <h2 id="mv-ask" ref={heading} tabIndex={-1} className="g" aria-label={t('elder.ask_about', { name })}>{t('calls.ask')}</h2>
        <button type="button" className="rd" aria-label={t('core.close')} data-testid="elder.ask-close" onClick={onClose}><I.x /></button>
      </div>
      {starter && <span><Sample source={starter.source === 'fake' ? 'fake' : ''} /></span>}
      <div className="mv-ask-mid" aria-live="polite">
        {starter === undefined && <p>{t('elder.thinking')}</p>}
        {starter === null && (
          <div className="rw">
            <p className="g">{t('errors.unavailable')}</p>
            <button type="button" className="quest-link" onClick={() => setTries(tries + 1)}>{t('quest.again')}</button>
          </div>
        )}
        {starter?.id && <Words kind="starter" id={starter.id} text={starter.text} lang={starter.lang} className="lead" />}
        {starter && !starter.id && <p className="lead" lang={starter.lang} dir="auto">{starter.text}</p>}
      </div>
      <Button variant="call" data-testid="elder.ask-call" onClick={() => ring(true)}><I.call />{t('calls.call_one', { name })}</Button>
      {ringing && <RingElder group={group} elder={elder} onClose={() => ring(false)} />}
    </section>
  )
}
