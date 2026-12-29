/** "Tulsi · Day 23". In a narrow place the day goes to a line of its own, without the point. */
import { useT } from '../../i18n'
import { dayOf, type TulsiState } from '../../tulsi'

export function KindDay({ plant }: { plant: TulsiState }) {
  const t = useT()
  return (
    <span className="kind-day">
      <span>
        <span>{t(`plant.${plant.species}.name`)}</span>{' '}
        <span className="n">{t('wrapped.day', { n: dayOf(plant) })}</span>
      </span>
    </span>
  )
}
