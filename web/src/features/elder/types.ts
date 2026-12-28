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
  lines: Record<LineKey, string>
  /** The same words in the viewer's language, when it is not the grandparent's. */
  subtitles?: { first_message: string; news: string; lines: Record<LineKey, string> }
}
type LineKey =
  | 'consent_no' | 'who' | 'who_consent' | 'who_news' | 'ask_stop' | 'later' | 'ask_message' | 'ask_call'
  | 'ask_time' | 'read_back' | 'read_back_voice' | 'sent' | 'bye' | 'urgent' | 'sample_reply'
