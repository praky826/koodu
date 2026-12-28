/**
 * Photos that open once and are still waiting for this person. The server gives a picture only
 * when it is opened, so the blurred ones on screen are the bundled samples.
 */
import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '../../api'
import coffee from '../../../../content/demo/coffee.jpg'
import dosa from '../../../../content/demo/dosa.jpg'
import terrace from '../../../../content/demo/terrace.jpg'
import { useT } from '../../i18n'
import { useHint } from '../../live'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { openPhotos, type PhotoCard } from './store'

export const BLURRED = [dosa, coffee, terrace]

/** Oldest first. */
async function waiting(group: string) {
  const [instants, snaps] = await Promise.all([
    api<PhotoCard[]>('GET', `/photos/pile?group_id=${group}`),
    api<{ items: { kind: string }[] }>('GET', `/groups/${group}/snaps`),
  ])
  return [...instants, ...(snaps.items.filter((item) => item.kind === 'snap') as PhotoCard[])].sort((a, b) => a.sent_at.localeCompare(b.sent_at))
}

/** How many wait in each courtyard; undefined until the first answer. */
export function usePeeks(groups: string[] | undefined) {
  const t = useT()
  const [counts, setCounts] = useState<Record<string, number>>()
  const ids = groups?.join()
  const load = useCallback(async () => {
    if (ids === undefined) return
    const found = await Promise.all(
      ids.split(',').filter(Boolean).map(async (id) => [id, await waiting(id).then((list) => list.length, () => 0)] as const),
    )
    return Object.fromEntries(found)
  }, [ids])
  useEffect(() => {
    let gone = false
    void load().then((found) => gone || !found || setCounts(found))
    return () => {
      gone = true
    }
  }, [load])
  useHint((hint) => {
    if (hint.type === 'poll' || hint.type === 'pile' || hint.type === 'snaps') void load().then((found) => found && setCounts(found))
  })
  const open = (group: string) => waiting(group).then(openPhotos, (problem: ApiError) => toast(t(problem.messageKey)))
  return { counts, open }
}

/** The small label on every photo that opens once. */
export function Once() {
  const t = useT()
  return <span className="once"><I.lock />{t('photos.once')}</span>
}
