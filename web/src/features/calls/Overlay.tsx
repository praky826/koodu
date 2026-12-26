/**
 * Over every screen: the ring and the call. The server says who is there now; nothing
 * here says who rang, or who did not pick up.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, type Group, type Sync } from '../../api'
import { on } from '../../bus'
import { useT } from '../../i18n'
import { useHint } from '../../live'
import { toast } from '../../ui'
import { CallScreen, type Joined } from './CallScreen'
import { Ring } from './Ring'

const BEAT_MS = 10000

export function Overlay() {
  const t = useT()
  const [call, setCall] = useState<Joined>()
  const [ringing, setRinging] = useState<Group>()
  // Requests for the call go one after another, so a late beat cannot undo a leave.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const current = useRef<string>(undefined)
  const joining = useRef(false)

  const send = useCallback(<T,>(path: string) => {
    const next = queue.current.then(() => api<T>('POST', path))
    queue.current = next.catch(() => {})
    return next
  }, [])

  /** Close the screen and, unless the call is already gone, tell the server. */
  const close = useCallback(
    (tell = true) => {
      const group = current.current
      current.current = undefined
      setCall(undefined)
      if (group && tell) void send(`/groups/${group}/call/leave`).catch(() => {})
    },
    [send],
  )

  const failed = useCallback(
    (problem?: ApiError) =>
      toast(t(problem && ![0, 503].includes(problem.status) ? problem.messageKey : 'calls.unavailable')),
    [t],
  )

  const join = useCallback(
    async (groupId: string) => {
      setRinging(undefined)
      if (joining.current || current.current === groupId) return
      joining.current = true
      try {
        close()
        const answer = await send<Omit<Joined, 'group'>>(`/groups/${groupId}/call`)
        current.current = groupId
        const group = await api<Group>('GET', `/groups/${groupId}`)
        if (current.current === groupId) setCall({ ...answer, group })
      } catch (problem) {
        close()
        failed(problem as ApiError)
      } finally {
        joining.current = false
      }
    },
    [close, failed, send],
  )

  useEffect(() => on('open_call', ({ group_id }) => void join(group_id)), [join])

  const groupId = call?.group.id
  useEffect(() => {
    if (!groupId) return
    const timer = setInterval(() => {
      send<{ present: string[] }>(`/groups/${groupId}/call/beat`).then(
        ({ present }) => {
          if (current.current !== groupId) return
          if (present.length) setCall((c) => c && { ...c, present })
          else close(false)
        },
        (problem: ApiError) => {
          if (problem.status === 404 && current.current === groupId) close(false)
        },
      )
    }, BEAT_MS)
    return () => clearInterval(timer)
  }, [groupId, close, send])

  // Closing the page leaves at once; otherwise the server notices after 25 seconds.
  useEffect(() => {
    const bye = () => {
      const group = current.current
      if (group) void fetch(`/api/groups/${group}/call/leave`, { method: 'POST', keepalive: true })
    }
    window.addEventListener('pagehide', bye)
    return () => window.removeEventListener('pagehide', bye)
  }, [])
  useEffect(() => () => close(), [close]) // signing out

  useHint((hint) => {
    if (hint.type === 'call' && hint.group_id && !current.current) {
      const id = hint.group_id
      api<Group>('GET', `/groups/${id}`).then(
        (group) => current.current || setRinging(group),
        () => {},
      )
    } else if (ringing && hint.type === 'call_end' && hint.group_id === ringing.id) {
      setRinging(undefined)
    } else if (ringing && hint.type === 'poll') {
      // In case the end of the call was missed.
      api<Sync>('GET', '/sync').then(
        (sync) => sync.calls.includes(ringing.id) || setRinging(undefined),
        () => {},
      )
    }
  })

  return (
    <>
      {call && <CallScreen call={call} onLeave={() => close()} onFail={() => { close(); failed() }} />}
      {ringing && !call && (
        <Ring group={ringing} onJoin={() => void join(ringing.id)} onDismiss={() => setRinging(undefined)} />
      )}
    </>
  )
}
