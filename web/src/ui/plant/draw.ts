/**
 * The tulsi as pixel art, painted from code: a terracotta pot that gets bigger, a bush that
 * fills out, and purple flower spikes at the end. It takes the stage (0 to 4) and the
 * progress towards the next one (0 to 1), nothing else about how the plant grows.
 */
import { dice, hex, Pixels, type RGB } from './pixels'
import { SCENE, sceneUrl } from './scene'

const W = 96
const H = 116
const MID = 48
const GROUND = 111

// dark to light; the sun is at the top left
const GREEN = ['#0f4a44', '#14604a', '#1f7a48', '#35963f', '#5fb23c', '#96cc45', '#cbe262', '#eef29a'].map(hex)
const CLAY = ['#6e2a1c', '#94391f', '#b84a26', '#d2602f', '#e67f48', '#f6ab78'].map(hex)
const BLOOM = ['#6f3596', '#9c47b0', '#c062c6', '#dc86d8', '#f3b6ea'].map(hex)
const SOIL = [hex('#43231a'), hex('#5f3524'), hex('#80492d')]
const CREAM = hex('#ffe3c4')
const TWIG = hex('#7a4a35')
const SHADE = hex('#4a2a20')

const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const pick = (list: RGB[], i: number) => list[Math.max(0, Math.min(list.length - 1, Math.round(i)))]

/** Half-width and height of the pot, and how many cream bands are painted on it. */
function pot(p: Pixels, half: number, tall: number, bands: number) {
  const top = GROUND - tall
  const lip = tall > 24 ? 6 : 5
  for (let i = 0; i < 4; i++) p.row(MID - half * 0.6, MID + half * 1.25 - i * 2, GROUND - 1 + i, SHADE, 0.28)
  for (let y = top + lip; y <= GROUND; y++) {
    const t = (y - top - lip) / (tall - lip)
    const r = (half - 2) * (1 - 0.24 * t ** 1.3) - (y === GROUND ? 1 : 0)
    for (let x = Math.round(MID - r); x <= Math.round(MID + r); x++) {
      const s = (x - MID) / r
      let tone = s < -0.86 ? 2 : s < -0.62 ? 4 : s < 0.3 ? 3 : s < 0.72 ? 2 : 1
      if (y < top + lip + 2) tone -= 1.5
      if (y > GROUND - 2 || Math.abs(x - MID) > r - 0.8) tone = 0
      p.set(x, y, pick(CLAY, tone))
    }
    if (t > 0.15 && t < 0.72) p.row(MID - r * 0.76, MID - r * 0.7, y, CLAY[5])
  }
  // zigzag, dots, zigzag
  for (let b = 0; b < bands; b++) {
    const y = top + lip + 6 + b * 5
    const r = (half - 2) * 0.86 - b
    for (let x = Math.round(MID - r); x <= MID + r; x++) {
      const c = x > MID + r * 0.6 ? CLAY[5] : CREAM
      if (b === 1) { if ((x + 200) % 3 === 0) p.set(x, y, c) }
      else p.set(x, y + ((x + 200) % 4 === 1 ? 1 : (x + 200) % 4 === 3 ? -1 : 0), c)
    }
  }
  // the rim, with the soil seen just over its edge
  for (let y = 0; y < lip; y++)
    for (let x = MID - half; x <= MID + half; x++) {
      const edge = x === MID - half || x === MID + half
      if (edge && (y === 0 || y === lip - 1)) continue
      const s = (x - MID) / half
      let tone = s < -0.55 ? 4 : s < 0.35 ? 3 : 2
      if (y === 0) tone = 4
      if (y === lip - 1 || edge) tone = 0
      p.set(x, top + y, pick(CLAY, tone))
    }
  p.row(MID - half + 3, MID + half - 3, top - 1, CLAY[1])
  p.row(MID - half + 4, MID + half - 4, top, SOIL[0])
  p.row(MID - half + 6, MID + half - 7, top - 1, SOIL[1])
  p.row(MID - half * 0.4, MID + half * 0.3, top - 2, SOIL[1])
  return top - 2
}

/** One pointed leaf from its stalk at x, y. `a` is its heading in radians, 0 is up. */
function leaf(p: Pixels, x: number, y: number, a: number, len: number, half: number, tone: number) {
  const dx = Math.sin(a)
  const dy = -Math.cos(a)
  const lit = dy - dx > 0 ? 1 : -1 // which side of the vein faces the sun
  for (let py = Math.floor(y - len - 1); py <= y + len + 1; py++)
    for (let px = Math.floor(x - len - 1); px <= x + len + 1; px++) {
      const t = ((px - x) * dx + (py - y) * dy) / len
      if (t < 0 || t > 1) continue
      const s = ((px - x) * -dy + (py - y) * dx) * lit
      const w = half * Math.sin(Math.PI * t ** 0.75) + 0.35
      if (Math.abs(s) > w) continue
      let c = tone + (s < -0.4 ? -0.6 : s > 0.4 ? 1 : 0.4)
      if (s < -w + 0.9 || t < 0.12) c = tone - 1.6
      if (t > 0.8) c += 0.5
      p.set(px, py, pick(GREEN, c))
    }
}

