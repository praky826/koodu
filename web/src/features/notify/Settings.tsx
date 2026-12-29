/** A switch for each kind (rule 10), and which groups' calls may ring. */
import { useState, type ReactNode } from 'react'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { I } from '../../ui/icons'
import { KINDS, usePrefs } from './prefs'
import { needsHomeScreen, subscribe, supported } from './push'

function Tick({ on, onChange, testid, hidden, children }: { on: boolean; onChange: () => void; testid?: string; hidden?: boolean; children: ReactNode }) {
  return (
    <label className="tick li" hidden={hidden}>
      <span className="g">{children}</span>
      <input type="checkbox" checked={on} data-testid={testid} onChange={onChange} />
    </label>
  )
}

/** Peeks are gone from the app. Their switch is kept, out of sight, with what was chosen. */
const GONE = ['snap']
/** A switch for what has another name now. */
const NAMES: Record<string, string> = { spark: 'quest.title' }

export function Settings() {
  const t = useT()
  const [prefs, change] = usePrefs()
  const { data: groups } = useLoad<Group[]>('/groups')
  const [permission, setPermission] = useState(() => (supported() ? Notification.permission : null))

  const turnOn = async () => {
    try {
      const answer = await Notification.requestPermission()
      setPermission(answer)
      if (answer === 'granted') await subscribe()
    } catch {
      toast(t('notify.failed'))
    }
  }

  if (!prefs) return null
  return (
    <section>
      <div className="sec"><h2>{t('notify.title')}</h2></div>
      {needsHomeScreen() && <p className="sm" style={{ marginBottom: 12 }}>{t('notify.ios')}</p>}
      {permission === 'denied' && <p className="sm" style={{ marginBottom: 12 }}>{t('notify.blocked')}</p>}
      {permission === 'default' && <Button variant="ghost" style={{ marginBottom: 12 }} onClick={() => void turnOn()}><I.bell />{t('notify.allow')}</Button>}
      <details className="list drawer">
        <summary className="li"><b className="g">{t('notify.which')}</b></summary>
        {KINDS.map((kind) => (
          <Tick key={kind} on={prefs[kind]} hidden={GONE.includes(kind)} testid={`notify.pref-${kind}`} onChange={() => change({ [kind]: !prefs[kind] })}>
            {t(NAMES[kind] ?? `notify.${kind}`)}
          </Tick>
        ))}
        {prefs.call &&
          groups?.map((group) => {
            const on = !prefs.muted_groups.includes(group.id)
            return (
              <Tick key={group.id} on={on}
                onChange={() => change({ muted_groups: on ? [...prefs.muted_groups, group.id] : prefs.muted_groups.filter((id) => id !== group.id) })}>
                {t('notify.calls_from', { group: group.name })}
              </Tick>
            )
          })}
      </details>
    </section>
  )
}
