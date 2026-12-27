/** In Settings: when each group's grandparent likes to be called. */
import { api, ApiError, type Group } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { toast } from '../../ui'
import { Op } from '../../ui/screen'
import type { ElderCard } from './types'

const CHOICES = [
  [10, 'ui.settings.morning'],
  [19, 'ui.settings.evening'],
] as const

export function CallTimes() {
  const { data: groups } = useLoad<Group[]>('/groups')
  return groups?.map((group) => <CallTime key={group.id} group={group} />)
}

function CallTime({ group }: { group: Group }) {
  const t = useT()
  const path = `/groups/${group.id}/elder`
  const { data: card, reload } = useLoad<ElderCard>(path, ['elder'])
  if (!card || card.status === 'none') return null
  const choose = (hour: number) =>
    api('PUT', `${path}/time`, { hour }).then(reload, (problem: ApiError) => toast(t(problem.messageKey)))
  return (
    <>
      <h2 style={{ marginTop: 28 }}>{t('ui.settings.ajji', { name: card.name })}</h2>
      <p className="sm">{t('ui.settings.ajji_text')}</p>
      <div className="st" style={{ marginTop: 10 }}>
        {CHOICES.map(([hour, key]) => (
          <Op key={hour} on={card.hour === hour} onClick={() => void choose(hour)}>
            {t(key)}
          </Op>
        ))}
      </div>
    </>
  )
}
