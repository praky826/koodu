/**
 * The one way to ring anybody: who, something to talk about, and one clay button, which alone
 * rings. Afterwards the whole sheet is one question. The plant grows on their word: nothing
 * checks it, as that would mean watching people's phones, and nobody learns who called.
 */
import { useId, useState, type ReactNode } from 'react'
import { useT } from '../../i18n'
import { Button, Sheet, toast } from '../../ui'
import { I } from '../../ui/icons'
import { useNewHeading } from '../../ui/screen'
import { Dial, TelField } from './Dial'
import { telOf } from './kept'

type Props = {
  name: string
  face: (size: number) => ReactNode
  /** Whose number it is: a grandparent's group, or a person's id. */
  of: string
  sample: boolean
  /** Rings them in the app, in place of their phone. */
  inApp?: () => void
  busy: boolean
  onTalked: () => void
  onClose: () => void
  children: ReactNode
}

export function RingSheet({ name, face, of, sample, inApp, busy, onTalked, onClose, children }: Props) {
  const t = useT()
  const form = useId()
  const [tel, setTel] = useState(() => telOf(of))
  const [typing, setTyping] = useState(false)
  const [ringing, setRinging] = useState(false)
  const [after, setAfter] = useState(false)
  const heading = useNewHeading(after)
  const phone = !inApp && !sample
  const needsTel = phone && (!tel || typing)
  const asked = () => setAfter(true)

  if (after)
    return (
      <Sheet title={name} onClose={onClose} testid="calls.sheet">
        <section className="ring-after" data-testid="calls.after">
          <span className={`ring-face ${ringing ? 'on' : ''}`}>{face(112)}</span>
          <h2 ref={heading} tabIndex={-1} className="lead">{t('calls.did_talk', { name })}</h2>
          <Button className="ring-go" disabled={busy} data-testid="calls.talked" onClick={onTalked}><I.heart />{t('calls.talked')}</Button>
          <Button className="ring-go" variant="ghost" disabled={busy} data-testid="calls.no_answer" onClick={() => { onClose(); toast(t('calls.no_answer_text')) }}>{t('calls.no_answer')}</Button>
          <p className="sm">{t('calls.talked_text')}</p>
          {inApp ? (
            <Button variant="quiet" data-testid="calls.dial-again" onClick={inApp}><I.call />{t('calls.call_one', { name })}</Button>
          ) : (
            (sample || tel) && <Dial again tel={tel} sample={sample} onRang={asked} onRinging={setRinging} />
          )}
          {sample && <p><span className="sample">{t(inApp ? 'calls.sample' : 'calls.sample_phone')}</span></p>}
        </section>
      </Sheet>
    )
  return (
    <Sheet title={t('calls.call_one', { name })} onClose={onClose} testid="calls.sheet"
      face={<span className={`ring-face ${ringing ? 'on' : ''}`}>{face(64)}</span>}
      foot={<>
        {sample ? (
          <p className="ct" role="status"><span className="sample">{t(inApp ? 'calls.sample' : 'calls.sample_phone')}</span></p>
        ) : phone && !needsTel ? (
          <p className="sm ct">{t('calls.ordinary')}</p>
        ) : null}
        {needsTel ? (
          <Button type="submit" form={form} data-testid="calls.keep">{t('calls.keep')}</Button>
        ) : inApp ? (
          <Button variant="call" className="ring-go" data-testid="calls.dial" onClick={inApp}><I.call />{t('calls.call_one', { name })}</Button>
        ) : (
          <Dial tel={tel} sample={sample} onRang={asked} onRinging={setRinging} />
        )}
      </>}
      more={<Button variant="quiet" disabled={ringing} data-testid="calls.another-way" onClick={asked}>{t('calls.talked_already')}</Button>}
    >
      <div className="ring-mid">
        {needsTel && <TelField of={of} form={form} onSaved={(kept) => { setTel(kept); setTyping(false) }} />}
        {children}
        {phone && !needsTel && <p><Button variant="quiet" className="flush" style={{ width: 'auto' }} onClick={() => setTyping(true)}>{t('calls.change')}</Button></p>}
      </div>
    </Sheet>
  )
}
