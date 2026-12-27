/** What a person chooses about language besides the screen text. */
import { api, type Me } from '../../api'
import { getLang, useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'

/** Set B has no voice: offer a set A language to listen in (SPEC Languages). */
export function ListenIn({ me }: { me: Me }) {
  const t = useT()
  const languages = useLanguages()
  if (languages?.find((l) => l.code === me.lang)?.set !== 'B') return null
  const spoken = languages.filter((l) => l.set === 'A')
  const value = spoken.some((l) => l.code === me.voice_lang) ? me.voice_lang : ''
  return (
    <label className="setup-listen" data-testid="setup.listen-in">
      {t('setup.listen_in')}
      <select value={value} onChange={(event) => void api('PATCH', '/me', { voice_lang: event.target.value || me.lang }).catch(() => {})}>
        <option value="">{t('setup.text_only')}</option>
        {spoken.map((l) => (
          <option key={l.code} value={l.code}>{l.native_name}</option>
        ))}
      </select>
    </label>
  )
}

/** For a language with no catalogue: the screens are in English, and say so. */
export function Learning({ lang = getLang() }: { lang?: string }) {
  const t = useT()
  const language = useLanguages()?.find((l) => l.code === lang)
  if (language?.catalogue !== 'none') return null
  return <p role="status" className="sm setup-learning">{t('setup.learning')}</p>
}
