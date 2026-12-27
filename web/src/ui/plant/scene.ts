/** The prototype's `room` and `plants`: the wall and ledge, and the pots on it. */
import type { TulsiState } from '../../tulsi'
import Tulsi, { type Shape } from './tulsi.js'

type Today = Partial<TulsiState['today']>
export type PlantGroup = Pick<TulsiState, 'seed' | 'water' | 'pots'> & { today?: Today; blooming?: boolean }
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

export type Mood = 'night' | 'dawn' | 'chai' | 'day'

/** What the plant looks like now. A group that came together this week sees flowers, on any
 *  plant old enough to have branches. */
export function look(g: PlantGroup): Shape {
  const pot = newest(g)
  const sh = Tulsi.shape(pot)
  return g.blooming && pot.g >= 90 ? { ...sh, bl: Math.max(sh.bl, 0.75) } : sh
}

/** The courtyard with the plant in it. `y` and `z` are the soil line and size in screen
 *  pixels, `k` the canvas pixels per screen pixel. It never droops or dries. */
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
  mood: Mood = 'night',
  small = false,
) {
  const hz = small ? h * 0.85 : k * (y + 0.17 * z)
  const b = { mood, fire: small ? 0 : 12, frame: small ? 0 : 1, w, h, hz, t }
  const two = group.pots.length > 1
  Tulsi.scene(q, {
    ...b,
    seed: (group.seed || 3) + Math.max(0, group.pots.length - 1),
    wet: e.td?.wet ? 0.85 : 0,
    dew: e.td?.dew ? 1 : 0,
    warm: e.td?.light ? 0.6 : 0,
    ...e,
    hp: 1,
    ps: e.sh.ps,
  })
  if (two) {
    // The earlier, full plant stands beside the new one.
    const sh = Tulsi.shape(group.pots[group.pots.length - 2])
    Tulsi.scene(q, { ...b, bare: true, plain: true, fire: 0, frame: 0, x: w * 0.27, y: k * (y - 4), size: k * z * 0.72, sh, ps: sh.ps, seed: group.seed, hp: 1, push: e.push || 0 })
  }
}
