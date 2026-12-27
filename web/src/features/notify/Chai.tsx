/** In Settings: the 4 o'clock photo, on or off. */
import { useT } from '../../i18n'
import { Op } from '../../ui/screen'
import { usePrefs } from './prefs'

export function Chai() {
  const t = useT()
  const [prefs, change] = usePrefs()
  return (
    <>
      <h2 style={{ marginTop: 28 }}>{t('ui.settings.photo')}</h2>
      <p className="sm">{t('ui.settings.photo_text')}</p>
      <div className="rw" style={{ gap: 10, marginTop: 10 }}>
        {[true, false].map((on) => (
          <Op key={String(on)} on={prefs?.chai === on} onClick={() => prefs && change({ chai: on })}>
            {t(on ? 'ui.settings.on' : 'ui.settings.off')}
          </Op>
        ))}
      </div>
    </>
  )
}
