/** /close: your circles. Only you ever see this list. It decides who a voice note is offered to first. */
import { useState } from 'react'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { toast } from '../../ui'
import { Av, Hd, Scr, Wait } from '../../ui/screen'

const LEVELS = ['closest', 'close', 'wider'] as const
type Level = (typeof LEVELS)[number]
type Row = { person_id: string; name: string; level: Level }

export function Circles() {
  const t = useT()
  const load = useLoad<Row[]>('/stories/circles')
  const { data: people, reload } = load
  const [picked, setPicked] = useState<Record<string, Level>>({})

  const move = (person_id: string, level: Level) => {
    setPicked((before) => ({ ...before, [person_id]: level }))
    api('PUT', '/stories/circles', { person_id, level }).catch((problem: ApiError) => {
      setPicked(({ [person_id]: _, ...rest }) => rest)
      toast(t(problem.messageKey))
      void reload()
    })
  }

  return (
    <>
      <Hd title={t('ui.settings.close_people')} back="/profile" />
      <Scr pad="8px 20px 32px">
        <p style={{ marginBottom: 20 }}>{t('stories.private')}</p>
        {!people && <Wait load={load} heights={[116, 116, 116, 116]} />}
        {people?.length === 0 && <p>{t('courtyard.people_one')}</p>}
        {!!people?.length && (
          <ul className="list circles">
            {people.map((person) => (
              <li key={person.person_id} data-testid="stories.circle-row">
                <span className="rw"><Av id={person.person_id} name={person.name} size={48} /><b className="g">{person.name}</b></span>
                <span className="sg" role="group" aria-label={t('stories.circle_for', { name: person.name })}>
                  {LEVELS.map((level) => (
                    <button key={level} type="button" aria-pressed={(picked[person.person_id] ?? person.level) === level} onClick={() => move(person.person_id, level)}>
                      {t(`stories.${level}`)}
                    </button>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Scr>
    </>
  )
}
