/** Family memories as the server gives them. */
import type { Person } from '../../api'
import { getLang, useT } from '../../i18n'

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
export type Asked = { question: string; source: string; depth: number; open: boolean[] }

/** Dictate takes one clip of this length. A longer story keeps its recording only. */
export const WRITES_S = 30
export const TEXT_MAX = 4000

export const day = (at: string) =>
  new Date(at).toLocaleDateString(getLang() === 'en' ? 'en-IN' : getLang(), { day: 'numeric', month: 'short', year: 'numeric' })

export function useTitle() {
  const t = useT()
  return (memory: Memory) => memory.title || memory.question || t(memory.kind === 'voice' ? 'memories.a_voice' : 'memories.a_story')
}
