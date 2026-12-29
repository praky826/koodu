/** Small facts about the server that the language screens ask for, each fetched once. */
import { useEffect, useState } from 'react'
import { api } from '../api'
import { getLang } from '.'

export type Language = {
  code: string
  native_name: string
  english_name: string
  set: 'A' | 'B'
  rtl: boolean
  catalogue: 'full' | 'draft' | 'none'
}

function once<T>(path: string) {
  let pending: Promise<T> | undefined
  return function useOnce(): T | undefined {
    const [value, setValue] = useState<T>()
    useEffect(() => {
      let gone = false
      pending ??= api<T>('GET', path)
      pending.then(
        (found) => gone || setValue(found),
        () => (pending = undefined),
      )
      return () => {
        gone = true
      }
    }, [])
    return value
  }
}

export const useLanguages = once<Language[]>('/languages')
export const useHealth = once<{ ai: 'fake' | 'live'; calls: 'fake' | 'livekit' }>('/health')

/** A language's name in the person's own language. */
export function languageName(code: string) {
  const tag = (c: string) => (c === 'od' ? 'or' : c)
  return new Intl.DisplayNames([tag(getLang()), 'en'], { type: 'language' }).of(tag(code)) ?? code
}
