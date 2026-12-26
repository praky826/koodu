export type Moment = {
  photo_id: string
  name: string
  caption?: string
  title?: string
  laughs?: number
  hearts?: number
}
export type Slide = Partial<Moment> & {
  type: 'intro' | 'laughs' | 'loved' | 'person' | 'plant' | 'summary'
  from_stage?: number
  to_stage?: number
  rows?: Moment[]
}
export type Wrapped = { week_start: string; pinned: boolean; slides: Slide[] }
