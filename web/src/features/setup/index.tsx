/** Language, the puppet and the language settings. "See translation" lives in web/src/i18n. */
import { useNavigate } from 'react-router-dom'
import { useMe } from '../../auth'
import type { RouteDef, SlotDef, SlotName } from '../../features'
import { useT } from '../../i18n'
import { useLanguages } from '../../i18n/server'
import { Button } from '../../ui'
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
    <div className="stack">
      <Button variant="ghost" data-testid="setup.language" onClick={() => navigate('/language', { state: { from: '/settings' } })}>
        {t('setup.language', { name: current?.native_name ?? me.lang })}
      </Button>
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
