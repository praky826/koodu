export type ElderCard = {
  name: string
  lang: string
  phone_masked?: string
  status: 'none' | 'asking' | 'on' | 'off'
  news_ready: boolean
  wants_call: boolean
  /** What they said about when to phone them, in their own words. */
  call_time?: { text: string; lang: string }
  mode: 'fake' | 'models' | 'web' | 'phone'
  /** The button rings their real phone, news or not; otherwise it plays the call here. */
  rings?: true
  /** Only in the answer to adding them: ring them now, to ask for their yes. */
  ask_now?: true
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
  lines: Record<'consent_no' | 'ask_message' | 'ask_call' | 'ask_time' | 'read_back' | 'sent' | 'bye' | 'urgent' | 'sample_reply', string>
  /** In a demo: the same lines in the visitor's own language, when it is another one. */
  subtitles?: { lang: string } & Pick<Play, 'first_message' | 'news' | 'lines'>
}

/** The other answer: their real phone is ringing, and nothing opens here. */
export type Ringing = { mode: 'phone' }

/** GET /groups/{g}/elder/ring: what became of the call this person has just placed. */
export type RingState = 'calling' | 'received' | 'voicemail' | 'no_answer' | 'busy' | 'failed' | 'unknown'
