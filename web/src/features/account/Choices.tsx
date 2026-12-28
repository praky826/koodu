/** In Settings, under the language: who is close to you, and the account heading. */
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { Li } from '../../ui/screen'

export function Choices() {
  const t = useT()
  return (
    <>
      <Li icon={<I.users />} title={t('ui.settings.close_people')} to="/close" />
      <h2 style={{ marginTop: 28 }}>{t('ui.settings.account')}</h2>
    </>
  )
}
