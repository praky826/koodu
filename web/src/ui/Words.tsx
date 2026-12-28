/**
 * Anything a person or Koodu wrote, with "See translation" and "Listen". The original is
 * always what is shown first, and stays on screen beside its translation.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { getLang, useT } from '../i18n'
import { I } from './icons'
import { toast } from './index'
import { Sample } from './screen'
import { speak } from './speak'

export type WordKind =
  | 'quest'
  | 'memory'
  | 'game'
  | 'moment'
  | 'wrap'
  | 'topic'
  | 'moment_reply'
  | 'message'
  | 'asked'
  | 'line'
  | 'caption'
  | 'elder_note'
  | 'note'
  | 'call_time'
  | 'request'
type Read = { original: string; lang: string; text: string; to: string; source: string }

/** Plays Bulbul's voice from the server; without one, the browser's own voice reads. */
export const useWordAudio = (kind: WordKind, id: string) =>
  useVoice((lang) => `/api/words/${kind}/${encodeURIComponent(id)}/audio?lang=${lang}`, `${kind} ${id}`)

/** `key`: what is being read. Another one stops the sound. */
export function useVoice(from: (lang: string) => string, key: string) {
  const t = useT()
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const alive = useRef(true)
  const stop = () => {
    audio.current?.pause()
    audio.current = null
    window.speechSynthesis?.cancel()
    if (alive.current) setPlaying(false)
  }
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      stop()
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const play = (text: string, lang: string) => {
    if (playing) return stop()
    setPlaying(true)
    const sound = new Audio(from(lang))
    audio.current = sound
    sound.onended = stop
    const instead = () => {
      if (audio.current !== sound) return
      audio.current = null
      if (!window.speechSynthesis) {
        toast(t('ui.common.no_read_aloud'))
        return stop()
      }
      speak(text, lang, { rate: 0.92 })
      const wait = setInterval(() => {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) return
        clearInterval(wait)
        if (alive.current) setPlaying(false)
      }, 500)
    }
    sound.onerror = instead
    sound.play().catch((problem: DOMException) => {
      // A browser that wants a tap first: the button is still there for it.
      if (problem.name === 'NotAllowedError') stop()
      else instead()
    })
  }
  return { playing, play, stop }
}

export function Words({
  kind,
  id,
  text,
  lang = 'en',
  listen = true,
  className = '',
  style,
}: {
  kind: WordKind
  id: string
  text: string
  lang?: string
  listen?: boolean
  className?: string
  style?: CSSProperties
}) {
  const t = useT()
  const { me } = useAuth()
  const reader = me?.lang ?? getLang()
  const [read, setRead] = useState<Read>()
  const [busy, setBusy] = useState(false)
  const sound = useWordAudio(kind, id)
  useEffect(() => setRead(undefined), [id, reader, text])

  const translate = async () => {
    if (read) return setRead(undefined)
    setBusy(true)
    try {
      const found = await api<Read>('GET', `/words/${kind}/${encodeURIComponent(id)}?lang=${reader}`)
      if (found.source === 'fallback') toast(t('ui.words.no_translation'))
      else setRead(found)
    } catch {
      toast(t('ui.words.no_translation'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="words">
      <p dir="auto" lang={lang} className={className} style={{ whiteSpace: 'pre-wrap', color: 'var(--ink)', ...style }}>
        {text}
      </p>
      {read && (
        <div className="words-in">
          <p dir="auto" lang={read.to} style={{ color: 'var(--ink)' }}>
            {read.text}
          </p>
          <Sample source={read.source}>{t('ui.words.sample_translation')}</Sample>
        </div>
      )}
      <div className="rw words-do">
        {listen && (
          <button type="button" onClick={() => sound.play(read?.text ?? text, read?.to ?? lang)} aria-pressed={sound.playing}>
            {sound.playing ? <I.x /> : <I.snd />}
            {t(sound.playing ? 'ui.words.stop' : 'ui.words.listen')}
          </button>
        )}
        {lang !== reader && (
          <button type="button" disabled={busy} onClick={() => void translate()}>
            <I.globe />
            {t(read ? 'ui.words.hide' : 'ui.words.translate')}
          </button>
        )}
      </div>
    </div>
  )
}
