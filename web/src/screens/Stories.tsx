/** Stands in at /stories until the stories feature provides that route. */
import { useT } from '../i18n'
import { Hd, Scr } from '../ui/screen'

export function StoriesSoon() {
  const t = useT()
  return (
    <>
      <Hd title={t('core.stories')} back="/" />
      <Scr>
        <p>{t('core.stories_soon')}</p>
      </Scr>
    </>
  )
}
