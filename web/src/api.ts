/** Calls to the server under /api. Errors carry the catalogue key to show. */
import type { Species } from './ui/plant/species'

export class ApiError extends Error {
  status: number
  code: string
  messageKey: string
  constructor(status: number, code: string, messageKey: string) {
    super(code)
    this.status = status
    this.code = code
    this.messageKey = messageKey
  }
}

export type Person = { id: string; name: string; photo?: string | null; called?: string | null; kin?: string | null }
export type Me = {
  id: string
  handle: string
  name: string
  hobby: string
  lang: string
  voice_lang: string
  tz: string
  is_demo: boolean
  setup_done: boolean
}
export const GROUP_TYPES = ['family', 'cousins', 'friends', 'college', 'club', 'fitness', 'hobby', 'other'] as const
export type GroupType = (typeof GROUP_TYPES)[number]
export type Group = {
  id: string
  name: string
  type: GroupType
  species: Species
  count: number
  stage: number
  is_creator: boolean
  wrapped_ready: boolean
  has_elder: boolean
}
export type GroupWithMembers = Group & { members: Person[] }
export type Sync = {
  pile: number
  inbox: number
  calls: string[]
  world: { is_demo: boolean; now: string }
}

type MeListener = (me: Me | null) => void
let meListener: MeListener = () => {}
/** The shell follows every answer that changes who is signed in. */
export function onMe(listener: MeListener) {
  meListener = listener
}

/** A "yes" to an invite that has not reached the server is not for whoever signs in next. */
function signedOut() {
  sessionStorage.removeItem('koodu_join')
  meListener(null)
}

export async function api<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'offline', 'errors.unavailable')
  }
  if (!response.ok) {
    const error = (await response.json().catch(() => null))?.error
    if (response.status === 401 && error?.message_key === 'errors.signed_out') signedOut()
    throw new ApiError(
      response.status,
      error?.code ?? 'unavailable',
      error?.message_key ?? 'errors.unavailable',
    )
  }
  const data = response.status === 204 ? undefined : await response.json()
  if (path === '/me' || path === '/auth/signup' || path === '/auth/signin' || path === '/demo/start')
    meListener(data as Me)
  if (path === '/auth/signout') signedOut()
  return data as T
}
