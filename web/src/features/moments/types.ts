import type { Person } from '../../api'
import { getLang, t } from '../../i18n'

export type Reaction = 'love' | 'laugh'
export type Moment = {
  id: string
  from: Person
  mine: boolean
  at: string
  lang: string
  caption: string | null
  transcript: string | null
  source: string | null
  image_url: string
  voice_url: string | null
  voice_len: number | null
  counts: Record<Reaction, number>
  my: Record<Reaction, boolean>
  /** Not opened by you yet. Nobody else can ask for it. */
  new: boolean
  /** Only in one courtyard's list: what was answered in that courtyard. */
  replies?: number
  /** Only on your own: every courtyard it went to. */
  groups?: string[]
}
export type Courtyard = { id: string; name: string; new: number; items: Moment[] }

const MONTH = 60 * 24 * 30
/** "2 hours ago", or the date when it was more than a month ago, in the reader's language, by the app's own clock. */
export function ago(at: string, now: string | undefined) {
  const minutes = Math.round((Date.parse(at) - (now ? Date.parse(now) : Date.now())) / 60000)
  if (minutes > -1) return t('ui.viewer.just_now')
  if (minutes < -MONTH)
    return new Date(at).toLocaleDateString(`${getLang() === 'od' ? 'or' : getLang()}-IN`, { day: 'numeric', month: 'long', year: 'numeric' })
  const say = new Intl.RelativeTimeFormat(getLang(), { numeric: 'auto' })
  if (minutes > -60) return say.format(minutes, 'minute')
  if (minutes > -60 * 24) return say.format(Math.round(minutes / 60), 'hour')
  return say.format(Math.round(minutes / 1440), 'day')
}
