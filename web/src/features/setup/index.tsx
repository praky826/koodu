/** Language, the two setup questions and the language settings. "See translation" lives in web/src/i18n. */
import { useNavigate } from 'react-router-dom'
import { useMe } from '../../auth'
import type { RouteDef, SlotDef, SlotName } from '../../features'
import { useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { I } from '../../ui/icons'
import { Language } from './Language'
import { Setup } from './Setup'
import { Learning, ListenIn } from './voice'
import './setup.css'

function LanguageSettings() {
  const t = useT()
  const me = useMe()
  const navigate = useNavigate()
  const current = useLanguages()?.find((l) => l.code === me.lang)
  return (
    <div>
      <button type="button" className="li" style={{ marginTop: 20 }} data-testid="setup.language"
        onClick={() => navigate('/language', { state: { from: '/settings' } })}>
        <I.globe />
        <span className="g">
          <b>{t('ui.settings.language')}</b>
          <span className="mu sm">{current?.native_name ?? me.lang}</span>
        </span>
        <span className="go">
          <I.go />
        </span>
      </button>
      <ListenIn me={me} />
      <Learning lang={me.lang} />
    </div>
  )
}

export const routes: RouteDef[] = [
  { path: '/language', Component: Language, public: true },
  { path: '/setup', Component: Setup },
]

export const slots: Partial<Record<SlotName, SlotDef>> = {
  welcome: { order: 5, Component: () => <Learning /> },
  settings: { order: 10, Component: LanguageSettings },
}
