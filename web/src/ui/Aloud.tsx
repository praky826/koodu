/** Hear a page of the app's own words. Only where this device has a voice for the language. */
import { useEffect, useState } from 'react'
import { getLang, useT } from '../i18n'
import { I } from './icons'
import { hush, speak } from './speak'

function useHasVoice(lang: string) {
  const [has, setHas] = useState(false)
  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth) return
    const code = lang === 'od' ? 'or' : lang
    const look = () => setHas(synth.getVoices().some((voice) => voice.lang.toLowerCase().startsWith(code)))
    look()
    synth.addEventListener?.('voiceschanged', look)
    return () => synth.removeEventListener?.('voiceschanged', look)
  }, [lang])
  return has
}

export function Aloud({ text }: { text: string }) {
  const t = useT()
  const lang = getLang()
  const has = useHasVoice(lang)
  const [on, setOn] = useState(false)
  useEffect(() => hush, [])
  if (!has) return null
  const press = () => {
    if (on) return hush(), setOn(false)
    setOn(true)
    speak(text, lang, { done: () => setOn(false) })
  }
  return (
    <button type="button" className="chip aloud" onClick={press}>
      {on ? <I.x /> : <I.snd />}{t(on ? 'ui.words.stop' : 'ui.words.listen')}
    </button>
  )
}
