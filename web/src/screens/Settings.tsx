/** /profile (and /settings): who you are, then your choices, then the `settings` slot: the
 *  language row and what the account needs. */
import { useLocation } from 'react-router-dom'
import { api } from '../api'
import { useMe } from '../auth'
import { Slot } from '../features'
import { CallTimes } from '../features/elder/CallTimes'
import { Chai } from '../features/notify/Chai'
import { useT } from '../i18n'
import { Button } from '../ui'
import { Av, Hd, Op, Scr, setBig, useBig } from '../ui/screen'

export function Settings() {
  const t = useT()
  const big = useBig()
  const me = useMe()
  const tab = useLocation().pathname === '/profile'

  return (
    <>
      <Hd title={t(tab ? 'ui.dock.profile' : 'ui.settings.title')} back={tab ? undefined : '/'} className={tab ? 'tab' : ''} />
      <Scr pad={`6px 18px ${tab ? 140 : 40}px`}>
        <div className="cd rw" style={{ marginBottom: 26 }}>
          <Av name={me.name || me.handle} size={64} />
          <span className="g">
            <h2 style={{ overflowWrap: 'anywhere' }}>{me.name || me.handle}</h2>
            <span className="mu sm">{t(me.is_demo ? 'ui.profile.demo' : 'ui.profile.who_sees')}</span>
          </span>
        </div>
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
