/** Stands in at /stories until the stories feature provides that route. */
import { useT } from '../i18n'
import { Header } from '../ui'
import { Tabs } from './Tabs'

export function StoriesSoon() {
  const t = useT()
  return (
    <>
      <Header title={t('core.stories')} />
      <Tabs />
      <p>{t('core.stories_soon')}</p>
    </>
  )
}
