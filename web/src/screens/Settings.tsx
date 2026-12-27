/** /settings: the prototype's choices first, then the `settings` slot: the language row,
 *  then what the account needs. */
import { api } from '../api'
import { Slot } from '../features'
import { CallTimes } from '../features/elder/CallTimes'
import { Chai } from '../features/notify/Chai'
import { useT } from '../i18n'
import { Button } from '../ui'
import { Hd, Op, Scr, setBig, useBig } from '../ui/screen'

export function Settings() {
  const t = useT()
  const big = useBig()

  return (
    <>
      <Hd title={t('ui.settings.title')} back="/" />
      <Scr pad="6px 20px 40px">
        <h2>{t('ui.settings.text_size')}</h2>
        <div className="rw" style={{ gap: 10, marginTop: 10 }}>
          {[false, true].map((larger) => (
            <Op key={String(larger)} on={big === larger} onClick={() => setBig(larger)}>
              {t(larger ? 'ui.settings.larger' : 'ui.settings.normal')}
            </Op>
          ))}
        </div>
        <Chai />
        <CallTimes />
        <Slot name="settings" />
        <Button variant="ghost" style={{ marginTop: 20 }} onClick={() => void api('POST', '/auth/signout')}>
          {t('core.signout')}
        </Button>
      </Scr>
    </>
  )
}
