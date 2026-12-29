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
import { heard } from './after'
import { CallScreen } from './CallScreen'
import { talked } from './kept'
import { lately } from './lately'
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
const same = (a: Target | undefined, b: Target) => a?.kind === b.kind && a.id === b.id

export function Overlay() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [call, setCall] = useState<Joined>()
  const [ringing, setRinging] = useState<Incoming>()
  /** Whom this person is about to ring: a face opens the sheet, and only its button rings. */
  const [about, setAbout] = useState<Ringing>()
  // Without a line for sound a call in the app would be silence, so it goes to their phone.
  const silent = useHealth()?.calls === 'fake' && !me.is_demo
  // Requests for the call go one after another, so a late beat cannot undo a leave.
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const current = useRef<Target>(undefined)
  const joining = useRef(false)
  /** Since when two have been here, whether they were for long enough, or ever. */
  const together = useRef<{ since?: number; enough: boolean; ever?: boolean }>({ enough: false })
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
    if (present > 1) seen.ever = true
    seen.since = present > 1 ? (seen.since ?? Date.now()) : undefined
  }, [])

  /** Close the screen and, unless the call is already gone, tell the server; gives back when it
   *  knows. `counted`: the group screen is about to show what the call did, so the plant waits. */
  const close = useCallback(
    (tell = true, counted = false) => {
      const target = current.current
      if (target?.kind === 'group' && !counted) emit('plant_hold', { group_id: target.id, hold: false })
      current.current = undefined
      setCall(undefined)
      return target && tell ? send(paths(target).leave).catch(() => {}) : Promise.resolve()
    },
    [send],
  )

  /** Left, or ended, from the live screen. */
  const over = useCallback(
    (tell = true) => {
      const target = current.current
      if (!target) return
      count(0)
      const { enough, ever } = together.current
      const left = close(tell, enough)
      if (target.kind === 'person') {
        if (enough) talked(target.id)
        // Nobody came: there is nothing to say about it.
        if (!enough || !target.group) return void (ever && toast(t('ui.call.good')))
        // They see what the call did for the plant they share.
        const { group } = target
        return void heard(group, left).then(() => navigate(`/g/${group}`, { state: { contact: 'call' } }))
      }
      const away = here.current !== `/g/${target.id}`
      if (!enough) return void (away && navigate(`/g/${target.id}`))
      void heard(target.id, left).then(() => {
        if (here.current !== `/g/${target.id}`) navigate(`/g/${target.id}`, { state: { contact: 'call' } })
        else emit('contact', { group_id: target.id, kind: 'call' })
      })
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
        void close()
        const answer = await send<Pick<Joined, 'mode' | 'url' | 'token' | 'present'>>(paths(target).join)
        current.current = target
        if (target.kind === 'group') emit('plant_hold', { group_id: target.id, hold: true })
        together.current = { enough: false }
        count(answer.present.length)
        const group = target.kind === 'group' ? await others(target.id) : { members: [], title: calling ? target.title : await lately(target.id) }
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
      const { detail } = event as CustomEvent<Ringing>
      // Already with them: nothing to begin.
      if (!same(current.current, { kind: 'person', ...detail })) setAbout(detail)
    }
    window.addEventListener('koodu:call-person', person)
    return () => window.removeEventListener('koodu:call-person', person)
  }, [])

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
  useEffect(() => () => void close(), [close]) // signing out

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
      {about && (
        <RingOne person={about} onClose={() => setAbout(undefined)}
          inApp={silent ? undefined : (title) => { setAbout(undefined); void join({ kind: 'person', ...about, title }, true) }} />
      )}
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