/** A flower spike: florets in rows, wide at the foot and pointed at the tip. */
function spike(p: Pixels, x: number, y: number, a: number, len: number, half: number) {
  const dx = Math.sin(a)
  const dy = -Math.cos(a)
  for (let i = 0; i <= len; i++) {
    const t = i / len
    const w = half * (1 - t) ** 0.7
    const cx = x + dx * i
    const cy = y + dy * i
    for (let j = Math.round(-w); j <= Math.round(w); j++) {
      const s = w ? j / w : 0
      const gap = (i + Math.abs(j) * 2) % 4
      let c = 2.6 - s * 1.1 + t * 0.8
      if (gap === 0) c -= 1.8
      if (gap === 2) c += 0.9
      p.set(cx + j, cy, pick(BLOOM, c))
    }
  }
  p.set(x + dx * (len + 1), y + dy * (len + 1), BLOOM[1])
}

// Where each leaf of the bush goes. A younger bush has the first of the same leaves.
const LEAVES = (() => {
  const r = dice(11)
  return Array.from({ length: 270 }, (_, i) => {
    const turn = i * 2.39996 + r() * 0.5
    const far = Math.sqrt((i % 19) / 19 + r() * 0.05)
    return { x: Math.cos(turn) * far, y: Math.sin(turn) * far, tilt: r() - 0.5, size: r(), tone: r() - 0.5, back: i % 3 === 0 }
  })
})()

/** `young` (1 to 0) shows more bare stem and paler leaves. */
function bush(p: Pixels, soil: number, tall: number, half: number, count: number, size: number, young = 0) {
  const foot = soil + size * 0.3 - 1 - young * 4
  const place = (x: number, y: number) => {
    const up = (1 - y) / 2 // 0 at the foot, 1 at the crown
    const wide = up < 0.42 ? 0.7 + 0.72 * up : 1 - 0.6 * ((up - 0.42) / 0.58) ** 1.4
    return [MID + x * half * wide, foot - size * 0.4 - up * (tall - size)] as const
  }
  p.line(MID, soil, MID, foot - tall * 0.5, TWIG)
  p.line(MID + 1, soil, MID + 1, foot - tall * 0.3, SHADE)
  for (const [x, y] of [[-1.05, -0.15], [1.02, -0.3], [-0.6, -0.65], [0.6, -0.75], [0.85, 0.3], [-0.85, 0.4]]) {
    const [ex, ey] = place(x, y)
    p.line(MID, foot - tall * 0.12, ex, ey, TWIG)
  }
  const leaves = LEAVES.slice(0, count).map((l, i) => {
    const fresh = i >= count - 7 // the newest leaves are pale and in front, so a day's growth shows
    const out = i % 23 === 7 ? 1.18 : 1 // a few shoots stick out, so the outline is not a ball
    return { ...l, fresh, back: l.back && !fresh, at: place(l.x * out, l.y * out) }
  })
  leaves.sort((a, b) => Number(b.back) - Number(a.back) || Number(a.fresh) - Number(b.fresh) || a.at[1] + a.tilt * 14 - b.at[1] - b.tilt * 14)
  for (const l of leaves) {
    const [x, y] = l.at
    const a = Math.atan2(l.x, -l.y + 0.75) * 1.05 + l.tilt * 1.5
    const len = size * (0.8 + l.size * 0.45)
    const sun = 2.9 - l.x * 1.3 - l.y * 1.6 + l.tone * 2 + young * 1.2
    leaf(p, x - Math.sin(a) * len * 0.4, y + Math.cos(a) * len * 0.4, a, len, len * 0.3, l.fresh ? 5.6 : l.back ? sun - 2 : sun)
  }
  return place
}

function sprout(p: Pixels, soil: number, tall: number, pairs: number, size: number) {
  p.line(MID, soil, MID, soil - tall, GREEN[3])
  p.line(MID + 1, soil, MID + 1, soil - tall * 0.6, GREEN[2])
  for (let i = 0; i < pairs; i++) {
    const up = pairs === 1 ? 1 : 0.4 + (0.6 * i) / (pairs - 1)
    const len = size * (1.1 - 0.3 * up)
    for (const d of [-1, 1])
      leaf(p, MID + (d > 0 ? 1 : 0), soil - tall * up + (d > 0 ? 1 : 0), d * lerp(1.45, 0.85, up), len, len * 0.33, d < 0 ? 5.4 : 4.4)
  }
  if (pairs > 1) leaf(p, MID, soil - tall + 1, 0.1, size * 0.7, size * 0.24, 6)
}

