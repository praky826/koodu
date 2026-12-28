/**
 * Over every screen: the ring and the call. The server says who is there now; nothing
 * here says who rang a group, or who did not pick up.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api, ApiError, type GroupWithMembers, type Person, type Sync } from '../../api'
import { useMe } from '../../auth'
import { emit, on } from '../../bus'
import { useT } from '../../i18n'
import { useHealth } from '../../i18n/server'
import { useHint } from '../../live'
import { toast } from '../../ui'
import type { Memory } from '../memories/memory'
import { heard } from './after'
import { CallScreen } from './CallScreen'
import { talked } from './kept'
import { Ring } from './Ring'
import { RingOne } from './RingOne'
import type { Ringing } from './ringPerson'
import type { Joined, Target } from './types'

const BEAT_MS = 10000
const DEMO_BEAT_MS = 3000
const RINGING_MS = 2600
const TOGETHER_MS = 30000

type Incoming = Target & { members: Person[] }

const paths = ({ kind, id }: Target) => {
  const base = kind === 'group' ? `/groups/${id}/call` : `/people/${id}`
  return { join: kind === 'group' ? base : `${base}/call`, beat: `${base}/beat`, leave: `${base}/leave` }
}
/** The newest story of theirs that this person may read: something to ask about. */
const lately = (id: string) =>
  api<Memory[]>('GET', '/memories').then((all) => all.find((one) => one.author.id === id && one.title)?.title, () => undefined)
const same = (a: Target | undefined, b: Target) => a?.kind === b.kind && a.id === b.id

