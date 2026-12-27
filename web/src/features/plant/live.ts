/** The group's plant, and what has just happened to it while this screen was open. */
import { useEffect, useRef, useState } from 'react'
import type { Group } from '../../api'
import { useLoad } from '../../live'
import type { Effect, Growing, Pot } from '../../ui/plant/draw'

export type PlantState = Growing & { stage: number; seen: Pot[] | null }
export type Live = { plant: PlantState; seen: Pot[]; effect: Effect | null }

const EFFECT_MS = 3000

function effectOf(before: PlantState, now: PlantState): Effect | null {
  const gained = (kind: keyof Pot) =>
    now.pots.reduce((n, pot) => n + pot[kind], 0) > before.pots.reduce((n, pot) => n + pot[kind], 0)
  if (gained('stem')) return 'water'
  if (gained('branch')) return 'stir'
  if (gained('wood')) return 'glow'
  // An instant is silent (R6), so only a snap brings the band of sunlight.
  return now.today.light && !before.today.light ? 'sun' : null
}

/** Load it once for a screen: reading it is what moves `seen`, so the first answer's is
 * kept and what is new stays bright until the screen is left. */
export function usePlant(group: Group): Live | null {
  const { data } = useLoad<PlantState>(`/groups/${group.id}/plant`, ['plant'])
  const first = useRef<{ id: string; seen: Pot[] }>(null)
  const last = useRef<PlantState>(null)
  const [effect, setEffect] = useState<Effect | null>(null)
  if (data && first.current?.id !== group.id) {
    first.current = { id: group.id, seen: data.seen ?? data.pots }
    last.current = data
  }
  useEffect(() => {
    if (!data || !last.current) return
    const found = effectOf(last.current, data)
    last.current = data
    if (found) setEffect(found)
  }, [data])
  useEffect(() => {
    if (!effect) return
    const timer = setTimeout(() => setEffect(null), EFFECT_MS)
    return () => clearTimeout(timer)
  }, [effect])
  return data && first.current ? { plant: data, seen: first.current.seen, effect } : null
}
