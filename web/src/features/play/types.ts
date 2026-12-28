/** GET /games/{id}. `answer`, `story` and `right` are there only once you may know them. */
export type Play = {
  id: string
  group_id: string
  by: string
  mine: boolean
  state: 'open' | 'done'
  created_at: string
  lang: string
  clue_lang: string
  source: string
  clues: string[]
  clue_count: number
  solved: boolean
  tries: string[]
  answer?: string
  story?: string
  right?: { name: string; text: string }[]
  can_edit_clues?: boolean
}
