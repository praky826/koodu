/**
 * "Hear it" for one slide. The server's voice where there is one. With no keys the
 * phone's own voice reads the same words, and the screen says so.
 */
import { useEffect, useRef, useState } from 'react'
import { api } from '../../api'
import { useAuth } from '../../auth'
import { getLang } from '../../i18n'

export function useVoice(groupId: string, n: number, line: string) {
  const { me } = useAuth()
  const lang = me?.voice_lang ?? getLang()
  const [on, setOn] = useState(false)
  const [phone, setPhone] = useState(false)
  const [broken, setBroken] = useState(false)
  const [done, setDone] = useState(false)
  const latest = useRef(line)
  latest.current = line
  const player = useRef<HTMLAudioElement>(undefined)

  useEffect(() => {
    setDone(false)
    if (!on) return
    let gone = false
    const finished = () => gone || setDone(true)
    const giveUp = () => {
      if (gone) return
      setBroken(true)
      setOn(false)
    }
    const speakHere = async () => {
      const health = await api<{ ai: string }>('GET', '/health')
      if (gone) return
      if (health.ai !== 'fake' || !window.speechSynthesis) return giveUp()
      const words = new SpeechSynthesisUtterance(latest.current)
      words.lang = getLang()
      words.onend = words.onerror = finished
      setPhone(true)
      window.speechSynthesis.speak(words)
    }
    // One player for the whole week: a phone that allowed it once keeps allowing it.
    const audio = (player.current ??= new Audio())
    audio.onended = finished
    audio.src = `/api/groups/${groupId}/wrapped/audio/${n}?lang=${lang}`
    audio.play().catch((problem: DOMException) => {
      if (gone) return
      if (problem.name === 'NotAllowedError') setOn(false) // it takes another tap
      else speakHere().catch(giveUp) // no audio from the server
    })
    return () => {
      gone = true
      audio.pause()
      window.speechSynthesis?.cancel()
    }
  }, [on, groupId, n, lang])

  return { on, phone, broken, done, toggle: () => setOn((was) => !was) }
}