export function Overlay() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [call, setCall] = useState<Joined>()
  const [ringing, setRinging] = useState<Incoming>()
  // Without a line for sound a call in the app would be silence, so it goes to their phone.
  const [byPhone, setByPhone] = useState<Ringing>()
  const silent = useHealth()?.calls === 'fake' && !me.is_demo
  // Requests for the call go one after another, so a late beat cannot undo a leave.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const current = useRef<Target>(undefined)
  const joining = useRef(false)
  /** Since when two have been here, and whether they were for long enough. */
  const together = useRef<{ since?: number; enough: boolean }>({ enough: false })
  const here = useRef(pathname)
  here.current = pathname

  const send = useCallback(<T,>(path: string) => {
    const next = queue.current.then(() => api<T>('POST', path))
    queue.current = next.catch(() => {})
    return next
  }, [])

  const count = useCallback((present: number) => {
    const seen = together.current
    if (seen.since !== undefined && Date.now() - seen.since >= TOGETHER_MS) seen.enough = true
    seen.since = present > 1 ? (seen.since ?? Date.now()) : undefined
  }, [])

  /** Close the screen and, unless the call is already gone, tell the server. `counted`: the
   *  group screen is about to show what the call did, so the plant waits for that. */
  const close = useCallback(
    (tell = true, counted = false) => {
      const target = current.current
      if (target?.kind === 'group' && !counted) emit('plant_hold', { group_id: target.id, hold: false })
      current.current = undefined
      setCall(undefined)
      if (target && tell) void send(paths(target).leave).catch(() => {})
    },
    [send],
  )

  /** Left, or ended, from the live screen. */
  const over = useCallback(
    (tell = true) => {
      const target = current.current
      if (!target) return
      count(0)
      close(tell, together.current.enough)
      const { enough } = together.current
      if (target.kind === 'person') {
        if (enough) talked(target.id)
        if (!enough || !target.group) return toast(t('ui.call.good'))
        // They see what the call did for the plant they share.
        void heard(target.group)
        return navigate(`/g/${target.group}`, { state: { contact: 'call' } })
      }
      if (enough) void heard(target.id)
      if (here.current !== `/g/${target.id}`)
        navigate(`/g/${target.id}`, enough ? { state: { contact: 'call' } } : undefined)
      else if (enough) emit('contact', { group_id: target.id, kind: 'call' })
    },
    [close, count, navigate, t],
  )

  const failed = useCallback(
    (problem?: ApiError) =>
      toast(t(problem && ![0, 503].includes(problem.status) ? problem.messageKey : 'calls.unavailable')),
    [t],
  )

  const others = useCallback(
    (groupId: string) =>
      api<GroupWithMembers>('GET', `/groups/${groupId}`).then((group) => ({
        name: group.name,
        members: group.members.filter((person) => person.id !== me.id),
      })),
    [me.id],
  )

  const join = useCallback(
    async (target: Target, calling: boolean) => {
      setRinging(undefined)
      if (joining.current || same(current.current, target)) return
      joining.current = true
      try {
        close()
        const answer = await send<Pick<Joined, 'mode' | 'url' | 'token' | 'present'>>(paths(target).join)
        current.current = target
        if (target.kind === 'group') emit('plant_hold', { group_id: target.id, hold: true })
        together.current = { enough: false }
        count(answer.present.length)
        const group = target.kind === 'group' ? await others(target.id) : { members: [], title: target.title ?? (await lately(target.id)) }
        if (same(current.current, target))
          setCall({
            ...target,
            ...group,
            ...answer,
            phase: calling && answer.present.length <= 1 ? 'ringing' : 'live',
          })
      } catch (problem) {
        close()
        failed(problem as ApiError)
      } finally {
        joining.current = false
      }
    },
    [close, count, failed, others, send],
  )

  useEffect(() => on('open_call', ({ group_id }) => void join({ kind: 'group', id: group_id, name: '' }, true)), [join])
  useEffect(() => {
    const person = (event: Event) => {
      const detail = (event as CustomEvent<Ringing>).detail
      if (silent) setByPhone(detail)
      else void join({ kind: 'person', ...detail }, true)
    }
    window.addEventListener('koodu:call-person', person)
    return () => window.removeEventListener('koodu:call-person', person)
  }, [join, silent])

  const phase = call?.phase
  const key = call && `${call.kind} ${call.id}`
  useEffect(() => {
    if (phase !== 'ringing') return
    const timer = setTimeout(() => setCall((c) => c && { ...c, phase: 'live' }), RINGING_MS)
    return () => clearTimeout(timer)
  }, [phase, key])

  const beat = useCallback(() => {
    const target = current.current
    if (!target) return
    send<{ present: string[] }>(paths(target).beat).then(
      ({ present }) => {
        if (current.current !== target) return
        if (!present.length) return over(false)
        count(present.length)
        setCall((c) => c && { ...c, present })
      },
      (problem: ApiError) => {
        if (problem.status === 404 && current.current === target) close(false)
      },
    )
  }, [send, over, count, close])
  useEffect(() => {
    if (!key) return
    // The demo's people pick up within seconds, and are seen to.
    const timer = setInterval(beat, me.is_demo ? DEMO_BEAT_MS : BEAT_MS)
    return () => clearInterval(timer)
  }, [key, beat, me.is_demo])

  // Closing the page leaves at once; otherwise the server notices after 25 seconds.
  useEffect(() => {
    const bye = () => {
      const target = current.current
      if (target) void fetch(`/api${paths(target).leave}`, { method: 'POST', keepalive: true })
    }
    window.addEventListener('pagehide', bye)
    return () => window.removeEventListener('pagehide', bye)
  }, [])
  useEffect(() => () => close(), [close]) // signing out

  const callers = () => api<{ person: Person }[]>('GET', '/people/calls')

  useHint((hint) => {
    if (hint.type === 'call' && !current.current) {
      const id = hint.group_id
      if (id)
        others(id).then(
          (group) => current.current || setRinging({ kind: 'group', id, ...group }),
          () => {},
        )
      else
        callers().then(
          ([first]) => first && !current.current && setRinging({ kind: 'person', ...first.person, members: [] }),
          () => {},
        )
      return
    }
    if (hint.type === 'call_end' && !hint.group_id && current.current?.kind === 'person') beat()
    if (!ringing) return
    if (ringing.kind === 'person') {
      // A ring for one person ends with a hint that names no group, or is caught by the poll.
      if (hint.type === 'poll' || (hint.type === 'call_end' && !hint.group_id))
        callers().then(
          (found) => found.some((c) => c.person.id === ringing.id) || setRinging(undefined),
          () => {},
        )
    } else if (hint.type === 'call_end' && hint.group_id === ringing.id) {
      setRinging(undefined)
    } else if (hint.type === 'poll') {
      // In case the end of the call was missed.
      api<Sync>('GET', '/sync').then(
        (sync) => sync.calls.includes(ringing.id) || setRinging(undefined),
        () => {},
      )
    }
  })

  return (
    <>
      {call && (
        <CallScreen
          call={call}
          onCancel={() => close()}
          onLeave={() => over()}
          onFail={() => {
            close()
            failed()
          }}
        />
      )}
      {byPhone && <RingOne person={byPhone} onClose={() => setByPhone(undefined)} />}
      {ringing && !call && (
        <Ring
          target={ringing}
          members={ringing.members}
          onJoin={() => void join(ringing, false)}
          onDismiss={() => setRinging(undefined)}
        />
      )}
    </>
  )
}
