/** State that outlives a screen: the photos being sent and the photo that is open. */
import { useSyncExternalStore } from 'react'
import { api, ApiError, type Person, type Sync } from '../../api'
import { emit } from '../../bus'
import { toast } from '../../ui'
import { t } from '../../i18n'
import { fileName } from '../../ui/recorder'

export type PhotoCard = {
  id: string
  kind: 'snap' | 'instant'
  from: Person
  group_id: string
  sent_at: string
}

function store<T>(first: T) {
  let value = first
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  return {
    get: () => value,
    set: (next: T) => {
      value = next
      listeners.forEach((listener) => listener())
    },
    use: () => useSyncExternalStore(subscribe, () => value),
  }
}

// --- sending ----------------------------------------------------------------------------

const UNDO_MS = 5000

export type Shot = {
  blob: Blob
  kind: 'instant' | 'snap'
  /** A snap's group. */
  groupId?: string
  /** For an instant: the group screen on which its plant answers. */
  landing?: string
  voice?: { blob: Blob; seconds: number }
  caption?: string
  noReuse: boolean
}
export type Outgoing = {
  clientId: string
  shot: Shot
  state: 'sending' | 'failed' | 'undo' | 'sent'
  id?: string
  retried?: boolean
}

export const outbox = store<Outgoing[]>([])

const change = (clientId: string, next: Partial<Outgoing> | null) =>
  outbox.set(
    outbox.get().flatMap((item) => {
      if (item.clientId !== clientId) return [item]
      return next ? [{ ...item, ...next }] : []
    }),
  )

/** An instant counts for the plant on screen only once it can no longer be undone. */
function landed({ kind, landing }: Shot) {
  if (kind === 'instant' && landing) emit('contact', { group_id: landing, kind })
}

async function upload(item: Outgoing) {
  const { shot, clientId } = item
  const form = new FormData()
  form.append('client_id', clientId)
  form.append('kind', shot.kind)
  if (shot.kind === 'snap' && shot.groupId) form.append('group_id', shot.groupId)
  form.append('no_reuse', String(shot.noReuse))
  if (shot.caption) form.append('caption', shot.caption)
  form.append('file', shot.blob, 'photo.jpg')
  if (shot.voice) {
    form.append('voice', shot.voice.blob, fileName(shot.voice.blob))
    form.append('voice_len', shot.voice.seconds.toFixed(1))
  }
  try {
    const sent = await api<{ id: string; undo_until: string }>('POST', '/photos', form)
    let left = UNDO_MS
    if (item.retried) {
      // An earlier try may have arrived, so ask the server how much of Undo is left.
      const sync = await api<Sync>('GET', '/sync').catch(() => null)
      left = sync ? Date.parse(sent.undo_until) - Date.parse(sync.world.now) : 0
    }
    emit('photo_sent', { kind: shot.kind, group_id: shot.groupId })
    change(clientId, { id: sent.id, state: left > 0 ? 'undo' : 'sent' })
    if (left <= 0) landed(shot)
    setTimeout(
      () => {
        const waiting = outbox.get().some((other) => other.clientId === clientId)
        change(clientId, null)
        if (left > 0 && waiting) landed(shot)
      },
      left > 0 ? left : 2500,
    )
  } catch (problem) {
    const { status, messageKey } = problem as ApiError
    if (status === 0 || status >= 500) change(clientId, { state: 'failed' })
    else {
      change(clientId, null) // sending it again would be refused again
      toast(t(messageKey))
    }
  }
}

/** randomUUID needs HTTPS or localhost; a phone on the local network has neither. */
export const newClientId = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

export function send(shot: Shot) {
  const clientId = newClientId()
  const item: Outgoing = { clientId, shot, state: 'sending' }
  outbox.set([...outbox.get(), item])
  void upload(item)
}

export function retry(item: Outgoing) {
  const again: Outgoing = { ...item, state: 'sending', retried: true }
  change(item.clientId, again)
  void upload(again)
}

export function undo(item: Outgoing) {
  change(item.clientId, null)
  api('DELETE', `/photos/${item.id}`).catch((problem: ApiError) => toast(t(problem.messageKey)))
}

// --- the open photo ---------------------------------------------------------------------

/** Kept for the tab, so a reload within the two minutes shows the photo again. */
const OPEN = 'koodu_open_photo'
export type Open = {
  queue: string[]
  /** How many were opened together, and when each was sent, for the bars and "ago". */
  total: number
  sent: Record<string, string>
  laugh: boolean
  heart: boolean
}

const remembered = (): Open | null => {
  try {
    const open: Open | null = JSON.parse(sessionStorage.getItem(OPEN) ?? 'null')
    // Only a reload brings it back. Going to another address is moving on (R8).
    const [page] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
    if (!open || page?.type !== 'navigate') return open
    sessionStorage.removeItem(OPEN)
    void api('POST', `/photos/${open.queue[0]}/close`).catch(() => {})
    return null
  } catch {
    return null
  }
}

export const viewing = store<Open | null>(remembered())

export function show(next: Open | null) {
  if (next?.queue.length) sessionStorage.setItem(OPEN, JSON.stringify(next))
  else sessionStorage.removeItem(OPEN)
  viewing.set(next?.queue.length ? next : null)
}

export const openPhotos = (cards: { id: string; sent_at: string }[]) =>
  show({
    queue: cards.map((card) => card.id),
    total: cards.length,
    sent: Object.fromEntries(cards.map((card) => [card.id, card.sent_at])),
    laugh: false,
    heart: false,
  })
