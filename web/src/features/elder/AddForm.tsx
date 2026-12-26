/** One grandparent for the group (R18). Nothing is saved without the tick. */
import { useState, type FormEvent } from 'react'
import { api, ApiError, type Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { Button, Sheet } from '../../ui'

/** The languages a call can be in (SPEC Languages). */
const CALL = ['en', 'hi', 'bn', 'gu', 'kn', 'ml', 'mr', 'od', 'pa', 'ta', 'te', 'as']

export function AddForm({ group, onClose }: { group: Group; onClose: () => void }) {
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
    api('POST', `/groups/${group.id}/elder`, { name, phone, lang, asked }).then(onClose, (problem: ApiError) => {
      setError(problem.messageKey)
      setBusy(false)
    })
  }

  return (
    <Sheet title={t('elder.add')} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <label>
          {t('elder.name')}
          <input data-testid="elder.name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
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
        <label className="tick">
          <input data-testid="elder.asked" type="checkbox" required checked={asked}
            onChange={(e) => setAsked(e.target.checked)} />
          <span>{t('elder.asked')}</span>
        </label>
        {error && <p className="error" role="alert">{t(error)}</p>}
        <button type="submit" className="btn btn-primary" data-testid="elder.save" disabled={busy}>
          {t('elder.save')}
        </button>
      </form>
    </Sheet>
  )
}
