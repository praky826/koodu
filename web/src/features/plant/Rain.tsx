/**
 * A finished task, over the whole screen: a cloud comes, its water falls on the courtyard's own
 * plant, and the plant drinks it in. It waits until you open that courtyard, for your own task
 * and for anyone else's. It names nobody. A tap ends it; with reduced motion there
 * is only a line of words.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useT } from '../../i18n'
import { useTulsis, type TulsiState } from '../../tulsi'
import { toast } from '../../ui'
import { I } from '../../ui/icons'
import { Alive } from '../../ui/plant/alive'
import { layers } from '../../ui/plant/stage'
import { picture, place, shotOf, tallness } from '../../ui/plant/species'
import { cloudBottom, cloudSize, storm, TOTAL_MS } from './storm'
import './rain.css'

/** The next courtyard with water still to be shown, marked as shown. */
function due(plants: TulsiState[], pathname: string) {
  for (const p of plants) {
    const key = `koodu_mark_rain_${p.group_id}` // the date, how many tasks, whether yours was one
    const [date, count, mine] = localStorage.getItem(key)?.split(' ') ?? []
    const today = date === p.date
    if (pathname !== `/g/${p.group_id}`) continue
    const yours = p.mine.task && !(today && mine === '1')
    const theirs = p.done > (today ? Number(count) : 0)
    if (!yours && !theirs) continue
    localStorage.setItem(key, `${p.date} ${p.done} ${p.mine.task ? 1 : 0}`)
    return p
  }
}

export function Rain() {
  const t = useT()
  const { data } = useTulsis()
  const { pathname } = useLocation()
  const [shown, setShown] = useState<TulsiState>()
  const [later, setLater] = useState(0)
  useEffect(() => {
    if (shown || !data) return
    // A moment first, so that whatever the screen itself opens is there to be waited for.
    const timer = setTimeout(() => {
      // Never over a call or another pop-up: it waits.
      if (document.querySelector('dialog[open], [data-testid="calls.screen"], [data-testid="calls.ring"]')) return setLater((n) => n + 1)
      const next = due(data, pathname)
      if (!next) return
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) toast(t('plant.rain_done', { plant: t(`plant.${next.species}.name`) }))
      else setShown(next)
    }, 500)
    return () => clearTimeout(timer)
  }, [data, pathname, shown, later]) // eslint-disable-line react-hooks/exhaustive-deps
  const done = useCallback(() => setShown(undefined), [])
  return shown ? <Show plant={shown} onDone={done} /> : null
}

function Show({ plant, onDone }: { plant: TulsiState; onDone: () => void }) {
  const t = useT()
  const root = useRef<HTMLDialogElement>(null)
  const behind = useRef<HTMLCanvasElement>(null)
  const front = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const drawn = useRef<HTMLCanvasElement>(null)
  const [still, setStill] = useState(false) // no way to draw it moving: the picture as it is
  const [leaving, setLeaving] = useState(false)
  const [said, setSaid] = useState(false)
  const { species, day } = plant
  const shot = shotOf(plant)

  useEffect(() => {
    const around = root.current!
    if (!around.open) around.showModal() // in front of everything, and Escape ends it
    const { width, height } = around.getBoundingClientRect()
    const cloud = cloudSize(width, height)
    // Room for the rain to fall above the plant, and for the words under its stool.
    const clear = Math.max(0.36, cloudBottom(width, height) / height + 0.1)
    const spot = place(species, day, Math.min(0.87, 1 - 86 / height), clear, width / height)
    Object.assign(box.current!.style, spot)
    let alive: Alive | undefined
    let gone = false
    try {
      alive = new Alive(drawn.current!)
    } catch {
      setStill(true)
    }
    void layers(species, shot).then((parts) => {
      if (gone) return
      if (!parts) return setStill(true)
      void alive?.show(parts, tallness(species, day), 0)
    })
    const tall = (parseFloat(spot.height) / 100) * height
    const stop = storm({
      back: behind.current!,
      front: front.current!,
      width,
      height,
      cloud,
      species,
      day,
      box: { left: width / 2 - tall * 0.4, top: (parseFloat(spot.top) / 100) * height, width: tall * 0.8, height: tall },
      // The leaves give under the first drops, light runs up them as they drink, and they stand up.
      cues: [
        [900, () => alive?.breath(0.9)],
        [1700, () => alive?.tap()],
        [2000, () => alive?.breath(1.6)],
        [2400, () => (setSaid(true), alive?.tap())],
        [TOTAL_MS - 350, () => setLeaving(true)],
        [TOTAL_MS, onDone],
      ],
    })
    return () => {
      gone = true
      stop()
      alive?.end()
    }
  }, [species, day, shot, onDone])

  const words = t('plant.rain_done', { plant: t(`plant.${species}.name`) })
  return (
    <dialog ref={root} className={`rain ${leaving ? 'leaving' : ''}`} aria-label={`${words}. ${t('plant.rain_skip')}`}
      data-testid="plant.rain" onClick={onDone} onCancel={onDone} onKeyDown={(e) => ['Enter', ' '].includes(e.key) && (e.preventDefault(), onDone())}>
      <canvas ref={behind} />
      <div ref={box} className="plant-box">
        {still ? <img src={picture(species, shot)} alt="" /> : <canvas ref={drawn} width={720} height={900} />}
      </div>
      <canvas ref={front} />
      {said && (
        <p className="rain-words" aria-live="polite">
          <span><I.chk /></span>
          {words}
        </p>
      )}
      <small>{t('plant.rain_skip')}</small>
    </dialog>
  )
}
