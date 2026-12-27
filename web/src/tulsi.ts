/** The plant every screen draws (GET /tulsi), and the few things kept only in this browser. */
import { useLoad } from './live'
import Tulsi, { type PlantPoints, type Pot } from './ui/plant/tulsi.js'

export type { Pot }
export type TulsiState = {
  group_id: string
  name: string
  type: 'family' | 'friends' | 'cousins'
  water: number
  quiet: number
  stage: number
  seed: number
  pots: Pot[]
  today: { light: boolean; dew: boolean; wet: boolean }
  mine: { photo: boolean; task: boolean }
  count: number
}
export type ContactKind = 'snap' | 'instant' | 'task' | 'call' | 'elder'

export const useTulsis = () => useLoad<TulsiState[]>('/tulsi', ['plant', 'snaps', 'pile', 'call_end', 'elder'])

export type StateKey = 'fresh' | 'thirsty' | 'drying' | 'dried'
const STATES: [number, StateKey, string, string][] = [
  [70, 'fresh', '#2f7d42', '#2b6b3b'],
  [40, 'thirsty', '#c08a1e', '#7a5200'],
  [15, 'drying', '#c9702c', '#94430f'],
  [-Infinity, 'dried', '#8a6647', '#6f4a2c'],
]
/** `bar` colours the water meter, `ink` the word. */
export function stateOf(water: number) {
  const [, key, bar, ink] = STATES.find((s) => water >= s[0])!
  return { key, bar, ink }
}

// ---- own marks: the server must not store who was in a call ----
const PREFIX = 'koodu_mark_'
let appNow: string | undefined
/** The shell passes on the app's time, so that "today" follows the demo clock. */
export const setAppNow = (now: string | undefined) => (appNow = now)
const today = (now = appNow) => new Date(now ?? Date.now()).toLocaleDateString('en-CA')

export const mark = (groupId: string, kind: 'call' | 'elder', now?: string) =>
  localStorage.setItem(`${PREFIX}${groupId}_${kind}`, today(now))
export const marked = (groupId: string, kind: 'call' | 'elder', now?: string) =>
  localStorage.getItem(`${PREFIX}${groupId}_${kind}`) === today(now)
/** On sign-out: the next person here must not see them. */
export function clearMarks() {
  Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .forEach((key) => localStorage.removeItem(key))
}

/** The prototype's apply() and add(), so that the plant answers at once. The server decides. */
export function applyLocal(state: TulsiState, kind: ContactKind): TulsiState {
  const did: Record<string, number> = {}
  if (state.quiet === 0) did.any = 1 // already in touch today: no first-contact points
  if (state.today.light) did.snap = 1
  if (state.today.dew) did.instant = 1
  if (state.today.wet || state.mine.task) did.task = 1
  if (marked(state.group_id, 'call')) did.call = 1
  if (marked(state.group_id, 'elder')) did.elder = 1
  const points: PlantPoints = {
    pots: state.pots.length ? state.pots.map((p) => ({ ...p })) : [Tulsi.newPot()],
    stage: state.stage,
    quiet: state.quiet,
    today: { did },
  }
  Tulsi.apply(points, kind, 'You')
  const photo = kind === 'snap' || kind === 'instant'
  return {
    ...state,
    pots: points.pots,
    stage: points.stage,
    quiet: 0,
    water: Math.max(45, Math.min(100, state.water + (kind === 'call' ? 40 : 25))),
    today: {
      light: state.today.light || kind === 'snap',
      dew: state.today.dew || kind === 'instant',
      wet: state.today.wet || kind === 'task',
    },
    mine: { photo: state.mine.photo || photo, task: state.mine.task || kind === 'task' },
  }
}
