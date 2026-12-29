/** Hearts and laughs answer the finger at once; what the server says comes after. */
import { useRef, useState } from 'react'
import { api, type ApiError } from '../../api'
import { useT } from '../../i18n'
import { toast } from '../../ui'
import type { Moment, Reaction } from './types'

/** `changed`: loads the photo again. Refused, the mark goes back, and a line says why. */
export function useReact(moment: Moment | undefined, changed: () => unknown) {
  const t = useT()
  const [mine, setMine] = useState<Record<string, boolean>>({})
  const turn = useRef<Record<string, number>>({})
  const line = useRef<Promise<unknown>>(Promise.resolve())
  const key = (kind: Reaction) => `${moment?.id} ${kind}`
  const on = (kind: Reaction) => mine[key(kind)] ?? !!moment?.my[kind]
  const count = (kind: Reaction) =>
    Math.max(0, (moment?.counts[kind] ?? 0) + (on(kind) ? 1 : 0) - (moment?.my[kind] ? 1 : 0))
  const react = (kind: Reaction) => {
    if (!moment) return
    const [one, to, n] = [key(kind), !on(kind), (turn.current[key(kind)] ?? 0) + 1]
    turn.current[one] = n
    setMine((was) => ({ ...was, [one]: to }))
    const path = `/moments/${moment.id}/react/${kind}`
    // One after another, so that the last tap is what stays.
    line.current = line.current
      .then(() => api(to ? 'PUT' : 'DELETE', path))
      .then(changed, (problem: ApiError) => toast(t(problem.messageKey)))
      .then(() => {
        if (turn.current[one] === n) setMine(({ [one]: _, ...rest }) => rest)
      })
  }
  return { on, count, react }
}
