/** Before everybody rings: the same sheet as for one person, and only its button rings. Once a
 *  call is open the button joins it. */
import type { Person } from '../../api'
import { useMe } from '../../auth'
import { emit } from '../../bus'
import { useT } from '../../i18n'
import { useSync } from '../../live'
import { Button, Sheet } from '../../ui'
import { I } from '../../ui/icons'
import { Faces } from './Ringing'
import { Ask } from './Tell'

export function RingGroup({ id, name, members, onClose }: { id: string; name: string; members: Person[]; onClose: () => void }) {
  const t = useT()
  const me = useMe()
  const open = useSync()?.calls.includes(id)
  return (
    <Sheet title={t('ui.group.call', { group: name })} onClose={onClose} testid="calls.group-sheet"
      foot={<>
        {me.is_demo && <p className="ct"><span className="sample">{t('calls.sample')}</span></p>}
        <Button variant="call" className="ring-go" data-testid="calls.start" onClick={() => { onClose(); emit('open_call', { group_id: id }) }}>
          <I.vid />{t(open ? 'calls.join' : 'calls.start')}
        </Button>
      </>}>
      <div className="ring-mid">
        <Faces kind="group" id={id} name={name} members={members.filter((person) => person.id !== me.id)} size={64} most={5} />
        <p>{t('ui.group.call_text')}</p>
        <Ask />
      </div>
    </Sheet>
  )
}
