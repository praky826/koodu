/** Record, listen back, record again. Nothing leaves the phone until it is saved. */
import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { record, type Recording } from '../../ui/recorder'
import { NoteBar } from '../../ui/screen'
import { WRITES_S } from './memory'
import { playChain, TAKE_MAX_S, time, usePlayer } from './voice'

export type Take = { blob: Blob; seconds: number; url: string }

export function Speak({ take, onTake, onBusy }: { take?: Take; onTake: (take?: Take) => void; onBusy?: (busy: boolean) => void }) {
  const t = useT()
  const [mic, setMic] = useState<'off' | 'starting' | 'on' | 'stopping' | 'refused'>('off')
  const [elapsed, setElapsed] = useState(0)
  const recorder = useRef<Recording>(undefined)
  const urls = useRef<string[]>([])
  const gone = useRef(false)
  const { playing, play, stop } = usePlayer()

  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      recorder.current?.cancel()
    }
  }, [])
  useEffect(() => onBusy?.(mic === 'starting' || mic === 'on' || mic === 'stopping'), [mic]) // eslint-disable-line react-hooks/exhaustive-deps

  const finish = async () => {
    const running = recorder.current
    if (!running) return
    recorder.current = undefined
    setMic('stopping')
    const { blob, seconds } = await running.stop()
    if (gone.current) return
    setMic('off')
    if (!blob.size) return
    const url = URL.createObjectURL(blob)
    urls.current.push(url)
    onTake({ blob, seconds, url })
  }
  const start = async () => {
    stop()
    setElapsed(0)
    setMic('starting')
    try {
      const started = await record({
        maxS: TAKE_MAX_S,
        onTick: (seconds) => {
          setElapsed(seconds)
          if (seconds >= TAKE_MAX_S) void finish()
        },
      })
      if (gone.current) return started.cancel()
      recorder.current = started
      setMic('on')
    } catch {
      if (!gone.current) setMic('refused')
    }
  }
  const again = () => {
    stop()
    urls.current.splice(0).forEach((url) => URL.revokeObjectURL(url))
    onTake(undefined)
  }

  if (take)
    return (
      <div>
        <NoteBar
          len={time(Math.max(1, Math.round(take.seconds)))}
          playing={!!playing}
          onToggle={() => (playing ? stop() : play('take', (done) => playChain([take.url], done)))}
          label={t(playing ? 'memories.stop' : 'memories.listen_back')}
        />
        {take.seconds > WRITES_S + 1 && <p className="sm" style={{ marginTop: 10 }}>{t('memories.long_take')}</p>}
        <Button variant="quiet" onClick={again}>
          <I.mic />
          {t('memories.again')}
        </Button>
      </div>
    )

  const on = mic === 'on'
  return (
    <div className="ct mem-speak">
      <button
        type="button"
        className={`mem-mic ${on ? 'on' : ''}`}
        aria-label={t(on ? 'memories.finish' : 'memories.record')}
        disabled={mic === 'starting' || mic === 'stopping'}
        onClick={() => void (on ? finish() : start())}
      >
        {on ? <span className="mem-square" /> : <I.mic />}
      </button>
      <div className={`note mem-live ${on ? 'playing' : ''}`} hidden={!on} aria-hidden="true">
        <span className="wv">
          {Array.from({ length: 26 }, (_, i) => (
            <i key={i} style={{ height: 10 + ((i * 37) % 29), animationDelay: `${(i % 7) * 0.08}s` }} />
          ))}
        </span>
      </div>
      <p style={{ marginTop: 12, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>
        {on ? t('memories.listening', { time: time(elapsed) }) : t('memories.tap')}
      </p>
      {mic === 'refused' ? (
        <p className="error" role="alert" style={{ marginTop: 8 }}>
          {t('memories.no_mic')}
        </p>
      ) : (
        <p className="sm" style={{ marginTop: 4 }}>{t('memories.limit')}</p>
      )}
    </div>
  )
}
