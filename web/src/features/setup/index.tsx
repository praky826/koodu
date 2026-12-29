/** Language, the two setup questions and the language settings. "See translation" lives in web/src/i18n. */
import { useNavigate } from 'react-router-dom'
import { useMe } from '../../auth'
import type { RouteDef, SlotDef, SlotName } from '../../features'
import { useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { I } from '../../ui/icons'
import { Li } from '../../ui/screen'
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
    <>
      <div className="list" style={{ marginTop: 32 }}>
        <Li icon={<I.globe />} title={t('ui.settings.language')} sub={current?.native_name ?? me.lang} testid="setup.language"
          onClick={() => navigate('/language', { state: { from: '/settings' } })} />
        <ListenIn me={me} />
      </div>
      <Learning lang={me.lang} />
    </>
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
