/** The family map and answers as the server gives them. */
import { useSearchParams } from 'react-router-dom'
import type { Group, Person } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'

export type Kind = 'person' | 'place' | 'event' | 'thing' | 'time'
/** `kin` and `of`: "Arjun's father", when nobody has given him another name. */
export type Label = { name: string; kin?: string; of?: string }
/** `mine`: what this person is to you, if you said so. Yours alone. */
export type Entity = Label & { id: string; kind: Kind; user_id: string | null; echoes: number; mine: { called: string | null; kin: string | null } }
export type Echo = {
  id: string
  /** Where to read it: a reply is shown under its story. */
  open: string
  reply: boolean
  title: string
  words: string
  lang: string
  audio: boolean
  call?: boolean
  at: string
  author: Person
}
export type Fact = { id: string; a: Entity; relation: string; b: Entity | null; quote: string; echo: Echo }
export type MapData = {
  all: Entity[]
  /** People in the courtyard whom no echo speaks of yet. */
  quiet: Entity[]
  same: { a: Entity; b: Entity }[]
  waiting: number
  source: string
}
export type OneData = Entity & {
  group_id: string
  called: string[]
  facts: Fact[]
  /** Stories they told themselves, for someone in the courtyard. */
  told: Echo[]
  also: Echo[]
  joined: { id: string; name: string }[]
  source: string
}
export type Step = {
  do: 'search' | 'follow' | 'replies' | 'related'
  words: string
  who: Entity | null
  found: Pick<Echo, 'id' | 'open' | 'title' | 'author' | 'reply'>[]
}
/** A question on its way: what was typed or heard, and perhaps a photo. */
export type Asked = { question: string; photo?: File; spoken?: boolean }
export type Turn = {
  id: string
  question: string
  /** What Koodu saw in the photo that came with it. */
  photo: string | null
  at: string
  state: 'found' | 'none' | 'unsure' | 'failed' | 'gone'
  answer: string
  /** The language to read it aloud in. */
  lang?: string
  source: string
  /** No answer, but these echoes are about the same thing; each has a `line` on what it tells. */
  near?: boolean
  /** What is read aloud: the answer, or that there is none and what the related echoes tell. */
  say?: string
  echoes: (Echo & { line?: string })[]
  steps: Step[]
  /** People this question was put to, and the echo told for it, if it is open to the asker. */
  sent: Sent[]
}
export type Sent = { id: string; to: Person; text: string; echo: Echo | null }
export type Thread = { id: string; group_id: string; turns: Turn[] }

export function useLabel() {
  const t = useT()
  return (one: Label & Partial<Pick<Entity, 'mine'>>) => one.mine?.called || (one.kin && one.of ? t(`ask.kin.${one.kin}`, { name: one.of }) : one.name)
}

/** The courtyard in the address, else the first one. */
export function useCourtyard() {
  const [search, setSearch] = useSearchParams()
  const { data: groups } = useLoad<Group[]>('/groups')
  const g = search.get('g') || groups?.[0]?.id || ''
  return { groups, g, choose: (id: string) => setSearch({ g: id }, { replace: true }) }
}
