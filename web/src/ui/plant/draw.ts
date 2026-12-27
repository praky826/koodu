/**
 * The plants as pixel art, painted from code. A family's tulsi: terracotta pots, a bush that
 * fills out, and purple flower spikes that open from the bottom. Friends' apple tree: blue
 * pots, a round crown, blossom and red apples. `shape.ts` and `tree.ts` say what has grown;
 * this paints it. The newest pot stands in the middle and earlier ones keep blooming beside it.
 */
import type { Kind } from './kind'
import { hex, Pixels, type RGB } from './pixels'
import { sceneBox, sceneUrl } from './scene'
import { hash, shape, stageOf, typical, type Fruit, type Leaf, type Pot } from './shape'
import { tree } from './tree'

export type { Pot } from './shape'
export type Look = { light: boolean; dew: boolean; wet: boolean }
/** What just happened while someone was watching: 3 seconds, then only `Look` is left. */
export type Effect = 'sun' | 'water' | 'stir' | 'glow'
/** Why a family's tulsi slipped back last night: one a day, until someone looks after it. */
export type Trouble = 'thirst' | 'sun' | 'pests' | 'wind' | 'cold'
export type Growing = { seed: number; pots: Pot[]; today: Look; trouble?: Trouble | null }

const W = 96
const H = 116
const MID = 48
const GROUND = 111

// dark to light; the sun is at the top left
const GREEN = ['#0f4a44', '#14604a', '#1f7a48', '#35963f', '#5fb23c', '#96cc45', '#cbe262', '#eef29a'].map(hex)
const TERRACOTTA = ['#6e2a1c', '#94391f', '#b84a26', '#d2602f', '#e67f48', '#f6ab78'].map(hex)
const GLAZE = ['#16305c', '#1f4a86', '#2c66ab', '#3f85c9', '#62a6de', '#a5d3f2'].map(hex)
const BLOOM = ['#6f3596', '#9c47b0', '#c062c6', '#dc86d8', '#f3b6ea'].map(hex)
const APPLE = ['#6e1420', '#a31d26', '#d02f2c', '#ea5a3c', '#ffb59a'].map(hex)
const UNRIPE = ['#3f6a1f', '#5f8f2a', '#8fbf3c', '#b9d95a', '#e6f2a0'].map(hex)
const PETAL = ['#f29ab8', '#fbd0dd', '#ffffff', '#ffe27a'].map(hex)
const BARK = ['#3e2620', '#5f3b2a', '#84563a', '#a87650'].map(hex)
const SOIL = ['#43231a', '#5f3524', '#80492d'].map(hex)
const WET = ['#24130f', '#351c15', '#4a2a1f'].map(hex)
const DEW = ['#ffffff', '#a6e3f7'].map(hex)
const CREAM = hex('#ffe3c4')
// leaves that suffer, dark to light like GREEN
const DRY = ['#4a3018', '#6b4a20', '#8a6528', '#a98436', '#c4a24a', '#d8bd6a', '#e8d590', '#f3e8bd'].map(hex)
const SCORCHED = ['#6b2f14', '#8f4a1c', '#b5702a', '#d39a3e', '#e6bf5e', '#f2dc8c', '#f9eeb8', '#fffbe6'].map(hex)
const FROSTED = ['#1f3f5c', '#2f5a78', '#45788f', '#6497a6', '#8bb6bf', '#b4d5da', '#dcf0f3', '#ffffff'].map(hex)
const CRACKED = ['#8a5a3a', '#b07c52', '#cfa074'].map(hex)
const BUG = ['#2a1512', '#c23a22'].map(hex)
const FROST = hex('#eefaff')
const TWIG = hex('#7a4a35')
const SHADE = hex('#4a2a20')
const PUDDLE = hex('#7fb4cc')

const pick = (list: RGB[], i: number) => list[Math.max(0, Math.min(list.length - 1, Math.round(i)))]

