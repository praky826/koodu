/** All 30 days of a plant in one row, from the seed to the full plant. A tap shows a day large. */
import { useLayoutEffect, useRef } from 'react'
import { useT } from '../../i18n'
import { dateOf } from '../../tulsi'
import { DAYS, stageOf, type Species } from '../../ui/plant/species'
import { Mini } from '../../ui/plant/stage'

export function Days({ species, day, now, dates, onPick }: {
  species: Species
  /** The one shown large. */
  day: number
  /** How far this courtyard's own plant is; later days are paler. */
  now?: number
  /** When each day of it grew. */
  dates?: (string | null)[]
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
    <div ref={row} className="pick-days" role="group" aria-label={t('plant.five')}>
      {DAYS.map((n) => (
        <button key={n} type="button" data-testid={`plant.day-${n}`} aria-pressed={n === day} aria-current={n === now ? 'step' : undefined}
          aria-label={`${t(`core.stage.${stageOf(n)}`)} ${n}`} className={`${n === day ? 'on' : ''} ${now && n > now ? 'later' : ''}`} onClick={() => onPick(n)}>
          <Mini plant={{ species, day: n }} w="100%" h={84} bare />
          <span>{n}</span>
          <small>{n === 1 || stageOf(n) > stageOf(n - 1) ? t(`core.stage.${stageOf(n)}`) : '\u00a0'}</small>
          {dates && <small data-testid={`plant.date-${n}`}>{dates[n - 1] ? dateOf(dates[n - 1]!) : '\u00a0'}</small>}
        </button>
      ))}
    </div>
  )
}
