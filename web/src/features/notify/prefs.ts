/** The push switches, shared so that the two places showing them in Settings agree. */
import { useEffect, useSyncExternalStore } from 'react'
import { api, ApiError } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { toast } from '../../ui'

export const KINDS = ['chai', 'snap', 'call', 'elder', 'wrapped', 'stage', 'question', 'spark'] as const
export type Prefs = Record<(typeof KINDS)[number], boolean> & { muted_groups: string[] }

let store: { owner: string; prefs: Prefs } | undefined
const listeners = new Set<() => void>()
const set = (next: typeof store) => {
  store = next
  listeners.forEach((listener) => listener())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export function usePrefs() {
  const t = useT()
  const owner = useMe().id
  const held = useSyncExternalStore(subscribe, () => store)
  const prefs = held?.owner === owner ? held.prefs : undefined

  useEffect(() => {
    void api<Prefs>('GET', '/push/prefs').then((found) => set({ owner, prefs: found }), () => {})
  }, [owner])

  const change = (changes: Partial<Prefs>) => {
    const before = prefs!
    set({ owner, prefs: { ...before, ...changes } })
    api('PUT', '/push/prefs', changes).catch((problem: ApiError) => {
      set({ owner, prefs: before })
      toast(t(problem.messageKey))
    })
  }
  return [prefs, change] as const
}
