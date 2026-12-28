/**
 * Ringing one person where this server has no line for sound: on their own phone, from yours.
 * As with a grandparent, "We talked" grows the plants the two share and nobody learns who.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../api'
import { useT } from '../../i18n'
import { Sheet, toast } from '../../ui'
import { Av } from '../../ui/screen'
import { heard } from './after'
import { Dial } from './Dial'
import { talked } from './kept'
import type { Ringing } from './ringPerson'
import { Talked } from './Talked'
import { Tell } from './Tell'

export function RingOne({ person: { id, name, group }, onClose }: { person: Ringing; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [rang, setRang] = useState(false)
  const done = async () => {
    setBusy(true)
    try {
      await api('POST', `/people/${id}/called`)
    } catch (problem) {
      setBusy(false)
      return toast(t((problem as ApiError).messageKey))
    }
    talked(id)
    onClose()
    if (!group) return toast(t('ui.call.good'))
    await heard(group)
    navigate(`/g/${group}`, { state: { contact: 'call' } })
  }
  return (
    <Sheet x title={t('calls.call_one', { name })} onClose={onClose}>
      <div className="ring-who"><Av id={id} name={name} size={84} /></div>
      {group && <Tell group={group} not={id} />}
      {!rang && <Dial of={id} onRang={() => setRang(true)} />}
      <Talked rang={rang} name={name} busy={busy} onYes={() => void done()} onNo={() => { onClose(); toast(t('calls.no_answer_text')) }} />
    </Sheet>
  )
}
