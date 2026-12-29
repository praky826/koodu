/** One tap rings an ordinary phone. The number is typed once and stays on this phone. */
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { keepTel, telOf } from './kept'

const SAMPLE_MS = 2500

type Props = {
  tel: string
  /** The demo: a moment of ringing, and no phone. */
  sample: boolean
  /** After a call: only words, to ring once more. */
  again?: boolean
  /** Their phone was rung just now. */
  onRang: () => void
  onRinging?: (is: boolean) => void
}

export function Dial({ tel, sample, again = false, onRang, onRinging }: Props) {
  const t = useT()
  const [ringing, setRinging] = useState(false)
  const latest = useRef({ onRang, onRinging })
  latest.current = { onRang, onRinging }
  useEffect(() => {
    if (!ringing) return
    latest.current.onRinging?.(true)
    const timer = setTimeout(() => {
      setRinging(false)
      latest.current.onRang()
    }, SAMPLE_MS)
    return () => {
      clearTimeout(timer)
      latest.current.onRinging?.(false)
    }
  }, [ringing])
  // Both words keep their room, so that the button does not change its size under a thumb.
  const words = (
    <span className="ring-words">
      <span aria-hidden={ringing}><I.call />{t('calls.dial')}</span>
      <span aria-hidden={!ringing}><I.call />{t('calls.ringing')}</span>
    </span>
  )
  const testid = again ? 'calls.dial-again' : 'calls.dial'
  if (sample)
    return (
      <Button variant={again ? 'quiet' : 'call'} className={`ring-go ${ringing ? 'ring-now' : ''}`} aria-disabled={ringing} data-testid={testid}
        onClick={() => setRinging(true)}>
        {words}
      </Button>
    )
  return <a className={`bt ${again ? 'b3' : 'bc'} ring-go`} href={`tel:${tel}`} data-testid={testid} onClick={onRang}>{words}</a>
}

/** The number to ring. The sheet's own button saves it (`form`). */
export function TelField({ of, form, onSaved }: { of: string; form: string; onSaved: (tel: string) => void }) {
  const t = useT()
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    keepTel(of, String(new FormData(event.currentTarget).get('tel')))
    onSaved(telOf(of))
  }
  return (
    <form id={form} onSubmit={save}>
      <label>
        {t('elder.phone')}
        <input name="tel" type="tel" required minLength={8} maxLength={20} autoComplete="off" defaultValue={telOf(of)} data-testid="calls.tel" />
      </label>
      <p className="sm" style={{ marginTop: 8 }}>{t('calls.only_here')}</p>
    </form>
  )
}
