/** Up to five seconds of your voice with the photo: tap to start, tap to stop. */
import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { record, type Recording } from '../../ui/recorder'

export const VOICE_S = 5
export type Said = { blob: Blob; seconds: number }

export function Voice({ said, onSaid, onBusy }: { said?: Said; onSaid: (said?: Said) => void; onBusy: (busy: boolean) => void }) {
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

  if (said)
    return (
      <div className="cd rw">
        <button type="button" className="tl moments-round" aria-label={t(playing ? 'ui.words.stop' : 'moments.play_own')} onClick={play}>
          {playing ? <I.x /> : <I.play />}
        </button>
        <span className="g">
          <b>{t('moments.voice_ready')}</b>
          <br />
          <span className="mu sm">{t('moments.seconds', { n: Math.max(1, Math.round(said.seconds)) })}</span>
        </span>
        <button type="button" className="chip" onClick={() => (audio.current?.pause(), onSaid(undefined))}>
          {t('moments.remove')}
        </button>
      </div>
    )

  const on = seconds !== undefined
  return (
    <div className="cd">
      <div className="rw">
        <button
          type="button"
          className={`tl moments-round ${on ? 'rec' : ''}`}
          data-testid="moments.record"
          aria-label={t(on ? 'moments.stop' : 'moments.record')}
          onClick={() => void (on ? finish() : start())}
        >
          {on ? <span className="moments-stop" /> : <I.mic />}
        </button>
        <span className="g" aria-live="polite">
          <b>{t(on ? 'moments.listening' : 'moments.add_voice')}</b>
          <br />
          <span className="mu sm">{t(on ? 'moments.tap_stop' : 'moments.voice_help')}</span>
        </span>
      </div>
      {on && (
        <div className="br" style={{ marginTop: 14 }}>
          <i style={{ width: `${(seconds / VOICE_S) * 100}%`, background: 'var(--clay)', transition: 'width .2s linear' }} />
        </div>
      )}
    </div>
  )
}
