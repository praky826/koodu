import type { Person } from '../../api'

/** Who is being called: a group, or one person with an optional thing to ask them about. */
export type Target = { kind: 'group' | 'person'; id: string; name: string; title?: string; group?: string }

export type Joined = Target & {
  mode: 'fake' | 'livekit'
  url?: string
  token?: string
  present: string[]
  /** A group's other members, for the ringing screen. */
  members: Person[]
  phase: 'ringing' | 'live'
}
