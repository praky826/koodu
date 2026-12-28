/** One grandparent for the group (R18). Nothing is saved without the tick. */
import { useState, type FormEvent } from 'react'
import { api, ApiError, type Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { Button } from '../../ui'
import { keepTel } from '../calls/kept'

/** The languages a call can be in (SPEC Languages). */
const CALL = ['en', 'hi', 'bn', 'gu', 'kn', 'ml', 'mr', 'od', 'pa', 'ta', 'te', 'as']

export function AddForm({ group, onSaved }: { group: Group; onSaved: () => void }) {
  const t = useT()
  const me = useMe()
  const languages = useLanguages()?.filter((language) => CALL.includes(language.code))
  const [lang, setLang] = useState(CALL.includes(me.lang) ? me.lang : 'en')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [asked, setAsked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    api('POST', `/groups/${group.id}/elder`, { name, phone, lang, asked, hour: 19 }).then(() => {
      keepTel(group.id, phone) // so that this phone can ring them with one tap
      onSaved()
    }, (problem: ApiError) => {
      setError(problem.messageKey)
      setBusy(false)
    })
  }

  return (
    <form className="st elder-form" onSubmit={save}>
      <label>
        {t('elder.name')}
        <input type="text" data-testid="elder.name" required maxLength={40} value={name}
          onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        {t('elder.phone')}
        <input data-testid="elder.phone" type="tel" required maxLength={20} value={phone}
          onChange={(e) => setPhone(e.target.value)} />
      </label>
      <label>
        {t('elder.lang')}
        <select data-testid="elder.lang" value={lang} onChange={(e) => setLang(e.target.value)}>
          {languages?.map((language) => (
            <option key={language.code} value={language.code}>{language.native_name}</option>
          ))}
        </select>
      </label>
      <label className="elder-tick">
        <input data-testid="elder.asked" type="checkbox" required checked={asked}
          onChange={(e) => setAsked(e.target.checked)} />
        <span>{t('elder.asked')}</span>
      </label>
      {error && <p className="elder-error" role="alert">{t(error)}</p>}
      <Button type="submit" data-testid="elder.save" disabled={busy}>
        {t('elder.save')}
      </Button>
    </form>
  )
}
