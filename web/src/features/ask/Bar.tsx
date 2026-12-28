/** Where a question is put: typed, spoken, or about a photo. */
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import { useT } from '../../i18n'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { fileName, record, type Recording } from '../../ui/recorder'
import type { Asked } from './data'

const MAX = 300
const MAX_S = 28 // one request to the speech service carries 30

export function Bar({ g, first, busy, text, setText, onAsk }: { g: string; first: boolean; busy: boolean; text: string; setText: (text: string) => void; onAsk: (asked: Asked) => Promise<boolean> }) {
  const t = useT()
  const [photo, setPhoto] = useState<{ file: File; url: string }>()
  const [voice, setVoice] = useState<'no' | 'starting' | 'on' | 'writing'>('no')
  const [seconds, setSeconds] = useState(0)
  const recording = useRef<Recording | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      recording.current?.cancel()
    }
  }, [])
  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo])

  const send = async (question: string, spoken = false) => {
    const wanted = question.trim() || (photo ? t('ask.photo_q') : '')
    if (!wanted || busy || !g) return
    setText('')
    if (await onAsk({ question: wanted, photo: photo?.file, spoken })) setPhoto(undefined)
    else if (alive.current) setText(wanted)
  }
  const finish = async () => {
    const taken = recording.current
    if (!taken) return
    recording.current = null
    setVoice('writing')
    try {
      const { blob } = await taken.stop()
      const form = new FormData()
      form.append('audio', blob, fileName(blob, 'question'))
      const { text: heard } = await api<{ text: string }>('POST', `/groups/${g}/ask/heard`, form)
      if (!alive.current) return
      setVoice('no')
      await send(heard, true)
    } catch {
      if (!alive.current) return
      setVoice('no')
      toast(t('ask.not_heard'))
    }
  }
  const speak = async () => {
    setVoice('starting')
    setSeconds(0)
    try {
      const taken = await record({
        maxS: MAX_S,
        onTick: (now) => {
          setSeconds(now)
          if (now >= MAX_S) void finish()
        },
      })
      if (!alive.current) return taken.cancel()
      recording.current = taken
      setVoice('on')
    } catch {
      setVoice('no')
      toast(t('ask.no_mic'))
    }
  }

  if (voice !== 'no')
    return (
      <div className="ask-bar ask-voice" data-testid="ask.voice">
        <button type="button" className="rd" aria-label={t('ask.cancel')} disabled={voice === 'writing'} onClick={() => { recording.current?.cancel(); recording.current = null; setVoice('no') }}><I.x /></button>
        <p className="g" role="status">
          <span className={`ask-wave ${voice}`} aria-hidden="true"><i /><i /><i /><i /><i /></span>
          {t(voice === 'writing' ? 'ask.writing' : 'ask.listening')}
          {voice === 'on' && <span className="mu sm">{`0:${String(Math.floor(seconds)).padStart(2, '0')}`}</span>}
        </p>
        <button type="button" className="ask-send" aria-label={t('ask.done')} data-testid="ask.done" disabled={voice !== 'on'} onClick={() => void finish()}><I.send /></button>
      </div>
    )
  const ready = !!text.trim() || !!photo
  return (
    <form className="ask-form" onSubmit={(event) => { event.preventDefault(); void send(text) }}>
      {photo && (
        <div className="ask-photo">
          <img src={photo.url} alt={t('ask.photo_yours')} />
          <span className="mu sm g">{t('ask.photo_text')}</span>
          <button type="button" className="rd" aria-label={t('ask.photo_off')} onClick={() => setPhoto(undefined)}><I.x /></button>
        </div>
      )}
      <div className="ask-bar">
        <label className="ask-pick" aria-disabled={!g}>
          <I.pic />
          <input type="file" accept="image/*" aria-label={t('ask.photo')} data-testid="ask.photo" disabled={!g || busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) setPhoto({ file, url: URL.createObjectURL(file) }) }} />
        </label>
        <input type="text" value={text} maxLength={MAX} dir="auto" disabled={!g} aria-label={t('ask.box')} placeholder={t(photo ? 'ask.photo_box' : first ? 'ask.box' : 'ask.more')} data-testid="ask.box" onChange={(event) => setText(event.target.value)} />
        {ready
          ? <button type="submit" className="ask-send" aria-label={t('ask.send')} data-testid="ask.send" disabled={busy}><I.send /></button>
          : <button type="button" className="ask-send" aria-label={t('ask.speak')} data-testid="ask.speak" disabled={busy || !g} onClick={() => void speak()}><I.mic /></button>}
      </div>
    </form>
  )
}
