/**
 * The signed-out screen, and its account form: create an account or sign in (R3).
 * No email or phone.
 */
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../api'
import { Slot } from '../features'
import { phoneLanguage } from '../features/setup/phone'
import { chosenLang, getLang, useT } from '../i18n'
import { useLanguages } from '../i18n/server'
import { Button } from '../ui'
import { I, Mark } from '../ui/icons'
import { GROWN } from '../ui/plant/species'
import { PlantStage } from '../ui/plant/stage'
import { Foot, useNewHeading } from '../ui/screen'
import { YardBand } from '../ui/Yard'
import { JoinSheet } from './Home'
import { Pictured } from './Pictured'
import './entry.css'

/** The `welcome` slot (Try the demo), on every signed-out screen. `plain`: only words. */
export function WelcomeSlot({ plain = false }: { plain?: boolean }) {
  return (
    <div className={`entry-slot ${plain ? 'plain' : ''}`}>
      <Slot name="welcome" />
    </div>
  )
}

type Field = 'handle' | 'pin' | 'adult' | 'form'
/** What the server refuses is said under the field it is about. */
const FIELD: Record<string, Field> = {
  'errors.handle': 'handle', 'errors.handle_taken': 'handle', 'errors.wrong_pin': 'pin', 'errors.locked': 'pin', 'errors.adult': 'adult',
}
/** And what is missing, before it is sent. */
const LACKS: Record<string, string> = { handle: 'core.handle_hint', pin: 'errors.invalid', adult: 'core.adult_first' }

/** The account step. `token`: signing up from this invite link also says yes to it.
 *  `end`: what stands at the end of the page. */
export function Account({ token, start = 'signup', back, end }: { token?: string; start?: 'signup' | 'signin'; back: string | (() => void); end?: ReactNode }) {
  const t = useT()
  const id = useId()
  const [mode, setMode] = useState(start)
  const [error, setError] = useState<{ at: Field; key: string }>()
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState(false)
  const heading = useNewHeading(mode)
  const isNew = mode === 'signup'

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const box = event.currentTarget
    const form = new FormData(box)
    const handle = String(form.get('handle'))
    const pin = String(form.get('pin'))
    setBusy(true)
    setError(undefined)
    sessionStorage.removeItem('koodu_join') // only this sign-up can say yes
    try {
      if (!isNew) await api('POST', '/auth/signin', { handle, pin })
      else {
        if (token) sessionStorage.setItem('koodu_join', token)
        await api('POST', '/auth/signup', {
          handle,
          pin,
          lang: getLang(),
          voice_lang: getLang(),
          tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
          adult: form.get('adult') === 'on',
          invite: token,
        })
      }
    } catch (problem) {
      const key = (problem as ApiError).messageKey
      const at = FIELD[key] ?? 'form'
      setError({ at, key })
      box.querySelector<HTMLInputElement>(`[name=${at}]`)?.focus()
      setBusy(false)
    }
  }
  /** The first field that lacks something says so itself, in the person's language. */
  const lacks = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const input = event.target as HTMLInputElement
    if (event.currentTarget.querySelector('input:invalid') !== input) return
    setError({ at: input.name as Field, key: LACKS[input.name] })
    input.focus()
  }
  const say = (at: Field) => error?.at === at && <p role="alert" id={`${id}-${at}-error`} className="error sm">{t(error.key)}</p>
  const about = (at: Field, hint: boolean) => ({
    'aria-invalid': error?.at === at || undefined,
    'aria-describedby': error?.at === at ? `${id}-${at}-error` : hint ? `${id}-${at}-hint` : undefined,
    onInput: () => error?.at === at && setError(undefined),
  })

  return (
    <form onSubmit={submit} onInvalidCapture={lacks} className="entry-account">
      <Pictured form most={230} back={back} heading={t(isNew ? 'courtyard.start' : 'courtyard.account_old')} focus={heading}
        picture={(height) => <YardBand className="entry-band" height={height} tall={Math.min(176, height - 44)} low={34} mood="dawn" plant={{ species: 'tulsi', day: isNew ? 12 : GROWN }} />}>
        <div className="entry-fields">
          <div>
            <label htmlFor={`${id}-handle`}>{t('core.handle')}</label>
            <input id={`${id}-handle`} type="text" name="handle" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={20} {...about('handle', isNew)} />
            {say('handle') || (isNew && <p id={`${id}-handle-hint`} className="sm">{t('core.handle_hint')}</p>)}
          </div>
          <div>
            <label htmlFor={`${id}-pin`}>{t('core.pin')}</label>
            <div className="entry-pin">
              <input id={`${id}-pin`} name="pin" type={shown ? 'text' : 'password'} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required
                autoComplete={isNew ? 'new-password' : 'current-password'} {...about('pin', isNew)} />
              <button type="button" aria-label={t(shown ? 'core.pin_hide' : 'core.pin_show')} onClick={() => setShown(!shown)}>{shown ? <I.noeye /> : <I.eye />}</button>
            </div>
            {say('pin') || (isNew && <p id={`${id}-pin-hint`} className="sm">{t('core.pin_keep')}</p>)}
          </div>
          {isNew && (
            <div>
              <label className="tick">
                <input type="checkbox" name="adult" required {...about('adult', false)} />
                <span>{t('core.adult')}</span>
              </label>
              {say('adult')}
            </div>
          )}
          {say('form')}
        </div>
        {end}
      </Pictured>
      <Foot more={
        <Button variant="quiet" onClick={() => { setMode(isNew ? 'signin' : 'signup'); setError(undefined) }}>
          {t(isNew ? 'core.signin' : 'core.signup')}
        </Button>
      }>
        <Button type="submit" disabled={busy}>{t(isNew ? 'core.signup' : 'core.signin')}</Button>
      </Foot>
    </form>
  )
}

