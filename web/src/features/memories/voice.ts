/** Voice notes as GET /voice gives them, and playing their takes. */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Person } from '../../api'

export type Mine = { id: string; title: string; len: number; to: string[]; at: string }
export type Received = {
  id: string
  from: Person
  title: string
  len: number
  text?: string
  takes: number
  is_new: boolean
  at: string
}
export type Notes = { mine: Mine[]; received: Received[] }
export type Circle = { person_id: string; name: string; level: 'closest' | 'close' | 'wider' }

export const TAKE_MAX_S = 180

export const time = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

/** For POST /voice: the same id on every try. randomUUID needs HTTPS, so it has a stand-in. */
export const newId = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

export const takeUrls = (id: string, takes: number) =>
  Array.from({ length: takes }, (_, n) => `/api/voice/${id}/take/${n}`)

/** One after another, on one audio element. A take that is missing ends it. Returns stop. */
export function playChain(urls: string[], done: () => void) {
  let stopped = false
  const audio = new Audio()
  const next = (i: number) => {
    if (stopped) return
    if (i >= urls.length) return done()
    audio.src = urls[i]
    audio.onended = () => next(i + 1)
    audio.play().catch(() => stopped || done())
  }
  next(0)
  return () => {
    stopped = true
    audio.pause()
  }
}

/** One thing plays at a time, and nothing after the screen is left. */
export function usePlayer() {
  const [playing, setPlaying] = useState<string>()
  const current = useRef<() => void>(undefined)
  const stop = useCallback(() => {
    current.current?.()
    current.current = undefined
    setPlaying(undefined)
  }, [])
  useEffect(() => () => current.current?.(), [])
  /** `begin` starts the sound, calls `done` at its end, and returns how to stop it. */
  const play = (key: string, begin: (done: () => void) => () => void) => {
    stop()
    setPlaying(key)
    let over = false
    const end = begin(() => {
      over = true
      current.current = undefined
      setPlaying(undefined)
    })
    if (!over) current.current = end
  }
  return { playing, play, stop }
}
