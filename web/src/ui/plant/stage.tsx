/**
 * The plant behind a screen, and the small one in lists. Both show the species' own
 * pictures. If a picture is missing they stand still or show the pot icon: never another
 * plant. With reduced motion nothing moves.
 */
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { useT } from '../../i18n'
import type { ContactKind } from '../../tulsi'
import { I } from '../icons'
import { picture, place, shotOf, type Plant } from './species'
import './plant.css'

export type PlantHandle = { play(kind: ContactKind): void }
const calmNow = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

const loads = new Map<string, Promise<boolean>>()
/** Each picture is fetched once; false when it is not there. */
function load(src: string) {
  let known = loads.get(src)
  if (!known) {
    const image = new Image()
    image.src = src
    known = image.decode().then(() => true, () => (loads.delete(src), false))
    loads.set(src, known)
  }
  return known
}

/** Full-size pictures one after another: a slow breeze, and the way to a new stage. */
function Living({ plant }: { plant: Plant }) {
  const [a, b] = [useRef<HTMLImageElement>(null), useRef<HTMLImageElement>(null)]
  const [missing, setMissing] = useState(false)
  const last = useRef<{ species: string; stage: number; bloomed: boolean }>(undefined)
  const { species, stage } = plant
  const rest = shotOf(plant)
  const bloomed = !!plant.blooming

  useEffect(() => {
    let gone = false
    let front = a.current!
    let behind = b.current!
    const src = (shot: string) => picture(species, shot)
    /** The new picture comes in over the old one, which then goes: never a gap. */
    const show = async (shot: string, ms: number) => {
      if (!(await load(src(shot))) || gone) return false
      behind.src = src(shot)
      await behind.decode().catch(() => {})
      if (gone) return false
      behind.style.zIndex = '2'
      front.style.zIndex = '1'
      behind.style.transition = ms ? `opacity ${ms}ms ease-in-out` : 'none'
      behind.style.opacity = '1'
      await wait(ms)
      if (gone) return false
      front.style.transition = ms ? `opacity ${ms * 0.6}ms ease-in-out` : 'none'
      front.style.opacity = '0'
      ;[front, behind] = [behind, front]
      return true
    }
    const run = async () => {
      const before = last.current
      last.current = { species, stage, bloomed }
      const calm = calmNow()
      if (!calm && before?.species === species && before.stage === stage - 1) {
        for (const shot of [`grow-${stage - 1}/frame-01`, `grow-${stage - 1}/frame-02`]) await show(shot, 700)
      }
      const fresh = before && (before.stage !== stage || before.bloomed !== bloomed)
      const celebrate = !calm && stage === 4 && fresh
      if (celebrate) for (const n of [1, 2, 3]) await show(`milestone/frame-0${n}`, 700)
      if (celebrate) await wait(2200)
      if (gone) return
      if (!(await show(rest, before && !calm ? (celebrate || before.stage !== stage ? 700 : 2400) : 0))) {
        if (!gone && !before) setMissing(true)
        return
      }
      if (calm || stage < 3 || rest !== `stage-${stage}`) return
      const breeze = [1, 2, 3].map((n) => `idle-${stage}/frame-0${n}`)
      if (!(await Promise.all(breeze.map((shot) => load(src(shot))))).every(Boolean)) return
      for (let n = 0; !gone; n++) {
        await show([breeze[1], breeze[2], breeze[1], breeze[0]][n % 4], 1500)
        await wait(900)
        while (document.hidden && !gone) await wait(1000)
      }
    }
    void run()
    return () => {
      gone = true
    }
  }, [species, stage, bloomed, rest])

  if (missing) return <span className="plant-none"><I.pot /></span>
  return (
    <>
      <img ref={a} alt="" style={{ opacity: 0 }} />
      <img ref={b} alt="" style={{ opacity: 0 }} />
    </>
  )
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
}: {
  plant: Plant
  mood?: 'night' | 'dawn'
  height?: string
  /** Where the pot stands, and how much stays free above, as parts of the height. */
  floor?: number
  clear?: number
  handle?: RefObject<PlantHandle | null>
  scroll?: RefObject<HTMLElement | null>
}) {
  const t = useT()
  const box = useRef<HTMLDivElement>(null)
  const wide = useWide(box)
  const [fx, setFx] = useState<{ kind: string; n: number }>()
  useImperativeHandle(handle, () => ({ play: (kind) => setFx((was) => ({ kind, n: (was?.n ?? 0) + 1 })) }), [])
  // It goes up with the page, a little slower than the words.
  useEffect(() => {
    const page = scroll?.current
    if (!page || calmNow()) return
    const move = () => (box.current!.style.transform = `translateY(${-0.7 * page.scrollTop}px)`)
    page.addEventListener('scroll', move, { passive: true })
    return () => page.removeEventListener('scroll', move)
  }, [scroll])
  const earlier = (plant.pots?.length ?? 1) > 1
  const spot = place(plant.species, plant.stage, floor, clear, wide * (earlier ? 0.8 : 1))
  return (
    <div ref={box} className={`stage plant-scene ${mood}`} style={{ height }} role="img" data-testid="plant.stage"
      aria-label={t('plant.alt', { plant: t(`plant.${plant.species}.name`), stage: t(`core.stage.${plant.stage}`) })}>
      <div className="plant-back" />
      <div className="plant-ledge" style={{ top: `${floor * 100 - 5}%` }} />
      {earlier && (
        <div className="plant-box earlier" style={{ height: '62%', top: `${(floor - 0.03 - 0.62 * 0.9) * 100}%` }}>
          <img src={picture(plant.species, 'stage-4', true)} alt="" />
        </div>
      )}
      <div className="plant-shadow" style={{ top: `${floor * 100 - 3}%`, left: earlier ? '60%' : '50%' }} />
      <div className="plant-box" style={{ ...spot, left: earlier ? '60%' : '50%' }}>
        <Living plant={plant} />
      </div>
      {fx && <span key={fx.n} className={`plant-fx ${fx.kind}`}><i /><i /><i /><i /><i /></span>}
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
        <span className="plant-box" style={place(plant.species, plant.stage, 0.93, 0.1, wide)}>
          <img src={src} alt="" loading="lazy" onError={() => setMissing(true)} />
        </span>
      )}
    </span>
  )
}
