/** New messages in a courtyard's chat. How far this person has read is kept only in this
 *  browser, so that nobody, the server included, can tell who has read what. */
import { useCallback, useEffect, useState } from 'react'
import { api } from '../../api'
import { useMe } from '../../auth'
import { useHint } from '../../live'

const key = (me: string, group: string) => `koodu_chat_read_${me}_${group}`
/** `at`: when the newest message on screen was written. */
export function markRead(me: string, group: string, at: string) {
  if (at > (localStorage.getItem(key(me, group)) ?? '')) localStorage.setItem(key(me, group), at)
}

/** The count for each courtyard; undefined until the first answer. */
export function useUnread(groups: string[] | undefined) {
  const me = useMe()
  const [counts, setCounts] = useState<Record<string, number>>()
  const ids = groups?.join()
  const load = useCallback(async () => {
    if (ids === undefined) return
    const found = await Promise.all(
      ids.split(',').filter(Boolean).map(async (id) => {
        const since = encodeURIComponent(localStorage.getItem(key(me.id, id)) ?? '')
        const { n } = await api<{ n: number }>('GET', `/groups/${id}/messages/new?since=${since}`).catch(() => ({ n: 0 }))
        return [id, n] as const
      }),
    )
    return Object.fromEntries(found)
  }, [ids, me.id])
  useEffect(() => {
    let gone = false
    void load().then((found) => gone || !found || setCounts(found))
    return () => {
      gone = true
    }
  }, [load])
  useHint((hint) => {
    if (hint.type === 'poll' || hint.type === 'plant') void load().then((found) => found && setCounts(found))
  })
  return counts
}
