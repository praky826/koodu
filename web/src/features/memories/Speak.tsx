/** The one recorder: record, listen back, record again. Nothing leaves the phone until it is saved. */
import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { Button } from '../../ui'
import { I } from '../../ui/icons'
import { record, type Recording } from '../../ui/recorder'
import { NoteBar } from '../../ui/screen'
import { playChain, TAKE_MAX_S, time, usePlayer } from './voice'
import './memories.css'

export type Take = { blob: Blob; seconds: number; url: string }

/** `write`: these words can also be typed, and it says so without a microphone. */
export function Speak({ take, onTake, onBusy, write = true }: { take?: Take; onTake: (take?: Take) => void; onBusy?: (busy: boolean) => void; write?: boolean }) {
  const t = useT()
  const [mic, setMic] = useState<'off' | 'starting' | 'on' | 'stopping' | 'refused'>('off')
  const [elapsed, setElapsed] = useState(0)
  const recorder = useRef<Recording>(undefined)
  const box = useRef<HTMLDivElement>(null)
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
  // The disc makes way for the recording and comes back: the focus goes to what took its place.
  const had = useRef(!!take)
  useEffect(() => {
    if (had.current !== !!take) box.current?.querySelector('button')?.focus({ preventScroll: true })
    had.current = !!take
  }, [take])

  const finish = async () => {
    const running = recorder.current
    if (!running) return
    recorder.current = undefined
    setMic('stopping')
    const { blob, seconds } = await running.stop()
    if (gone.current) return
    setMic('off')
    if (blob.size) onTake({ blob, seconds: Math.min(TAKE_MAX_S, Math.max(0.1, seconds)), url: URL.createObjectURL(blob) })
  }
  const start = async () => {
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
    URL.revokeObjectURL(take!.url)
    onTake(undefined)
  }

  const on = mic === 'on' || mic === 'stopping'
  return (
    <div ref={box} className="rec">
      {take ? (
        <>
          <NoteBar
            len={time(Math.max(1, Math.round(take.seconds)))}
            playing={!!playing}
            onToggle={() => (playing ? stop() : play('take', (done) => playChain([take.url], done)))}
            label={t(playing ? 'memories.stop' : 'memories.listen_back')}
          />
          <p className="rec-back">{t('memories.listen_back')}</p>
          <Button variant="quiet" onClick={again}><I.flip />{t('memories.again')}</Button>
        </>
      ) : (
        <>
          <button type="button" className={`rec-disc ${on ? 'on' : ''}`} aria-label={t(on ? 'memories.finish' : 'memories.record')}
            disabled={mic === 'starting' || mic === 'stopping'} onClick={() => void (on ? finish() : start())}>
            {on ? <I.square /> : <I.mic />}
          </button>
          {on ? <p className="rec-time" role="timer">{time(elapsed)}</p> : <p className="rec-say">{t('memories.tap')}</p>}
          {mic === 'refused'
            ? <p className="error" role="alert">{t(write ? 'memories.no_mic' : 'ui.ask.mic_unavailable')}</p>
            : <p className="sm">{t(on ? 'memories.finish' : 'memories.limit')}</p>}
        </>
      )}
    </div>
  )
}
