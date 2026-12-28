/**
 * The weather of Rain.tsx: a cloud with a body to it, drops near and far, the splash where they
 * land and the water running down into the soil. Drawn on two canvases, one behind the plant
 * and one before it.
 */
import bounds from '../../ui/plant/bounds.json'
import type { Species } from '../../ui/plant/species'

export const TOTAL_MS = 3900
const SOIL = 0.605 // where the soil is, as a part of every picture (species.ts)
const RAIN = [420, 2200] as const // when water leaves the cloud

export const cloudSize = (width: number, height: number) => Math.min(width * 0.9, 440, height * 0.5)
export const cloudBottom = (width: number, height: number) => height * 0.06 + cloudSize(width, height) * 0.44

// --- the cloud: round bodies run into one another, lit from the upper left -------------

const PUFFS = [
  [0.22, 0.33, 0.12], [0.34, 0.25, 0.15], [0.51, 0.2, 0.175], [0.67, 0.26, 0.15], [0.79, 0.33, 0.12], [0.43, 0.32, 0.14],
  [0.6, 0.33, 0.14], [0.13, 0.36, 0.085], [0.87, 0.36, 0.085], [0.29, 0.35, 0.105], [0.72, 0.35, 0.105],
]
const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return n - Math.floor(n)
}
function noise(x: number, y: number) {
  const [ix, iy] = [Math.floor(x), Math.floor(y)]
  const [fx, fy] = [x - ix, y - iy]
  const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)]
  const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * u
  const bottom = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * u
  return top + (bottom - top) * v
}
const rough = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15 - 0.5
const ease = (from: number, to: number, x: number) => {
  const k = Math.max(0, Math.min(1, (x - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

let made: HTMLCanvasElement | undefined
/** Worked out once, point by point. */
function cloud() {
  if (made) return made
  const [w, h] = [520, 260]
  const page = document.createElement('canvas')
  page.width = w
  page.height = h
  const pen = page.getContext('2d')!
  const image = pen.createImageData(w, h)
  const high = new Float32Array(w * h) // how far each point stands out toward the eye
  const edge = new Float32Array(w * h) // how far outside the cloud, or inside if less than 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [px, py] = [x / w, y / w]
      let sum = 0
      let out = 1
      for (const [cx, cy, r] of PUFFS) {
        const d = Math.hypot(px - cx, py - cy)
        out = Math.min(out, d - r)
        if (d < r) sum += (r * r - d * d) ** 2
      }
      high[y * w + x] = sum ** 0.25 + rough(px * 17, py * 17) * 0.028
      edge[y * w + x] = out + rough(px * 13 + 7, py * 13) * 0.045
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const alpha = ease(0.008, -0.022, edge[i]) * ease(0.455, 0.405, y / w)
      if (alpha <= 0) continue
      const dx = (high[y * w + Math.min(w - 1, x + 4)] - high[y * w + Math.max(0, x - 4)]) * (w / 8)
      const dy = (high[Math.min(h - 1, y + 4) * w + x] - high[Math.max(0, y - 4) * w + x]) * (w / 8)
      const lit = Math.max(0, (dx * 0.5 + dy * 0.72 + 0.62) / Math.hypot(dx, dy, 1) / 1.07)
      const under = ease(0.25, 0.44, y / w)
      const bright = Math.min(1, 0.18 + lit * 0.9)
      const grain = rough((x / w) * 40, (y / w) * 40) * 14
      const shade = [112, 138, 166]
      const light = [250, 253, 255]
      const deep = [84, 112, 142]
      for (let c = 0; c < 3; c++) {
        const tone = shade[c] + (light[c] - shade[c]) * bright
        image.data[i * 4 + c] = tone + (deep[c] - tone) * under * 0.62 + grain
      }
      image.data[i * 4 + 3] = alpha * 255
    }
  pen.putImageData(image, 0, 0)
  return (made = page)
}

/** One drop, with its shine. */
function drop() {
  const page = document.createElement('canvas')
  page.width = 32
  page.height = 72
  const pen = page.getContext('2d')!
  const body = pen.createLinearGradient(0, 0, 0, 72)
  body.addColorStop(0, 'rgba(200,235,255,0)')
  body.addColorStop(0.55, 'rgba(150,212,250,.75)')
  body.addColorStop(1, 'rgba(62,150,220,.96)')
  pen.fillStyle = body
  pen.beginPath()
  pen.moveTo(16, 1)
  pen.bezierCurveTo(19, 26, 29, 41, 29, 56)
  pen.arc(16, 56, 13, 0, Math.PI)
  pen.bezierCurveTo(3, 41, 13, 26, 16, 1)
  pen.fill()
  pen.fillStyle = 'rgba(255,255,255,.95)'
  pen.beginPath()
  pen.ellipse(10.5, 54, 3, 7, 0.35, 0, Math.PI * 2)
  pen.fill()
  pen.fillStyle = 'rgba(220,245,255,.6)'
  pen.beginPath()
  pen.ellipse(20, 63, 5, 2.6, -0.4, 0, Math.PI * 2)
  pen.fill()
  return page
}

/** A round glow of one colour. */
function glow(pen: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string, alpha: number, flat = 1) {
  pen.save()
  pen.translate(x, y)
  pen.scale(1, flat)
  const light = pen.createRadialGradient(0, 0, 0, 0, 0, r)
  light.addColorStop(0, `rgba(${colour},${alpha})`)
  light.addColorStop(1, `rgba(${colour},0)`)
  pen.fillStyle = light
  pen.fillRect(-r, -r, r * 2, r * 2)
  pen.restore()
}

type Drop = { x: number; y: number; speed: number; near: number; to: number; drinks: boolean }
type Bit = { x: number; y: number; vx: number; vy: number; age: number }
type Bead = { x: number; y: number; bend: number; age: number; size: number }

export function storm({
  back,
  front,
  width,
  height,
  cloud: wide,
  species,
  day,
  box,
  cues,
}: {
  back: HTMLCanvasElement
  front: HTMLCanvasElement
  width: number
  height: number
  cloud: number
  species: Species
  day: number
  box: { left: number; top: number; width: number; height: number }
  /** What else happens, and after how many milliseconds. */
  cues: [number, () => void][]
}) {
  const dense = Math.min(2, window.devicePixelRatio || 1)
  const [far, near] = [back, front].map((canvas) => {
    canvas.width = width * dense
    canvas.height = height * dense
    const pen = canvas.getContext('2d')!
    pen.scale(dense, dense)
    return pen
  })
  const sky = cloud()
  const sprite = drop()
  const middle = width / 2
  const soil = box.top + box.height * SOIL
  const top = box.top + box.height * bounds[species].top[day - 1]
  const spread = Math.max(box.width * bounds[species].half[day - 1], 34)
  const ground = box.top + box.height * bounds[species].foot[day - 1]
  const source = cloudBottom(width, height) - wide * 0.07

  const drops: Drop[] = []
  const bits: Bit[] = []
  const beads: Bead[] = []
  const rings: number[] = [] // the age of each ripple on the soil
  let soaked = 0
  let owed = 0
  let start = 0
  let last = 0
  let frame = 0
  const waiting = [...cues]

  const tick = (now: number) => {
    start ||= now
    const t = now - start
    const dt = Math.min(0.05, (now - (last || now)) / 1000)
    last = now
    while (waiting.length && t >= waiting[0][0]) waiting.shift()![1]()

    if (t > RAIN[0] && t < RAIN[1]) owed += dt * 75
    for (; owed >= 1; owed--) {
      const nearness = Math.random()
      const drinks = nearness > 0.32
      // Those that are drunk fall mostly over the plant; the rest, wider and behind it.
      const x = drinks ? middle + (Math.random() + Math.random() - 1) * spread : middle + (Math.random() - 0.5) * wide * 0.72
      const lands = Math.random() < 0.55 ? top + Math.random() * (soil - top) * 0.75 : soil
      drops.push({ x, y: source + Math.random() * 14, speed: 150 + nearness * 130, near: nearness, to: drinks ? lands : ground, drinks })
    }

    far.clearRect(0, 0, width, height)
    near.clearRect(0, 0, width, height)
    glow(far, middle, ground, box.width * 0.36, '0,0,0', 0.55, 0.16)

    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]
      d.speed += 1500 * dt * (0.55 + d.near * 0.45)
      d.y += d.speed * dt
      if (d.y >= d.to) {
        drops.splice(i, 1)
        if (!d.drinks) continue
        for (let n = 0; n < 3; n++) bits.push({ x: d.x, y: d.to, vx: (Math.random() - 0.5) * 130, vy: -60 - Math.random() * 120, age: 0 })
        beads.push({ x: d.x, y: d.to, bend: (Math.random() - 0.5) * 24, age: 0, size: 2 + d.near * 2.4 })
        continue
      }
      const pen = d.drinks ? near : far
      const size = 4 + d.near * 8
      const long = size * (1.7 + d.speed / 620)
      pen.globalAlpha = 0.35 + d.near * 0.65
      pen.drawImage(sprite, d.x - size / 2, d.y - long, size, long)
    }
    near.globalAlpha = far.globalAlpha = 1

    near.fillStyle = '#d6f1ff'
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i]
      b.age += dt
      b.vy += 620 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.age > 0.32) {
        bits.splice(i, 1)
        continue
      }
      near.globalAlpha = 1 - b.age / 0.32
      near.beginPath()
      near.arc(b.x, b.y, 1.6, 0, Math.PI * 2)
      near.fill()
    }
    near.globalAlpha = 1

    // What landed runs down into the soil, lit from inside.
    near.globalCompositeOperation = 'lighter'
    for (let i = beads.length - 1; i >= 0; i--) {
      const b = beads[i]
      b.age += dt / 0.65
      if (b.age >= 1) {
        beads.splice(i, 1)
        soaked = Math.min(1, soaked + 0.04)
        if (Math.random() < 0.14) rings.push(0)
        continue
      }
      for (let tail = 3; tail >= 0; tail--) {
        const k = Math.max(0, b.age - tail * 0.05) ** 1.7
        const x = b.x + (middle - b.x) * k + Math.sin(k * Math.PI) * b.bend
        const y = b.y + (soil + 4 - b.y) * k
        glow(near, x, y, b.size * (3.2 - tail * 0.45) * (1 - b.age * 0.4), '120,225,255', 0.55 - tail * 0.12)
      }
    }
    soaked = t > RAIN[1] + 500 ? Math.max(0, soaked - dt * 0.55) : soaked
    glow(near, middle, soil + 3, Math.max(spread, 60), '110,235,200', soaked * 0.55, 0.3)
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i] += dt / 0.7
      if (rings[i] >= 1) {
        rings.splice(i, 1)
        continue
      }
      near.strokeStyle = `rgba(175,240,255,${0.6 * (1 - rings[i])})`
      near.lineWidth = 1.5
      near.beginPath()
      near.ellipse(middle, soil + 3, 8 + rings[i] * spread * 0.8, (8 + rings[i] * spread * 0.8) * 0.2, 0, 0, Math.PI * 2)
      near.stroke()
    }
    near.globalCompositeOperation = 'source-over'

    // The cloud drops in, bobs, gives a little while it pours, and lifts away.
    const arrived = Math.min(1, t / 520)
    const settle = 1 + 2.4 * (arrived - 1) ** 3 + 1.4 * (arrived - 1) ** 2
    const away = ease(TOTAL_MS - 900, TOTAL_MS, t)
    const pour = ease(RAIN[0] - 150, RAIN[0] + 150, t) * (1 - ease(RAIN[1], RAIN[1] + 300, t))
    const y = height * 0.06 - (1 - settle) * wide * 0.6 + Math.sin(t / 330) * 3 - away * 40
    const swell = 1 + Math.sin(t / 90) * 0.008 * pour
    near.globalAlpha = Math.min(1, t / 250) * (1 - away * 0.8)
    near.drawImage(sky, middle - (wide * swell) / 2, y, wide * swell, (wide * (2 - swell)) / 2)
    near.globalAlpha = 1

    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
