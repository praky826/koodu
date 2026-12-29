/** One sheet on the first visit to a courtyard with people in it: whom to ring. Can be left at
 *  once. Somebody still alone here has the same question on the page itself (screens/Group). */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Group } from '../../api'
import { useMe } from '../../auth'
import { useT } from '../../i18n'
import { useLoad } from '../../live'
import { Button, Sheet } from '../../ui'
import { I } from '../../ui/icons'
import { useNear } from '../../ui/people'
import { Av, Li, Strip } from '../../ui/screen'
import { RingElder } from '../calls/RingElder'
import { ringPerson } from '../calls/ringPerson'
import type { ElderCard } from '../elder/types'
import './new.css'

const SEEN = 'koodu_tour_seen'

/** `alone`: nobody else has joined yet. */
export function Tour({ group, alone }: { group: Group; alone: boolean }) {
  const [open, setOpen] = useState(() => !localStorage.getItem(SEEN))
  if (!open || alone) return null
  return <First group={group} onEnd={() => { localStorage.setItem(SEEN, '1'); setOpen(false) }} />
}

function First({ group, onEnd }: { group: Group; onEnd: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const me = useMe()
  const near = useNear()
  const { data: elder } = useLoad<ElderCard>(`/groups/${group.id}/elder`, ['elder'])
  const [ringing, setRinging] = useState(false)
  const people = Object.entries(near)
    .filter(([id, person]) => id !== me.id && person.groups.includes(group.id))
    .map(([id, person]) => ({ id, name: person.name, called: person.called || person.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
  if (ringing && elder) return <RingElder group={group.id} elder={elder} onClose={onEnd} />
  const grandparent = group.has_elder && elder?.name
  const someone = !!grandparent || people.length > 0
  const go = (to: string) => () => {
    onEnd()
    navigate(to)
  }
  return (
    <Sheet title={t(someone ? 'calls.who_more' : 'courtyard.do')} testid="courtyard.tour" onClose={onEnd}
      more={<Button variant="quiet" data-testid="courtyard.tour_skip" onClick={onEnd}>{t('courtyard.tour_skip')}</Button>}>
      <p>{t('courtyard.tour_text')}</p>
      {someone && (
        <Strip className="tour-faces">
          {grandparent && (
            <button type="button" data-testid="tour.elder" aria-label={t('calls.call_one', { name: elder.name })} onClick={() => setRinging(true)}>
              <span className="tour-face"><Av name={elder.name} src={elder.photo} size={72} /><i><I.call /></i></span>
              <span>{elder.name}</span>
            </button>
          )}
          {people.map((person) => (
            <button key={person.id} type="button" data-testid="tour.face" aria-label={t('calls.call_one', { name: person.called })}
              onClick={() => { onEnd(); ringPerson({ id: person.id, name: person.called, group: group.id }) }}>
              <span className="tour-face"><Av id={person.id} name={person.name} size={72} /><i><I.call /></i></span>
              <span>{person.called}</span>
            </button>
          ))}
        </Strip>
      )}
      <div className="list on-sheet">
        {!group.has_elder && <Li icon={<I.call />} title={t('calls.elder')} sub={t('calls.elder_text')} onClick={go(`/g/${group.id}/ajji`)} />}
        <Li icon={<I.cam />} title={t('courtyard.tour_go')} sub={t('courtyard.tour_go_text')} onClick={go(`/moments/new?g=${group.id}`)} />
      </div>
    </Sheet>
  )
}
