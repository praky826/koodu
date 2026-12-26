/** A switch for each kind (rule 10), and which groups' calls may ring. */
import { useEffect, useState } from 'react'
import { api, ApiError, type Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, toast } from '../../ui'
import { needsHomeScreen, subscribe, supported } from './push'

const KINDS = ['chai', 'snap', 'call', 'elder', 'wrapped', 'stage', 'question', 'spark'] as const
type Prefs = Record<(typeof KINDS)[number], boolean> & { muted_groups: string[] }

export function Settings() {
  const t = useT()
  const [prefs, setPrefs] = useState<Prefs>()
  const { data: groups } = useLoad<Group[]>('/groups')
  const [permission, setPermission] = useState(() => (supported() ? Notification.permission : null))

  useEffect(() => {
    void api<Prefs>('GET', '/push/prefs').then(setPrefs, () => {})
  }, [])

  const change = (changes: Partial<Prefs>) => {
    const before = prefs!
    setPrefs({ ...before, ...changes })
    api('PUT', '/push/prefs', changes).catch((problem: ApiError) => {
      setPrefs(before)
      toast(t(problem.messageKey))
    })
  }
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
    <div className="stack">
      <h2>{t('notify.title')}</h2>
      {needsHomeScreen() && <p className="hint">{t('notify.ios')}</p>}
      {permission === 'denied' && <p className="hint">{t('notify.blocked')}</p>}
      {permission === 'default' && (
        <Button onClick={() => void turnOn()}>{t('notify.allow')}</Button>
      )}
      <div>
        {KINDS.map((kind) => (
          <label key={kind} className="tick">
            <input
              type="checkbox"
              data-testid={`notify.pref-${kind}`}
              checked={prefs[kind]}
              onChange={(event) => change({ [kind]: event.target.checked })}
            />
            <span>{t(`notify.${kind}`)}</span>
          </label>
        ))}
        {prefs.call &&
          groups?.map((group) => (
            <label key={group.id} className="tick">
              <input
                type="checkbox"
                checked={!prefs.muted_groups.includes(group.id)}
                onChange={(event) =>
                  change({
                    muted_groups: event.target.checked
                      ? prefs.muted_groups.filter((id) => id !== group.id)
                      : [...prefs.muted_groups, group.id],
                  })
                }
              />
              <span>{t('notify.calls_from', { group: group.name })}</span>
            </label>
          ))}
      </div>
    </div>
  )
}
