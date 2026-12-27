/** In Settings, under the language: the wrap choice, your circles, and the account heading. */
import { useState } from 'react'
import { useT } from '../../i18n'
import { I } from '../../ui/icons'
import { Li, Op } from '../../ui/screen'

/** '1' means a photo does not come back in Saturday's wrap. The camera reads it. */
const NO_REUSE = 'koodu_no_reuse'

export function Choices() {
  const t = useT()
  const [comeBack, setComeBack] = useState(() => localStorage.getItem(NO_REUSE) !== '1')

  const choose = (on: boolean) => {
    if (on) localStorage.removeItem(NO_REUSE)
    else localStorage.setItem(NO_REUSE, '1')
    setComeBack(on)
  }

  return (
    <>
      <h2 style={{ marginTop: 28 }}>{t('ui.settings.come_back')}</h2>
      <div className="rw" style={{ gap: 10, marginTop: 10 }}>
        {[true, false].map((on) => (
          <Op key={String(on)} on={comeBack === on} onClick={() => choose(on)}>
            {t(on ? 'ui.settings.on' : 'ui.settings.off')}
          </Op>
        ))}
      </div>
      <Li icon={<I.users />} title={t('ui.settings.close_people')} to="/stories?circles=1" />
      <h2 style={{ marginTop: 28 }}>{t('ui.settings.account')}</h2>
    </>
  )
}
