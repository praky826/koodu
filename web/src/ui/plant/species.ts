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
const VERSION = 1

export type Vitality = 'active' | 'quiet' | 'sleeping' | 'long'
export type Plant = { species: Species; stage: number; vitality?: Vitality; blooming?: boolean; pots?: unknown[] }

export const known = (id: string | undefined): Species => (SPECIES.includes(id as Species) ? (id as Species) : 'tulsi')
export const picture = (species: Species, shot: string, small = false) =>
  `/plants/${species}/${small ? 'mini/' : ''}${shot}.webp?v=${VERSION}`

/** What it looks like at rest: some leaves dry after a quiet time (a seed has none), and a
 *  week together shows before full size too. The size and the stage are always the same. */
export const shotOf = ({ stage, blooming, vitality = 'active' }: Plant) =>
  vitality !== 'active' && stage > 0 ? `dry-${stage}/${vitality}` : blooming && (stage === 2 || stage === 3) ? `bloom-${stage}` : `stage-${stage}`

/**
 * Where the 4:5 picture goes so that the plant, not the picture, fills the space from
 * `clear` down to `floor` (parts of the height). `wide` is the space's width by its height.
 */
export function place(species: Species, stage: number, floor: number, clear: number, wide: number) {
  const { foot, top, half } = bounds[species]
  const tall = (floor - clear) / (foot - top[stage])
  const broad = (wide * 0.47) / (half[stage] * 0.8)
  const k = Math.min(tall, broad, 1.75)
  return { height: `${k * 100}%`, top: `${(floor - foot * k) * 100}%` }
}