/** Half-width and height of the pot, how many cream bands are painted on it, and its colours. */
function pot(p: Pixels, half: number, tall: number, bands: number, wet: boolean, clay: RGB[], trouble?: Trouble | null) {
  const soil = wet ? WET : trouble === 'thirst' ? CRACKED : SOIL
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
      p.set(x, y, pick(clay, tone))
    }
    if (t > 0.15 && t < 0.72) p.row(MID - r * 0.76, MID - r * 0.7, y, clay[5])
  }
  // zigzag, dots, zigzag
  for (let b = 0; b < bands; b++) {
    const y = top + lip + 6 + b * 5
    const r = (half - 2) * 0.86 - b
    for (let x = Math.round(MID - r); x <= MID + r; x++) {
      const c = x > MID + r * 0.6 ? clay[5] : CREAM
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
      p.set(x, top + y, pick(clay, tone))
    }
  p.row(MID - half + 3, MID + half - 3, top - 1, clay[1])
  p.row(MID - half + 4, MID + half - 4, top, soil[0])
  p.row(MID - half + 6, MID + half - 7, top - 1, soil[1])
  p.row(MID - half * 0.4, MID + half * 0.3, top - 2, soil[1])
  if (trouble === 'thirst') for (const x of [-0.45, -0.1, 0.3]) p.line(MID + half * x, top - 1, MID + half * x + 1, top + 1, SOIL[0])
  if (trouble === 'cold')
    for (let x = MID - half + 1; x < MID + half; x++) if ((x * 7) % 5 < 3) p.set(x, top + ((x * 3) % 7 === 0 ? 1 : 0), FROST)
  if (wet) {
    for (const [x, n] of [[-0.55, 5], [0.1, 3], [0.62, 7]]) p.line(MID + half * x, top + lip, MID + half * x, top + lip + n, clay[1])
    p.row(MID - half * 0.7, MID - half * 0.1, GROUND + 2, PUDDLE, 0.7)
    p.row(MID - half * 0.5, MID + half * 0.2, GROUND + 3, PUDDLE, 0.7)
  }
  return top - 2
}

/** One pointed leaf from its stalk at x, y. `a` is its heading in radians, 0 is up. */
function leaf(p: Pixels, x: number, y: number, a: number, len: number, half: number, tone: number, colours = GREEN) {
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
      p.set(px, py, pick(colours, c))
    }
}

type Ill = { colours: RGB[]; tone: number; a: number }
const WELL = { colours: GREEN, tone: 0, a: 0 }
/** How one leaf suffers. `high` is 0 at the soil and 1 at the top; `r` is the leaf's own chance. */
function suffer(trouble: Trouble | null | undefined, l: Leaf, high: number, r: number): Ill | null {
  if (trouble === 'thirst') return { colours: r < 0.62 ? DRY : GREEN, tone: r < 0.62 ? 0.4 : -0.6, a: (Math.sin(l.a) < 0 ? -1 : 1) * 0.75 } // hangs
  if (trouble === 'sun') return r < 0.25 + 0.7 * high ? { colours: SCORCHED, tone: 0.8, a: 0 } : WELL // the top burns first
  if (trouble === 'pests') return r < 0.16 ? null : r < 0.36 ? { colours: DRY, tone: 1, a: 0 } : WELL // some are eaten
  if (trouble === 'wind') return r < 0.34 ? null : { ...WELL, a: 0.7 } // torn off, or blown to the right
  if (trouble === 'cold') return r < 0.3 + 0.55 * high ? { colours: FROSTED, tone: 0.2, a: 0 } : { ...WELL, tone: -1 }
  return WELL
}

/** A flower spike: whorls wide at the foot, pointed at the tip, open from the bottom. */
function spike(p: Pixels, x: number, y: number, a: number, len: number, half: number, open: number) {
  const dx = Math.sin(a)
  const dy = -Math.cos(a)
  for (let i = 0; i <= len; i++) {
    const t = i / len
    const bud = t > 0.25 + open * 0.8
    const w = half * (1 - t) ** 0.7 * (bud ? 0.6 : 1)
    const cx = x + dx * i
    const cy = y + dy * i
    for (let j = Math.round(-w); j <= Math.round(w); j++) {
      const s = w ? j / w : 0
      const gap = (i + Math.abs(j) * 2) % 4
      let c = 2.6 - s * 1.1 + t * 0.8
      if (gap === 0) c -= 1.8
      if (gap === 2) c += 0.9
      p.set(cx + j, cy, bud ? pick(GREEN, c + 2) : pick(BLOOM, c))
    }
  }
  p.set(x + dx * (len + 1), y + dy * (len + 1), open < 1 ? GREEN[4] : BLOOM[1])
}

