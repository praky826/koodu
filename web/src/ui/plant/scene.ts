/**
 * The rooftop behind the plant on its own page: sun, clouds, hills, a wall and a floor.
 * It is painted wider and taller than the view box, so a wide or tall screen sees more of it.
 */
import { dice, hex, Pixels, type RGB } from './pixels'

const X = -240
const Y = -150
const W = 576
const H = 296
const WALL = 80 - Y
const FLOOR = 98 - Y

/** What to show of it: room for one pot, for two, or for a row. */
export const sceneBox = (pots: number) => ['-10 -8 116 132', '-62 -8 164 132', '-68 -8 232 132'][Math.min(pots, 3) - 1]

const WHITE = hex('#ffffff')
const SKY = ['#2f86dc', '#3b94e4', '#4fa5ea', '#6ab8f0', '#8accf5', '#aedff8'].map(hex)
const HILL = ['#8fd0bd', '#6bbba4', '#4aa58c', '#38907a'].map(hex)
const CLOUD = [hex('#d3ebfa'), hex('#ecf7fd'), WHITE]
const SUN = hex('#fff3b8')
const PLASTER = ['#fbe6c4', '#c98f6c', '#dca882', '#e3b48e'].map(hex)
const TILE = ['#f0cfa0', '#e8c08e', '#f7ddb4'].map(hex)

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/** Steps between colours in a checker of dots, the way old games did a gradient. */
const dither = (list: RGB[], at: number, x: number, y: number) => {
  const i = Math.floor(at + (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16)
  return list[Math.max(0, Math.min(list.length - 1, i))]
}

/** A flat-bottomed heap of puffs, each `[x, radius]` from the left end. */
function cloud(p: Pixels, left: number, foot: number, puffs: number[][]) {
  const reach = Math.max(...puffs.map(([x, r]) => x + r))
  for (let x = 0; x <= reach; x++) {
    const top = Math.max(...puffs.map(([cx, r]) => (Math.abs(x - cx) > r ? 0 : Math.sqrt(r * r - (x - cx) ** 2) * 1.15)))
    for (let y = 0; y < Math.round(top); y++) p.set(left + x, foot - y, CLOUD[y < 2 ? 0 : y < 4 ? 1 : 2])
  }
}

function paint() {
  const p = new Pixels(W, H)
  for (let y = 0; y < WALL; y++)
    for (let x = 0; x < W; x++) p.set(x, y, dither(SKY, (y / WALL) * 5.6 - 0.8, x, y))
  // the sun is off the top left corner; its beams fan down across the sky
  const sx = -14 - X
  const sy = -40 - Y
  for (let y = 0; y < WALL; y++)
    for (let x = 0; x < W; x++) {
      const dx = x - sx
      const dy = y - sy
      const far = Math.hypot(dx, dy)
      const a = Math.atan2(dx, dy)
      const beam = [[-0.5, 0.07], [-0.2, 0.09], [0.08, 0.1], [0.36, 0.07], [0.6, 0.1], [0.9, 0.05]].some(([m, w]) => Math.abs(a - m) < w)
      const glow = Math.max(0, 1 - far / 75)
      const fade = Math.max(0, 1 - far / 170) * (beam && dy > 0 ? 0.42 : 0)
      const mix = Math.round((glow * 0.8 + fade) * 12) / 12
      if (mix > 0) p.set(x, y, SUN, Math.min(0.9, mix))
    }
  for (const [x, y] of [[-88, -22], [60, 2], [150, -18], [-96, 24]])
    cloud(p, x - X, y - Y, [[5, 4], [13, 9], [20, 6], [28, 4]])
  for (const [x, y] of [[-8, 26], [86, -2], [178, 20], [-50, 4]]) cloud(p, x - X, y - Y, [[4, 3], [10, 6], [17, 4]])
  // the bank of cloud along the skyline, then two rows of hills
  const r = dice(4)
  for (let x = -20; x < W; x += 20 + r() * 12) cloud(p, Math.round(x), WALL - 8, [[7, 6 + r() * 5], [17, 9 + r() * 17], [25, 7 + r() * 13], [34, 6 + r() * 5]])
  const ridge = (x: number, s: number) => Math.sin(x / 17 + s) * 3 + Math.sin(x / 7.3 + s * 2) * 1.4 + Math.sin(x / 41 + s) * 2
  for (let x = 0; x < W; x++) {
    const back = Math.round(WALL - 13 - ridge(x, 1))
    const front = Math.round(WALL - 6 - ridge(x, 4) * 0.5)
    for (let y = back; y < WALL; y++)
      p.set(x, y, y >= front ? HILL[y === front ? 1 : (x * 3 + y * 5) % 11 === 0 ? 2 : 3] : HILL[y === back ? 0 : (x * 5 + y * 3) % 13 < 2 ? 0 : (y - back) < 4 ? 1 : 2])
  }
  for (let y = WALL; y < FLOOR; y++) p.row(0, W, y, PLASTER[y < WALL + 2 ? 0 : y === WALL + 2 ? 1 : y > FLOOR - 3 ? 2 : (y - WALL) % 9 === 0 ? 2 : 3])
  for (let y = FLOOR; y < H; y++)
    for (let x = 0; x < W; x++) {
      const slab = (x + (y - FLOOR) * 2) % 46
      p.set(x, y, y === FLOOR || (y - FLOOR) % 14 === 13 || slab < 1 ? TILE[1] : slab > 8 && slab < 20 ? TILE[2] : TILE[0])
    }
  return p.url()
}

let drawn = ''
export const sceneUrl = () => (drawn ||= `<image x="${X}" y="${Y}" width="${W}" height="${H}" href="${paint()}"/>`)
