/** Family memories as the server gives them. */
import type { Person } from '../../api'
import { useMe } from '../../auth'
import { getLang, useT } from '../../i18n'
import { useSync } from '../../live'

export type Visibility = 'group' | 'selected' | 'private'
export type Memory = {
  id: string
  group_id: string
  author: Person
  mine: boolean
  kind: 'voice' | 'text'
  question: string
  lang: string
  words: string
  title: string
  summary: string
  /** own: nothing made by AI. long: too long to write down. fallback: the AI call failed. */
  source: string
  state: 'working' | 'ready'
  visibility: Visibility
  len: number
  audio: boolean
  reply: boolean
  /** The story a reply was said to. */
  to_story: { id: string; title: string } | null
  at: string
  /** Only its author is told who was chosen. */
  to?: Person[]
}
export type OneMemory = Memory & { replies: Memory[]; can_reply: boolean }
export type Asked = { id?: string; question: string; source: string; depth: number; open: boolean[] }

export const TEXT_MAX = 4000
export const DAY_MS = 24 * 60 * 60 * 1000

/** "Today", "Yesterday" or the date, as in the chat: by the app's clock, where the person is. */
export function useDay() {
  const t = useT()
  const { tz } = useMe()
  const now = new Date(useSync()?.world.now ?? Date.now())
  const key = (at: Date) => at.toLocaleDateString('en-CA', { timeZone: tz })
  return (at: string) => {
    const then = new Date(at)
    if (key(then) === key(now)) return t('courtyard.today')
    if (key(then) === key(new Date(now.getTime() - DAY_MS))) return t('courtyard.yesterday')
    const year = then.getFullYear() === now.getFullYear() ? undefined : 'numeric'
    return then.toLocaleDateString(`${getLang() === 'od' ? 'or' : getLang()}-IN`, { day: 'numeric', month: 'long', year, timeZone: tz })
  }
}

export function useTitle() {
  const t = useT()
  return (memory: Memory) => memory.title || memory.question || t(memory.kind === 'voice' ? 'memories.a_voice' : 'memories.a_story')
}
