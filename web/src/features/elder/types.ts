export type ElderCard = {
  name: string
  lang: string
  phone_masked?: string
  status: 'none' | 'asking' | 'on' | 'off'
  news_ready: boolean
  wants_call: boolean
  mode: 'fake' | 'web' | 'phone'
  /** When the call is made: 10 or 19 by choice, else 18. */
  hour: number
}

/** POST /groups/{g}/elder/play */
export type Play = {
  call_id: string
  mode: 'fake' | 'web'
  kind: 'consent' | 'news'
  lang: string
  sample_lang: string
  language_name?: string
  elder_name?: string
  first_message: string
  news: string
  lines: Record<'consent_no' | 'ask_message' | 'read_back' | 'sent' | 'bye' | 'sample_reply', string>
}
