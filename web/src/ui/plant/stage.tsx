/**
 * The plant behind a screen, and the small one in lists. Both show the species' own
 * pictures. If a picture is missing they show the pot icon: never another plant. The large one
 * answers to touch (alive.ts). With reduced motion nothing moves.
 */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useT } from '../../i18n'
import type { ContactKind } from '../../tulsi'
import { I } from '../icons'
import { Alive, type Layers } from './alive'
import { GROWN, picture, place, shotOf, stageOf, tallness, type Plant, type Species } from './species'
import './plant.css'
import { Kolam } from './kolam'

export type PlantHandle = {
  play(kind: ContactKind): void
  /** Somebody else did something here: the leaves move, and nothing says who or what. */
  stir(): void
  /** It takes a breath as its new day comes. */
  swell(): void
}
const calmNow = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

const loads = new Map<string, Promise<HTMLImageElement | undefined>>()
/** Each picture is fetched once; undefined when it is not there. */
function load(src: string) {
  let known = loads.get(src)
  if (!known) {
    const image = new Image()
    image.src = src
    known = image.decode().then(() => image, () => (loads.delete(src), undefined))
    loads.set(src, known)
  }
  return known
}

/** The two layers of a picture. A dry plant stands in the pot of the same day. Without them the pot has the whole picture, and nothing moves. */
export async function layers(species: Species, shot: string): Promise<Layers | undefined> {
  const [pot, plant] = await Promise.all(
    shot === 'day-01' ? [] : [load(picture(species, `pot/${shot.replace(/^(quiet|long)-/, '')}`)), load(picture(species, `plant/${shot}`))],
  )
  if (pot && plant) return { pot, plant }
  const whole = await load(picture(species, shot))
  return whole && { pot: whole }
}

