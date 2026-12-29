/** Up to five seconds of your voice with the photo, from the microphone in the field where the
 *  words go: tap to start, and tap the same place to stop. */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../../i18n'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { record, type Recording } from '../../ui/recorder'
import { NoteBar } from '../../ui/screen'

export const VOICE_S = 5
export type Said = { blob: Blob; seconds: number }

export function Voice({ said, onSaid, onBusy, children }: { said?: Said; onSaid: (said?: Said) => void; onBusy: (busy: boolean) => void; children: ReactNode }) {
  const t = useT()
  const [seconds, setSeconds] = useState<number>()
  const [playing, setPlaying] = useState(false)
  const recording = useRef<Recording>(undefined)
  const starting = useRef(false)
  const gone = useRef(false)
  const audio = useRef<HTMLAudioElement>(undefined)

  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      recording.current?.cancel()
      audio.current?.pause()
    }
  }, [])

  const finish = async () => {
    const current = recording.current
    if (!current) return
    recording.current = undefined
    const made = await current.stop()
    if (gone.current) return
    setSeconds(undefined)
    onBusy(false)
    if (made.blob.size) onSaid(made)
    else toast(t('moments.no_sound'))
  }

  const start = async () => {
    if (starting.current) return
    starting.current = true
    try {
      const made = await record({
        maxS: VOICE_S,
        onTick: (now) => (now >= VOICE_S ? void finish() : recording.current && setSeconds(now)),
      })
      if (gone.current) return made.cancel()
      recording.current = made
      setSeconds(0)
      onBusy(true)
    } catch {
      toast(t('ui.ask.mic_unavailable'))
    } finally {
      starting.current = false
    }
  }

  const play = () => {
    if (audio.current) {
      audio.current.pause()
      audio.current = undefined
      return setPlaying(false)
    }
    const url = URL.createObjectURL(said!.blob)
    const sound = (audio.current = new Audio(url))
    const over = () => {
      URL.revokeObjectURL(url)
      if (audio.current === sound) audio.current = undefined
      if (!gone.current) setPlaying(false)
    }
    sound.onended = sound.onpause = over
    setPlaying(true)
    sound.play().catch(over)
  }

  const on = seconds !== undefined
  return (
    <>
      <div className={`say-field ${on ? 'rec' : ''}`}>
        {on ? (
          <span className="say-now" role="status">
            <b>{t('moments.listening')}</b>
            <span className="br"><i style={{ width: `${(seconds / VOICE_S) * 100}%` }} /></span>
          </span>
        ) : children}
        {!said && (
          <button type="button" className="say-mic" data-testid="moments.record" aria-label={t(on ? 'moments.stop' : 'moments.record')} title={t(on ? 'moments.stop' : 'moments.voice_help')} onClick={() => void (on ? finish() : start())}>
            {on ? <I.square /> : <I.mic />}
          </button>
        )}
      </div>
      {said && (
        <div className="say-own">
          <NoteBar len={Math.max(1, Math.round(said.seconds))} playing={playing} onToggle={play} label={t(playing ? 'ui.words.stop' : 'moments.play_own')} />
          <button type="button" className="quest-link" onClick={() => (audio.current?.pause(), onSaid(undefined))}>{t('moments.remove')}</button>
        </div>
      )}
    </>
  )
}
