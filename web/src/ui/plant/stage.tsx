/**
 * The plant behind a screen (the prototype's engine: aim, frame and the contact effects),
 * and the small canvas in lists. Frames stop when unmounted or when the page is hidden.
 */
import { useEffect, useImperativeHandle, useRef, type RefObject } from 'react'
import type { TulsiState } from '../../tulsi'
import { even, look, newest, plants, type Mood, type PlantGroup } from './scene'
import Tulsi, { type Shape } from './tulsi.js'

export type Pose = { h: number; y: number; s: number; live?: boolean | number; week?: boolean | number; m?: Mood }
export type PlantKind = 'snap' | 'instant' | 'task' | 'call' | 'elder' | 'moment' | 'memory' | 'quest' | 'game'
export type PlantHandle = { play(kind: PlantKind): void }

/** Drawn where there is no group yet: the prototype's Family. */
const SAMPLE: PlantGroup & { group_id: string } = {
  group_id: '',
  seed: 3,
  water: 76,
  pots: [{ g: 462, stem: 90, leaf: 128, branch: 105, wood: 40 }],
}

type View = { gid: string; x: number; y: number; s: number; hp: number; sh: Shape; push: number; pots: number }
/** The last plant shown, so the next screen's spring starts where this one stood. */
let memory: { view: View; at: number } | null = null

const calmNow = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function PlantStage({
  pose,
  group,
  scroll,
  handle,
}: {
  pose: Pose
  group: TulsiState | null | undefined
  scroll?: RefObject<HTMLElement | null>
  handle?: RefObject<PlantHandle | null>
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const props = useRef({ pose, group, scroll })
  props.current = { pose, group, scroll }
  const fx = useRef({
    T: 0,
    drops: [] as number[],
    waves: [] as number[],
    pv: 0,
    amber: undefined as number | undefined,
    beam: undefined as number | undefined,
    pour: undefined as number | undefined,
    motes: undefined as number | undefined,
    timers: [] as ReturnType<typeof setTimeout>[],
  })

  useImperativeHandle(
    handle,
    () => ({
      play(kind: PlantKind) {
        const f = fx.current
        f.amber = f.beam = f.pour = f.motes = undefined
        if (kind === 'snap' || kind === 'moment') f.beam = f.T
        if (kind === 'instant') f.drops.push(f.T)
        if (kind === 'task' || kind === 'quest') f.pour = f.T
        if (kind === 'call' || kind === 'game') {
          f.motes = f.T
          f.pv += 5
          f.timers.push(setTimeout(() => (f.pv -= 4), 500))
        }
        if (kind === 'elder' || kind === 'memory') {
          f.amber = f.T
          f.waves.push(f.T + 0.1)
        }
      },
    }),
    [],
  )

  useEffect(() => {
    const cv = canvas.current!
    const q = cv.getContext('2d')!
    const ph = (cv.closest('.ph') ?? cv.parentElement!) as HTMLElement
    const calm = calmNow()
    const f = fx.current
    const vel: Record<string, number> = {}
    let res = Math.min(devicePixelRatio || 1, 2)
    let slow = 0
    let last = 0
    let tick = 0
    let raf = 0
    let v: View | null = null
    let drag: number | null = null

    /** Where the plant should stand now, on this screen's real size. */
    const aim = () => {
      const { pose: p, group: given } = props.current
      const g = given ?? SAMPLE
      const W = ph.clientWidth || 390
      const sx = W / 390
      const sy = (ph.clientHeight || 844) / 844
      const sh = look(g)
      const size = p.s * Math.min(sx, sy)
      const S = size * sh.zm
      const two = g.pots.length > 1
      const H = p.h * sy
      const cw = Math.round(W * res)
      const ch = Math.round(H * res)
      if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw
        cv.height = ch
      }
      if (cv.style.height !== `${H}px`) cv.style.height = `${H}px`
      return { g, H, gid: g.group_id, x: (two ? 246 : 195) * sx, y: p.y * sy + 0.41 * (size - S), s: S, hp: 1, sh, size, soil: p.y * sy }
    }
    type Aim = ReturnType<typeof aim>
    const at = (tg: Aim): View => ({ gid: tg.gid, x: tg.x, y: tg.y, s: tg.s, hp: tg.hp, sh: { ...tg.sh }, push: 0, pots: tg.g.pots.length })
    const start = (tg: Aim) => {
      const p = props.current.pose
      // On the week's plant page it grows from 80%.
      if (p.week) return { ...at(tg), hp: 1, sh: Tulsi.shape(even(newest(tg.g).g * 0.8)) }
      if (memory && memory.view.gid === tg.gid && performance.now() - memory.at < 400) {
        const kept = { ...memory.view, sh: { ...memory.view.sh } }
        if (p.h >= 844) Object.assign(kept, { x: tg.x, y: tg.y, s: tg.s })
        return kept
      }
      return at(tg)
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
      last = now
      f.T += dt
      tick++
      const tg = aim()
      if (!v) v = start(tg)
      else if (v.gid !== tg.gid) v = at(tg)
      // A new pot starts as a seed.
      if (tg.g.pots.length > v.pots) v.sh = { ...tg.sh, sa: 0, ba: 0 }
      v.pots = tg.g.pots.length
      const view = v
      if (calm) Object.assign(view, { x: tg.x, y: tg.y, s: tg.s, hp: tg.hp, sh: { ...tg.sh } })
      else {
        const spring = (k: 'x' | 'y' | 's' | 'hp', w: number, z: number) => {
          const n = Math.ceil(dt / 0.008)
          const h = dt / n
          vel[k] ??= 0
          for (let i = 0; i < n; i++) {
            vel[k] += ((tg[k] - view[k]) * w * w - 2 * z * w * vel[k]) * h
            view[k] += vel[k] * h
          }
        }
        spring('x', 6, 1)
        spring('y', 6, 1)
        spring('s', 6, 1)
        spring('hp', 1.9, 1)
        const rate = Math.min(1, dt * (props.current.pose.week ? 0.7 : 1.2))
        for (const k of Object.keys(tg.sh) as (keyof Shape)[]) view.sh[k] += (tg.sh[k] - view.sh[k]) * rate
      }
      f.pv += (-view.push * 46 - f.pv * 3.6) * dt
      view.push = Tulsi.clamp(view.push + f.pv * dt, -1.2, 1.2)
      f.drops = f.drops.filter((d) => f.T - d < 6)
      f.waves = f.waves.filter((d) => f.T - d < 4)

      const off = props.current.scroll?.current?.scrollTop || 0
      cv.style.transform = `translateY(${-off}px)`
      if (off < tg.H && tick % (slow > 24 ? 2 : 1) === 0) {
        const before = performance.now()
        plants(q, cv.width, cv.height, tg.g, tg.soil, tg.size, res, {
          x: view.x * res,
          y: view.y * res,
          size: view.s * res,
          sh: view.sh,
          hp: Tulsi.clamp(view.hp),
          push: view.push,
          td: props.current.pose.live ? tg.g.today : undefined,
          drops: f.drops,
          waves: f.waves,
          amber: f.amber !== undefined && f.T - f.amber < 3.4,
          beam: f.beam,
          pour: f.pour,
          motes: f.motes,
        }, f.T, props.current.pose.m)
        slow = slow * 0.95 + (performance.now() - before) * 0.05
      }
      if (slow > 15 && res > 1) {
        res = Math.max(1, res - 0.5)
        slow = 6
      }
    }

    const run = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) {
        last = 0
        raf = requestAnimationFrame(frame)
      }
    }

    // A tap sends a wave up the plant; a drag pushes it.
    const tap = (e: Event) => {
      if (!(e.target as Element).closest('button, a, input, textarea, select, label, dialog, .sheet, .dk')) f.waves.push(f.T)
    }
    const down = (e: PointerEvent) => (drag = e.clientX)
    const move = (e: PointerEvent) => {
      if (drag === null) return
      const k = 390 / ph.getBoundingClientRect().width
      f.pv += Tulsi.clamp((e.clientX - drag) * k, -40, 40) * 0.05
      drag = e.clientX
    }
    const up = () => (drag = null)

    ph.addEventListener('click', tap)
    ph.addEventListener('pointerdown', down)
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    document.addEventListener('visibilitychange', run)
    run()
    return () => {
      cancelAnimationFrame(raf)
      f.timers.forEach(clearTimeout)
      f.timers = []
      if (v) memory = { view: v, at: performance.now() }
      ph.removeEventListener('click', tap)
      ph.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      document.removeEventListener('visibilitychange', run)
    }
  }, [])

  return <canvas ref={canvas} className="stage" aria-hidden="true" />
}