/** The way to the languages. It carries a word, so that somebody who cannot read this page finds
 *  it: the phone's own language if that is not the one on screen. */
function LanguageButton() {
  const t = useT()
  const navigate = useNavigate()
  const languages = useLanguages()
  const now = languages?.find((l) => l.code === getLang())
  const phone = phoneLanguage(languages)
  const word = phone && phone.code !== getLang() ? phone : now
  return (
    <button type="button" className="entry-lang" data-testid="welcome.language" aria-label={`${t('ui.settings.language')}: ${word?.native_name ?? ''}`} onClick={() => navigate('/language', { state: { from: '/' } })}>
      <I.globe />
      {word && <span lang={word.code === 'od' ? 'or' : word.code}>{word.native_name}</span>}
    </button>
  )
}

/** Signed out: what Koodu is, and the ways in. `/?account=create` is the account step. */
export function Welcome() {
  const t = useT()
  const navigate = useNavigate()
  const account = useSearchParams()[0].get('account')
  const [joining, setJoining] = useState(false)
  // The language comes first, once, so that the account form can be read.
  const next = (kind: 'create' | 'signin') => {
    const to = `/?account=${kind}`
    if (chosenLang()) navigate(to)
    else navigate('/language', { state: { from: to } })
  }

  if (account) return <Account key={account} start={account === 'signin' ? 'signin' : 'signup'} back={() => navigate('/', { replace: true })} />
  return (
    <>
      <Pictured sheet={false} lap={28} least={170} most={(page) => page * 0.64} right={<LanguageButton />}
        picture={(height) => <PlantStage plant={{ species: 'tulsi', day: GROWN }} mood="dawn" height={`${height}px`} floor={0.76} clear={0.16} yard />}>
        <div className="entry-name"><Mark size={34} /><b>{t('core.app')}</b></div>
        <h1 className="entry-say">{t('courtyard.welcome')}</h1>
        <p>{t('courtyard.welcome_sub')}</p>
        <div className="st entry-ways">
          <Button data-testid="welcome.start" onClick={() => next('create')}>{t('courtyard.start')}</Button>
          <WelcomeSlot />
          <div className="entry-more">
            <Button variant="quiet" data-testid="welcome.join" onClick={() => setJoining(true)}>{t('courtyard.have_link')}</Button>
            <Button variant="quiet" data-testid="welcome.signin" onClick={() => next('signin')}>{t('courtyard.have')}</Button>
          </div>
        </div>
      </Pictured>
      {joining && <JoinSheet onClose={() => setJoining(false)} />}
    </>
  )
}
