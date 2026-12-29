/** How far along a new courtyard is: four bars to see, words to hear. */
import { useT } from '../../i18n'

export function Steps({ n }: { n: 1 | 2 | 3 | 4 }) {
  const t = useT()
  return (
    <span className="steps">
      <span className="sr">{t('courtyard.step', { n })}</span>
      {[1, 2, 3, 4].map((one) => <i key={one} aria-hidden="true" className={one <= n ? 'on' : ''} />)}
    </span>
  )
}