// ---- the small canvases: one animation loop for all of them ----
const minis = new Set<(t: number) => unknown>()
let miniFrame = 0
let miniTick = 0
function miniLoop(now: number) {
  miniFrame = requestAnimationFrame(miniLoop)
  if (++miniTick % 4) return
  const all = [...minis]
  all[(miniTick / 4) % all.length]?.(now / 1000)
}
function miniRun() {
  cancelAnimationFrame(miniFrame)
  miniFrame = 0
  if (minis.size && !document.hidden) miniFrame = requestAnimationFrame(miniLoop)
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', miniRun)

function drawMini(cv: HTMLCanvasElement, group: PlantGroup, t: number) {
  const q = cv.getContext('2d')!
  const { width: w, height: h } = cv
  const sh = look(group)
  const two = group.pots.length > 1
  const z = h * (two ? 0.38 : 0.44)
  const S = z * sh.zm
  plants(q, w, h, group, h * 0.74, z, 1, { x: w * (two ? 0.7 : 0.5), y: h * 0.74 + 0.41 * (z - S), size: S, sh, hp: 1 }, t, 'night', true)
}

export function useMiniPlant(canvas: RefObject<HTMLCanvasElement | null>, group: PlantGroup) {
  const latest = useRef(group)
  latest.current = group
  useEffect(() => {
    drawMini(canvas.current!, group, performance.now() / 1000)
  }, [canvas, group])
  useEffect(() => {
    if (calmNow()) return
    // React lets go of the canvas a moment before this effect is cleaned up.
    const draw = (t: number) => canvas.current && drawMini(canvas.current, latest.current, t)
    minis.add(draw)
    if (!miniFrame) miniRun()
    return () => {
      minis.delete(draw)
      if (!minis.size) miniRun()
    }
  }, [canvas])
}

export function Mini({ group, w = 76, h = 84, testid }: { group: PlantGroup; w?: number; h?: number; testid?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useMiniPlant(canvas, group)
  return (
    <canvas
      ref={canvas}
      className="mini"
      width={w * 2}
      height={h * 2}
      style={{ width: w, height: h, borderRadius: 12, flex: 'none' }}
      data-testid={testid}
      aria-hidden="true"
    />
  )
}
