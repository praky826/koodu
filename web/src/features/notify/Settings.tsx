/** A switch for each kind (rule 10), and which groups' calls may ring. */
import { useState, type ReactNode } from 'react'
import type { Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { KINDS, usePrefs } from './prefs'
import { needsHomeScreen, subscribe, supported } from './push'

/** The prototype's choice row, as a tick: on and off differ by the mark, not only colour. */
function Tick({ on, onClick, testid, children }: { on: boolean; onClick: () => void; testid?: string; children: ReactNode }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} className={`op ${on ? 'on' : ''}`} data-testid={testid} onClick={onClick}>
      <i />
      <span className="g">{children}</span>
    </button>
  )
}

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
    <section className="st" style={{ marginTop: 14 }}>
      <b style={{ display: 'block' }}>{t('notify.title')}</b>
      {needsHomeScreen() && <p className="sm">{t('notify.ios')}</p>}
      {permission === 'denied' && <p className="sm">{t('notify.blocked')}</p>}
      {permission === 'default' && <Button onClick={() => void turnOn()}>{t('notify.allow')}</Button>}
      <details className="more">
      <summary>{t('notify.which')}</summary>
      <div className="st">
      {KINDS.map((kind) => (
        <Tick key={kind} on={prefs[kind]} testid={`notify.pref-${kind}`} onClick={() => change({ [kind]: !prefs[kind] })}>
          {t(`notify.${kind}`)}
        </Tick>
      ))}
      {prefs.call &&
        groups?.map((group) => {
          const on = !prefs.muted_groups.includes(group.id)
          return (
            <Tick
              key={group.id}
              on={on}
              onClick={() =>
                change({
                  muted_groups: on
                    ? [...prefs.muted_groups, group.id]
                    : prefs.muted_groups.filter((id) => id !== group.id),
                })
              }
            >
              {t('notify.calls_from', { group: group.name })}
            </Tick>
          )
        })}
      </div>
      </details>
    </section>
  )
}
