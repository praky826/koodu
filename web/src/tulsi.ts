/** The plant every screen draws (GET /tulsi), and the few things kept only in this browser. */
import { clearKept } from './features/calls/kept'
import { getLang } from './i18n'
import { useLoad } from './live'
import type { GroupType } from './api'
import type { Species, Vitality } from './ui/plant/species'

export type Pot = { g: number; stem: number; leaf: number; branch: number; wood: number }
export type TulsiState = {
  group_id: string
  name: string
  type: GroupType
  species: Species
  species_name: string
  /** False while the courtyard still has the first Tulsi, unasked. */
  chosen: boolean
  water: number
  quiet: number
  /** Its leaves droop after two quiet dates, more after five. */
  vitality: Vitality
  /** People came by today, after quiet dates. */
  recovering: boolean
  /** 1 (a seed) to 30 (fully grown). A date when people talked is two days, one when two of
   *  them came by is one, and it never goes back. */
  day: number
  /** The date on which each day of it grew, from day 1; null where it is not known. */
  dates: (string | null)[]
  /** Today, for this courtyard. */
  date: string
  /** It has grown today. */
  kept: boolean
  stage: number
  seed: number
  pots: Pot[]
  today: { light: boolean; dew: boolean; wet: boolean }
  mine: { photo: boolean; task: boolean }
  /** Tasks finished here today, by anyone: each one is watered. */
  done: number
  count: number
  /** The group took part together this week, so the plant is in flower. */
  blooming: boolean
  /** How far to the next stage, 0 to 1 in tenths. */
  progress: number
}
/** The day to say: it counts on over the pots that are full, so it never falls. */
export const dayOf = (plant: Pick<TulsiState, 'day' | 'pots'>) => 30 * Math.max(0, plant.pots.length - 1) + plant.day
export type ContactKind = 'snap' | 'instant' | 'task' | 'call' | 'elder' | 'moment' | 'memory' | 'quest'

export const useTulsis = () => useLoad<TulsiState[]>('/tulsi', ['plant', 'snaps', 'pile', 'call_end', 'elder'])

/** Which of the words for a quiet plant fits: after a few quiet dates, and after more. */
export const wordOf = (vitality: Vitality) => (vitality === 'long' ? 'sleeping' : vitality)
/** "28 Dec", from 2026-12-28. */
export const dateOf = (date: string) =>
  new Date(`${date}T12:00:00`).toLocaleDateString(getLang() === 'od' ? 'or-IN' : `${getLang()}-IN`, { day: 'numeric', month: 'short' })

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
  clearKept()
  Object.keys(localStorage)
    .filter((key) => key.startsWith(PREFIX))
    .forEach((key) => localStorage.removeItem(key))
}

/**
 * What can be shown before the server answers: today's light, dew and water. How much the
 * plant grew is the server's alone to say (growth.py), so it can never jump back.
 */
export function applyLocal(state: TulsiState, kind: ContactKind): TulsiState {
  const photo = kind === 'snap' || kind === 'instant' || kind === 'moment'
  const task = kind === 'task' || kind === 'quest'
  return {
    ...state,
    quiet: 0,
    today: {
      light: state.today.light || kind === 'snap' || kind === 'moment',
      dew: state.today.dew || kind === 'instant' || kind === 'memory',
      wet: state.today.wet || task,
    },
    mine: { photo: state.mine.photo || photo, task: state.mine.task || task },
    done: task && !state.mine.task ? state.done + 1 : state.done,
  }
}
