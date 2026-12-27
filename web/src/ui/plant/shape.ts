/**
 * From growth points to a plant: where every stem, leaf and flower is and how big (SPEC R11,
 * CONTRACTS 6). Age is counted in leaf pairs, and every size is a rising function of it, so
 * one good day extends all shoots at once and nothing ever gets smaller. No clock and no
 * random numbers: small differences come from a hash of the group's seed and the organ's id.
 */
export type Pot = { g: number; stem: number; leaf: number; branch: number; wood: number }

/** `tone` is how lit a leaf is, when its place on the plant does not say it. */
export type Leaf = { id: string; x: number; y: number; a: number; len: number; front: number; tone?: number }
/** `half` is how thick it is; without it the plant's wood says so. */
export type Stem = { x: number; y: number; ex: number; ey: number; order: number; half?: number }
export type Spike = { x: number; y: number; a: number; len: number; half: number; open: number }
/** A blossom until `ripe` is above 0, then an apple from small and green to big and red. */
export type Fruit = { id: string; x: number; y: number; ripe: number }
export type Shape = { stage: number; wood: number; leaves: Leaf[]; stems: Stem[]; spikes: Spike[]; fruits: Fruit[] }

const K = 0.0195
const STARTS = [0, 1, 90, 250, 500] // as in server/koodu/features/plant/rule.py
const JUMP = [0, 0, 1, 2.2, 3]
const MOST_PAIRS = 14

export const clamp = (n: number) => Math.max(0, Math.min(1, n))
export const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))

export const stageOf = (g: number) => STARTS.filter((start) => g >= start).length - 1

/** 0 to 1, always the same for the same organ of the same plant. */
export function hash(seed: number, id: string) {
  let h = seed ^ 0x811c9dc5
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/** How old the plant and its parts are, and how far its flowers or fruit have come. */
export function agesOf(pot: Pot) {
  const { g } = pot
  const stage = stageOf(g)
  const age = 1.2 + K * Math.min(g, 500) + 0.009 * Math.max(0, g - 500) + JUMP[stage]
  return {
    age,
    stemAge: age + 0.4 * K * pot.stem,
    branchAge: age + 0.6 * K * pot.branch + 0.3 * K * pot.wood,
    bloom: stage < 4 ? 0 : 0.16 + (0.84 * (g - 500)) / 300,
  }
}

// Pixels and radians: main stem, branches, side branches.
const PIECE = [4.3, 5.2, 3.7]
const SIZE = [1, 0.88, 0.74]
const PAIRS = [MOST_PAIRS, 8, 4]
const SPIKE = [23, 17, 9]
const SPIKE_HALF = [3.9, 3.5, 2.5]

export function shape(pot: Pot, seed: number, x: number, y: number): Shape {
  const { g } = pot
  const stage = stageOf(g)
  const out: Shape = { stage, wood: clamp((0.4 * g + 1.6 * pot.wood) / 420), leaves: [], stems: [], spikes: [], fruits: [] }
  if (stage === 0) return out
  const { age, stemAge, branchAge, bloom } = agesOf(pot)
  const longest = 7.6 + 2.6 * clamp((0.5 * g + 1.2 * pot.leaf) / 450)

  const shoot = (id: string, x: number, y: number, heading: number, age: number, order: number, front: number) => {
    let a = heading
    for (let i = 0; i < PAIRS[order] && age - i + 0.4 > 0; i++) {
      const node = `${id}.${i}`
      const r = hash(seed, node)
      const piece = PIECE[order] * ease((age - i) / 2.6) * (1 - i * 0.02)
      const ex = x + Math.sin(a) * piece
      const ey = y - Math.cos(a) * piece
      out.stems.push({ x, y, ex, ey, order })
      x = ex
      y = ey
      const len = longest * SIZE[order] * ease((age - i + 0.4) / 2.9)
      const wide = i % 2 === 0 // each pair is turned 90 degrees from the last
      for (const d of [-1, 1]) {
        const near = wide ? front * 0.5 + (r - 0.5) * 0.6 : d
        out.leaves.push({
          id: `${node}${d}`,
          x,
          y,
          a: a + d * (wide ? 1.25 - i * 0.02 : 0.55) + (hash(seed, node + d) - 0.5) * 0.5,
          len: wide ? len : len * 0.8,
          front: near + front * 0.4,
        })
        // every branch starts in a leaf axil
        const own = hash(seed, `${node}b${d}`)
        const side = order === 0 ? 0.56 * (branchAge - 0.9 * i - 2 - 0.5 * own) : 0.42 * (age - 1.2 * i - 2.2 - 0.5 * own)
        if (side > 0 && (order === 0 || (order === 1 && wide)))
          shoot(`${node}b${d}`, x, y, a + d * (wide ? 1.16 : 0.62) + (own - 0.5) * 0.24, side, order + 1, wide ? front * 0.6 + (own - 0.5) : d * 0.9)
      }
      a *= order === 0 ? 0.6 : 0.9 // up to the light
      if (order === 0) a += (r - 0.5) * 0.08
    }
    const r = hash(seed, `${id}s`)
    const delay = order === 0 ? 0 : order === 1 ? 0.04 + 0.4 * r : 0.34 + 0.24 * r
    const open = clamp((bloom - delay) / 0.42)
    // about one branch in two flowers, and few side branches, so the leaves still show
    const flowers = order === 0 || hash(seed, `${id}f`) < (order === 1 ? 0.52 : 0.09)
    if (open > 0 && flowers)
      out.spikes.push({ x, y, a: a * 0.8, len: SPIKE[order] * (0.35 + 0.65 * open) * Math.min(1, 0.5 + age / 8), half: SPIKE_HALF[order], open })
  }
  shoot('m', x, y, (hash(seed, 'lean') - 0.5) * 0.1, stemAge, 0, 0)
  return out
}

/** What a plant of this stage usually looks like, for a small picture that knows no more. */
export function typical(stage: number): Pot {
  const g = [0, 30, 170, 390, 760][stage]
  return { g, stem: g * 0.15, leaf: g * 0.2, branch: g * 0.15, wood: g * 0.1 }
}
