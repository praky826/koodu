/** GET /groups/{g}/wrapped: the older pages, still used by the home screen. */
export type Slide = {
  type: 'intro' | 'laughs' | 'loved' | 'person' | 'plant' | 'summary'
  photo_id?: string
  name?: string
  caption?: string
  title?: string
  from_stage?: number
  to_stage?: number
}
export type Wrapped = { week_start: string; pinned: boolean; slides: Slide[] }

/** GET /groups/{g}/wrap-story */
export type Part = 'branch' | 'leaf' | 'stem' | 'trunk'
export type StorySlide = {
  id: string
  type: 'laughs' | 'loved' | 'photo' | 'story' | 'quest' | 'game' | 'missed' | 'closest' | 'grew'
  line: string
  name?: string
  image?: string
  caption?: string
  title?: string
  memory_id?: string
  n?: number
  stage?: number
  bloomed?: boolean
  parts?: Part[]
  // closest: only the viewer gets this page
  person_id?: string
  also?: { id: string; name: string }[]
  by?: string
  quote?: string
  lang?: string
}
export type Story = {
  group_id: string
  name: string
  week_start: string
  from: string
  to: string
  so_far: boolean
  title: string
  source: string
  slides: StorySlide[]
}

/** GET /wraps */
export type Card = { week_start: string; title: string; source: string; image: string | null; count: number }
export type Wrap = {
  group_id: string
  name: string
  week_start: string | null
  ready: boolean
  title: string | null
  source: string | null
  image?: string | null
  so_far: Card | null
}
