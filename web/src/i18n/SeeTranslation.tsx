/**
 * "See translation" under text written in another language (CONTRACTS 1, R24).
 * Nothing is visible when the text is in the reader's own language. A failure leaves
 * the original, and the button can be tapped again.
 */
import { useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { getLang, useT } from '.'
import { useHealth } from './server'

export type TranslateKind = 'photo' | 'reply' | 'story' | 'elder'

type Props = { kind: TranslateKind; id: string; lang?: string }

export function SeeTranslation(props: Props) {
  const { me } = useAuth()
  const reader = me?.lang ?? getLang()
  // A new text or a new reader language starts again from the original.
  return <Translation key={`${props.kind} ${props.id} ${reader}`} {...props} reader={reader} />
}

function Translation({ kind, id, lang, reader }: Props & { reader: string }) {
  const t = useT()
  const health = useHealth()
  const [text, setText] = useState<string>()
  const [busy, setBusy] = useState(false)

  const translate = () => {
    setBusy(true)
    api<{ text: string }>('POST', '/translate', { kind, id, lang: reader }).then(
      (found) => setText(found.text),
      () => setBusy(false),
    )
  }

  return (
    <span className="see-translation" hidden={!lang || lang === reader} data-testid="see-translation"
      data-kind={kind} data-id={id}>
      {text === undefined ? (
        <button type="button" className="btn btn-ghost" disabled={busy} onClick={translate}>
          {t('setup.see_translation')}
        </button>
      ) : (
        <>
          <span className="see-translation-text">{text}</span>
          {health?.ai === 'fake' && <span className="hint">{t('setup.sample')}</span>}
        </>
      )}
    </span>
  )
}
