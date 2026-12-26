/** Your circles. Only you ever see this list. */
import { useState } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Sheet, toast } from '../../ui'

type Level = 'closest' | 'close' | 'wider'
type Row = { person_id: string; name: string; level: Level }

export function Circles({ onMoved, onClose }: { onMoved: () => void; onClose: () => void }) {
  const t = useT()
  const { data: people, reload } = useLoad<Row[]>('/stories/circles')
  const [picked, setPicked] = useState<Record<string, Level>>({})

  const move = (person_id: string, level: Level) => {
    setPicked((before) => ({ ...before, [person_id]: level }))
    api('PUT', '/stories/circles', { person_id, level }).then(onMoved, (problem: ApiError) => {
      setPicked(({ [person_id]: _, ...rest }) => rest)
      toast(t(problem.messageKey))
      void reload()
    })
  }

  return (
    <Sheet title={t('stories.circles')} onClose={onClose}>
      <p className="hint">{t('stories.private')}</p>
      <ul className="list">
        {people?.map((person) => (
          <li key={person.person_id} className="card stories-person" data-testid="stories.circle-row">
            <b className="grow">{person.name}</b>
            <select
              value={picked[person.person_id] ?? person.level}
              aria-label={t('stories.circle_for', { name: person.name })}
              onChange={(event) => move(person.person_id, event.target.value as Level)}
            >
              {(['closest', 'close', 'wider'] as const).map((level) => (
                <option key={level} value={level}>{t(`stories.${level}`)}</option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
