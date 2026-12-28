/**
 * A circle of light lying under the pot, seen at a slant. Its front is a plain bar, filled
 * from the left as far as the plant has grown, from seed to full size, and nothing else: no
 * day marks and no counts. Faint rings of leaves turn around it. With reduced motion it is one
 * still picture.
 */
import { useEffect, useRef } from 'react'
import bounds from './bounds.json'
import { GROWN, type Species } from './species'

/** How wide each pot is, in the 720 by 900 of its pictures. */
const WIDE: Record<Species, number> = { tulsi: 320, pothos: 266, spider: 266, prayer: 312, peperomia: 278, hibiscus: 312 }
/** How flat the circle looks from where the pictures were taken. */
const SLANT = 0.3
/** The canvases reach past the picture, so the light is not cut off: a fifth each side, a tenth above and below. */
const OVER = { x: 144, y: 90 }
const TAU = Math.PI * 2
/** The bar runs under the front of the pot, a little further round than half a circle. */
const START = (TAU * 195) / 360
const SPAN = (TAU * 210) / 360
/** The angle where this much of the growing, 0 to 1, ends. */
const at = (grown: number) => START - SPAN * grown

/** The same "random" number for the same n, so nothing jumps between pictures. */
const luck = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return v - Math.floor(v)
}

type Ctx = CanvasRenderingContext2D

/** A line of light: a wide faint spill, a brighter body and a thin white-hot middle. */
function beam(c: Ctx, path: () => void, width: number, strength: number) {
  for (const [w, colour] of [
    [width * 5, `rgba(20, 190, 100, ${0.09 * strength})`],
    [width * 2.4, `rgba(50, 230, 130, ${0.22 * strength})`],
    [width, `rgba(140, 255, 170, ${0.7 * strength})`],
    [width * 0.38, `rgba(245, 255, 225, ${0.95 * strength})`],
  ] as const) {
    c.lineWidth = w
    c.strokeStyle = colour
    c.beginPath()
    path()
    c.stroke()
  }
}

