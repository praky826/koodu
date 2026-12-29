/**
 * The kolam around the pot, seen at a slant: thirty loops around thirty dots, drawn in rice
 * flour. One day of growing is one loop, begun at the front and going round to the left; the
 * loops still to come are only just there. A new day's loops are drawn as if by hand, bright, and
 * then nothing moves. With reduced motion they are there at once.
 */
import { useEffect, useRef } from 'react'
import bounds from './bounds.json'
import { GROWN, type Species } from './species'

/** How wide each pot is, in the 720 by 900 of its pictures. */
const WIDE: Record<Species, number> = { tulsi: 320, pothos: 266, spider: 266, prayer: 312, peperomia: 278, hibiscus: 312 }
/** How flat the ground looks from where the pictures were taken. */
const SLANT = 0.34
const TAU = Math.PI * 2
/** Where the circle stands on the screen, in the canvas's own pixels. */
type Shape = { x: number; y: number; r: number; line: number }

/** One of the two lines that cross between the dots, from loop `from` to loop `to`. */
function wave(c: CanvasRenderingContext2D, { r }: Shape, side: 1 | -1, from: number, to: number) {
  c.beginPath()
  for (let step = Math.floor(from * 24); step <= Math.ceil(to * 24); step++) {
    const loop = Math.min(to, Math.max(from, step / 24))
    const angle = Math.PI / 2 + (loop / GROWN) * TAU
    const out = r + side * r * 0.13 * Math.sin(loop * Math.PI)
    c.lineTo(Math.cos(angle) * out, Math.sin(angle) * out)
  }
  c.stroke()
}

/** `drawn`: how many loops the hand has finished, with the part of the one it is on. `fresh`: the
 *  loop from which they are new, and `glow`, 1 to 0, how bright those still are. */
function draw(c: CanvasRenderingContext2D, shape: Shape, drawn: number, fresh: number, glow: number) {
  const { x, y, r, line } = shape
  c.save()
  c.translate(x, y)
  c.scale(1, SLANT)
  c.lineCap = c.lineJoin = 'round'
  const lines = (from: number, to: number, width: number, colour: string) => {
    c.lineWidth = width
    c.strokeStyle = colour
    for (const side of [1, -1] as const) wave(c, shape, side, from, to)
  }
  lines(0, GROWN, line * 0.6, 'rgba(255, 250, 235, .2)')
  if (drawn > 0) {
    c.shadowColor = 'rgba(255, 244, 214, .65)'
    c.shadowBlur = line * 3.2
    lines(0, drawn, line, 'rgba(255, 250, 238, .95)')
    if (glow > 0 && drawn > fresh) {
      c.shadowColor = `rgba(207, 232, 166, ${glow})`
      c.shadowBlur = line * 9
      lines(fresh, drawn, line * (1 + 0.7 * glow), `rgba(255, 255, 244, ${0.4 + 0.6 * glow})`)
    }
    c.shadowBlur = 0
  }
  for (let n = 0; n < GROWN; n++) {
    const angle = Math.PI / 2 + ((n + 0.5) / GROWN) * TAU
    c.fillStyle = n + 0.5 <= drawn ? '#fff8e6' : 'rgba(255, 250, 235, .34)'
    c.beginPath()
    c.arc(Math.cos(angle) * r, Math.sin(angle) * r, line * 1.15, 0, TAU)
    c.fill()
  }
  c.restore()
}

export function Kolam({ species, day, label }: { species: Species; day: number; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  /** How far it was drawn when the screen last changed; what is added after that is drawn by hand. */
  const done = useRef<number>(undefined)

  useEffect(() => {
    const el = canvas.current!
    const goal = Math.min(day, GROWN)
    // A new pot begins its own circle.
    const from = Math.min((done.current ?? goal) > goal ? 0 : (done.current ?? goal), goal)
    const moving = !matchMedia('(prefers-reduced-motion: reduce)').matches && from < goal
    const length = 900
    const fade = 1100
    let began: number | undefined
    let frame = 0
    const paint = (now: number) => {
      frame = 0
      // Drawn only when it can be seen, not behind the rain or another sheet.
      if (began === undefined && !document.querySelector('dialog[open]')) began = now
      const k = !moving ? 1 : began === undefined ? 0 : Math.max(0, Math.min(1, (now - began - 120) / length))
      const glow = !moving ? 0 : began === undefined ? 1 : Math.max(0, Math.min(1, 1 - (now - began - 120 - length) / fade))
      done.current = from + (goal - from) * k * k * (3 - 2 * k)
      const box = el.parentElement!.querySelector<HTMLElement>('.plant-box.main')
      const wide = el.clientWidth
      const high = el.clientHeight
      const c = el.getContext('2d')
      if (box?.clientWidth && wide && high && c) {
        const sharp = Math.min(devicePixelRatio, 2)
        if (el.width !== Math.round(wide * sharp) || el.height !== Math.round(high * sharp))
          Object.assign(el, { width: Math.round(wide * sharp), height: Math.round(high * sharp) })
        c.setTransform(sharp, 0, 0, sharp, 0, 0)
        c.clearRect(0, 0, wide, high)
        const per = box.clientWidth / 720
        const r = Math.min(WIDE[species] * 1.42 * per, wide * 0.4)
        // The pot stands where its first day's picture ends; leaves that hang lower come later.
        const y = box.offsetTop + (bounds[species].foot[0] * 900 - 26) * per
        draw(c, { x: box.offsetLeft, y, r, line: Math.max(2, r * 0.022) }, done.current, from, glow)
      }
      if (moving && (k < 1 || glow > 0)) frame = requestAnimationFrame(paint)
    }
    const again = () => (frame ||= requestAnimationFrame(paint))
    again()
    const watch = new ResizeObserver(again)
    watch.observe(el)
    const box = el.parentElement!.querySelector('.plant-box.main')
    if (box) watch.observe(box)
    return () => {
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [species, day])

  return (
    <canvas ref={canvas} className="plant-kolam" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={Math.round((Math.min(day, GROWN) / GROWN) * 100)} data-testid="plant.ring" />
  )
}