/** The full-size plant: it moves, and one day grows into the next. */
function Living({ plant, alive }: { plant: Plant; alive: RefObject<Alive | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [still, setStill] = useState(calmNow)
  const [missing, setMissing] = useState(false)
  const last = useRef<Plant>(undefined)
  const { species, day, blooming } = plant
  const rest = shotOf(plant)

  useLayoutEffect(() => {
    if (still) return
    try {
      alive.current = new Alive(canvas.current!)
    } catch {
      return setStill(true)
    }
    const lost = () => setStill(true)
    const drawn = canvas.current!
    drawn.addEventListener('webglcontextlost', lost)
    return () => {
      drawn.removeEventListener('webglcontextlost', lost)
      alive.current?.end()
      alive.current = null
      last.current = undefined
    }
  }, [still, alive])

  useEffect(() => {
    if (still) return
    let gone = false
    const run = async () => {
      const before = last.current
      last.current = { species, day, blooming }
      const show = async (shot: string, ms: number) => {
        const parts = await layers(species, shot)
        if (gone || !parts) return false
        await alive.current?.show(parts, tallness(species, day), ms)
        return !gone
      }
      const same = before?.species === species
      if (same && day === GROWN && before.day < GROWN) {
        for (const n of [1, 2, 3]) await show(`milestone/frame-0${n}`, 700)
        if (!gone) await wait(2200)
      }
      if (gone) return
      const grew = same && day > before.day
      if (await show(rest, !before ? 0 : grew ? 1600 : 500)) {
        if (!before) alive.current?.breath()
        else if (grew) alive.current?.breath(1.4)
      } else if (!gone && !before) setMissing(true)
    }
    void run()
    return () => {
      gone = true
    }
  }, [species, day, blooming, rest, still, alive])

  if (missing) return <span className="plant-none"><I.pot /></span>
  if (still) return <img src={picture(species, rest)} alt="" onError={() => setMissing(true)} />
  return <canvas ref={canvas} width={720} height={900} data-day={day} />
}

/**
 * Fingers on the plant: a swipe past it sets it swaying, a tap sends light up it. The pot does
 * not answer. The page's own words lie over the stage, so it listens to the screen around it and
 * leaves alone whatever is meant for a button or for the page.
 */
function useTouch(box: RefObject<HTMLElement | null>, alive: RefObject<Alive | null>) {
  useEffect(() => {
    const stage = box.current!
    const around = stage.parentElement!
    // Where it came down and was last seen, on the screen, and whether it has moved since.
    let finger: { id: number; x: number; y: number; last: number; moved: boolean } | undefined
    const down = (e: PointerEvent) => {
      const seen = stage.getBoundingClientRect()
      const other = (e.target as Element).closest('button, a, input, .sheet, .hd, .ft')
      if (e.clientY < seen.top || e.clientY > seen.bottom || (other && !other.contains(stage))) return
      const at = stage.querySelector('.plant-box.main')!.getBoundingClientRect()
      if (!alive.current || alive.current.isPot((e.clientX - at.left) / at.width, (e.clientY - at.top) / at.height)) return
      finger = { id: e.pointerId, x: e.clientX, y: e.clientY, last: e.clientX, moved: false }
      around.style.userSelect = 'none' // a drag is for the plant, not for the words
    }
    const move = (e: PointerEvent) => {
      if (finger?.id !== e.pointerId) return
      alive.current?.swipe(((e.clientX - finger.last) * 390) / stage.clientWidth)
      finger.last = e.clientX
      if (Math.hypot(e.clientX - finger.x, e.clientY - finger.y) > 8) finger.moved = true
    }
    const up = (e: PointerEvent) => {
      if (finger?.id !== e.pointerId) return
      if (e.type === 'pointerup' && !finger.moved) alive.current?.tap()
      finger = undefined
      around.style.userSelect = ''
    }
    around.addEventListener('pointerdown', down)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    return () => {
      around.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [box, alive])
}

/** The space's width by its height, for fitting a plant into it. */
function useWide(ref: RefObject<HTMLElement | null>) {
  const [wide, setWide] = useState(1)
  useLayoutEffect(() => {
    const box = ref.current!
    const fit = () => box.clientHeight && setWide(box.clientWidth / box.clientHeight)
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(box)
    return () => watch.disconnect()
  }, [ref])
  return wide
}

export function PlantStage({
  plant,
  mood = 'night',
  height = '100%',
  floor = 0.86,
  clear = 0.22,
  handle,
  scroll,
  yard = false,
}: {
  plant: Plant
  mood?: 'night' | 'dawn'
  height?: string
  /** Where the pot stands, and how much stays free above, as parts of the height. */
  floor?: number
  clear?: number
  handle?: RefObject<PlantHandle | null>
  scroll?: RefObject<HTMLElement | null>
  /** In front of the house, with the kolam around the pot that shows how far it has grown. */
  yard?: boolean
}) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const wide = useWide(box)
  const alive = useRef<Alive>(null)
  const [fx, setFx] = useState<{ kind: string; n: number }>()
  useTouch(box, alive)
  useImperativeHandle(handle, () => ({
    play: (kind) => {
      setFx((was) => ({ kind, n: (was?.n ?? 0) + 1 }))
      alive.current?.feel(kind)
    },
    stir: () => alive.current?.breath(1.2),
    swell: () => {
      const pot = box.current?.querySelector('.plant-box.main')
      if (!calmNow()) pot?.animate([{ scale: '.97' }, { scale: '1.018', offset: 0.6 }, { scale: '1' }], { duration: 900, easing: 'cubic-bezier(.2, .8, .2, 1)' })
    },
  }), [])
  // A new day of growth has its own light.
  const seen = useRef(plant)
  useEffect(() => {
    const grew = seen.current.species === plant.species && plant.day > seen.current.day
    seen.current = plant
    if (grew) setFx((was) => ({ kind: 'grew', n: (was?.n ?? 0) + 1 }))
  }, [plant.species, plant.day]) // eslint-disable-line react-hooks/exhaustive-deps
  // It goes up with the page, a little slower than the words.
  useEffect(() => {
    const page = scroll?.current
    if (!page || calmNow()) return
    const stage = box.current!
    const move = () => (stage.style.transform = `translateY(${-0.7 * page.scrollTop}px)`)
    page.addEventListener('scroll', move, { passive: true })
    return () => page.removeEventListener('scroll', move)
  }, [scroll])
  const earlier = (plant.pots?.length ?? 1) > 1
  const spot = place(plant.species, plant.day, floor, clear, wide * (earlier ? 0.8 : 1))
  return (
    <div ref={box} className={`stage plant-scene ${mood} ${yard ? 'yard' : ''}`} style={{ height }} role={yard ? 'group' : 'img'} data-testid="plant.stage"
      aria-label={t('plant.alt', { plant: t(`plant.${plant.species}.name`), stage: t(`core.stage.${stageOf(plant.day)}`) })}>
      <div className="plant-back" />
      <div className="plant-ledge" style={{ top: `${floor * 100 - 5}%` }} />
      {earlier && (
        <div className="plant-box earlier" style={{ height: '62%', top: `${(floor - 0.03 - 0.62 * 0.9) * 100}%` }}>
          <img src={picture(plant.species, shotOf({ species: plant.species, day: GROWN }), true)} alt="" />
        </div>
      )}
      {yard && <Kolam species={plant.species} day={plant.day} label={t('plant.ring')} />}
      <div className="plant-shadow" style={{ top: `${floor * 100 - 3}%`, left: earlier ? '60%' : '50%' }} />
      <div className="plant-box main" style={{ ...spot, left: earlier ? '60%' : '50%' }}>
        <Living plant={plant} alive={alive} />
      </div>
      {fx && <span key={fx.n} className={`plant-fx ${fx.kind}`} />}
    </div>
  )
}

/** The small picture. `w` and `h` may be any CSS length. Decoration: the words are beside it. */
export function Mini({
  plant,
  w = 76,
  h = 84,
  bare = false,
  testid,
}: {
  plant: Plant
  w?: number | string
  h?: number | string
  bare?: boolean
  testid?: string
}) {
  const box = useRef<HTMLSpanElement>(null)
  const wide = useWide(box)
  const [missing, setMissing] = useState(false)
  const src = picture(plant.species, shotOf(plant), true)
  useEffect(() => setMissing(false), [src])
  return (
    <span ref={box} className={`mini ${bare ? 'bare' : ''}`} style={{ width: w, height: h }} data-testid={testid} data-species={plant.species} aria-hidden="true">
      {missing ? (
        <span className="plant-none"><I.pot /></span>
      ) : (
        <span className="plant-box" style={place(plant.species, plant.day, 0.93, 0.1, wide)}>
          <img src={src} alt="" loading="lazy" onError={() => setMissing(true)} />
        </span>
      )}
    </span>
  )
}
