import { api } from '../api'
import { Slot } from '../features'
import { useT } from '../i18n'
import { Button, Header } from '../ui'

export function Settings() {
  const t = useT()
  return (
    <>
      <Header title={t('core.settings')} back="/" />
      <Slot name="settings" />
      <Button variant="ghost" onClick={() => void api('POST', '/auth/signout')}>
        {t('core.signout')}
      </Button>
    </>
  )
}
