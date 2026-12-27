/** The sandbox account was made without sign-up, so Settings says which PIN deletes it. */
import { useMe } from '../../auth'
import { useT } from '../../i18n'

export function Pin() {
  const t = useT()
  return useMe().is_demo ? <p className="sm" style={{ marginTop: 10 }}>{t('demo.pin', { pin: '000000' })}</p> : null
}