// x, y in the bush (-1 to 1), heading, length, half-width
const SPIKES = [
  [0.7, 0.55, 0.8, 9, 2.6], [-0.72, 0.5, -0.8, 9, 2.6], [0.3, 0.5, 0.3, 6, 2.2], [-0.25, 0.42, -0.2, 7, 2.2],
  [0.92, 0.1, 0.6, 14, 3.4], [-0.93, 0.02, -0.55, 14, 3.4], [0.45, 0.05, 0.3, 9, 2.8], [-0.5, 0, -0.3, 10, 2.8],
  [0.05, -0.05, 0.1, 9, 2.8], [0.82, -0.4, 0.42, 19, 3.9], [-0.86, -0.42, -0.38, 19, 3.9], [0.4, -0.4, 0.2, 12, 3.2],
  [-0.4, -0.45, -0.2, 13, 3.2], [0.66, -0.8, 0.3, 22, 4.1], [-0.72, -0.78, -0.28, 23, 4.1], [0.2, -0.82, 0.12, 20, 4],
  [-0.26, -0.84, -0.08, 24, 4.2],
]

function paint(stage: number, progress: number) {
  // A big plant is well on its way to the next stage when it enters one, so it spends its
  // growing on the progress that is left. Otherwise each day would be too little to see.
  const k = stage < 2 ? progress : Math.max(0, (progress - 0.35) / 0.65)
  const p = new Pixels(W, H)
  if (stage === 0) {
    const soil = pot(p, 14, 20, 0)
    p.row(MID - 4, MID + 4, soil, SOIL[2])
    p.row(MID - 2, MID + 2, soil - 1, SOIL[2])
    if (k > 0) sprout(p, soil - 1, 2 + k * 4, 1, 3 + k * 3)
    else p.row(MID - 1, MID + 1, soil - 2, hex('#c98d5a'))
  } else if (stage === 1) {
    sprout(p, pot(p, 15, 21, 0), 9 + k * 7, k < 0.5 ? 2 : 3, 8 + k * 2)
  } else if (stage === 2) {
    bush(p, pot(p, 17, 25, 1), 25 + k * 21, 14 + k * 8, Math.round(26 + k * 74), 7 + k, 1 - k)
  } else {
    const grown = stage === 4 ? 1 : k
    const place = bush(p, pot(p, 19, 28, 3), 44 + grown * 19, 22 + grown * 10, Math.round(80 + grown * 190), 8.3)
    if (stage === 3) {
      // buds come one after another, the promise of the next stage
      for (const [x, y, a] of SPIKES.slice(SPIKES.length - Math.round(k * 9))) spike(p, ...place(x, y), a, 5, 1.8)
    } else {
      for (const [x, y, a, len, half] of SPIKES) spike(p, ...place(x, y), a, len, half)
      for (const [x, y] of [[20, 113], [27, 110], [31, 114], [70, 114], [77, 112], [72, 110]]) p.row(x, x + 1, y, BLOOM[3])
    }
  }
  return p
}

const BOX = { full: `0 0 ${W} ${H}`, mid: '14 32 68 82', small: '23 63 50 52' }
const image = (y: number, h: number, url: string, cls = '') =>
  `<image class="${cls}" y="${y}" width="${W}" height="${h}" href="${url}"/>`

const MOTES = (() => {
  const r = dice(7)
  const one = (_: unknown, i: number) =>
    `<rect x="${Math.round(14 + r() * 68)}" y="${Math.round(44 + r() * 50)}" width="2" height="2" fill="${['#fff3b8', '#eef29a', '#ffffff'][i % 3]}" style="animation-delay:${(r() * 0.9).toFixed(2)}s"/>`
  return `<g class="motes">${Array.from({ length: 16 }, one).join('')}</g>`
})()

const drawn = new Map<string, string>()

/** The SVG's view box and its inside. Without the scene it is cropped closer while the plant is small. */
export function drawPlant(stage: number, progress: number, { thumb = false, scene = false, grew = false } = {}) {
  const k = stage === 4 ? 1 : Math.max(0, Math.min(1, progress))
  const key = `${stage} ${k} ${thumb}`
  let html = drawn.get(key)
  if (!html) {
    const p = paint(stage, k)
    if (thumb) html = image(0, H, p.url())
    else {
      // The bush sways in slices, a whole pixel at a time. Each slice hides the seam below it.
      const cuts = [0, 34, 54, 72]
      const potTop = [89, 88, 84, 81, 81][stage]
      html = image(potTop, H - potTop, p.url(potTop))
      for (let i = cuts.length - 1; i >= 0; i--) {
        const end = (cuts[i + 1] ?? potTop) + 1
        html += image(cuts[i], end - cuts[i], p.url(cuts[i], end), `sway sway-${i}`)
      }
      html = `<g class="grow">${html}</g>`
    }
    drawn.set(key, html)
  }
  if (grew) html += MOTES
  if (scene) return { box: SCENE.box, html: sceneUrl() + html }
  return { box: stage < 2 ? BOX.small : stage === 2 ? BOX.mid : BOX.full, html }
}
