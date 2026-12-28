/** One tap rings an ordinary phone. The number is typed once and stays on this phone. */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { keepTel, telOf } from './kept'

/** `of`: a grandparent's group, or a person's id. `onRang`: their phone was rung just now. */
export function Dial({ of, onRang }: { of: string; onRang: () => void }) {
  const t = useT()
  const [tel, setTel] = useState(() => telOf(of))
  const [typing, setTyping] = useState(false)
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    keepTel(of, String(new FormData(event.currentTarget).get('tel')))
    setTel(telOf(of))
    setTyping(false)
  }
  if (tel && !typing)
    return (
      <>
        <a className="bt b1" href={`tel:${tel}`} data-testid="calls.dial" onClick={onRang}><I.call />{t('calls.dial')}</a>
        <p className="sm ct">
          {t('calls.ordinary')}{' '}
          <button type="button" className="quest-link" onClick={() => setTyping(true)}>{t('calls.change')}</button>
        </p>
      </>
    )
  return (
    <form className="st" onSubmit={save}>
      <label>
        {t('elder.phone')}
        <input name="tel" type="tel" required minLength={8} maxLength={20} autoComplete="off" defaultValue={tel} data-testid="calls.tel" />
      </label>
      <p className="sm">{t('calls.only_here')}</p>
      <Button type="submit" data-testid="calls.keep">{t('calls.keep')}</Button>
    </form>
  )
}

const SAMPLE_MS = 2500

/** The demo: the same button, a moment of ringing, and a label that no phone rings. */
export function SampleDial({ onRang }: { onRang: () => void }) {
  const t = useT()
  const [ringing, setRinging] = useState(false)
  const done = useRef(onRang)
  done.current = onRang
  useEffect(() => {
    if (!ringing) return
    const timer = setTimeout(() => done.current(), SAMPLE_MS)
    return () => clearTimeout(timer)
  }, [ringing])
  return (
    <>
      <Button disabled={ringing} data-testid="calls.dial" onClick={() => setRinging(true)}><I.call />{t(ringing ? 'calls.ringing' : 'calls.dial')}</Button>
      <p className="ct" role="status"><span className="sample">{t('calls.sample_phone')}</span></p>
    </>
  )
}