/** A soft round patch of light, clear at its edge. */
function patch(c: Ctx, x: number, y: number, r: number, colour: string, a: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${colour}, ${a})`)
  g.addColorStop(1, `rgba(${colour}, 0)`)
  c.fillStyle = g
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
}

/** `grown` is how much of the plant there is, `shown` how far the light has got towards it. */
type Shape = { r: number; y: number; grown: number; shown: number }

/** Behind the plant: the light on the ground, the circle itself and the haze standing up from it. */
function behind(c: Ctx, { r, y }: Shape, t: number) {
  const pulse = 1 + 0.08 * Math.sin(t * 1.7) + 0.04 * Math.sin(t * 7.3)
  c.globalCompositeOperation = 'lighter'
  c.lineCap = 'round'

  c.save()
  c.translate(360, y)
  c.scale(1, SLANT)
  patch(c, 0, 0, r * 1.6, '40, 210, 115', 0.2 * pulse)
  patch(c, 0, 0, r * 0.75, '170, 255, 180', 0.13 * pulse)
  const circle = (radius: number, from = 0, to = TAU) => () => c.arc(0, 0, radius, from, to)

  // Outside: a thin rim and a ring of leaves, turning one way.
  c.save()
  c.rotate(t * 0.12)
  beam(c, circle(r * 1.27), 2, 0.25)
  for (let i = 0; i < 16; i++) {
    c.save()
    c.rotate((TAU / 16) * i)
    c.translate(0, -r * 1.17)
    beam(c, () => {
      c.moveTo(-19, 0)
      c.quadraticCurveTo(0, -17, 19, 0)
      c.quadraticCurveTo(0, 17, -19, 0)
    }, 1.6, 0.25)
    c.restore()
  }
  c.restore()

  // Inside: petals made of crossing arcs and fine ticks, turning the other way.
  c.save()
  c.rotate(-t * 0.2)
  for (let i = 0; i < 8; i++) {
    const a = (TAU / 8) * i
    beam(c, () => c.arc(Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, r * 0.42, a - 1.9, a + 1.9), 1.3, 0.16)
  }
  beam(c, circle(r * 0.76), 1.8, 0.25)
  for (let i = 0; i < 48; i++) {
    const a = (TAU / 48) * i
    const reach = i % 4 ? 0.81 : 0.84
    beam(c, () => {
      c.moveTo(Math.cos(a) * r * 0.77, Math.sin(a) * r * 0.77)
      c.lineTo(Math.cos(a) * r * reach, Math.sin(a) * r * reach)
    }, 1.4, 0.18 + 0.2 * Math.max(0, Math.sin(t * 2 - i * 0.4)))
  }
  c.restore()

  c.restore()
}

/** A band of the circle, from `a` round to `b`, with rounded ends. */
function band(c: Ctx, r: number, a: number, b: number, width: number, colour: string) {
  c.lineWidth = width
  c.strokeStyle = colour
  c.beginPath()
  c.arc(0, 0, r, a, b, true)
  c.stroke()
}

/** The bar itself. It lies over hanging leaves, so that it is never hidden. */
function bar(c: Ctx, { r, y, shown }: Shape, t: number) {
  const pulse = 1 + 0.08 * Math.sin(t * 1.7)
  const end = at(shown)
  c.save()
  c.lineCap = 'round'
  c.globalCompositeOperation = 'source-over'
  c.translate(360, y)

  // The empty bar: a dark groove with a pale rim, and a side that gives it some thickness.
  c.save()
  c.translate(0, 10)
  c.scale(1, SLANT)
  band(c, r, at(0), at(1), 62, 'rgba(0, 14, 8, 0.7)')
  c.restore()
  c.scale(1, SLANT)
  band(c, r, at(0), at(1), 64, 'rgba(170, 235, 195, 0.55)')
  band(c, r, at(0), at(1), 52, 'rgb(9, 40, 26)')

  if (shown > 0) {
    band(c, r, at(0), end, 56, 'rgb(122, 240, 140)')
    c.globalCompositeOperation = 'lighter'
    band(c, r, at(0), end, 90, `rgba(40, 230, 120, ${0.18 * pulse})`)
    band(c, r, at(0), end, 18, 'rgba(245, 255, 220, 0.85)')
    const x = Math.cos(end) * r
    const z = Math.sin(end) * r
    patch(c, x, z, 80 * pulse, '120, 255, 170', 0.55)
    patch(c, x, z, 30, '255, 255, 235', 0.95)
  }
  c.restore()

  // Haze standing up off the filled part.
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 30; i++) {
    const part = (i + luck(i)) / 30
    if (part > shown) break
    const x = 360 + Math.cos(at(part)) * r
    const foot = y + Math.sin(at(part)) * r * SLANT
    const flicker = 0.55 + 0.45 * Math.sin(t * (1.5 + luck(i + 9) * 3) + i * 2.4)
    const high = (24 + luck(i + 3) * 55) * (0.6 + 0.4 * flicker)
    const g = c.createLinearGradient(0, foot, 0, foot - high)
    g.addColorStop(0, `rgba(90, 255, 150, ${0.2 * flicker})`)
    g.addColorStop(1, 'rgba(90, 255, 150, 0)')
    c.fillStyle = g
    c.fillRect(x - 3 - luck(i + 5) * 5, foot - high, 6 + luck(i + 5) * 10, high)
  }
}

/** In front of the plant: its light on the pot, and sparks that fly up off the circle. */
function before(c: Ctx, shape: Shape, t: number) {
  const { r, y, shown } = shape
  bar(c, shape, t)
  c.globalCompositeOperation = 'lighter'
  c.save()
  c.translate(360, y)
  c.scale(1, 0.5)
  patch(c, 0, 0, r * 0.6, '60, 220, 120', 0.16 + 0.03 * Math.sin(t * 1.7))
  c.restore()

  c.lineCap = 'round'
  for (let i = 0; i < 55 && shown > 0; i++) {
    const life = 1.2 + luck(i) * 2.2
    const age = (t + luck(i + 1) * life) % life
    const k = age / life
    const born = Math.floor((t + luck(i + 1) * life) / life)
    // They come off the lit steps only.
    const a = at(luck(i + born * 3.7) * shown)
    const rise = 40 + luck(i + born) * 150
    const drift = (luck(i + born * 1.3) - 0.5) * 60
    const where = (u: number) => [
      360 + Math.cos(a) * r * (1 + 0.12 * u) + drift * u + 7 * Math.sin(u * 9 + i),
      y + Math.sin(a) * r * SLANT - rise * u * (0.4 + 0.6 * u),
    ] as const
    const [x1, y1] = where(k)
    const [x0, y0] = where(Math.max(0, k - 0.07))
    const glow = Math.sin(Math.PI * k) * (0.6 + 0.4 * Math.sin(t * 11 + i))
    c.lineWidth = 2 + luck(i + 7) * 3
    c.strokeStyle = `rgba(200, 255, 185, ${0.85 * glow})`
    c.beginPath()
    c.moveTo(x0, y0)
    c.lineTo(x1, y1)
    c.stroke()
    patch(c, x1, y1, 9, '90, 255, 150', 0.35 * glow)
  }
}

export function Ring({ species, day, label }: { species: Species; day: number; label: string }) {
  const back = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const layers = [back.current!, front.current!]
    const draws = [behind, before]
    const shape: Shape = {
      r: WIDE[species] * 0.95,
      // The pot stands where its first day's picture ends; leaves that hang lower come later.
      y: bounds[species].foot[0] * 900 - 20,
      grown: Math.min(1, day / GROWN),
      shown: 0,
    }
    let began: number | undefined
    const moving = !matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const paint = (now: number) => {
      const t = moving ? now / 1000 : 2.4
      // The bar fills only when it can be seen, not behind the rain or another sheet.
      if (began === undefined && !document.querySelector('dialog[open]')) began = now
      const k = began === undefined ? 0 : Math.max(0, Math.min(1, (now - began - 400) / 1600))
      shape.shown = moving ? shape.grown * k * k * (3 - 2 * k) : shape.grown
      layers.forEach((canvas, n) => {
        const wide = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2))
        const high = Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2))
        if (!wide || !high) return
        if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high })
        const c = canvas.getContext('2d')
        if (!c) return
        c.setTransform(1, 0, 0, 1, 0, 0)
        c.clearRect(0, 0, wide, high)
        const k = wide / (720 + 2 * OVER.x)
        c.setTransform(k, 0, 0, k, OVER.x * k, OVER.y * k)
        draws[n](c, shape, t)
      })
      if (moving) frame = requestAnimationFrame(paint)
    }
    frame = requestAnimationFrame(paint)
    const watch = new ResizeObserver(() => {
      if (!moving) frame = requestAnimationFrame(paint)
    })
    watch.observe(layers[0])
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [species, day])

  return (
    <>
      <canvas ref={back} className="plant-ring" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((Math.min(day, GROWN) / GROWN) * 100)} data-testid="plant.ring" />
      <canvas ref={front} className="plant-ring front" aria-hidden />
    </>
  )
}
