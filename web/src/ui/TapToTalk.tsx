/**
 * <TapToTalk onText={...}/>: record, post to /setup/transcribe as multipart field
 * "audio" (WebM in Chrome, MP4 in Safari) with "lang", and hand back the text.
 * Any failure, including no server route yet, shows "Type it instead" and focuses
 * the nearest text box.
 */
import { useRef, useState } from 'react'
import { api } from '../api'
import { useAuth } from '../auth'
import { getLang, useT } from '../i18n'
import { Button } from '.'
import { I } from './icons'

const LIMIT_MS = 30000

export function TapToTalk({ onText, label }: { onText: (text: string) => void; label?: string }) {
  const t = useT()
  const { me } = useAuth()
  const box = useRef<HTMLDivElement>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const [state, setState] = useState<'idle' | 'recording' | 'sending' | 'failed'>('idle')

  const fail = () => {
    setState('failed')
    for (let node = box.current?.parentElement; node; node = node.parentElement) {
      const input = node.querySelector<HTMLElement>('input:not([type=checkbox]), textarea')
      if (input) return input.focus()
    }
  }

  const start = async () => {
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true })
      const chunks: Blob[] = []
      const record = new MediaRecorder(media)
      const stopAfter = setTimeout(() => record.state === 'recording' && record.stop(), LIMIT_MS)
      record.ondataavailable = (event) => chunks.push(event.data)
      record.onstop = async () => {
        clearTimeout(stopAfter)
        media.getTracks().forEach((track) => track.stop())
        setState('sending')
        const form = new FormData()
        form.append('audio', new Blob(chunks, { type: record.mimeType }), 'speech')
        form.append('lang', me?.voice_lang ?? getLang())
        try {
          const { text } = await api<{ text: string }>('POST', '/setup/transcribe', form)
          setState('idle')
          onText(text)
        } catch {
          fail()
        }
      }
      recorder.current = record
      record.start()
      setState('recording')
    } catch {
      fail()
    }
  }

  return (
    <div ref={box} className="talk">
      <Button
        variant="ghost"
        disabled={state === 'sending'}
        onClick={() => (state === 'recording' ? recorder.current?.stop() : void start())}
      >
        <I.mic />
        {state === 'recording' ? t('core.stop') : (label ?? t('core.speak'))}
      </Button>
      {state === 'failed' && <p role="status">{t('core.type_instead')}</p>}
    </div>
  )
}
