/** GET /groups/{g}/wrapped. The screen draws its own pages from these. */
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
