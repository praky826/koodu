/** The prototype's `room` and `plants`: the wall and ledge, and the pots on it. */
import type { TulsiState } from '../../tulsi'
import Tulsi, { type Shape } from './tulsi.js'

type Today = Partial<TulsiState['today']>
export type PlantGroup = Pick<TulsiState, 'seed' | 'water' | 'pots'> & { today?: Today }
export type Scene = {
  x: number
  y: number
  size: number
  sh: Shape
  hp: number
  push?: number
  td?: Today
  drops?: number[]
  waves?: number[]
  amber?: boolean
  beam?: number
  pour?: number
  motes?: number
}

export const newest = (g: PlantGroup) => g.pots[g.pots.length - 1] ?? Tulsi.newPot()
export const even = (g: number) => ({ g, stem: g * 0.22, leaf: g * 0.24, branch: g * 0.24, wood: g * 0.08 })

/** A plain wall and a ledge. The light warms a little after a photo, and pales when the plant is dry. */
function room(q: CanvasRenderingContext2D, w: number, h: number, hz: number, hp: number, warm: number) {
  const d = 1 - hp
  const c = (a: number[], b: number[], e: number[]) =>
    `rgb(${a.map((n, i) => Tulsi.mix(Tulsi.mix(n, b[i], d), e[i], warm * 0.5) | 0)})`
  const gr = q.createLinearGradient(0, 0, w, hz)
  gr.addColorStop(0, c([233, 239, 230], [238, 233, 222], [252, 243, 218]))
  gr.addColorStop(1, c([215, 225, 211], [224, 216, 200], [236, 229, 203]))
  q.fillStyle = gr
  q.fillRect(0, 0, w, h)
  q.fillStyle = c([199, 212, 196], [208, 197, 178], [216, 212, 186])
  q.fillRect(0, hz, w, h - hz)
}

/** `y` and `z` are the soil line and size in screen pixels, `k` the canvas pixels per screen pixel. */
export function plants(
  q: CanvasRenderingContext2D,
  w: number,
  h: number,
  group: PlantGroup,
  y: number,
  z: number,
  k: number,
  e: Scene,
  t: number,
) {
  const hz = k * (y + 0.26 * z)
  room(q, w, h, hz, Tulsi.clamp(e.hp), e.td?.light ? 0.8 : 0)
  const b = { bare: true, plain: true, mood: 'calm', fire: 0, frame: 0, w, h, hz, t }
  if (group.pots.length > 1) {
    const sh = Tulsi.shape(group.pots[group.pots.length - 2])
    Tulsi.scene(q, { ...b, x: w * 0.3, y: k * (y - 4), size: k * z * 0.9, sh, ps: sh.ps, seed: group.seed, hp: e.hp, push: e.push || 0 })
  }
  Tulsi.scene(q, {
    ...b,
    seed: (group.seed || 3) + Math.max(0, group.pots.length - 1),
    wet: e.td?.wet ? 0.85 : 0,
    dew: e.td?.dew ? 1 : 0,
    warm: 0,
    ...e,
    ps: e.sh.ps,
  })
}
