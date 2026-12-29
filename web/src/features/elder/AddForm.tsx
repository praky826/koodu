/** One grandparent for the group (R18). Nothing is saved without the tick. */
import { useState, type FormEvent } from 'react'
import { api, ApiError, type Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { Foot, Scr } from '../../ui/screen'
import { keepTel } from '../calls/kept'

/** The languages a call can be in (SPEC Languages). */
const CALL = ['en', 'hi', 'bn', 'gu', 'kn', 'ml', 'mr', 'od', 'pa', 'ta', 'te', 'as']

/** `phones`: this server can ring ordinary phones by itself. */
export function AddForm({ group, phones, onSaved }: { group: Group; phones: boolean; onSaved: () => void }) {
  const t = useT()
  const me = useMe()
  const languages = useLanguages()?.filter((language) => CALL.includes(language.code))
  const [lang, setLang] = useState(CALL.includes(me.lang) && me.lang !== 'en' ? me.lang : '')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [hour, setHour] = useState(19)
  const [asked, setAsked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    api('POST', `/groups/${group.id}/elder`, { name, phone, lang, asked, hour }).then(() => {
      keepTel(group.id, phone) // so that this phone can ring them with one tap
      onSaved()
    }, (problem: ApiError) => {
      setError(problem.messageKey)
      setBusy(false)
    })
  }

  return (
    <>
    <Scr pad="4px 20px 24px">
    <div className="elder-band" aria-hidden="true">
      <span className="elder-disc"><I.you /></span>
      <span className="elder-line"><i /><i /><i /></span>
      <span className="elder-tiny"><i /><b>{[...'123456789'].map((key) => <i key={key} />)}</b></span>
    </div>
    {!phones && <p className="lead ct">{t('calls.elder_text')}</p>}
    <p className={phones ? '' : 'sm ct'} style={{ margin: '6px 0 24px' }}>{t(phones ? 'elder.what' : 'elder.what_here')}</p>
    <form id="elder-add" className="stack" onSubmit={save}>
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
        <select data-testid="elder.lang" required value={lang} onChange={(e) => setLang(e.target.value)}>
          <option value="">{t('elder.lang_choose')}</option>
          {languages?.map((language) => (
            <option key={language.code} value={language.code}>{language.native_name}</option>
          ))}
        </select>
      </label>
      {phones && <fieldset className="elder-when">
        <legend>{t('elder.when')}</legend>
        {[10, 19].map((at) => (
          <label key={at}>
            <input type="radio" name="hour" checked={hour === at} onChange={() => setHour(at)} />
            <span>{t(at === 10 ? 'ui.ajji.ten_am' : 'ui.ajji.seven_pm')}</span>
          </label>
        ))}
      </fieldset>}
      <label className="tick cd">
        <input data-testid="elder.asked" type="checkbox" required checked={asked}
          onInvalid={(e) => { e.preventDefault(); setError('elder.asked_first') }}
          onChange={(e) => { setAsked(e.target.checked); setError('') }} />
        <span>{t('elder.asked')}</span>
      </label>
      {error && <p className="error" role="alert">{t(error)}</p>}
    </form>
    </Scr>
    <Foot>
      <Button type="submit" form="elder-add" data-testid="elder.save" disabled={busy}>{t('elder.save')}</Button>
    </Foot>
    </>
  )
}
