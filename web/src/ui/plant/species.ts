/** The six plants a courtyard can grow, and where their pictures are (tools/plants). */
import bounds from './bounds.json'

export const SPECIES = ['tulsi', 'pothos', 'spider', 'prayer', 'peperomia', 'hibiscus'] as const
export type Species = (typeof SPECIES)[number]
export const BOTANICAL: Record<Species, string> = {
  tulsi: 'Ocimum tenuiflorum',
  pothos: 'Epipremnum aureum',
  spider: 'Chlorophytum comosum',
  prayer: 'Maranta leuconeura',
  peperomia: 'Peperomia obtusifolia',
  hibiscus: 'Hibiscus rosa-sinensis',
}
/** Change it together with ASSET_VERSION in server/koodu/species.py. */
const VERSION = 7

/** Fresh, dry after one date without everyone's task, and drier after more. */
export type Vitality = 'active' | 'quiet' | 'long'
/** A plant is a seed on day 1 and fully grown on day 30, with a picture for every day. */
export const GROWN = 30
export const DAYS = Array.from({ length: GROWN }, (_, n) => n + 1)
/** The day on which each stage begins: STAGE_DAYS in server/koodu/tulsi.py. */
const STAGE_DAYS = [1, 2, 7, 15, GROWN]
export const stageOf = (day: number) => STAGE_DAYS.filter((first) => day >= first).length - 1

export type Plant = { species: Species; day: number; vitality?: Vitality; blooming?: boolean; pots?: unknown[] }

export const known = (id: string | undefined): Species => (SPECIES.includes(id as Species) ? (id as Species) : 'tulsi')
export const picture = (species: Species, shot: string, small = false) =>
  `/plants/${species}/${small ? 'mini/' : ''}${shot}.webp?v=${VERSION}`

/** How far it stands above the soil, as a part of the picture. */
export const tallness = (species: Species, day: number) => 0.605 - bounds[species].top[day - 1]

/** What it looks like at rest: dry after a day without (a seed has no leaves), and a week
 *  together shows before full size too. */
export const shotOf = ({ day, blooming, vitality = 'active' }: Plant) => {
  const look = vitality !== 'active' && day > 1 ? `${vitality}-` : blooming && day >= 7 && day < GROWN ? 'bloom-' : ''
  return `${look}day-${String(day).padStart(2, '0')}`
}

/**
 * Where the 4:5 picture goes so that the plant, not the picture, fills the space from
 * `clear` down to `floor` (parts of the height). `wide` is the space's width by its height.
 * A young plant is shown only a little closer than a full one, so that it is seen to grow.
 */
export function place(species: Species, day: number, floor: number, clear: number, wide: number) {
  const { foot, top, half } = bounds[species]
  const fit = (n: number) => Math.min((floor - clear) / (foot[n - 1] - top[n - 1]), (wide * 0.47) / (half[n - 1] * 0.8))
  const k = Math.min(fit(day), fit(GROWN) * 1.25, 1.75)
  return { height: `${k * 100}%`, top: `${(floor - foot[day - 1] * k) * 100}%` }
}