/** A blossom, or an apple from small and green to big and red. */
function fruit(p: Pixels, { x, y, ripe }: Pick<Fruit, 'x' | 'y' | 'ripe'>) {
  x = Math.round(x)
  y = Math.round(y)
  if (ripe <= 0) {
    for (const [dx, dy, c] of [[0, -1, 2], [-1, 0, 2], [1, 0, 1], [0, 1, 0], [0, 0, 3]]) p.set(x + dx, y + dy, PETAL[c])
    return
  }
  const r = 1 + 2 * ripe
  const skin = ripe < 0.5 ? UNRIPE : APPLE
  for (let dy = -Math.ceil(r); dy <= r; dy++)
    for (let dx = -Math.ceil(r); dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + 0.6) continue
      const light = (-dx - dy) / r
      p.set(x + dx, y + dy, pick(skin, 1.9 + light * 1.1))
    }
  if (r > 2) p.set(x - 1, y - 1, skin[4])
  p.set(x, y - Math.ceil(r), BARK[0])
}

/** A trunk or a branch, lit from the left. */
function limb(p: Pixels, x: number, y: number, ex: number, ey: number, half: number) {
  for (let n = -Math.floor(half); n <= Math.ceil(half - 0.5); n++)
    p.line(x + n, y, ex + n, ey, pick(BARK, half < 1 ? 1 : 1.6 - (n / half) * 1.5))
}

const POTS = [[14, 20, 0], [15, 21, 0], [17, 25, 1], [19, 28, 3], [19, 28, 3]]

/** `before` is this pot when the viewer last looked: what is new since then is bright. */
function paint(kind: Kind, now: Pot, before: Pot | undefined, seed: number, today: Look, trouble?: Trouble | null) {
  const grow = kind === 'apple' ? tree : shape
  const p = new Pixels(W, H)
  const stage = stageOf(now.g)
  const [half, tall, bands] = POTS[stage]
  const soil = pot(p, half, tall, bands, today.wet, kind === 'apple' ? GLAZE : TERRACOTTA, trouble)
  if (stage === 0) {
    p.row(MID - 4, MID + 4, soil, SOIL[2])
    p.row(MID - 2, MID + 2, soil - 1, SOIL[2])
    p.row(MID - 1, MID + 1, soil - 2, hex('#c98d5a'))
    return p
  }
  const plant = grow(now, seed, MID, soil)
  const had = new Map(before ? grow(before, seed, MID, soil).leaves.map((l) => [l.id, l.len]) : [])
  const fresh = (l: Leaf) => l.len > 2.2 && (had.get(l.id) ?? 0) < 1.6
  const top = Math.min(...plant.leaves.map((l) => l.y - l.len / 2))
  const middle = (soil + top) / 2
  // wind leans the whole plant over, more the higher it is
  const blown = (x: number, y: number) => (trouble === 'wind' ? x + 11 * (Math.max(0, soil - y) / 60) ** 1.4 : x)
  const paintLeaf = (l: Leaf) => {
    const ill = suffer(trouble, l, (soil - l.y) / Math.max(8, soil - top), hash(seed, `${l.id}ill`))
    if (!ill) return
    const up = (middle - l.y) / Math.max(8, soil - middle)
    const sun = 3 - ((l.x - MID) / 26) * 1.2 + up * 1.4 + l.front * 0.9 + (hash(seed, l.id) - 0.5) * 2 + (stage < 3 ? 1.6 - stage * 0.5 : 0)
    leaf(p, blown(l.x, l.y), l.y, l.a + ill.a, l.len, l.len * (l.tone === undefined ? 0.31 : 0.4), (fresh(l) ? 6 : (l.tone ?? sun)) + ill.tone, ill.colours)
  }
  const grown = plant.leaves.filter((l) => l.len > 1.2)
  const order = (a: Leaf, b: Leaf) => a.front - b.front || a.y - b.y
  const back = grown.filter((l) => l.front < 0 && !fresh(l)).sort(order)
  const front = grown.filter((l) => l.front >= 0 || fresh(l)).sort((a, b) => Number(fresh(a)) - Number(fresh(b)) || order(a, b))
  back.forEach(paintLeaf)
  for (const s of plant.stems) {
    if (s.half !== undefined) {
      limb(p, s.x, s.y, s.ex, s.ey, s.half)
      continue
    }
    const bark = plant.wood > [0.12, 0.3, 0.7][s.order]
    p.line(blown(s.x, s.y), s.y, blown(s.ex, s.ey), s.ey, bark ? TWIG : GREEN[3])
    if (s.order > 0) continue
    for (let n = 1; n <= Math.round(plant.wood * 2.4); n++) p.line(blown(s.x, s.y) + n, s.y, blown(s.ex, s.ey) + n, s.ey, SHADE)
  }
  front.forEach(paintLeaf)
  for (const s of plant.spikes) spike(p, blown(s.x, s.y), s.y, s.a, s.len, s.half, s.open)
  for (const f of plant.fruits) fruit(p, f)
  if (kind === 'apple') {
    // two have fallen once some are ripe
    if (plant.fruits.some((f) => f.ripe > 0.9)) for (const [x, y] of [[24, 111], [75, 113]]) fruit(p, { x, y, ripe: 0.8 })
  } else if (stage === 4) for (const [x, y] of [[20, 113], [27, 110], [31, 114], [70, 114], [77, 112], [72, 110]]) p.row(x, x + 1, y, BLOOM[3])
  if (trouble === 'pests') {
    // little red beetles, on leaves that are there
    const homes = grown.filter((l) => l.len > 3).sort((a, b) => hash(seed, `${a.id}bug`) - hash(seed, `${b.id}bug`))
    for (const l of homes.slice(0, stage < 2 ? 1 : 7)) {
      p.row(l.x - 1, l.x + 1, l.y - 1, BUG[1])
      p.row(l.x - 1, l.x + 1, l.y, BUG[1])
      p.set(l.x, l.y - 1, BUG[0])
      p.set(l.x + 2, l.y, BUG[0])
    }
  }
  if (trouble === 'cold') for (const l of grown) if (hash(seed, `${l.id}frost`) < 0.3) p.set(l.x + Math.sin(l.a) * l.len, l.y - Math.cos(l.a) * l.len, FROST)
  if (trouble) {
    // what has withered and dropped lies around the pot; wind carries more of it, to the right
    const colours = trouble === 'cold' ? FROSTED : trouble === 'wind' ? GREEN : trouble === 'sun' ? SCORCHED : DRY
    const places = trouble === 'wind' ? [[72, 113], [79, 110], [86, 113], [91, 109], [68, 109], [82, 115]] : [[22, 113], [29, 110], [70, 113], [77, 110], [35, 115]]
    for (const [n, [x, y]] of places.slice(0, stage < 2 ? 2 : 6).entries()) leaf(p, x, y, n % 2 ? 1.9 : -1.3, 5, 1.6, 3.5, colours)
  }
  if (today.dew)
    for (const l of grown) {
      if (hash(seed, `${l.id}dew`) > 14 / grown.length) continue
      const x = l.x + Math.sin(l.a) * l.len * 0.8
      const y = l.y - Math.cos(l.a) * l.len * 0.8
      p.set(x, y, DEW[0])
      p.set(x + 1, y, DEW[1])
      p.set(x, y + 1, DEW[1])
      p.set(x + 1, y + 1, DEW[1])
    }
  return p
}

