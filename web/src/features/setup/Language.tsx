/** /language: the languages the screens can be in, each in its own script (R1). */
import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useAuth } from '../../auth'
import { setLang, useT } from '../../i18n'
import { useLanguages, type Language as Choice } from '../../i18n/server'
import { Welcome, WelcomeSlot } from '../../screens/Welcome'
import { toast } from '../../ui'
import { Foot, Hd, Scr } from '../../ui/screen'

/** Our codes are BCP 47 tags except Odia. */
export const tag = (code: string) => (code === 'od' ? 'or' : code)

/** Someone who has just arrived is told what Koodu is before being asked anything. */
export function Language() {
  const { me } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from
  return me || from ? <Languages /> : <Welcome />
}

function Languages() {
  const t = useT()
  const { me } = useAuth()
  const navigate = useNavigate()
  // Where the person came from: a step of the way in, or Settings.
  const from = (useLocation().state as { from?: string } | null)?.from
  // Set A only: English and the ten languages the screens are translated to. The rest stay on the
  // server for memories, calls and anyone who chose one before.
  const languages = useLanguages()?.filter((language) => language.set === 'A')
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
      <Hd title={t('ui.lang.title')} back={from?.split('?')[0] ?? (me ? '/' : undefined)} />
      <Scr pad={me ? '0 20px 30px' : '0 20px 130px'}>
        <p style={{ margin: '6px 0 10px' }}>{t('ui.lang.hint')}</p>
        {languages?.map((language) => (
          <button key={language.code} type="button" className="li" style={{ minHeight: 66 }}
            data-testid={`setup.lang-${language.code}`} aria-pressed={me ? me.lang === language.code : undefined}
            disabled={busy} onClick={() => void pick(language)}>
            <b className="g" lang={tag(language.code)} dir={language.rtl ? 'rtl' : 'ltr'}>{language.native_name}</b>
            <span className="mu">{language.english_name === language.native_name ? '' : language.english_name}</span>
          </button>
        ))}
      </Scr>
      {!me && (
        <Foot>
          <WelcomeSlot />
        </Foot>
      )}
    </>
  )
}
