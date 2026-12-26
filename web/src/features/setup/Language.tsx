/** /language: the first screen, each language in its own script (R1). */
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useAuth } from '../../auth'
import { setLang, useT } from '../../i18n'
import { useLanguages, type Language as Choice } from '../../i18n/server'
import { Header, toast } from '../../ui'

/** Our codes are BCP 47 tags except Odia. */
export const tag = (code: string) => (code === 'od' ? 'or' : code)

export function Language() {
  const t = useT()
  const { me } = useAuth()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const languages = useLanguages()
  const [busy, setBusy] = useState(false)

  const pick = async ({ code }: Choice) => {
    setBusy(true)
    await setLang(code)
    try {
      // Picking the same one again keeps the "Listen in" choice.
      if (me && me.lang !== code) await api('PATCH', '/me', { lang: code, voice_lang: code })
    } catch (problem) {
      await setLang(me!.lang)
      toast(t((problem as ApiError).messageKey))
      setBusy(false)
      return
    }
    navigate(from ?? '/', { replace: true })
  }

  return (
    <>
      <Header title={t('setup.choose')} back={me ? (from ?? '/') : undefined} />
      <div className="setup-languages">
        {languages?.map((language) => (
          <button key={language.code} type="button" className="btn btn-ghost" data-testid={`setup.lang-${language.code}`}
            aria-pressed={me ? me.lang === language.code : undefined} disabled={busy} onClick={() => void pick(language)}>
            <span lang={tag(language.code)} dir={language.rtl ? 'rtl' : 'ltr'}>{language.native_name}</span>
          </button>
        ))}
      </div>
    </>
  )
}
