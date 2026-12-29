/**
 * Live updates: server-sent hints, with a 15 s poll as backup. A hint only means
 * "ask the API again".
 *
 *   const sync = useSync()                              // pile, inbox, calls, world
 *   const { data, reload } = useLoad<Group[]>('/groups', ['plant'])
 *   useHint((hint) => { if (hint.type === 'call') ring() })
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError, type Sync } from './api'

export type HintType =
  | 'pile'
  | 'inbox'
  | 'snaps'
  | 'call'
  | 'call_end'
  | 'plant'
  | 'elder'
  | 'wrapped'
export type Hint = { type: HintType | 'poll'; group_id: string | null }
type Listener = (hint: Hint) => void

const POLL_MS = 15000
const LiveContext = createContext<{ sync: Sync | null; listeners: Set<Listener> }>({
  sync: null,
  listeners: new Set(),
})

export function LiveProvider({ children }: { children: ReactNode }) {
  const [sync, setSync] = useState<Sync | null>(null)
  const listeners = useRef(new Set<Listener>()).current

  useEffect(() => {
    let stopped = false
    const refresh = () => api<Sync>('GET', '/sync').then((s) => stopped || setSync(s), () => {})
    const tell = (hint: Hint) => {
      void refresh()
      listeners.forEach((listener) => listener(hint))
    }
    const source = new EventSource('/api/stream')
    source.onmessage = (event) => tell(JSON.parse(event.data))
    let opened = false
    // After a dropped connection, ask again in case a hint was missed.
    source.onopen = () => {
      if (opened) tell({ type: 'poll', group_id: null })
      opened = true
    }
    const timer = setInterval(() => tell({ type: 'poll', group_id: null }), POLL_MS)
    void refresh()
    return () => {
      stopped = true
      source.close()
      clearInterval(timer)
    }
  }, [listeners])

  return <LiveContext value={{ sync, listeners }}>{children}</LiveContext>
}

export const useSync = () => useContext(LiveContext).sync

export function useHint(listener: Listener) {
  const { listeners } = useContext(LiveContext)
  const latest = useRef(listener)
  latest.current = listener
  useEffect(() => {
    const call: Listener = (hint) => latest.current(hint)
    listeners.add(call)
    return () => {
      listeners.delete(call)
    }
  }, [listeners])
}

/** GET a path, and again on the poll and on any of these hints. `error`: it is not there for this
 *  person. `failed`: it could not be fetched, twice, and there is nothing to show yet. */
export function useLoad<T>(path: string, on: HintType[] = []) {
  const [state, setState] = useState<{ path: string; data?: T; error?: ApiError; failed?: boolean }>({ path })
  const current = useRef(path)
  current.current = path
  const tries = useRef(0)
  const again = useRef<ReturnType<typeof setTimeout>>(undefined)
  const reload = useCallback(
    (): Promise<void> =>
      api<T>('GET', path).then(
        (data) => {
          tries.current = 0
          if (current.current === path) setState({ path, data })
        },
        (error: ApiError) => {
          if (current.current !== path) return
          if (error.status === 404 || error.status === 403) return setState({ path, error })
          // Once more soon, then say so. What is on the screen already stays there.
          if (++tries.current < 2) again.current = setTimeout(() => void reload(), 1000)
          else setState((was) => (was.path === path && was.data !== undefined ? was : { path, failed: true }))
        },
      ),
    [path],
  )
  useEffect(() => {
    tries.current = 0
    void reload()
    return () => clearTimeout(again.current)
  }, [reload])
  useHint((hint) => {
    if (hint.type === 'poll' || on.includes(hint.type)) void reload()
  })
  const fresh = state.path === path
  return { data: fresh ? state.data : undefined, error: fresh ? state.error : undefined, failed: fresh && !!state.failed, reload }
}
