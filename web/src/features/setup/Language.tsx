/** /language: every language, in its own script (R1). */
import { useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useAuth } from '../../auth'
import { chosenLang, setLang, useT } from '../../i18n'
import { useLanguages, type Language as Choice } from '../../i18n/server'
import { Welcome, WelcomeSlot } from '../../screens/Welcome'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { Hd, Scr, SizeOfText, Wait } from '../../ui/screen'
import { phoneLanguage } from './phone'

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

  const now = me?.lang ?? chosenLang()
  // The phone's own language and English come first; the rest keep their order.
  const first = [phoneLanguage(languages)?.code, 'en']
  const place = ({ code }: Choice) => (first.includes(code) ? first.indexOf(code) : first.length)
  const sorted = languages && [...languages].sort((a, b) => place(a) - place(b))
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
  }, [!!languages]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <Hd title={t('ui.lang.title')} back={from?.split('?')[0] ?? (me ? '/' : undefined)} />
      <Scr pad="0 20px 24px">
        <p style={{ margin: '4px 0 16px' }}>{t('ui.lang.hint')}</p>
        {!sorted && <Wait load={{ reload: () => location.reload() }} heights={[420]} />}
        <div ref={list} className="list langs">
          {sorted?.map((language) => (
            <button key={language.code} type="button" data-testid={`setup.lang-${language.code}`} aria-pressed={now ? now === language.code : undefined}
              disabled={busy} onClick={() => void pick(language)}>
              <b className="g"><bdi lang={tag(language.code)}>{language.native_name}</bdi></b>
              {language.english_name !== language.native_name && <span className="mu sm">{language.english_name}</span>}
              {now && <i aria-hidden="true">{now === language.code && <I.chk />}</i>}
            </button>
          ))}
        </div>
        {!me?.setup_done && (
          <>
            <div className="sec"><h2>{t('ui.settings.text_size')}</h2></div>
            <SizeOfText />
          </>
        )}
        {!me && <div style={{ marginTop: 32 }}><WelcomeSlot plain /></div>}
      </Scr>
    </>
  )
}
