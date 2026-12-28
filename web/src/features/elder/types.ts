export type ElderCard = {
  name: string
  lang: string
  /** The drawn portrait of a demo's grandparent. */
  photo?: string
  phone_masked?: string
  status: 'none' | 'asking' | 'on' | 'off'
  news_ready: boolean
  wants_call: boolean
  /** What they said about when to phone them, in their own words. */
  call_time?: { text: string; lang: string }
  /** They asked for you by name. Nobody else is told. */
  asked_for_you?: true
  mode: 'fake' | 'models' | 'web' | 'phone'
  /** When the call is made: 10 or 19 by choice, else 18. */
  hour: number
}

/** POST /groups/{g}/elder/play */
export type Play = {
  call_id: string
  mode: 'fake' | 'models' | 'web'
  kind: 'consent' | 'news'
  lang: string
  sample_lang: string
  language_name?: string
  elder_name?: string
  first_message: string
  news: string
  /** A question about one of the photos, asked after the news. */
  starter?: string
  lines: Record<LineKey, string>
  /** The same words in the viewer's language, when it is not the grandparent's. */
  subtitles?: { first_message: string; news: string; starter?: string; lines: Record<LineKey, string> }
}
type LineKey =
  | 'consent_no' | 'who' | 'who_consent' | 'who_news' | 'ask_stop' | 'later' | 'ask_message' | 'ask_call'
  | 'ask_time' | 'read_back' | 'read_back_voice' | 'sent' | 'bye' | 'urgent' | 'sample_reply'

/** POST /groups/{g}/elder/starters/{moment}: something to ask them about this photo. */
export type Starter = { id: string; text: string; lang: string; source: string }
