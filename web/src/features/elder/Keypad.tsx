/**
 * The grandparent's own phone, drawn on this screen: a small green display, call keys and
 * number keys. The words are what they hear; under them, the same in the viewer's language.
 */
import { useEffect, useRef, type ReactNode } from 'react'
import { useT } from '../../i18n'
import { I, Mark } from '../../ui/icons'

/** A number key: the digit, its test id, its words and what it does. */
export type Option = [digit: string, id: string, label: string, act: () => void]

const KEYS = [
  ['1', ''], ['2', 'abc'], ['3', 'def'],
  ['4', 'ghi'], ['5', 'jkl'], ['6', 'mno'],
  ['7', 'pqrs'], ['8', 'tuv'], ['9', 'wxyz'],
  ['*', ''], ['0', '+'], ['#', ''],
] as const

type Props = {
  /** Whose phone this is. Who calls it is Koodu. */
  name: string
  /** Says plainly that no phone is ringing. */
  label: string
  text: string
  lang?: string
  /** The text in the viewer's language, when it is not theirs already. */
  subtitle?: string
  ringing?: boolean
  busy?: boolean
  options?: Option[]
  /** What stands between the display and the call keys, instead of the menu. */
  children?: ReactNode
  /** The green key; without it the call is on. */
  onAnswer?: () => void
  onHangUp?: { id: string; label: string; act: () => void }
  /** Escape, or Back on Android. */
  onClose: () => void
}

export function Keypad({ name, label, text, lang, subtitle, ringing, busy, options = [], children, onAnswer, onHangUp, onClose }: Props) {
  const t = useT()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [])
  // Each new line is read from its first word.
  const said = useRef<HTMLDivElement>(null)
  useEffect(() => { said.current?.scrollTo(0, 0) }, [text])
  /** A computer's own number keys work too. */
  const press = (key: string) => {
    if (!busy) options.find(([digit]) => digit === key)?.[3]()
  }
  const round = (id: string, words: string, act: () => void, colour: string, icon: ReactNode) => (
    <button type="button" className={`elder-round ${colour}`} data-testid={id} disabled={busy} onClick={act}>
      <span aria-hidden="true">{icon}</span>
      {t(words)}
    </button>
  )
  return (
    <dialog ref={dialog} className="layer dark elder-call" aria-label={t('elder.play')}
      onKeyDown={(event) => { if (!event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) press(event.key) }}
      onCancel={(event) => { event.preventDefault(); onClose() }}>
      <div className="elder-scroll">
        <div className="elder-label">
          <h2>{t('ui.ajji.title', { name })}</h2>
          <span className="sample" data-testid="elder.simulated">{label}</span>
        </div>
        <div className="elder-phone">
          <span className="elder-earpiece" aria-hidden="true" />
          <div className="elder-display">
            <div className="elder-who">
              <span className="elder-mark"><Mark size={ringing ? 60 : 26} a="#cfe8a6" /></span>
              <b>{t('ui.common.koodu')}</b>
            </div>
            <div ref={said} className="elder-said" tabIndex={0}>
              <p className={`elder-screen ${ringing ? 'dot' : ''}`} data-testid="elder.screen" lang={lang} aria-live="polite">{text}</p>
              {subtitle && <p className="elder-sub" data-testid="elder.subtitle">{subtitle}</p>}
            </div>
            {options.length > 0 && (
              <div className="elder-menu">
                {options.map(([digit, id, words, act]) => (
                  <button key={id} type="button" data-testid={id} disabled={busy} onClick={act}><b>{digit}</b> <span>{t(words)}</span></button>
                ))}
              </div>
            )}
          </div>
          {children}
          {(onAnswer || onHangUp) && (
            <div className="elder-calls">
              {onAnswer && round('elder.answer', 'elder.answer', onAnswer, 'green', <I.call />)}
              {onHangUp && round(onHangUp.id, onHangUp.label, onHangUp.act, 'red', <I.end />)}
            </div>
          )}
          {/* Drawn while it rings and whenever a key does something. */}
          <div className="elder-keys" dir="ltr" aria-hidden={!options.length} hidden={!ringing && !options.length}>
            {KEYS.map(([key, letters]) => {
              const option = options.find(([digit]) => digit === key)
              return (
                <button key={key} type="button" data-testid={`elder.key-${key}`} disabled={busy || !option}
                  aria-label={option ? `${key}, ${t(option[2])}` : key} onClick={() => press(key)}>
                  <b>{key}</b>{letters && <span>{letters}</span>}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </dialog>
  )
}
