/**
 * The plants as the screens show them. After a contact the screen keeps the old plant, then
 * the guessed new one, until the server's own answer has arrived, so it never jumps back.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { api } from '../../api'
import { on } from '../../bus'
import { useSync } from '../../live'
import { applyLocal, dayOf, marked, useTulsis, type ContactKind, type TulsiState } from '../../tulsi'

/** The last state seen from the server, and this person's own marks at that moment. */
type Seen = { state: TulsiState; call: boolean; elder: boolean }
const seen = new Map<string, Seen>()
/** What it was before it last grew, and when that was heard here. */
const was = new Map<string, { state: TulsiState; at: number }>()
const held = new Map<string, TulsiState>()
const expected = new Set<string>()
const reloads = new Set<() => Promise<unknown>>()
const listeners = new Set<() => void>()
let version = 0

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const changed = () => {
  version += 1
  listeners.forEach((listener) => listener())
}

export function usePlants() {
  const now = useSync()?.world.now
  const { data, reload } = useTulsis()
  useSyncExternalStore(subscribe, () => version)
  useEffect(() => {
    reloads.add(reload)
    return () => {
      reloads.delete(reload)
    }
  }, [reload])
  useEffect(() => {
    data?.forEach((state) => {
      const id = state.group_id
      // A contact about to be played keeps the plant from before it.
      if (held.has(id) || (expected.has(id) && seen.has(id))) return
      const before = seen.get(id)?.state
      if (before && dayOf(state) > dayOf(before)) was.set(id, { state: before, at: Date.now() })
      seen.set(id, { state, call: marked(id, 'call', now), elder: marked(id, 'elder', now) })
    })
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps
  return data?.map((state) => {
    const id = state.group_id
    return held.get(id) ?? (expected.has(id) ? seen.get(id)?.state : undefined) ?? state
  })
}

/** Call as soon as a contact is known, before the server's next answer. If that answer was
 *  quicker, the plant goes back to what it was, to grow in front of the person who did it. */
export function expectContact(groupId: string) {
  expected.add(groupId)
  const known = seen.get(groupId)
  const before = was.get(groupId)
  if (known && before && Date.now() - before.at < 8000) seen.set(groupId, { ...known, state: before.state })
  was.delete(groupId)
}

on('plant_hold', ({ group_id, hold }) => {
  if (hold) return expectContact(group_id)
  expected.delete(group_id)
  changed()
})

async function release(id: string, state: TulsiState) {
  if (held.get(id) !== state) return
  await Promise.all([...reloads].map((reload) => reload()))
  if (held.get(id) !== state) return
  held.delete(id)
  changed()
}

/**
 * After a call its day is counted already, so the server is asked at once, for 1.5 s at most.
 * Says whether the plant grew; until then, and for `wait` ms, it stays as it was.
 */
export async function growNow(id: string, wait: number) {
  const before = held.get(id) ?? seen.get(id)?.state
  expected.delete(id)
  if (before) held.set(id, before)
  changed()
  const end = Date.now() + 1400
  const shown = new Promise((next) => setTimeout(next, wait))
  let found: TulsiState | undefined
  while (before) {
    found = await api<TulsiState[]>('GET', '/tulsi').then((all) => all.find((p) => p.group_id === id), () => undefined)
    if ((found && dayOf(found) > dayOf(before)) || Date.now() > end) break
    await new Promise((next) => setTimeout(next, 350))
  }
  await shown
  const after = found ?? before
  if (!before || !after) return false
  held.set(id, after)
  seen.set(id, { state: after, call: true, elder: seen.get(id)?.elder ?? false })
  changed()
  void release(id, after)
  return dayOf(after) > dayOf(before)
}

/**
 * Moves the plant through one contact that starts after `delay` ms. The timers are kept
 * here, so that leaving the screen never leaves an old plant behind.
 */
export function playContact(id: string, kind: ContactKind, delay: number) {
  expected.delete(id)
  const base = seen.get(id)
  if (!base) return null
  const before = held.get(id) ?? base.state
  const had = {
    snap: before.today.light,
    instant: before.today.dew,
    moment: before.today.light,
    memory: before.today.dew,
    task: before.mine.task,
    quest: before.mine.task,
    call: base.call,
    elder: base.elder,
  }[kind]
  // applyLocal looks up the own marks by group. The mark for this very contact may be
  // written already, so without an earlier one it is given no group to look under.
  const ownMark = kind === 'call' || kind === 'elder'
  const after = { ...applyLocal({ ...before, group_id: ownMark && had ? id : '' }, kind), group_id: id }
  const apply = delay + (kind === 'task' || kind === 'quest' ? 1400 : 800)
  held.set(id, before)
  changed()
  setTimeout(() => {
    held.set(id, after)
    seen.set(id, { state: after, call: base.call || kind === 'call', elder: base.elder || kind === 'elder' })
    changed()
    // Photos count on the server after 5 s, when Undo has passed.
    setTimeout(() => void release(id, after), kind === 'snap' || kind === 'instant' ? 6000 : 3000)
  }, apply)
  return { before, after, had, apply }
}
