/**
 * The friends' apple tree, grown by the same points and ages as the tulsi (`shape.ts`): a
 * trunk, branches that each carry a round clump of leaves, blossom from Full tree on, and
 * apples that ripen in the last stage. Again every size only rises, with no clock and no
 * random numbers.
 */
import { agesOf, clamp, ease, hash, stageOf, type Pot, type Shape } from './shape'

const FULL = 17 // the age at which a pot is about full
const JOINTS = 7 // pieces of trunk
const CLUMP = 58 // leaves in one clump

// Each branch: the age it starts at, where on the trunk, which way (0 is up), how long, how
// big its clump is, and how far to the front.
const BRANCHES = [
  [2.3, 0.97, 0, 3, 11, 0.2],
  [3, 0.72, -0.95, 20, 11.5, 0.5],
  [3.5, 0.78, 0.9, 20, 11.5, 0.35],
  [4.6, 0.86, -0.7, 14, 11, -0.4],
  [5.4, 0.88, 0.75, 14, 11, -0.5],
  [6.6, 0.58, -1.3, 23, 9.5, 0.1],
  [7.4, 0.6, 1.28, 23, 9.5, 0],
  [8.4, 0.7, 0.1, 5, 12, 0.9],
]

export function tree(pot: Pot, seed: number, x: number, y: number): Shape {
  const stage = stageOf(pot.g)
  const { age, stemAge, branchAge, bloom } = agesOf(pot)
  const wood = clamp((0.5 * pot.g + 1.6 * pot.wood) / 420)
  const out: Shape = { stage, wood, leaves: [], stems: [], spikes: [], fruits: [] }
  if (stage === 0) return out

  const tall = 4 + 56 * Math.min(1.12, stemAge / FULL) ** 0.85
  const bend = (hash(seed, 'lean') - 0.5) * 7
  /** The middle of the trunk, `f` of the way up. */
  const trunk = (f: number) => ({ x: x + (bend * Math.sin(f * 2.6) * tall) / 60, y: y - f * tall })
  const thick = 0.6 + 2.6 * wood
  for (let i = 0; i < JOINTS; i++) {
    const a = trunk(i / JOINTS)
    const b = trunk((i + 1) / JOINTS)
    out.stems.push({ x: a.x, y: a.y, ex: b.x, ey: b.y, order: 0, half: thick * (1 - (0.75 * i) / JOINTS) })
  }

  const longest = 4.6 + 1.6 * clamp((0.5 * pot.g + 1.2 * pot.leaf) / 450)
  // the first leaves are on the trunk itself, and later ones grow around them
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1
    const at = trunk(1 - 0.075 * i)
    const len = (longest + 1.4) * ease((age - 0.42 * i + 0.6) / 2.4)
    if (len > 0) out.leaves.push({ id: `t${i}`, ...at, a: side * (0.45 + 0.13 * i), len, front: 0, tone: 4 - 0.25 * i })
  }

  BRANCHES.forEach(([from, up, heading, reach, size, front], b) => {
    const grown = ease((branchAge - from) / 11)
    if (grown <= 0) return
    const own = hash(seed, `b${b}`) - 0.5
    const start = trunk(up)
    const a = heading + own * 0.3
    const tip = { x: start.x + Math.sin(a) * reach * grown, y: start.y - Math.cos(a) * reach * grown }
    out.stems.push({ ...start, ex: tip.x, ey: tip.y, order: 1, half: Math.max(0.5, thick * 0.42) })
    const r = size * (0.3 + 0.7 * grown) * (1 + own * 0.15)
    for (let i = 0; i < CLUMP; i++) {
      const id = `b${b}.${i}`
      const born = hash(seed, id) * 0.7
      const len = longest * ease((grown - born) / 0.3)
      if (len <= 0) continue
      const turn = hash(seed, `${id}a`) * Math.PI * 2
      const out01 = Math.sqrt(hash(seed, `${id}r`))
      const dx = Math.cos(turn) * out01
      const dy = Math.sin(turn) * out01 * 0.85
      out.leaves.push({
        id,
        x: tip.x + dx * r,
        y: tip.y + dy * r,
        a: Math.atan2(dx, 0.5 - dy) + (hash(seed, `${id}t`) - 0.5) * 1.4,
        len,
        front: front + (1 - out01) * 0.08 - dy * 0.05,
        // each clump is a ball lit from the top left
        tone: 2.7 - dx * 1.2 - dy * 1.9 + front * 0.5 + (hash(seed, `${id}c`) - 0.5) * 1.1,
      })
    }
    for (let i = 0; i < 4; i++) {
      const id = `f${b}.${i}`
      const late = hash(seed, id)
      if (branchAge < 7.6 + late * 7) continue // blossom from about Full tree on
      const turn = ((i + hash(seed, `${id}a`) * 0.7) / 4) * Math.PI * 2
      const ripe = clamp((bloom - late * 0.45) / 0.5)
      out.fruits.push({ id, x: tip.x + Math.cos(turn) * r * 0.68, y: tip.y + Math.sin(turn) * r * 0.6 + 1, ripe })
    }
  })
  return out
}