const image = (y: number, h: number, url: string, cls = '') =>
  `<image class="${cls}" y="${y}" width="${W}" height="${h}" href="${url}"/>`

/** The bush sways in slices, a whole pixel at a time. Each slice hides the seam below it.
 * `touch.ts` bends the whole `.bush` from where it leaves the pot. */
function slices(p: Pixels, stage: number) {
  const cuts = [0, 34, 54, 72]
  const potTop = [89, 88, 84, 81, 81][stage]
  let html = ''
  for (let i = cuts.length - 1; i >= 0; i--) {
    const end = (cuts[i + 1] ?? potTop) + 1
    html += image(cuts[i], end - cuts[i], p.url(cuts[i], end), `sway sway-${i}`)
  }
  const pot = image(potTop, H - potTop, p.url(potTop))
  return `<g class="grow">${pot}<g class="bush" data-foot="${potTop}" style="transform-origin:${MID}px ${potTop}px">${html}</g></g>`
}

const drawn = new Map<string, string>()
const once = (key: string, make: () => string) => {
  let html = drawn.get(key)
  if (!html) {
    if (drawn.size > 40) drawn.clear() // each is a few small pictures
    drawn.set(key, (html = make()))
  }
  return html
}

const seeds = Array.from({ length: 16 }, (_, i) => [hash(3, `x${i}`), hash(5, `y${i}`), hash(9, `t${i}`)])
const specks = (cls: string, colours: string[], spread: number, height: number) =>
  `<g class="${cls}">${seeds
    .map(([x, y, t], i) => `<rect x="${Math.round(MID - spread + x * spread * 2)}" y="${Math.round(82 - y * height)}" width="2" height="2" fill="${colours[i % colours.length]}" style="animation-delay:${(t * 1.1).toFixed(2)}s"/>`)
    .join('')}</g>`

