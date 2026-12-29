/** All 30 days of a plant in one row, from the seed to the full plant. A tap shows a day large. */
import { useLayoutEffect, useRef } from 'react'
import { useT } from '../../i18n'
import { DAYS, stageOf, type Species } from '../../ui/plant/species'
import { Mini } from '../../ui/plant/stage'

export function Days({ species, day, now, before = 0, onPick }: {
  species: Species
  /** The one shown large. */
  day: number
  /** How far this courtyard's own plant is; later days are paler. */
  now?: number
  /** Days of the pots before this one: the numbers count on over them. */
  before?: number
  onPick: (day: number) => void
}) {
  const t = useT()
  const row = useRef<HTMLDivElement>(null)
  // It opens at the day it is about, without moving the page.
  useLayoutEffect(() => {
    const on = row.current!.children[day - 1] as HTMLElement
    row.current!.scrollLeft = on.offsetLeft - (row.current!.clientWidth - on.clientWidth) / 2
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={row} className="plant-days" role="group" aria-label={t('plant.five')}>
      {DAYS.map((n) => (
        <button key={n} type="button" data-testid={`plant.day-${n}`} aria-pressed={n === day} aria-current={n === now ? 'step' : undefined}
          aria-label={`${t(`core.stage.${stageOf(n)}`)} ${before + n}`} className={`${n === day ? 'on' : ''} ${now && n > now ? 'later' : ''}`} onClick={() => onPick(n)}>
          <Mini plant={{ species, day: n }} w="100%" h={76} bare />
          <span>{before + n}</span>
        </button>
      ))}
    </div>
  )
}
