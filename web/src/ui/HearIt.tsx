/** <HearIt line="question.q1"/> plays /setup/audio/{line}. Hidden when there is none. */
import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { getLang, useT } from '../i18n'
import { Button } from '.'
import { I } from './icons'

export function HearIt({ line }: { line: string }) {
  const t = useT()
  const { me } = useAuth()
  const lang = me?.voice_lang ?? getLang()
  const [url, setUrl] = useState<string>()

  useEffect(() => {
    let made: string | undefined
    let gone = false
    setUrl(undefined)
    fetch(`/api/setup/audio/${encodeURIComponent(line)}?lang=${lang}`)
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (!blob || gone) return
        made = URL.createObjectURL(blob)
        setUrl(made)
      })
      .catch(() => {})
    return () => {
      gone = true
      if (made) URL.revokeObjectURL(made)
    }
  }, [line, lang])

  if (!url) return null
  return (
    <Button variant="ghost" onClick={() => new Audio(url).play().catch(() => setUrl(undefined))}>
      <I.snd />
      {t('core.hear')}
    </Button>
  )
}