const EFFECTS: Record<Effect, () => string> = {
  sun: () => '<g class="fx-sun"><path d="M-60 -160H-20L40 130H0Z" fill="#fff3b8"/></g>',
  water: () =>
    '<g class="fx-water"><path d="M70 36h9v2h3v2h2v8h-2v2h-3v2h-9v-2h-3v-2h-2v-8h2v-2h3Z" fill="#c98a3a"/><path d="M70 38h7v2h-3v2h-4v3h-3v-5h3Z" fill="#f6cf7c"/><path d="M79 38h3v2h2v8h-2v2h-3v-2h2v-8h-2Z" fill="#8f5a22"/><path d="M71 32h8v2h2v2h-2v-2h-8v2h-2v-2h2Z" fill="#8f5a22"/><path d="M61 42h4v3h-2v2h-3v2h-3v2h-4v-3h3v-2h3v-2h2Z" fill="#c98a3a"/></g>' +
    specks('fx-drops', ['#7cc7ee', '#c4ecfb', '#4fa5ea'], 8, 26),
  stir: () => specks('motes', ['#fff3b8', '#eef29a', '#ffffff'], 34, 50),
  glow: () => specks('fx-glow', ['#ffb347', '#ffd98a', '#ff9a3c'], 5, 34),
}

/** Around the plant while a trouble lasts. It sits still for people who want less motion. */
const WEATHER: Partial<Record<Trouble, () => string>> = {
  sun: () => '<rect class="heat" x="-400" y="-300" width="900" height="600" fill="#ff9a3c" opacity=".2"/>',
  cold: () => `<rect class="chill" x="-400" y="-300" width="900" height="600" fill="#3a5f9a" opacity=".32"/>${specks('flakes', ['#ffffff', '#d8efff'], 44, 80)}`,
  wind: () => `<g class="gusts">${[[-30, 14, 34], [20, 30, 44], [-12, 52, 30], [52, 66, 36]].map(([x, y, w], i) => `<path d="M${x} ${y}h${w}v2h-${w}zM${x + w} ${y - 2}h6v2h-6z" fill="#ffffff" opacity=".75" style="animation-delay:${i * 0.5}s"/>`).join('')}</g>`,
}

// Where earlier pots stand: the one before the newest at its left, then in turns.
const PLACES = [[0, 0], [-62, -3], [62, -3], [-122, -1], [122, -1]]
const CROP = ['23 63 50 52', '23 63 50 52', '16 44 64 71', `0 0 ${W} ${H}`, `0 0 ${W} ${H}`]

/** The rooftop with every pot. `seen` is the pots when the viewer last looked. */
export function drawCourtyard(kind: Kind, { seed, pots, today, trouble }: Growing, seen: Pot[], effect: Effect | null) {
  let html = sceneUrl()
  if (today.light) html += '<rect class="warm" x="-400" y="-300" width="900" height="600" fill="#ffc65c" opacity=".17"/>'
  if (trouble) html += WEATHER[trouble]?.() ?? ''
  const shown = PLACES.slice(0, pots.length)
  for (let n = shown.length - 1; n >= 0; n--) {
    const i = pots.length - 1 - n
    const look = { ...today, wet: today.wet && n === 0 }
    const key = JSON.stringify([kind, seed, i, pots[i], seen[i], look, n === 0 && trouble])
    html += `<g transform="translate(${shown[n].join(' ')})">${once(key, () => slices(paint(kind, pots[i], seen[i], seed + i, look, n === 0 ? trouble : null), stageOf(pots[i].g)))}</g>`
  }
  if (effect) html += EFFECTS[effect]()
  return { box: sceneBox(shown.length), html }
}

/** One plant alone, as it usually looks at this stage. */
export function drawStage(kind: Kind, stage: number, thumb: boolean) {
  const none = { light: false, dew: false, wet: false }
  const html = once(`${kind} ${stage} ${thumb}`, () => {
    const p = paint(kind, typical(stage), typical(stage), 11, none)
    return thumb ? image(0, H, p.url()) : slices(p, stage)
  })
  return { box: CROP[stage], html }
}
